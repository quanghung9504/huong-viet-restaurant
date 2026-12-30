import { Prisma } from '@prisma/client';
import { prisma, isPersistentDatabaseRequired } from '../../lib/prisma.js';
import { inMemoryDB } from '../../lib/mockData.js';
import { BadRequestError, NotFoundError, ForbiddenError, UnauthorizedError } from '../../lib/errors.js';
import { TokenPayload } from '../../lib/jwt.js';
import { assertStaffBranchAccess } from '../../lib/branchScope.js';
import { realtimeEvents } from '../../realtime/socket.js';
import { logger } from '../../lib/logger.js';
import {
  acquireBranchAdvisoryLock,
  lockBranchInventoryRows,
  assertBranchNotFrozen,
} from '../inventory/inventory-lock.helper.js';
import { notificationService } from '../notifications/notification.service.js';
import { inventoryService } from '../inventory/inventory.service.js';
import { recordAuditLog } from '../../lib/audit.js';

// Cache recent idempotent order creations (TTL 5 mins) to prevent duplicate kitchen tickets
const orderIdempotencyCache = new Map<string, { order: any; timestamp: number }>();

export class OrderService {
  async createOrder(
    data: {
      sessionId: string;
      sessionToken?: string;
      createdById?: string;
      notes?: string;
      idempotencyKey?: string;
      items: Array<{
        menuItemId: string;
        quantity: number;
        notes?: string;
        variantName?: string;
      }>;
    },
    authUser?: TokenPayload
  ) {
    if (!data.sessionId || typeof data.sessionId !== 'string' || !data.sessionId.trim()) {
      throw new BadRequestError('Mã phiên phục vụ không hợp lệ');
    }

    if (!Array.isArray(data.items) || data.items.length === 0) {
      throw new BadRequestError('Đơn hàng phải có ít nhất 1 món ăn');
    }

    // DEF-INV-06 / DEF-OPS-03: Kiểm tra chặt chẽ số lượng từng món trước khi thao tác DB
    for (const item of data.items) {
      if (!item || !item.menuItemId || typeof item.menuItemId !== 'string') {
        throw new BadRequestError('Mã món ăn trong đơn hàng không hợp lệ');
      }
      if (
        typeof item.quantity !== 'number' ||
        !Number.isInteger(item.quantity) ||
        item.quantity < 1 ||
        item.quantity > 100
      ) {
        throw new BadRequestError(
          `Số lượng món ăn phải là số nguyên từ 1 đến 100 (nhận được: ${item.quantity})`
        );
      }
    }

    const idempotencyKey = data.idempotencyKey?.trim();
    if (idempotencyKey) {
      const cached = orderIdempotencyCache.get(idempotencyKey);
      if (cached && Date.now() - cached.timestamp < 300000) {
        logger.info(`[Order Idempotency] Phục hồi đơn hàng đã tạo trước đó với key: ${idempotencyKey}`);
        return cached.order;
      }
    }

    try {
      const session = await prisma.serviceSession.findUnique({
        where: { id: data.sessionId },
        include: { table: true, reservation: true },
      });
      if (!session || session.status !== 'OPEN') {
        throw new BadRequestError('Phiên phục vụ không tồn tại hoặc đã kết thúc');
      }

      if (session.table?.status === 'MAINTENANCE') {
        throw new BadRequestError('Bàn ăn hiện đang trong quá trình bảo trì, không thể tiếp nhận gọi món');
      }

      // DEF-SEC-04: Nếu là nhân viên (không phải CUSTOMER/SUPER_ADMIN), kiểm tra phạm vi chi nhánh fail-closed
      if (authUser && authUser.role !== 'CUSTOMER') {
        assertStaffBranchAccess(
          authUser,
          session.branchId,
          'Bạn không có quyền tạo đơn hàng cho bàn thuộc chi nhánh khác'
        );
      }

      // Nếu không đăng nhập (khách quét mã QR tại bàn), bắt buộc sessionToken phải khớp với phiên đang mở của bàn
      if (!authUser && data.sessionToken !== undefined) {
        if (!data.sessionToken || session.sessionToken !== data.sessionToken) {
          throw new ForbiddenError('Mã QR của bàn không hợp lệ hoặc phiên phục vụ đã kết thúc');
        }
      }

      // Kiểm tra bảo mật IDOR: Khách hàng chỉ được gọi món cho bàn của chính mình (hoặc có sessionToken QR hợp lệ)
      let validCreatedById: string | null = null;
      if (data.createdById) {
        const creator = await prisma.user.findUnique({
          where: { id: data.createdById },
          select: { id: true, role: true },
        });
        if (creator) {
          validCreatedById = creator.id;
          if (creator.role === 'CUSTOMER') {
            const isOwner =
              session.openedById === data.createdById ||
              session.reservation?.userId === data.createdById ||
              Boolean(data.sessionToken && session.sessionToken === data.sessionToken);
            if (!isOwner) {
              throw new BadRequestError('Quý khách chỉ có thể gọi món cho bàn phục vụ của chính mình');
            }
          }
        }
      }

      // Lookup menu items for snapshot (bao gồm trạng thái danh mục & biến thể món)
      const itemIds = data.items.map((i) => i.menuItemId);
      const menuItems = await prisma.menuItem.findMany({
        where: { id: { in: itemIds } },
        include: {
          category: { select: { id: true, name: true, isActive: true } },
          variants: true,
        },
      });

      let totalEst = new Prisma.Decimal(0);
      const orderItemsData = data.items.map((item) => {
        const found = menuItems.find((m) => m.id === item.menuItemId);
        if (!found) throw new NotFoundError(`Không tìm thấy món với mã ${item.menuItemId}`);
        if (found.category && found.category.isActive === false) {
          throw new BadRequestError(
            `Danh mục "${found.category.name}" hiện đang tạm ngưng phục vụ`
          );
        }
        // DEF-OPS-03: Không cho phép gọi món đã hết hàng hoặc ngừng phục vụ
        if (found.status !== 'AVAILABLE') {
          throw new BadRequestError(
            `Món "${found.name}" hiện không thể đặt (Trạng thái: ${found.status})`
          );
        }
        let price = new Prisma.Decimal(found.basePrice.toString());
        if (item.variantName && Array.isArray(found.variants)) {
          const matchedVariant = found.variants.find(
            (v) => v.name.trim().toLowerCase() === item.variantName!.trim().toLowerCase()
          );
          if (matchedVariant) {
            price = Prisma.Decimal.max(
              new Prisma.Decimal(0),
              price.plus(new Prisma.Decimal(matchedVariant.priceAdjustment.toString()))
            );
          }
        }
        totalEst = totalEst.plus(price.mul(item.quantity));
        return {
          menuItemId: item.menuItemId,
          itemName: found.name,
          itemPrice: price,
          quantity: item.quantity,
          variantName: item.variantName || null,
          notes: item.notes || null,
          status: 'PENDING' as const,
        };
      });

      if (idempotencyKey) {
        const idemTag = `[IDEM:${idempotencyKey}]`;
        const existing = await prisma.order.findFirst({
          where: {
            sessionId: data.sessionId,
            notes: { contains: idemTag },
          },
          include: {
            orderItems: true,
            session: { include: { table: true } },
          },
        });
        if (existing) {
          orderIdempotencyCache.set(idempotencyKey, { order: existing, timestamp: Date.now() });
          return existing;
        }
      }

      const idemTag = idempotencyKey ? `[IDEM:${idempotencyKey}]` : '';
      const orderNotes = [data.notes, idemTag].filter(Boolean).join(' ').trim() || null;
      const orderNumber = `ORD-${Date.now().toString().slice(-6)}-${Math.floor(100 + Math.random() * 900)}`;
      const order = await prisma.order.create({
        data: {
          sessionId: data.sessionId,
          orderNumber,
          createdById: validCreatedById,
          notes: orderNotes,
          totalEstimatedAmount: totalEst,
          orderItems: {
            create: orderItemsData,
          },
        },
        include: {
          orderItems: true,
          session: { include: { table: true } },
        },
      });

      if (idempotencyKey) {
        orderIdempotencyCache.set(idempotencyKey, { order, timestamp: Date.now() });
      }

      realtimeEvents.notifyKitchenNewItems(
        {
          orderId: order.id,
          orderNumber: order.orderNumber,
          tableCode: session.table.code,
          items: order.orderItems,
        },
        session.branchId
      );

      void notificationService.dispatch({
        branchId: session.branchId,
        roles: ['CHEF', 'WAITER', 'MANAGER'],
        excludeUserId: data.createdById || null,
        type: 'ORDER',
        title: `Đơn món mới ${order.orderNumber} (${session.table.code})`,
        message: `Bàn ${session.table.code} vừa gửi ${order.orderItems.length} món mới xuống bếp.`,
        link: `/kitchen`,
        dedupKey: `order-new:${order.id}`,
      });

      await recordAuditLog({
        userId: data.createdById || null,
        action: 'CREATE_ORDER',
        entity: 'Order',
        entityId: order.id,
        newValues: {
          orderNumber: order.orderNumber,
          branchId: session.branchId,
          tableCode: session.table.code,
          itemCount: order.orderItems.length,
        },
      });

      return order;
    } catch (err: any) {
      if (err instanceof BadRequestError || err instanceof NotFoundError || err instanceof ForbiddenError) throw err;
      if (isPersistentDatabaseRequired()) {
        logger.error('Lỗi tạo đơn hàng trên cơ sở dữ liệu bền vững: ' + err.message);
        throw new Error(
          'Chế độ bảo đảm dữ liệu bền vững (Production): Giao dịch tạo đơn hàng bị từ chối do cơ sở dữ liệu không khả dụng.'
        );
      }
      logger.warn('Prisma create order fallback: ' + err.message);
    }

    // In-memory fallback
    const memSession = inMemoryDB.sessions.find((s) => s.id === data.sessionId);
    if (!memSession || memSession.status !== 'OPEN') {
      throw new BadRequestError('Phiên phục vụ không tồn tại hoặc đã đóng');
    }

    const tbl = inMemoryDB.tables.find((t) => t.id === memSession.tableId);
    if (tbl?.status === 'MAINTENANCE') {
      throw new BadRequestError('Bàn ăn hiện đang trong quá trình bảo trì, không thể tiếp nhận gọi món');
    }
    let totalEst = 0;
    const items = data.items.map((item, idx) => {
      const found = inMemoryDB.menuItems.find((m) => m.id === item.menuItemId);
      if (!found) throw new NotFoundError('Món không tồn tại');
      if ((found as any).status && (found as any).status !== 'AVAILABLE') {
        throw new BadRequestError(`Món "${found.name}" hiện không thể đặt`);
      }
      totalEst += found.basePrice * item.quantity;
      return {
        id: `ord-item-${Date.now()}-${idx}`,
        orderId: `ord-${Date.now()}`,
        menuItemId: item.menuItemId,
        itemName: found.name,
        itemPrice: found.basePrice,
        quantity: item.quantity,
        variantName: item.variantName || null,
        notes: item.notes || null,
        status: 'PENDING' as const,
        cookingStartedAt: null,
        readyAt: null,
        servedAt: null,
      };
    });

    if (idempotencyKey) {
      const existingMem = (inMemoryDB.orders as any[]).find(
        (o: any) => o.sessionId === data.sessionId && o.notes?.includes(`[IDEM:${idempotencyKey}]`)
      );
      if (existingMem) {
        orderIdempotencyCache.set(idempotencyKey, { order: existingMem, timestamp: Date.now() });
        return existingMem;
      }
    }

    const idemTag = idempotencyKey ? `[IDEM:${idempotencyKey}]` : '';
    const orderNotes = [data.notes, idemTag].filter(Boolean).join(' ').trim() || null;

    const newOrder = {
      id: `ord-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`,
      sessionId: data.sessionId,
      orderNumber: `ORD-${Date.now().toString().slice(-6)}-${Math.floor(100 + Math.random() * 900)}`,
      status: 'IN_PROGRESS' as const,
      createdById: data.createdById || null,
      notes: orderNotes,
      totalEstimatedAmount: totalEst,
      createdAt: new Date().toISOString(),
      items,
      tableCode: tbl?.code || 'B01',
    };

    inMemoryDB.orders.unshift(newOrder as any);

    if (idempotencyKey) {
      orderIdempotencyCache.set(idempotencyKey, { order: newOrder, timestamp: Date.now() });
    }

    realtimeEvents.notifyKitchenNewItems({
      orderId: newOrder.id,
      orderNumber: newOrder.orderNumber,
      tableCode: tbl?.code || 'B01',
      items: newOrder.items,
    });

    return newOrder;
  }

  async getSessionOrders(sessionId: string, user?: TokenPayload, sessionToken?: string) {
    // DEF-SEC-03 & DEF-SEC-04: Xác minh quyền sở hữu phiên (CUSTOMER / sessionToken) hoặc phạm vi chi nhánh (Staff)
    if (user || sessionToken) {
      try {
        const session = await prisma.serviceSession.findUnique({
          where: { id: sessionId },
          include: { reservation: true },
        });
        if (session) {
          if (!user) {
            if (!sessionToken || session.sessionToken !== sessionToken) {
              throw new UnauthorizedError('Session token không hợp lệ hoặc không khớp phiên phục vụ');
            }
            if (session.status === 'CLOSED') {
              throw new ForbiddenError('Phiên phục vụ đã kết thúc, mã QR không còn hiệu lực.');
            }
          } else if (user.role === 'CUSTOMER') {
            const isOwner =
              session.openedById === user.userId ||
              (session.reservation && session.reservation.userId === user.userId) ||
              (!!sessionToken && session.sessionToken === sessionToken);
            if (!isOwner) {
              throw new ForbiddenError('Bạn không có quyền xem danh sách món ăn của phiên phục vụ khác');
            }
          } else {
            assertStaffBranchAccess(
              user,
              session.branchId,
              'Bạn không có quyền xem danh sách món ăn của chi nhánh khác'
            );
          }
        } else if (!user) {
          throw new UnauthorizedError('Session token không hợp lệ hoặc phiên không tồn tại');
        }
      } catch (err: any) {
        if (err instanceof ForbiddenError || err instanceof UnauthorizedError) throw err;
        if (isPersistentDatabaseRequired()) {
          logger.error('Prisma check session owner failed in persistent DB mode: ' + err.message);
          throw err;
        }
        logger.warn('Prisma check session owner fallback: ' + err.message);
      }
    }

    try {
      const orders = await prisma.order.findMany({
        where: { sessionId },
        include: { orderItems: true },
        orderBy: { createdAt: 'desc' },
      });
      if (isPersistentDatabaseRequired() || orders.length > 0) return orders;
    } catch (err: any) {
      if (isPersistentDatabaseRequired()) {
        logger.error('Prisma getSessionOrders failed in persistent DB mode: ' + err.message);
        throw err;
      }
      logger.warn('Prisma get session orders fallback: ' + err.message);
    }

    const memSession = inMemoryDB.sessions.find((s) => s.id === sessionId);
    if (user?.role === 'CUSTOMER' && memSession) {
      const isOwner =
        memSession.openedById === user.userId || (memSession as any).customerId === user.userId;
      if (!isOwner) {
        throw new ForbiddenError('Bạn không có quyền xem danh sách món ăn của phiên phục vụ khác');
      }
    }

    return inMemoryDB.orders.filter((o) => o.sessionId === sessionId);
  }

  async getUserOrders(userId: string) {
    try {
      const orders = await prisma.order.findMany({
        where: { createdById: userId },
        include: { orderItems: true },
        orderBy: { createdAt: 'desc' },
      });
      return orders;
    } catch (err: any) {
      if (isPersistentDatabaseRequired()) {
        logger.error('Prisma getUserOrders failed in persistent DB mode: ' + err.message);
        throw err;
      }
      logger.warn('Prisma get user orders fallback: ' + err.message);
    }

    return inMemoryDB.orders.filter((o) => o.createdById === userId);
  }

  async updateOrderItemStatus(
    itemId: string,
    status: 'COOKING' | 'READY' | 'SERVED' | 'CANCELLED',
    cancelReason?: string,
    authUser?: TokenPayload
  ) {
    if (!['COOKING', 'READY', 'SERVED', 'CANCELLED'].includes(status)) {
      throw new BadRequestError(`Trạng thái món ăn "${status}" không hợp lệ`);
    }

    const VALID_TRANSITIONS: Record<string, string[]> = {
      PENDING: ['COOKING', 'READY', 'CANCELLED'],
      COOKING: ['READY', 'SERVED', 'CANCELLED'],
      READY: ['SERVED', 'CANCELLED'],
      SERVED: ['CANCELLED'],
      CANCELLED: [],
    };

    const finalCancelReason =
      cancelReason?.trim() ||
      (status === 'CANCELLED' ? 'Hủy món theo yêu cầu nhân viên / thu ngân' : undefined);

    try {
      const currentItem = await prisma.orderItem.findUnique({
        where: { id: itemId },
        include: {
          order: {
            include: { session: { include: { table: true } } },
          },
          menuItem: {
            include: {
              recipeItems: {
                include: { ingredient: true },
              },
            },
          },
        },
      });

      if (!currentItem) {
        throw new NotFoundError('Không tìm thấy món ăn trong đơn hàng');
      }

      // 1. Kiểm tra cách ly chi nhánh Fail-Closed (DEF-SEC-04)
      if (authUser && authUser.role !== 'CUSTOMER') {
        assertStaffBranchAccess(
          authUser,
          currentItem.order?.session?.branchId,
          'Bạn không có quyền thao tác trên đơn hàng thuộc chi nhánh khác'
        );
      }

      // 2. Kiểm tra trạng thái phiên phục vụ & phân quyền
      if (currentItem.order?.session?.status === 'CLOSED') {
        throw new BadRequestError('Không thể thay đổi trạng thái món ăn trong phiên phục vụ đã đóng');
      }
      if (
        currentItem.status === 'SERVED' &&
        status === 'CANCELLED' &&
        (!authUser || !['MANAGER', 'SUPER_ADMIN'].includes(authUser.role))
      ) {
        throw new ForbiddenError('Không thể hủy món ăn đã được phục vụ tại bàn (cần quyền Quản lý)');
      }

      // 3. Kiểm tra phân quyền chuyển trạng thái theo vai trò (Role-based state transition)
      if (authUser) {
        const role = authUser.role;
        if (role === 'WAITER') {
          if (status === 'COOKING' || status === 'READY') {
            throw new ForbiddenError(
              'Nhân viên bồi bàn không có quyền cập nhật trạng thái chế biến của bếp (yêu cầu Đầu bếp hoặc Quản lý)'
            );
          }
          if (status === 'SERVED' && currentItem.status !== 'READY') {
            throw new BadRequestError(
              `Không thể phục vụ món khi món chưa được bếp chế biến xong ở trạng thái READY (Trạng thái hiện tại: "${currentItem.status}")`
            );
          }
        } else if (role === 'CHEF') {
          if (status === 'SERVED') {
            throw new ForbiddenError(
              'Đầu bếp không có quyền xác nhận phục vụ món tại bàn (yêu cầu Bồi bàn hoặc Quản lý)'
            );
          }
        }
      }

      // 4. Kiểm tra State Machine: Chuyển đổi trạng thái có hợp lệ hay không (cho phép retry cùng trạng thái cho KDS idempotency)
      if (currentItem.status !== status) {
        const allowedPre = VALID_TRANSITIONS[currentItem.status] || [];
        if (!allowedPre.includes(status)) {
          throw new BadRequestError(
            `Chuyển đổi trạng thái không hợp lệ: Không thể chuyển món từ "${currentItem.status}" sang "${status}"`
          );
        }
        if (currentItem.order?.status === 'CANCELLED') {
          throw new BadRequestError('Đơn hàng này đã bị hủy, không thể cập nhật trạng thái món');
        }
      }

      const now = new Date();
      // DEF-INV-01: Mọi trạng thái COOKING, READY, SERVED đều phải bảo đảm BOM đã được trừ đúng 1 lần (kể cả PENDING -> READY -> SERVED)
      const shouldDeductBOM = ['COOKING', 'READY', 'SERVED'].includes(status);

      // 2. Thực thi Atomic Transaction: Khóa tuần tự Advisory -> Freeze -> ServiceSession -> OrderItem -> BranchInventory ASC, Trừ kho theo BOM bằng Prisma.Decimal
      const updated = await prisma.$transaction(async (tx) => {
        const branchId = currentItem.order.session.branchId;

        // 1. Thu giữ Advisory Lock chi nhánh trước mọi khóa hàng để loại trừ deadlock
        if ((shouldDeductBOM || status === 'CANCELLED') && currentItem.menuItem.recipeItems.length > 0) {
          await acquireBranchAdvisoryLock(tx, branchId);
        }

        // Khóa phiên phục vụ & kiểm tra hóa đơn đã thanh toán
        const lockedSessionRows: Array<{ id: string; status: string }> = await tx.$queryRaw`
          SELECT id, status FROM "ServiceSession" WHERE id = ${currentItem.order.sessionId} FOR UPDATE;
        `;
        if (!lockedSessionRows[0] || lockedSessionRows[0].status === 'CLOSED') {
          throw new BadRequestError('Không thể thay đổi trạng thái món ăn trong phiên phục vụ đã đóng');
        }
        const paidInv = await tx.invoice.findUnique({
          where: { sessionId: currentItem.order.sessionId },
          select: { status: true },
        });
        if (paidInv?.status === 'PAID') {
          throw new BadRequestError('Không thể chỉnh sửa đơn hàng của hóa đơn đã thanh toán');
        }

        // 2. Khóa hàng OrderItem (FOR UPDATE) và đọc trạng thái tươi mới nhất bên trong transaction
        const lockedItemRows: Array<{ id: string; status: string }> = await tx.$queryRaw`
          SELECT id, status FROM "OrderItem" WHERE id = ${itemId} FOR UPDATE;
        `;
        const freshStatus = lockedItemRows[0]?.status || currentItem.status;

        // Kiểm tra lại State Machine trên trạng thái đã khóa (chống race condition, vẫn cho phép idempotent retry cùng trạng thái)
        if (freshStatus !== status) {
          const allowed = VALID_TRANSITIONS[freshStatus] || [];
          if (!allowed.includes(status)) {
            throw new BadRequestError(
              `Chuyển đổi trạng thái không hợp lệ: Không thể chuyển món từ "${freshStatus}" sang "${status}"`
            );
          }
        }

        // Trừ kho theo BOM nếu món đi vào/qua quy trình chế biến và chưa từng được trừ
        if (shouldDeductBOM && currentItem.menuItem.recipeItems.length > 0) {
          // 3. Sắp xếp thứ tự khóa theo ingredientId tăng dần
          const sortedRecipes = [...currentItem.menuItem.recipeItems].sort((a, b) =>
            a.ingredientId.localeCompare(b.ingredientId)
          );

          // Kiểm tra xem có bất kỳ nguyên liệu nào chưa được trừ kho không
          const pendingRecipes: typeof sortedRecipes = [];
          for (const recipe of sortedRecipes) {
            const refKey = `order-item:${currentItem.id}:${recipe.ingredientId}`;
            const alreadyDeducted = await tx.inventoryMovement.findFirst({
              where: { referenceId: refKey },
              select: { id: true },
            });
            if (!alreadyDeducted) {
              pendingRecipes.push(recipe);
            }
          }

          if (pendingRecipes.length > 0) {
            // 4. Kiểm tra trạng thái đóng băng kho (Operational Freeze) khi thực sự phát sinh trừ kho
            await assertBranchNotFrozen(tx, branchId);

            // 5. Khóa các hàng BranchInventory liên quan theo thứ tự ingredientId ASC
            await lockBranchInventoryRows(
              tx,
              branchId,
              pendingRecipes.map((r) => r.ingredientId)
            );

            for (const recipe of pendingRecipes) {
              const neededQty = new Prisma.Decimal(recipe.quantityNeeded.toString()).mul(currentItem.quantity);
              const refKey = `order-item:${currentItem.id}:${recipe.ingredientId}`;

              let bStock = await tx.branchInventory.findUnique({
                where: {
                  branchId_ingredientId: {
                    branchId,
                    ingredientId: recipe.ingredientId,
                  },
                },
              });

              // Fallback / Auto-initialize from ingredient currentStock if branchInventory record does not exist yet
              if (!bStock && new Prisma.Decimal(recipe.ingredient.currentStock.toString()).gt(0)) {
                bStock = await tx.branchInventory.create({
                  data: {
                    branchId,
                    ingredientId: recipe.ingredientId,
                    currentStock: recipe.ingredient.currentStock,
                    averageCost: recipe.ingredient.costPrice,
                    lastPurchasePrice: recipe.ingredient.costPrice,
                  },
                });
              }

              const currentStockDec = bStock
                ? new Prisma.Decimal(bStock.currentStock.toString())
                : new Prisma.Decimal(0);
              const unitCostSnapshot =
                bStock && new Prisma.Decimal(bStock.averageCost.toString()).gt(0)
                  ? bStock.averageCost
                  : recipe.ingredient.costPrice;

              const effectiveExpiry = bStock?.expiryDate || recipe.ingredient.expiryDate;
              if (effectiveExpiry && new Date(effectiveExpiry).getTime() < now.getTime()) {
                throw new BadRequestError(
                  `Nguyên liệu "${recipe.ingredient.name}" đã hết hạn sử dụng, không thể xuất kho để chế biến`
                );
              }

              // Ngăn chặn tồn kho âm bằng Prisma.Decimal (chính xác tuyệt đối)
              if (currentStockDec.lt(neededQty)) {
                throw new BadRequestError(
                  `Nguyên liệu "${recipe.ingredient.name}" tại chi nhánh không đủ để chế biến món này (Tồn kho: ${currentStockDec.toString()} ${recipe.ingredient.unit}, Cần: ${neededQty.toString()} ${recipe.ingredient.unit})`
                );
              }

              const newBalance = currentStockDec.minus(neededQty);
              await tx.branchInventory.update({
                where: {
                  branchId_ingredientId: {
                    branchId,
                    ingredientId: recipe.ingredientId,
                  },
                },
                data: { currentStock: newBalance },
              });

              await tx.inventoryMovement.create({
                data: {
                  ingredientId: recipe.ingredientId,
                  branchId,
                  type: 'EXPORT_RECIPE',
                  quantity: neededQty.neg(),
                  balanceBefore: currentStockDec,
                  balanceAfter: newBalance,
                  unitCost: unitCostSnapshot,
                  referenceType: 'ORDER_BOM',
                  referenceId: refKey,
                  reason: `Xuất kho chế biến món ${currentItem.itemName} (x${currentItem.quantity}) cho đơn ${currentItem.order.orderNumber}`,
                },
              });
            }
          }
        }

        // Nếu món bị hủy sau khi đã vào bếp (COOKING, READY, SERVED): Chuyển phân loại movement từ EXPORT_RECIPE sang EXPORT_SPOILAGE
        if (status === 'CANCELLED' && ['COOKING', 'READY', 'SERVED'].includes(freshStatus)) {
          for (const recipe of currentItem.menuItem.recipeItems) {
            const refKey = `order-item:${currentItem.id}:${recipe.ingredientId}`;
            await tx.inventoryMovement.updateMany({
              where: { referenceId: refKey, type: 'EXPORT_RECIPE' },
              data: {
                type: 'EXPORT_SPOILAGE',
                reason: `Phế phẩm/Hao hụt: Hủy món sau khi đã chế biến [${currentItem.itemName} x${currentItem.quantity}] - Lý do: ${finalCancelReason || 'Khách hủy món'}`,
              },
            });
          }
        }

        // Cập nhật OrderItem
        const uItem = await tx.orderItem.update({
          where: { id: itemId },
          data: {
            status,
            ...(finalCancelReason && { cancelReason: finalCancelReason }),
            ...(status === 'COOKING' && { cookingStartedAt: now }),
            ...(status === 'READY' && { readyAt: now }),
            ...(status === 'SERVED' && { servedAt: now }),
          },
          include: {
            order: {
              include: { session: { include: { table: true } } },
            },
          },
        });

        // Đồng bộ trạng thái đơn hàng cha (Order status synchronization)
        const allItems = await tx.orderItem.findMany({
          where: { orderId: currentItem.orderId },
          select: { id: true, status: true },
        });

        const statuses = allItems.map((s) => (s.id === itemId ? status : s.status));
        const activeStatuses = statuses.filter((s) => s !== 'CANCELLED');

        let newOrderStatus: 'PENDING' | 'IN_PROGRESS' | 'SERVED' | 'CANCELLED' = 'IN_PROGRESS';
        if (statuses.every((s) => s === 'CANCELLED')) {
          newOrderStatus = 'CANCELLED';
        } else if (activeStatuses.length > 0 && activeStatuses.every((s) => s === 'SERVED')) {
          newOrderStatus = 'SERVED';
        } else if (activeStatuses.every((s) => s === 'PENDING')) {
          newOrderStatus = 'PENDING';
        } else {
          newOrderStatus = 'IN_PROGRESS';
        }

        await tx.order.update({
          where: { id: currentItem.orderId },
          data: { status: newOrderStatus },
        });

        return uItem;
      });

      realtimeEvents.notifyKitchenItemUpdated(updated, currentItem.order.session?.branchId);
      if (status === 'COOKING' || status === 'READY') {
        const branchId = currentItem.order.session?.branchId;
        const tblCode = updated.order?.session?.table?.code || '';
        const sessionOwnerId = updated.order?.session?.openedById;
        void notificationService.dispatch({
          branchId,
          roles: ['WAITER'],
          recipientUserIds: status === 'READY' && sessionOwnerId ? [sessionOwnerId] : [],
          excludeUserId: authUser?.userId,
          type: 'KITCHEN',
          title:
            status === 'READY'
              ? `Món đã sẵn sàng (${tblCode || updated.order?.orderNumber})`
              : `Bếp đang chế biến (${tblCode || updated.order?.orderNumber})`,
          message:
            status === 'READY'
              ? `${updated.itemName} (x${updated.quantity}) đã xong, sẵn sàng phục vụ bàn ${tblCode}.`
              : `Bếp đã tiếp nhận và đang nấu ${updated.itemName} (x${updated.quantity}).`,
          link: status === 'READY' ? `/waiter` : `/kitchen`,
          dedupKey: `kds-item:${itemId}:${status}`,
        });
      }
      if ((status === 'COOKING' || status === 'CANCELLED') && currentItem.order.session?.branchId) {
        try {
          realtimeEvents.notifyInventoryUpdated(currentItem.order.session.branchId, {
            eventType: `ORDER_ITEM_${status}`,
            orderItemId: itemId,
            branchId: currentItem.order.session.branchId,
          });
          if (status === 'COOKING' && currentItem.menuItem.recipeItems.length > 0) {
            for (const r of currentItem.menuItem.recipeItems) {
              void inventoryService.checkAndNotifyLowOrExpiringStock(
                currentItem.order.session.branchId,
                r.ingredientId
              );
            }
          }
        } catch {
          // Non-blocking realtime notification
        }
      }
      await recordAuditLog({
        userId: authUser?.userId || null,
        userEmail: authUser?.email || null,
        action: `ORDER_ITEM_${status}`,
        entity: 'OrderItem',
        entityId: itemId,
        oldValues: { status: currentItem.status },
        newValues: {
          status,
          branchId: currentItem.order.session?.branchId || null,
          itemName: updated.itemName,
          quantity: updated.quantity,
        },
      });
      return updated;
    } catch (err: any) {
      if (
        err instanceof NotFoundError ||
        err instanceof BadRequestError ||
        err instanceof ForbiddenError
      )
        throw err;
      if (isPersistentDatabaseRequired()) {
        logger.error('Lỗi cập nhật món ăn trên cơ sở dữ liệu bền vững: ' + err.message);
        throw new Error(
          'Chế độ bảo đảm dữ liệu bền vững (Production): Giao dịch cập nhật món bị từ chối do cơ sở dữ liệu không khả dụng.'
        );
      }
      logger.warn('Prisma update order item fallback: ' + err.message);
    }

    // In-memory fallback
    for (const ord of inMemoryDB.orders) {
      const itm: any = ord.items?.find((i: any) => i.id === itemId);
      if (itm) {
        const memSession = inMemoryDB.sessions.find((s) => s.id === ord.sessionId);
        if (memSession && memSession.status === 'CLOSED') {
          throw new BadRequestError('Không thể thay đổi trạng thái món ăn trong phiên phục vụ đã đóng');
        }
        // Kiểm tra phân quyền vai trò in-memory
        if (authUser) {
          const role = authUser.role;
          if (role === 'WAITER') {
            if (status === 'COOKING' || status === 'READY') {
              throw new ForbiddenError(
                'Nhân viên bồi bàn không có quyền cập nhật trạng thái chế biến của bếp (yêu cầu Đầu bếp hoặc Quản lý)'
              );
            }
            if (status === 'SERVED' && itm.status !== 'READY') {
              throw new BadRequestError(
                `Không thể phục vụ món khi món chưa được bếp chế biến xong ở trạng thái READY (Trạng thái hiện tại: "${itm.status}")`
              );
            }
          } else if (role === 'CHEF') {
            if (status === 'SERVED') {
              throw new ForbiddenError(
                'Đầu bếp không có quyền xác nhận phục vụ món tại bàn (yêu cầu Bồi bàn hoặc Quản lý)'
              );
            }
          }
        }

        // Kiểm tra State Machine
        if (itm.status !== status) {
          const allowed = VALID_TRANSITIONS[itm.status] || [];
          if (!allowed.includes(status)) {
            throw new BadRequestError(
              `Chuyển đổi trạng thái không hợp lệ: Không thể chuyển món từ "${itm.status}" sang "${status}"`
            );
          }
        }

        // Trừ kho theo BOM in-memory
        const shouldDeduct =
          status === 'COOKING' || (status === 'SERVED' && itm.status === 'PENDING');
        if (shouldDeduct) {
          const recipes = ((inMemoryDB as any).recipeItems || []).filter(
            (r: any) => r.menuItemId === itm.menuItemId
          );

          if (!(inMemoryDB as any).inventoryMovements) {
            (inMemoryDB as any).inventoryMovements = [];
          }

          for (const r of recipes) {
            const neededQty = Number(r.quantityNeeded) * itm.quantity;
            const refKey = `order-item:${itm.id}:${r.ingredientId}`;
            const alreadyDeducted = (inMemoryDB as any).inventoryMovements.find(
              (m: any) => m.referenceId === refKey
            );

            if (!alreadyDeducted) {
              const ing = inMemoryDB.ingredients.find((i) => i.id === r.ingredientId);
              if (ing) {
                if (Number(ing.currentStock) < neededQty) {
                  throw new BadRequestError(
                    `Nguyên liệu "${ing.name}" trong kho không đủ để chế biến món này (Tồn kho: ${ing.currentStock} ${ing.unit}, Cần: ${neededQty} ${ing.unit})`
                  );
                }
                ing.currentStock = Number(ing.currentStock) - neededQty;
                (inMemoryDB as any).inventoryMovements.unshift({
                  id: `mov-${Date.now()}`,
                  ingredientId: r.ingredientId,
                  type: 'EXPORT_RECIPE',
                  quantity: -neededQty,
                  balanceAfter: ing.currentStock,
                  reason: `Xuất kho chế biến món ${itm.itemName} (x${itm.quantity}) cho đơn ${ord.orderNumber}`,
                  referenceId: refKey,
                  createdAt: new Date().toISOString(),
                });
              }
            }
          }
        }

        if (status === 'CANCELLED' && itm.status === 'COOKING') {
          for (const m of (inMemoryDB as any).inventoryMovements || []) {
            if (m.referenceId?.startsWith(`order-item:${itm.id}:`)) {
              m.type = 'EXPORT_SPOILAGE';
              m.reason = `Phế phẩm/Hao hụt: Hủy món khi đang nấu [${itm.itemName} x${itm.quantity}] - ${finalCancelReason || 'Khách hủy'}`;
            }
          }
        }

        itm.status = status;
        if (finalCancelReason) itm.cancelReason = finalCancelReason;
        if (status === 'COOKING') itm.cookingStartedAt = new Date().toISOString();
        if (status === 'READY') itm.readyAt = new Date().toISOString();
        if (status === 'SERVED') itm.servedAt = new Date().toISOString();

        // Đồng bộ trạng thái Order
        const statuses = ord.items.map((i: any) => i.status);
        const activeStatuses = statuses.filter((s: string) => s !== 'CANCELLED');

        if (statuses.every((s: string) => s === 'CANCELLED')) {
          ord.status = 'CANCELLED';
        } else if (activeStatuses.length > 0 && activeStatuses.every((s: string) => s === 'SERVED')) {
          ord.status = 'SERVED';
        } else if (activeStatuses.every((s: string) => s === 'PENDING')) {
          ord.status = 'PENDING';
        } else {
          ord.status = 'IN_PROGRESS';
        }

        realtimeEvents.notifyKitchenItemUpdated({ ...itm, orderId: ord.id });
        return itm;
      }
    }
    throw new NotFoundError('Không tìm thấy món ăn trong đơn hàng');
  }

  async getKitchenActiveItems(branchId?: string) {
    try {
      const where: any = {
        status: { in: ['PENDING', 'COOKING', 'READY'] },
        order: {
          status: { not: 'CANCELLED' },
          session: {
            status: { in: ['OPEN', 'PAYMENT_PENDING'] },
          },
        },
      };

      if (branchId) {
        where.order.session.branchId = branchId;
      }

      const items = await prisma.orderItem.findMany({
        where,
        include: {
          order: {
            include: { session: { include: { table: true, branch: true } } },
          },
          menuItem: true,
        },
        orderBy: { createdAt: 'asc' },
      });
      return items;
    } catch (err: any) {
      if (isPersistentDatabaseRequired()) {
        logger.error('Prisma getKitchenActiveItems failed in persistent DB mode: ' + err.message);
        throw err;
      }
      logger.warn('Prisma get kitchen items fallback: ' + err.message);
    }

    // In-memory
    const activeItems: any[] = [];
    for (const ord of inMemoryDB.orders) {
      const parentSession = inMemoryDB.sessions.find((s) => s.id === ord.sessionId);
      if (parentSession && parentSession.status === 'CLOSED') continue;
      if (branchId && parentSession && parentSession.branchId !== branchId) continue;
      for (const itm of ord.items || []) {
        if (['PENDING', 'COOKING', 'READY'].includes(itm.status)) {
          activeItems.push({
            ...itm,
            order: {
              orderNumber: ord.orderNumber,
              table: { code: (ord as any).tableCode || 'B02' },
            },
          });
        }
      }
    }
    return activeItems;
  }
}

export const orderService = new OrderService();

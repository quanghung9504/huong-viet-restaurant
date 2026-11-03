import { prisma, isPersistentDatabaseRequired } from '../../lib/prisma.js';
import { inMemoryDB } from '../../lib/mockData.js';
import { BadRequestError, NotFoundError, ForbiddenError } from '../../lib/errors.js';
import { TokenPayload } from '../../lib/jwt.js';
import { realtimeEvents } from '../../realtime/socket.js';
import { logger } from '../../lib/logger.js';

// Cache recent idempotent order creations (TTL 5 mins) to prevent duplicate kitchen tickets
const orderIdempotencyCache = new Map<string, { order: any; timestamp: number }>();

export class OrderService {
  async createOrder(data: {
    sessionId: string;
    createdById?: string;
    notes?: string;
    idempotencyKey?: string;
    items: Array<{
      menuItemId: string;
      quantity: number;
      notes?: string;
      variantName?: string;
    }>;
  }) {
    if (!data.items || data.items.length === 0) {
      throw new BadRequestError('Đơn hàng phải có ít nhất 1 món ăn');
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

      // Kiểm tra bảo mật IDOR: Khách hàng chỉ được gọi món cho bàn của chính mình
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
              session.reservation?.userId === data.createdById;
            if (!isOwner) {
              throw new BadRequestError('Quý khách chỉ có thể gọi món cho bàn phục vụ của chính mình');
            }
          }
        }
      }

      // Lookup menu items for snapshot
      const itemIds = data.items.map((i) => i.menuItemId);
      const menuItems = await prisma.menuItem.findMany({
        where: { id: { in: itemIds } },
      });

      let totalEst = 0;
      const orderItemsData = data.items.map((item) => {
        const found = menuItems.find((m) => m.id === item.menuItemId);
        if (!found) throw new NotFoundError(`Không tìm thấy món với mã ${item.menuItemId}`);
        const price = Number(found.basePrice);
        totalEst += price * item.quantity;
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
      const orderNumber = `ORD-${Date.now().toString().slice(-6)}`;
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

      realtimeEvents.notifyKitchenNewItems({
        orderId: order.id,
        orderNumber: order.orderNumber,
        tableCode: session.table.code,
        items: order.orderItems,
      });

      return order;
    } catch (err: any) {
      if (err instanceof BadRequestError || err instanceof NotFoundError) throw err;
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
      id: `ord-${Date.now()}`,
      sessionId: data.sessionId,
      orderNumber: `ORD-${Date.now().toString().slice(-6)}`,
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

  async getSessionOrders(sessionId: string, user?: TokenPayload) {
    if (user?.role === 'CUSTOMER') {
      try {
        const session = await prisma.serviceSession.findUnique({
          where: { id: sessionId },
          include: { reservation: true },
        });
        if (session) {
          const isOwner =
            session.openedById === user.userId ||
            (session.reservation && session.reservation.userId === user.userId);
          if (!isOwner) {
            throw new ForbiddenError('Bạn không có quyền xem danh sách món ăn của phiên phục vụ khác');
          }
        }
      } catch (err: any) {
        if (err instanceof ForbiddenError) throw err;
        logger.warn('Prisma check session owner fallback: ' + err.message);
      }
    }

    try {
      const orders = await prisma.order.findMany({
        where: { sessionId },
        include: { orderItems: true },
        orderBy: { createdAt: 'desc' },
      });
      if (orders.length > 0) return orders;
    } catch (err: any) {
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
      logger.warn('Prisma get user orders fallback: ' + err.message);
    }

    return inMemoryDB.orders.filter((o) => o.createdById === userId);
  }

  async updateOrderItemStatus(
    itemId: string,
    status: 'COOKING' | 'READY' | 'SERVED' | 'CANCELLED',
    cancelReason?: string
  ) {
    const VALID_TRANSITIONS: Record<string, string[]> = {
      PENDING: ['COOKING', 'READY', 'SERVED', 'CANCELLED'],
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

      // 1. Kiểm tra State Machine: Chuyển đổi trạng thái có hợp lệ hay không
      if (currentItem.status !== status) {
        const allowed = VALID_TRANSITIONS[currentItem.status] || [];
        if (!allowed.includes(status)) {
          throw new BadRequestError(
            `Chuyển đổi trạng thái không hợp lệ: Không thể chuyển món từ "${currentItem.status}" sang "${status}"`
          );
        }
      }

      const now = new Date();
      const shouldDeductBOM =
        status === 'COOKING' || (status === 'SERVED' && currentItem.status === 'PENDING');

      // 2. Thực thi Atomic Transaction: Cập nhật trạng thái món, Trừ kho theo BOM, Đồng bộ Order
      const updated = await prisma.$transaction(async (tx) => {
        // Trừ kho theo BOM khi món bắt đầu chế biến
        if (shouldDeductBOM && currentItem.menuItem.recipeItems.length > 0) {
          // Sắp xếp thứ tự khóa theo ingredientId tăng dần để triệt tiêu hoàn toàn nguy cơ Deadlock
          const sortedRecipes = [...currentItem.menuItem.recipeItems].sort((a, b) =>
            a.ingredientId.localeCompare(b.ingredientId)
          );

          for (const recipe of sortedRecipes) {
            const neededQty = Number(recipe.quantityNeeded) * currentItem.quantity;
            const refKey = `order-item:${currentItem.id}:${recipe.ingredientId}`;

            // Chống trừ kho lặp (Idempotent Deduplication)
            const alreadyDeducted = await tx.inventoryMovement.findFirst({
              where: { referenceId: refKey },
            });

            if (!alreadyDeducted) {
              // Sử dụng Row-level Lock (SELECT ... FOR UPDATE) trên PostgreSQL để triệt tiêu race condition (Lost Update)
              let freshIng: any = null;
              try {
                const rows: any[] = await tx.$queryRaw`
                  SELECT id, name, unit, "currentStock"
                  FROM "Ingredient"
                  WHERE id = ${recipe.ingredientId}
                  FOR UPDATE
                `;
                if (rows && rows.length > 0) {
                  freshIng = rows[0];
                }
              } catch {
                freshIng = await tx.ingredient.findUnique({
                  where: { id: recipe.ingredientId },
                });
              }

              if (!freshIng) {
                throw new NotFoundError(`Không tìm thấy nguyên liệu ${recipe.ingredientId}`);
              }

              // Ngăn chặn tồn kho âm (Kiểm tra lại sau khi đã giữ khóa hàng độc quyền)
              if (Number(freshIng.currentStock) < neededQty) {
                throw new BadRequestError(
                  `Nguyên liệu "${freshIng.name}" trong kho không đủ để chế biến món này (Tồn kho: ${freshIng.currentStock} ${freshIng.unit}, Cần: ${neededQty} ${freshIng.unit})`
                );
              }

              const newBalance = Number(freshIng.currentStock) - neededQty;
              await tx.ingredient.update({
                where: { id: recipe.ingredientId },
                data: { currentStock: newBalance },
              });

              await tx.inventoryMovement.create({
                data: {
                  ingredientId: recipe.ingredientId,
                  type: 'EXPORT_RECIPE',
                  quantity: -neededQty,
                  balanceAfter: newBalance,
                  reason: `Xuất kho chế biến món ${currentItem.itemName} (x${currentItem.quantity}) cho đơn ${currentItem.order.orderNumber}`,
                  referenceId: refKey,
                },
              });
            }
          }
        }

        // Nếu món bị hủy sau khi đã vào bếp (COOKING, READY, SERVED): Chuyển phân loại movement từ EXPORT_RECIPE sang EXPORT_SPOILAGE
        if (status === 'CANCELLED' && ['COOKING', 'READY', 'SERVED'].includes(currentItem.status)) {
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

      realtimeEvents.notifyKitchenItemUpdated(updated);
      return updated;
    } catch (err: any) {
      if (err instanceof NotFoundError || err instanceof BadRequestError) throw err;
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

  async getKitchenActiveItems() {
    try {
      const items = await prisma.orderItem.findMany({
        where: {
          status: { in: ['PENDING', 'COOKING', 'READY'] },
          order: {
            session: {
              status: { in: ['OPEN', 'PAYMENT_PENDING'] },
            },
          },
        },
        include: {
          order: {
            include: { session: { include: { table: true } } },
          },
          menuItem: true,
        },
        orderBy: { createdAt: 'asc' },
      });
      if (items.length > 0) return items;
    } catch (err: any) {
      logger.warn('Prisma get kitchen items fallback: ' + err.message);
    }

    // In-memory
    const activeItems: any[] = [];
    for (const ord of inMemoryDB.orders) {
      const parentSession = inMemoryDB.sessions.find((s) => s.id === ord.sessionId);
      if (parentSession && parentSession.status === 'CLOSED') continue;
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

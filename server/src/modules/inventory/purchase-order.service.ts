import { prisma } from '../../lib/prisma.js';
import { NotFoundError, BadRequestError, ForbiddenError, ConflictError } from '../../lib/errors.js';
import { TokenPayload } from '../../lib/jwt.js';
import { Prisma } from '@prisma/client';
import {
  acquireBranchAdvisoryLock,
  lockBranchInventoryRows,
  assertBranchNotFrozen,
} from './inventory-lock.helper.js';
import { realtimeEvents } from '../../realtime/socket.js';
import { notificationService } from '../notifications/notification.service.js';

export interface CreatePOItemInput {
  ingredientId: string;
  expectedQty: number;
  unitPrice: number;
  unit?: string;
  notes?: string;
}

export interface CreatePOInput {
  branchId?: string;
  supplierId?: string;
  supplierName: string;
  expectedDate?: string | Date;
  notes?: string;
  status?: 'DRAFT' | 'SUBMITTED';
  items: CreatePOItemInput[];
}

export interface ReceivePOItemInput {
  purchaseOrderItemId: string;
  receivedQty: number | string | Prisma.Decimal;
  rejectedQty?: number | string | Prisma.Decimal;
  actualUnitPrice?: number | string | Prisma.Decimal;
  rejectionReason?: string;
  notes?: string;
}

export interface ReceivePOInput {
  deliveryNoteNumber?: string;
  idempotencyKey?: string;
  notes?: string;
  items: ReceivePOItemInput[];
}

export class PurchaseOrderService {
  /**
   * Sinh mã phiếu mua hàng tự động nguyên tử theo định dạng PO-YYYYMM-XXXX (DEF-OPS-04)
   * Phải được gọi bên trong prisma.$transaction sau khi khóa advisory sequence
   */
  private async generatePONumberAtomic(tx: Prisma.TransactionClient): Promise<string> {
    const now = new Date();
    const yearMonth = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}`;
    const prefix = `PO-${yearMonth}-`;

    // Khóa advisory chuyên biệt cho bộ đếm mã PO (không trùng khóa chi nhánh)
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${'seq:poNumber:' + yearMonth}));`;

    const latest = await tx.purchaseOrder.findFirst({
      where: { poNumber: { startsWith: prefix } },
      orderBy: { poNumber: 'desc' },
      select: { poNumber: true },
    });

    let nextSeq = 1;
    if (latest?.poNumber) {
      const tail = latest.poNumber.slice(prefix.length);
      const parsed = parseInt(tail, 10);
      if (!isNaN(parsed) && parsed >= 1) {
        nextSeq = parsed + 1;
      }
    }

    return `${prefix}${String(nextSeq).padStart(4, '0')}`;
  }

  /**
   * Lấy danh sách phiếu mua hàng có phân trang, lọc theo chi nhánh và trạng thái
   */
  async getPurchaseOrders(
    params: {
      branchId?: string;
      status?: string;
      search?: string;
      page?: number;
      limit?: number;
    },
    user: TokenPayload
  ) {
    const page = Math.max(1, Number(params.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(params.limit) || 20));
    const skip = (page - 1) * limit;

    const where: any = {};

    // Thực thi Branch Scope: Non-SUPER_ADMIN chỉ xem được chi nhánh của mình
    if (user.role === 'SUPER_ADMIN') {
      if (params.branchId) {
        where.branchId = params.branchId;
      }
    } else {
      if (!user.branchId) {
        throw new ForbiddenError('Tài khoản của bạn chưa được gán chi nhánh trực thuộc');
      }
      if (params.branchId && params.branchId !== user.branchId) {
        throw new ForbiddenError('Bạn không có quyền truy cập dữ liệu mua hàng của chi nhánh khác');
      }
      where.branchId = user.branchId;
    }

    if (params.status) {
      where.status = params.status;
    }

    if (params.search && params.search.trim()) {
      const term = params.search.trim();
      where.OR = [
        { poNumber: { contains: term, mode: 'insensitive' } },
        { supplierName: { contains: term, mode: 'insensitive' } },
        { notes: { contains: term, mode: 'insensitive' } },
      ];
    }

    const [total, purchaseOrders] = await Promise.all([
      prisma.purchaseOrder.count({ where }),
      prisma.purchaseOrder.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: 'desc' },
        include: {
          branch: { select: { id: true, name: true, code: true } },
          supplier: { select: { id: true, name: true, phone: true } },
          createdBy: { select: { id: true, fullName: true, role: true } },
          approvedBy: { select: { id: true, fullName: true, role: true } },
          items: {
            include: {
              ingredient: { select: { id: true, code: true, name: true, unit: true } },
            },
          },
          receipts: {
            select: {
              id: true,
              receiptNumber: true,
              deliveryNoteNumber: true,
              status: true,
              receivedAt: true,
            },
          },
        },
      }),
    ]);

    return {
      purchaseOrders,
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    };
  }

  /**
   * Lấy chi tiết một phiếu mua hàng
   */
  async getPurchaseOrderById(id: string, user: TokenPayload) {
    const po = await prisma.purchaseOrder.findUnique({
      where: { id },
      include: {
        branch: { select: { id: true, name: true, code: true, address: true, phone: true } },
        supplier: true,
        createdBy: { select: { id: true, fullName: true, role: true, email: true } },
        approvedBy: { select: { id: true, fullName: true, role: true } },
        completedBy: { select: { id: true, fullName: true, role: true } },
        cancelledBy: { select: { id: true, fullName: true, role: true } },
        items: {
          include: {
            ingredient: {
              select: { id: true, code: true, name: true, unit: true, costPrice: true },
            },
          },
        },
        receipts: {
          orderBy: { receivedAt: 'desc' },
          include: {
            receivedBy: { select: { id: true, fullName: true, role: true } },
            items: {
              include: {
                ingredient: { select: { id: true, code: true, name: true, unit: true } },
              },
            },
          },
        },
      },
    });

    if (!po) {
      throw new NotFoundError('Không tìm thấy phiếu mua hàng');
    }

    // Kiểm tra quyền truy cập theo chi nhánh
    if (user.role !== 'SUPER_ADMIN' && po.branchId !== user.branchId) {
      throw new ForbiddenError('Bạn không có quyền truy cập phiếu mua hàng của chi nhánh khác');
    }

    return po;
  }

  /**
   * Tạo mới phiếu mua hàng (DRAFT hoặc SUBMITTED)
   */
  async createPurchaseOrder(data: CreatePOInput, user: TokenPayload) {
    // 1. Xác định chi nhánh đích
    let targetBranchId: string;
    if (user.role === 'SUPER_ADMIN') {
      if (!data.branchId) {
        const firstBranch = await prisma.branch.findFirst({ select: { id: true } });
        if (!firstBranch) throw new BadRequestError('Chưa có chi nhánh nào trong hệ thống');
        targetBranchId = firstBranch.id;
      } else {
        const branchExists = await prisma.branch.findUnique({ where: { id: data.branchId } });
        if (!branchExists) throw new NotFoundError('Chi nhánh được chỉ định không tồn tại');
        targetBranchId = data.branchId;
      }
    } else {
      if (!user.branchId) {
        throw new ForbiddenError('Tài khoản của bạn chưa được gán chi nhánh trực thuộc');
      }
      if (data.branchId && data.branchId !== user.branchId) {
        throw new ForbiddenError('Bạn chỉ có quyền tạo phiếu mua hàng cho chi nhánh của mình');
      }
      targetBranchId = user.branchId;
    }

    // 2. Validate đầu vào cơ bản
    if (!data.supplierName || !data.supplierName.trim()) {
      throw new BadRequestError('Tên nhà cung cấp không được để trống');
    }

    if (!Array.isArray(data.items) || data.items.length === 0) {
      throw new BadRequestError('Phiếu mua hàng phải chứa ít nhất 1 mặt hàng nguyên liệu');
    }

    // Validate từng dòng mặt hàng (DEF-INV-04: chặn trùng lặp ingredientId và dùng Prisma.Decimal)
    let totalEstimated = new Prisma.Decimal(0);
    const seenIngredientIds = new Set<string>();
    const validatedItems: Array<{
      ingredientId: string;
      expectedQty: Prisma.Decimal;
      unitPrice: Prisma.Decimal;
      unit: string;
      notes?: string;
    }> = [];

    const ingredientIds = data.items.map((i) => i.ingredientId);
    const existingIngredients = await prisma.ingredient.findMany({
      where: { id: { in: ingredientIds } },
      select: { id: true, unit: true, name: true },
    });
    const ingredientMap = new Map(existingIngredients.map((i) => [i.id, i]));

    for (const item of data.items) {
      if (seenIngredientIds.has(item.ingredientId)) {
        throw new BadRequestError(
          `Nguyên liệu (ID: ${item.ingredientId}) bị trùng lặp trong danh sách đặt mua. Vui lòng gộp số lượng vào một dòng duy nhất.`
        );
      }
      seenIngredientIds.add(item.ingredientId);

      const ing = ingredientMap.get(item.ingredientId);
      if (!ing) {
        throw new NotFoundError(`Không tìm thấy nguyên liệu có ID: ${item.ingredientId}`);
      }

      let qtyDec: Prisma.Decimal;
      let priceDec: Prisma.Decimal;
      try {
        qtyDec = new Prisma.Decimal(item.expectedQty.toString());
        priceDec = new Prisma.Decimal(item.unitPrice.toString());
      } catch {
        throw new BadRequestError(`Số lượng hoặc đơn giá cho "${ing.name}" không hợp lệ`);
      }

      if (!qtyDec.isFinite() || qtyDec.lte(0)) {
        throw new BadRequestError(`Số lượng đặt mua cho "${ing.name}" phải lớn hơn 0`);
      }
      if (!priceDec.isFinite() || priceDec.isNegative()) {
        throw new BadRequestError(`Đơn giá cho "${ing.name}" không được âm`);
      }

      totalEstimated = totalEstimated.plus(qtyDec.mul(priceDec));
      validatedItems.push({
        ingredientId: item.ingredientId,
        expectedQty: qtyDec,
        unitPrice: priceDec,
        unit: item.unit || ing.unit,
        notes: item.notes?.trim() || undefined,
      });
    }

    const initialStatus = data.status === 'SUBMITTED' ? 'SUBMITTED' : 'DRAFT';

    // 3. Thực thi transaction sinh mã nguyên tử và lưu phiếu cùng các mặt hàng (DEF-OPS-04)
    const po = await prisma.$transaction(async (tx) => {
      const poNumber = await this.generatePONumberAtomic(tx);
      const createdPO = await tx.purchaseOrder.create({
        data: {
          poNumber,
          branchId: targetBranchId,
          supplierId: data.supplierId || null,
          supplierName: data.supplierName.trim(),
          status: initialStatus,
          totalEstimatedAmount: totalEstimated,
          totalActualAmount: 0,
          expectedDate: data.expectedDate ? new Date(data.expectedDate) : null,
          notes: data.notes?.trim() || null,
          createdById: user.userId,
          items: {
            create: validatedItems.map((item) => ({
              ingredientId: item.ingredientId,
              expectedQty: item.expectedQty,
              receivedQty: 0,
              unitPrice: item.unitPrice,
              unit: item.unit,
              status: 'PENDING',
              notes: item.notes || null,
            })),
          },
        },
        include: {
          branch: { select: { id: true, name: true, code: true } },
          items: {
            include: {
              ingredient: { select: { id: true, code: true, name: true, unit: true } },
            },
          },
          createdBy: { select: { id: true, fullName: true, role: true } },
        },
      });

      return createdPO;
    });

    try {
      realtimeEvents.notifyInventoryUpdated(targetBranchId, {
        eventType: 'PO_CREATED',
        poId: po.id,
        poNumber: po.poNumber,
        branchId: targetBranchId,
      });
    } catch {
      // Non-blocking realtime notification
    }

    return po;
  }

  /**
   * Cập nhật trạng thái phiếu mua hàng: SUBMIT, APPROVE, CANCEL
   */
  async updatePurchaseOrderStatus(
    id: string,
    action: 'SUBMIT' | 'APPROVE' | 'CANCEL',
    user: TokenPayload,
    data?: { cancelReason?: string }
  ) {
    const po = await prisma.purchaseOrder.findUnique({
      where: { id },
      include: { branch: true },
    });

    if (!po) {
      throw new NotFoundError('Không tìm thấy phiếu mua hàng');
    }

    // Kiểm tra quyền chi nhánh
    if (user.role !== 'SUPER_ADMIN' && po.branchId !== user.branchId) {
      throw new ForbiddenError('Bạn không có quyền thao tác trên phiếu của chi nhánh khác');
    }

    const now = new Date();

    if (action === 'SUBMIT') {
      if (po.status !== 'DRAFT') {
        throw new BadRequestError(`Phiếu đang ở trạng thái ${po.status}, chỉ phiếu DRAFT mới có thể gửi duyệt`);
      }

      const updated = await prisma.purchaseOrder.update({
        where: { id },
        data: { status: 'SUBMITTED' },
        include: {
          branch: true,
          items: { include: { ingredient: true } },
          createdBy: { select: { id: true, fullName: true, role: true } },
        },
      });
      try {
        realtimeEvents.notifyInventoryUpdated(po.branchId, {
          eventType: 'PO_SUBMIT',
          poId: updated.id,
          status: updated.status,
          branchId: po.branchId,
        });
      } catch {
        // Non-blocking realtime notification
      }
      void notificationService.dispatch({
        branchId: po.branchId,
        roles: ['MANAGER', 'SUPER_ADMIN', 'INVENTORY_MANAGER'],
        excludeUserId: user.userId,
        type: 'INVENTORY',
        title: `Phiếu nhập kho chờ duyệt: ${updated.poNumber}`,
        message: `Phiếu nhập từ ${updated.supplierName} đã được gửi lên để quản lý phê duyệt.`,
        link: `/inventory?tab=po`,
        dedupKey: `po-submit:${updated.id}`,
      });
      return updated;
    }

    if (action === 'APPROVE') {
      // Phân quyền bắt buộc: Chỉ Quản lý hoặc Super Admin được duyệt
      if (user.role !== 'MANAGER' && user.role !== 'SUPER_ADMIN') {
        throw new ForbiddenError('Chỉ Quản lý hoặc Super Admin mới có quyền phê duyệt phiếu mua hàng');
      }

      // DEF-SEC-06: Kiểm soát 4 mắt (Four-Eyes) — KHÔNG ngoại lệ cho SUPER_ADMIN
      if (po.createdById === user.userId) {
        throw new ForbiddenError(
          'Vi phạm nguyên tắc kiểm soát 4 mắt: Người tạo phiếu mua hàng không được phép tự phê duyệt phiếu của chính mình'
        );
      }

      if (po.status !== 'SUBMITTED' && po.status !== 'DRAFT') {
        throw new BadRequestError(`Không thể phê duyệt phiếu ở trạng thái ${po.status}`);
      }

      const updated = await prisma.purchaseOrder.update({
        where: { id },
        data: {
          status: 'APPROVED',
          approvedById: user.userId,
          approvedAt: now,
        },
        include: {
          branch: true,
          items: { include: { ingredient: true } },
          approvedBy: { select: { id: true, fullName: true, role: true } },
        },
      });
      try {
        realtimeEvents.notifyInventoryUpdated(po.branchId, {
          eventType: 'PO_APPROVE',
          poId: updated.id,
          status: updated.status,
          branchId: po.branchId,
        });
      } catch {
        // Non-blocking realtime notification
      }
      return updated;
    }

    if (action === 'CANCEL') {
      if (po.status === 'COMPLETED' || po.status === 'PARTIALLY_RECEIVED') {
        throw new BadRequestError('Không thể hủy phiếu đã tiếp nhận hàng hoặc đã hoàn tất');
      }

      if (po.status === 'CANCELLED') {
        throw new BadRequestError('Phiếu này đã bị hủy trước đó');
      }

      // Nếu phiếu đã được duyệt (APPROVED) hoặc đã gửi duyệt (SUBMITTED), chỉ Quản lý / Super Admin mới được hủy
      if (['SUBMITTED', 'APPROVED'].includes(po.status)) {
        if (user.role !== 'MANAGER' && user.role !== 'SUPER_ADMIN') {
          throw new ForbiddenError('Chỉ Quản lý hoặc Super Admin mới có quyền hủy phiếu đã gửi duyệt hoặc đã phê duyệt');
        }
      }

      const reason = data?.cancelReason?.trim() || 'Hủy theo yêu cầu người dùng';

      const updated = await prisma.purchaseOrder.update({
        where: { id },
        data: {
          status: 'CANCELLED',
          cancelledById: user.userId,
          cancelledAt: now,
          cancelReason: reason,
        },
        include: {
          branch: true,
          items: { include: { ingredient: true } },
          cancelledBy: { select: { id: true, fullName: true, role: true } },
        },
      });
      try {
        realtimeEvents.notifyInventoryUpdated(po.branchId, {
          eventType: 'PO_CANCEL',
          poId: updated.id,
          status: updated.status,
          branchId: po.branchId,
        });
      } catch {
        // Non-blocking realtime notification
      }
      return updated;
    }

    throw new BadRequestError(`Hành động không hợp lệ: ${action}`);
  }

  /**
   * Lấy lịch sử các đợt nhận hàng (Receipts) của một phiếu mua hàng
   */
  async getPurchaseOrderReceipts(purchaseOrderId: string, user: TokenPayload) {
    const po = await prisma.purchaseOrder.findUnique({
      where: { id: purchaseOrderId },
      select: { id: true, branchId: true },
    });

    if (!po) {
      throw new NotFoundError('Không tìm thấy phiếu mua hàng');
    }

    if (user.role !== 'SUPER_ADMIN' && po.branchId !== user.branchId) {
      throw new ForbiddenError('Bạn không có quyền xem lịch sử nhận hàng của chi nhánh khác');
    }

    const receipts = await prisma.purchaseOrderReceipt.findMany({
      where: { purchaseOrderId },
      orderBy: { receivedAt: 'desc' },
      include: {
        receivedBy: { select: { id: true, fullName: true, role: true } },
        items: {
          include: {
            ingredient: { select: { id: true, code: true, name: true, unit: true } },
            purchaseOrderItem: { select: { id: true, expectedQty: true, unitPrice: true } },
          },
        },
      },
    });

    return receipts;
  }

  /**
   * Tiếp nhận hàng hóa nguyên tử (Atomic Receiving) theo phiếu mua hàng
   * - Tuân thủ Transaction Isolation: READ COMMITTED
   * - Thu giữ Transaction-level Advisory Lock trên chi nhánh
   * - Kiểm tra trạng thái Operational Freeze của chi nhánh
   * - Khóa các hàng BranchInventory có liên quan theo thứ tự ingredientId ASC
   * - Tính toán giá vốn bình quân gia quyền di động (Moving Average Cost - MAC)
   * - Cập nhật BranchInventory.currentStock và tạo bút toán InventoryMovement IMPORT
   * - Cập nhật số lượng lũy kế receivedQty của PurchaseOrderItem
   * - Cập nhật trạng thái phiếu mua hàng sang PARTIALLY_RECEIVED hoặc COMPLETED
   * - Hỗ trợ Idempotency qua idempotencyKey chống ghi trùng
   */
  async receivePurchaseOrderItems(
    purchaseOrderId: string,
    input: ReceivePOInput,
    user: TokenPayload
  ) {
    if (!input.items || input.items.length === 0) {
      throw new BadRequestError('Danh sách mặt hàng tiếp nhận không được để trống');
    }

    // 1. Kiểm tra tồn tại và phân quyền sơ bộ
    const initialPO = await prisma.purchaseOrder.findUnique({
      where: { id: purchaseOrderId },
      select: { id: true, branchId: true, status: true, poNumber: true },
    });

    if (!initialPO) {
      throw new NotFoundError('Không tìm thấy phiếu mua hàng');
    }

    if (user.role !== 'SUPER_ADMIN' && (!user.branchId || initialPO.branchId !== user.branchId)) {
      throw new ForbiddenError('Bạn không có quyền tiếp nhận hàng cho chi nhánh khác');
    }

    // Kiểm tra Idempotency nếu đã thực hiện trước đó (bảo vệ chống va chạm cross-branch / cross-PO)
    if (input.idempotencyKey) {
      const existingReceipt = await prisma.purchaseOrderReceipt.findUnique({
        where: { idempotencyKey: input.idempotencyKey },
        include: {
          receivedBy: { select: { id: true, fullName: true, role: true } },
          items: {
            include: {
              ingredient: { select: { id: true, code: true, name: true, unit: true } },
            },
          },
        },
      });

      if (existingReceipt) {
        if (existingReceipt.branchId !== initialPO.branchId || existingReceipt.purchaseOrderId !== purchaseOrderId) {
          throw new ConflictError('Idempotency key đã được sử dụng cho phiếu nhận hàng hoặc chi nhánh khác');
        }
        return existingReceipt;
      }
    }

    const receiptResult = await prisma.$transaction(
      async (tx) => {
        // 2. Thu giữ Advisory Lock chi nhánh bảo đảm tuần tự hóa các luồng ghi kho
        await acquireBranchAdvisoryLock(tx, initialPO.branchId);

        // 3. Kiểm tra trạng thái đóng băng kho (Operational Freeze)
        await assertBranchNotFrozen(tx, initialPO.branchId);

        // 4. Khóa độc quyền bản ghi PurchaseOrder (FOR UPDATE) để đọc dữ liệu mới nhất
        await tx.$queryRaw`SELECT id FROM "PurchaseOrder" WHERE id = ${purchaseOrderId} FOR UPDATE;`;

        const po = await tx.purchaseOrder.findUnique({
          where: { id: purchaseOrderId },
          include: {
            items: {
              include: {
                ingredient: true,
              },
            },
          },
        });

        if (!po) {
          throw new NotFoundError('Không tìm thấy phiếu mua hàng');
        }

        if (po.status !== 'APPROVED' && po.status !== 'PARTIALLY_RECEIVED') {
          throw new BadRequestError(
            `Không thể tiếp nhận hàng cho phiếu mua hàng ở trạng thái ${po.status}. Phiếu phải ở trạng thái APPROVED hoặc PARTIALLY_RECEIVED.`
          );
        }

        // 5. Khóa các dòng BranchInventory liên quan theo thứ tự ingredientId ASC
        const poIngredientIds = po.items.map((it) => it.ingredientId);
        await lockBranchInventoryRows(tx, po.branchId, poIngredientIds);

        // Map PO Items
        const poItemMap = new Map(po.items.map((pi) => [pi.id, pi]));

        // DEF-INV-04: Validate trùng lặp purchaseOrderItemId, đơn giá âm, tổng số lượng > 0 và không vượt remainingQty
        const seenPoItemIds = new Set<string>();
        let grandTotalBatchQty = new Prisma.Decimal(0);

        for (const itemInput of input.items) {
          if (seenPoItemIds.has(itemInput.purchaseOrderItemId)) {
            throw new BadRequestError(
              `Dòng mặt hàng ID ${itemInput.purchaseOrderItemId} bị trùng lặp trong cùng đợt nhận hàng. Vui lòng gộp số lượng vào một dòng duy nhất.`
            );
          }
          seenPoItemIds.add(itemInput.purchaseOrderItemId);

          const poItem = poItemMap.get(itemInput.purchaseOrderItemId);
          if (!poItem) {
            throw new BadRequestError(
              `Mặt hàng ID ${itemInput.purchaseOrderItemId} không thuộc phiếu mua hàng này`
            );
          }

          const receivedQty = new Prisma.Decimal(itemInput.receivedQty.toString());
          const rejectedQty = new Prisma.Decimal((itemInput.rejectedQty || 0).toString());

          if (!receivedQty.isFinite() || receivedQty.isNegative()) {
            throw new BadRequestError(`Số lượng nhận của mặt hàng ${poItem.ingredient.name} không được âm`);
          }
          if (!rejectedQty.isFinite() || rejectedQty.isNegative()) {
            throw new BadRequestError(`Số lượng từ chối của mặt hàng ${poItem.ingredient.name} không được âm`);
          }

          if (itemInput.actualUnitPrice !== undefined) {
            const actualPriceDec = new Prisma.Decimal(itemInput.actualUnitPrice.toString());
            if (!actualPriceDec.isFinite() || actualPriceDec.isNegative()) {
              throw new BadRequestError(`Đơn giá thực nhận của mặt hàng ${poItem.ingredient.name} không được âm`);
            }
          }

          const remainingQty = new Prisma.Decimal(poItem.expectedQty.toString()).minus(
            new Prisma.Decimal(poItem.receivedQty.toString())
          );

          const totalThisBatch = receivedQty.plus(rejectedQty);
          grandTotalBatchQty = grandTotalBatchQty.plus(totalThisBatch);
          if (totalThisBatch.gt(remainingQty)) {
            throw new BadRequestError(
              `Tổng số lượng nhận và từ chối (${totalThisBatch} ${poItem.unit}) vượt quá số lượng đặt còn lại (${remainingQty} ${poItem.unit}) của mặt hàng "${poItem.ingredient.name}"`
            );
          }
        }

        if (grandTotalBatchQty.lte(0)) {
          throw new BadRequestError('Tổng số lượng tiếp nhận/từ chối trong đợt nhận hàng phải lớn hơn 0');
        }

        // 6. Tạo mã đợt nhận hàng REC-PO-YYYYMM-XXXX-XX
        const receiptCount = await tx.purchaseOrderReceipt.count({
          where: { purchaseOrderId: po.id },
        });
        const receiptNumber = `REC-${po.poNumber}-${String(receiptCount + 1).padStart(2, '0')}`;
        const idempotencyKey = input.idempotencyKey || `rec-${po.id}-${Date.now()}`;

        // 7. Tạo bản ghi PurchaseOrderReceipt
        const receipt = await tx.purchaseOrderReceipt.create({
          data: {
            receiptNumber,
            purchaseOrderId: po.id,
            branchId: po.branchId,
            deliveryNoteNumber: input.deliveryNoteNumber || null,
            status: 'RECEIVED',
            receivedById: user.userId,
            notes: input.notes || null,
            idempotencyKey,
            items: {
              create: input.items.map((it) => {
                const poItem = poItemMap.get(it.purchaseOrderItemId)!;
                const actualUnitPrice =
                  it.actualUnitPrice !== undefined
                    ? new Prisma.Decimal(it.actualUnitPrice.toString())
                    : poItem.unitPrice;

                return {
                  purchaseOrderItemId: it.purchaseOrderItemId,
                  ingredientId: poItem.ingredientId,
                  receivedQty: new Prisma.Decimal(it.receivedQty.toString()),
                  rejectedQty: new Prisma.Decimal((it.rejectedQty || 0).toString()),
                  rejectionReason: it.rejectionReason || null,
                  actualUnitPrice,
                  notes: it.notes || null,
                };
              }),
            },
          },
          include: {
            items: {
              include: {
                ingredient: true,
              },
            },
            receivedBy: { select: { id: true, fullName: true, role: true } },
          },
        });

        // 8. Cập nhật tồn kho BranchInventory và tạo InventoryMovement IMPORT
        let batchTotalActualAmount = new Prisma.Decimal(0);

        for (const receiptItem of receipt.items) {
          const poItem = poItemMap.get(receiptItem.purchaseOrderItemId)!;
          const acceptedQty = new Prisma.Decimal(receiptItem.receivedQty.toString());
          const actualUnitPrice = new Prisma.Decimal(receiptItem.actualUnitPrice.toString());

          if (acceptedQty.gt(0)) {
            const itemTotal = acceptedQty.mul(actualUnitPrice);
            batchTotalActualAmount = batchTotalActualAmount.plus(itemTotal);

            const existingBI = await tx.branchInventory.findUnique({
              where: {
                branchId_ingredientId: {
                  branchId: po.branchId,
                  ingredientId: receiptItem.ingredientId,
                },
              },
            });

            const oldStock = existingBI ? new Prisma.Decimal(existingBI.currentStock.toString()) : new Prisma.Decimal(0);
            const oldAvgCost = existingBI ? new Prisma.Decimal(existingBI.averageCost.toString()) : new Prisma.Decimal(0);
            const newStock = oldStock.plus(acceptedQty);

            // Công thức tính giá vốn bình quân gia quyền di động (Moving Average Cost)
            let newAverageCost = actualUnitPrice;
            if (newStock.gt(0)) {
              newAverageCost = oldStock.mul(oldAvgCost).plus(acceptedQty.mul(actualUnitPrice)).div(newStock);
            }

            // Cập nhật tồn kho chi nhánh
            await tx.branchInventory.upsert({
              where: {
                branchId_ingredientId: {
                  branchId: po.branchId,
                  ingredientId: receiptItem.ingredientId,
                },
              },
              update: {
                currentStock: newStock,
                averageCost: newAverageCost,
                lastPurchasePrice: actualUnitPrice,
              },
              create: {
                branchId: po.branchId,
                ingredientId: receiptItem.ingredientId,
                currentStock: newStock,
                averageCost: newAverageCost,
                lastPurchasePrice: actualUnitPrice,
              },
            });

            // Ghi nhận biến động kho vào sổ cái InventoryMovement
            await tx.inventoryMovement.create({
              data: {
                ingredientId: receiptItem.ingredientId,
                branchId: po.branchId,
                type: 'IMPORT',
                quantity: acceptedQty,
                balanceBefore: oldStock,
                balanceAfter: newStock,
                unitPrice: actualUnitPrice,
                unitCost: newAverageCost,
                referenceType: 'PURCHASE_RECEIPT',
                referenceId: receipt.id,
                createdById: user.userId,
                reason: `Nhập kho từ phiếu mua hàng ${po.poNumber} [Đợt ${receipt.receiptNumber}]`,
              },
            });
          }

          // Cập nhật receivedQty của PurchaseOrderItem
          const updatedReceivedQty = new Prisma.Decimal(poItem.receivedQty.toString()).plus(acceptedQty);
          const isItemCompleted = updatedReceivedQty.gte(new Prisma.Decimal(poItem.expectedQty.toString()));

          await tx.purchaseOrderItem.update({
            where: { id: poItem.id },
            data: {
              receivedQty: updatedReceivedQty,
              status: isItemCompleted ? 'COMPLETED' : 'PARTIALLY_RECEIVED',
            },
          });
        }

        // 9. Cập nhật PurchaseOrder status và totalActualAmount
        const allPOItems = await tx.purchaseOrderItem.findMany({
          where: { purchaseOrderId: po.id },
        });

        const isAllItemsCompleted = allPOItems.every((pi) =>
          new Prisma.Decimal(pi.receivedQty.toString()).gte(new Prisma.Decimal(pi.expectedQty.toString()))
        );

        const newPOStatus = isAllItemsCompleted ? 'COMPLETED' : 'PARTIALLY_RECEIVED';
        const newTotalActualAmount = new Prisma.Decimal(po.totalActualAmount.toString()).plus(batchTotalActualAmount);

        await tx.purchaseOrder.update({
          where: { id: po.id },
          data: {
            status: newPOStatus,
            totalActualAmount: newTotalActualAmount,
            completedById: isAllItemsCompleted ? user.userId : po.completedById,
            completedAt: isAllItemsCompleted ? new Date() : po.completedAt,
          },
        });

        return receipt;
      },
      {
        timeout: 30000,
        isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted,
      }
    );

    try {
      realtimeEvents.notifyInventoryUpdated(initialPO.branchId, {
        eventType: 'PO_RECEIVED',
        poId: purchaseOrderId,
        branchId: initialPO.branchId,
      });
    } catch {
      // Non-blocking realtime notification
    }

    return receiptResult;
  }
}

export const purchaseOrderService = new PurchaseOrderService();

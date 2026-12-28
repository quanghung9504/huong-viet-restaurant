import { prisma } from '../../lib/prisma.js';
import { NotFoundError, BadRequestError, ForbiddenError, ConflictError } from '../../lib/errors.js';
import { TokenPayload } from '../../lib/jwt.js';
import { Prisma } from '@prisma/client';
import { acquireBranchAdvisoryLock, lockBranchInventoryRows } from './inventory-lock.helper.js';
import { realtimeEvents } from '../../realtime/socket.js';
import { notificationService } from '../notifications/notification.service.js';

export interface CreateStocktakeInput {
  branchId?: string;
  notes?: string;
  cutoffAt?: string | Date;
  ingredientIds?: string[];
  createIdempotencyKey?: string;
  confirmKitchenClosed?: boolean;
}

export interface UpdateStocktakeItemsInput {
  items: Array<{
    ingredientId: string;
    actualQty: number | string | Prisma.Decimal;
    notes?: string;
  }>;
}

export class StocktakeService {
  /**
   * Sinh mã phiên kiểm kê duy nhất nguyên tử theo định dạng STK-YYYYMM-XXXX (DEF-OPS-04)
   */
  private async generateSessionNumberAtomic(tx: Prisma.TransactionClient): Promise<string> {
    const now = new Date();
    const yearMonth = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}`;
    const prefix = `STK-${yearMonth}-`;

    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${'seq:stocktake:' + yearMonth}));`;

    const latest = await tx.stocktakeSession.findFirst({
      where: { sessionNumber: { startsWith: prefix } },
      orderBy: { sessionNumber: 'desc' },
      select: { sessionNumber: true },
    });

    let nextSeq = 1;
    if (latest?.sessionNumber) {
      const tail = latest.sessionNumber.slice(prefix.length);
      const parsed = parseInt(tail, 10);
      if (!isNaN(parsed) && parsed >= 1) {
        nextSeq = parsed + 1;
      }
    }

    return `${prefix}${String(nextSeq).padStart(4, '0')}`;
  }

  /**
   * Lấy danh sách các phiên kiểm kê có phân trang và lọc theo chi nhánh
   */
  async getStocktakeSessions(
    params: {
      branchId?: string;
      status?: string;
      page?: number;
      limit?: number;
    },
    user: TokenPayload
  ) {
    const page = Math.max(1, params.page || 1);
    const limit = Math.min(50, Math.max(1, params.limit || 10));
    const skip = (page - 1) * limit;

    const where: Prisma.StocktakeSessionWhereInput = {};

    // Branch isolation: Nếu không phải SUPER_ADMIN thì chỉ xem được chi nhánh của mình (Fail-Closed)
    if (user.role === 'SUPER_ADMIN') {
      if (params.branchId) {
        where.branchId = params.branchId;
      }
    } else {
      if (!user.branchId) {
        throw new ForbiddenError('Tài khoản nhân viên chưa được gán chi nhánh quản lý');
      }
      where.branchId = user.branchId;
    }

    if (params.status) {
      where.status = params.status as any;
    }

    const [total, sessions] = await Promise.all([
      prisma.stocktakeSession.count({ where }),
      prisma.stocktakeSession.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: 'desc' },
        include: {
          branch: { select: { id: true, name: true, code: true } },
          createdBy: { select: { id: true, fullName: true, role: true } },
          submittedBy: { select: { id: true, fullName: true, role: true } },
          approvedBy: { select: { id: true, fullName: true, role: true } },
          reopenedBy: { select: { id: true, fullName: true, role: true } },
          postedBy: { select: { id: true, fullName: true, role: true } },
          finalizedBy: { select: { id: true, fullName: true, role: true } },
          _count: { select: { items: true } },
        },
      }),
    ]);

    return {
      sessions,
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    };
  }

  /**
   * Lấy chi tiết một phiên kiểm kê kèm toàn bộ danh sách mặt hàng và số liệu snapshot
   */
  async getStocktakeSessionById(id: string, user: TokenPayload) {
    const session = await prisma.stocktakeSession.findUnique({
      where: { id },
      include: {
        branch: { select: { id: true, name: true, code: true } },
        createdBy: { select: { id: true, fullName: true, role: true } },
        submittedBy: { select: { id: true, fullName: true, role: true } },
        approvedBy: { select: { id: true, fullName: true, role: true } },
        reopenedBy: { select: { id: true, fullName: true, role: true } },
        postedBy: { select: { id: true, fullName: true, role: true } },
        finalizedBy: { select: { id: true, fullName: true, role: true } },
        items: {
          include: {
            ingredient: {
              select: {
                id: true,
                code: true,
                name: true,
                unit: true,
                minStockAlert: true,
              },
            },
          },
          orderBy: {
            ingredient: { name: 'asc' },
          },
        },
      },
    });

    if (!session) {
      throw new NotFoundError('Không tìm thấy phiên kiểm kê yêu cầu');
    }

    // Branch isolation check
    if (user.role !== 'SUPER_ADMIN' && user.branchId !== session.branchId) {
      throw new ForbiddenError('Bạn không có quyền truy cập phiên kiểm kê của chi nhánh khác');
    }

    return session;
  }

  /**
   * Tạo phiên kiểm kê mới (DRAFT)
   * Tự động snapshot tồn hệ thống và giá vốn hiện hành của các nguyên liệu
   * Hỗ trợ Idempotency qua createIdempotencyKey (F-02)
   * Khóa phiên hoạt động để bảo đảm tính nhất quán Cutoff (F-04)
   * Tính toán hoàn toàn trên Prisma.Decimal độ chính xác cao (F-01)
   */
  async createStocktakeSession(input: CreateStocktakeInput, user: TokenPayload) {
    let targetBranchId: string;

    if (user.role === 'SUPER_ADMIN') {
      if (!input.branchId && !user.branchId) {
        throw new BadRequestError('Vui lòng chỉ định branchId cho phiên kiểm kê');
      }
      targetBranchId = (input.branchId || user.branchId)!;
    } else {
      if (!user.branchId) {
        throw new ForbiddenError('Tài khoản của bạn chưa được liên kết với chi nhánh nào');
      }
      if (input.branchId && input.branchId !== user.branchId) {
        throw new ForbiddenError('Bạn chỉ có quyền tạo phiên kiểm kê cho chi nhánh của mình');
      }
      targetBranchId = user.branchId;
    }

    // F-02: Kiểm tra Idempotency trước khi xử lý
    if (input.createIdempotencyKey) {
      const existingSession = await prisma.stocktakeSession.findUnique({
        where: { createIdempotencyKey: input.createIdempotencyKey },
        include: {
          branch: { select: { id: true, name: true, code: true } },
          createdBy: { select: { id: true, fullName: true, role: true } },
          submittedBy: { select: { id: true, fullName: true, role: true } },
          approvedBy: { select: { id: true, fullName: true, role: true } },
          reopenedBy: { select: { id: true, fullName: true, role: true } },
          postedBy: { select: { id: true, fullName: true, role: true } },
          finalizedBy: { select: { id: true, fullName: true, role: true } },
          items: {
            include: {
              ingredient: { select: { id: true, code: true, name: true, unit: true } },
            },
          },
        },
      });

      if (existingSession) {
        if (existingSession.branchId !== targetBranchId) {
          throw new BadRequestError(
            `Khóa tạo lặp (createIdempotencyKey) '${input.createIdempotencyKey}' đã được sử dụng cho chi nhánh khác`
          );
        }
        return existingSession;
      }
    }

    // F-04 & DEF-INV-03: Khóa phiên kiểm kê hoạt động — bao gồm cả APPROVED
    const activeSession = await prisma.stocktakeSession.findFirst({
      where: {
        branchId: targetBranchId,
        status: { in: ['DRAFT', 'COUNTING', 'SUBMITTED', 'APPROVED'] },
      },
      select: { id: true, sessionNumber: true, status: true },
    });

    if (activeSession) {
      throw new BadRequestError(
        `Chi nhánh đang có phiên kiểm kê chưa hoàn tất (${activeSession.sessionNumber} - ${activeSession.status}). Vui lòng hoàn thành hoặc hủy phiên trước khi tạo phiên mới.`
      );
    }

    const branch = await prisma.branch.findUnique({
      where: { id: targetBranchId },
    });
    if (!branch) {
      throw new NotFoundError('Không tìm thấy chi nhánh');
    }

    // Lấy danh sách nguyên liệu để snapshot
    const ingredientWhere: Prisma.IngredientWhereInput = {};
    if (input.ingredientIds && input.ingredientIds.length > 0) {
      ingredientWhere.id = { in: input.ingredientIds };
    }

    const ingredients = await prisma.ingredient.findMany({
      where: ingredientWhere,
      select: {
        id: true,
        name: true,
        unit: true,
        costPrice: true,
        currentStock: true,
      },
    });

    if (ingredients.length === 0) {
      throw new BadRequestError('Không tìm thấy nguyên liệu nào để tạo danh mục kiểm kê');
    }

    // Lấy dữ liệu BranchInventory hiện có của chi nhánh này (nếu đã có)
    const existingBranchStocks = await prisma.branchInventory.findMany({
      where: {
        branchId: targetBranchId,
        ingredientId: { in: ingredients.map((i) => i.id) },
      },
    });

    const branchStockMap = new Map<string, { currentStock: Prisma.Decimal; averageCost: Prisma.Decimal }>();
    for (const bs of existingBranchStocks) {
      branchStockMap.set(bs.ingredientId, {
        currentStock: bs.currentStock,
        averageCost: bs.averageCost,
      });
    }

    const cutoffAt = input.cutoffAt ? new Date(input.cutoffAt) : new Date();

    // Chuẩn bị snapshot dòng kiểm đếm với toàn bộ phép tính Decimal thuần túy (F-01)
    const itemsData = ingredients.map((ing) => {
      const bStock = branchStockMap.get(ing.id);
      const systemQty = bStock ? bStock.currentStock : new Prisma.Decimal(0);
      const unitCost = bStock && bStock.averageCost.gt(0) ? bStock.averageCost : ing.costPrice;
      const actualQty = new Prisma.Decimal(0);
      const varianceQty = actualQty.minus(systemQty);
      const varianceAmount = varianceQty.mul(unitCost);

      return {
        ingredientId: ing.id,
        systemQtySnapshot: systemQty,
        actualQty,
        varianceQty,
        unit: ing.unit,
        unitCostSnapshot: unitCost,
        varianceAmount,
        notes: null,
      };
    });

    const totalVarianceQty = itemsData.reduce(
      (acc, it) => acc.plus(it.varianceQty),
      new Prisma.Decimal(0)
    );
    const totalVarianceAmount = itemsData.reduce(
      (acc, it) => acc.plus(it.varianceAmount),
      new Prisma.Decimal(0)
    );

    let sessionNotes = input.notes || null;
    if (input.confirmKitchenClosed) {
      sessionNotes = sessionNotes
        ? `${sessionNotes} [Xác nhận bếp ngừng hoạt động: Đã xác nhận]`
        : `[Xác nhận bếp ngừng hoạt động: Đã xác nhận]`;
    }

    try {
      const newSession = await prisma.$transaction(async (tx) => {
        const sessionNumber = await this.generateSessionNumberAtomic(tx);
        return await tx.stocktakeSession.create({
          data: {
            sessionNumber,
            branchId: targetBranchId,
            status: 'DRAFT',
            cutoffAt,
            startedAt: new Date(),
            createdById: user.userId,
            notes: sessionNotes,
            createIdempotencyKey: input.createIdempotencyKey || null,
            totalItems: itemsData.length,
            totalVarianceQty,
            totalVarianceAmount,
            items: {
              create: itemsData.map((it) => ({
                ingredientId: it.ingredientId,
                systemQtySnapshot: it.systemQtySnapshot,
                actualQty: it.actualQty,
                varianceQty: it.varianceQty,
                unit: it.unit,
                unitCostSnapshot: it.unitCostSnapshot,
                varianceAmount: it.varianceAmount,
                notes: it.notes,
              })),
            },
          },
          include: {
            branch: { select: { id: true, name: true, code: true } },
            createdBy: { select: { id: true, fullName: true, role: true } },
            submittedBy: { select: { id: true, fullName: true, role: true } },
            approvedBy: { select: { id: true, fullName: true, role: true } },
            reopenedBy: { select: { id: true, fullName: true, role: true } },
            postedBy: { select: { id: true, fullName: true, role: true } },
            finalizedBy: { select: { id: true, fullName: true, role: true } },
            items: {
              include: {
                ingredient: { select: { id: true, code: true, name: true, unit: true } },
              },
            },
          },
        });
      });

      try {
        realtimeEvents.notifyInventoryUpdated(targetBranchId, {
          eventType: 'STOCKTAKE_CREATED',
          sessionId: newSession.id,
          branchId: targetBranchId,
        });
      } catch {
        // Non-blocking realtime notification
      }

      return newSession;
    } catch (error: any) {
      // Bắt xung đột tranh chấp race condition đồng thời
      if (error.code === 'P2002') {
        if (input.createIdempotencyKey) {
          const existingSession = await prisma.stocktakeSession.findUnique({
            where: { createIdempotencyKey: input.createIdempotencyKey },
            include: {
              branch: { select: { id: true, name: true, code: true } },
              createdBy: { select: { id: true, fullName: true, role: true } },
              submittedBy: { select: { id: true, fullName: true, role: true } },
              approvedBy: { select: { id: true, fullName: true, role: true } },
              reopenedBy: { select: { id: true, fullName: true, role: true } },
              postedBy: { select: { id: true, fullName: true, role: true } },
              finalizedBy: { select: { id: true, fullName: true, role: true } },
              items: {
                include: {
                  ingredient: { select: { id: true, code: true, name: true, unit: true } },
                },
              },
            },
          });
          if (existingSession) {
            return existingSession;
          }
        }
        throw new ConflictError('Chi nhánh đã có một phiên kiểm kê đang hoạt động (Xung đột tranh chấp đồng thời)');
      }
      throw error;
    }
  }

  /**
   * Cập nhật số liệu kiểm đếm thực tế (COUNTING)
   * Chỉ cho phép sửa khi phiên ở trạng thái DRAFT hoặc COUNTING
   * Tự động tính chênh lệch Decimal: varianceQty = actualQty - systemQtySnapshot (F-01)
   */
  async updateStocktakeItems(id: string, input: UpdateStocktakeItemsInput, user: TokenPayload) {
    const session = await prisma.stocktakeSession.findUnique({
      where: { id },
      include: { items: true },
    });

    if (!session) {
      throw new NotFoundError('Không tìm thấy phiên kiểm kê');
    }

    if (user.role !== 'SUPER_ADMIN' && user.branchId !== session.branchId) {
      throw new ForbiddenError('Bạn không có quyền chỉnh sửa phiên kiểm kê của chi nhánh khác');
    }

    if (session.status !== 'DRAFT' && session.status !== 'COUNTING') {
      throw new BadRequestError(`Không thể chỉnh sửa số liệu kiểm kê khi phiên đang ở trạng thái ${session.status}`);
    }

    if (!input.items || input.items.length === 0) {
      throw new BadRequestError('Danh sách mặt hàng kiểm đếm không được để trống');
    }

    // Map các item hiện có
    const currentItemsMap = new Map(session.items.map((it) => [it.ingredientId, it]));

    await prisma.$transaction(async (tx) => {
      // Thu giữ Advisory Lock của chi nhánh để đồng bộ
      await acquireBranchAdvisoryLock(tx, session.branchId);

      // DEF-INV-03: Đọc lại trạng thái mới nhất bên trong lock; nếu chuyển từ DRAFT -> COUNTING thì refresh snapshot sống
      const freshSession = await tx.stocktakeSession.findUnique({
        where: { id },
        include: { items: true },
      });
      if (!freshSession || (freshSession.status !== 'DRAFT' && freshSession.status !== 'COUNTING')) {
        throw new BadRequestError(
          `Không thể chỉnh sửa số liệu kiểm kê khi phiên đang ở trạng thái ${freshSession?.status || session.status}`
        );
      }

      const freshItemsMap = new Map(freshSession.items.map((it) => [it.ingredientId, it]));

      if (freshSession.status === 'DRAFT') {
        const ingIds = freshSession.items.map((i) => i.ingredientId);
        const branchStocks = await tx.branchInventory.findMany({
          where: {
            branchId: freshSession.branchId,
            ingredientId: { in: ingIds },
          },
        });
        const stockMap = new Map(branchStocks.map((s) => [s.ingredientId, s]));
        for (const it of freshSession.items) {
          const bStock = stockMap.get(it.ingredientId);
          const freshSystemQty = bStock ? bStock.currentStock : new Prisma.Decimal(0);
          const freshUnitCost = bStock && bStock.averageCost.gt(0) ? bStock.averageCost : it.unitCostSnapshot;
          const newVarQty = it.actualQty.minus(freshSystemQty);
          const newVarAmt = newVarQty.mul(freshUnitCost);
          await tx.stocktakeItem.update({
            where: { id: it.id },
            data: {
              systemQtySnapshot: freshSystemQty,
              unitCostSnapshot: freshUnitCost,
              varianceQty: newVarQty,
              varianceAmount: newVarAmt,
            },
          });
          it.systemQtySnapshot = freshSystemQty;
          it.unitCostSnapshot = freshUnitCost;
        }
      }

      for (const itemInput of input.items) {
        const actualQty = new Prisma.Decimal(itemInput.actualQty.toString());
        if (actualQty.isNegative()) {
          throw new BadRequestError(`Số lượng kiểm đếm thực tế không được âm (Mã NL: ${itemInput.ingredientId})`);
        }

        const existingItem = freshItemsMap.get(itemInput.ingredientId);
        if (!existingItem) {
          throw new BadRequestError(`Nguyên liệu ID ${itemInput.ingredientId} không nằm trong danh mục phiên kiểm kê này`);
        }

        const systemQty = existingItem.systemQtySnapshot;
        const varianceQty = actualQty.minus(systemQty);
        const unitCost = existingItem.unitCostSnapshot;
        const varianceAmount = varianceQty.mul(unitCost);

        await tx.stocktakeItem.update({
          where: { id: existingItem.id },
          data: {
            actualQty,
            varianceQty,
            varianceAmount,
            notes: itemInput.notes !== undefined ? itemInput.notes : existingItem.notes,
          },
        });
      }

      // Đọc lại toàn bộ items để tính tổng
      const updatedItems = await tx.stocktakeItem.findMany({
        where: { stocktakeSessionId: id },
      });

      const totalVarianceQty = updatedItems.reduce((acc, it) => acc.plus(it.varianceQty), new Prisma.Decimal(0));
      const totalVarianceAmount = updatedItems.reduce((acc, it) => acc.plus(it.varianceAmount), new Prisma.Decimal(0));

      await tx.stocktakeSession.update({
        where: { id },
        data: {
          status: 'COUNTING',
          totalVarianceQty,
          totalVarianceAmount,
        },
      });
    });

    try {
      realtimeEvents.notifyInventoryUpdated(session.branchId, {
        eventType: 'STOCKTAKE_ITEMS_UPDATED',
        sessionId: id,
        branchId: session.branchId,
      });
    } catch {
      // Non-blocking realtime notification
    }

    return this.getStocktakeSessionById(id, user);
  }

  /**
   * Chuyển trạng thái từ DRAFT sang COUNTING (Khởi động kiểm đếm thực tế)
   * Triển khai trong một transaction:
   * 1. Thu giữ Advisory Lock của chi nhánh
   * 2. Khóa phiên kiểm kê
   * 3. Xác nhận trạng thái DRAFT
   * 4. Kiểm tra xung đột phiên khác
   * 5. Chụp snapshot BranchInventory tươi mới nhất tại thời điểm bấm bắt đầu kiểm đếm
   * 6. Chuyển trạng thái sang COUNTING (kích hoạt Operational Freeze)
   */
  async startCounting(id: string, user: TokenPayload) {
    const session = await prisma.stocktakeSession.findUnique({
      where: { id },
      include: { items: true },
    });

    if (!session) {
      throw new NotFoundError('Không tìm thấy phiên kiểm kê');
    }

    if (user.role !== 'SUPER_ADMIN' && user.branchId !== session.branchId) {
      throw new ForbiddenError('Bạn không có quyền thao tác trên phiên kiểm kê của chi nhánh khác');
    }

    if (session.status !== 'DRAFT') {
      if (session.status === 'COUNTING') {
        return this.getStocktakeSessionById(id, user);
      }
      throw new BadRequestError(`Chỉ có thể bắt đầu kiểm đếm cho phiên ở trạng thái DRAFT (Hiện tại: ${session.status})`);
    }

    await prisma.$transaction(async (tx) => {
      // 1. Thu giữ Advisory Lock của chi nhánh
      await acquireBranchAdvisoryLock(tx, session.branchId);

      // 2. Kiểm tra xung đột phiên khác
      const conflictSession = await tx.stocktakeSession.findFirst({
        where: {
          branchId: session.branchId,
          status: { in: ['COUNTING', 'SUBMITTED', 'APPROVED'] },
          id: { not: id },
        },
      });

      if (conflictSession) {
        throw new BadRequestError(
          `Chi nhánh đang có phiên kiểm kê khác đang hoạt động (${conflictSession.sessionNumber} - ${conflictSession.status})`
        );
      }

      // 3. Chụp snapshot BranchInventory tươi mới nhất tại thời điểm bắt đầu kiểm đếm
      const ingIds = session.items.map((i) => i.ingredientId);
      const branchStocks = await tx.branchInventory.findMany({
        where: {
          branchId: session.branchId,
          ingredientId: { in: ingIds },
        },
      });

      const stockMap = new Map(branchStocks.map((s) => [s.ingredientId, s]));
      let totalVarianceQty = new Prisma.Decimal(0);
      let totalVarianceAmount = new Prisma.Decimal(0);

      for (const item of session.items) {
        const bStock = stockMap.get(item.ingredientId);
        const freshSystemQty = bStock ? bStock.currentStock : new Prisma.Decimal(0);
        const freshUnitCost = bStock && bStock.averageCost.gt(0) ? bStock.averageCost : item.unitCostSnapshot;
        const currentActual = item.actualQty || new Prisma.Decimal(0);
        const newVarianceQty = currentActual.minus(freshSystemQty);
        const newVarianceAmount = newVarianceQty.mul(freshUnitCost);

        totalVarianceQty = totalVarianceQty.plus(newVarianceQty);
        totalVarianceAmount = totalVarianceAmount.plus(newVarianceAmount);

        await tx.stocktakeItem.update({
          where: { id: item.id },
          data: {
            systemQtySnapshot: freshSystemQty,
            unitCostSnapshot: freshUnitCost,
            varianceQty: newVarianceQty,
            varianceAmount: newVarianceAmount,
          },
        });
      }

      // 4. Bật Operational Freeze bằng cách chuyển trạng thái sang COUNTING & đồng bộ tổng chênh lệch (DEF-INV-03)
      await tx.stocktakeSession.update({
        where: { id },
        data: {
          status: 'COUNTING',
          startedAt: new Date(),
          totalVarianceQty,
          totalVarianceAmount,
        },
      });
    });

    try {
      realtimeEvents.notifyInventoryUpdated(session.branchId, {
        eventType: 'STOCKTAKE_START_COUNTING',
        sessionId: id,
        branchId: session.branchId,
      });
    } catch {
      // Non-blocking realtime notification
    }

    return this.getStocktakeSessionById(id, user);
  }

  /**
   * Chuyển trạng thái phiên kiểm kê theo State Machine (F-03)
   * DRAFT / COUNTING -> SUBMITTED -> APPROVED -> FINALIZED (hoặc POSTED)
   * Hỗ trợ REOPEN từ REJECTED -> COUNTING
   * Kiểm soát 4 mắt (Four-eyes principle) Cấp độ 1 & Cấp độ 2 (F-03)
   * Kiểm soát Idempotency & Concurrency Locking (F-02)
   */
  async updateStatus(
    id: string,
    action: 'START_COUNTING' | 'SUBMIT' | 'APPROVE' | 'REJECT' | 'REOPEN' | 'FINALIZE' | 'POST' | 'CANCEL',
    payload: { rejectionReason?: string; idempotencyKey?: string },
    user: TokenPayload
  ) {
    const session = await prisma.stocktakeSession.findUnique({
      where: { id },
      include: { items: true },
    });

    if (!session) {
      throw new NotFoundError('Không tìm thấy phiên kiểm kê');
    }

    if (user.role !== 'SUPER_ADMIN' && user.branchId !== session.branchId) {
      throw new ForbiddenError('Bạn không có quyền thao tác trên phiên kiểm kê của chi nhánh khác');
    }

    switch (action) {
      case 'START_COUNTING': {
        return this.startCounting(id, user);
      }
      case 'SUBMIT': {
        if (session.status !== 'DRAFT' && session.status !== 'COUNTING') {
          throw new BadRequestError(`Chỉ có thể nộp duyệt (SUBMIT) phiên ở trạng thái DRAFT hoặc COUNTING (Hiện tại: ${session.status})`);
        }
        if (session.items.length === 0) {
          throw new BadRequestError('Không thể nộp duyệt phiên kiểm kê không có mặt hàng nào');
        }

        const res = await prisma.stocktakeSession.updateMany({
          where: { id, status: { in: ['DRAFT', 'COUNTING'] } },
          data: {
            status: 'SUBMITTED',
            submittedById: user.userId,
            submittedAt: new Date(),
          },
        });

        if (res.count === 0) {
          const curr = await prisma.stocktakeSession.findUnique({ where: { id } });
          throw new BadRequestError(`Không thể nộp duyệt phiên kiểm kê ở trạng thái ${curr?.status || session.status}`);
        }

        try {
          realtimeEvents.notifyInventoryUpdated(session.branchId, {
            eventType: `STOCKTAKE_${action}`,
            sessionId: id,
            branchId: session.branchId,
          });
        } catch {
          // Non-blocking realtime notification
        }

        const varianceCount = session.items.filter((it: any) => Number(it.varianceQuantity || 0) !== 0).length;
        if (varianceCount > 0) {
          void notificationService.dispatch({
            branchId: session.branchId,
            roles: ['MANAGER', 'SUPER_ADMIN', 'INVENTORY_MANAGER'],
            excludeUserId: user.userId,
            type: 'INVENTORY',
            title: `Kiểm kê có chênh lệch: ${session.sessionNumber}`,
            message: `Phiếu kiểm kê ${session.sessionNumber} có ${varianceCount} nguyên liệu chênh lệch tồn thực tế cần duyệt.`,
            link: `/inventory?tab=audit`,
            dedupKey: `stocktake-var:${session.id}`,
          });
        }

        return this.getStocktakeSessionById(id, user);
      }

      case 'APPROVE': {
        if (session.status !== 'SUBMITTED') {
          throw new BadRequestError(`Chỉ có thể phê duyệt phiên ở trạng thái SUBMITTED (Hiện tại: ${session.status})`);
        }

        // NGUYÊN TẮC KIỂM SOÁT 4 MẮT CẤP ĐỘ 1: Người tạo phiên hoặc người nộp không được tự phê duyệt
        if (session.createdById === user.userId || session.submittedById === user.userId) {
          throw new BadRequestError('Vi phạm nguyên tắc kiểm soát 4 mắt (Level 1): Người tạo hoặc người nộp phiên kiểm kê không được phép tự phê duyệt');
        }

        // Kiểm tra quyền phê duyệt (Manager hoặc Super Admin)
        if (user.role !== 'MANAGER' && user.role !== 'SUPER_ADMIN') {
          throw new ForbiddenError('Chỉ Quản lý (MANAGER) hoặc Quản trị viên cấp cao mới có quyền phê duyệt kiểm kê');
        }

        const res = await prisma.stocktakeSession.updateMany({
          where: { id, status: 'SUBMITTED' },
          data: {
            status: 'APPROVED',
            approvedById: user.userId,
            approvedAt: new Date(),
          },
        });

        if (res.count === 0) {
          const curr = await prisma.stocktakeSession.findUnique({ where: { id } });
          throw new BadRequestError(`Không thể phê duyệt phiên kiểm kê ở trạng thái ${curr?.status || session.status}`);
        }

        try {
          realtimeEvents.notifyInventoryUpdated(session.branchId, {
            eventType: `STOCKTAKE_${action}`,
            sessionId: id,
            branchId: session.branchId,
          });
        } catch {
          // Non-blocking realtime notification
        }

        return this.getStocktakeSessionById(id, user);
      }

      case 'REJECT': {
        if (session.status !== 'SUBMITTED') {
          throw new BadRequestError(`Chỉ có thể từ chối phiên ở trạng thái SUBMITTED (Hiện tại: ${session.status})`);
        }

        if (user.role !== 'MANAGER' && user.role !== 'SUPER_ADMIN') {
          throw new ForbiddenError('Chỉ Quản lý hoặc Quản trị viên cấp cao mới có quyền từ chối phiên kiểm kê');
        }

        if (!payload.rejectionReason) {
          throw new BadRequestError('Vui lòng cung cấp lý do từ chối kiểm kê');
        }

        const res = await prisma.stocktakeSession.updateMany({
          where: { id, status: 'SUBMITTED' },
          data: {
            status: 'REJECTED',
            rejectionReason: payload.rejectionReason,
            approvedById: null,
            approvedAt: null,
          },
        });

        if (res.count === 0) {
          const curr = await prisma.stocktakeSession.findUnique({ where: { id } });
          throw new BadRequestError(`Không thể từ chối phiên kiểm kê ở trạng thái ${curr?.status || session.status}`);
        }

        try {
          realtimeEvents.notifyInventoryUpdated(session.branchId, {
            eventType: `STOCKTAKE_${action}`,
            sessionId: id,
            branchId: session.branchId,
          });
        } catch {
          // Non-blocking realtime notification
        }

        return this.getStocktakeSessionById(id, user);
      }

      case 'REOPEN': {
        if (session.status !== 'REJECTED') {
          throw new BadRequestError(`Chỉ có thể mở lại (REOPEN) phiên kiểm kê đang ở trạng thái REJECTED (Hiện tại: ${session.status})`);
        }

        // Kiểm tra xem chi nhánh đã có phiên kiểm kê active khác hay chưa
        const activeOther = await prisma.stocktakeSession.findFirst({
          where: {
            branchId: session.branchId,
            id: { not: id },
            status: { in: ['DRAFT', 'COUNTING', 'SUBMITTED', 'APPROVED'] },
          },
          select: { id: true, sessionNumber: true, status: true },
        });

        if (activeOther) {
          throw new ConflictError(
            `Không thể mở lại phiên kiểm kê vì chi nhánh đang có một phiên kiểm kê khác đang hoạt động (${activeOther.sessionNumber} - ${activeOther.status})`
          );
        }

        try {
          const res = await prisma.stocktakeSession.updateMany({
            where: { id, status: 'REJECTED' },
            data: {
              status: 'COUNTING',
              reopenedById: user.userId,
              reopenedAt: new Date(),
              rejectionReason: null,
            },
          });

          if (res.count === 0) {
            const curr = await prisma.stocktakeSession.findUnique({ where: { id } });
            throw new BadRequestError(`Không thể mở lại phiên kiểm kê ở trạng thái ${curr?.status || session.status}`);
          }
        } catch (err: any) {
          if (err.code === 'P2002') {
            throw new ConflictError('Không thể mở lại phiên kiểm kê do xung đột phiên đang hoạt động tại chi nhánh');
          }
          throw err;
        }

        return this.getStocktakeSessionById(id, user);
      }

      case 'FINALIZE':
      case 'POST': {
        const isPost = action === 'POST';

        // Kiểm tra Idempotency nếu đã hoàn tất trước đó
        if (session.status === 'FINALIZED' || session.status === 'POSTED') {
          if (payload.idempotencyKey && session.idempotencyKey === payload.idempotencyKey) {
            return this.getStocktakeSessionById(id, user);
          }
          if (isPost) {
            throw new BadRequestError('Phiên kiểm kê này đã được ghi sổ (POSTED) trước đó, không thể ghi sổ lại');
          }
          throw new BadRequestError('Phiên kiểm kê này đã được chốt sổ / hoàn tất trước đó');
        }

        if (session.status !== 'APPROVED') {
          if (isPost) {
            throw new BadRequestError(`Chỉ có thể ghi sổ (POST) phiên kiểm kê đã được phê duyệt (APPROVED). Trạng thái hiện tại: ${session.status}`);
          }
          throw new BadRequestError(`Chỉ có thể chốt sổ (FINALIZE) phiên kiểm kê đã được phê duyệt (APPROVED). Trạng thái hiện tại: ${session.status}`);
        }

        if (user.role !== 'MANAGER' && user.role !== 'SUPER_ADMIN') {
          throw new ForbiddenError(`Chỉ Quản lý hoặc Quản trị viên cấp cao mới có quyền ${isPost ? 'ghi sổ (POST)' : 'chốt sổ (FINALIZE)'} kiểm kê`);
        }

        // NGUYÊN TẮC KIỂM SOÁT 4 MẮT CẤP ĐỘ 2: Người đã phê duyệt không được phép tự chốt sổ / hoàn tất
        if (session.approvedById === user.userId) {
          throw new BadRequestError('Vi phạm nguyên tắc kiểm soát 4 mắt (Level 2): Người đã phê duyệt không được phép thực hiện chốt sổ / hoàn tất (Finalize/Post)');
        }

        const targetIdempotencyKey = payload.idempotencyKey || `post-stk-${session.id}`;
        const now = new Date();
        const targetStatus = action === 'POST' ? 'POSTED' : 'FINALIZED';

        // THỰC THI GHI SỔ NGUYÊN TỬ VÀO BRANCH INVENTORY (Checkpoint 3.2 Core)
        await prisma.$transaction(
          async (tx) => {
            // 1. Thu giữ Transaction-level Advisory Lock cho chi nhánh kiểm kê
            await acquireBranchAdvisoryLock(tx, session.branchId);

            // 2. Chuyển trạng thái sang POSTED nguyên tử có điều kiện
            const res = await tx.stocktakeSession.updateMany({
              where: { id, status: 'APPROVED' },
              data: {
                status: targetStatus,
                finalizedById: user.userId,
                finalizedAt: now,
                postedById: user.userId,
                postedAt: now,
                idempotencyKey: targetIdempotencyKey,
              },
            });

            if (res.count === 0) {
              const curr = await tx.stocktakeSession.findUnique({ where: { id } });
              if (
                (curr?.status === 'FINALIZED' || curr?.status === 'POSTED') &&
                payload.idempotencyKey &&
                curr.idempotencyKey === payload.idempotencyKey
              ) {
                return;
              }
              throw new BadRequestError(`Không thể chốt sổ phiên kiểm kê ở trạng thái ${curr?.status || session.status}`);
            }

            // 3. Đọc tươi danh sách items trong transaction và khóa BranchInventory theo thứ tự ingredientId ASC (DEF-INV-03)
            const freshItems = await tx.stocktakeItem.findMany({
              where: { stocktakeSessionId: id },
              orderBy: { ingredientId: 'asc' },
            });
            const ingredientIds = freshItems.map((it) => it.ingredientId);
            await lockBranchInventoryRows(tx, session.branchId, ingredientIds);

            // 4. Cập nhật BranchInventory và tạo bút toán sổ cái InventoryMovement ADJUSTMENT bảo đảm balanceBefore + diff === balanceAfter
            for (const item of freshItems) {
              const existingBI = await tx.branchInventory.findUnique({
                where: {
                  branchId_ingredientId: {
                    branchId: session.branchId,
                    ingredientId: item.ingredientId,
                  },
                },
              });

              const balanceBefore = existingBI
                ? new Prisma.Decimal(existingBI.currentStock.toString())
                : new Prisma.Decimal(0);
              const balanceAfter = new Prisma.Decimal(item.actualQty.toString());

              await tx.branchInventory.upsert({
                where: {
                  branchId_ingredientId: {
                    branchId: session.branchId,
                    ingredientId: item.ingredientId,
                  },
                },
                update: {
                  currentStock: balanceAfter,
                },
                create: {
                  branchId: session.branchId,
                  ingredientId: item.ingredientId,
                  currentStock: balanceAfter,
                  averageCost: item.unitCostSnapshot,
                },
              });

              const diff = balanceAfter.minus(balanceBefore);

              if (!diff.isZero()) {
                await tx.inventoryMovement.create({
                  data: {
                    ingredientId: item.ingredientId,
                    branchId: session.branchId,
                    type: 'ADJUSTMENT',
                    quantity: diff,
                    balanceBefore,
                    balanceAfter,
                    unitCost: item.unitCostSnapshot,
                    referenceType: 'STOCKTAKE',
                    referenceId: session.id,
                    createdById: user.userId,
                    reason: `Điều chỉnh kiểm kê phiên ${session.sessionNumber} [${diff.isPositive() ? '+' : ''}${diff} ${item.unit}]`,
                  },
                });
              }
            }
          },
          {
            timeout: 30000,
            isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted,
          }
        );

        try {
          realtimeEvents.notifyInventoryUpdated(session.branchId, {
            eventType: `STOCKTAKE_${action}`,
            sessionId: id,
            branchId: session.branchId,
          });
        } catch {
          // Non-blocking realtime notification
        }

        return this.getStocktakeSessionById(id, user);
      }

      case 'CANCEL': {
        if (session.status === 'APPROVED' || session.status === 'FINALIZED' || session.status === 'POSTED') {
          throw new BadRequestError(`Không thể hủy phiên kiểm kê đã ở trạng thái ${session.status}`);
        }

        const res = await prisma.stocktakeSession.updateMany({
          where: { id, status: { in: ['DRAFT', 'COUNTING', 'SUBMITTED', 'REJECTED'] } },
          data: {
            status: 'CANCELLED',
          },
        });

        if (res.count === 0) {
          const curr = await prisma.stocktakeSession.findUnique({ where: { id } });
          throw new BadRequestError(`Không thể hủy phiên kiểm kê ở trạng thái ${curr?.status || session.status}`);
        }

        try {
          realtimeEvents.notifyInventoryUpdated(session.branchId, {
            eventType: `STOCKTAKE_${action}`,
            sessionId: id,
            branchId: session.branchId,
          });
        } catch {
          // Non-blocking realtime notification
        }

        return this.getStocktakeSessionById(id, user);
      }

      default:
        throw new BadRequestError(`Hành động trạng thái không hợp lệ: ${action}`);
    }
  }
}

export const stocktakeService = new StocktakeService();

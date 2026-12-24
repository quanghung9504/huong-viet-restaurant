import { prisma, isPersistentDatabaseRequired } from '../../lib/prisma.js';
import { inMemoryDB } from '../../lib/mockData.js';
import { realtimeEvents } from '../../realtime/socket.js';
import { BadRequestError, NotFoundError, ForbiddenError } from '../../lib/errors.js';
import { logger } from '../../lib/logger.js';
import { assertStaffBranchAccess } from '../../lib/branchScope.js';
import { recordAuditLog } from '../../lib/audit.js';
import { TokenPayload } from '../../lib/jwt.js';

export class TablesService {
  /**
   * Lấy sơ đồ trạng thái bàn công khai dành cho khách hàng
   * Bảo mật thông tin: Không trả về tên khách, danh sách món ăn, đơn hàng hoặc hóa đơn
   */
  async getPublicTableStatus(branchId?: string) {
    try {
      const now = new Date();
      const resStart = new Date(now.getTime() - 60 * 60 * 1000); // 1 giờ trước
      const resEnd = new Date(now.getTime() + 90 * 60 * 1000); // 90 phút tới

      const tables = await prisma.restaurantTable.findMany({
        where: branchId ? { branchId, isActive: true } : { isActive: true },
        select: {
          id: true,
          code: true,
          capacity: true,
          status: true,
          positionX: true,
          positionY: true,
          area: {
            select: {
              id: true,
              name: true,
              description: true,
            },
          },
          serviceSessions: {
            where: { status: { in: ['OPEN', 'PAYMENT_PENDING'] } },
            select: { id: true, status: true },
            take: 1,
          },
          reservations: {
            where: {
              status: { in: ['CONFIRMED', 'PENDING'] },
              reservationTime: { gte: resStart, lte: resEnd },
            },
            select: { id: true, status: true },
            take: 1,
          },
        },
        orderBy: { code: 'asc' },
      });

      if (isPersistentDatabaseRequired() || tables.length > 0) {
        return tables.map((t) => {
          let effectiveStatus = t.status as string;
          if (t.serviceSessions.length > 0) effectiveStatus = 'OCCUPIED';
          else if (t.status === 'MAINTENANCE') effectiveStatus = 'MAINTENANCE';
          else if (t.status === 'CLEANING') effectiveStatus = 'CLEANING';
          else if (t.status === 'OCCUPIED') effectiveStatus = 'OCCUPIED';
          else if (t.reservations.length > 0) effectiveStatus = 'RESERVED';

          return {
            id: t.id,
            code: t.code,
            capacity: t.capacity,
            status: t.status,
            effectiveStatus,
            positionX: t.positionX,
            positionY: t.positionY,
            area: t.area,
            hasActiveSession: t.serviceSessions.length > 0,
          };
        });
      }
    } catch (err: any) {
      if (isPersistentDatabaseRequired()) {
        logger.error('Prisma getPublicTableStatus failed in persistent DB mode: ' + err.message);
        throw err;
      }
      logger.warn('Prisma get public table status fallback: ' + err.message);
    }

    return inMemoryDB.tables.map((t) => {
      const activeSession = inMemoryDB.sessions.find(
        (s) => s.tableId === t.id && (s.status === 'OPEN' || s.status === 'PAYMENT_PENDING')
      );
      const activeRes = inMemoryDB.reservations.find(
        (r) => r.tableId === t.id && (r.status === 'CONFIRMED' || r.status === 'PENDING')
      );
      let effectiveStatus = t.status;
      if (t.status === 'MAINTENANCE') effectiveStatus = 'MAINTENANCE';
      else if (t.status === 'CLEANING') effectiveStatus = 'CLEANING';
      else if (activeSession) effectiveStatus = 'OCCUPIED';
      else if (t.status === 'OCCUPIED') effectiveStatus = 'OCCUPIED';
      else if (activeRes) effectiveStatus = 'RESERVED';

      return {
        id: t.id,
        code: t.code,
        capacity: t.capacity,
        status: t.status,
        effectiveStatus,
        positionX: t.positionX,
        positionY: t.positionY,
        area: inMemoryDB.areas.find((a) => a.id === t.areaId),
        hasActiveSession: !!activeSession,
      };
    });
  }

  async getTables(branchId?: string, isStaff = false) {
    // Nếu người yêu cầu không phải nhân viên nội bộ (ví dụ khách hàng hoặc khách vãng lai),
    // chuyển hướng an toàn trả về sơ đồ bàn công khai để tuyệt đối không lộ đơn hàng và hóa đơn của bàn khác
    if (!isStaff) {
      return this.getPublicTableStatus(branchId);
    }

    try {
      const upcomingCutoff = new Date(Date.now() - 15 * 60 * 1000);
      const [tables, mergedReservations] = await Promise.all([
        prisma.restaurantTable.findMany({
          where: branchId ? { branchId, isActive: true } : { isActive: true },
          include: {
            area: true,
            serviceSessions: {
              where: { status: { in: ['OPEN', 'PAYMENT_PENDING'] } },
              include: {
                orders: {
                  select: {
                    id: true,
                    orderNumber: true,
                    status: true,
                    totalEstimatedAmount: true,
                    createdAt: true,
                    orderItems: {
                      select: {
                        id: true,
                        itemName: true,
                        quantity: true,
                        itemPrice: true,
                        status: true,
                      },
                    },
                  },
                  orderBy: { createdAt: 'desc' },
                },
                invoice: {
                  select: {
                    id: true,
                    invoiceNumber: true,
                    finalAmount: true,
                    status: true,
                  },
                },
              },
              take: 1,
            },
            reservations: {
              where: {
                status: { in: ['CONFIRMED', 'PENDING'] },
                reservationTime: { gte: upcomingCutoff },
              },
              orderBy: { reservationTime: 'asc' },
              take: 5,
            },
          },
          orderBy: { code: 'asc' },
        }),
        prisma.reservation.findMany({
          where: {
            ...(branchId ? { branchId } : {}),
            status: { in: ['CONFIRMED', 'PENDING'] },
            reservationTime: { gte: upcomingCutoff },
            mergedTableIds: { not: null },
          },
          orderBy: { reservationTime: 'asc' },
        }),
      ]);

      if (isPersistentDatabaseRequired() || tables.length > 0) {
        if (mergedReservations.length === 0) return tables;
        return tables.map((tbl) => {
          const existingIds = new Set(tbl.reservations.map((r) => r.id));
          const extraMerged = mergedReservations.filter((mr) => {
            if (existingIds.has(mr.id) || !mr.mergedTableIds) return false;
            try {
              const ids: string[] = JSON.parse(mr.mergedTableIds);
              return Array.isArray(ids) && ids.includes(tbl.id);
            } catch {
              return false;
            }
          });
          if (extraMerged.length === 0) return tbl;
          const combined = [...tbl.reservations, ...extraMerged].sort(
            (a, b) => new Date(a.reservationTime).getTime() - new Date(b.reservationTime).getTime()
          );
          return { ...tbl, reservations: combined };
        });
      }
    } catch (err: any) {
      if (isPersistentDatabaseRequired()) {
        logger.error('Prisma getTables failed in persistent DB mode: ' + err.message);
        throw err;
      }
      logger.warn('Prisma get tables fallback: ' + err.message);
    }

    return inMemoryDB.tables.map((t) => ({
      ...t,
      area: inMemoryDB.areas.find((a) => a.id === t.areaId),
    }));
  }

  async updateTableStatus(tableId: string, status: any, authUser?: TokenPayload) {
    const ALLOWED_STATUSES = ['AVAILABLE', 'OCCUPIED', 'RESERVED', 'CLEANING', 'MAINTENANCE'];
    if (!ALLOWED_STATUSES.includes(status)) {
      throw new BadRequestError('Trạng thái bàn không hợp lệ');
    }

    try {
      const updated = await prisma.$transaction(async (tx) => {
        const lockedTables: Array<{ id: string; branchId: string; status: string; code: string }> = await tx.$queryRaw`
          SELECT id, "branchId", status, code
          FROM "RestaurantTable"
          WHERE id = ${tableId}
          FOR UPDATE
        `;
        if (!lockedTables || lockedTables.length === 0) {
          throw new NotFoundError('Không tìm thấy bàn yêu cầu');
        }
        const existing = lockedTables[0];

        if (authUser) {
          assertStaffBranchAccess(
            authUser,
            existing.branchId,
            'Bạn không có quyền cập nhật trạng thái bàn của chi nhánh khác'
          );
        }

        if (status !== 'OCCUPIED') {
          const activeSession = await tx.serviceSession.findFirst({
            where: { tableId, status: { in: ['OPEN', 'PAYMENT_PENDING'] } },
            select: { id: true, status: true },
          });
          if (activeSession) {
            throw new BadRequestError(
              `Không thể chuyển bàn ${existing.code} sang ${status} khi phiên phục vụ vẫn đang hoạt động (${activeSession.status})`
            );
          }
        }

        if (existing.status === 'MAINTENANCE' && status === 'OCCUPIED') {
          throw new BadRequestError('Bàn đang bảo trì, vui lòng chuyển sang Sẵn sàng (AVAILABLE) trước khi mở phục vụ');
        }
        if (existing.status === 'OCCUPIED' && status === 'MAINTENANCE') {
          throw new BadRequestError('Không thể chuyển bàn đang có khách phục vụ trực tiếp sang Bảo trì');
        }

        const resTable = await tx.restaurantTable.update({
          where: { id: tableId },
          data: { status },
          include: { area: true },
        });

        await recordAuditLog({
          userId: authUser?.userId,
          userEmail: authUser?.email,
          action: 'UPDATE_TABLE_STATUS',
          entity: 'RestaurantTable',
          entityId: tableId,
          oldValues: { status: existing.status, code: existing.code },
          newValues: { status, branchId: existing.branchId },
        });

        return resTable;
      });

      realtimeEvents.notifyTableStatusChanged(updated);
      return updated;
    } catch (err: any) {
      if (err instanceof NotFoundError || err instanceof ForbiddenError || err instanceof BadRequestError) throw err;
      if (isPersistentDatabaseRequired()) {
        if (err?.code === 'P2025') throw new NotFoundError('Không tìm thấy bàn yêu cầu');
        logger.error('Prisma updateTableStatus failed in persistent DB mode: ' + err.message);
        throw err;
      }
      logger.warn('Prisma update table status fallback: ' + err.message);
    }

    const t = inMemoryDB.tables.find((tbl) => tbl.id === tableId);
    if (!t) throw new NotFoundError('Không tìm thấy bàn yêu cầu');
    t.status = status;
    const tableWithArea = {
      ...t,
      area: inMemoryDB.areas.find((a) => a.id === t.areaId),
    };
    realtimeEvents.notifyTableStatusChanged(tableWithArea);
    return tableWithArea;
  }

  async updateTablePositions(
    positions: Array<{ id: string; positionX: number; positionY: number }>,
    authUser?: TokenPayload
  ) {
    const updatedTables: any[] = [];

    for (const pos of positions) {
      if (!pos.id || typeof pos.positionX !== 'number' || typeof pos.positionY !== 'number') {
        continue;
      }
      const clampedX = Math.max(0, Math.min(1000, Math.round(pos.positionX)));
      const clampedY = Math.max(0, Math.min(1000, Math.round(pos.positionY)));

      try {
        if (authUser) {
          const existing = await prisma.restaurantTable.findUnique({
            where: { id: pos.id },
            select: { id: true, branchId: true },
          });
          if (!existing) throw new NotFoundError(`Không tìm thấy bàn yêu cầu (${pos.id})`);
          assertStaffBranchAccess(
            authUser,
            existing.branchId,
            'Bạn không có quyền di chuyển sơ đồ bàn của chi nhánh khác'
          );
        }
        const updated = await prisma.restaurantTable.update({
          where: { id: pos.id },
          data: { positionX: clampedX, positionY: clampedY },
          include: { area: true },
        });
        updatedTables.push(updated);
      } catch (err: any) {
        if (err instanceof NotFoundError || err instanceof ForbiddenError) throw err;
        if (isPersistentDatabaseRequired()) {
          if (err?.code === 'P2025') throw new NotFoundError(`Không tìm thấy bàn yêu cầu (${pos.id})`);
          logger.error(`Prisma updateTablePositions failed in persistent DB mode for ${pos.id}: ` + err.message);
          throw err;
        }
        logger.warn(`Prisma update table position fallback for ${pos.id}: ` + err.message);
        const memTbl = inMemoryDB.tables.find((t) => t.id === pos.id);
        if (memTbl) {
          memTbl.positionX = clampedX;
          memTbl.positionY = clampedY;
          updatedTables.push({
            ...memTbl,
            area: inMemoryDB.areas.find((a) => a.id === memTbl.areaId),
          });
        }
      }
    }

    if (updatedTables.length > 0) {
      realtimeEvents.notifyTableLayoutUpdated(updatedTables);
    }

    return updatedTables;
  }
}

export const tablesService = new TablesService();

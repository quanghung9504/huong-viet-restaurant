import { prisma, isPersistentDatabaseRequired } from '../../lib/prisma.js';
import { inMemoryDB } from '../../lib/mockData.js';
import { BadRequestError, ConflictError, ForbiddenError, NotFoundError } from '../../lib/errors.js';
import { realtimeEvents } from '../../realtime/socket.js';
import { logger } from '../../lib/logger.js';
import { tableCapacityEngine } from './tableCapacityEngine.js';

/**
 * Helper kiểm tra chính xác tableId có nằm trong danh sách bàn đang được giữ chỗ hay không.
 * Ngăn chặn tuyệt đối lỗi đối sánh chuỗi con giả mạo (ví dụ: ID '12' bị nhầm với '112').
 */
export function isTableOccupiedInReservations(
  tableId: string,
  reservations: Array<{ id: string; tableId: string | null; mergedTableIds: string | null }>
): boolean {
  for (const r of reservations) {
    if (r.tableId === tableId) return true;
    if (r.mergedTableIds) {
      try {
        const parsed = JSON.parse(r.mergedTableIds);
        if (Array.isArray(parsed) && parsed.includes(tableId)) {
          return true;
        }
      } catch {
        // Fallback tách token chính xác không dùng substring
        const tokens = r.mergedTableIds.replace(/[\[\]"]/g, '').split(',').map((t) => t.trim());
        if (tokens.includes(tableId)) return true;
      }
    }
  }
  return false;
}

export function maskPhoneNumber(phone?: string | null): string {
  if (!phone) return '';
  const cleaned = phone.trim();
  if (cleaned.length <= 4) return '****';
  return cleaned.slice(0, 3) + '****' + cleaned.slice(-3);
}

export function maskEmail(email?: string | null): string {
  if (!email) return '';
  const parts = email.split('@');
  if (parts.length !== 2) return '****';
  const name = parts[0];
  const domain = parts[1];
  const maskedName = name.length <= 2 ? name[0] + '***' : name.slice(0, 2) + '***' + name.slice(-1);
  return `${maskedName}@${domain}`;
}

export class ReservationService {
  private generateReservationCode(): string {
    const date = new Date();
    const yearMonth = `${date.getFullYear()}${String(date.getMonth() + 1).padStart(2, '0')}`;
    const randomNum = Math.floor(1000 + Math.random() * 9000);
    return `RES-${yearMonth}-${randomNum}`;
  }

  async checkCapacity(params: {
    branchId: string;
    guestCount: number;
    reservationTime: string | Date;
    durationMinutes?: number;
    areaId?: string;
  }) {
    return tableCapacityEngine.checkCapacity(params);
  }

  async createReservation(data: {
    branchId: string;
    tableId?: string | null;
    mergedTableIds?: string[] | null;
    guestName: string;
    guestPhone: string;
    guestEmail?: string | null;
    guestCount: number;
    reservationTime: string;
    durationMinutes: number;
    specialRequests?: string | null;
    depositAmount?: number;
    userId?: string;
  }) {
    if (!data.guestName || !data.guestName.trim()) {
      throw new BadRequestError('Vui lòng cung cấp tên khách hàng đặt bàn');
    }

    if (!data.guestPhone || !data.guestPhone.trim()) {
      throw new BadRequestError('Vui lòng cung cấp số điện thoại liên hệ');
    }

    if (!data.guestCount || data.guestCount <= 0 || !Number.isInteger(data.guestCount)) {
      throw new BadRequestError('Số lượng khách phải là số nguyên dương lớn hơn 0');
    }

    if (data.guestCount > 100) {
      throw new BadRequestError('Số lượng khách vượt quá quy mô phục vụ tối đa (tối đa 100 khách)');
    }

    const reservationDate = new Date(data.reservationTime);
    const now = new Date();

    if (isNaN(reservationDate.getTime())) {
      throw new BadRequestError('Thời gian đặt bàn không hợp lệ');
    }

    if (reservationDate.getTime() < now.getTime() - 5 * 60000) {
      throw new BadRequestError('Không thể đặt bàn vào thời điểm trong quá khứ');
    }

    const durationMinutes = data.durationMinutes || 90;
    const bufferMinutes = 15;
    const bufferMs = bufferMinutes * 60 * 1000;
    const reqStartMs = reservationDate.getTime();
    const reqEndMs = reqStartMs + durationMinutes * 60 * 1000;

    let targetTableId = data.tableId;
    let mergedTableIdsString: string | null = null;
    let finalSpecialRequests = data.specialRequests || null;
    let initialStatus: 'CONFIRMED' | 'PENDING' = 'CONFIRMED';

    // 1. Trường hợp khách chỉ định rõ cụm ghép bàn (mergedTableIds)
    if (data.mergedTableIds && Array.isArray(data.mergedTableIds) && data.mergedTableIds.length > 0) {
      targetTableId = data.mergedTableIds[0];
      mergedTableIdsString = JSON.stringify(data.mergedTableIds);
    }



    // Check with Prisma
    try {
      // 1. Truy vấn tất cả các lượt đặt bàn còn hiệu lực trong khung giờ yêu cầu (+/- buffer 15 phút)
      const activeReservationsInWindow = await prisma.reservation.findMany({
        where: {
          branchId: data.branchId,
          status: { in: ['CONFIRMED', 'CHECKED_IN', 'PENDING'] },
          reservationTime: {
            lt: new Date(reqEndMs + bufferMs),
            gt: new Date(reqStartMs - bufferMs - durationMinutes * 60 * 1000),
          },
        },
        select: {
          id: true,
          tableId: true,
          mergedTableIds: true,
        },
      });

      if (data.mergedTableIds && data.mergedTableIds.length > 1) {
        // Kiểm tra xung đột cho từng bàn trong cụm ghép bằng đối sánh chính xác ID
        const conflictId = data.mergedTableIds.find((tblId) =>
          isTableOccupiedInReservations(tblId, activeReservationsInWindow)
        );
        if (conflictId) {
          throw new ConflictError('Một trong các bàn trong cụm ghép đã có khách đặt trước trong khung giờ bạn chọn');
        }
      } else if (!targetTableId) {
        // Find candidate single tables with capacity >= guestCount
        const candidateTables = await prisma.restaurantTable.findMany({
          where: {
            branchId: data.branchId,
            isActive: true,
            status: { not: 'MAINTENANCE' },
            capacity: { gte: data.guestCount },
          },
          orderBy: { capacity: 'asc' },
        });

        // Check availability of single candidate tables using exact matching
        for (const tbl of candidateTables) {
          if (!isTableOccupiedInReservations(tbl.id, activeReservationsInWindow)) {
            targetTableId = tbl.id;
            break;
          }
        }

        // Nếu không có bàn đơn nào đủ chỗ hoặc các bàn đơn đều kín chỗ:
        // Kích hoạt TableCapacityEngine tìm cụm ghép bàn liền kề (Phương án B)
        if (!targetTableId) {
          const capacityCheck = await tableCapacityEngine.checkCapacity({
            branchId: data.branchId,
            guestCount: data.guestCount,
            reservationTime: reservationDate,
            durationMinutes,
          });

          if (capacityCheck.mergedTableOptions.length > 0) {
            const bestCluster = capacityCheck.mergedTableOptions[0];
            targetTableId = bestCluster.tableIds[0];
            mergedTableIdsString = JSON.stringify(bestCluster.tableIds);
            const clusterNote = `[Ghép bàn: ${bestCluster.description}]`;
            finalSpecialRequests = finalSpecialRequests ? `${finalSpecialRequests} | ${clusterNote}` : clusterNote;
          } else if (data.guestCount >= 15) {
            // Phương án D: Tiếp nhận yêu cầu tiệc lớn chờ nhà hàng tư vấn xác nhận
            initialStatus = 'PENDING';
            // Gán bàn lớn nhất tạm thời
            const largestTable = await prisma.restaurantTable.findFirst({
              where: { branchId: data.branchId, isActive: true },
              orderBy: { capacity: 'desc' },
            });
            targetTableId = largestTable?.id || null;
            const partyNote = `[Yêu cầu tư vấn tiệc lớn: ${data.guestCount} khách - Chờ quản lý bố trí mặt bằng]`;
            finalSpecialRequests = finalSpecialRequests ? `${finalSpecialRequests} | ${partyNote}` : partyNote;
          } else {
            // Phương án C: Không đủ sức chứa
            throw new ConflictError(
              `Hiện tại nhà hàng chưa có bàn phù hợp cho ${data.guestCount} khách vào thời gian bạn chọn. Vui lòng chọn khung giờ khác, khu vực khác hoặc liên hệ nhà hàng để được hỗ trợ.`
            );
          }
        }
      } else {
        // Specific table requested, check existence and maintenance status
        const requestedTable = await prisma.restaurantTable.findUnique({
          where: { id: targetTableId },
        });
        if (!requestedTable || !requestedTable.isActive || requestedTable.status === 'MAINTENANCE') {
          throw new BadRequestError('Bàn đã chọn đang trong quá trình bảo trì hoặc không thể tiếp nhận đặt chỗ');
        }
        if (isTableOccupiedInReservations(targetTableId, activeReservationsInWindow)) {
          throw new ConflictError('Bàn này đã có khách đặt trước trong khung giờ bạn chọn');
        }
      }

      const reservationCode = this.generateReservationCode();
      const newReservation = await prisma.reservation.create({
        data: {
          reservationCode,
          branchId: data.branchId,
          tableId: targetTableId,
          mergedTableIds: mergedTableIdsString,
          userId: data.userId || null,
          guestName: data.guestName,
          guestPhone: data.guestPhone,
          guestEmail: data.guestEmail || null,
          guestCount: data.guestCount,
          reservationTime: reservationDate,
          durationMinutes,
          status: initialStatus,
          depositAmount: data.depositAmount || (data.guestCount >= 6 ? 200000 : 0),
          specialRequests: finalSpecialRequests,
        },
        include: {
          table: { include: { area: true } },
          branch: true,
        },
      });

      realtimeEvents.notifyReservationCreated(newReservation);
      return newReservation;
    } catch (err: any) {
      if (err instanceof BadRequestError || err instanceof ConflictError) {
        throw err;
      }
      if (isPersistentDatabaseRequired()) {
        logger.error('Lỗi đặt bàn trên cơ sở dữ liệu bền vững: ' + err.message);
        throw new Error(
          'Chế độ bảo đảm dữ liệu bền vững (Production): Giao dịch đặt bàn bị từ chối do cơ sở dữ liệu không khả dụng.'
        );
      }
      logger.warn('Prisma create reservation fallback in-memory: ' + err.message);
    }

    // In-Memory Fallback
    const candidateTables = inMemoryDB.tables.filter(
      (t) => t.branchId === data.branchId && t.isActive && t.status !== 'MAINTENANCE' && t.capacity >= data.guestCount
    );

    for (const tbl of candidateTables) {
      const conflict = inMemoryDB.reservations.find((r) => {
        if (r.tableId !== tbl.id || !['CONFIRMED', 'CHECKED_IN'].includes(r.status)) return false;
        const rStart = new Date(r.reservationTime).getTime();
        const rEnd = rStart + r.durationMinutes * 60 * 1000;
        return reqStartMs < rEnd + bufferMs && reqEndMs + bufferMs > rStart;
      });

      if (!conflict) {
        targetTableId = tbl.id;
        break;
      }
    }

    if (!targetTableId) {
      throw new ConflictError('Hiện tại các bàn phù hợp đã kín chỗ trong khung giờ này.');
    }

    const reservationCode = this.generateReservationCode();
    const newRes = {
      id: `res-${Date.now()}`,
      reservationCode,
      branchId: data.branchId,
      tableId: targetTableId,
      userId: data.userId || null,
      guestName: data.guestName,
      guestPhone: data.guestPhone,
      guestEmail: data.guestEmail || null,
      guestCount: data.guestCount,
      reservationTime: reservationDate.toISOString(),
      durationMinutes,
      status: 'CONFIRMED',
      depositAmount: data.depositAmount || 0,
      depositPaid: (data.depositAmount || 0) > 0,
      specialRequests: data.specialRequests || null,
      createdAt: new Date().toISOString(),
      table: inMemoryDB.tables.find((t) => t.id === targetTableId),
      branch: inMemoryDB.branches.find((b) => b.id === data.branchId),
    };

    inMemoryDB.reservations.unshift(newRes as any);
    realtimeEvents.notifyReservationCreated(newRes);
    return newRes;
  }

  async getReservations(branchId?: string) {
    try {
      const list = await prisma.reservation.findMany({
        where: branchId ? { branchId } : {},
        include: {
          table: { include: { area: true } },
          branch: true,
        },
        orderBy: { reservationTime: 'asc' },
      });
      if (list.length > 0) return list;
    } catch (err: any) {
      logger.warn('Prisma get reservations fallback: ' + err.message);
    }

    return inMemoryDB.reservations.map((r) => ({
      ...r,
      table: inMemoryDB.tables.find((t) => t.id === r.tableId),
      branch: inMemoryDB.branches.find((b) => b.id === r.branchId),
    }));
  }

  async getReservationByCode(code: string, user?: any) {
    let res: any = null;
    try {
      res = await prisma.reservation.findUnique({
        where: { reservationCode: code },
        include: {
          table: { include: { area: true } },
          branch: true,
        },
      });
    } catch (err: any) {
      // fallback
    }

    if (!res) {
      const memRes = inMemoryDB.reservations.find(
        (r) => r.reservationCode.toUpperCase() === code.trim().toUpperCase()
      );
      if (!memRes) throw new NotFoundError('Không tìm thấy thông tin đặt bàn với mã này');
      res = {
        ...memRes,
        table: inMemoryDB.tables.find((t) => t.id === memRes.tableId),
        branch: inMemoryDB.branches.find((b) => b.id === memRes.branchId),
      };
    }

    const isStaff =
      user &&
      ['SUPER_ADMIN', 'ADMIN', 'MANAGER', 'RECEPTIONIST', 'WAITER', 'CASHIER'].includes(user.role);
    const isOwner = user && res.userId && res.userId === user.userId;

    if (!isStaff && !isOwner) {
      return {
        ...res,
        guestPhone: maskPhoneNumber(res.guestPhone),
        guestEmail: res.guestEmail ? maskEmail(res.guestEmail) : null,
      };
    }

    return res;
  }

  async cancelReservationByLookupCode(
    code: string,
    cancellationReason?: string,
    phone?: string,
    user?: any
  ) {
    let existing: any = null;
    try {
      existing = await prisma.reservation.findUnique({
        where: { reservationCode: code },
      });
    } catch (err: any) {
      logger.warn('Prisma find reservation by code fallback: ' + err.message);
    }

    if (!existing) {
      existing = inMemoryDB.reservations.find(
        (r) => r.reservationCode.toUpperCase() === code.trim().toUpperCase()
      );
    }

    if (!existing) {
      throw new NotFoundError('Không tìm thấy thông tin đặt bàn với mã này');
    }

    if (existing.status === 'CANCELLED') {
      throw new BadRequestError('Lượt đặt bàn này đã được hủy trước đó');
    }

    if (existing.status === 'CHECKED_IN' || existing.status === 'COMPLETED') {
      throw new BadRequestError('Lượt đặt bàn đã hoàn thành hoặc khách đã nhận bàn, không thể hủy');
    }

    // Check cancellation limit (2 hours)
    const resTime = new Date(existing.reservationTime).getTime();
    const now = Date.now();
    if (resTime - now < 2 * 3600 * 1000) {
      throw new BadRequestError('Chỉ có thể hủy đặt bàn trước giờ hẹn ít nhất 2 tiếng theo chính sách');
    }

    // Verify ownership
    const isStaff =
      user &&
      ['SUPER_ADMIN', 'ADMIN', 'MANAGER', 'RECEPTIONIST', 'WAITER', 'CASHIER'].includes(user.role);
    const isOwner = user && existing.userId && existing.userId === user.userId;

    if (!isStaff && !isOwner) {
      const guestPhone = existing.guestPhone || '';
      const phoneClean = (phone || '').replace(/\D/g, '');
      const guestClean = guestPhone.replace(/\D/g, '');

      if (!phoneClean || (!guestClean.endsWith(phoneClean) && phoneClean !== guestClean)) {
        throw new BadRequestError(
          'Vui lòng nhập chính xác số điện thoại (hoặc 4 số cuối) đã dùng khi đặt bàn để xác thực hủy'
        );
      }
    }

    const reason = cancellationReason || 'Khách hủy qua cổng tra cứu trực tuyến';

    try {
      const updated = await prisma.reservation.update({
        where: { id: existing.id },
        data: {
          status: 'CANCELLED',
          cancellationReason: reason,
        },
        include: {
          table: true,
          branch: true,
        },
      });
      return updated;
    } catch (err: any) {
      logger.warn('Prisma cancel reservation fallback: ' + err.message);
    }

    existing.status = 'CANCELLED';
    existing.cancellationReason = reason;
    return existing;
  }

  async checkInReservation(reservationId: string, employeeUserId: string) {
    try {
      const res = await prisma.reservation.findUnique({
        where: { id: reservationId },
        include: { table: true },
      });
      if (!res) throw new NotFoundError('Không tìm thấy bản ghi đặt bàn');
      if (!res.tableId) throw new BadRequestError('Chưa gán bàn cho lượt đặt này');

      // Update reservation status, table status and create session in single atomic transaction
      const { updatedRes, session } = await prisma.$transaction(async (tx) => {
        const uRes = await tx.reservation.update({
          where: { id: reservationId },
          data: {
            status: 'CHECKED_IN',
            checkedInAt: new Date(),
          },
        });

        await tx.restaurantTable.update({
          where: { id: res.tableId! },
          data: { status: 'OCCUPIED' },
        });

        const ses = await tx.serviceSession.create({
          data: {
            branchId: res.branchId,
            tableId: res.tableId!,
            reservationId: res.id,
            openedById: employeeUserId,
            guestCount: res.guestCount,
            status: 'OPEN',
          },
        });

        return { updatedRes: uRes, session: ses };
      });

      realtimeEvents.notifyTableStatusChanged({ tableId: res.tableId, status: 'OCCUPIED' });
      return { reservation: updatedRes, session };
    } catch (err: any) {
      if (err instanceof NotFoundError || err instanceof BadRequestError) throw err;
      if (isPersistentDatabaseRequired()) {
        logger.error('Lỗi check-in trên cơ sở dữ liệu bền vững: ' + err.message);
        throw new Error(
          'Chế độ bảo đảm dữ liệu bền vững (Production): Check-in bị từ chối do cơ sở dữ liệu không khả dụng.'
        );
      }
      logger.warn('Prisma checkin fallback: ' + err.message);
    }

    // In-memory checkin
    const memRes = inMemoryDB.reservations.find((r) => r.id === reservationId);
    if (!memRes) throw new NotFoundError('Không tìm thấy lượt đặt bàn');
    if (!memRes.tableId) throw new BadRequestError('Chưa gán bàn');

    memRes.status = 'CHECKED_IN';
    const tbl = inMemoryDB.tables.find((t) => t.id === memRes.tableId);
    if (tbl) tbl.status = 'OCCUPIED';

    const newSession = {
      id: `ses-${Date.now()}`,
      branchId: memRes.branchId,
      tableId: memRes.tableId,
      reservationId: memRes.id,
      openedById: employeeUserId,
      sessionToken: `token-${memRes.tableId}-${Date.now()}`,
      status: 'OPEN',
      guestCount: memRes.guestCount,
      openedAt: new Date().toISOString(),
      closedAt: null,
    };
    inMemoryDB.sessions.push(newSession as any);
    realtimeEvents.notifyTableStatusChanged({ tableId: memRes.tableId, status: 'OCCUPIED' });

    return { reservation: memRes, session: newSession };
  }

  async updateStatus(
    id: string,
    status: any,
    options?: { tableId?: string | null; cancellationReason?: string }
  ) {
    try {
      const updated = await prisma.reservation.update({
        where: { id },
        data: {
          status,
          ...(options?.tableId && { tableId: options.tableId }),
          ...(options?.cancellationReason && {
            cancellationReason: options.cancellationReason,
          }),
        },
      });
      return updated;
    } catch (err: any) {
      logger.warn('Prisma update reservation fallback: ' + err.message);
    }

    const memRes = inMemoryDB.reservations.find((r) => r.id === id);
    if (!memRes) throw new NotFoundError('Không tìm thấy lượt đặt bàn');
    memRes.status = status;
    if (options?.tableId) memRes.tableId = options.tableId;
    return memRes;
  }

  async getUserReservations(userId: string) {
    try {
      const list = await prisma.reservation.findMany({
        where: { userId },
        include: {
          table: { include: { area: true } },
          branch: true,
        },
        orderBy: { reservationTime: 'desc' },
      });
      return list;
    } catch (err: any) {
      logger.warn('Prisma get user reservations fallback: ' + err.message);
    }

    return (inMemoryDB.reservations as any[])
      .filter((r: any) => r.userId === userId)
      .map((r: any) => ({
        ...r,
        table: inMemoryDB.tables.find((t) => t.id === r.tableId),
        branch: inMemoryDB.branches.find((b) => b.id === r.branchId),
      }));
  }

  async cancelUserReservation(id: string, userId: string, cancellationReason?: string) {
    try {
      const existing = await prisma.reservation.findUnique({ where: { id } });
      if (existing) {
        if (existing.userId !== userId) {
          throw new ForbiddenError('Bạn không có quyền hủy lượt đặt bàn của khách hàng khác');
        }

        // Check cancellation limit (2 hours)
        const resTime = new Date(existing.reservationTime).getTime();
        const now = Date.now();
        if (resTime - now < 2 * 3600 * 1000) {
          throw new BadRequestError('Chỉ có thể hủy đặt bàn trước giờ hẹn ít nhất 2 tiếng theo chính sách');
        }

        const updated = await prisma.reservation.update({
          where: { id },
          data: {
            status: 'CANCELLED',
            cancellationReason: cancellationReason || 'Khách hàng tự hủy trên ứng dụng',
          },
        });
        return updated;
      }
    } catch (err: any) {
      if (err instanceof ForbiddenError || err instanceof BadRequestError) {
        throw err;
      }
      logger.warn('Prisma cancel reservation fallback: ' + err.message);
    }

    const memRes: any = inMemoryDB.reservations.find((r) => r.id === id);
    if (!memRes) throw new NotFoundError('Không tìm thấy lượt đặt bàn');
    if (memRes.userId !== userId) {
      throw new ForbiddenError('Bạn không có quyền hủy lượt đặt bàn của khách hàng khác');
    }

    // Check cancellation limit (2 hours) in in-memory fallback
    const resTime = new Date(memRes.reservationTime).getTime();
    const now = Date.now();
    if (resTime - now < 2 * 3600 * 1000) {
      throw new BadRequestError('Chỉ có thể hủy đặt bàn trước giờ hẹn ít nhất 2 tiếng theo chính sách');
    }

    memRes.status = 'CANCELLED';
    memRes.cancellationReason = cancellationReason || 'Khách hủy';
    return memRes;
  }
}

export const reservationService = new ReservationService();

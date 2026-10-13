import { prisma } from '../../lib/prisma.js';
import { inMemoryDB } from '../../lib/mockData.js';
import { BadRequestError, ConflictError, NotFoundError } from '../../lib/errors.js';
import { realtimeEvents } from '../../realtime/socket.js';
import { logger } from '../../lib/logger.js';

export class ReservationService {
  private generateReservationCode(): string {
    const date = new Date();
    const yearMonth = `${date.getFullYear()}${String(date.getMonth() + 1).padStart(2, '0')}`;
    const randomNum = Math.floor(1000 + Math.random() * 9000);
    return `RES-${yearMonth}-${randomNum}`;
  }

  async createReservation(data: {
    branchId: string;
    tableId?: string | null;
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
    const reservationDate = new Date(data.reservationTime);
    const now = new Date();

    if (reservationDate.getTime() < now.getTime() - 5 * 60000) {
      throw new BadRequestError('Không thể đặt bàn vào thời điểm trong quá khứ');
    }

    const durationMinutes = data.durationMinutes || 90;
    const bufferMinutes = 15;
    const bufferMs = bufferMinutes * 60 * 1000;
    const reqStartMs = reservationDate.getTime();
    const reqEndMs = reqStartMs + durationMinutes * 60 * 1000;

    let targetTableId = data.tableId;

    // Check with Prisma
    try {
      // Find candidate tables if not specified
      if (!targetTableId) {
        const candidateTables = await prisma.restaurantTable.findMany({
          where: {
            branchId: data.branchId,
            isActive: true,
            capacity: { gte: data.guestCount },
          },
          orderBy: { capacity: 'asc' },
        });

        if (candidateTables.length === 0) {
          throw new ConflictError('Không có bàn nào phù hợp với số lượng khách yêu cầu');
        }

        // Check availability of each candidate
        for (const tbl of candidateTables) {
          const conflicting = await prisma.reservation.findFirst({
            where: {
              tableId: tbl.id,
              status: { in: ['CONFIRMED', 'CHECKED_IN', 'PENDING'] },
              reservationTime: {
                lt: new Date(reqEndMs + bufferMs),
                gt: new Date(reqStartMs - bufferMs - durationMinutes * 60 * 1000),
              },
            },
          });

          if (!conflicting) {
            targetTableId = tbl.id;
            break;
          }
        }

        if (!targetTableId) {
          throw new ConflictError(
            'Hiện tại các bàn phù hợp đã kín chỗ trong khung giờ này. Quý khách vui lòng chọn khung giờ khác.'
          );
        }
      } else {
        // Specific table requested, check conflict
        const conflicting = await prisma.reservation.findFirst({
          where: {
            tableId: targetTableId,
            status: { in: ['CONFIRMED', 'CHECKED_IN', 'PENDING'] },
            reservationTime: {
              lt: new Date(reqEndMs + bufferMs),
              gt: new Date(reqStartMs - bufferMs - durationMinutes * 60 * 1000),
            },
          },
        });

        if (conflicting) {
          throw new ConflictError('Bàn này đã có khách đặt trước trong khung giờ bạn chọn');
        }
      }

      const reservationCode = this.generateReservationCode();
      const newReservation = await prisma.reservation.create({
        data: {
          reservationCode,
          branchId: data.branchId,
          tableId: targetTableId,
          userId: data.userId || null,
          guestName: data.guestName,
          guestPhone: data.guestPhone,
          guestEmail: data.guestEmail || null,
          guestCount: data.guestCount,
          reservationTime: reservationDate,
          durationMinutes,
          status: 'CONFIRMED',
          depositAmount: data.depositAmount || 0,
          specialRequests: data.specialRequests || null,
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
      logger.warn('Prisma create reservation fallback in-memory: ' + err.message);
    }

    // In-Memory Fallback
    const candidateTables = inMemoryDB.tables.filter(
      (t) => t.branchId === data.branchId && t.isActive && t.capacity >= data.guestCount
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

  async getReservationByCode(code: string) {
    try {
      const res = await prisma.reservation.findUnique({
        where: { reservationCode: code },
        include: {
          table: { include: { area: true } },
          branch: true,
        },
      });
      if (res) return res;
    } catch (err: any) {
      // fallback
    }

    const memRes = inMemoryDB.reservations.find(
      (r) => r.reservationCode.toUpperCase() === code.trim().toUpperCase()
    );
    if (!memRes) throw new NotFoundError('Không tìm thấy thông tin đặt bàn với mã này');
    return {
      ...memRes,
      table: inMemoryDB.tables.find((t) => t.id === memRes.tableId),
      branch: inMemoryDB.branches.find((b) => b.id === memRes.branchId),
    };
  }

  async checkInReservation(reservationId: string, employeeUserId: string) {
    try {
      const res = await prisma.reservation.findUnique({
        where: { id: reservationId },
        include: { table: true },
      });
      if (!res) throw new NotFoundError('Không tìm thấy bản ghi đặt bàn');
      if (!res.tableId) throw new BadRequestError('Chưa gán bàn cho lượt đặt này');

      // Update reservation status and table status
      const updatedRes = await prisma.reservation.update({
        where: { id: reservationId },
        data: {
          status: 'CHECKED_IN',
          checkedInAt: new Date(),
        },
      });

      await prisma.restaurantTable.update({
        where: { id: res.tableId },
        data: { status: 'OCCUPIED' },
      });

      // Create service session with QR token
      const session = await prisma.serviceSession.create({
        data: {
          branchId: res.branchId,
          tableId: res.tableId,
          reservationId: res.id,
          openedById: employeeUserId,
          guestCount: res.guestCount,
          status: 'OPEN',
        },
      });

      realtimeEvents.notifyTableStatusChanged({ tableId: res.tableId, status: 'OCCUPIED' });
      return { reservation: updatedRes, session };
    } catch (err: any) {
      if (err instanceof NotFoundError || err instanceof BadRequestError) throw err;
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
}

export const reservationService = new ReservationService();

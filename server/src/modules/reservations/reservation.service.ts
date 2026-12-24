import crypto from 'crypto';
import { prisma, isPersistentDatabaseRequired } from '../../lib/prisma.js';
import { inMemoryDB } from '../../lib/mockData.js';
import { BadRequestError, ConflictError, ForbiddenError, NotFoundError } from '../../lib/errors.js';
import { realtimeEvents } from '../../realtime/socket.js';
import { logger } from '../../lib/logger.js';
import { tableCapacityEngine } from './tableCapacityEngine.js';
import { assertStaffBranchAccess } from '../../lib/branchScope.js';
import { recordAuditLog } from '../../lib/audit.js';
import { TokenPayload } from '../../lib/jwt.js';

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

function getReservationBranchLockKey(branchId: string): bigint {
  const hash = crypto.createHash('md5').update(`reservation_branch:${branchId}`).digest('hex');
  let val = BigInt('0x' + hash.substring(0, 16));
  if (val >= 0x8000000000000000n) val -= 0x10000000000000000n;
  return val;
}

function getICTMinutesOfDay(date: Date): { minutes: number; hhmm: string } {
  const hhmm = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Ho_Chi_Minh',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(date);
  const [hStr, mStr] = hhmm.split(':');
  const h = Number(hStr) === 24 ? 0 : Number(hStr);
  const m = Number(mStr) || 0;
  return { minutes: h * 60 + m, hhmm: `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}` };
}

function parseHHMMToMinutes(hhmm: string | null | undefined, fallbackMinutes: number): number {
  if (!hhmm || !/^\d{1,2}:\d{2}$/.test(hhmm.trim())) return fallbackMinutes;
  const [h, m] = hhmm.trim().split(':').map(Number);
  return h * 60 + m;
}

const RESERVATION_TRANSITIONS: Record<string, string[]> = {
  PENDING: ['CONFIRMED', 'CANCELLED', 'NO_SHOW'],
  CONFIRMED: ['CANCELLED', 'NO_SHOW'],
  CHECKED_IN: ['COMPLETED', 'CANCELLED'],
  CANCELLED: [],
  NO_SHOW: [],
  COMPLETED: [],
};

export class ReservationService {
  private generateReservationCode(): string {
    const date = new Date();
    const yearMonth = `${date.getFullYear()}${String(date.getMonth() + 1).padStart(2, '0')}`;
    const randomNum = Math.floor(1000 + Math.random() * 9000);
    return `RES-${yearMonth}-${randomNum}`;
  }

  async expireOverdueReservations(branchId?: string) {
    const expireCutoff = new Date(Date.now() - 15 * 60 * 1000);
    try {
      await prisma.reservation.updateMany({
        where: {
          ...(branchId && { branchId }),
          status: { in: ['PENDING', 'CONFIRMED'] },
          reservationTime: { lt: expireCutoff },
        },
        data: {
          status: 'NO_SHOW',
          cancellationReason: 'Tự động hết hạn do quá giờ hẹn 15 phút khách chưa đến',
        },
      });
    } catch {
      // Ignore if DB unavailable in non-persistent mode
    }
  }

  async checkCapacity(params: {
    branchId: string;
    guestCount: number;
    reservationTime: string | Date;
    durationMinutes?: number;
    areaId?: string;
  }) {
    await this.expireOverdueReservations(params.branchId);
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
    idempotencyKey?: string | null;
  }) {
    const cleanName = typeof data.guestName === 'string' ? data.guestName.trim() : '';
    if (!cleanName || cleanName.length < 2 || cleanName.length > 100) {
      throw new BadRequestError('Vui lòng cung cấp tên khách hàng đặt bàn (từ 2 đến 100 ký tự)');
    }

    const cleanPhone = typeof data.guestPhone === 'string' ? data.guestPhone.trim() : '';
    if (!cleanPhone || !/^(0|\+84)[35789][0-9]{8}$/.test(cleanPhone)) {
      throw new BadRequestError('Số điện thoại liên hệ không hợp lệ');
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

    const cleanIdempotencyKey =
      typeof data.idempotencyKey === 'string' && data.idempotencyKey.trim()
        ? data.idempotencyKey.trim().slice(0, 128)
        : null;

    const durationMinutes = data.durationMinutes || 90;
    let bufferMinutes = 15;
    let branchOpenTime = '08:00';
    let branchCloseTime = '22:30';

    try {
      const [branchRow, restRow] = await Promise.all([
        prisma.branch.findUnique({
          where: { id: data.branchId },
          select: { id: true, isActive: true, openTime: true, closeTime: true },
        }),
        prisma.restaurant.findFirst({ select: { bufferTimeMinutes: true } }),
      ]);
      if (branchRow) {
        if (!branchRow.isActive) {
          throw new BadRequestError('Chi nhánh này hiện tạm ngừng tiếp nhận đặt bàn');
        }
        branchOpenTime = branchRow.openTime || '08:00';
        branchCloseTime = branchRow.closeTime || '22:30';
      } else if (isPersistentDatabaseRequired()) {
        throw new NotFoundError('Không tìm thấy chi nhánh đặt bàn');
      }
      if (restRow?.bufferTimeMinutes && restRow.bufferTimeMinutes > 0) {
        bufferMinutes = restRow.bufferTimeMinutes;
      }
    } catch (cfgErr: any) {
      if (cfgErr instanceof BadRequestError || cfgErr instanceof NotFoundError) throw cfgErr;
    }

    const { minutes: reqMin, hhmm: reqHHMM } = getICTMinutesOfDay(reservationDate);
    const openMin = parseHHMMToMinutes(branchOpenTime, 8 * 60);
    const closeMin = parseHHMMToMinutes(branchCloseTime, 22 * 60 + 30);
    if (reqMin < openMin || reqMin > closeMin) {
      throw new BadRequestError(
        `Giờ đặt bàn (${reqHHMM}) nằm ngoài giờ hoạt động của chi nhánh (${branchOpenTime} - ${branchCloseTime})`
      );
    }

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



    // Check with Prisma inside atomic transaction with Branch Advisory Lock (DEF-OPS-01)
    try {
      const newReservation = await prisma.$transaction(async (tx) => {
        // Khóa tuần tự theo chi nhánh chống race condition đặt trùng 1 bàn cùng lúc
        const lockKey = getReservationBranchLockKey(data.branchId);
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(${lockKey});`;

        // Chống gửi yêu cầu trùng lặp theo idempotencyKey
        if (cleanIdempotencyKey) {
          const dupRes = await tx.reservation.findUnique({
            where: { idempotencyKey: cleanIdempotencyKey },
            include: { table: { include: { area: true } }, branch: true },
          });
          if (dupRes) {
            return dupRes;
          }
        }

        // Tự động hết hạn các lượt quá 15p để giải phóng bàn
        await tx.reservation.updateMany({
          where: {
            branchId: data.branchId,
            status: { in: ['PENDING', 'CONFIRMED'] },
            reservationTime: { lt: new Date(Date.now() - 15 * 60 * 1000) },
          },
          data: {
            status: 'NO_SHOW',
            cancellationReason: 'Tự động hết hạn do quá giờ hẹn 15 phút khách chưa đến',
          },
        });

        // 1. Truy vấn các lượt đặt bàn đang hoạt động trong cửa sổ rộng (±6 giờ) và lọc trùng chính xác theo duration + 15 phút buffer
        const windowCandidates = await tx.reservation.findMany({
          where: {
            branchId: data.branchId,
            status: { in: ['CONFIRMED', 'CHECKED_IN', 'PENDING'] },
            reservationTime: {
              lt: new Date(reqEndMs + bufferMs),
              gt: new Date(reqStartMs - 6 * 3600 * 1000),
            },
          },
          select: {
            id: true,
            tableId: true,
            mergedTableIds: true,
            reservationTime: true,
            durationMinutes: true,
          },
        });

        const activeReservationsInWindow = windowCandidates.filter((r) => {
          const rStart = new Date(r.reservationTime).getTime();
          const rEnd = rStart + (r.durationMinutes || 90) * 60 * 1000;
          return reqStartMs < rEnd + bufferMs && reqEndMs + bufferMs > rStart;
        });

        let resolvedTableId = targetTableId;
        let resolvedMergedStr = mergedTableIdsString;
        let resolvedSpecialRequests = finalSpecialRequests;
        let resolvedStatus: 'CONFIRMED' | 'PENDING' = initialStatus;

        const isNearPresent = Math.abs(reqStartMs - Date.now()) <= 2 * 3600 * 1000;
        const activeSessionTableIds = new Set<string>();
        if (isNearPresent) {
          const activeSessions = await tx.serviceSession.findMany({
            where: { branchId: data.branchId, status: { in: ['OPEN', 'PAYMENT_PENDING'] } },
            select: { tableId: true },
          });
          activeSessions.forEach((s) => activeSessionTableIds.add(s.tableId));
        }

        if (data.mergedTableIds && data.mergedTableIds.length > 1) {
          const clusterTables = await tx.restaurantTable.findMany({
            where: { id: { in: data.mergedTableIds }, branchId: data.branchId, isActive: true },
            select: { id: true, status: true, capacity: true },
          });
          if (clusterTables.length !== data.mergedTableIds.length || clusterTables.some((t) => t.status === 'MAINTENANCE')) {
            throw new BadRequestError('Một hoặc nhiều bàn trong cụm ghép không thuộc chi nhánh hoặc đang bảo trì');
          }
          const clusterCapacity = clusterTables.reduce((sum, t) => sum + t.capacity, 0);
          if (clusterCapacity < data.guestCount) {
            throw new BadRequestError(
              `Tổng sức chứa cụm bàn ghép (${clusterCapacity} chỗ) không đủ cho ${data.guestCount} khách`
            );
          }
          if (isNearPresent && clusterTables.some((t) => ['OCCUPIED', 'CLEANING'].includes(t.status) || activeSessionTableIds.has(t.id))) {
            throw new ConflictError('Một trong các bàn trong cụm ghép hiện đang có khách hoặc đang dọn dẹp');
          }
          const conflictId = data.mergedTableIds.find((tblId) =>
            isTableOccupiedInReservations(tblId, activeReservationsInWindow)
          );
          if (conflictId) {
            throw new ConflictError('Một trong các bàn trong cụm ghép đã có khách đặt trước trong khung giờ bạn chọn');
          }
        } else if (!resolvedTableId) {
          const candidateTables = await tx.restaurantTable.findMany({
            where: {
              branchId: data.branchId,
              isActive: true,
              status: { not: 'MAINTENANCE' },
              capacity: { gte: data.guestCount },
            },
            orderBy: { capacity: 'asc' },
          });

          for (const tbl of candidateTables) {
            if (isNearPresent && (['OCCUPIED', 'CLEANING'].includes(tbl.status) || activeSessionTableIds.has(tbl.id))) {
              continue;
            }
            if (!isTableOccupiedInReservations(tbl.id, activeReservationsInWindow)) {
              resolvedTableId = tbl.id;
              break;
            }
          }

          if (!resolvedTableId) {
            const capacityCheck = await tableCapacityEngine.checkCapacity({
              branchId: data.branchId,
              guestCount: data.guestCount,
              reservationTime: reservationDate,
              durationMinutes,
            });

            if (capacityCheck.mergedTableOptions.length > 0) {
              const bestCluster = capacityCheck.mergedTableOptions[0];
              resolvedTableId = bestCluster.tableIds[0];
              resolvedMergedStr = JSON.stringify(bestCluster.tableIds);
              const clusterNote = `[Ghép bàn: ${bestCluster.description}]`;
              resolvedSpecialRequests = resolvedSpecialRequests ? `${resolvedSpecialRequests} | ${clusterNote}` : clusterNote;
            } else if (data.guestCount >= 15) {
              resolvedStatus = 'PENDING';
              const largestTable = await tx.restaurantTable.findFirst({
                where: { branchId: data.branchId, isActive: true },
                orderBy: { capacity: 'desc' },
              });
              resolvedTableId = largestTable?.id || null;
              const partyNote = `[Yêu cầu tư vấn tiệc lớn: ${data.guestCount} khách - Chờ quản lý bố trí mặt bằng]`;
              resolvedSpecialRequests = resolvedSpecialRequests ? `${resolvedSpecialRequests} | ${partyNote}` : partyNote;
            } else {
              throw new ConflictError(
                `Hiện tại nhà hàng chưa có bàn phù hợp cho ${data.guestCount} khách vào thời gian bạn chọn. Vui lòng chọn khung giờ khác, khu vực khác hoặc liên hệ nhà hàng để được hỗ trợ.`
              );
            }
          }
        } else {
          const requestedTable = await tx.restaurantTable.findUnique({
            where: { id: resolvedTableId },
          });
          if (!requestedTable) {
            throw new BadRequestError('Không tìm thấy bàn đã chọn');
          }
          if (requestedTable.branchId !== data.branchId) {
            throw new BadRequestError('Bàn đã chọn không thuộc chi nhánh yêu cầu');
          }
          if (!requestedTable.isActive || requestedTable.status === 'MAINTENANCE') {
            throw new BadRequestError('Bàn đã chọn đang trong quá trình bảo trì hoặc không thể tiếp nhận đặt chỗ');
          }
          if (requestedTable.capacity < data.guestCount) {
            throw new BadRequestError(
              `Bàn ${requestedTable.code} có sức chứa tối đa ${requestedTable.capacity} khách, không đủ cho ${data.guestCount} khách`
            );
          }
          if (isNearPresent && (['OCCUPIED', 'CLEANING'].includes(requestedTable.status) || activeSessionTableIds.has(requestedTable.id))) {
            throw new ConflictError(`Bàn ${requestedTable.code} hiện đang có khách hoặc đang được dọn dẹp`);
          }
          if (isTableOccupiedInReservations(resolvedTableId, activeReservationsInWindow)) {
            throw new ConflictError('Bàn này đã có khách đặt trước trong khung giờ bạn chọn');
          }
        }

        const reservationCode = this.generateReservationCode();
        return await tx.reservation.create({
          data: {
            reservationCode,
            branchId: data.branchId,
            tableId: resolvedTableId,
            mergedTableIds: resolvedMergedStr,
            idempotencyKey: cleanIdempotencyKey,
            userId: data.userId || null,
            guestName: cleanName,
            guestPhone: cleanPhone,
            guestEmail: data.guestEmail?.trim() || null,
            guestCount: data.guestCount,
            reservationTime: reservationDate,
            durationMinutes,
            status: resolvedStatus,
            depositAmount: data.depositAmount || (data.guestCount >= 6 ? 200000 : 0),
            specialRequests: resolvedSpecialRequests,
          },
          include: {
            table: { include: { area: true } },
            branch: true,
          },
        });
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
    await this.expireOverdueReservations(branchId);
    try {
      const list = await prisma.reservation.findMany({
        where: branchId ? { branchId } : {},
        include: {
          table: { include: { area: true } },
          branch: true,
        },
        orderBy: [
          { createdAt: 'desc' },
          { reservationTime: 'desc' },
        ],
      });
      if (isPersistentDatabaseRequired() || list.length > 0) return list;
    } catch (err: any) {
      if (isPersistentDatabaseRequired()) {
        logger.error('Prisma getReservations failed in persistent DB mode: ' + err.message);
        throw err;
      }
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
      if (isPersistentDatabaseRequired()) {
        logger.error('Prisma getReservationByCode failed in persistent DB mode: ' + err.message);
        throw err;
      }
      // fallback
    }

    if (!res) {
      if (isPersistentDatabaseRequired()) {
        throw new NotFoundError('Không tìm thấy thông tin đặt bàn với mã này');
      }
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
      ['SUPER_ADMIN', 'MANAGER', 'RECEPTIONIST', 'WAITER', 'CASHIER'].includes(user.role);
    const isAuthorizedBranchStaff =
      isStaff && (user.role === 'SUPER_ADMIN' || (Boolean(user.branchId) && user.branchId === res.branchId));
    const isOwner = user && res.userId && res.userId === user.userId;

    if (!isAuthorizedBranchStaff && !isOwner) {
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
      if (isPersistentDatabaseRequired()) {
        logger.error('Prisma find reservation by code failed in persistent DB mode: ' + err.message);
        throw err;
      }
      logger.warn('Prisma find reservation by code fallback: ' + err.message);
    }

    if (!existing && !isPersistentDatabaseRequired()) {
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

    // Verify ownership (DEF-SEC-05: bỏ 'ADMIN' không tồn tại, kiểm tra chi nhánh với staff, bắt buộc khớp toàn bộ SĐT)
    const isStaff =
      user &&
      ['SUPER_ADMIN', 'MANAGER', 'RECEPTIONIST', 'WAITER', 'CASHIER'].includes(user.role);
    const isOwner = user && existing.userId && existing.userId === user.userId;

    if (isStaff) {
      assertStaffBranchAccess(
        user,
        existing.branchId,
        'Bạn không có quyền hủy lượt đặt bàn của chi nhánh khác'
      );
    } else if (!isOwner) {
      const guestPhone = existing.guestPhone || '';
      const phoneClean = (phone || '').replace(/\D/g, '');
      const guestClean = guestPhone.replace(/\D/g, '');

      if (!phoneClean || phoneClean.length < 9 || phoneClean !== guestClean) {
        throw new BadRequestError(
          'Vui lòng nhập chính xác số điện thoại đầy đủ đã dùng khi đặt bàn để xác thực hủy'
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
      await recordAuditLog({
        userId: user?.userId,
        userEmail: user?.email || existing.guestEmail || undefined,
        action: 'CANCEL_RESERVATION',
        entity: 'Reservation',
        entityId: existing.id,
        oldValues: { status: existing.status },
        newValues: {
          status: 'CANCELLED',
          branchId: existing.branchId,
          reservationCode: existing.reservationCode,
          cancellationReason: reason,
          cancelledBy: isStaff ? 'STAFF' : isOwner ? 'OWNER' : 'GUEST_LOOKUP',
        },
      });
      return updated;
    } catch (err: any) {
      if (isPersistentDatabaseRequired()) {
        if (err?.code === 'P2025') throw new NotFoundError('Không tìm thấy thông tin đặt bàn với mã này');
        logger.error('Prisma cancel reservation failed in persistent DB mode: ' + err.message);
        throw err;
      }
      logger.warn('Prisma cancel reservation fallback: ' + err.message);
    }

    existing.status = 'CANCELLED';
    existing.cancellationReason = reason;
    return existing;
  }

  async checkInReservation(reservationId: string, employeeUserId: string, authUser?: TokenPayload) {
    try {
      // Update reservation status, table status and create session in single atomic transaction with FOR UPDATE (DEF-OPS-01)
      const outcome = await prisma.$transaction(async (tx) => {
        const lockedRows: Array<{
          id: string;
          status: string;
          branchId: string;
          tableId: string | null;
          guestCount: number;
          reservationTime: Date;
        }> = await tx.$queryRaw`
          SELECT id, status, "branchId", "tableId", "guestCount", "reservationTime"
          FROM "Reservation"
          WHERE id = ${reservationId}
          FOR UPDATE
        `;

        if (!lockedRows || lockedRows.length === 0) {
          throw new NotFoundError('Không tìm thấy bản ghi đặt bàn');
        }
        const res = lockedRows[0];

        if (authUser) {
          assertStaffBranchAccess(
            authUser,
            res.branchId,
            'Bạn không có quyền check-in lượt đặt bàn của chi nhánh khác'
          );
        }

        // Chưa đến cận giờ nhận bàn (chỉ cho phép check-in trong vòng 60 phút trước giờ hẹn)
        const resTimeMs = new Date(res.reservationTime).getTime();
        if (
          (res.status === 'CONFIRMED' || res.status === 'PENDING') &&
          resTimeMs - Date.now() > 60 * 60 * 1000
        ) {
          const formattedIct = new Intl.DateTimeFormat('vi-VN', {
            timeZone: 'Asia/Ho_Chi_Minh',
            hour: '2-digit',
            minute: '2-digit',
            day: '2-digit',
            month: '2-digit',
            year: 'numeric',
          }).format(new Date(res.reservationTime));
          throw new BadRequestError(
            `Chưa đến cận giờ nhận bàn. Chỉ được phép check-in trong vòng 60 phút trước giờ hẹn (${formattedIct})`
          );
        }

        // Tự động hết hạn nếu đã quá 15 phút kể từ giờ đặt (return cleanly để lưu trạng thái NO_SHOW thay vì rollback)
        if (
          (res.status === 'CONFIRMED' || res.status === 'PENDING') &&
          Date.now() - resTimeMs > 15 * 60 * 1000
        ) {
          await tx.reservation.update({
            where: { id: reservationId },
            data: {
              status: 'NO_SHOW',
              cancellationReason: 'Tự động hết hạn do quá giờ hẹn 15 phút khách chưa đến',
            },
          });
          return { expiredNoShow: true as const };
        }

        // DEF-OPS-01: Chặn tuyệt đối check-in đơn CANCELLED, COMPLETED, NO_SHOW hoặc đã CHECKED_IN
        if (res.status !== 'CONFIRMED' && res.status !== 'PENDING') {
          throw new BadRequestError(
            `Không thể check-in lượt đặt bàn đang ở trạng thái ${res.status}`
          );
        }

        if (!res.tableId) throw new BadRequestError('Chưa gán bàn cho lượt đặt này');

        const uRes = await tx.reservation.update({
          where: { id: reservationId },
          data: {
            status: 'CHECKED_IN',
            checkedInAt: new Date(),
          },
        });

        await tx.restaurantTable.update({
          where: { id: res.tableId },
          data: { status: 'OCCUPIED' },
        });

        const ses = await tx.serviceSession.create({
          data: {
            branchId: res.branchId,
            tableId: res.tableId,
            reservationId: res.id,
            openedById: employeeUserId,
            guestCount: res.guestCount,
            status: 'OPEN',
          },
        });

        return {
          expiredNoShow: false as const,
          updatedRes: uRes,
          session: ses,
          branchId: res.branchId,
          tableId: res.tableId,
        };
      });

      if (outcome.expiredNoShow) {
        throw new BadRequestError('Đặt bàn đã quá hạn giữ bàn (15 phút) và đã chuyển sang trạng thái NO_SHOW');
      }

      const { updatedRes, session, branchId, tableId } = outcome;

      realtimeEvents.notifyTableStatusChanged({ tableId, status: 'OCCUPIED', branchId });
      return { reservation: updatedRes, session };
    } catch (err: any) {
      if (err instanceof NotFoundError || err instanceof BadRequestError || err instanceof ForbiddenError) throw err;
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
    if (
      (memRes.status === 'CONFIRMED' || memRes.status === 'PENDING') &&
      new Date(memRes.reservationTime).getTime() - Date.now() > 60 * 60 * 1000
    ) {
      throw new BadRequestError('Chưa đến cận giờ nhận bàn. Chỉ được phép check-in trong vòng 60 phút trước giờ hẹn');
    }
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
    options?: { tableId?: string | null; cancellationReason?: string },
    authUser?: TokenPayload
  ) {
    if (status === 'CHECKED_IN') {
      throw new BadRequestError('Vui lòng sử dụng quy trình Check-in chính thức để nhận bàn cho khách');
    }

    try {
      const updated = await prisma.$transaction(async (tx) => {
        const lockedRows: Array<{
          id: string;
          status: string;
          branchId: string;
          tableId: string | null;
          guestCount: number;
          reservationTime: Date;
          durationMinutes: number;
        }> = await tx.$queryRaw`
          SELECT id, status, "branchId", "tableId", "guestCount", "reservationTime", "durationMinutes"
          FROM "Reservation"
          WHERE id = ${id}
          FOR UPDATE
        `;
        if (!lockedRows || lockedRows.length === 0) {
          throw new NotFoundError('Không tìm thấy lượt đặt bàn');
        }
        const existing = lockedRows[0];

        if (authUser) {
          assertStaffBranchAccess(
            authUser,
            existing.branchId,
            'Bạn không có quyền cập nhật trạng thái đặt bàn của chi nhánh khác'
          );
        }

        if (existing.status !== status) {
          const allowed = RESERVATION_TRANSITIONS[existing.status] || [];
          if (!allowed.includes(status)) {
            throw new BadRequestError(
              `Chuyển đổi trạng thái không hợp lệ: Không thể chuyển đặt bàn từ "${existing.status}" sang "${status}"`
            );
          }
        }

        // Chặn xác nhận lại đơn đã quá hạn
        if (
          status === 'CONFIRMED' &&
          Date.now() - new Date(existing.reservationTime).getTime() > 15 * 60 * 1000
        ) {
          throw new BadRequestError('Không thể xác nhận lượt đặt bàn đã quá hạn giữ bàn (15 phút)');
        }

        if (options?.tableId) {
          const lockKey = getReservationBranchLockKey(existing.branchId);
          await tx.$executeRaw`SELECT pg_advisory_xact_lock(${lockKey});`;

          const tbl = await tx.restaurantTable.findUnique({
            where: { id: options.tableId },
            select: { id: true, branchId: true, status: true, isActive: true, capacity: true, code: true },
          });
          if (!tbl || tbl.branchId !== existing.branchId) {
            throw new BadRequestError('Bàn được gán không thuộc chi nhánh của lượt đặt bàn này');
          }
          if (!tbl.isActive || tbl.status === 'MAINTENANCE') {
            throw new BadRequestError('Không thể gán bàn đang bảo trì cho lượt đặt bàn');
          }
          if (tbl.capacity < existing.guestCount) {
            throw new BadRequestError(
              `Bàn ${tbl.code} chỉ có sức chứa ${tbl.capacity} khách, không đủ cho ${existing.guestCount} khách`
            );
          }

          const bufferMs = 15 * 60 * 1000;
          const reqStartMs = new Date(existing.reservationTime).getTime();
          const reqEndMs = reqStartMs + (existing.durationMinutes || 90) * 60 * 1000;
          const candidates = await tx.reservation.findMany({
            where: {
              id: { not: existing.id },
              branchId: existing.branchId,
              status: { in: ['CONFIRMED', 'CHECKED_IN', 'PENDING'] },
              reservationTime: {
                lt: new Date(reqEndMs + bufferMs),
                gt: new Date(reqStartMs - 6 * 3600 * 1000),
              },
            },
            select: { id: true, tableId: true, mergedTableIds: true, reservationTime: true, durationMinutes: true },
          });
          const overlapping = candidates.filter((r) => {
            const rStart = new Date(r.reservationTime).getTime();
            const rEnd = rStart + (r.durationMinutes || 90) * 60 * 1000;
            return reqStartMs < rEnd + bufferMs && reqEndMs + bufferMs > rStart;
          });
          if (isTableOccupiedInReservations(options.tableId, overlapping)) {
            throw new ConflictError('Bàn được gán đã có khách đặt trước trong khung giờ này');
          }
        }

        const resUpdated = await tx.reservation.update({
          where: { id },
          data: {
            status,
            ...(options?.tableId && { tableId: options.tableId }),
            ...(options?.cancellationReason && {
              cancellationReason: options.cancellationReason,
            }),
          },
        });

        await recordAuditLog({
          userId: authUser?.userId,
          userEmail: authUser?.email,
          action: 'UPDATE_RESERVATION_STATUS',
          entity: 'Reservation',
          entityId: id,
          oldValues: { status: existing.status, tableId: existing.tableId },
          newValues: { status, tableId: options?.tableId || existing.tableId, branchId: existing.branchId },
        });

        return resUpdated;
      });
      return updated;
    } catch (err: any) {
      if (
        err instanceof ForbiddenError ||
        err instanceof BadRequestError ||
        err instanceof NotFoundError ||
        err instanceof ConflictError
      ) {
        throw err;
      }
      if (isPersistentDatabaseRequired()) {
        if (err?.code === 'P2025') throw new NotFoundError('Không tìm thấy lượt đặt bàn');
        logger.error('Prisma update reservation status failed in persistent DB mode: ' + err.message);
        throw err;
      }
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
      if (isPersistentDatabaseRequired()) {
        logger.error('Prisma getUserReservations failed in persistent DB mode: ' + err.message);
        throw err;
      }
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

        if (!['PENDING', 'CONFIRMED'].includes(existing.status)) {
          throw new BadRequestError(`Không thể hủy lượt đặt bàn đang ở trạng thái ${existing.status}`);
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
      if (isPersistentDatabaseRequired()) {
        throw new NotFoundError('Không tìm thấy lượt đặt bàn');
      }
    } catch (err: any) {
      if (err instanceof ForbiddenError || err instanceof BadRequestError || err instanceof NotFoundError) {
        throw err;
      }
      if (isPersistentDatabaseRequired()) {
        logger.error('Prisma cancelUserReservation failed in persistent DB mode: ' + err.message);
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

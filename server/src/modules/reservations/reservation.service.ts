import crypto from 'crypto';
import { Prisma } from '@prisma/client';
import { prisma, isPersistentDatabaseRequired } from '../../lib/prisma.js';
import { inMemoryDB } from '../../lib/mockData.js';
import { BadRequestError, ConflictError, ForbiddenError, NotFoundError } from '../../lib/errors.js';
import { realtimeEvents } from '../../realtime/socket.js';
import { logger } from '../../lib/logger.js';
import { tableCapacityEngine } from './tableCapacityEngine.js';
import { getReservationPolicy } from './reservationPolicy.js';
import { assertStaffBranchAccess } from '../../lib/branchScope.js';
import { recordAuditLog } from '../../lib/audit.js';
import { TokenPayload } from '../../lib/jwt.js';
import { notificationService } from '../notifications/notification.service.js';

const NO_SHOW_SCHEDULER_LOCK_KEY = 92837465101n;

export function parseReservationTableIds(
  tableId?: string | null,
  mergedTableIds?: string | null
): string[] {
  const ids = new Set<string>();
  if (tableId) ids.add(tableId);
  if (mergedTableIds) {
    try {
      const parsed = JSON.parse(mergedTableIds);
      if (Array.isArray(parsed)) {
        for (const item of parsed) {
          if (typeof item === 'string' && item.trim()) ids.add(item.trim());
        }
      }
    } catch {
      const tokens = mergedTableIds.replace(/[\[\]"]/g, '').split(',').map((t) => t.trim());
      for (const t of tokens) {
        if (t) ids.add(t);
      }
    }
  }
  return Array.from(ids);
}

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
  CHECKED_IN: ['COMPLETED'],
  CANCELLED: [],
  NO_SHOW: [],
  COMPLETED: [],
};

function sanitizePublicSpecialRequests(raw?: string | null): string | null {
  if (!raw) return null;
  const cleaned = raw
    .split('|')
    .map((part) => part.trim())
    .filter((part) => part && !/^\[.*\]$/.test(part))
    .join(' | ')
    .trim();
  return cleaned || null;
}

export class ReservationService {
  private generateReservationCode(): string {
    const date = new Date();
    const yearMonth = `${date.getFullYear()}${String(date.getMonth() + 1).padStart(2, '0')}`;
    const randomToken = crypto.randomBytes(3).toString('hex').toUpperCase();
    return `RES-${yearMonth}-${randomToken}`;
  }

  private async releaseTablesIfIdle(
    tx: any,
    tableIds: string[],
    excludeReservationIds: string[],
    bufferMinutes: number,
    tableHoldMinutes: number
  ): Promise<Array<{ id: string; code: string; branchId: string; status: 'AVAILABLE' }>> {
    const released: Array<{ id: string; code: string; branchId: string; status: 'AVAILABLE' }> = [];
    if (tableIds.length === 0) return released;

    const nowMs = Date.now();
    const bufferMs = bufferMinutes * 60 * 1000;
    const holdMs = tableHoldMinutes * 60 * 1000;
    const sortedIds = [...new Set(tableIds)].sort();

    for (const tid of sortedIds) {
      const tblRows: Array<{ id: string; code: string; branchId: string; status: string }> =
        await tx.$queryRaw`
          SELECT id, code, "branchId", status
          FROM "RestaurantTable"
          WHERE id = ${tid}
          FOR UPDATE
        `;
      if (!tblRows || tblRows.length === 0) continue;
      const tbl = tblRows[0];
      if (tbl.status !== 'RESERVED') continue;

      const activeSessions = await tx.serviceSession.count({
        where: { tableId: tid, status: { in: ['OPEN', 'PAYMENT_PENDING'] } },
      });
      if (activeSessions > 0) continue;

      const candidates = await tx.reservation.findMany({
        where: {
          branchId: tbl.branchId,
          ...(excludeReservationIds.length > 0 ? { id: { notIn: excludeReservationIds } } : {}),
          status: { in: ['CONFIRMED', 'PENDING', 'CHECKED_IN'] },
          reservationTime: {
            lt: new Date(nowMs + holdMs + bufferMs),
            gt: new Date(nowMs - 6 * 3600 * 1000),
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

      const overlappingNearNow = candidates.filter((r: any) => {
        const rStart = new Date(r.reservationTime).getTime();
        const rEnd = rStart + (r.durationMinutes || tableHoldMinutes) * 60 * 1000;
        return nowMs - bufferMs < rEnd + bufferMs && nowMs + holdMs + bufferMs > rStart;
      });

      if (isTableOccupiedInReservations(tid, overlappingNearNow)) continue;

      await tx.restaurantTable.update({
        where: { id: tid },
        data: { status: 'AVAILABLE' },
      });
      released.push({ id: tbl.id, code: tbl.code, branchId: tbl.branchId, status: 'AVAILABLE' });
    }

    return released;
  }

  async expireOverdueReservations(branchId?: string): Promise<{
    expiredCount: number;
    releasedTables: Array<{ id: string; code: string; branchId: string; status: 'AVAILABLE' }>;
    skippedBecauseLocked?: boolean;
  }> {
    const policy = await getReservationPolicy();
    const noShowCutoff = new Date(Date.now() - policy.noShowGraceMinutes * 60 * 1000);
    const depositCutoff = new Date(Date.now() - policy.depositHoldMinutes * 60 * 1000);

    try {
      const outcome = await prisma.$transaction(async (tx) => {
        if (!branchId) {
          const lockResult: Array<{ locked: boolean }> = await tx.$queryRaw`
            SELECT pg_try_advisory_xact_lock(${NO_SHOW_SCHEDULER_LOCK_KEY}) AS locked
          `;
          if (!lockResult[0]?.locked) {
            return {
              expiredCount: 0,
              expiredReservations: [] as any[],
              releasedTables: [] as Array<{ id: string; code: string; branchId: string; status: 'AVAILABLE' }>,
              skippedBecauseLocked: true,
            };
          }
        }

        // Sử dụng Prisma ORM để lọc theo ngày giờ chuẩn UTC (tránh lệch múi giờ trong raw SQL TIMESTAMP), sau đó khóa bằng FOR UPDATE SKIP LOCKED
        const preCandidates = await tx.reservation.findMany({
          where: {
            ...(branchId ? { branchId } : {}),
            OR: [
              { status: { in: ['PENDING', 'CONFIRMED'] }, reservationTime: { lt: noShowCutoff } },
              {
                status: 'PENDING',
                depositAmount: { gt: 0 },
                depositPaid: false,
                createdAt: { lt: depositCutoff },
              },
            ],
          },
          select: { id: true },
          orderBy: { reservationTime: 'asc' },
        });

        if (preCandidates.length === 0) {
          return {
            expiredCount: 0,
            expiredReservations: [] as any[],
            releasedTables: [] as Array<{ id: string; code: string; branchId: string; status: 'AVAILABLE' }>,
          };
        }

        const candidateIdList = preCandidates.map((c) => c.id);
        const lockedIds: Array<{ id: string }> = await tx.$queryRaw`
          SELECT id
          FROM "Reservation"
          WHERE id IN (${Prisma.join(candidateIdList)})
          FOR UPDATE SKIP LOCKED
        `;

        if (lockedIds.length === 0) {
          return {
            expiredCount: 0,
            expiredReservations: [] as any[],
            releasedTables: [] as Array<{ id: string; code: string; branchId: string; status: 'AVAILABLE' }>,
          };
        }

        const rawLockedRows = await tx.reservation.findMany({
          where: {
            id: { in: lockedIds.map((l) => l.id) },
            OR: [
              { status: { in: ['PENDING', 'CONFIRMED'] }, reservationTime: { lt: noShowCutoff } },
              {
                status: 'PENDING',
                depositAmount: { gt: 0 },
                depositPaid: false,
                createdAt: { lt: depositCutoff },
              },
            ],
          },
          orderBy: { reservationTime: 'asc' },
        });

        if (rawLockedRows.length === 0) {
          return {
            expiredCount: 0,
            expiredReservations: [] as any[],
            releasedTables: [] as Array<{ id: string; code: string; branchId: string; status: 'AVAILABLE' }>,
          };
        }

        const candidates = rawLockedRows;

        const affectedTableIds: string[] = [];
        const expiredIds: string[] = [];
        const expiredReservations: any[] = [];

        for (const r of candidates) {
          const isDepositTimeout =
            r.status === 'PENDING' &&
            Number(r.depositAmount) > 0 &&
            !r.depositPaid &&
            new Date(r.createdAt).getTime() < depositCutoff.getTime() &&
            new Date(r.reservationTime).getTime() >= noShowCutoff.getTime();

          const reason = isDepositTimeout
            ? `Tự động hết hạn do quá thời hạn ${policy.depositHoldMinutes} phút chưa thanh toán tiền cọc giữ bàn`
            : `Tự động hết hạn do quá giờ hẹn ${policy.noShowGraceMinutes} phút khách chưa đến`;

          // Giữ nguyên hoàn toàn depositAmount và depositPaid theo nguyên tắc kế toán tiền cọc
          const updatedRow = await tx.reservation.update({
            where: { id: r.id },
            data: {
              status: 'NO_SHOW',
              cancellationReason: reason,
            },
          });

          await tx.auditLog.create({
            data: {
              userId: null,
              userEmail: 'system:scheduler:no_show',
              action: 'AUTO_EXPIRE_NO_SHOW',
              entity: 'Reservation',
              entityId: r.id,
              oldValues: {
                status: r.status,
                depositAmount: Number(r.depositAmount || 0),
                depositPaid: r.depositPaid,
              },
              newValues: {
                status: 'NO_SHOW',
                branchId: r.branchId,
                reservationCode: r.reservationCode,
                reason,
                expiredType: isDepositTimeout ? 'DEPOSIT_TIMEOUT' : 'ARRIVAL_NO_SHOW',
              },
            },
          });

          expiredIds.push(r.id);
          expiredReservations.push(updatedRow);
          affectedTableIds.push(...parseReservationTableIds(r.tableId, r.mergedTableIds));
        }

        const releasedTables = await this.releaseTablesIfIdle(
          tx,
          affectedTableIds,
          expiredIds,
          policy.bufferTimeMinutes,
          policy.tableHoldMinutes
        );

        return {
          expiredCount: expiredReservations.length,
          expiredReservations,
          releasedTables,
        };
      });

      for (const tbl of outcome.releasedTables) {
        realtimeEvents.notifyTableStatusChanged(tbl);
      }

      for (const res of outcome.expiredReservations) {
        realtimeEvents.notifyReservationUpdated(res);
        void notificationService.dispatch({
          branchId: res.branchId,
          roles: ['RECEPTIONIST', 'MANAGER'],
          recipientUserIds: res.userId ? [res.userId] : [],
          type: 'RESERVATION',
          title: `Đặt bàn hết hạn: ${res.reservationCode}`,
          message: `${res.guestName} (${res.guestCount} khách) đã tự động chuyển sang NO_SHOW. ${res.cancellationReason || ''}`,
          link: `/reception?tab=reservations`,
          dedupKey: `res-noshow:${res.id}`,
        });
      }

      return {
        expiredCount: outcome.expiredCount,
        releasedTables: outcome.releasedTables,
        ...(outcome.skippedBecauseLocked ? { skippedBecauseLocked: true } : {}),
      };
    } catch {
      return { expiredCount: 0, releasedTables: [] };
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
    preOrderItems?: unknown;
    depositAmount?: number;
    userId?: string;
    idempotencyKey?: string | null;
  }) {
    // Khách vãng lai (chưa đăng nhập) chỉ được đặt bàn giữ chỗ, tuyệt đối không được gọi/chọn món trước
    const hasPreOrderArray = Array.isArray((data as any).preOrderItems) && (data as any).preOrderItems.length > 0;
    const hasPreOrderNote =
      typeof data.specialRequests === 'string' &&
      /\[\s*Món\s*đặt\s*trước\s*:/i.test(data.specialRequests);
    if (!data.userId && (hasPreOrderArray || hasPreOrderNote)) {
      throw new BadRequestError('Khách vãng lai chỉ được đặt bàn giữ chỗ, không được gọi món trước');
    }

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

    const policy = await getReservationPolicy();
    const durationMinutes = data.durationMinutes || policy.tableHoldMinutes;
    const bufferMinutes = policy.bufferTimeMinutes;
    let branchOpenTime = '08:00';
    let branchCloseTime = '22:30';

    try {
      const branchRow = await prisma.branch.findUnique({
        where: { id: data.branchId },
        select: { id: true, isActive: true, openTime: true, closeTime: true },
      });
      if (branchRow) {
        if (!branchRow.isActive) {
          throw new BadRequestError('Chi nhánh này hiện tạm ngừng tiếp nhận đặt bàn');
        }
        branchOpenTime = branchRow.openTime || '08:00';
        branchCloseTime = branchRow.closeTime || '22:30';
      } else if (isPersistentDatabaseRequired()) {
        throw new NotFoundError('Không tìm thấy chi nhánh đặt bàn');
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

    // Quy tắc đặt cọc tập trung từ policy: nhóm từ depositRequiredGuest trở lên bắt buộc đặt cọc và khởi tạo PENDING
    const requiresDeposit = data.guestCount >= policy.depositRequiredGuest;
    const computedDepositAmount = requiresDeposit
      ? Math.max(policy.defaultDepositAmount, Number(data.depositAmount || 0))
      : Math.max(0, Number(data.depositAmount || 0));
    const hasMandatoryDeposit = computedDepositAmount > 0;
    const depositHoldDeadlineIso = hasMandatoryDeposit
      ? new Date(Math.min(Date.now() + policy.depositHoldMinutes * 60 * 1000, reqStartMs)).toISOString()
      : null;

    let targetTableId = data.tableId;
    let mergedTableIdsString: string | null = null;
    let finalSpecialRequests = data.specialRequests || null;
    const initialStatus: 'CONFIRMED' | 'PENDING' = hasMandatoryDeposit ? 'PENDING' : 'CONFIRMED';

    // 1. Trường hợp khách chỉ định rõ cụm ghép bàn (mergedTableIds)
    if (data.mergedTableIds && Array.isArray(data.mergedTableIds) && data.mergedTableIds.length > 0) {
      const uniqueMergedIds = [...new Set(data.mergedTableIds)];
      targetTableId = uniqueMergedIds[0];
      mergedTableIdsString = uniqueMergedIds.length > 1 ? JSON.stringify(uniqueMergedIds) : null;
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

        // Tự động hết hạn các lượt quá 15p hoặc quá hạn chờ cọc trước khi kiểm tra bàn trống
        const noShowCutoff = new Date(Date.now() - policy.noShowGraceMinutes * 60 * 1000);
        const depositCutoff = new Date(Date.now() - policy.depositHoldMinutes * 60 * 1000);
        await tx.reservation.updateMany({
          where: {
            branchId: data.branchId,
            OR: [
              { status: { in: ['PENDING', 'CONFIRMED'] }, reservationTime: { lt: noShowCutoff } },
              {
                status: 'PENDING',
                depositAmount: { gt: 0 },
                depositPaid: false,
                createdAt: { lt: depositCutoff },
              },
            ],
          },
          data: {
            status: 'NO_SHOW',
            cancellationReason: `Tự động hết hạn do quá giờ giữ chỗ hoặc chưa thanh toán cọc đúng hạn`,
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
          const uniqueMergedIds = [...new Set(data.mergedTableIds)];
          const clusterTables = await tx.restaurantTable.findMany({
            where: { id: { in: uniqueMergedIds }, branchId: data.branchId, isActive: true },
            select: { id: true, code: true, areaId: true, status: true, capacity: true },
          });
          if (clusterTables.length !== uniqueMergedIds.length || clusterTables.some((t) => t.status === 'MAINTENANCE')) {
            throw new BadRequestError('Một hoặc nhiều bàn trong cụm ghép không thuộc chi nhánh hoặc đang bảo trì');
          }
          if (new Set(clusterTables.map((t) => t.areaId)).size !== 1) {
            throw new BadRequestError('Các bàn trong cụm ghép bắt buộc phải thuộc cùng một khu vực liền kề');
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
          const conflictId = uniqueMergedIds.find((tblId) =>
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
              const branchTablesDesc = await tx.restaurantTable.findMany({
                where: { branchId: data.branchId, isActive: true, status: { not: 'MAINTENANCE' } },
                orderBy: { capacity: 'desc' },
              });
              const freeLargestTable = branchTablesDesc.find(
                (t) =>
                  !isTableOccupiedInReservations(t.id, activeReservationsInWindow) &&
                  (!isNearPresent || (!['OCCUPIED', 'CLEANING'].includes(t.status) && !activeSessionTableIds.has(t.id)))
              );
              resolvedTableId = freeLargestTable?.id || null;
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
            depositAmount: computedDepositAmount,
            depositPaid: false,
            specialRequests: resolvedSpecialRequests,
          },
          include: {
            table: { include: { area: true } },
            branch: true,
          },
        });
      });

      realtimeEvents.notifyReservationCreated(newReservation);
      void notificationService.dispatch({
        branchId: newReservation.branchId,
        roles: ['RECEPTIONIST', 'MANAGER', 'SUPER_ADMIN'],
        type: 'RESERVATION',
        title: `Đặt bàn mới: ${newReservation.reservationCode}`,
        message: `${newReservation.guestName} đặt ${newReservation.guestCount} khách lúc ${getICTMinutesOfDay(new Date(newReservation.reservationTime)).hhmm}${hasMandatoryDeposit ? ` (Chờ cọc ${computedDepositAmount.toLocaleString('vi-VN')}đ)` : ''}.`,
        link: `/reception?tab=reservations`,
        dedupKey: `res-new:${newReservation.id}`,
      });
      await recordAuditLog({
        userId: data.userId || null,
        userEmail: data.guestEmail || null,
        action: 'CREATE_RESERVATION',
        entity: 'Reservation',
        entityId: newReservation.id,
        newValues: {
          reservationCode: newReservation.reservationCode,
          branchId: newReservation.branchId,
          guestCount: newReservation.guestCount,
          tableId: newReservation.tableId,
          status: newReservation.status,
          depositAmount: Number(newReservation.depositAmount || 0),
          depositPaid: newReservation.depositPaid,
        },
      });
      return {
        ...newReservation,
        depositRequired: hasMandatoryDeposit,
        depositHoldMinutes: hasMandatoryDeposit ? policy.depositHoldMinutes : 0,
        depositDeadline: depositHoldDeadlineIso,
      };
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
      status: initialStatus,
      depositAmount: computedDepositAmount,
      depositPaid: false,
      depositRequired: hasMandatoryDeposit,
      depositHoldMinutes: hasMandatoryDeposit ? policy.depositHoldMinutes : 0,
      depositDeadline: depositHoldDeadlineIso,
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

  async getReservationByCode(code: string, phone?: string, user?: any) {
    const genericNotFoundMsg =
      'Không tìm thấy thông tin đặt bàn khớp với mã đặt bàn và số điện thoại đã nhập.';
    const normalizedCode = (code || '').trim().toUpperCase();

    let res: any = null;
    try {
      res = await prisma.reservation.findUnique({
        where: { reservationCode: normalizedCode },
        include: {
          table: { include: { area: true } },
          branch: {
            select: {
              id: true,
              name: true,
              code: true,
              address: true,
              phone: true,
              openTime: true,
              closeTime: true,
            },
          },
        },
      });
    } catch (err: any) {
      if (isPersistentDatabaseRequired()) {
        logger.error('Prisma getReservationByCode failed in persistent DB mode: ' + err.message);
        throw err;
      }
      // fallback
    }

    if (!res && !isPersistentDatabaseRequired()) {
      const memRes = inMemoryDB.reservations.find(
        (r) => r.reservationCode.toUpperCase() === normalizedCode
      );
      if (memRes) {
        res = {
          ...memRes,
          table: inMemoryDB.tables.find((t) => t.id === memRes.tableId),
          branch: inMemoryDB.branches.find((b) => b.id === memRes.branchId),
        };
      }
    }

    const isStaff =
      user &&
      ['SUPER_ADMIN', 'MANAGER', 'RECEPTIONIST', 'WAITER', 'CASHIER'].includes(user.role);
    const isAuthorizedBranchStaff =
      isStaff && (user.role === 'SUPER_ADMIN' || (Boolean(user.branchId) && Boolean(res) && user.branchId === res.branchId));
    const isOwner = Boolean(user && res?.userId && res.userId === user.userId);

    if (!res) {
      throw new NotFoundError(genericNotFoundMsg);
    }

    if (isAuthorizedBranchStaff || isOwner) {
      return res;
    }

    // Khách vãng lai bắt buộc xác thực khớp đồng thời cả mã đặt bàn + số điện thoại
    const inputDigits = (phone || '').replace(/\D/g, '');
    const storedDigits = (res.guestPhone || '').replace(/\D/g, '');
    if (!inputDigits || inputDigits.length < 9 || inputDigits !== storedDigits) {
      throw new NotFoundError(genericNotFoundMsg);
    }

    return {
      reservationCode: res.reservationCode,
      guestName: res.guestName,
      guestCount: res.guestCount,
      reservationTime: res.reservationTime,
      durationMinutes: res.durationMinutes,
      status: res.status,
      depositAmount: Number(res.depositAmount || 0),
      depositPaid: Boolean(res.depositPaid),
      specialRequests: sanitizePublicSpecialRequests(res.specialRequests),
      branch: res.branch
        ? {
            name: res.branch.name,
            address: res.branch.address,
            phone: res.branch.phone,
            openTime: res.branch.openTime,
            closeTime: res.branch.closeTime,
          }
        : undefined,
      table: res.table
        ? {
            code: res.table.code,
            area: res.table.area ? { name: res.table.area.name } : undefined,
          }
        : undefined,
    };
  }

  async cancelReservationByLookupCode(
    code: string,
    cancellationReason?: string,
    phone?: string,
    user?: any
  ) {
    const policy = await getReservationPolicy();
    const normalizedCode = (code || '').trim().toUpperCase();
    let existing: any = null;
    try {
      existing = await prisma.reservation.findUnique({
        where: { reservationCode: normalizedCode },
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
        (r) => r.reservationCode.toUpperCase() === normalizedCode
      );
    }

    if (!existing) {
      throw new NotFoundError('Không tìm thấy thông tin đặt bàn khớp với mã đặt bàn và số điện thoại đã nhập.');
    }

    if (existing.status === 'CANCELLED') {
      throw new BadRequestError('Lượt đặt bàn này đã được hủy trước đó');
    }

    if (existing.status === 'NO_SHOW') {
      throw new BadRequestError('Lượt đặt bàn đã hết hạn quá giờ giữ bàn, không thể hủy');
    }

    if (existing.status === 'CHECKED_IN' || existing.status === 'COMPLETED') {
      throw new BadRequestError('Lượt đặt bàn đã hoàn thành hoặc khách đã nhận bàn, không thể hủy');
    }

    // Check cancellation limit (from policy, default 2 hours)
    const resTime = new Date(existing.reservationTime).getTime();
    const now = Date.now();
    if (resTime - now < policy.cancellationHoursLimit * 3600 * 1000) {
      throw new BadRequestError(
        `Chỉ có thể hủy đặt bàn trước giờ hẹn ít nhất ${policy.cancellationHoursLimit} tiếng theo chính sách`
      );
    }

    // Verify ownership (DEF-SEC-05)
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
      const { updated, releasedTables } = await prisma.$transaction(async (tx) => {
        const resUpdated = await tx.reservation.update({
          where: { id: existing.id },
          data: {
            status: 'CANCELLED',
            cancellationReason: reason,
          },
          include: {
            table: { select: { code: true, area: { select: { name: true } } } },
            branch: { select: { name: true, address: true, phone: true } },
          },
        });

        const released = await this.releaseTablesIfIdle(
          tx,
          parseReservationTableIds(existing.tableId, existing.mergedTableIds),
          [existing.id],
          policy.bufferTimeMinutes,
          policy.tableHoldMinutes
        );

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
        return { updated: resUpdated, releasedTables: released };
      });

      for (const tbl of releasedTables) {
        realtimeEvents.notifyTableStatusChanged(tbl);
      }
      realtimeEvents.notifyReservationUpdated(updated);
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
    const policy = await getReservationPolicy();
    const earlyWindowMs = policy.checkInEarlyWindowMinutes * 60 * 1000;
    const noShowGraceMs = policy.noShowGraceMinutes * 60 * 1000;

    try {
      // Update reservation status, table status and create session in single atomic transaction with FOR UPDATE (DEF-OPS-01)
      const outcome = await prisma.$transaction(async (tx) => {
        const lockedRows: Array<{
          id: string;
          status: string;
          branchId: string;
          tableId: string | null;
          mergedTableIds: string | null;
          guestCount: number;
          reservationTime: Date;
          depositAmount: any;
          depositPaid: boolean;
        }> = await tx.$queryRaw`
          SELECT id, status, "branchId", "tableId", "mergedTableIds", "guestCount", "reservationTime", "depositAmount", "depositPaid"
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
          resTimeMs - Date.now() > earlyWindowMs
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
            `Chưa đến cận giờ nhận bàn. Chỉ được phép check-in trong vòng ${policy.checkInEarlyWindowMinutes} phút trước giờ hẹn (${formattedIct})`
          );
        }

        // Tự động hết hạn nếu đã quá 15 phút kể từ giờ đặt (return cleanly để lưu trạng thái NO_SHOW thay vì rollback)
        if (
          (res.status === 'CONFIRMED' || res.status === 'PENDING') &&
          Date.now() - resTimeMs > noShowGraceMs
        ) {
          await tx.reservation.update({
            where: { id: reservationId },
            data: {
              status: 'NO_SHOW',
              cancellationReason: `Tự động hết hạn do quá giờ hẹn ${policy.noShowGraceMinutes} phút khách chưa đến`,
            },
          });
          const releasedTables = await this.releaseTablesIfIdle(
            tx,
            parseReservationTableIds(res.tableId, res.mergedTableIds),
            [reservationId],
            policy.bufferTimeMinutes,
            policy.tableHoldMinutes
          );
          return { expiredNoShow: true as const, releasedTables };
        }

        // DEF-OPS-01: Chặn tuyệt đối check-in đơn CANCELLED, COMPLETED, NO_SHOW hoặc đã CHECKED_IN
        if (res.status !== 'CONFIRMED' && res.status !== 'PENDING') {
          throw new BadRequestError(
            `Không thể check-in lượt đặt bàn đang ở trạng thái ${res.status}`
          );
        }

        // Wave 3: Đặt bàn yêu cầu tiền cọc còn đang PENDING (chưa đóng cọc và chưa duyệt ngoại lệ) -> chặn check-in
        if (res.status === 'PENDING' && Number(res.depositAmount || 0) > 0 && !res.depositPaid) {
          throw new BadRequestError(
            `Đặt bàn yêu cầu tiền cọc (${Number(res.depositAmount).toLocaleString('vi-VN')}đ) chưa được xác nhận thanh toán hoặc duyệt ngoại lệ.`
          );
        }

        if (!res.tableId) throw new BadRequestError('Chưa gán bàn cho lượt đặt này');

        const clusterTableIds = parseReservationTableIds(res.tableId, res.mergedTableIds);
        const clusterTables = await tx.restaurantTable.findMany({
          where: { id: { in: clusterTableIds } },
          select: { id: true, code: true, status: true, isActive: true },
        });
        if (clusterTables.length === 0 || clusterTables.some((t) => !t.isActive || t.status === 'MAINTENANCE')) {
          throw new BadRequestError('Bàn được gán đang bảo trì hoặc không khả dụng, vui lòng chuyển bàn khác trước khi check-in');
        }

        const conflictingSessions = await tx.serviceSession.findMany({
          where: {
            tableId: { in: clusterTableIds },
            status: { in: ['OPEN', 'PAYMENT_PENDING'] },
          },
          select: { id: true, tableId: true },
        });
        if (conflictingSessions.length > 0 || clusterTables.some((t) => t.status === 'OCCUPIED')) {
          throw new ConflictError('Bàn hoặc một phần cụm bàn ghép hiện đang phục vụ khách khác, chưa thể check-in');
        }

        const uRes = await tx.reservation.update({
          where: { id: reservationId },
          data: {
            status: 'CHECKED_IN',
            checkedInAt: new Date(),
          },
        });

        await tx.restaurantTable.updateMany({
          where: { id: { in: clusterTableIds } },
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
          clusterTableIds,
        };
      });

      if (outcome.expiredNoShow) {
        for (const tbl of outcome.releasedTables || []) {
          realtimeEvents.notifyTableStatusChanged(tbl);
        }
        throw new BadRequestError(
          `Đặt bàn đã quá hạn giữ bàn (${policy.noShowGraceMinutes} phút) và đã chuyển sang trạng thái NO_SHOW`
        );
      }

      const { updatedRes, session, branchId, tableId, clusterTableIds } = outcome;

      for (const tid of clusterTableIds) {
        realtimeEvents.notifyTableStatusChanged({ tableId: tid, status: 'OCCUPIED', branchId });
      }
      realtimeEvents.notifyReservationUpdated(updatedRes);
      void notificationService.dispatch({
        branchId,
        roles: ['WAITER', 'RECEPTIONIST', 'MANAGER'],
        recipientUserIds: updatedRes.userId ? [updatedRes.userId] : [],
        excludeUserId: employeeUserId,
        type: 'RESERVATION',
        title: `Khách đã check-in: ${updatedRes.reservationCode}`,
        message: `${updatedRes.guestName} (${updatedRes.guestCount} khách) đã nhận bàn và mở phiên phục vụ.`,
        link: `/waiter`,
        dedupKey: `res-checkin:${updatedRes.id}`,
      });
      await recordAuditLog({
        userId: employeeUserId,
        userEmail: authUser?.email || null,
        action: 'CHECKIN_RESERVATION',
        entity: 'Reservation',
        entityId: updatedRes.id,
        newValues: {
          branchId,
          tableId,
          sessionId: session.id,
          status: 'CHECKED_IN',
        },
      });
      return { reservation: updatedRes, session };
    } catch (err: any) {
      if (
        err instanceof NotFoundError ||
        err instanceof BadRequestError ||
        err instanceof ForbiddenError ||
        err instanceof ConflictError
      ) {
        throw err;
      }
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

  async confirmDeposit(
    reservationId: string,
    params: { mode: 'PAID' | 'EXCEPTION'; paymentReference?: string; reason?: string },
    authUser: TokenPayload
  ) {
    const mode = params.mode === 'EXCEPTION' ? 'EXCEPTION' : 'PAID';
    if (mode === 'EXCEPTION') {
      if (!['SUPER_ADMIN', 'MANAGER', 'RECEPTIONIST'].includes(authUser.role)) {
        throw new ForbiddenError('Chỉ Lễ tân, Quản lý hoặc Quản trị hệ thống mới được duyệt ngoại lệ tiền cọc');
      }
      if (!params.reason || params.reason.trim().length < 5) {
        throw new BadRequestError('Xác nhận ngoại lệ tiền cọc bắt buộc phải ghi rõ lý do (tối thiểu 5 ký tự)');
      }
    } else if (!['SUPER_ADMIN', 'MANAGER', 'RECEPTIONIST', 'CASHIER'].includes(authUser.role)) {
      throw new ForbiddenError('Bạn không có quyền xác nhận thanh toán tiền cọc đặt bàn');
    }

    const policy = await getReservationPolicy();
    const noShowGraceMs = policy.noShowGraceMinutes * 60 * 1000;
    const depositHoldMs = policy.depositHoldMinutes * 60 * 1000;

    const txOutcome = await prisma.$transaction(async (tx) => {
      const lockedRows: Array<{ id: string }> = await tx.$queryRaw`
        SELECT id
        FROM "Reservation"
        WHERE id = ${reservationId}
        FOR UPDATE
      `;

      if (!lockedRows || lockedRows.length === 0) {
        throw new NotFoundError('Không tìm thấy bản ghi đặt bàn');
      }
      const existing = await tx.reservation.findUnique({ where: { id: reservationId } });
      if (!existing) {
        throw new NotFoundError('Không tìm thấy bản ghi đặt bàn');
      }

      assertStaffBranchAccess(
        authUser,
        existing.branchId,
        'Bạn không có quyền xác nhận tiền cọc cho đặt bàn của chi nhánh khác'
      );

      if (['CHECKED_IN', 'COMPLETED'].includes(existing.status)) {
        throw new BadRequestError(`Đặt bàn đang ở trạng thái ${existing.status}, không thể xác nhận tiền cọc`);
      }

      if (mode === 'PAID' && existing.status === 'CONFIRMED' && existing.depositPaid) {
        const current = await tx.reservation.findUnique({
          where: { id: reservationId },
          include: { table: { include: { area: true } }, branch: true },
        });
        return { kind: 'IDEMPOTENT' as const, reservation: current };
      }

      const nowMs = Date.now();
      const arrivalExpired = nowMs - new Date(existing.reservationTime).getTime() > noShowGraceMs;
      const depositHoldExpired =
        existing.status === 'PENDING' &&
        Number(existing.depositAmount || 0) > 0 &&
        !existing.depositPaid &&
        nowMs - new Date(existing.createdAt).getTime() > depositHoldMs;

      if (existing.status === 'NO_SHOW' || existing.status === 'CANCELLED' || arrivalExpired || depositHoldExpired) {
        let releasedTables: Array<{ id: string; code: string; branchId: string; status: 'AVAILABLE' }> = [];
        if (existing.status === 'PENDING' || existing.status === 'CONFIRMED') {
          await tx.reservation.update({
            where: { id: reservationId },
            data: {
              status: 'NO_SHOW',
              cancellationReason: depositHoldExpired
                ? `Tự động hết hạn do quá thời hạn ${policy.depositHoldMinutes} phút chưa thanh toán tiền cọc giữ bàn`
                : `Tự động hết hạn do quá giờ hẹn ${policy.noShowGraceMinutes} phút khách chưa đến`,
            },
          });
          releasedTables = await this.releaseTablesIfIdle(
            tx,
            parseReservationTableIds(existing.tableId, existing.mergedTableIds),
            [reservationId],
            policy.bufferTimeMinutes,
            policy.tableHoldMinutes
          );
        }

        // Lưu AuditLog trong transaction (và COMMIT transaction này) để không mất bằng chứng nếu có tiền cọc đến muộn
        await tx.auditLog.create({
          data: {
            userId: authUser.userId,
            userEmail: authUser.email,
            action: mode === 'PAID' ? 'LATE_DEPOSIT_ON_EXPIRED_RESERVATION' : 'EXPIRED_RESERVATION_REJECTED',
            entity: 'Reservation',
            entityId: reservationId,
            oldValues: {
              status: existing.status,
              depositAmount: Number(existing.depositAmount || 0),
              depositPaid: existing.depositPaid,
            },
            newValues: {
              status: existing.status === 'CANCELLED' ? 'CANCELLED' : 'NO_SHOW',
              branchId: existing.branchId,
              reservationCode: existing.reservationCode,
              paymentReference: params.paymentReference || null,
              reason: params.reason || null,
              note: 'Giao dịch đến sau khi đặt bàn đã hết hạn/hủy; từ chối tự động xác nhận và lưu đối soát.',
            },
          },
        });

        return {
          kind: 'EXPIRED_OR_CANCELLED' as const,
          statusLabel: existing.status === 'CANCELLED' ? 'CANCELLED' : 'NO_SHOW',
          releasedTables,
        };
      }

      const refClean = params.paymentReference?.trim();
      const actorNote =
        mode === 'EXCEPTION'
          ? `[Ngoại lệ cọc (${authUser.email}): ${params.reason!.trim()}]`
          : `[Đã xác nhận cọc${refClean ? ` #${refClean}` : ''} bởi ${authUser.email}]`;

      const updatedRequests = existing.specialRequests
        ? `${existing.specialRequests} | ${actorNote}`
        : actorNote;

      const updatedRes = await tx.reservation.update({
        where: { id: reservationId },
        data: {
          status: 'CONFIRMED',
          ...(mode === 'PAID' ? { depositPaid: true } : {}),
          specialRequests: updatedRequests,
        },
        include: { table: { include: { area: true } }, branch: true },
      });

      await tx.auditLog.create({
        data: {
          userId: authUser.userId,
          userEmail: authUser.email,
          action: mode === 'EXCEPTION' ? 'APPROVE_DEPOSIT_EXCEPTION' : 'CONFIRM_RESERVATION_DEPOSIT',
          entity: 'Reservation',
          entityId: reservationId,
          oldValues: {
            status: existing.status,
            depositAmount: Number(existing.depositAmount || 0),
            depositPaid: existing.depositPaid,
          },
          newValues: {
            status: 'CONFIRMED',
            depositAmount: Number(existing.depositAmount || 0),
            depositPaid: mode === 'PAID' ? true : existing.depositPaid,
            mode,
            paymentReference: refClean || null,
            reason: params.reason?.trim() || null,
            branchId: existing.branchId,
            reservationCode: existing.reservationCode,
          },
        },
      });

      return { kind: 'CONFIRMED' as const, reservation: updatedRes };
    });

    if (txOutcome.kind === 'EXPIRED_OR_CANCELLED') {
      for (const tbl of txOutcome.releasedTables) {
        realtimeEvents.notifyTableStatusChanged(tbl);
      }
      throw new ConflictError(
        `Đặt bàn đã ở trạng thái ${txOutcome.statusLabel} (hết hạn giữ chỗ hoặc đã hủy). Hệ thống không tự động xác nhận và đã lưu nhật ký đối soát.`
      );
    }

    if (txOutcome.kind === 'IDEMPOTENT') {
      return { reservation: txOutcome.reservation, alreadyConfirmed: true };
    }

    realtimeEvents.notifyReservationUpdated(txOutcome.reservation);
    void notificationService.dispatch({
      branchId: txOutcome.reservation.branchId,
      roles: ['RECEPTIONIST', 'MANAGER'],
      recipientUserIds: txOutcome.reservation.userId ? [txOutcome.reservation.userId] : [],
      excludeUserId: authUser.userId,
      type: 'RESERVATION',
      title:
        mode === 'EXCEPTION'
          ? `Duyệt ngoại lệ cọc: ${txOutcome.reservation.reservationCode}`
          : `Đã xác nhận cọc: ${txOutcome.reservation.reservationCode}`,
      message: `${txOutcome.reservation.guestName} (${txOutcome.reservation.guestCount} khách) đã đủ điều kiện giữ bàn (${txOutcome.reservation.status}).`,
      link: `/reception?tab=reservations`,
      dedupKey: `res-deposit:${txOutcome.reservation.id}:${mode}`,
    });

    return { reservation: txOutcome.reservation, alreadyConfirmed: false };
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

    const policy = await getReservationPolicy();

    try {
      const updated = await prisma.$transaction(async (tx) => {
        const lockedRows: Array<{
          id: string;
          status: string;
          branchId: string;
          tableId: string | null;
          mergedTableIds: string | null;
          guestCount: number;
          reservationTime: Date;
          durationMinutes: number;
          depositAmount: any;
          depositPaid: boolean;
        }> = await tx.$queryRaw`
          SELECT id, status, "branchId", "tableId", "mergedTableIds", "guestCount", "reservationTime", "durationMinutes", "depositAmount", "depositPaid"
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
          Date.now() - new Date(existing.reservationTime).getTime() > policy.noShowGraceMinutes * 60 * 1000
        ) {
          throw new BadRequestError(
            `Không thể xác nhận lượt đặt bàn đã quá hạn giữ bàn (${policy.noShowGraceMinutes} phút)`
          );
        }

        // Wave 3: Chặn chuyển thẳng PENDING -> CONFIRMED khi yêu cầu cọc nhưng chưa thanh toán
        if (
          status === 'CONFIRMED' &&
          existing.status === 'PENDING' &&
          Number(existing.depositAmount || 0) > 0 &&
          !existing.depositPaid
        ) {
          throw new BadRequestError(
            'Đặt bàn yêu cầu tiền cọc chưa thanh toán. Vui lòng sử dụng quy trình Xác nhận tiền cọc hoặc Duyệt ngoại lệ có lý do.'
          );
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
      if (status === 'CONFIRMED' || status === 'CANCELLED') {
        void notificationService.dispatch({
          branchId: updated.branchId,
          roles: ['RECEPTIONIST', 'MANAGER'],
          recipientUserIds: updated.userId ? [updated.userId] : [],
          excludeUserId: authUser?.userId,
          type: 'RESERVATION',
          title:
            status === 'CONFIRMED'
              ? `Đã xác nhận đặt bàn ${updated.reservationCode}`
              : `Đặt bàn đã bị hủy: ${updated.reservationCode}`,
          message:
            status === 'CONFIRMED'
              ? `Lượt đặt bàn của ${updated.guestName} (${updated.guestCount} khách) đã được xác nhận giữ chỗ.`
              : `Lượt đặt bàn ${updated.reservationCode} (${updated.guestName}) đã chuyển sang trạng thái Đã hủy.`,
          link: `/reception?tab=reservations`,
          dedupKey: `res-status:${updated.id}:${status}`,
        });
      }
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
        void notificationService.dispatch({
          branchId: updated.branchId,
          roles: ['RECEPTIONIST', 'MANAGER'],
          type: 'RESERVATION',
          title: `Khách tự hủy đặt bàn ${updated.reservationCode}`,
          message: `${updated.guestName} đã tự hủy lượt đặt bàn ${updated.reservationCode}.`,
          link: `/reception?tab=reservations`,
          dedupKey: `res-user-cancel:${updated.id}`,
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

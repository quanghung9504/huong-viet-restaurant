import { prisma, isPersistentDatabaseRequired } from '../../lib/prisma.js';
import { inMemoryDB } from '../../lib/mockData.js';
import { BadRequestError } from '../../lib/errors.js';
import { getReservationPolicy } from './reservationPolicy.js';

export interface MergedClusterRule {
  areaName: string;
  tableCodes: string[];
  totalCapacity: number;
  description: string;
}

export const MERGED_CLUSTER_RULES: MergedClusterRule[] = [
  // Sảnh Trệt (Trong nhà) - Liền kề theo thiết kế mặt bằng và không chắn hành lang trung tâm
  { areaName: 'Sảnh Trệt (Trong nhà)', tableCodes: ['B02', 'B03'], totalCapacity: 8, description: 'Ghép 2 bàn liền kề Dãy 1: B02 (4 chỗ) + B03 (4 chỗ) = 8 chỗ' },
  { areaName: 'Sảnh Trệt (Trong nhà)', tableCodes: ['B01', 'B04'], totalCapacity: 8, description: 'Ghép 2 bàn liền kề Góc Tây Nam: B01 (2 chỗ) + B04 (6 chỗ) = 8 chỗ' },
  { areaName: 'Sảnh Trệt (Trong nhà)', tableCodes: ['B04', 'B05'], totalCapacity: 14, description: 'Ghép 2 bàn liền kề Dãy 2 Nam: B04 (6 chỗ) + B05 (8 chỗ) = 14 chỗ' },
  { areaName: 'Sảnh Trệt (Trong nhà)', tableCodes: ['B01', 'B04', 'B05'], totalCapacity: 16, description: 'Ghép cụm tiệc Dãy Nam: B01 (2 chỗ) + B04 (6 chỗ) + B05 (8 chỗ) = 16 chỗ' },

  // Sân Vườn Sinh Thái
  { areaName: 'Sân Vườn Sinh Thái', tableCodes: ['SV-01', 'SV-02'], totalCapacity: 8, description: 'Ghép 2 bàn sân vườn SV-01 (4 chỗ) + SV-02 (4 chỗ) = 8 chỗ' },
  { areaName: 'Sân Vườn Sinh Thái', tableCodes: ['SV-02', 'SV-03'], totalCapacity: 10, description: 'Ghép 2 bàn sân vườn SV-02 (4 chỗ) + SV-03 (6 chỗ) = 10 chỗ' },
  { areaName: 'Sân Vườn Sinh Thái', tableCodes: ['SV-01', 'SV-02', 'SV-03'], totalCapacity: 14, description: 'Ghép cụm 3 bàn sân vườn ngoài trời SV-01 + SV-02 + SV-03 = 14 chỗ' },

  // Phòng VIP Hoàng Gia
  { areaName: 'Phòng VIP Hoàng Gia', tableCodes: ['VIP-01', 'VIP-02'], totalCapacity: 20, description: 'Liên thông vách ngăn phòng VIP: VIP-01 (8 chỗ) + VIP-02 (12 chỗ) = 20 chỗ' },
];

export interface TableOption {
  tableId: string;
  code: string;
  capacity: number;
  areaName: string;
  areaId: string;
  status: string;
  timeSlot?: string;
  reason?: string;
}

export interface MergedOption {
  clusterKey: string;
  tableIds: string[];
  tableCodes: string[];
  totalCapacity: number;
  areaName: string;
  description: string;
  timeSlot?: string;
  reason?: string;
  tables: Array<{
    id: string;
    code: string;
    capacity: number;
  }>;
}

export interface CapacityCheckResponse {
  isValid: boolean;
  guestCount: number;
  planType: 'A' | 'B' | 'C' | 'D';
  singleTableOptions: TableOption[];
  mergedTableOptions: MergedOption[];
  message: string;
  depositRequired: boolean;
  depositAmount: number;
  depositHoldMinutes?: number;
  depositRequiredGuest?: number;
  dayStats?: {
    date: string;
    totalTables: number;
    dayReservationsCount: number;
    availableTablesInSlot: number;
    timeSlot: string;
  };
  alternatives?: {
    suggestedTimes: string[];
    suggestedAreas: string[];
  };
}

export class TableCapacityEngine {
  /**
   * Kiểm tra khả dụng và tìm các phương án bàn đơn (Phương án A) hoặc ghép bàn (Phương án B)
   * Tự động cập nhật theo số bàn thực tế của ngày hôm đó và các lượt đặt trước
   */
  async checkCapacity(params: {
    branchId: string;
    guestCount: number;
    reservationTime: string | Date;
    durationMinutes?: number;
    areaId?: string;
  }): Promise<CapacityCheckResponse> {
    const policy = await getReservationPolicy();
    const { branchId, guestCount, areaId } = params;
    const durationMinutes = params.durationMinutes || policy.tableHoldMinutes;
    const bufferMinutes = policy.bufferTimeMinutes;
    const bufferMs = bufferMinutes * 60 * 1000;

    if (!guestCount || guestCount <= 0 || !Number.isInteger(guestCount)) {
      throw new BadRequestError('Số lượng khách phải là số nguyên dương hợp lệ');
    }
    if (guestCount > 100) {
      throw new BadRequestError('Số lượng khách vượt quá quy mô phục vụ tối đa (tối đa 100 khách)');
    }

    const resTime = new Date(params.reservationTime);
    if (isNaN(resTime.getTime())) {
      throw new BadRequestError('Thời gian đặt bàn không hợp lệ');
    }

    if (resTime.getTime() < Date.now() - 5 * 60000) {
      throw new BadRequestError('Không thể tra cứu bàn cho thời điểm trong quá khứ');
    }

    const reqStartMs = resTime.getTime();
    const reqEndMs = reqStartMs + durationMinutes * 60 * 1000;
    const startTimeStr = resTime.toLocaleTimeString('vi-VN', {
      hour: '2-digit',
      minute: '2-digit',
      timeZone: 'Asia/Ho_Chi_Minh',
      hour12: false,
    });
    const endTimeStr = new Date(reqEndMs).toLocaleTimeString('vi-VN', {
      hour: '2-digit',
      minute: '2-digit',
      timeZone: 'Asia/Ho_Chi_Minh',
      hour12: false,
    });
    const timeSlotFormatted = `${startTimeStr} - ${endTimeStr} (${durationMinutes} phút)`;
    const dateFormatted = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Ho_Chi_Minh',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(resTime);

    // Khung thời gian trọn ngày theo Asia/Ho_Chi_Minh (00:00:00+07:00 -> 23:59:59.999+07:00)
    const dayStart = new Date(`${dateFormatted}T00:00:00.000+07:00`);
    const dayEnd = new Date(`${dateFormatted}T23:59:59.999+07:00`);

    // Tự động chuyển các lượt đặt quá hạn 15 phút sang NO_SHOW trước khi tính chỗ trống
    try {
      const expireCutoff = new Date(Date.now() - 15 * 60 * 1000);
      await prisma.reservation.updateMany({
        where: {
          branchId,
          status: { in: ['PENDING', 'CONFIRMED'] },
          reservationTime: { lt: expireCutoff },
        },
        data: {
          status: 'NO_SHOW',
          cancellationReason: 'Tự động hết hạn do quá giờ hẹn 15 phút khách chưa đến',
        },
      });
    } catch {
      // Ignore in non-persistent fallback
    }

    // 1. Lấy tất cả các bàn đang hoạt động trong chi nhánh
    let allTables: any[] = [];
    try {
      allTables = await prisma.restaurantTable.findMany({
        where: {
          branchId,
          isActive: true,
          status: { not: 'MAINTENANCE' },
        },
        include: { area: true },
        orderBy: { capacity: 'asc' },
      });
    } catch (err) {
      if (isPersistentDatabaseRequired()) throw err;
      allTables = inMemoryDB.tables
        .filter((t) => t.branchId === branchId && t.isActive && t.status !== 'MAINTENANCE')
        .map((t) => ({ ...t, area: inMemoryDB.areas.find((a) => a.id === t.areaId) }));
    }

    // 2. Thống kê tổng số lượt đặt trước trong ngày hôm đó
    let dayReservationsCount = 0;
    try {
      dayReservationsCount = await prisma.reservation.count({
        where: {
          branchId,
          status: { in: ['CONFIRMED', 'CHECKED_IN', 'PENDING'] },
          reservationTime: {
            gte: dayStart,
            lte: dayEnd,
          },
        },
      });
    } catch (err) {
      if (isPersistentDatabaseRequired()) throw err;
      dayReservationsCount = inMemoryDB.reservations.filter((r) => {
        if (!['CONFIRMED', 'CHECKED_IN', 'PENDING'].includes(r.status)) return false;
        const rTime = new Date(r.reservationTime);
        return rTime >= dayStart && rTime <= dayEnd;
      }).length;
    }

    // 3. Tìm các đặt bàn bị trùng thời gian trực tiếp trong khung giờ yêu cầu
    let conflictingReservations: any[] = [];
    try {
      conflictingReservations = await prisma.reservation.findMany({
        where: {
          branchId,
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
    } catch (err) {
      if (isPersistentDatabaseRequired()) throw err;
      conflictingReservations = inMemoryDB.reservations.filter((r) => {
        if (!['CONFIRMED', 'CHECKED_IN', 'PENDING'].includes(r.status)) return false;
        const rStart = new Date(r.reservationTime).getTime();
        const rEnd = rStart + r.durationMinutes * 60 * 1000;
        return reqStartMs < rEnd + bufferMs && reqEndMs + bufferMs > rStart;
      });
    }

    // Tập hợp ID các bàn đã bị giữ chỗ bởi các lượt đặt trước
    const reservedTableIds = new Set<string>();
    for (const res of conflictingReservations) {
      if (res.tableId) reservedTableIds.add(res.tableId);
      if (res.mergedTableIds) {
        try {
          const parsed = JSON.parse(res.mergedTableIds);
          if (Array.isArray(parsed)) {
            parsed.forEach((id: string) => reservedTableIds.add(id));
          }
        } catch {
          // ignore parsing error
        }
      }
    }

    // Nếu thời điểm đặt trong vòng 2 giờ so với hiện tại, kiểm tra thêm bàn đang OCCUPIED hoặc CLEANING
    const nowMs = Date.now();
    const isNearPresent = Math.abs(reqStartMs - nowMs) <= 2 * 60 * 60 * 1000;
    if (isNearPresent) {
      allTables.forEach((tbl) => {
        if (tbl.status === 'OCCUPIED' || tbl.status === 'CLEANING') {
          reservedTableIds.add(tbl.id);
        }
      });

      // Kiểm tra active sessions trong DB
      try {
        const activeSessions = await prisma.serviceSession.findMany({
          where: {
            branchId,
            status: { in: ['OPEN', 'PAYMENT_PENDING'] },
          },
          select: { tableId: true },
        });
        activeSessions.forEach((s) => reservedTableIds.add(s.tableId));
      } catch (err) {
        if (isPersistentDatabaseRequired()) throw err;
        inMemoryDB.sessions
          .filter((s) => s.branchId === branchId && (s.status === 'OPEN' || s.status === 'PAYMENT_PENDING'))
          .forEach((s) => reservedTableIds.add(s.tableId));
      }
    }

    // Các bàn thực sự còn trống trong khung giờ yêu cầu
    const freeTables = allTables.filter((tbl) => !reservedTableIds.has(tbl.id));

    // Lọc theo khu vực nếu người dùng chỉ định
    const freeTablesInArea = areaId && areaId !== 'all'
      ? freeTables.filter((t) => t.areaId === areaId)
      : freeTables;

    // PHƯƠNG ÁN A: Tìm bàn đơn đáp ứng đủ số khách
    const singleTableCandidates = freeTablesInArea
      .filter((t) => t.capacity >= guestCount)
      .sort((a, b) => a.capacity - b.capacity);

    const singleTableOptions: TableOption[] = singleTableCandidates.map((t) => ({
      tableId: t.id,
      code: t.code,
      capacity: t.capacity,
      areaName: t.area?.name || 'Sảnh Trệt',
      areaId: t.areaId,
      status: t.status,
      timeSlot: timeSlotFormatted,
      reason: `Bàn ${t.code} (${t.capacity} chỗ) tại ${t.area?.name || 'Sảnh Trệt'} vừa vặn cho ${guestCount} khách, không bị trùng lịch với bất kỳ lượt đặt trước nào trong ngày.`,
    }));

    // PHƯƠNG ÁN B: Ghép nhiều bàn liền kề khi không có bàn đơn hoặc khách đi đông
    const mergedTableOptions: MergedOption[] = [];
    const tableByCode = new Map<string, any>();
    allTables.forEach((t) => tableByCode.set(t.code, t));

    for (const rule of MERGED_CLUSTER_RULES) {
      // Nếu có chọn khu vực, bỏ qua các cụm bàn thuộc khu vực khác
      if (areaId && areaId !== 'all') {
        const areaMatch = allTables.find((t) => t.areaId === areaId && t.area?.name === rule.areaName);
        if (!areaMatch) continue;
      }

      // Kiểm tra tất cả các bàn trong cụm
      const clusterTables = rule.tableCodes.map((code) => tableByCode.get(code)).filter(Boolean);
      if (clusterTables.length !== rule.tableCodes.length) continue;

      // Tính tổng sức chứa thực tế từ dữ liệu bàn thật trong database
      const computedTotalCapacity = clusterTables.reduce((sum, t) => sum + (t.capacity || 0), 0);
      if (computedTotalCapacity < guestCount) continue;

      // Tất cả bàn trong cụm phải còn trống (không bị trùng lịch)
      const isAllFree = clusterTables.every((t) => !reservedTableIds.has(t.id));
      if (!isAllFree) continue;

      const clusterDescription = `Ghép ${clusterTables.map((t) => `${t.code} (${t.capacity} chỗ)`).join(' + ')} = ${computedTotalCapacity} chỗ`;
      const clusterReason = `Cụm bàn ghép ${rule.tableCodes.join(' + ')} (${computedTotalCapacity} chỗ) tại ${rule.areaName} liền kề, đúng sơ đồ mặt bằng, không chắn hành lang, đáp ứng hoàn hảo đoàn ${guestCount} khách.`;

      mergedTableOptions.push({
        clusterKey: rule.tableCodes.join('+'),
        tableIds: clusterTables.map((t) => t.id),
        tableCodes: rule.tableCodes,
        totalCapacity: computedTotalCapacity,
        areaName: rule.areaName,
        description: clusterDescription,
        timeSlot: timeSlotFormatted,
        reason: clusterReason,
        tables: clusterTables.map((t) => ({
          id: t.id,
          code: t.code,
          capacity: t.capacity,
        })),
      });
    }

    // Sắp xếp các cụm ghép theo sức chứa tăng dần để tối ưu chỗ ngồi
    mergedTableOptions.sort((a, b) => a.totalCapacity - b.totalCapacity);

    // Xác định loại phương án (Plan A, B, C, D)
    let planType: 'A' | 'B' | 'C' | 'D' = 'C';
    let message = '';

    if (guestCount >= 15) {
      // Yêu cầu nhóm lớn (Đoàn tiệc từ 15-20+ người)
      if (singleTableOptions.length > 0 || mergedTableOptions.length > 0) {
        planType = mergedTableOptions.length > 0 ? 'B' : 'A';
        message = `Nhà hàng đã tìm thấy phương án bàn tiệc phù hợp cho đoàn ${guestCount} khách trong ngày ${dateFormatted}.`;
      } else {
        planType = 'D';
        message = `Đoàn ${guestCount} khách quy mô tiệc lớn. Vui lòng gửi yêu cầu để nhà hàng tư vấn và bố trí không gian tiệc chu đáo nhất.`;
      }
    } else if (singleTableOptions.length > 0) {
      planType = 'A';
      message = `Tìm thấy ${singleTableOptions.length} bàn đơn phù hợp cho ${guestCount} khách vào khung giờ ${startTimeStr}.`;
    } else if (mergedTableOptions.length > 0) {
      planType = 'B';
      message = `Không có bàn đơn đơn lẻ đủ chỗ. Đã tìm thấy ${mergedTableOptions.length} phương án ghép bàn liền kề phù hợp.`;
    } else {
      planType = 'C';
      message = `Hiện tại nhà hàng chưa có bàn phù hợp cho ${guestCount} khách vào khung giờ ${startTimeStr} ngày ${dateFormatted}. Vui lòng chọn khung giờ khác, khu vực khác hoặc liên hệ nhà hàng để được hỗ trợ.`;
    }

    const depositRequired = guestCount >= policy.depositRequiredGuest;
    const depositAmount = depositRequired ? policy.defaultDepositAmount : 0;

    return {
      isValid: planType !== 'C',
      guestCount,
      planType,
      singleTableOptions,
      mergedTableOptions,
      message,
      depositRequired,
      depositAmount,
      depositHoldMinutes: policy.depositHoldMinutes,
      depositRequiredGuest: policy.depositRequiredGuest,
      dayStats: {
        date: dateFormatted,
        totalTables: allTables.length,
        dayReservationsCount,
        availableTablesInSlot: freeTables.length,
        timeSlot: timeSlotFormatted,
      },
      alternatives: planType === 'C' ? {
        suggestedTimes: ['11:30', '12:30', '18:00', '19:30', '20:00'],
        suggestedAreas: ['Sảnh Trệt (Trong nhà)', 'Sân Vườn Sinh Thái', 'Phòng VIP Hoàng Gia'],
      } : undefined,
    };
  }
}

export const tableCapacityEngine = new TableCapacityEngine();

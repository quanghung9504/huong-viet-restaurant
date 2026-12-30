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

    // 1. Lấy trạng thái chi nhánh & tất cả các bàn đang hoạt động trong chi nhánh
    let allTables: any[] = [];
    let branchOpenTime = '08:00';
    let branchCloseTime = '22:30';
    try {
      const branchRow = await prisma.branch.findUnique({
        where: { id: branchId },
        select: { id: true, isActive: true, openTime: true, closeTime: true },
      });
      if (branchRow) {
        if (!branchRow.isActive) {
          throw new BadRequestError('Chi nhánh này hiện tạm ngừng tiếp nhận đặt bàn');
        }
        branchOpenTime = branchRow.openTime || '08:00';
        branchCloseTime = branchRow.closeTime || '22:30';
      }

      allTables = await prisma.restaurantTable.findMany({
        where: {
          branchId,
          isActive: true,
          status: { not: 'MAINTENANCE' },
        },
        include: { area: true },
        orderBy: { capacity: 'asc' },
      });
    } catch (err: any) {
      if (err instanceof BadRequestError) throw err;
      if (isPersistentDatabaseRequired()) throw err;
      allTables = inMemoryDB.tables
        .filter((t) => t.branchId === branchId && t.isActive && t.status !== 'MAINTENANCE')
        .map((t) => ({ ...t, area: inMemoryDB.areas.find((a) => a.id === t.areaId) }));
    }

    // 2. Thống kê tổng số lượt đặt trước trong ngày hôm đó (không mutation DB trong GET request)
    const noShowExpireCutoff = new Date(Date.now() - policy.noShowGraceMinutes * 60 * 1000);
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
          NOT: {
            status: { in: ['PENDING', 'CONFIRMED'] },
            reservationTime: { lt: noShowExpireCutoff },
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

    // 3. Tìm các đặt bàn bị trùng thời gian trực tiếp trong khung giờ yêu cầu (lọc đúng duration + buffer 15p)
    let conflictingReservations: any[] = [];
    try {
      const windowCandidates = await prisma.reservation.findMany({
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
          status: true,
          tableId: true,
          mergedTableIds: true,
          reservationTime: true,
          durationMinutes: true,
        },
      });
      conflictingReservations = windowCandidates.filter((r) => {
        if (['PENDING', 'CONFIRMED'].includes(r.status) && new Date(r.reservationTime) < noShowExpireCutoff) {
          return false;
        }
        const rStart = new Date(r.reservationTime).getTime();
        const rEnd = rStart + (r.durationMinutes || policy.tableHoldMinutes) * 60 * 1000;
        return reqStartMs < rEnd + bufferMs && reqEndMs + bufferMs > rStart;
      });
    } catch (err) {
      if (isPersistentDatabaseRequired()) throw err;
      conflictingReservations = inMemoryDB.reservations.filter((r) => {
        if (!['CONFIRMED', 'CHECKED_IN', 'PENDING'].includes(r.status)) return false;
        const rStart = new Date(r.reservationTime).getTime();
        const rEnd = rStart + (r.durationMinutes || policy.tableHoldMinutes) * 60 * 1000;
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

    const isVipTable = (t: any) =>
      String(t.code || '').toUpperCase().startsWith('VIP') ||
      String(t.area?.name || '').toLowerCase().includes('vip');

    const formatSingleReason = (t: any) => {
      const areaLabel = t.area?.name || 'Sảnh Trệt';
      const diff = t.capacity - guestCount;
      if (diff === 0) {
        return `Bàn ${t.code} (${t.capacity} chỗ) tại ${areaLabel} vừa vặn đúng ${guestCount} khách, không bị trùng lịch trong ngày.`;
      }
      if (diff <= 2) {
        return `Bàn ${t.code} (${t.capacity} chỗ) tại ${areaLabel} phù hợp cho ${guestCount} khách (dư ${diff} chỗ thoải mái), không bị trùng lịch.`;
      }
      return `Bàn ${t.code} (${t.capacity} chỗ) tại ${areaLabel} là bàn cỡ lớn phục vụ nhóm ${guestCount} khách, không bị trùng lịch.`;
    };

    // PHƯƠNG ÁN A: Tìm bàn đơn đáp ứng đủ số khách theo sức chứa sát nhất
    const rawSingleCandidates = freeTablesInArea.filter((t) => t.capacity >= guestCount);
    const maxRecommendedSingleCap =
      guestCount <= 4
        ? Math.max(guestCount + 2, 6)
        : Math.max(guestCount + 4, Math.ceil(guestCount * 1.6));

    const tightSingleCandidates = rawSingleCandidates.filter((t) => {
      if (t.capacity > maxRecommendedSingleCap) return false;
      // Nhóm <= 4 không tự ưu tiên bàn VIP lớn nếu đã có bàn tiêu chuẩn phù hợp (trừ khi user lọc trực tiếp khu VIP)
      if (guestCount <= 4 && isVipTable(t) && t.capacity > 6 && (!areaId || areaId === 'all')) {
        return false;
      }
      return true;
    });

    // Chỉ dùng bàn cỡ lớn/VIP dư nhiều chỗ khi hoàn toàn không còn bàn đơn sát sức chứa nào trống
    const selectedSinglePool =
      tightSingleCandidates.length > 0 ? tightSingleCandidates : rawSingleCandidates;

    const sortedSingleCandidates = [...selectedSinglePool].sort((a, b) => {
      // Ưu tiên bàn thường trước VIP đối với nhóm nhỏ (<= 6 khách) khi người dùng không chọn khu VIP riêng
      if (guestCount <= 6 && (!areaId || areaId === 'all')) {
        const vipA = isVipTable(a) ? 1 : 0;
        const vipB = isVipTable(b) ? 1 : 0;
        if (vipA !== vipB) return vipA - vipB;
      }
      const diffA = a.capacity - guestCount;
      const diffB = b.capacity - guestCount;
      if (diffA !== diffB) return diffA - diffB;
      return String(a.code).localeCompare(String(b.code));
    });

    const singleTableOptions: TableOption[] = sortedSingleCandidates.map((t) => ({
      tableId: t.id,
      code: t.code,
      capacity: t.capacity,
      areaName: t.area?.name || 'Sảnh Trệt',
      areaId: t.areaId,
      status: t.status,
      timeSlot: timeSlotFormatted,
      reason: formatSingleReason(t),
    }));

    // PHƯƠNG ÁN B: Chỉ gợi ý ghép bàn liền kề khi không còn bàn đơn phù hợp HOẶC đoàn từ 6 khách cần nhiều không gian hơn
    const mergedTableOptions: MergedOption[] = [];
    const shouldSuggestMerged = singleTableOptions.length === 0 || guestCount >= 6;
    if (shouldSuggestMerged) {
      const tableByCode = new Map<string, any>();
      allTables.forEach((t) => tableByCode.set(t.code, t));
      const maxMergedCap = Math.max(guestCount + 4, Math.ceil(guestCount * 1.5));

      const buildClusterOption = (rule: MergedClusterRule): MergedOption | null => {
        if (areaId && areaId !== 'all') {
          const areaMatch = allTables.find((t) => t.areaId === areaId && t.area?.name === rule.areaName);
          if (!areaMatch) return null;
        }
        const clusterTables = rule.tableCodes.map((code) => tableByCode.get(code)).filter(Boolean);
        if (clusterTables.length !== rule.tableCodes.length) return null;

        // Ràng buộc cùng khu vực (same areaId)
        const areaSet = new Set(clusterTables.map((t) => t.areaId));
        if (areaSet.size !== 1) return null;

        const computedTotalCapacity = clusterTables.reduce((sum, t) => sum + (t.capacity || 0), 0);
        if (computedTotalCapacity < guestCount) return null;

        const isAllFree = clusterTables.every((t) => !reservedTableIds.has(t.id));
        if (!isAllFree) return null;

        const diff = computedTotalCapacity - guestCount;
        const clusterDescription = `Ghép ${clusterTables.map((t) => `${t.code} (${t.capacity} chỗ)`).join(' + ')} = ${computedTotalCapacity} chỗ`;
        const fitText =
          diff <= 2
            ? `sức chứa sát nhất (${computedTotalCapacity} chỗ cho ${guestCount} khách)`
            : `tổng ${computedTotalCapacity} chỗ cho đoàn ${guestCount} khách`;
        const clusterReason = `Cụm bàn ghép ${rule.tableCodes.join(' + ')} tại ${rule.areaName} liền kề, đúng sơ đồ mặt bằng, cùng khu vực, ${fitText}.`;

        return {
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
        };
      };

      const rawClusters = MERGED_CLUSTER_RULES.map(buildClusterOption).filter(Boolean) as MergedOption[];
      const tightClusters = rawClusters.filter((c) => c.totalCapacity <= maxMergedCap);
      const chosenClusters =
        tightClusters.length > 0
          ? tightClusters
          : singleTableOptions.length === 0
            ? rawClusters
            : [];

      mergedTableOptions.push(...chosenClusters);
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

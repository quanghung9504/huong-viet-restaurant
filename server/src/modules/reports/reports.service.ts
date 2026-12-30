import { prisma, isPersistentDatabaseRequired } from '../../lib/prisma.js';
import { inMemoryDB } from '../../lib/mockData.js';
import { logger } from '../../lib/logger.js';
import { BadRequestError } from '../../lib/errors.js';
import { isSandboxGatewayResponse } from '../invoices/paymentGateway.js';

function isSandboxInvoiceRecord(inv: { payments?: Array<{ status?: string; gatewayResponse?: unknown }> }): boolean {
  if (!inv.payments || inv.payments.length === 0) return false;
  const completedPayments = inv.payments.filter((p) => p.status === 'SUCCESS' || p.status === 'REFUNDED');
  const candidatePayments = completedPayments.length > 0 ? completedPayments : inv.payments;
  return candidatePayments.some((p) => isSandboxGatewayResponse(p.gatewayResponse));
}

function toIctDateKey(d: Date): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Ho_Chi_Minh',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(d);
}

function toDisplayDdMm(dateKey: string): string {
  const [, m, d] = dateKey.split('-');
  return `${d}/${m}`;
}

export class ReportsService {
  async getDashboardSummary(
    branchId?: string,
    dateRange?: { startDate?: string; endDate?: string }
  ) {
    let parsedStart: Date | undefined;
    let parsedEnd: Date | undefined;

    if (dateRange?.startDate) {
      const raw = dateRange.startDate.trim();
      parsedStart = /^\d{4}-\d{2}-\d{2}$/.test(raw)
        ? new Date(`${raw}T00:00:00+07:00`)
        : new Date(raw);
      if (Number.isNaN(parsedStart.getTime())) {
        throw new BadRequestError('Ngày bắt đầu báo cáo không hợp lệ');
      }
    }
    if (dateRange?.endDate) {
      const raw = dateRange.endDate.trim();
      parsedEnd = /^\d{4}-\d{2}-\d{2}$/.test(raw)
        ? new Date(`${raw}T23:59:59.999+07:00`)
        : new Date(raw);
      if (Number.isNaN(parsedEnd.getTime())) {
        throw new BadRequestError('Ngày kết thúc báo cáo không hợp lệ');
      }
    }
    if (parsedStart && parsedEnd && parsedStart > parsedEnd) {
      throw new BadRequestError('Ngày bắt đầu phải trước hoặc bằng ngày kết thúc');
    }

    let totalRevenue = 0;
    let orderCount = 0;
    let reservationCount = 0;
    let activeTablesCount = 0;
    let totalTablesCount = 0;
    let paidInvoicesCount = 0;
    let refundedCount = 0;
    let refundedAmount = 0;
    let cancellationRate = 0;
    let noShowCount = 0;
    let noShowRate = 0;
    let showUpRate = 0;
    let revenueHistory: Array<{ date: string; revenue: number; orders: number; guests: number }> = [];
    let topItems: Array<{ name: string; sold: number; revenue: number }> = [];

    const dateFilter =
      parsedStart || parsedEnd
        ? {
            ...(parsedStart ? { gte: parsedStart } : {}),
            ...(parsedEnd ? { lte: parsedEnd } : {}),
          }
        : undefined;

    let sandboxExcludedCount = 0;
    let sandboxExcludedAmount = 0;

    try {
      // 1. Chỉ tính các hóa đơn đã thanh toán hợp lệ (PAID) và KHÔNG phải giao dịch thử nghiệm Sandbox
      const [allPaidInvoices, allRefundedInvoices] = await Promise.all([
        prisma.invoice.findMany({
          where: {
            status: 'PAID',
            ...(branchId && { session: { branchId } }),
            ...(dateFilter && { paidAt: dateFilter }),
          },
          select: {
            id: true,
            finalAmount: true,
            paidAt: true,
            createdAt: true,
            session: { select: { guestCount: true } },
            payments: {
              select: { status: true, paymentMethod: true, gatewayResponse: true },
            },
          },
        }),
        prisma.invoice.findMany({
          where: {
            status: 'REFUNDED',
            ...(branchId && { session: { branchId } }),
            ...(dateFilter && { updatedAt: dateFilter }),
          },
          select: {
            id: true,
            finalAmount: true,
            payments: {
              select: { status: true, paymentMethod: true, gatewayResponse: true },
            },
          },
        }),
      ]);

      const invoices = allPaidInvoices.filter((inv) => {
        if (isSandboxInvoiceRecord(inv)) {
          sandboxExcludedCount += 1;
          sandboxExcludedAmount += Number(inv.finalAmount) || 0;
          return false;
        }
        return true;
      });
      const refundedInvoices = allRefundedInvoices.filter((inv) => !isSandboxInvoiceRecord(inv));
      const sandboxPaidInvoiceIds = new Set(
        allPaidInvoices.filter((inv) => isSandboxInvoiceRecord(inv)).map((inv) => inv.id)
      );

      paidInvoicesCount = invoices.length;
      totalRevenue = invoices.reduce((sum, inv) => sum + Number(inv.finalAmount), 0);
      refundedCount = refundedInvoices.length;
      refundedAmount = refundedInvoices.reduce((sum, inv) => sum + Number(inv.finalAmount), 0);

      // 2. Số lượng đơn món thực tế (loại trừ đơn đã hủy toàn bộ)
      orderCount = await prisma.order.count({
        where: {
          status: { not: 'CANCELLED' },
          ...(branchId ? { session: { branchId } } : {}),
          ...(dateFilter && { createdAt: dateFilter }),
        },
      });

      // 3. Số lượng đặt bàn và tỷ lệ hủy thực tế
      const totalReservations = await prisma.reservation.count({
        where: {
          ...(branchId ? { branchId } : {}),
          ...(dateFilter && { reservationTime: dateFilter }),
        },
      });
      reservationCount = totalReservations;

      const [cancelledReservations, noShowReservations, checkedOrCompleted] = await Promise.all([
        prisma.reservation.count({
          where: {
            status: 'CANCELLED',
            ...(branchId && { branchId }),
            ...(dateFilter && { reservationTime: dateFilter }),
          },
        }),
        prisma.reservation.count({
          where: {
            status: 'NO_SHOW',
            ...(branchId && { branchId }),
            ...(dateFilter && { reservationTime: dateFilter }),
          },
        }),
        prisma.reservation.count({
          where: {
            status: { in: ['CHECKED_IN', 'COMPLETED'] },
            ...(branchId && { branchId }),
            ...(dateFilter && { reservationTime: dateFilter }),
          },
        }),
      ]);
      cancellationRate = totalReservations > 0
        ? Math.round((cancelledReservations / totalReservations) * 1000) / 10
        : 0;
      noShowCount = noShowReservations;
      noShowRate = totalReservations > 0
        ? Math.round((noShowReservations / totalReservations) * 1000) / 10
        : 0;
      showUpRate = totalReservations > 0
        ? Math.round((checkedOrCompleted / totalReservations) * 1000) / 10
        : 0;

      // 4. Số bàn hoạt động và tỷ lệ lấp đầy
      activeTablesCount = await prisma.restaurantTable.count({
        where: { status: 'OCCUPIED', ...(branchId && { branchId }) },
      });
      totalTablesCount = await prisma.restaurantTable.count({
        where: branchId ? { branchId } : {},
      });

      // 5. Chuỗi doanh thu khóa theo YYYY-MM-DD (Asia/Ho_Chi_Minh), không gộp nhầm năm trước
      const dayBuckets = new Map<string, { date: string; revenue: number; orders: number; guests: number }>();
      const endAnchor = parsedEnd || new Date();
      const startAnchor = parsedStart || new Date(endAnchor.getTime() - 6 * 24 * 60 * 60 * 1000);
      const startKey = toIctDateKey(startAnchor);
      const endKey = toIctDateKey(endAnchor);
      let cursor = new Date(`${startKey}T00:00:00+07:00`);
      const limitDate = new Date(`${endKey}T00:00:00+07:00`);
      let safety = 0;
      while (cursor <= limitDate && safety < 90) {
        const key = toIctDateKey(cursor);
        dayBuckets.set(key, {
          date: toDisplayDdMm(key),
          revenue: 0,
          orders: 0,
          guests: 0,
        });
        cursor = new Date(cursor.getTime() + 24 * 60 * 60 * 1000);
        safety += 1;
      }

      invoices.forEach((inv) => {
        const invDate = inv.paidAt || inv.createdAt;
        const fullKey = toIctDateKey(new Date(invDate));
        const bucket = dayBuckets.get(fullKey);
        if (bucket) {
          bucket.revenue += Number(inv.finalAmount) || 0;
          bucket.orders += 1;
          bucket.guests += inv.session?.guestCount || 2;
        }
      });
      revenueHistory = Array.from(dayBuckets.values());

      // 6. Danh sách 5 món bán chạy nhất từ các đơn đã phục vụ / đang chế biến của hóa đơn PAID (loại trừ giao dịch Sandbox)
      const paidOrderItems = await prisma.orderItem.findMany({
        where: {
          status: { in: ['SERVED', 'COOKING', 'READY'] },
          order: {
            session: {
              ...(branchId && { branchId }),
              invoice: {
                status: 'PAID',
                ...(dateFilter && { paidAt: dateFilter }),
              },
            },
          },
        },
        select: {
          itemName: true,
          itemPrice: true,
          quantity: true,
          order: {
            select: {
              session: {
                select: {
                  invoice: { select: { id: true } },
                },
              },
            },
          },
        },
      });

      const itemMap = new Map<string, { name: string; sold: number; revenue: number }>();
      for (const itm of paidOrderItems) {
        const invId = itm.order?.session?.invoice?.id;
        if (invId && sandboxPaidInvoiceIds.has(invId)) {
          continue;
        }
        const existing = itemMap.get(itm.itemName) || { name: itm.itemName, sold: 0, revenue: 0 };
        existing.sold += itm.quantity;
        existing.revenue += Number(itm.itemPrice) * itm.quantity;
        itemMap.set(itm.itemName, existing);
      }
      topItems = Array.from(itemMap.values())
        .sort((a, b) => b.sold - a.sold)
        .slice(0, 5);

    } catch (err: any) {
      if (err instanceof BadRequestError) throw err;
      if (isPersistentDatabaseRequired()) {
        logger.error('Prisma getDashboardSummary failed in persistent DB mode: ' + (err?.message || err));
        throw err;
      }
      logger.warn('Prisma dashboard summary fallback: ' + err);

      // Fallback bộ nhớ đệm nếu mất kết nối Database (chỉ đọc dữ liệu thật từ inMemoryDB)
      const memInvoices = inMemoryDB.invoices.filter((i) => {
        if (i.status !== 'PAID') return false;
        if (branchId) {
          const ses = inMemoryDB.sessions.find((s) => s.id === i.sessionId);
          return ses?.branchId === branchId;
        }
        return true;
      });
      totalRevenue = memInvoices.reduce((sum, i) => sum + (i.finalAmount || 0), 0);
      paidInvoicesCount = memInvoices.length;

      const memOrders = inMemoryDB.orders.filter((o) => {
        if (!branchId) return true;
        const ses = inMemoryDB.sessions.find((s) => s.id === o.sessionId);
        return ses?.branchId === branchId;
      });
      orderCount = memOrders.length;

      const memReservations = inMemoryDB.reservations.filter((r) => !branchId || r.branchId === branchId);
      reservationCount = memReservations.length;
      const cancelledCount = memReservations.filter((r) => r.status === 'CANCELLED').length;
      cancellationRate = reservationCount > 0 ? Math.round((cancelledCount / reservationCount) * 1000) / 10 : 0;

      const memTables = inMemoryDB.tables.filter((t) => !branchId || t.branchId === branchId);
      totalTablesCount = memTables.length;
      activeTablesCount = memTables.filter((t) => t.status === 'OCCUPIED').length;

      const dayBuckets = new Map<string, { date: string; revenue: number; orders: number; guests: number }>();
      const now = new Date();
      for (let i = 6; i >= 0; i--) {
        const d = new Date(now);
        d.setDate(d.getDate() - i);
        const dayKey = `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}`;
        dayBuckets.set(dayKey, { date: dayKey, revenue: 0, orders: 0, guests: 0 });
      }
      memInvoices.forEach((inv) => {
        const d = new Date(inv.paidAt || inv.createdAt);
        const dayKey = `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}`;
        const bucket = dayBuckets.get(dayKey);
        if (bucket) {
          bucket.revenue += inv.finalAmount || 0;
          bucket.orders += 1;
          bucket.guests += 2;
        }
      });
      revenueHistory = Array.from(dayBuckets.values());
      topItems = [];
    }

    // Giá trị đơn trung bình tính trên số hóa đơn hợp lệ thực tế
    const avgOrderValue = paidInvoicesCount > 0 ? Math.round(totalRevenue / paidInvoicesCount) : 0;
    const tableOccupancyRate = totalTablesCount > 0 ? Math.round((activeTablesCount / totalTablesCount) * 100) : 0;

    return {
      summary: {
        totalRevenue,
        orderCount,
        avgOrderValue,
        reservationCount,
        tableOccupancyRate,
        cancellationRate,
        noShowCount,
        noShowRate,
        showUpRate,
        refundedCount,
        refundedAmount,
        sandboxExcludedCount,
        sandboxExcludedAmount,
      },
      revenueHistory,
      topItems,
    };
  }

  async exportRevenueCSV(
    branchId?: string,
    dateRange?: { startDate?: string; endDate?: string }
  ): Promise<string> {
    const data = await this.getDashboardSummary(branchId, dateRange);
    const rows = ['Ngày,Doanh thu (VND),Số đơn hàng,Số khách phục vụ'];
    for (const item of data.revenueHistory) {
      rows.push(`${item.date},${item.revenue},${item.orders},${item.guests}`);
    }
    return rows.join('\n');
  }

  async getOperationalOverview(
    branchId?: string,
    dateRange?: { startDate?: string; endDate?: string }
  ) {
    const baseSummary = await this.getDashboardSummary(branchId, dateRange);

    let parsedStart: Date | undefined;
    let parsedEnd: Date | undefined;
    if (dateRange?.startDate) {
      const raw = dateRange.startDate.trim();
      parsedStart = /^\d{4}-\d{2}-\d{2}$/.test(raw) ? new Date(`${raw}T00:00:00+07:00`) : new Date(raw);
    }
    if (dateRange?.endDate) {
      const raw = dateRange.endDate.trim();
      parsedEnd = /^\d{4}-\d{2}-\d{2}$/.test(raw) ? new Date(`${raw}T23:59:59.999+07:00`) : new Date(raw);
    }
    const dateFilter =
      parsedStart || parsedEnd
        ? { ...(parsedStart ? { gte: parsedStart } : {}), ...(parsedEnd ? { lte: parsedEnd } : {}) }
        : undefined;

    try {
      const [
        rawPaidInvoices,
        tables,
        openOrderItems,
        pendingInvoicesCount,
        paymentPendingSessionsCount,
        branchInventories,
        movements,
        rawPayments,
      ] = await Promise.all([
        prisma.invoice.findMany({
          where: {
            status: 'PAID',
            ...(branchId && { session: { branchId } }),
            ...(dateFilter && { paidAt: dateFilter }),
          },
          select: {
            id: true,
            paymentMethod: true,
            finalAmount: true,
            session: { select: { guestCount: true } },
            payments: {
              select: { status: true, paymentMethod: true, gatewayResponse: true },
            },
          },
        }),
        prisma.restaurantTable.findMany({
          where: branchId ? { branchId } : {},
          select: { id: true, status: true },
        }),
        prisma.orderItem.findMany({
          where: {
            status: { in: ['PENDING', 'COOKING', 'READY'] },
            order: {
              status: { not: 'CANCELLED' },
              session: {
                status: { in: ['OPEN', 'PAYMENT_PENDING'] },
                ...(branchId ? { branchId } : {}),
              },
            },
          },
          select: { status: true },
        }),
        prisma.invoice.count({
          where: {
            status: 'PENDING',
            ...(branchId ? { session: { branchId } } : {}),
          },
        }),
        prisma.serviceSession.count({
          where: {
            status: 'PAYMENT_PENDING',
            ...(branchId ? { branchId } : {}),
          },
        }),
        prisma.branchInventory.findMany({
          where: branchId ? { branchId } : {},
          include: {
            ingredient: { select: { id: true, name: true, minStockAlert: true, expiryDate: true } },
          },
        }),
        prisma.inventoryMovement.findMany({
          where: {
            ...(branchId ? { branchId } : {}),
            ...(dateFilter ? { createdAt: dateFilter } : {}),
          },
          select: { type: true, quantity: true },
        }),
        prisma.payment.findMany({
          where: {
            status: 'SUCCESS',
            invoice: {
              status: 'PAID',
              ...(branchId ? { session: { branchId } } : {}),
              ...(dateFilter ? { paidAt: dateFilter } : {}),
            },
          },
          select: { paymentMethod: true, amount: true, gatewayResponse: true },
        }),
      ]);

      const paidInvoices = rawPaidInvoices.filter((inv) => !isSandboxInvoiceRecord(inv));
      const payments = rawPayments.filter((p) => !isSandboxGatewayResponse(p.gatewayResponse));

      const guestsServed = paidInvoices.reduce(
        (sum, inv) => sum + Number(inv.session?.guestCount || 0),
        0
      );

      const tableCounts = {
        AVAILABLE: 0,
        OCCUPIED: 0,
        RESERVED: 0,
        CLEANING: 0,
        MAINTENANCE: 0,
      };
      for (const t of tables) {
        if (t.status in tableCounts) {
          tableCounts[t.status as keyof typeof tableCounts] += 1;
        }
      }

      const kdsCounts = { PENDING: 0, COOKING: 0, READY: 0 };
      for (const item of openOrderItems) {
        if (item.status in kdsCounts) {
          kdsCounts[item.status as keyof typeof kdsCounts] += 1;
        }
      }

      const nowMs = Date.now();
      let lowStockCount = 0;
      let outOfStockCount = 0;
      let nearExpiryCount = 0;
      for (const bi of branchInventories) {
        const stock = Number(bi.currentStock);
        const min = Number(bi.minStockAlert || bi.ingredient?.minStockAlert || 0);
        if (stock <= 0) outOfStockCount += 1;
        else if (stock <= min) lowStockCount += 1;

        const exp = bi.expiryDate || bi.ingredient?.expiryDate;
        if (exp) {
          const diff = new Date(exp).getTime() - nowMs;
          if (diff <= 7 * 24 * 60 * 60 * 1000) nearExpiryCount += 1;
        }
      }

      const methodLabels: Record<string, string> = {
        CASH: 'Tiền mặt',
        BANK_TRANSFER: 'Chuyển khoản',
        VNPAY: 'VNPay',
        MOMO: 'MoMo',
        CREDIT_CARD: 'Thẻ tín dụng',
      };
      const methodMap = new Map<string, { method: string; label: string; count: number; amount: number }>();
      const paymentSource =
        payments.length > 0
          ? payments.map((p) => ({ method: p.paymentMethod, amount: Number(p.amount) }))
          : paidInvoices.map((inv) => ({ method: inv.paymentMethod, amount: Number(inv.finalAmount) }));

      for (const p of paymentSource) {
        const cur = methodMap.get(p.method) || {
          method: p.method,
          label: methodLabels[p.method] || p.method,
          count: 0,
          amount: 0,
        };
        cur.count += 1;
        cur.amount += p.amount;
        methodMap.set(p.method, cur);
      }

      const moveLabels: Record<string, string> = {
        OPENING_BALANCE: 'Đầu kỳ',
        IMPORT: 'Nhập kho',
        EXPORT_RECIPE: 'Xuất chế biến BOM',
        EXPORT_SPOILAGE: 'Xuất hủy',
        ADJUSTMENT: 'Điều chỉnh kiểm kê',
      };
      const moveMap = new Map<string, { type: string; label: string; count: number; quantity: number }>();
      for (const m of movements) {
        const cur = moveMap.get(m.type) || {
          type: m.type,
          label: moveLabels[m.type] || m.type,
          count: 0,
          quantity: 0,
        };
        cur.count += 1;
        cur.quantity += Math.abs(Number(m.quantity || 0));
        moveMap.set(m.type, cur);
      }

      return {
        summary: {
          ...baseSummary.summary,
          paidInvoicesCount: paidInvoices.length,
          guestsServed,
          occupiedTablesCount: tableCounts.OCCUPIED,
          totalTablesCount: tables.length,
          lowStockCount: lowStockCount + outOfStockCount,
        },
        realtime: {
          tables: tableCounts,
          kds: kdsCounts,
          billing: {
            pendingInvoices: pendingInvoicesCount,
            paymentPendingSessions: paymentPendingSessionsCount,
          },
          inventoryAlerts: {
            lowStockCount,
            outOfStockCount,
            nearExpiryCount,
            totalAlerts: lowStockCount + outOfStockCount + nearExpiryCount,
          },
        },
        charts: {
          revenueSeries: baseSummary.revenueHistory,
          topItems: baseSummary.topItems,
          tableStatusDistribution: [
            { status: 'AVAILABLE', label: 'Trống', count: tableCounts.AVAILABLE },
            { status: 'OCCUPIED', label: 'Đang phục vụ', count: tableCounts.OCCUPIED },
            { status: 'RESERVED', label: 'Đã đặt', count: tableCounts.RESERVED },
            { status: 'CLEANING', label: 'Đang dọn', count: tableCounts.CLEANING },
            { status: 'MAINTENANCE', label: 'Bảo trì', count: tableCounts.MAINTENANCE },
          ],
          paymentMethodDistribution: Array.from(methodMap.values()),
          inventoryMovementSummary: Array.from(moveMap.values()),
        },
      };
    } catch (err: any) {
      if (isPersistentDatabaseRequired()) {
        logger.error(`[OPERATIONAL_DASHBOARD] Lỗi truy vấn dữ liệu PostgreSQL: ${err.message}`);
        throw err;
      }
      logger.warn(`[OPERATIONAL_DASHBOARD] Fallback in-memory: ${err.message}`);
    }

    const memTables = inMemoryDB.tables.filter((t) => !branchId || t.branchId === branchId);
    const tableCounts = {
      AVAILABLE: memTables.filter((t) => t.status === 'AVAILABLE').length,
      OCCUPIED: memTables.filter((t) => t.status === 'OCCUPIED').length,
      RESERVED: memTables.filter((t) => t.status === 'RESERVED').length,
      CLEANING: memTables.filter((t) => t.status === 'CLEANING').length,
      MAINTENANCE: memTables.filter((t) => t.status === 'MAINTENANCE').length,
    };

    return {
      summary: {
        ...baseSummary.summary,
        paidInvoicesCount: baseSummary.revenueHistory.reduce((s, r) => s + Number(r.orders || 0), 0),
        guestsServed: baseSummary.revenueHistory.reduce((s, r) => s + Number(r.guests || 0), 0),
        occupiedTablesCount: tableCounts.OCCUPIED,
        totalTablesCount: memTables.length,
        lowStockCount: 0,
      },
      realtime: {
        tables: tableCounts,
        kds: { PENDING: 0, COOKING: 0, READY: 0 },
        billing: { pendingInvoices: 0, paymentPendingSessions: 0 },
        inventoryAlerts: { lowStockCount: 0, outOfStockCount: 0, nearExpiryCount: 0, totalAlerts: 0 },
      },
      charts: {
        revenueSeries: baseSummary.revenueHistory,
        topItems: baseSummary.topItems,
        tableStatusDistribution: [
          { status: 'AVAILABLE', label: 'Trống', count: tableCounts.AVAILABLE },
          { status: 'OCCUPIED', label: 'Đang phục vụ', count: tableCounts.OCCUPIED },
          { status: 'RESERVED', label: 'Đã đặt', count: tableCounts.RESERVED },
          { status: 'CLEANING', label: 'Đang dọn', count: tableCounts.CLEANING },
          { status: 'MAINTENANCE', label: 'Bảo trì', count: tableCounts.MAINTENANCE },
        ],
        paymentMethodDistribution: [],
        inventoryMovementSummary: [],
      },
    };
  }
}

export const reportsService = new ReportsService();

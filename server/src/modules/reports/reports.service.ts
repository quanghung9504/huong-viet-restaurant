import { prisma, isPersistentDatabaseRequired } from '../../lib/prisma.js';
import { inMemoryDB } from '../../lib/mockData.js';
import { logger } from '../../lib/logger.js';
import { BadRequestError } from '../../lib/errors.js';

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
    let revenueHistory: Array<{ date: string; revenue: number; orders: number; guests: number }> = [];
    let topItems: Array<{ name: string; sold: number; revenue: number }> = [];

    const dateFilter =
      parsedStart || parsedEnd
        ? {
            ...(parsedStart ? { gte: parsedStart } : {}),
            ...(parsedEnd ? { lte: parsedEnd } : {}),
          }
        : undefined;

    try {
      // 1. Chỉ tính các hóa đơn đã thanh toán hợp lệ (PAID)
      const [invoices, refundedInvoices] = await Promise.all([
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
          },
        }),
        prisma.invoice.findMany({
          where: {
            status: 'REFUNDED',
            ...(branchId && { session: { branchId } }),
            ...(dateFilter && { updatedAt: dateFilter }),
          },
          select: { id: true, finalAmount: true },
        }),
      ]);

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

      const cancelledReservations = await prisma.reservation.count({
        where: {
          status: 'CANCELLED',
          ...(branchId && { branchId }),
          ...(dateFilter && { reservationTime: dateFilter }),
        },
      });
      cancellationRate = totalReservations > 0
        ? Math.round((cancelledReservations / totalReservations) * 1000) / 10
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

      // 6. Danh sách 5 món bán chạy nhất từ các đơn đã phục vụ / đang chế biến của hóa đơn PAID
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
        },
      });

      const itemMap = new Map<string, { name: string; sold: number; revenue: number }>();
      for (const itm of paidOrderItems) {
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
        refundedCount,
        refundedAmount,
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
}

export const reportsService = new ReportsService();

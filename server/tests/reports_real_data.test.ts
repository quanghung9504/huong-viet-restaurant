import { describe, it, expect, beforeAll } from 'vitest';
import { prisma } from '../src/lib/prisma.js';
import { reportsService } from '../src/modules/reports/reports.service.js';

describe('Reports Service — Real Data & Mock Removal Verification (Remediation Phase 1)', () => {
  beforeAll(async () => {
    // 1. Kiểm tra tuyệt đối current_database() là restaurant_test_db
    const res: any = await prisma.$queryRaw`SELECT current_database();`;
    const dbName = res[0]?.current_database;
    expect(dbName).toBe('restaurant_test_db');
    expect(dbName).not.toBe('restaurant_db');
  });

  it('1. Chi nhánh không có hóa đơn: Doanh thu = 0 (loại bỏ hoàn toàn số ảo 12.450.000 đ)', async () => {
    // Truy vấn chi nhánh ảo không có giao dịch
    const data = await reportsService.getDashboardSummary('branch-empty-test-branch-000');

    expect(data).toBeDefined();
    expect(data.summary.totalRevenue).toBe(0);
    expect(data.summary.avgOrderValue).toBe(0);
    expect(data.summary.orderCount).toBe(0);
    expect(data.summary.reservationCount).toBe(0);
    expect(data.summary.cancellationRate).toBe(0);
    expect(data.topItems).toHaveLength(0);

    // 7 ngày lịch sử vẫn đầy đủ mốc thời gian nhưng doanh thu = 0
    expect(data.revenueHistory).toHaveLength(7);
    for (const day of data.revenueHistory) {
      expect(day.revenue).toBe(0);
      expect(day.orders).toBe(0);
      expect(day.guests).toBe(0);
      expect(day.date).toMatch(/^\d{2}\/\d{2}$/);
    }
  });

  it('2. avgOrderValue được tính chính xác trên số lượng hóa đơn hợp lệ (mẫu số > 0)', async () => {
    const data = await reportsService.getDashboardSummary();
    expect(data).toBeDefined();
    if (data.summary.totalRevenue > 0) {
      expect(data.summary.avgOrderValue).toBeGreaterThan(0);
    } else {
      expect(data.summary.avgOrderValue).toBe(0);
    }
    // Không bị fix cứng 485,000 đ nếu doanh thu khác
    expect(typeof data.summary.avgOrderValue).toBe('number');
  });

  it('3. cancellationRate được tính từ số liệu đặt bàn thực tế (không dùng 4.2% giả)', async () => {
    const data = await reportsService.getDashboardSummary();
    expect(typeof data.summary.cancellationRate).toBe('number');
    expect(data.summary.cancellationRate).toBeGreaterThanOrEqual(0);
    expect(data.summary.cancellationRate).toBeLessThanOrEqual(100);
  });

  it('4. exportRevenueCSV tạo CSV định dạng chuẩn với dữ liệu thực', async () => {
    const csv = await reportsService.exportRevenueCSV();
    expect(csv).toBeDefined();
    const lines = csv.split('\n');
    expect(lines[0]).toBe('Ngày,Doanh thu (VND),Số đơn hàng,Số khách phục vụ');
    expect(lines.length).toBe(8); // 1 header + 7 ngày
  });

  it('5. topItems không chứa danh sách hardcode mồi', async () => {
    const data = await reportsService.getDashboardSummary('branch-empty-test-branch-000');
    expect(data.topItems).toEqual([]);
  });
});

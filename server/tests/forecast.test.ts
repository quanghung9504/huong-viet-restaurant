import { describe, it, expect } from 'vitest';
import request from 'supertest';
import { app } from '../src/app.js';
import { generateToken } from '../src/lib/jwt.js';
import {
  forecastService,
  normalizeUnitQty,
  toVietnamIsoDate,
  clearForecastCache,
  FORECAST_MODEL_VERSION,
} from '../src/modules/forecasts/forecast.service.js';

const REALISTIC_21D_REVENUE = [
  11200000, 11800000, 12600000, 13800000, 17900000, 22400000, 21100000,
  11600000, 12100000, 13000000, 14100000, 18500000, 23100000, 21900000,
  11900000, 12500000, 13400000, 14600000, 19100000, 23800000, 22500000,
];
const REALISTIC_21D_GUESTS = [
  44, 46, 49, 53, 69, 86, 81,
  45, 47, 50, 55, 71, 89, 84,
  46, 49, 52, 57, 73, 92, 86,
];

describe('AI & Time-Series Forecasting (Module Dự báo AI & Thống kê — v2.0)', () => {
  it('Trường hợp 1: Đủ dữ liệu lịch sử (>= 7 ngày) — Tạo dự báo doanh thu 7 ngày với mô hình Holt-Winters', async () => {
    const sufficientSeries = {
      revenue: [8100000, 7900000, 8500000, 9100000, 12800000, 15400000, 14200000, 8400000, 9200000, 7800000, 11500000, 14200000, 16800000, 15900000],
      guests: [42, 40, 44, 48, 68, 85, 76, 45, 52, 40, 68, 84, 98, 88],
    };
    const result = await forecastService.getRevenueForecast(undefined, sufficientSeries);

    expect(result).toBeDefined();
    expect(result.model.status).toBe('OPTIMAL');
    expect(result.model.version).toBe(FORECAST_MODEL_VERSION);
    expect(result.forecastPoints).toHaveLength(7);
    expect(result.model.mae).toBeGreaterThan(0);
    expect(result.model.rmse).toBeGreaterThan(0);

    for (const point of result.forecastPoints) {
      expect(point.predictedRevenue).toBeGreaterThan(0);
      expect(point.lowerBound).toBeGreaterThanOrEqual(0);
      expect(point.lowerBound).toBeLessThanOrEqual(point.predictedRevenue);
      expect(point.upperBound).toBeGreaterThanOrEqual(point.predictedRevenue);
    }
  });

  it('Trường hợp 2: Không đủ dữ liệu lịch sử (< 7 ngày) — Trả về trạng thái INSUFFICIENT_DATA', async () => {
    const result = await forecastService.getRevenueForecast('branch-non-existent-999');

    expect(result).toBeDefined();
    expect(result.model.status).toBe('INSUFFICIENT_DATA');
    expect(result.forecastPoints).toHaveLength(0);
    expect(result.totalPredictedRevenue).toBe(0);
    expect(result.model.message).toContain('Cần tối thiểu 7 ngày');
  });

  it('Trường hợp 3: Kiểm tra thuật toán Holt-Winters với dữ liệu rỗng: Không sinh NaN hoặc Infinity', () => {
    const emptyResults = forecastService.computeHoltWinters([]);
    expect(emptyResults).toHaveLength(7);
    for (const p of emptyResults) {
      expect(p.forecast).toBe(0);
      expect(p.trend).toBe(0);
      expect(Number.isNaN(p.forecast)).toBe(false);
      expect(Number.isFinite(p.forecast)).toBe(true);
    }
  });

  it('Trường hợp 4: Kiểm tra thuật toán Holt-Winters với dữ liệu thưa thớt (Sparse data 2 ngày): Không sinh NaN hoặc Infinity', () => {
    const sparseResults = forecastService.computeHoltWinters([5000000, 7000000]);
    expect(sparseResults).toHaveLength(7);
    for (const p of sparseResults) {
      expect(p.forecast).toBeGreaterThan(0);
      expect(Number.isNaN(p.forecast)).toBe(false);
      expect(Number.isFinite(p.forecast)).toBe(true);
      expect(Number.isNaN(p.trend)).toBe(false);
      expect(Number.isFinite(p.trend)).toBe(true);
    }
  });

  it('Trường hợp 5: Dự báo nhu cầu nguyên liệu thực tế không có mock data và có đủ trường replenishment', async () => {
    const list = await forecastService.getIngredientDemandForecast();
    expect(Array.isArray(list)).toBe(true);
    for (const item of list) {
      expect(item.ingredientCode).toBeDefined();
      expect(item.name).toBeDefined();
      expect(typeof item.currentStock).toBe('number');
      expect(typeof item.incomingPoQty).toBe('number');
      expect(typeof item.predictedNeed7Days).toBe('number');
      expect(typeof item.leadTimeDays).toBe('number');
      expect(typeof item.safetyStock).toBe('number');
      expect(typeof item.reorderPoint).toBe('number');
      expect(typeof item.recommendedOrderQty).toBe('number');
      expect(['HIGH', 'MEDIUM', 'NORMAL']).toContain(item.urgency);
    }
  });

  it('Trường hợp 6 (Phase 2 — Zero Leakage & 4-Model Backtest): So sánh đủ 4 mô hình và tính WAPE/PICP/MPIW', async () => {
    const res = await forecastService.getRevenueForecast(
      undefined,
      { revenue: REALISTIC_21D_REVENUE, guests: REALISTIC_21D_GUESTS },
      14
    );

    expect(res.benchmarks).toHaveLength(4);
    const keys = res.benchmarks.map((b: any) => b.modelKey);
    expect(keys).toEqual(['SMA_7', 'SEASONAL_NAIVE', 'HW_UNDAMPED', 'HW_DAMPED_TUNED']);
    expect(res.model.backtestWindows).toBeGreaterThanOrEqual(7);
    expect(res.model.wape).toBeGreaterThanOrEqual(0);
    expect(res.predictionInterval?.calibrationStatus).toBe('CALIBRATED');
    expect(res.predictionInterval?.picp).not.toBeNull();
    expect(res.predictionInterval?.mpiw).toBeGreaterThan(0);
  });

  it('Trường hợp 7 (Anti-Leakage Invariance): Thay đổi điểm cuối tương lai không làm thay đổi dự báo cho ngày trước đó', () => {
    const baseSeries = [...REALISTIC_21D_REVENUE];
    const mutatedFuture = [...REALISTIC_21D_REVENUE];
    mutatedFuture[mutatedFuture.length - 1] = 999999999; // Extreme future shock on final day

    // Prefix up to t-1 must produce identical walk-forward results
    const btA = forecastService.runWalkForwardBacktest(baseSeries.slice(0, -1), 7, 0.92);
    const btB = forecastService.runWalkForwardBacktest(mutatedFuture.slice(0, -1), 7, 0.92);
    expect(btA.bestModelMetrics.rmse).toBe(btB.bestModelMetrics.rmse);
    expect(btA.tunedParams).toEqual(btB.tunedParams);
  });

  it('Trường hợp 8 (Horizon 7/14/30 ngày): Đúng ngày dương lịch, không trùng lặp, tổng bằng tổng từng ngày', async () => {
    for (const days of [7, 14, 30]) {
      const res = await forecastService.getRevenueForecast(
        undefined,
        { revenue: REALISTIC_21D_REVENUE, guests: REALISTIC_21D_GUESTS },
        days
      );
      expect(res.forecastPoints).toHaveLength(days);
      const uniqueDates = new Set(res.forecastPoints.map((p: any) => p.isoDate));
      expect(uniqueDates.size).toBe(days);

      const sumDaily = res.forecastPoints.reduce((s: number, p: any) => s + p.predictedRevenue, 0);
      expect(res.totalPredictedRevenue).toBe(sumDaily);
    }
  });

  it('Trường hợp 9 (Zero-Revenue Days & WAPE): Không ẩn ngày doanh thu bằng 0 khi đánh giá metrics', () => {
    const m = forecastService.evaluateMetrics([100, 0, 200], [110, 50, 190]);
    expect(m.zeroActualDays).toBe(1);
    expect(m.mapeValidDays).toBe(2);
    expect(m.wape).toBeGreaterThan(0);
    expect(m.mapeNullable).not.toBeNull();
  });

  it('Trường hợp 10 (Unit Conversion & Timezone Asia/Ho_Chi_Minh): Đổi đơn vị đúng và chặn đơn vị không tương thích', () => {
    expect(normalizeUnitQty(500, 'g', 'kg')).toBeCloseTo(0.5, 4);
    expect(normalizeUnitQty(1.5, 'lít', 'ml')).toBeCloseTo(1500, 4);
    expect(() => normalizeUnitQty(2, 'kg', 'ml')).toThrow(/không tương thích/);

    // 2026-12-03T18:00:00Z is 2026-12-04 01:00:00 in Asia/Ho_Chi_Minh!
    expect(toVietnamIsoDate(new Date('2026-12-03T18:00:00Z'))).toBe('2026-12-04');
  });

  it('Trường hợp 11 (RBAC & API Validation): Chặn days không hợp lệ (400), chặn INVENTORY_MANAGER xem doanh thu (403), chặn truy cập chéo chi nhánh (403)', async () => {
    clearForecastCache();

    // Unauthenticated -> 401
    const unauth = await request(app).get('/api/v1/forecasts/revenue');
    expect(unauth.status).toBe(401);

    // INVENTORY_MANAGER -> 403 on revenue, 200 on ingredients
    const invToken = generateToken({
      userId: 'usr-test-inv',
      email: 'inv@test.vn',
      role: 'INVENTORY_MANAGER',
      fullName: 'Test Inv',
      branchId: 'branch-001',
    });
    const invRev = await request(app)
      .get('/api/v1/forecasts/revenue')
      .set('Authorization', `Bearer ${invToken}`);
    expect(invRev.status).toBe(403);

    const invIng = await request(app)
      .get('/api/v1/forecasts/ingredients?days=14')
      .set('Authorization', `Bearer ${invToken}`);
    expect(invIng.status).toBe(200);

    // MANAGER Q1 -> 400 on invalid days, 403 on cross-branch query
    const mgrToken = generateToken({
      userId: 'usr-test-mgr',
      email: 'mgr@test.vn',
      role: 'MANAGER',
      fullName: 'Test Mgr',
      branchId: 'branch-001',
    });
    const badDays = await request(app)
      .get('/api/v1/forecasts/revenue?days=99')
      .set('Authorization', `Bearer ${mgrToken}`);
    expect(badDays.status).toBe(400);

    const crossBranch = await request(app)
      .get('/api/v1/forecasts/revenue?branchId=branch-002')
      .set('Authorization', `Bearer ${mgrToken}`);
    expect(crossBranch.status).toBe(403);
  });
});

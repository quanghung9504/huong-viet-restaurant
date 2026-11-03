import { describe, it, expect } from 'vitest';
import { forecastService } from '../src/modules/forecasts/forecast.service.js';

describe('AI & Time-Series Forecasting (Module Dự báo AI & Thống kê)', () => {
  it('Tạo dự báo doanh thu 7 ngày với mô hình Holt-Winters và chỉ số MAE/RMSE', async () => {
    const result = await forecastService.getRevenueForecast();

    expect(result).toBeDefined();
    expect(result.forecastPoints).toHaveLength(7);
    expect(result.model.mae).toBeGreaterThan(0);
    expect(result.model.rmse).toBeGreaterThan(0);

    for (const point of result.forecastPoints) {
      expect(point.predictedRevenue).toBeGreaterThan(0);
      expect(point.lowerBound).toBeLessThanOrEqual(point.predictedRevenue);
      expect(point.upperBound).toBeGreaterThanOrEqual(point.predictedRevenue);
    }
  });

  it('Dự báo nhu cầu nguyên liệu và cảnh báo nhập hàng', async () => {
    const list = await forecastService.getIngredientDemandForecast();
    expect(list.length).toBeGreaterThan(0);
    expect(list.some((item) => item.urgency === 'HIGH')).toBe(true);
  });

  it('Kiểm tra thuật toán Holt-Winters với dữ liệu rỗng: Không sinh NaN hoặc Infinity', () => {
    const emptyResults = forecastService.computeHoltWinters([]);
    expect(emptyResults).toHaveLength(7);
    for (const p of emptyResults) {
      expect(p.forecast).toBe(0);
      expect(p.trend).toBe(0);
      expect(Number.isNaN(p.forecast)).toBe(false);
      expect(Number.isFinite(p.forecast)).toBe(true);
    }
  });

  it('Kiểm tra thuật toán Holt-Winters với dữ liệu thưa thớt (Sparse data 2 ngày): Không sinh NaN hoặc Infinity', () => {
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
});

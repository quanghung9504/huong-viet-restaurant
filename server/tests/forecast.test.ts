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
});

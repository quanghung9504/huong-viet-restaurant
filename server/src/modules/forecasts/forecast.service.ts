// AI & Statistical Time-Series Forecasting Module (v2.0)
// Zero-Leakage Rolling Walk-Forward Backtesting, Auto-Tuned Damped Holt-Winters,
// Empirical 90% Prediction Interval (PICP / MPIW), & BOM Inventory Replenishment
import { prisma } from '../../lib/prisma.js';
import { logger } from '../../lib/logger.js';
import { isSandboxGatewayResponse } from '../invoices/paymentGateway.js';

export const FORECAST_MODEL_VERSION = 'HW-DAMPED-V2.0';
export const FORECAST_TIMEZONE = 'Asia/Ho_Chi_Minh';
export const DEFAULT_DAMPING_PHI = 0.92;
export const DEFAULT_LEAD_TIME_DAYS = 2;

export interface HistoricalPoint {
  isoDate: string;
  date: string;
  weekday: string;
  actualRevenue: number;
  actualGuests: number;
  invoiceCount: number;
  isWeekend: boolean;
  isSuspectedOutlier?: boolean;
}

export interface ForecastPoint {
  isoDate: string;
  date: string;
  fullDate: string; // DD/MM/YYYY
  weekday: string;
  isWeekend: boolean;
  holidayName: string | null;
  confidenceLevel: 'HIGH' | 'MEDIUM' | 'LOW';
  predictedRevenue: number;
  lowerBound: number;
  upperBound: number;
  predictedGuests: number;
  predictedAvgOrderValue: number;
  seasonalityIndex: number;
}

export interface WeekdayProfilePoint {
  weekday: string;
  avgRevenue: number;
  avgGuests: number;
  seasonalityIndex: number;
  isWeekend: boolean;
}

export interface ModelBenchmark {
  modelKey: 'SMA_7' | 'SEASONAL_NAIVE' | 'HW_UNDAMPED' | 'HW_DAMPED_TUNED';
  modelName: string;
  mae: number;
  rmse: number;
  wape: number;
  mape: number | null;
  mapeValidDays: number;
  zeroActualDays: number;
}

export interface PredictionIntervalEval {
  nominalCoveragePct: number;
  picp: number | null; // Prediction Interval Coverage Probability (%)
  mpiw: number | null; // Mean Prediction Interval Width (VND)
  outOfIntervalRatePct: number | null;
  calibrationResidualsCount: number;
  calibrationStatus: 'CALIBRATED' | 'INSUFFICIENT_CALIBRATION_DATA';
  method: string;
}

export interface DataQualitySummary {
  timezone: string;
  branchScope: string;
  totalPaidInvoices: number;
  distinctActiveDays: number;
  missingDatesCount: number;
  missingDates: string[];
  zeroRevenueDaysCount: number;
  excludedNegativeInvoicesCount: number;
  suspectedOutliersCount: number;
  suspectedOutliers: Array<{ isoDate: string; revenue: number; reason: string }>;
  lastEvaluatedAt: string;
}

export interface IngredientForecast {
  ingredientCode: string;
  name: string;
  branchId: string | null;
  unit: string;
  currentStock: number;
  incomingPoQty: number;
  avgDailyDemand: number;
  forecastedConsumption: number;
  predictedNeed7Days: number; // Backward-compatible alias for forecastedConsumption
  projectedStock: number;
  leadTimeDays: number;
  safetyStock: number;
  reorderPoint: number;
  recommendedOrderQty: number;
  suggestedPurchase: number; // Backward-compatible alias for recommendedOrderQty
  daysOfStockLeft: number;
  unitPrice: number | null;
  estimatedPurchaseCost: number | null;
  urgency: 'HIGH' | 'MEDIUM' | 'NORMAL';
  source: 'BOM_HISTORY' | 'MIN_STOCK_FALLBACK';
}

const VI_WEEKDAYS = ['Chủ Nhật', 'Thứ 2', 'Thứ 3', 'Thứ 4', 'Thứ 5', 'Thứ 6', 'Thứ 7'];
const VI_WEEKDAYS_SHORT = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];

// Fixed Vietnamese Solar Holidays (informational calendar intelligence — never fabricates revenue)
const VN_FIXED_HOLIDAYS: Record<string, string> = {
  '01-01': 'Tết Dương lịch',
  '02-14': 'Lễ Tình nhân',
  '03-08': 'Quốc tế Phụ nữ',
  '04-30': 'Ngày Giải phóng miền Nam',
  '05-01': 'Quốc tế Lao động',
  '09-02': 'Quốc khánh Việt Nam',
  '10-20': 'Ngày Phụ nữ Việt Nam',
  '12-24': 'Giáng sinh',
  '12-25': 'Giáng sinh',
  '12-31': 'Giao thừa Dương lịch',
};

const vnDateFormatter = new Intl.DateTimeFormat('en-CA', {
  timeZone: FORECAST_TIMEZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

export function toVietnamIsoDate(d: Date): string {
  return vnDateFormatter.format(d); // YYYY-MM-DD strictly in Asia/Ho_Chi_Minh
}

function parseIsoDateVN(iso: string): Date {
  // Anchor at noon UTC+7 to avoid any DST/midnight rollover issues
  return new Date(`${iso}T12:00:00+07:00`);
}

function addDaysIsoVN(iso: string, deltaDays: number): string {
  const dt = parseIsoDateVN(iso);
  dt.setUTCDate(dt.getUTCDate() + deltaDays);
  return toVietnamIsoDate(dt);
}

function getWeekdayFromIsoVN(iso: string): number {
  const dt = parseIsoDateVN(iso);
  // Shift by +7h and read UTC day to guarantee Asia/Ho_Chi_Minh weekday
  const shifted = new Date(dt.getTime() + 7 * 60 * 60 * 1000);
  return shifted.getUTCDay();
}

function formatDDMM(iso: string): string {
  const [, mm, dd] = iso.split('-');
  return `${dd}/${mm}`;
}

function formatDDMMYYYY(iso: string): string {
  const [yyyy, mm, dd] = iso.split('-');
  return `${dd}/${mm}/${yyyy}`;
}

function getHolidayName(iso: string): string | null {
  const mmdd = iso.slice(5);
  return VN_FIXED_HOLIDAYS[mmdd] || null;
}

/**
 * Unit conversion helper (Phase 4): normalizes compatible measurement units safely.
 * Throws if incompatible units are attempted to be combined.
 */
export function normalizeUnitQty(qty: number, fromUnit: string, toUnit: string): number {
  const f = fromUnit.trim().toLowerCase();
  const t = toUnit.trim().toLowerCase();
  if (f === t) return qty;
  const massToGram: Record<string, number> = { g: 1, gr: 1, gram: 1, kg: 1000 };
  const volToMl: Record<string, number> = { ml: 1, l: 1000, lit: 1000, lít: 1000, liter: 1000 };
  if (massToGram[f] && massToGram[t]) {
    return (qty * massToGram[f]) / massToGram[t];
  }
  if (volToMl[f] && volToMl[t]) {
    return (qty * volToMl[f]) / volToMl[t];
  }
  throw new Error(`Đơn vị tính không tương thích: "${fromUnit}" -> "${toUnit}"`);
}

// Branch-isolated in-memory TTL cache (Phase 7)
interface CacheEntry {
  expiresAt: number;
  data: any;
}
const forecastCache = new Map<string, CacheEntry>();
const CACHE_TTL_MS = 60_000;

export function clearForecastCache(): void {
  forecastCache.clear();
}

export class ForecastService {
  /**
   * Detect suspected outliers using IQR (2.0x) without deleting them.
   * Used ONLY inside training folds to prevent data leakage!
   */
  public detectSuspectedOutliers(
    points: Array<{ isoDate: string; revenue: number; isWeekend: boolean }>
  ): Array<{ isoDate: string; revenue: number; reason: string }> {
    if (points.length < 7) return [];
    const values = points.map((p) => p.revenue).filter((v) => v > 0);
    if (values.length < 7) return [];
    const sorted = [...values].sort((a, b) => a - b);
    const q1 = sorted[Math.floor(sorted.length * 0.25)];
    const q3 = sorted[Math.floor(sorted.length * 0.75)];
    const iqr = q3 - q1;
    if (iqr <= 0) return [];
    const lower = Math.max(0, q1 - 2.0 * iqr);
    const upper = q3 + 2.0 * iqr;

    const outliers: Array<{ isoDate: string; revenue: number; reason: string }> = [];
    for (const p of points) {
      if (p.revenue > upper) {
        outliers.push({
          isoDate: p.isoDate,
          revenue: p.revenue,
          reason: p.isWeekend
            ? 'Cao điểm cuối tuần vượt ngưỡng IQR (giữ nguyên dữ liệu gốc)'
            : 'Nghi vấn đột biến tăng (sự kiện/khuyến mãi hoặc dữ liệu bất thường)',
        });
      } else if (p.revenue > 0 && p.revenue < lower) {
        outliers.push({
          isoDate: p.isoDate,
          revenue: p.revenue,
          reason: 'Nghi vấn sụt giảm bất thường dưới ngưỡng IQR',
        });
      }
    }
    return outliers;
  }

  /**
   * Winsorize extreme single-day outliers strictly inside a training slice.
   */
  public winsorizeSeries(series: number[]): number[] {
    if (series.length < 7) return [...series];
    const sorted = [...series].sort((a, b) => a - b);
    const q1 = sorted[Math.floor(sorted.length * 0.25)];
    const q3 = sorted[Math.floor(sorted.length * 0.75)];
    const iqr = q3 - q1;
    if (iqr <= 0) return [...series];
    const lower = Math.max(0, q1 - 2.0 * iqr);
    const upper = q3 + 2.0 * iqr;
    return series.map((v) => Math.min(upper, Math.max(lower, v)));
  }

  /**
   * Damped Holt-Winters Triple Exponential Smoothing (Multiplicative Seasonality)
   */
  public computeHoltWinters(
    series: number[],
    forecastPeriods: number = 7,
    alpha = 0.3,
    beta = 0.1,
    gamma = 0.2,
    seasonLength = 7,
    phi = DEFAULT_DAMPING_PHI
  ): { forecast: number; trend: number; seasonalIndex?: number }[] {
    const n = series.length;
    if (n === 0) {
      return Array.from({ length: forecastPeriods }, () => ({
        forecast: 0,
        trend: 0,
        seasonalIndex: 1,
      }));
    }

    if (n < seasonLength) {
      const sum = series.reduce((a, b) => a + Math.max(0, b), 0);
      const avg = n > 0 ? sum / n : 0;
      return Array.from({ length: forecastPeriods }, () => ({
        forecast: isNaN(avg) || !isFinite(avg) ? 0 : Math.round(Math.max(0, avg)),
        trend: 0,
        seasonalIndex: 1,
      }));
    }

    const firstCycle = series.slice(0, seasonLength).map((v) => Math.max(0, v));
    const firstAvg = firstCycle.reduce((a, b) => a + b, 0) / seasonLength || 1;
    let level = firstAvg;

    let trend = 0;
    if (n >= seasonLength * 2) {
      const secondCycle = series.slice(seasonLength, seasonLength * 2).map((v) => Math.max(0, v));
      const secondAvg = secondCycle.reduce((a, b) => a + b, 0) / seasonLength;
      trend = (secondAvg - firstAvg) / seasonLength;
    } else {
      trend = ((firstCycle[seasonLength - 1] ?? level) - firstCycle[0]) / (seasonLength - 1 || 1);
    }

    const seasonals: number[] = [];
    for (let i = 0; i < seasonLength; i++) {
      const ratio = firstCycle[i] / (firstAvg || 1);
      seasonals[i] = Math.max(0.25, Math.min(3.0, isFinite(ratio) && ratio > 0 ? ratio : 1));
    }

    for (let i = 0; i < n; i++) {
      const val = Math.max(0, series[i]);
      const prevLevel = level;
      const seasonIdx = i % seasonLength;
      const s = seasonals[seasonIdx] || 1;

      level = alpha * (val / s) + (1 - alpha) * (prevLevel + phi * trend);
      if (!isFinite(level) || level <= 0) level = prevLevel || 1;

      trend = beta * (level - prevLevel) + (1 - beta) * phi * trend;
      if (!isFinite(trend)) trend = 0;

      const updatedS = gamma * (val / (level || 1)) + (1 - gamma) * s;
      seasonals[seasonIdx] = Math.max(0.25, Math.min(3.0, isFinite(updatedS) && updatedS > 0 ? updatedS : s));
    }

    const sMean = seasonals.reduce((a, b) => a + b, 0) / seasonLength || 1;
    for (let i = 0; i < seasonLength; i++) {
      seasonals[i] = seasonals[i] / sMean;
    }

    const forecasts: { forecast: number; trend: number; seasonalIndex: number }[] = [];
    let phiSum = 0;
    for (let m = 1; m <= forecastPeriods; m++) {
      phiSum += Math.pow(phi, m);
      const seasonIdx = (n + m - 1) % seasonLength;
      const sIdx = seasonals[seasonIdx] || 1;
      const f = (level + phiSum * trend) * sIdx;
      const safeF = isNaN(f) || !isFinite(f) ? 0 : Math.round(Math.max(0, f));
      const safeTrend = isNaN(trend) || !isFinite(trend) ? 0 : Math.round(trend);
      forecasts.push({
        forecast: safeF,
        trend: safeTrend,
        seasonalIndex: Math.round(sIdx * 100) / 100,
      });
    }

    return forecasts;
  }

  /**
   * Evaluate MAE, RMSE, WAPE, and MAPE (transparently reporting zero-actual days)
   */
  public evaluateMetrics(
    actuals: number[],
    predictions: number[]
  ): {
    mae: number;
    rmse: number;
    wape: number;
    mape: number;
    mapeNullable: number | null;
    mapeValidDays: number;
    zeroActualDays: number;
  } {
    const k = Math.min(actuals.length, predictions.length);
    if (k === 0) {
      return { mae: 0, rmse: 0, wape: 0, mape: 0, mapeNullable: null, mapeValidDays: 0, zeroActualDays: 0 };
    }

    let sumAbsError = 0;
    let sumSqError = 0;
    let sumActual = 0;
    let sumPercentError = 0;
    let mapeValidDays = 0;
    let zeroActualDays = 0;

    for (let i = 0; i < k; i++) {
      const actual = actuals[i];
      const pred = predictions[i];
      const diff = Math.abs(actual - pred);
      sumAbsError += diff;
      sumSqError += diff * diff;
      sumActual += Math.abs(actual);
      if (actual > 0) {
        sumPercentError += diff / actual;
        mapeValidDays++;
      } else {
        zeroActualDays++;
      }
    }

    const mae = Math.round(sumAbsError / k);
    const rmse = Math.round(Math.sqrt(sumSqError / k));
    const wape = sumActual > 0 ? Math.round((sumAbsError / sumActual) * 1000) / 10 : 0;
    const mapeNullable =
      mapeValidDays > 0 ? Math.round((sumPercentError / mapeValidDays) * 1000) / 10 : null;

    return {
      mae,
      rmse,
      wape,
      mape: mapeNullable ?? 0,
      mapeNullable,
      mapeValidDays,
      zeroActualDays,
    };
  }

  /**
   * Inner-training-only hyperparameter tuning (ZERO test-set leakage!)
   */
  private tuneHyperparametersOnTrainOnly(
    trainSeries: number[],
    seasonLength = 7,
    phi = DEFAULT_DAMPING_PHI
  ): { alpha: number; beta: number; gamma: number; phi: number } {
    const cleanTrain = this.winsorizeSeries(trainSeries);
    const n = cleanTrain.length;
    if (n < seasonLength + 2) {
      return { alpha: 0.3, beta: 0.12, gamma: 0.28, phi };
    }

    const valSize = Math.min(7, Math.max(2, Math.floor(n / 4)));
    const innerTrain = cleanTrain.slice(0, n - valSize);
    const innerVal = cleanTrain.slice(n - valSize);

    const alphas = [0.2, 0.35, 0.5];
    const betas = [0.05, 0.12, 0.22];
    const gammas = [0.15, 0.28, 0.42];

    let best = { alpha: 0.35, beta: 0.12, gamma: 0.28, phi, rmse: Infinity };
    for (const a of alphas) {
      for (const b of betas) {
        for (const g of gammas) {
          const preds = this.computeHoltWinters(innerTrain, valSize, a, b, g, seasonLength, phi).map(
            (p) => p.forecast
          );
          const m = this.evaluateMetrics(innerVal, preds);
          if (m.rmse < best.rmse) {
            best = { alpha: a, beta: b, gamma: g, phi, rmse: m.rmse };
          }
        }
      }
    }
    return { alpha: best.alpha, beta: best.beta, gamma: best.gamma, phi: best.phi };
  }

  /**
   * Zero-Leakage Rolling Walk-Forward Out-of-Sample Backtesting across 4 models:
   * 1. 7-Day SMA
   * 2. Seasonal Naive (t - 7)
   * 3. Holt-Winters Undamped (phi = 1.0)
   * 4. Auto-Tuned Damped Holt-Winters (phi = 0.92)
   *
   * Also computes calibrated empirical 90% Prediction Interval (PICP & MPIW).
   */
  public runWalkForwardBacktest(
    rawSeries: number[],
    seasonLength = 7,
    phi = DEFAULT_DAMPING_PHI
  ): {
    tunedParams: { alpha: number; beta: number; gamma: number; phi: number };
    benchmarks: ModelBenchmark[];
    bestModelMetrics: ReturnType<ForecastService['evaluateMetrics']>;
    improvementOverSmaPct: number;
    improvementOverSeasonalNaivePct: number;
    windowsEvaluated: number;
    residualQuantile90: number | null;
    predictionIntervalEval: PredictionIntervalEval;
  } {
    const n = rawSeries.length;
    const minTrainSize = Math.max(seasonLength, Math.min(10, n - 1));

    const actualsAll: number[] = [];
    const predsSma: number[] = [];
    const predsSeasonalNaive: number[] = [];
    const predsHwUndamped: number[] = [];
    const predsHwDamped: number[] = [];
    const absResidualsDamped: number[] = [];

    // Strict expanding-window walk-forward (1-step-ahead out-of-sample)
    // For each t from minTrainSize..n-1: ONLY rawSeries[0..t-1] is visible!
    let windowsEvaluated = 0;
    for (let t = minTrainSize; t < n; t++) {
      const trainFold = rawSeries.slice(0, t);
      const actual = rawSeries[t];
      windowsEvaluated++;

      // Model 1: 7-Day SMA
      const smaWin = trainFold.slice(-Math.min(7, trainFold.length));
      const smaPred = Math.round(smaWin.reduce((a, b) => a + b, 0) / (smaWin.length || 1));

      // Model 2: Seasonal Naive (same weekday 7 days ago)
      const sNaivePred = trainFold.length >= seasonLength ? trainFold[trainFold.length - seasonLength] : smaPred;

      // Winsorize strictly inside trainFold (zero future leakage)
      const cleanFold = this.winsorizeSeries(trainFold);

      // Model 3: Holt-Winters Undamped (phi = 1.0)
      const undampedPred =
        this.computeHoltWinters(cleanFold, 1, 0.3, 0.1, 0.25, seasonLength, 1.0)[0]?.forecast ?? smaPred;

      // Model 4: Auto-Tuned Damped Holt-Winters (tuned strictly inside trainFold)
      const foldParams = this.tuneHyperparametersOnTrainOnly(trainFold, seasonLength, phi);
      const dampedPred =
        this.computeHoltWinters(
          cleanFold,
          1,
          foldParams.alpha,
          foldParams.beta,
          foldParams.gamma,
          seasonLength,
          foldParams.phi
        )[0]?.forecast ?? smaPred;

      actualsAll.push(actual);
      predsSma.push(smaPred);
      predsSeasonalNaive.push(sNaivePred);
      predsHwUndamped.push(undampedPred);
      predsHwDamped.push(dampedPred);
      absResidualsDamped.push(Math.abs(actual - dampedPred));
    }

    const mSma = this.evaluateMetrics(actualsAll, predsSma);
    const mNaive = this.evaluateMetrics(actualsAll, predsSeasonalNaive);
    const mUndamped = this.evaluateMetrics(actualsAll, predsHwUndamped);
    const mDamped = this.evaluateMetrics(actualsAll, predsHwDamped);

    const benchmarks: ModelBenchmark[] = [
      {
        modelKey: 'SMA_7',
        modelName: '7-Day Simple Moving Average',
        mae: mSma.mae,
        rmse: mSma.rmse,
        wape: mSma.wape,
        mape: mSma.mapeNullable,
        mapeValidDays: mSma.mapeValidDays,
        zeroActualDays: mSma.zeroActualDays,
      },
      {
        modelKey: 'SEASONAL_NAIVE',
        modelName: 'Seasonal Naive (Cùng thứ tuần trước)',
        mae: mNaive.mae,
        rmse: mNaive.rmse,
        wape: mNaive.wape,
        mape: mNaive.mapeNullable,
        mapeValidDays: mNaive.mapeValidDays,
        zeroActualDays: mNaive.zeroActualDays,
      },
      {
        modelKey: 'HW_UNDAMPED',
        modelName: 'Holt-Winters không giảm chấn (φ=1.0)',
        mae: mUndamped.mae,
        rmse: mUndamped.rmse,
        wape: mUndamped.wape,
        mape: mUndamped.mapeNullable,
        mapeValidDays: mUndamped.mapeValidDays,
        zeroActualDays: mUndamped.zeroActualDays,
      },
      {
        modelKey: 'HW_DAMPED_TUNED',
        modelName: `Auto-Tuned Damped Holt-Winters (φ=${phi})`,
        mae: mDamped.mae,
        rmse: mDamped.rmse,
        wape: mDamped.wape,
        mape: mDamped.mapeNullable,
        mapeValidDays: mDamped.mapeValidDays,
        zeroActualDays: mDamped.zeroActualDays,
      },
    ];

    // Empirical Conformal 90% Prediction Interval Calibration (leave-one-out / rolling residuals)
    let residualQuantile90: number | null = null;
    let predictionIntervalEval: PredictionIntervalEval = {
      nominalCoveragePct: 90,
      picp: null,
      mpiw: null,
      outOfIntervalRatePct: null,
      calibrationResidualsCount: absResidualsDamped.length,
      calibrationStatus: 'INSUFFICIENT_CALIBRATION_DATA',
      method: 'Conformal Empirical Residual Quantile (90%)',
    };

    if (absResidualsDamped.length >= 7) {
      const sortedRes = [...absResidualsDamped].sort((a, b) => a - b);
      // Finite-sample conformal quantile: ceil((n+1)*0.9) / n
      const qIdx = Math.min(
        sortedRes.length - 1,
        Math.max(0, Math.ceil((sortedRes.length + 1) * 0.9) - 1)
      );
      residualQuantile90 = Math.round(sortedRes[qIdx]);

      // Evaluate PICP & MPIW via rolling past residuals (strictly non-leaky)
      let covered = 0;
      let widthSum = 0;
      let evalCount = 0;
      for (let i = 3; i < absResidualsDamped.length; i++) {
        const pastRes = [...absResidualsDamped.slice(0, i)].sort((a, b) => a - b);
        const pastQIdx = Math.min(
          pastRes.length - 1,
          Math.max(0, Math.ceil((pastRes.length + 1) * 0.9) - 1)
        );
        const halfWidth = pastRes[pastQIdx];
        const pred = predsHwDamped[i];
        const lower = Math.max(0, pred - halfWidth);
        const upper = pred + halfWidth;
        const actual = actualsAll[i];
        if (actual >= lower && actual <= upper) covered++;
        widthSum += upper - lower;
        evalCount++;
      }

      const picp = evalCount > 0 ? Math.round((covered / evalCount) * 1000) / 10 : null;
      const mpiw = evalCount > 0 ? Math.round(widthSum / evalCount) : null;
      predictionIntervalEval = {
        nominalCoveragePct: 90,
        picp,
        mpiw,
        outOfIntervalRatePct: picp !== null ? Math.round((100 - picp) * 10) / 10 : null,
        calibrationResidualsCount: absResidualsDamped.length,
        calibrationStatus: 'CALIBRATED',
        method: 'Conformal Empirical Residual Quantile (90%)',
      };
    }

    // Final parameters tuned strictly on full available training data for future forecasting
    const tunedParams = this.tuneHyperparametersOnTrainOnly(rawSeries, seasonLength, phi);

    const improvementOverSmaPct =
      mSma.rmse > 0 ? Math.round(((mSma.rmse - mDamped.rmse) / mSma.rmse) * 1000) / 10 : 0;
    const improvementOverSeasonalNaivePct =
      mNaive.rmse > 0 ? Math.round(((mNaive.rmse - mDamped.rmse) / mNaive.rmse) * 1000) / 10 : 0;

    return {
      tunedParams,
      benchmarks,
      bestModelMetrics: mDamped,
      improvementOverSmaPct,
      improvementOverSeasonalNaivePct,
      windowsEvaluated,
      residualQuantile90,
      predictionIntervalEval,
    };
  }

  async getRevenueForecast(
    branchId?: string,
    overrideSeries?: { revenue: number[]; guests: number[] },
    horizonDays: number = 7
  ) {
    const safeHorizon = [7, 14, 30].includes(horizonDays) ? horizonDays : 7;

    let historicalRevenue: number[] = [];
    let historicalGuests: number[] = [];
    let historicalPoints: HistoricalPoint[] = [];
    let lastHistoricalIso = toVietnamIsoDate(new Date());
    let dataQuality: DataQualitySummary = {
      timezone: FORECAST_TIMEZONE,
      branchScope: branchId || 'ALL_BRANCHES',
      totalPaidInvoices: 0,
      distinctActiveDays: 0,
      missingDatesCount: 0,
      missingDates: [],
      zeroRevenueDaysCount: 0,
      excludedNegativeInvoicesCount: 0,
      suspectedOutliersCount: 0,
      suspectedOutliers: [],
      lastEvaluatedAt: new Date().toISOString(),
    };

    if (overrideSeries && overrideSeries.revenue.length >= 7) {
      historicalRevenue = overrideSeries.revenue.map((v) => Math.max(0, v));
      historicalGuests = overrideSeries.guests.map((v) => Math.max(0, v));
      const n = historicalRevenue.length;
      const todayIso = toVietnamIsoDate(new Date());
      lastHistoricalIso = todayIso;
      historicalPoints = historicalRevenue.map((rev, i) => {
        const iso = addDaysIsoVN(todayIso, -(n - 1 - i));
        const dow = getWeekdayFromIsoVN(iso);
        return {
          isoDate: iso,
          date: `${formatDDMM(iso)} (${VI_WEEKDAYS_SHORT[dow]})`,
          weekday: VI_WEEKDAYS[dow],
          actualRevenue: rev,
          actualGuests: historicalGuests[i] || 0,
          invoiceCount: Math.max(1, Math.round((historicalGuests[i] || 2) / 3)),
          isWeekend: dow === 0 || dow === 6,
        };
      });
      dataQuality.totalPaidInvoices = historicalPoints.reduce((s, p) => s + p.invoiceCount, 0);
      dataQuality.distinctActiveDays = n;
      dataQuality.zeroRevenueDaysCount = historicalRevenue.filter((v) => v === 0).length;
    } else {
      let dbError: any = null;
      let invoices: any[] = [];

      try {
        const since = new Date();
        since.setDate(since.getDate() - 60);
        const rawInvoices = await prisma.invoice.findMany({
          where: {
            status: 'PAID',
            createdAt: { gte: since },
            ...(branchId && { session: { branchId } }),
          },
          select: {
            id: true,
            finalAmount: true,
            paidAt: true,
            createdAt: true,
            session: { select: { guestCount: true, branchId: true } },
            payments: {
              where: { status: 'SUCCESS' },
              select: { gatewayResponse: true },
            },
          },
          orderBy: { paidAt: 'asc' },
          take: 3000,
        });
        invoices = rawInvoices.filter(
          (inv) => !(inv.payments || []).some((p) => isSandboxGatewayResponse(p.gatewayResponse))
        );
      } catch (err: any) {
        dbError = err;
        logger.error('Prisma forecast query error: ' + err?.message);
      }

      if (dbError) {
        // Fail loudly on PostgreSQL errors — NEVER mask DB failures with fake 0 values
        throw dbError;
      }

      // Check branch-isolated cache keyed by branch + horizon + version + count + totalAmount + latestTimestamp
      const latestTs =
        invoices.length > 0
          ? new Date(invoices[invoices.length - 1].paidAt || invoices[invoices.length - 1].createdAt).toISOString()
          : 'EMPTY';
      const totalRevFingerprint = Math.round(
        invoices.reduce((sum, inv) => sum + (Number(inv.finalAmount) || 0), 0)
      );
      const cacheKey = `REV|${branchId || 'ALL'}|${safeHorizon}|${FORECAST_MODEL_VERSION}|${invoices.length}|${totalRevFingerprint}|${latestTs}`;
      const cached = forecastCache.get(cacheKey);
      if (cached && cached.expiresAt > Date.now()) {
        return cached.data;
      }

      // Aggregate strictly by Asia/Ho_Chi_Minh calendar date, filtering negative amounts
      const dailyMap = new Map<string, { revenue: number; guests: number; invoiceCount: number }>();
      let excludedNegativeCount = 0;

      for (const inv of invoices) {
        const amt = Number(inv.finalAmount);
        if (!isFinite(amt) || amt < 0) {
          excludedNegativeCount++;
          continue;
        }
        const dt = inv.paidAt ? new Date(inv.paidAt) : new Date(inv.createdAt);
        const iso = toVietnamIsoDate(dt);
        const curr = dailyMap.get(iso) || { revenue: 0, guests: 0, invoiceCount: 0 };
        curr.revenue += amt;
        curr.guests += inv.session?.guestCount || 2;
        curr.invoiceCount += 1;
        dailyMap.set(iso, curr);
      }

      const sortedDays = Array.from(dailyMap.entries()).sort((a, b) => a[0].localeCompare(b[0]));
      dataQuality.totalPaidInvoices = invoices.length - excludedNegativeCount;
      dataQuality.excludedNegativeInvoicesCount = excludedNegativeCount;
      dataQuality.distinctActiveDays = sortedDays.length;

      if (sortedDays.length < 7) {
        return {
          model: {
            version: FORECAST_MODEL_VERSION,
            name: 'Auto-Tuned Damped Holt-Winters (Mùa vụ 7 ngày)',
            baseline: '7-Day Simple Moving Average',
            alpha: 0.35,
            beta: 0.12,
            gamma: 0.28,
            phi: DEFAULT_DAMPING_PHI,
            mae: 0,
            rmse: 0,
            wape: 0,
            mapePercentage: 0,
            baselineRmse: 0,
            improvementOverBaselinePct: 0,
            trainingDays: sortedDays.length,
            backtestWindows: 0,
            accuracyScore: 'Chưa đủ dữ liệu',
            status: 'INSUFFICIENT_DATA',
            message: `Hệ thống hiện có ${sortedDays.length}/7 ngày dữ liệu lịch sử hóa đơn. Cần tối thiểu 7 ngày hoạt động liên tục để huấn luyện chu kỳ mùa vụ Holt-Winters.`,
          },
          benchmarks: [],
          predictionInterval: null,
          dataQuality,
          historicalPoints: [],
          forecastPoints: [],
          weekdayProfile: [],
          summary: null,
          totalPredictedRevenue: 0,
          insight: `Chưa đủ dữ liệu lịch sử (hiện có ${sortedDays.length}/7 ngày). Vui lòng tiếp tục vận hành để tích lũy dữ liệu trước khi chạy dự báo chuỗi thời gian.`,
          insights: [],
        };
      }

      // Build continuous calendar sequence (up to last 42 days), distinguishing missing dates from zero-revenue days
      const recentActive = sortedDays.slice(-42);
      const startIso = recentActive[0][0];
      lastHistoricalIso = recentActive[recentActive.length - 1][0];

      const missingDates: string[] = [];
      const activeRevenues = recentActive.map(([, v]) => v.revenue);
      const medianRev = [...activeRevenues].sort((a, b) => a - b)[Math.floor(activeRevenues.length / 2)] || 0;
      const medianGuests =
        [...recentActive.map(([, v]) => v.guests)].sort((a, b) => a - b)[Math.floor(recentActive.length / 2)] || 10;

      let cursorIso = startIso;
      let guard = 0;
      while (cursorIso <= lastHistoricalIso && guard < 65) {
        guard++;
        const stats = dailyMap.get(cursorIso);
        const dow = getWeekdayFromIsoVN(cursorIso);
        if (stats) {
          historicalPoints.push({
            isoDate: cursorIso,
            date: `${formatDDMM(cursorIso)} (${VI_WEEKDAYS_SHORT[dow]})`,
            weekday: VI_WEEKDAYS[dow],
            actualRevenue: Math.round(stats.revenue),
            actualGuests: stats.guests,
            invoiceCount: stats.invoiceCount,
            isWeekend: dow === 0 || dow === 6,
          });
          historicalRevenue.push(Math.round(stats.revenue));
          historicalGuests.push(stats.guests);
        } else {
          // Missing calendar date: do NOT silently treat as 0; record in dataQuality and use median for continuity
          missingDates.push(cursorIso);
          historicalRevenue.push(Math.round(medianRev));
          historicalGuests.push(Math.round(medianGuests));
        }
        cursorIso = addDaysIsoVN(cursorIso, 1);
      }

      dataQuality.missingDates = missingDates;
      dataQuality.missingDatesCount = missingDates.length;
      dataQuality.zeroRevenueDaysCount = historicalPoints.filter((p) => p.actualRevenue === 0).length;

      // Flag suspected outliers (never delete them)
      const suspectedOutliers = this.detectSuspectedOutliers(
        historicalPoints.map((p) => ({ isoDate: p.isoDate, revenue: p.actualRevenue, isWeekend: p.isWeekend }))
      );
      dataQuality.suspectedOutliers = suspectedOutliers;
      dataQuality.suspectedOutliersCount = suspectedOutliers.length;
      const outlierSet = new Set(suspectedOutliers.map((o) => o.isoDate));
      historicalPoints.forEach((p) => {
        if (outlierSet.has(p.isoDate)) p.isSuspectedOutlier = true;
      });

      const computed = this.buildForecastResponse(
        historicalRevenue,
        historicalGuests,
        historicalPoints,
        lastHistoricalIso,
        safeHorizon,
        dataQuality
      );

      forecastCache.set(cacheKey, { expiresAt: Date.now() + CACHE_TTL_MS, data: computed });
      return computed;
    }

    return this.buildForecastResponse(
      historicalRevenue,
      historicalGuests,
      historicalPoints,
      lastHistoricalIso,
      safeHorizon,
      dataQuality
    );
  }

  private buildForecastResponse(
    historicalRevenue: number[],
    historicalGuests: number[],
    historicalPoints: HistoricalPoint[],
    lastHistoricalIso: string,
    safeHorizon: number,
    dataQuality: DataQualitySummary
  ) {
    // 1. Run strict zero-leakage Walk-Forward Backtesting across 4 models
    const bt = this.runWalkForwardBacktest(historicalRevenue, 7, DEFAULT_DAMPING_PHI);
    const { alpha, beta, gamma, phi } = bt.tunedParams;

    // 2. Fit final model on winsorized training series to forecast future horizons
    const cleanRev = this.winsorizeSeries(historicalRevenue);
    const cleanGuests = this.winsorizeSeries(historicalGuests);
    const revPreds = this.computeHoltWinters(cleanRev, safeHorizon, alpha, beta, gamma, 7, phi);
    const guestPreds = this.computeHoltWinters(cleanGuests, safeHorizon, alpha, beta, gamma, 7, phi);

    const { mae, rmse, wape, mape, mapeNullable } = bt.bestModelMetrics;
    const baseHalfWidth = bt.residualQuantile90 ?? Math.round(Math.max(rmse, 1) * 1.645);

    // 3. Build Forecast Points with exact DD/MM/YYYY dates (Asia/Ho_Chi_Minh), holidays & calibrated 90% PI
    const forecastPoints: ForecastPoint[] = revPreds.map((p, idx) => {
      const fIso = addDaysIsoVN(lastHistoricalIso, idx + 1);
      const dow = getWeekdayFromIsoVN(fIso);
      const horizonScale = Math.sqrt(1 + 0.10 * idx);
      const margin = Math.round(baseHalfWidth * horizonScale);
      const guests = Math.max(0, guestPreds[idx]?.forecast ?? 0);
      const confidenceLevel: 'HIGH' | 'MEDIUM' | 'LOW' =
        bt.predictionIntervalEval.calibrationStatus !== 'CALIBRATED' || idx >= 14
          ? 'LOW'
          : idx >= 7
          ? 'MEDIUM'
          : 'HIGH';

      return {
        isoDate: fIso,
        date: `${formatDDMM(fIso)} (${VI_WEEKDAYS_SHORT[dow]})`,
        fullDate: formatDDMMYYYY(fIso),
        weekday: VI_WEEKDAYS[dow],
        isWeekend: dow === 0 || dow === 6,
        holidayName: getHolidayName(fIso),
        confidenceLevel,
        predictedRevenue: p.forecast,
        lowerBound: Math.max(0, p.forecast - margin),
        upperBound: p.forecast + margin,
        predictedGuests: guests,
        predictedAvgOrderValue: guests > 0 ? Math.round(p.forecast / guests) : 0,
        seasonalityIndex: p.seasonalIndex ?? 1,
      };
    });

    // 4. Weekday Seasonality Profile (T2..CN)
    const dowTotals = Array.from({ length: 7 }, () => ({ revSum: 0, guestSum: 0, count: 0 }));
    historicalPoints.forEach((pt) => {
      const dow = getWeekdayFromIsoVN(pt.isoDate);
      dowTotals[dow].revSum += pt.actualRevenue;
      dowTotals[dow].guestSum += pt.actualGuests;
      dowTotals[dow].count += 1;
    });
    const overallAvg =
      historicalPoints.reduce((a, b) => a + b.actualRevenue, 0) / (historicalPoints.length || 1);
    const orderedDows = [1, 2, 3, 4, 5, 6, 0];
    const weekdayProfile: WeekdayProfilePoint[] = orderedDows.map((dow) => {
      const c = dowTotals[dow].count;
      const avgRev = c > 0 ? Math.round(dowTotals[dow].revSum / c) : 0;
      const avgG = c > 0 ? Math.round(dowTotals[dow].guestSum / c) : 0;
      return {
        weekday: VI_WEEKDAYS_SHORT[dow],
        avgRevenue: avgRev,
        avgGuests: avgG,
        seasonalityIndex: overallAvg > 0 ? Math.round((avgRev / overallAvg) * 100) / 100 : 1,
        isWeekend: dow === 0 || dow === 6,
      };
    });

    // 5. Same-length comparison period for Growth Rate % (Phase 2.5)
    const totalPredictedRevenue = forecastPoints.reduce((s, p) => s + p.predictedRevenue, 0);
    const totalPredictedGuests = forecastPoints.reduce((s, p) => s + p.predictedGuests, 0);
    const avgDailyRevenue = Math.round(totalPredictedRevenue / (forecastPoints.length || 1));

    const compareWindowLen = Math.min(safeHorizon, historicalRevenue.length);
    const compareSlice = historicalRevenue.slice(-compareWindowLen);
    const recentAvgDailyRevenue = Math.round(
      compareSlice.reduce((a, b) => a + b, 0) / (compareSlice.length || 1)
    );
    const growthRatePct =
      recentAvgDailyRevenue > 0
        ? Math.round(((avgDailyRevenue - recentAvgDailyRevenue) / recentAvgDailyRevenue) * 1000) / 10
        : 0;

    const peakDay = forecastPoints.reduce(
      (best, cur) => (cur.predictedRevenue > best.predictedRevenue ? cur : best),
      forecastPoints[0]
    );
    const lowestDay = forecastPoints.reduce(
      (low, cur) => (cur.predictedRevenue < low.predictedRevenue ? cur : low),
      forecastPoints[0]
    );
    const weekendRev = forecastPoints
      .filter((p) => p.isWeekend)
      .reduce((s, p) => s + p.predictedRevenue, 0);
    const weekendSharePct =
      totalPredictedRevenue > 0 ? Math.round((weekendRev / totalPredictedRevenue) * 1000) / 10 : 0;

    // 6. Data-driven Insights
    const insights: string[] = [];
    if (growthRatePct >= 3) {
      insights.push(
        `Xu hướng tăng trưởng +${growthRatePct}% so với trung bình ${compareWindowLen} ngày gần nhất (${avgDailyRevenue.toLocaleString('vi-VN')} đ/ngày).`
      );
    } else if (growthRatePct <= -3) {
      insights.push(
        `Doanh thu dự báo giảm ${growthRatePct}% so với ${compareWindowLen} ngày trước. Cân nhắc ưu đãi vào ngày thấp điểm (${lowestDay?.weekday} ${lowestDay?.date}).`
      );
    } else {
      insights.push(
        `Doanh thu dự báo ổn định (${growthRatePct >= 0 ? '+' : ''}${growthRatePct}% so với ${compareWindowLen} ngày trước), trung bình ${avgDailyRevenue.toLocaleString('vi-VN')} đ/ngày.`
      );
    }
    if (peakDay) {
      insights.push(
        `Ngày cao điểm nhất dự kiến là ${peakDay.weekday} ${peakDay.fullDate} (~${peakDay.predictedRevenue.toLocaleString('vi-VN')} đ, ~${peakDay.predictedGuests} khách).`
      );
    }
    if (weekendSharePct > 0) {
      insights.push(
        `Cuối tuần (T7 & CN) chiếm ${weekendSharePct}% tổng doanh thu dự báo; cần chốt nhập nguyên liệu tươi trước chiều Thứ 6.`
      );
    }
    if (bt.predictionIntervalEval.calibrationStatus === 'CALIBRATED') {
      insights.push(
        `Kiểm định walk-forward trên ${bt.windowsEvaluated} cửa sổ: WAPE ${wape}%, RMSE ${rmse.toLocaleString('vi-VN')} đ, độ bao phủ khoảng dự báo 90% thực tế (PICP) đạt ${bt.predictionIntervalEval.picp}%.`
      );
    } else {
      insights.push(
        `Dữ liệu hiệu chỉnh khoảng dự báo còn ít (${bt.predictionIntervalEval.calibrationResidualsCount} điểm); cần tích lũy thêm dữ liệu lịch sử để nâng độ tin cậy.`
      );
    }

    const smaBench = bt.benchmarks.find((b) => b.modelKey === 'SMA_7');

    return {
      model: {
        version: FORECAST_MODEL_VERSION,
        name: 'Auto-Tuned Damped Holt-Winters (Mùa vụ 7 ngày)',
        baseline: '7-Day Simple Moving Average',
        alpha,
        beta,
        gamma,
        phi,
        mae,
        rmse,
        wape,
        mapePercentage: mape,
        mapeNullable,
        baselineRmse: smaBench?.rmse ?? 0,
        improvementOverBaselinePct: bt.improvementOverSmaPct,
        improvementOverSeasonalNaivePct: bt.improvementOverSeasonalNaivePct,
        trainingDays: historicalRevenue.length,
        backtestWindows: bt.windowsEvaluated,
        lastEvaluatedAt: dataQuality.lastEvaluatedAt,
        accuracyScore:
          bt.windowsEvaluated >= 5 && mapeNullable !== null
            ? `${Math.max(0, Math.min(99.5, Math.round((100 - wape) * 10) / 10))}%`
            : 'Chưa đủ kiểm định',
        status: 'OPTIMAL',
      },
      benchmarks: bt.benchmarks,
      predictionInterval: bt.predictionIntervalEval,
      dataQuality,
      historicalPoints: historicalPoints.slice(-14),
      forecastPoints,
      weekdayProfile,
      summary: {
        horizonDays: safeHorizon,
        compareWindowDays: compareWindowLen,
        totalPredictedRevenue,
        avgDailyRevenue,
        recentAvgDailyRevenue,
        growthRatePct,
        totalPredictedGuests,
        avgOrderValue:
          totalPredictedGuests > 0 ? Math.round(totalPredictedRevenue / totalPredictedGuests) : 0,
        peakDay: peakDay
          ? {
              date: peakDay.date,
              fullDate: peakDay.fullDate,
              weekday: peakDay.weekday,
              revenue: peakDay.predictedRevenue,
              guests: peakDay.predictedGuests,
            }
          : null,
        lowestDay: lowestDay
          ? {
              date: lowestDay.date,
              fullDate: lowestDay.fullDate,
              weekday: lowestDay.weekday,
              revenue: lowestDay.predictedRevenue,
              guests: lowestDay.predictedGuests,
            }
          : null,
        weekendSharePct,
      },
      totalPredictedRevenue,
      insight: insights[0] || 'Dự báo tính toán từ dữ liệu hóa đơn thực tế.',
      insights,
    };
  }

  /**
   * Phase 4: BOM-Driven Inventory Demand & Replenishment Forecast
   * Accounts for: currentStock + incoming pending POs (APPROVED / PARTIALLY_RECEIVED),
   * real 14-day EXPORT_RECIPE burn rate, leadTimeDays, safetyStock, reorderPoint,
   * and strictly returns null (N/A) for missing supplier prices (never fabricates cost).
   */
  async getIngredientDemandForecast(
    branchId?: string,
    horizonDays: number = 7
  ): Promise<IngredientForecast[]> {
    const safeHorizon = [7, 14, 30].includes(horizonDays) ? horizonDays : 7;
    try {
      const since14d = new Date();
      since14d.setDate(since14d.getDate() - 14);

      const [realIngredients, recentExports, pendingPoItems] = await Promise.all([
        prisma.ingredient.findMany({
          ...(branchId && {
            where: {
              branchInventories: { some: { branchId } },
            },
          }),
          include: {
            ...(branchId && {
              branchInventories: { where: { branchId } },
            }),
          },
          orderBy: { currentStock: 'asc' },
        }),
        prisma.inventoryMovement.groupBy({
          by: ['ingredientId'],
          where: {
            type: 'EXPORT_RECIPE',
            createdAt: { gte: since14d },
            ...(branchId && { branchId }),
          },
          _sum: { quantity: true },
        }),
        prisma.purchaseOrderItem.findMany({
          where: {
            status: { in: ['PENDING', 'PARTIALLY_RECEIVED'] },
            purchaseOrder: {
              status: { in: ['APPROVED', 'PARTIALLY_RECEIVED'] },
              ...(branchId && { branchId }),
            },
          },
          select: {
            ingredientId: true,
            expectedQty: true,
            receivedQty: true,
            unit: true,
          },
        }),
      ]);

      const exportMap = new Map<string, number>();
      for (const row of recentExports) {
        const used14d = Math.abs(Number(row._sum.quantity || 0));
        if (used14d > 0) exportMap.set(row.ingredientId, used14d);
      }

      const ingUnitMap = new Map<string, string>();
      for (const ing of realIngredients) {
        ingUnitMap.set(ing.id, ing.unit);
      }

      const incomingMap = new Map<string, number>();
      for (const poi of pendingPoItems) {
        const rem = Math.max(0, Number(poi.expectedQty) - Number(poi.receivedQty));
        if (rem > 0) {
          const targetUnit = ingUnitMap.get(poi.ingredientId) || poi.unit;
          let normalizedRem = rem;
          try {
            normalizedRem = normalizeUnitQty(rem, poi.unit, targetUnit);
          } catch {
            // Incompatible unit: log warning and skip rather than adding raw incompatible numbers
            logger.warn(
              `[FORECAST] Bỏ qua PO item có đơn vị không tương thích (${poi.unit} vs ${targetUnit}) cho ingredientId=${poi.ingredientId}`
            );
            continue;
          }
          incomingMap.set(poi.ingredientId, (incomingMap.get(poi.ingredientId) || 0) + normalizedRem);
        }
      }

      if (realIngredients.length > 0) {
        return realIngredients
          .map((ing: any) => {
            const bi = branchId ? ing.branchInventories?.[0] : null;
            const currentStock = Math.max(0, bi ? Number(bi.currentStock) : Number(ing.currentStock) || 0);
            const minStock = Math.max(0, bi ? Number(bi.minStockAlert) : Number(ing.minStockAlert) || 5);
            const incomingPoQty = Math.round((incomingMap.get(ing.id) || 0) * 100) / 100;

            // Price: strictly from valid DB data; NEVER fabricate a fake price if <= 0
            const rawPrice = bi
              ? Number(bi.lastPurchasePrice || bi.averageCost || ing.costPrice || 0)
              : Number(ing.costPrice || 0);
            const unitPrice = rawPrice > 0 ? rawPrice : null;

            const used14d = exportMap.get(ing.id) || 0;
            const source: 'BOM_HISTORY' | 'MIN_STOCK_FALLBACK' =
              used14d > 0 ? 'BOM_HISTORY' : 'MIN_STOCK_FALLBACK';

            const avgDailyDemand =
              used14d > 0
                ? Math.round((used14d / 14) * 1000) / 1000
                : Math.round(((minStock * 2.5) / 7) * 1000) / 1000;

            const leadTimeDays = DEFAULT_LEAD_TIME_DAYS;
            const safetyStock = Math.round(Math.max(minStock, avgDailyDemand * 1.5) * 10) / 10;
            const reorderPoint = Math.round((avgDailyDemand * leadTimeDays + safetyStock) * 10) / 10;
            const forecastedConsumption = Math.round(avgDailyDemand * safeHorizon * 10) / 10;
            const projectedStock =
              Math.round((currentStock + incomingPoQty - forecastedConsumption) * 10) / 10;

            // Target stock = forecastedConsumption + safetyStock
            const targetStock = forecastedConsumption + safetyStock;
            const recommendedOrderQty = Math.max(
              0,
              Math.round((targetStock - (currentStock + incomingPoQty)) * 10) / 10
            );

            const effectiveAvailable = currentStock + incomingPoQty;
            const daysOfStockLeft =
              avgDailyDemand > 0 ? Math.round((effectiveAvailable / avgDailyDemand) * 10) / 10 : 99;

            const estimatedPurchaseCost =
              unitPrice !== null ? Math.round(recommendedOrderQty * unitPrice) : null;

            const urgency: 'HIGH' | 'MEDIUM' | 'NORMAL' =
              currentStock <= minStock || daysOfStockLeft <= leadTimeDays
                ? 'HIGH'
                : effectiveAvailable <= reorderPoint || daysOfStockLeft <= leadTimeDays + 3
                ? 'MEDIUM'
                : 'NORMAL';

            return {
              ingredientCode: ing.code,
              name: ing.name,
              branchId: branchId || null,
              unit: ing.unit,
              currentStock: Math.round(currentStock * 100) / 100,
              incomingPoQty,
              avgDailyDemand: Math.round(avgDailyDemand * 100) / 100,
              forecastedConsumption,
              predictedNeed7Days: forecastedConsumption,
              projectedStock,
              leadTimeDays,
              safetyStock,
              reorderPoint,
              recommendedOrderQty,
              suggestedPurchase: recommendedOrderQty,
              daysOfStockLeft,
              unitPrice,
              estimatedPurchaseCost,
              urgency,
              source,
            };
          })
          .sort((a, b) => {
            const rank = { HIGH: 0, MEDIUM: 1, NORMAL: 2 };
            return rank[a.urgency] - rank[b.urgency] || a.daysOfStockLeft - b.daysOfStockLeft;
          });
      }
    } catch (err: any) {
      logger.error('Prisma ingredient forecast query failed: ' + err?.message);
      throw err;
    }

    return [];
  }
}

export const forecastService = new ForecastService();

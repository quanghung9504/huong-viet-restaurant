import React, { useState, useEffect, useMemo } from 'react';
import {
  TrendingUp,
  TrendingDown,
  Boxes,
  AlertTriangle,
  CheckCircle2,
  RefreshCw,
  Home,
  ChevronRight,
  Users,
  Calendar,
  Award,
  Activity,
  Building2,
} from 'lucide-react';
import {
  ComposedChart,
  Line,
  BarChart,
  Bar,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  ReferenceLine,
} from 'recharts';
import { api } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useDocumentTitle } from '../hooks/useDocumentTitle';
import { SYSTEM_SHORT_NAME } from '../utils/pageTitle';

const HORIZON_OPTIONS = [
  { days: 7, label: '7 ngày' },
  { days: 14, label: '14 ngày' },
  { days: 30, label: '30 ngày' },
];

export const AIForecastPage: React.FC = () => {
  const { user } = useAuth();
  const isSuperAdmin = user?.role === 'SUPER_ADMIN';
  const canViewRevenue = user?.role === 'SUPER_ADMIN' || user?.role === 'MANAGER';

  useDocumentTitle(
    `${canViewRevenue ? 'Dự báo' : 'Dự báo nguyên liệu'} | ${SYSTEM_SHORT_NAME}`,
    'Dự báo doanh thu và đề xuất nhập nguyên liệu.'
  );

  const [horizonDays, setHorizonDays] = useState<number>(7);
  const [selectedBranchId, setSelectedBranchId] = useState<string>('');
  const [branches, setBranches] = useState<any[]>([]);
  const [forecastData, setForecastData] = useState<any | null>(null);
  const [ingredientsForecast, setIngredientsForecast] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [recalculating, setRecalculating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (isSuperAdmin) {
      api.getBranches().then((res) => setBranches(res || [])).catch(() => {});
    }
  }, [isSuperAdmin]);

  const loadForecast = async (
    days = horizonDays,
    branchId = selectedBranchId,
    isManualRefresh = false
  ) => {
    try {
      if (isManualRefresh) setRecalculating(true);
      else setLoading(true);
      setError(null);

      const params: { days: number; branchId?: string } = { days };
      if (isSuperAdmin && branchId) params.branchId = branchId;

      if (canViewRevenue) {
        const [revData, ingData] = await Promise.all([
          api.getRevenueForecast(params),
          api.getIngredientForecast(params),
        ]);
        setForecastData(revData);
        setIngredientsForecast(ingData || []);
      } else {
        const ingData = await api.getIngredientForecast(params);
        setForecastData(null);
        setIngredientsForecast(ingData || []);
      }
    } catch (err: any) {
      console.error(err);
      const status = err?.status || err?.response?.status;
      if (status === 401 || status === 403) {
        setError('Không có quyền truy cập');
      } else {
        setError('Có lỗi xảy ra. Vui lòng thử lại.');
      }
    } finally {
      setLoading(false);
      setRecalculating(false);
    }
  };

  useEffect(() => {
    loadForecast(horizonDays, selectedBranchId, false);
  }, [horizonDays, selectedBranchId, canViewRevenue]);

  const combinedChartData = useMemo(() => {
    if (!forecastData) return [];
    const hist = (forecastData.historicalPoints || []).map((p: any) => ({
      date: p.date,
      actualRevenue: p.actualRevenue,
      predictedRevenue: null,
      lowerBound: null,
      upperBound: null,
    }));

    const future = (forecastData.forecastPoints || []).map((p: any) => ({
      date: p.date,
      actualRevenue: null,
      predictedRevenue: p.predictedRevenue,
      lowerBound: p.lowerBound,
      upperBound: p.upperBound,
    }));

    if (hist.length > 0 && future.length > 0) {
      hist[hist.length - 1] = {
        ...hist[hist.length - 1],
        predictedRevenue: hist[hist.length - 1].actualRevenue,
      };
    }
    return [...hist, ...future];
  }, [forecastData]);

  const splitDateLabel = useMemo(() => {
    const hist = forecastData?.historicalPoints || [];
    return hist.length > 0 ? hist[hist.length - 1].date : undefined;
  }, [forecastData]);

  if (loading && !forecastData && ingredientsForecast.length === 0) {
    return (
      <div className="min-h-screen bg-[#F7F7F7] flex items-center justify-center p-6">
        <div className="text-[13px] text-[#777777] flex items-center gap-2">
          <RefreshCw className="w-4 h-4 text-[#8F2635] animate-spin" />
          Đang tải...
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="min-h-screen bg-[#F7F7F7] flex items-center justify-center p-6">
        <div className="max-w-sm w-full bg-[#FFFFFF] border border-[#E5E5E5] rounded p-6 text-center space-y-3">
          <div className="text-sm font-semibold text-[#B91C1C]">Có lỗi xảy ra</div>
          <p className="text-[13px] text-[#777777]">{error}</p>
          <button
            type="button"
            onClick={() => loadForecast(horizonDays, selectedBranchId, true)}
            className="px-4 py-1.5 bg-[#8F2635] hover:bg-[#70202D] text-[#FFFFFF] rounded text-[13px] font-medium cursor-pointer"
          >
            Thử lại
          </button>
        </div>
      </div>
    );
  }

  const model = forecastData?.model;
  const forecastPoints = forecastData?.forecastPoints || [];
  const weekdayProfile = forecastData?.weekdayProfile || [];
  const summary = forecastData?.summary;
  const totalPredictedRevenue = forecastData?.totalPredictedRevenue || 0;

  const growthRate = summary?.growthRatePct ?? 0;
  const isPositiveGrowth = growthRate >= 0;

  const totalEstimatedPurchaseCost = ingredientsForecast.reduce(
    (acc, item) => acc + (typeof item.estimatedPurchaseCost === 'number' ? item.estimatedPurchaseCost : 0),
    0
  );

  const activeBranchName = isSuperAdmin
    ? selectedBranchId
      ? branches.find((b) => b.id === selectedBranchId)?.name || selectedBranchId
      : 'Toàn hệ thống'
    : user?.branch?.name || user?.branchId || 'Chi nhánh hiện tại';

  return (
    <div className="min-h-screen bg-[#F7F7F7] text-[#292929] space-y-4 text-sm">
      {/* Header & Filters */}
      <div className="bg-[#FFFFFF] border border-[#E5E5E5] rounded-lg p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-3 shadow-sm">
        <div className="flex items-center gap-3 flex-wrap">
          <div className="w-10 h-10 rounded-lg bg-[#8F2635]/10 text-[#8F2635] flex items-center justify-center shrink-0">
            <TrendingUp className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="text-[22px] sm:text-2xl font-semibold text-[#292929]">
                {canViewRevenue ? 'Dự báo Doanh thu, Khách hàng & Kho' : 'Dự báo nhu cầu nguyên liệu'}
              </h1>
              <span className="text-xs px-2.5 py-0.5 rounded bg-[#F7F7F7] border border-[#E5E5E5] text-[#292929] font-medium">
                {activeBranchName}
              </span>
            </div>
            <p className="text-xs text-[#777777] mt-0.5">
              Phân tích chuỗi thời gian thực tế, khoảng tin cậy và đề xuất nhập nguyên liệu theo định lượng.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="inline-flex rounded border border-[#E5E5E5] bg-[#F7F7F7] p-0.5 h-10 items-center">
            {HORIZON_OPTIONS.map((opt) => (
              <button
                key={opt.days}
                type="button"
                onClick={() => setHorizonDays(opt.days)}
                className={`h-8 px-3.5 text-sm rounded font-medium transition-colors ${
                  horizonDays === opt.days
                    ? 'bg-[#8F2635] text-[#FFFFFF]'
                    : 'text-[#5C4D40] hover:text-[#292929]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {isSuperAdmin && branches.length > 0 && (
            <div className="flex items-center gap-2 bg-[#FFFFFF] border border-[#E5E5E5] rounded px-3 h-10">
              <Building2 className="w-4 h-4 text-[#777777]" />
              <select
                value={selectedBranchId}
                onChange={(e) => setSelectedBranchId(e.target.value)}
                className="text-sm text-[#292929] bg-transparent focus:outline-none"
              >
                <option value="">Toàn hệ thống</option>
                {branches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
            </div>
          )}

          <button
            type="button"
            onClick={() => loadForecast(horizonDays, selectedBranchId, true)}
            disabled={recalculating}
            className="h-10 px-4 bg-[#FFFFFF] border border-[#E5E5E5] rounded text-sm font-medium text-[#292929] hover:bg-[#F7F7F7] flex items-center gap-2 transition-colors"
          >
            <RefreshCw className={`w-4 h-4 ${recalculating ? 'animate-spin' : ''}`} />
            {recalculating ? 'Đang tải...' : 'Cập nhật'}
          </button>
        </div>
      </div>

      {/* REVENUE FORECAST SECTION (SUPER_ADMIN & MANAGER) */}
      {canViewRevenue && forecastData && (
        <>
          {/* 4 KPI Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {/* KPI 1: Doanh thu dự báo */}
            <div className="rounded-xl border border-[#8F2635]/20 border-t-2 border-t-[#8F2635] bg-[#8F2635]/[0.04] p-5 shadow-sm">
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-semibold uppercase tracking-wider text-[#6B7280]">Doanh thu dự báo</span>
                {summary && (
                  <span
                    className={`inline-flex items-center gap-1 text-xs font-semibold px-2 py-0.5 rounded-full border ${
                      isPositiveGrowth
                        ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                        : 'bg-red-50 text-red-700 border-red-200'
                    }`}
                  >
                    {isPositiveGrowth ? <TrendingUp className="w-3.5 h-3.5" /> : <TrendingDown className="w-3.5 h-3.5" />}
                    {isPositiveGrowth ? '+' : ''}
                    {growthRate}%
                  </span>
                )}
              </div>
              <div className="text-[26px] font-bold font-mono text-[#8F2635] tabular-nums leading-tight">
                {Number(totalPredictedRevenue).toLocaleString('vi-VN')} đ
              </div>
            </div>

            {/* KPI 2: Khách dự kiến */}
            <div className="rounded-xl border border-blue-200 border-t-2 border-t-blue-600 bg-blue-50/55 p-5 shadow-sm">
              <span className="text-xs font-semibold uppercase tracking-wider text-[#6B7280] block mb-2">Khách dự kiến</span>
              <div className="text-[26px] font-bold font-mono text-blue-900 flex items-center gap-2.5 tabular-nums leading-tight">
                <span className="w-9 h-9 rounded-lg bg-blue-100 text-blue-700 flex items-center justify-center shrink-0">
                  <Users className="w-5 h-5" />
                </span>
                {Number(summary?.totalPredictedGuests || 0).toLocaleString('vi-VN')}
              </div>
              <div className="text-xs text-[#6B7280] mt-1.5">
                Chi tiêu TB:{' '}
                <strong className="font-mono text-[#263238]">
                  {Number(summary?.avgOrderValue || 0).toLocaleString('vi-VN')} đ
                </strong>
              </div>
            </div>

            {/* KPI 3: Ngày cao điểm */}
            <div className="rounded-xl border border-purple-200 border-t-2 border-t-purple-600 bg-purple-50/55 p-5 shadow-sm">
              <span className="text-xs font-semibold uppercase tracking-wider text-[#6B7280] block mb-2">Ngày cao điểm</span>
              <div className="text-base font-bold text-purple-900 flex items-center gap-2">
                <Calendar className="w-4 h-4 text-purple-700 shrink-0" />
                {summary?.peakDay ? `${summary.peakDay.weekday} · ${summary.peakDay.fullDate}` : 'Chưa có dữ liệu'}
              </div>
              <div className="text-sm font-mono text-[#8F2635] font-bold mt-1.5">
                {summary?.peakDay
                  ? `${Number(summary.peakDay.revenue).toLocaleString('vi-VN')} đ`
                  : '—'}
              </div>
            </div>

            {/* KPI 4: Độ chính xác */}
            <div className="rounded-xl border border-emerald-200 border-t-2 border-t-emerald-600 bg-emerald-50/55 p-5 shadow-sm">
              <span className="text-xs font-semibold uppercase tracking-wider text-[#6B7280] block mb-2">Độ chính xác</span>
              <div className="text-[26px] font-bold font-mono text-emerald-800 flex items-center gap-2.5 tabular-nums leading-tight">
                <span className="w-9 h-9 rounded-lg bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
                  <Award className="w-5 h-5" />
                </span>
                {model?.accuracyScore || 'Chưa đủ dữ liệu'}
              </div>
              {model?.backtestWindows > 0 && (
                <div className="text-xs text-[#6B7280] mt-1.5">
                  Cải thiện:{' '}
                  <strong className="font-mono text-emerald-700">
                    {model.improvementOverBaselinePct >= 0 ? '+' : ''}
                    {model.improvementOverBaselinePct}%
                  </strong>
                </div>
              )}
            </div>
          </div>

          {/* Giải thích ngắn gọn kết quả dự báo */}
          <div className="bg-white border border-[#E5E5E5] rounded-lg p-4 text-xs sm:text-sm text-[#292929] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <strong className="text-[#263B35]">Tóm tắt nhận định ({horizonDays} ngày tới): </strong>
              <span>
                Dự kiến phục vụ khoảng <strong>{Number(summary?.totalPredictedGuests || 0).toLocaleString('vi-VN')} lượt khách</strong>, tổng doanh thu ước đạt{' '}
                <strong className="text-[#8F2635]">{Number(totalPredictedRevenue).toLocaleString('vi-VN')} đ</strong>{' '}
                ({isPositiveGrowth ? `tăng ${growthRate}%` : `giảm ${Math.abs(growthRate)}%`} so với giai đoạn trước).
                {summary?.peakDay ? ` Cao điểm rơi vào ${summary.peakDay.weekday} (${summary.peakDay.fullDate}).` : ''}
                {ingredientsForecast.filter((i) => i.urgency === 'HIGH').length > 0 &&
                  ` Có ${ingredientsForecast.filter((i) => i.urgency === 'HIGH').length} nguyên liệu mức khẩn cấp cần nhập sớm.`}
              </span>
            </div>
          </div>

          {/* 2 Clean Charts */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            {/* Biểu đồ doanh thu */}
            <div className="lg:col-span-2 bg-[#FFFFFF] border border-[#E5E5E5] rounded p-5 shadow-none">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                <h2 className="text-base font-semibold text-[#292929] flex items-center gap-2">
                  <TrendingUp className="w-4 h-4 text-[#8F2635]" />
                  Doanh thu dự báo
                </h2>
                <div className="flex items-center gap-4 text-xs text-[#777777]">
                  <span className="flex items-center gap-1.5">
                    <span className="w-3 h-0.5 bg-[#263B35] inline-block" /> Doanh thu thực tế
                  </span>
                  <span className="flex items-center gap-1.5">
                    <span className="w-3 h-0.5 bg-[#8F2635] inline-block" /> Doanh thu dự báo
                  </span>
                  <span className="flex items-center gap-1.5">
                    <span className="w-3 h-0.5 bg-[#B8B8B8] inline-block border-t border-dashed" /> Khoảng dự báo
                  </span>
                </div>
              </div>

              {forecastPoints.length === 0 ? (
                <div className="py-12 text-center text-[#777777]">
                  <AlertTriangle className="w-7 h-7 mx-auto text-[#D97706] mb-2" />
                  <p className="text-sm font-medium text-[#292929]">Chưa đủ dữ liệu</p>
                </div>
              ) : (
                <div className="h-80 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <ComposedChart data={combinedChartData} margin={{ top: 10, right: 12, left: 0, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E5E5E5" />
                      <XAxis dataKey="date" stroke="#777777" fontSize={12} tickLine={false} />
                      <YAxis
                        stroke="#777777"
                        fontSize={12}
                        tickLine={false}
                        tickFormatter={(val) => `${(val / 1000000).toFixed(0)} tr`}
                      />
                      <Tooltip
                        formatter={(value: any, name: string) => [
                          `${Number(value).toLocaleString('vi-VN')} đ`,
                          name === 'actualRevenue'
                            ? 'Doanh thu thực tế'
                            : name === 'predictedRevenue'
                            ? 'Doanh thu dự báo'
                            : name === 'upperBound'
                            ? 'Khoảng dự báo (cao)'
                            : 'Khoảng dự báo (thấp)',
                        ]}
                      />
                      {splitDateLabel && (
                        <ReferenceLine
                          x={splitDateLabel}
                          stroke="#8F2635"
                          strokeDasharray="3 3"
                          label={{ value: 'Hôm nay', position: 'top', fill: '#8F2635', fontSize: 12 }}
                        />
                      )}
                      <Line
                        type="monotone"
                        dataKey="actualRevenue"
                        stroke="#263B35"
                        strokeWidth={2}
                        dot={{ r: 2.5, fill: '#263B35' }}
                        connectNulls={false}
                      />
                      <Line
                        type="monotone"
                        dataKey="upperBound"
                        stroke="#B8B8B8"
                        strokeDasharray="4 4"
                        dot={false}
                        connectNulls={false}
                      />
                      <Line
                        type="monotone"
                        dataKey="predictedRevenue"
                        stroke="#8F2635"
                        strokeWidth={2}
                        dot={{ r: 2.5, fill: '#8F2635' }}
                        connectNulls={false}
                      />
                      <Line
                        type="monotone"
                        dataKey="lowerBound"
                        stroke="#B8B8B8"
                        strokeDasharray="4 4"
                        dot={false}
                        connectNulls={false}
                      />
                    </ComposedChart>
                  </ResponsiveContainer>
                </div>
              )}
            </div>

            {/* Biểu đồ theo thứ */}
            <div className="bg-[#FFFFFF] border border-[#E5E5E5] rounded p-5 shadow-none">
              <h2 className="text-base font-semibold text-[#292929] mb-3 flex items-center gap-2">
                <Activity className="w-4 h-4 text-[#8F2635]" />
                Xu hướng theo thứ
              </h2>
              {weekdayProfile.length === 0 ? (
                <div className="py-12 text-center text-sm text-[#777777]">Chưa có dữ liệu</div>
              ) : (
                <div className="h-80 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={weekdayProfile} margin={{ top: 8, right: 8, left: -8, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E5E5E5" />
                      <XAxis dataKey="weekday" stroke="#777777" fontSize={12} tickLine={false} />
                      <YAxis
                        stroke="#777777"
                        fontSize={12}
                        tickLine={false}
                        tickFormatter={(v) => `${(v / 1000000).toFixed(0)} tr`}
                      />
                      <Tooltip
                        formatter={(val: any, name: string) =>
                          name === 'avgRevenue'
                            ? [`${Number(val).toLocaleString('vi-VN')} đ`, 'Doanh thu']
                            : [`${val} khách`, 'Lượt khách']
                        }
                      />
                      <Bar dataKey="avgRevenue" radius={[4, 4, 0, 0]}>
                        {weekdayProfile.map((entry: any, idx: number) => (
                          <Cell key={idx} fill={entry.isWeekend ? '#8F2635' : '#263B35'} />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </div>
          </div>

          {/* Bảng dự báo */}
          {forecastPoints.length > 0 && (
            <div className="bg-[#FFFFFF] border border-[#E5E5E5] rounded p-5 shadow-none">
              <h2 className="text-base font-semibold text-[#292929] mb-3 flex items-center gap-2">
                <Calendar className="w-4 h-4 text-[#8F2635]" />
                Bảng dự báo
              </h2>
              <div className="overflow-x-auto max-h-80 overflow-y-auto rounded-lg border border-[#E5E5E5]">
                <table className="w-full text-left text-sm border-collapse hv-table">
                  <thead className="hv-table-head hv-table-sticky">
                    <tr>
                      <th className="py-3 px-3.5 font-semibold">Ngày</th>
                      <th className="py-3 px-3.5 font-semibold">Thứ</th>
                      <th className="py-3 px-3.5 font-semibold text-right">Doanh thu</th>
                      <th className="py-3 px-3.5 font-semibold text-right">Khách</th>
                      <th className="py-3 px-3.5 font-semibold text-center">Mức dự báo</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E5E5E5]">
                    {forecastPoints.map((pt: any) => {
                      const isPeak = summary?.peakDay?.fullDate === pt.fullDate;
                      return (
                        <tr key={pt.isoDate || pt.date} className="hover:bg-[#F7F7F7]/60">
                          <td className="py-3 px-3.5 font-mono text-[#292929]">
                            {pt.fullDate || pt.date}
                            {isPeak && (
                              <span className="ml-2 text-xs px-1.5 py-0.5 rounded bg-[#8F2635]/10 text-[#8F2635] font-sans font-medium">
                                Cao điểm
                              </span>
                            )}
                          </td>
                          <td className="py-3 px-3.5 text-[#5C4D40]">{pt.weekday}</td>
                          <td className="py-3 px-3.5 text-right font-mono font-semibold text-[#8F2635]">
                            {Number(pt.predictedRevenue).toLocaleString('vi-VN')} đ
                          </td>
                          <td className="py-3 px-3.5 text-right font-mono text-[#292929]">
                            {pt.predictedGuests}
                          </td>
                          <td className="py-3 px-3.5 text-center">
                            <span
                              className={`px-2 py-0.5 rounded text-xs font-medium ${
                                pt.confidenceLevel === 'HIGH'
                                  ? 'bg-[#1E6F43]/10 text-[#1E6F43]'
                                  : pt.confidenceLevel === 'MEDIUM'
                                  ? 'bg-[#D97706]/10 text-[#D97706]'
                                  : 'bg-[#F7F7F7] text-[#777777] border border-[#E5E5E5]'
                              }`}
                            >
                              {pt.confidenceLevel === 'HIGH'
                                ? 'Cao'
                                : pt.confidenceLevel === 'MEDIUM'
                                ? 'Trung bình'
                                : 'Thấp'}
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </>
      )}

      {/* Bảng nguyên liệu & Đề xuất nhập hàng */}
      <div className="bg-[#FFFFFF] border border-[#E5E5E5] rounded p-5 shadow-none">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <h2 className="text-base font-semibold text-[#292929] flex items-center gap-2">
            <Boxes className="w-4 h-4 text-[#8F2635]" />
            Đề xuất nhập hàng
          </h2>
          <div className="text-sm text-[#777777]">
            Chi phí dự kiến:{' '}
            <strong className="font-mono text-[#8F2635]">
              {totalEstimatedPurchaseCost.toLocaleString('vi-VN')} đ
            </strong>
          </div>
        </div>

        <div className="overflow-x-auto rounded-lg border border-[#E5E5E5]">
          <table className="w-full text-left text-sm border-collapse hv-table">
            <thead className="hv-table-head">
              <tr>
                <th className="py-3 px-3.5 font-semibold">Nguyên liệu</th>
                <th className="py-3 px-3.5 font-semibold text-right">Tồn kho</th>
                <th className="py-3 px-3.5 font-semibold text-right">Tiêu hao</th>
                <th className="py-3 px-3.5 font-semibold text-right">Số ngày còn</th>
                <th className="py-3 px-3.5 font-semibold text-right">SL cần nhập</th>
                <th className="py-3 px-3.5 font-semibold text-right">Chi phí</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E5E5E5]">
              {ingredientsForecast.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-6 text-center text-[#777777]">
                    Chưa có dữ liệu
                  </td>
                </tr>
              ) : (
                ingredientsForecast.map((item) => {
                  const orderQty = item.recommendedOrderQty ?? item.suggestedPurchase ?? 0;
                  return (
                    <tr key={item.ingredientCode} className="hover:bg-[#F7F7F7]/60">
                      <td className="py-2.5 px-3">
                        <div className="flex items-center gap-2">
                          <span className="font-medium text-[#292929]">{item.name}</span>
                          {item.urgency === 'HIGH' ? (
                            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-[#B91C1C]/10 text-[#B91C1C] text-[11px] font-medium">
                              <AlertTriangle className="w-3 h-3" /> Cao
                            </span>
                          ) : item.urgency === 'MEDIUM' ? (
                            <span className="px-1.5 py-0.5 rounded bg-[#D97706]/10 text-[#D97706] text-[11px] font-medium">
                              Trung bình
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-[#1E6F43]/10 text-[#1E6F43] text-[11px] font-medium">
                              <CheckCircle2 className="w-3 h-3" /> Thấp
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono">
                        {item.currentStock} {item.unit}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono text-[#292929]">
                        {item.forecastedConsumption ?? item.predictedNeed7Days} {item.unit}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono">
                        <span
                          className={
                            item.daysOfStockLeft <= item.leadTimeDays
                              ? 'text-[#B91C1C] font-semibold'
                              : item.daysOfStockLeft <= item.leadTimeDays + 3
                              ? 'text-[#D97706] font-semibold'
                              : 'text-[#1E6F43]'
                          }
                        >
                          {item.daysOfStockLeft} ngày
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono font-semibold text-[#8F2635]">
                        {orderQty > 0 ? `+${orderQty} ${item.unit}` : '0'}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono text-[#5C4D40]">
                        {item.estimatedPurchaseCost !== null && item.estimatedPurchaseCost !== undefined
                          ? `${Number(item.estimatedPurchaseCost).toLocaleString('vi-VN')} đ`
                          : 'Chưa có giá'}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

import React, { useState, useEffect, useMemo } from 'react';
import { Link } from 'react-router-dom';
import {
  TrendingUp,
  DollarSign,
  ShoppingBag,
  Users,
  CalendarCheck,
  FileSpreadsheet,
  Building2,
  ShieldCheck,
  Sparkles,
  Receipt,
} from 'lucide-react';
import {
  AreaChart,
  Area,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from 'recharts';
import { api } from '../services/api';
import { useAuth } from '../context/AuthContext';

export const AdminDashboardPage: React.FC = () => {
  const { user } = useAuth();
  const [data, setData] = useState<any | null>(null);
  const [branches, setBranches] = useState<any[]>([]);
  const [branchComparison, setBranchComparison] = useState<
    Array<{ id: string; name: string; revenue: number; orders: number; invoices: number }>
  >([]);
  const [selectedBranchId, setSelectedBranchId] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [chartGranularity, setChartGranularity] = useState<'day' | 'month' | 'year'>('day');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [exportError, setExportError] = useState<string | null>(null);

  useEffect(() => {
    if (user?.role === 'SUPER_ADMIN') {
      api.getBranches().then((b) => setBranches(b || [])).catch(() => {});
    }
  }, [user?.role]);

  const loadSummary = () => {
    if (startDate && endDate && startDate > endDate) {
      setError('Ngày bắt đầu phải trước hoặc bằng ngày kết thúc.');
      return;
    }
    setLoading(true);
    setError(null);
    api
      .getDashboardSummary({
        branchId: user?.role === 'SUPER_ADMIN' && selectedBranchId ? selectedBranchId : undefined,
        startDate: startDate || undefined,
        endDate: endDate || undefined,
      })
      .then((res) => setData(res))
      .catch((err: any) => {
        console.error(err);
        setError(err?.message || 'Không thể tải dữ liệu báo cáo quản trị.');
      })
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    loadSummary();
  }, [selectedBranchId, startDate, endDate]);

  // Load real per-branch comparison when SUPER_ADMIN views all branches
  useEffect(() => {
    if (user?.role !== 'SUPER_ADMIN' || selectedBranchId || branches.length < 2) {
      setBranchComparison([]);
      return;
    }
    let cancelled = false;
    Promise.all(
      branches.map(async (b) => {
        try {
          const res = await api.getDashboardSummary({
            branchId: b.id,
            startDate: startDate || undefined,
            endDate: endDate || undefined,
          });
          const branchHistory: any[] = res?.revenueHistory || [];
          const branchInvoices =
            res?.summary?.paidInvoicesCount ??
            branchHistory.reduce((s: number, r: any) => s + Number(r.orders || 0), 0);
          return {
            id: b.id,
            name: b.name || b.code,
            revenue: Number(res?.summary?.totalRevenue || 0),
            orders: Number(res?.summary?.orderCount || 0),
            invoices: Number(branchInvoices || 0),
          };
        } catch {
          return {
            id: b.id,
            name: b.name || b.code,
            revenue: 0,
            orders: 0,
            invoices: 0,
          };
        }
      })
    ).then((rows) => {
      if (!cancelled) setBranchComparison(rows);
    });
    return () => {
      cancelled = true;
    };
  }, [user?.role, selectedBranchId, branches, startDate, endDate]);

  const handleExportCSV = async () => {
    try {
      setExportError(null);
      const blob = await api.exportReportCsv({
        branchId: user?.role === 'SUPER_ADMIN' && selectedBranchId ? selectedBranchId : undefined,
        startDate: startDate || undefined,
        endDate: endDate || undefined,
      });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `huongviet-report-${new Date().toISOString().slice(0, 10)}.csv`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
    } catch (err: any) {
      setExportError(err?.message || 'Không thể xuất tệp CSV. Vui lòng thử lại.');
    }
  };

  const summary = data?.summary;
  const revenueHistory: any[] = data?.revenueHistory || [];
  const topItems: any[] = data?.topItems || [];

  const totalGuestsFromHistory = useMemo(
    () => revenueHistory.reduce((sum, r) => sum + Number(r.guests || 0), 0),
    [revenueHistory]
  );

  const totalPaidInvoices = useMemo(
    () =>
      summary?.paidInvoicesCount ??
      revenueHistory.reduce((sum, r) => sum + Number(r.orders || 0), 0),
    [summary, revenueHistory]
  );

  // Aggregate real revenueHistory points by Day / Month / Year
  const aggregatedChartData = useMemo(() => {
    if (chartGranularity === 'day') {
      return revenueHistory.map((r) => ({
        label: r.date,
        revenue: Number(r.revenue || 0),
        orders: Number(r.orders || 0),
        guests: Number(r.guests || 0),
      }));
    }
    const fallbackYear = (endDate || startDate || '').slice(0, 4) || String(new Date().getFullYear());
    const grouped: Record<string, { key: string; label: string; revenue: number; orders: number; guests: number }> = {};
    revenueHistory.forEach((r) => {
      let fullKey = r.fullKey || '';
      if (!fullKey && typeof r.date === 'string' && r.date.includes('/')) {
        const [dd, mm] = r.date.split('/');
        if (dd && mm) fullKey = `${fallbackYear}-${mm.padStart(2, '0')}-${dd.padStart(2, '0')}`;
      }
      const key = chartGranularity === 'month' ? fullKey.slice(0, 7) : fullKey.slice(0, 4);
      if (!key) return;
      const label =
        chartGranularity === 'month' && key.includes('-')
          ? `${key.split('-')[1]}/${key.split('-')[0]}`
          : key;
      if (!grouped[key]) {
        grouped[key] = { key, label, revenue: 0, orders: 0, guests: 0 };
      }
      grouped[key].revenue += Number(r.revenue || 0);
      grouped[key].orders += Number(r.orders || 0);
      grouped[key].guests += Number(r.guests || 0);
    });
    return Object.values(grouped).sort((a, b) => a.key.localeCompare(b.key));
  }, [revenueHistory, chartGranularity, startDate, endDate]);

  if (loading) {
    return (
      <div className="min-h-screen bg-[#F7F7F7] flex items-center justify-center p-6 text-sm text-[#777777]">
        Đang tải dữ liệu báo cáo quản trị...
      </div>
    );
  }

  if (error || !summary) {
    return (
      <div className="min-h-screen bg-[#F7F7F7] flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-[#FFFFFF] border border-[#E5E5E5] rounded-lg p-6 text-center space-y-3 shadow-sm">
          <div className="text-sm font-semibold text-red-700">Không thể tải dữ liệu báo cáo</div>
          <p className="text-xs text-[#777777]">{error || 'Máy chủ không phản hồi dữ liệu thống kê.'}</p>
          <button
            type="button"
            onClick={loadSummary}
            className="btn-rms-primary px-4 py-2 rounded-md text-xs font-semibold cursor-pointer"
          >
            Thử tải lại
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F7F7F7] space-y-4 font-sans text-[#292929]">
      {exportError && (
        <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-xs text-red-700 flex items-center justify-between">
          <span>{exportError}</span>
          <button type="button" onClick={() => setExportError(null)} className="underline ml-2">
            Đóng
          </button>
        </div>
      )}

      {/* 1. Header Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-[#FFFFFF] p-5 rounded-lg border border-[#E5E5E5] shadow-sm">
        <div>
          <p className="text-xs text-[#777777] mb-1">
            Xin chào, <strong className="text-[#292929]">{user?.fullName || user?.email || 'Quản lý'}</strong>
          </p>
          <div className="flex items-center gap-2.5 flex-wrap">
            <TrendingUp className="w-5 h-5 text-[#8F2635]" />
            <h1 className="text-[22px] sm:text-2xl font-semibold text-[#292929] tracking-tight">
              Báo cáo Doanh thu & Vận hành
            </h1>
            <span className="text-xs px-2.5 py-0.5 rounded bg-[#F7F7F7] text-[#777777] border border-[#E5E5E5] font-mono">
              {user?.branch?.name || (user?.branchId ? `Chi nhánh: ${user.branchId}` : 'Toàn hệ thống')}
            </span>
          </div>
        </div>

        {/* Action Controls & Filters */}
        <div className="flex flex-wrap items-center gap-2.5">
          {user?.role === 'SUPER_ADMIN' && (
            <select
              value={selectedBranchId}
              onChange={(e) => setSelectedBranchId(e.target.value)}
              className="h-10 px-3 bg-[#FFFFFF] border border-[#E5E5E5] text-[#292929] rounded-md text-xs font-medium focus:outline-none focus:border-[#8F2635]"
            >
              <option value="">Toàn chuỗi chi nhánh</option>
              {branches.map((b: any) => (
                <option key={b.id} value={b.id}>{b.name}</option>
              ))}
            </select>
          )}
          <input
            type="date"
            value={startDate}
            onChange={(e) => setStartDate(e.target.value)}
            title="Từ ngày"
            className="h-10 px-2.5 bg-[#FFFFFF] border border-[#E5E5E5] text-[#292929] rounded-md text-xs focus:outline-none focus:border-[#8F2635]"
          />
          <input
            type="date"
            value={endDate}
            onChange={(e) => setEndDate(e.target.value)}
            title="Đến ngày"
            className="h-10 px-2.5 bg-[#FFFFFF] border border-[#E5E5E5] text-[#292929] rounded-md text-xs focus:outline-none focus:border-[#8F2635]"
          />
          {user?.role === 'SUPER_ADMIN' && (
            <Link
              to="/super-admin"
              className="btn-rms-secondary h-10 px-4 rounded-md text-sm font-medium flex items-center gap-2"
            >
              <ShieldCheck className="w-4 h-4 text-[#8F2635]" />
              <span>Quản trị hệ thống</span>
            </Link>
          )}

          <Link
            to="/admin/forecast"
            className="btn-rms-secondary h-10 px-4 text-[#8F2635] rounded-md text-sm font-medium flex items-center gap-2"
          >
            <Sparkles className="w-4 h-4" />
            <span>Dự báo</span>
          </Link>

          <button
            onClick={handleExportCSV}
            className="btn-rms-primary h-10 px-4 rounded-md text-sm font-medium flex items-center gap-2 cursor-pointer"
          >
            <FileSpreadsheet className="w-4 h-4" />
            <span>Xuất CSV</span>
          </button>
        </div>
      </div>

      {/* 2. Primary KPI Cards (5 chỉ số cốt lõi) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
        <div className="rounded-xl border border-[#8F2635]/20 border-t-2 border-t-[#8F2635] bg-[#8F2635]/[0.04] p-4 shadow-sm flex flex-col justify-between gap-1.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold uppercase tracking-wide text-[#6B7280]">Tổng doanh thu</span>
            <div className="w-9 h-9 rounded-xl bg-[#8F2635]/10 text-[#8F2635] border border-[#8F2635]/20 flex items-center justify-center shrink-0">
              <DollarSign className="w-4 h-4" />
            </div>
          </div>
          <div className="text-lg xl:text-xl 2xl:text-2xl font-bold font-mono text-[#8F2635] tabular-nums whitespace-nowrap">
            {Number(summary.totalRevenue).toLocaleString('vi-VN')} đ
          </div>
          <div className="text-xs text-[#6B7280]">
            Hóa đơn đã thanh toán{(summary.refundedCount || 0) > 0 ? ` • Hoàn: ${summary.refundedCount}` : ''}
          </div>
        </div>

        <div className="rounded-xl border border-emerald-200 border-t-2 border-t-emerald-600 bg-emerald-50/55 p-4 shadow-sm flex flex-col justify-between gap-1.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold uppercase tracking-wide text-[#6B7280]">Tổng hóa đơn</span>
            <div className="w-9 h-9 rounded-xl bg-emerald-100 text-emerald-700 border border-emerald-200 flex items-center justify-center shrink-0">
              <Receipt className="w-4 h-4" />
            </div>
          </div>
          <div className="text-lg xl:text-xl 2xl:text-2xl font-bold font-mono text-emerald-800 tabular-nums">
            {totalPaidInvoices} HĐ
          </div>
          <div className="text-xs text-[#6B7280] truncate">
            TB: <strong>{Number(summary.avgOrderValue || 0).toLocaleString('vi-VN')} đ</strong>/HĐ
          </div>
        </div>

        <div className="rounded-xl border border-[#263B35]/20 border-t-2 border-t-[#263B35] bg-[#263B35]/[0.04] p-4 shadow-sm flex flex-col justify-between gap-1.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold uppercase tracking-wide text-[#6B7280]">Tổng đơn hàng</span>
            <div className="w-9 h-9 rounded-xl bg-[#263B35]/10 text-[#263B35] border border-[#263B35]/20 flex items-center justify-center shrink-0">
              <ShoppingBag className="w-4 h-4" />
            </div>
          </div>
          <div className="text-lg xl:text-xl 2xl:text-2xl font-bold font-mono text-[#263B35] tabular-nums">
            {summary.orderCount} đơn
          </div>
          <div className="text-xs text-[#6B7280]">
            Phục vụ tại bàn
          </div>
        </div>

        <div className="rounded-xl border border-amber-200 border-t-2 border-t-amber-600 bg-amber-50/60 p-4 shadow-sm flex flex-col justify-between gap-1.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold uppercase tracking-wide text-[#6B7280]">Lượt khách & Đặt bàn</span>
            <div className="w-9 h-9 rounded-xl bg-amber-100 text-amber-700 border border-amber-200 flex items-center justify-center shrink-0">
              <CalendarCheck className="w-4 h-4" />
            </div>
          </div>
          <div className="text-lg xl:text-xl 2xl:text-2xl font-bold font-mono text-amber-900 tabular-nums">
            {totalGuestsFromHistory} khách
          </div>
          <div className="text-xs text-[#6B7280]">
            Đặt bàn: <strong>{summary.reservationCount} lượt</strong> (Hủy: {summary.cancellationRate}%)
          </div>
        </div>

        <div className="rounded-xl border border-blue-200 border-t-2 border-t-blue-600 bg-blue-50/55 p-4 shadow-sm flex flex-col justify-between gap-1.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold uppercase tracking-wide text-[#6B7280]">Công suất bàn</span>
            <div className="w-9 h-9 rounded-xl bg-blue-100 text-blue-700 border border-blue-200 flex items-center justify-center shrink-0">
              <Users className="w-4 h-4" />
            </div>
          </div>
          <div className="text-lg xl:text-xl 2xl:text-2xl font-bold font-mono text-blue-900 tabular-nums">
            {summary.tableOccupancyRate}%
          </div>
          <div className="text-xs text-[#6B7280]">
            Tỷ lệ bàn đang dùng
          </div>
        </div>
      </div>

      {/* 3. Charts & Top Items */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* Revenue Chart with Day / Month / Year selector */}
        <div className="lg:col-span-2 bg-[#FFFFFF] p-5 rounded-lg border border-[#E5E5E5] shadow-sm space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#E5E5E5]">
            <div>
              <h2 className="text-base font-semibold text-[#292929]">
                Biểu đồ Doanh thu Thực tế
              </h2>
              <span className="text-xs text-[#777777]">Đơn vị: VNĐ (Từ hóa đơn đã thanh toán)</span>
            </div>

            <div className="flex items-center gap-1 bg-[#F7F7F7] p-1 rounded-md border border-[#E5E5E5]">
              {[
                { key: 'day', label: 'Theo ngày' },
                { key: 'month', label: 'Theo tháng' },
                { key: 'year', label: 'Theo năm' },
              ].map((g) => (
                <button
                  key={g.key}
                  type="button"
                  onClick={() => setChartGranularity(g.key as any)}
                  className={`px-3 py-1 rounded text-xs font-medium cursor-pointer transition-colors ${
                    chartGranularity === g.key
                      ? 'bg-[#8F2635] text-white'
                      : 'text-[#777777] hover:text-[#292929]'
                  }`}
                >
                  {g.label}
                </button>
              ))}
            </div>
          </div>

          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={aggregatedChartData} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E5E5E5" />
                <XAxis dataKey="label" stroke="#777777" fontSize={12} tickLine={false} />
                <YAxis
                  stroke="#777777"
                  fontSize={12}
                  tickLine={false}
                  tickFormatter={(val) =>
                    val >= 1000000 ? `${(val / 1000000).toFixed(1)}M` : `${Math.round(val / 1000)}k`
                  }
                />
                <Tooltip
                  formatter={(value: any) => [
                    `${Number(value).toLocaleString('vi-VN')} đ`,
                    'Doanh thu',
                  ]}
                />
                <Area
                  type="monotone"
                  dataKey="revenue"
                  stroke="#8F2635"
                  strokeWidth={2}
                  fill="#8F2635"
                  fillOpacity={0.12}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Top Selling Dishes */}
        <div className="bg-[#FFFFFF] p-5 rounded-lg border border-[#E5E5E5] shadow-sm space-y-3">
          <div className="flex items-center justify-between pb-3 border-b border-[#E5E5E5]">
            <h2 className="text-base font-semibold text-[#292929]">
              Top Món Ăn Bán Chạy
            </h2>
            <span className="text-xs text-[#777777]">Doanh số</span>
          </div>

          <div className="divide-y divide-[#E5E5E5]">
            {topItems.length === 0 ? (
              <div className="py-10 text-center text-xs text-[#777777]">
                Chưa có dữ liệu món bán chạy trong khoảng thời gian đã chọn.
              </div>
            ) : (
              topItems.map((item: any, idx: number) => (
                <div key={idx} className="py-3 flex items-center justify-between text-sm">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="w-6 h-6 rounded bg-[#F7F7F7] border border-[#E5E5E5] text-[#292929] font-bold font-mono flex items-center justify-center text-xs shrink-0">
                      {idx + 1}
                    </span>
                    <div className="min-w-0">
                      <span className="font-semibold text-[#292929] block truncate">
                        {item.name}
                      </span>
                      <span className="text-xs text-[#777777]">
                        Đã bán: <strong>{item.sold}</strong> suất
                      </span>
                    </div>
                  </div>
                  <span className="font-mono font-bold text-[#8F2635] shrink-0">
                    {Number(item.revenue).toLocaleString('vi-VN')} đ
                  </span>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* 4. So sánh doanh thu giữa các chi nhánh (SUPER_ADMIN khi xem toàn hệ thống) */}
      {branchComparison.length > 1 && (
        <div className="bg-[#FFFFFF] p-5 rounded-lg border border-[#E5E5E5] shadow-sm space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-[#E5E5E5]">
            <div className="flex items-center gap-2">
              <Building2 className="w-4 h-4 text-[#263B35]" />
              <h2 className="text-base font-semibold text-[#292929]">
                So sánh doanh thu giữa các chi nhánh
              </h2>
            </div>
            <span className="text-xs text-[#777777]">{branchComparison.length} chi nhánh</span>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-center">
            <div className="h-56 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={branchComparison} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E5E5E5" />
                  <XAxis dataKey="name" stroke="#777777" fontSize={12} tickLine={false} />
                  <YAxis
                    stroke="#777777"
                    fontSize={11}
                    tickLine={false}
                    tickFormatter={(v) => `${(v / 1000000).toFixed(1)}M`}
                  />
                  <Tooltip
                    formatter={(val: any) => [`${Number(val).toLocaleString('vi-VN')} đ`, 'Doanh thu']}
                  />
                  <Bar dataKey="revenue" fill="#263B35" radius={[4, 4, 0, 0]} maxBarSize={56} />
                </BarChart>
              </ResponsiveContainer>
            </div>

            <div className="overflow-x-auto border border-[#E5E5E5] rounded-lg">
              <table className="w-full text-left text-sm border-collapse hv-table">
                <thead className="hv-table-head">
                  <tr>
                    <th className="py-2.5 px-3.5">Chi nhánh</th>
                    <th className="py-2.5 px-3.5 text-center">Hóa đơn</th>
                    <th className="py-2.5 px-3.5 text-center">Đơn hàng</th>
                    <th className="py-2.5 px-3.5 text-right">Doanh thu</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E5E5E5]">
                  {branchComparison.map((b) => (
                    <tr key={b.id} className="hover:bg-[#F7F7F7]">
                      <td className="py-2.5 px-3.5 font-medium text-[#292929]">{b.name}</td>
                      <td className="py-2.5 px-3.5 text-center font-mono">{b.invoices}</td>
                      <td className="py-2.5 px-3.5 text-center font-mono">{b.orders}</td>
                      <td className="py-2.5 px-3.5 text-right font-mono font-bold text-[#8F2635]">
                        {b.revenue.toLocaleString('vi-VN')} đ
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* 5. Bảng thống kê chi tiết theo thời gian */}
      <div className="bg-[#FFFFFF] rounded-lg border border-[#E5E5E5] shadow-sm overflow-hidden">
        <div className="p-4 border-b border-[#E5E5E5] flex items-center justify-between">
          <h2 className="text-base font-semibold text-[#292929]">
            Bảng thống kê doanh thu chi tiết
          </h2>
          <span className="text-xs text-[#777777]">{aggregatedChartData.length} mốc thời gian</span>
        </div>
        <div className="overflow-x-auto max-h-72 overflow-y-auto">
          <table className="w-full text-left text-sm border-collapse hv-table">
            <thead className="hv-table-head hv-table-sticky">
              <tr>
                <th className="py-2.5 px-4">Thời gian</th>
                <th className="py-2.5 px-4 text-right">Số hóa đơn</th>
                <th className="py-2.5 px-4 text-right">Lượt khách</th>
                <th className="py-2.5 px-4 text-right">Doanh thu</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E5E5E5]">
              {aggregatedChartData.length === 0 ? (
                <tr>
                  <td colSpan={4} className="py-8 text-center text-xs text-[#777777]">
                    Chưa có dữ liệu thống kê trong khoảng thời gian đã chọn.
                  </td>
                </tr>
              ) : (
                aggregatedChartData.map((row, idx) => (
                  <tr key={idx} className="hover:bg-[#F7F7F7]">
                    <td className="py-2.5 px-4 font-mono text-[#292929]">{row.label}</td>
                    <td className="py-2.5 px-4 text-right font-mono">{row.orders}</td>
                    <td className="py-2.5 px-4 text-right font-mono">{row.guests}</td>
                    <td className="py-2.5 px-4 text-right font-mono font-bold text-[#8F2635]">
                      {row.revenue.toLocaleString('vi-VN')} đ
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

export default AdminDashboardPage;

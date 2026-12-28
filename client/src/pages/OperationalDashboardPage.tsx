import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  LineChart,
  Line,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from 'recharts';
import {
  DollarSign,
  Receipt,
  ShoppingBag,
  Users,
  UtensilsCrossed,
  Percent,
  CalendarCheck,
  AlertTriangle,
  RefreshCw,
  ChefHat,
  Clock,
  CheckCircle2,
  Boxes,
  Radio,
} from 'lucide-react';
import { api } from '../services/api';
import { getSocket, joinRoom } from '../services/socket';
import { useAuth } from '../context/AuthContext';
import { PageHeader } from '../components/common/PageHeader';
import { StatCard } from '../components/common/StatCard';
import { BranchSelector } from '../components/common/BranchSelector';
import {
  DateRangePicker,
  DatePreset,
  getPresetDateRange,
} from '../components/common/DateRangePicker';
import { LoadingSkeleton } from '../components/common/LoadingSkeleton';
import { ErrorState } from '../components/common/ErrorState';
import { EmptyState } from '../components/common/EmptyState';
import { useDocumentTitle } from '../hooks/useDocumentTitle';
import { SYSTEM_SHORT_NAME } from '../utils/pageTitle';
import { createDebouncedRealtimeController } from '../utils/realtimeDebounce';

const PIE_COLORS = ['#15803D', '#8F2635', '#D97706', '#6B7280', '#263B35'];
const METHOD_COLORS = ['#263B35', '#8F2635', '#2563EB', '#D97706', '#15803D'];

export const OperationalDashboardPage: React.FC = () => {
  useDocumentTitle(`Dashboard vận hành tổng hợp | ${SYSTEM_SHORT_NAME}`);
  const { user } = useAuth();
  const isSuperAdmin = user?.role === 'SUPER_ADMIN';

  const initialRange = getPresetDateRange('7d');
  const [branches, setBranches] = useState<any[]>([]);
  const [selectedBranchId, setSelectedBranchId] = useState<string>(
    isSuperAdmin ? '' : user?.branchId || ''
  );
  const [startDate, setStartDate] = useState(initialRange.startDate);
  const [endDate, setEndDate] = useState(initialRange.endDate);
  const [preset, setPreset] = useState<DatePreset>('7d');

  const [data, setData] = useState<any>(null);
  const [branchComparison, setBranchComparison] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');
  const [lastUpdatedAt, setLastUpdatedAt] = useState<string>('');

  const isMountedRef = useRef(true);
  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    api.getBranches().then((res) => setBranches(res || [])).catch(() => {});
  }, []);

  const fetchOverview = useCallback(
    async (silent = false) => {
      try {
        if (!silent) setLoading(true);
        setErrorMsg('');
        const targetBranch = isSuperAdmin ? selectedBranchId || undefined : undefined;
        const res = await api.getOperationalOverview({
          branchId: targetBranch,
          startDate: startDate || undefined,
          endDate: endDate || undefined,
        });
        if (!isMountedRef.current) return;
        setData(res);
        setLastUpdatedAt(
          new Date().toLocaleTimeString('vi-VN', {
            timeZone: 'Asia/Ho_Chi_Minh',
            hour: '2-digit',
            minute: '2-digit',
            second: '2-digit',
          })
        );
      } catch (err: any) {
        if (!isMountedRef.current) return;
        setErrorMsg(err?.message || 'Không thể tải dữ liệu vận hành từ máy chủ');
        setData(null);
      } finally {
        if (!silent && isMountedRef.current) setLoading(false);
      }
    },
    [isSuperAdmin, selectedBranchId, startDate, endDate]
  );

  useEffect(() => {
    fetchOverview(false);
  }, [fetchOverview]);

  // Super Admin per-branch comparison when viewing all branches
  useEffect(() => {
    if (!isSuperAdmin || selectedBranchId || branches.length < 2) {
      setBranchComparison([]);
      return;
    }
    let cancelled = false;
    Promise.all(
      branches.map(async (b) => {
        try {
          const res = await api.getOperationalOverview({
            branchId: b.id,
            startDate: startDate || undefined,
            endDate: endDate || undefined,
          });
          return {
            id: b.id,
            name: b.name || b.code,
            revenue: Number(res?.summary?.totalRevenue || 0),
            invoices: Number(res?.summary?.paidInvoicesCount || 0),
            orders: Number(res?.summary?.orderCount || 0),
            occupancy: Number(res?.summary?.tableOccupancyRate || 0),
          };
        } catch {
          return {
            id: b.id,
            name: b.name || b.code,
            revenue: 0,
            invoices: 0,
            orders: 0,
            occupancy: 0,
          };
        }
      })
    ).then((rows) => {
      if (!cancelled) setBranchComparison(rows);
    });
    return () => {
      cancelled = true;
    };
  }, [isSuperAdmin, selectedBranchId, branches, startDate, endDate]);

  // Socket.IO realtime refresh subscription (branch-scoped, debounced 700ms for high-frequency events)
  useEffect(() => {
    const socket = getSocket();
    const effectiveBranch = isSuperAdmin ? selectedBranchId : user?.branchId;
    if (effectiveBranch) {
      joinRoom(`room_admin_${effectiveBranch}`);
    } else if (isSuperAdmin) {
      joinRoom('room_admin');
    }

    const coordinator = createDebouncedRealtimeController(() => fetchOverview(true), 700);
    const scheduleDebouncedRefresh = () => coordinator.scheduleDebounced();
    const handleImmediateFinancialEvent = () => coordinator.triggerImmediate();

    socket.on('table:status_changed', scheduleDebouncedRefresh);
    socket.on('kitchen:new_item', scheduleDebouncedRefresh);
    socket.on('kitchen:item_updated', scheduleDebouncedRefresh);
    socket.on('inventory:updated', scheduleDebouncedRefresh);
    socket.on('session:table_transferred', scheduleDebouncedRefresh);
    socket.on('payment:completed', handleImmediateFinancialEvent);
    socket.on('notification:request_bill', handleImmediateFinancialEvent);

    return () => {
      coordinator.dispose();
      socket.off('table:status_changed', scheduleDebouncedRefresh);
      socket.off('kitchen:new_item', scheduleDebouncedRefresh);
      socket.off('kitchen:item_updated', scheduleDebouncedRefresh);
      socket.off('inventory:updated', scheduleDebouncedRefresh);
      socket.off('session:table_transferred', scheduleDebouncedRefresh);
      socket.off('payment:completed', handleImmediateFinancialEvent);
      socket.off('notification:request_bill', handleImmediateFinancialEvent);
    };
  }, [isSuperAdmin, selectedBranchId, user?.branchId, fetchOverview]);

  const summary = data?.summary;
  const realtime = data?.realtime;
  const charts = data?.charts;

  return (
    <div className="space-y-5 animate-page-enter">
      <PageHeader
        title="Dashboard vận hành tổng hợp"
        subtitle={
          isSuperAdmin
            ? 'Giám sát doanh thu, bếp, sơ đồ bàn, thanh toán và tồn kho toàn hệ thống theo thời gian thực.'
            : 'Theo dõi hiệu quả vận hành chi nhánh được phân quyền theo thời gian thực.'
        }
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {lastUpdatedAt && (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs font-medium">
                <Radio className="w-3.5 h-3.5 animate-pulse" />
                <span>Realtime • {lastUpdatedAt}</span>
              </span>
            )}
            <button
              type="button"
              onClick={() => fetchOverview(false)}
              className="btn-rms-secondary h-10 px-3.5 rounded-md text-xs font-medium inline-flex items-center gap-1.5"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>Làm mới</span>
            </button>
          </div>
        }
      />

      {/* Filter Bar */}
      <div className="bg-white rounded-xl border border-[#E5E7EB] p-4 flex flex-wrap items-center justify-between gap-3 shadow-sm">
        <DateRangePicker
          startDate={startDate}
          endDate={endDate}
          activePreset={preset}
          onRangeChange={(s, e, p) => {
            setStartDate(s);
            setEndDate(e);
            setPreset(p);
          }}
        />

        {branches.length > 0 && (
          <BranchSelector
            branches={branches}
            value={isSuperAdmin ? selectedBranchId : user?.branchId || ''}
            onChange={(val) => setSelectedBranchId(val)}
            includeAll={isSuperAdmin}
            disabled={!isSuperAdmin}
          />
        )}
      </div>

      {errorMsg ? (
        <ErrorState message={errorMsg} onRetry={() => fetchOverview(false)} />
      ) : loading || !data ? (
        <LoadingSkeleton rows={6} />
      ) : (
        <>
          {/* 1. 8 KPI Tổng Quan */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <StatCard
              label="Doanh thu (PAID)"
              value={`${Number(summary.totalRevenue || 0).toLocaleString('vi-VN')} đ`}
              icon={DollarSign}
              variant="brand"
              subtitle="Hóa đơn đã thanh toán hợp lệ"
            />
            <StatCard
              label="Tổng hóa đơn"
              value={`${summary.paidInvoicesCount ?? 0} HĐ`}
              icon={Receipt}
              variant="emerald"
              subtitle={`TB ${Number(summary.avgOrderValue || 0).toLocaleString('vi-VN')} đ/HĐ`}
            />
            <StatCard
              label="Tổng đơn hàng"
              value={`${summary.orderCount ?? 0} đơn`}
              icon={ShoppingBag}
              variant="stone"
              subtitle="Đơn gọi món hợp lệ"
            />
            <StatCard
              label="Số khách phục vụ"
              value={`${summary.guestsServed ?? 0} khách`}
              icon={Users}
              variant="blue"
              subtitle="Từ hóa đơn đã thanh toán"
            />
            <StatCard
              label="Bàn đang sử dụng"
              value={`${summary.occupiedTablesCount ?? 0} / ${summary.totalTablesCount ?? 0}`}
              icon={UtensilsCrossed}
              variant="amber"
              subtitle="Bàn đang phục vụ hiện tại"
            />
            <StatCard
              label="Tỷ lệ lấp đầy bàn"
              value={`${summary.tableOccupancyRate ?? 0}%`}
              icon={Percent}
              variant="stone"
              subtitle="Mật độ sử dụng bàn"
            />
            <StatCard
              label="Số lượt đặt bàn"
              value={`${summary.reservationCount ?? 0} lượt`}
              icon={CalendarCheck}
              variant="blue"
              subtitle={`Tỷ lệ hủy: ${summary.cancellationRate ?? 0}%`}
            />
            <StatCard
              label="Nguyên liệu sắp hết"
              value={`${summary.lowStockCount ?? 0} loại`}
              icon={AlertTriangle}
              variant={(summary.lowStockCount || 0) > 0 ? 'red' : 'emerald'}
              subtitle="Sắp hết hoặc hết hàng tại kho"
            />
          </div>

          {/* 2. Khu vực Vận Hành Realtime */}
          <div className="bg-white rounded-xl border border-[#E5E7EB] p-5 shadow-sm">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h2 className="text-[18px] font-semibold text-[#263238]">
                  Trạng thái vận hành trực tiếp (Realtime)
                </h2>
                <p className="text-xs text-[#6B7280] mt-0.5">
                  Tự động đồng bộ khi có thay đổi từ Lễ tân, Bồi bàn, Bếp KDS, Thu ngân và Kho.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-3">
              <div className="p-3 rounded-lg border border-emerald-200 bg-emerald-50/70">
                <span className="text-[11px] font-medium text-emerald-700 block">Bàn trống</span>
                <strong className="text-xl font-bold font-mono text-emerald-800">
                  {realtime.tables.AVAILABLE}
                </strong>
              </div>
              <div className="p-3 rounded-lg border border-amber-200 bg-amber-50/70">
                <span className="text-[11px] font-medium text-amber-700 block">Bàn đã đặt</span>
                <strong className="text-xl font-bold font-mono text-amber-800">
                  {realtime.tables.RESERVED}
                </strong>
              </div>
              <div className="p-3 rounded-lg border border-red-200 bg-red-50/70">
                <span className="text-[11px] font-medium text-[#8F2635] block">Đang phục vụ</span>
                <strong className="text-xl font-bold font-mono text-[#8F2635]">
                  {realtime.tables.OCCUPIED}
                </strong>
              </div>
              <div className="p-3 rounded-lg border border-[#E5E7EB] bg-[#F7F7F7]">
                <span className="text-[11px] font-medium text-[#6B7280] flex items-center gap-1">
                  <Clock className="w-3 h-3" /> Chờ bếp
                </span>
                <strong className="text-xl font-bold font-mono text-[#263238]">
                  {realtime.kds.PENDING}
                </strong>
              </div>
              <div className="p-3 rounded-lg border border-orange-200 bg-orange-50/70">
                <span className="text-[11px] font-medium text-orange-700 flex items-center gap-1">
                  <ChefHat className="w-3 h-3" /> Đang nấu
                </span>
                <strong className="text-xl font-bold font-mono text-orange-800">
                  {realtime.kds.COOKING}
                </strong>
              </div>
              <div className="p-3 rounded-lg border border-emerald-200 bg-emerald-50/70">
                <span className="text-[11px] font-medium text-emerald-700 flex items-center gap-1">
                  <CheckCircle2 className="w-3 h-3" /> Sẵn sàng
                </span>
                <strong className="text-xl font-bold font-mono text-emerald-800">
                  {realtime.kds.READY}
                </strong>
              </div>
              <div className="p-3 rounded-lg border border-blue-200 bg-blue-50/70">
                <span className="text-[11px] font-medium text-blue-700 block">Chờ thanh toán</span>
                <strong className="text-xl font-bold font-mono text-blue-800">
                  {realtime.billing.pendingInvoices + realtime.billing.paymentPendingSessions}
                </strong>
              </div>
              <div className="p-3 rounded-lg border border-red-200 bg-red-50/70">
                <span className="text-[11px] font-medium text-red-700 flex items-center gap-1">
                  <Boxes className="w-3 h-3" /> Cảnh báo kho
                </span>
                <strong className="text-xl font-bold font-mono text-red-700">
                  {realtime.inventoryAlerts.totalAlerts}
                </strong>
              </div>
            </div>
          </div>

          {/* 3. Hàng Biểu đồ 1: Doanh thu & Số lượng đơn hàng theo thời gian */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="bg-white rounded-xl border border-[#E5E7EB] p-5 shadow-sm">
              <h3 className="text-[17px] font-semibold text-[#263238] mb-3">
                Doanh thu theo thời gian (VND)
              </h3>
              {charts.revenueSeries?.length > 0 ? (
                <div className="h-64">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={charts.revenueSeries}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" />
                      <XAxis dataKey="date" tick={{ fontSize: 12, fill: '#6B7280' }} />
                      <YAxis
                        tick={{ fontSize: 11, fill: '#6B7280' }}
                        tickFormatter={(v) => `${Math.round(v / 1000)}k`}
                      />
                      <Tooltip
                        formatter={(val: any) => `${Number(val).toLocaleString('vi-VN')} đ`}
                      />
                      <Bar dataKey="revenue" name="Doanh thu" fill="#8F2635" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              ) : (
                <EmptyState title="Chưa có dữ liệu doanh thu" description="Không có hóa đơn PAID trong khoảng thời gian đã chọn." />
              )}
            </div>

            <div className="bg-white rounded-xl border border-[#E5E7EB] p-5 shadow-sm">
              <h3 className="text-[17px] font-semibold text-[#263238] mb-3">
                Số lượng đơn & Lượt phục vụ theo ngày
              </h3>
              {charts.revenueSeries?.length > 0 ? (
                <div className="h-64">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={charts.revenueSeries}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" />
                      <XAxis dataKey="date" tick={{ fontSize: 12, fill: '#6B7280' }} />
                      <YAxis tick={{ fontSize: 11, fill: '#6B7280' }} />
                      <Tooltip />
                      <Line
                        type="monotone"
                        dataKey="orders"
                        name="Số hóa đơn"
                        stroke="#263B35"
                        strokeWidth={2.5}
                      />
                      <Line
                        type="monotone"
                        dataKey="guests"
                        name="Số khách"
                        stroke="#D97706"
                        strokeWidth={2}
                      />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              ) : (
                <EmptyState title="Chưa có dữ liệu đơn hàng" />
              )}
            </div>
          </div>

          {/* 4. Hàng Biểu đồ 2: Tình trạng bàn, Phương thức thanh toán, Món bán chạy & Biến động kho */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {/* Tình trạng bàn */}
            <div className="bg-white rounded-xl border border-[#E5E7EB] p-5 shadow-sm">
              <h3 className="text-[17px] font-semibold text-[#263238] mb-3">Tình trạng bàn</h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-center">
                <div className="h-52">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={charts.tableStatusDistribution.filter((d: any) => d.count > 0)}
                        dataKey="count"
                        nameKey="label"
                        cx="50%"
                        cy="50%"
                        outerRadius={75}
                      >
                        {charts.tableStatusDistribution.map((_: any, idx: number) => (
                          <Cell key={idx} fill={PIE_COLORS[idx % PIE_COLORS.length]} />
                        ))}
                      </Pie>
                      <Tooltip />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
                <div className="space-y-2 text-xs">
                  {charts.tableStatusDistribution.map((t: any, idx: number) => (
                    <div
                      key={t.status}
                      className="flex items-center justify-between px-3 py-1.5 rounded bg-[#F7F7F7]"
                    >
                      <span className="flex items-center gap-2 font-medium text-[#263238]">
                        <span
                          className="w-2.5 h-2.5 rounded-full"
                          style={{ backgroundColor: PIE_COLORS[idx % PIE_COLORS.length] }}
                        />
                        {t.label}
                      </span>
                      <strong className="font-mono text-[#263238]">{t.count} bàn</strong>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Phân bố phương thức thanh toán */}
            <div className="bg-white rounded-xl border border-[#E5E7EB] p-5 shadow-sm">
              <h3 className="text-[17px] font-semibold text-[#263238] mb-3">
                Phân bố phương thức thanh toán
              </h3>
              {charts.paymentMethodDistribution?.length > 0 ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-center">
                  <div className="h-52">
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie
                          data={charts.paymentMethodDistribution}
                          dataKey="amount"
                          nameKey="label"
                          cx="50%"
                          cy="50%"
                          outerRadius={75}
                        >
                          {charts.paymentMethodDistribution.map((_: any, idx: number) => (
                            <Cell key={idx} fill={METHOD_COLORS[idx % METHOD_COLORS.length]} />
                          ))}
                        </Pie>
                        <Tooltip
                          formatter={(val: any) => `${Number(val).toLocaleString('vi-VN')} đ`}
                        />
                      </PieChart>
                    </ResponsiveContainer>
                  </div>
                  <div className="space-y-2 text-xs">
                    {charts.paymentMethodDistribution.map((m: any, idx: number) => (
                      <div
                        key={m.method}
                        className="flex items-center justify-between px-3 py-1.5 rounded bg-[#F7F7F7]"
                      >
                        <span className="flex items-center gap-2 font-medium text-[#263238]">
                          <span
                            className="w-2.5 h-2.5 rounded-full"
                            style={{ backgroundColor: METHOD_COLORS[idx % METHOD_COLORS.length] }}
                          />
                          {m.label} ({m.count})
                        </span>
                        <strong className="font-mono text-[#8F2635]">
                          {Number(m.amount).toLocaleString('vi-VN')} đ
                        </strong>
                      </div>
                    ))}
                  </div>
                </div>
              ) : (
                <EmptyState
                  title="Chưa có giao dịch thanh toán"
                  description="Chưa có thanh toán thành công trong khoảng thời gian đã chọn."
                />
              )}
            </div>

            {/* Món ăn bán chạy */}
            <div className="bg-white rounded-xl border border-[#E5E7EB] p-5 shadow-sm">
              <h3 className="text-[17px] font-semibold text-[#263238] mb-3">
                Top món ăn bán chạy
              </h3>
              {charts.topItems?.length > 0 ? (
                <div className="h-56">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={charts.topItems} layout="vertical" margin={{ left: 20 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" />
                      <XAxis type="number" tick={{ fontSize: 11, fill: '#6B7280' }} />
                      <YAxis
                        type="category"
                        dataKey="name"
                        width={120}
                        tick={{ fontSize: 11, fill: '#263238' }}
                      />
                      <Tooltip />
                      <Bar dataKey="sold" name="Số lượng bán" fill="#263B35" radius={[0, 4, 4, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              ) : (
                <EmptyState title="Chưa có dữ liệu món bán chạy" />
              )}
            </div>

            {/* Biến động tồn kho */}
            <div className="bg-white rounded-xl border border-[#E5E7EB] p-5 shadow-sm">
              <h3 className="text-[17px] font-semibold text-[#263238] mb-3">
                Biến động tồn kho theo phân loại
              </h3>
              {charts.inventoryMovementSummary?.length > 0 ? (
                <div className="h-56">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={charts.inventoryMovementSummary}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" />
                      <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#6B7280' }} />
                      <YAxis tick={{ fontSize: 11, fill: '#6B7280' }} />
                      <Tooltip />
                      <Bar dataKey="count" name="Số lượt biến động" fill="#D97706" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              ) : (
                <EmptyState title="Chưa có biến động kho trong kỳ" />
              )}
            </div>
          </div>

          {/* 5. So sánh chi nhánh cho SUPER_ADMIN */}
          {isSuperAdmin && !selectedBranchId && branchComparison.length > 0 && (
            <div className="bg-white rounded-xl border border-[#E5E7EB] p-5 shadow-sm">
              <h3 className="text-[17px] font-semibold text-[#263238] mb-3">
                So sánh hiệu quả vận hành giữa các chi nhánh
              </h3>
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-sm">
                  <thead>
                    <tr className="border-b border-[#E5E7EB] bg-[#F7F7F7] text-xs font-semibold text-[#6B7280] uppercase">
                      <th className="py-2.5 px-3">Chi nhánh</th>
                      <th className="py-2.5 px-3 text-right">Doanh thu (PAID)</th>
                      <th className="py-2.5 px-3 text-right">Số hóa đơn</th>
                      <th className="py-2.5 px-3 text-right">Số đơn hàng</th>
                      <th className="py-2.5 px-3 text-right">Lấp đầy bàn</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E5E7EB]">
                    {branchComparison.map((b) => (
                      <tr key={b.id} className="hover:bg-[#F7F7F7]/60">
                        <td className="py-2.5 px-3 font-medium text-[#263238]">{b.name}</td>
                        <td className="py-2.5 px-3 text-right font-mono font-semibold text-[#8F2635]">
                          {Number(b.revenue).toLocaleString('vi-VN')} đ
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono">{b.invoices}</td>
                        <td className="py-2.5 px-3 text-right font-mono">{b.orders}</td>
                        <td className="py-2.5 px-3 text-right font-mono">{b.occupancy}%</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
};

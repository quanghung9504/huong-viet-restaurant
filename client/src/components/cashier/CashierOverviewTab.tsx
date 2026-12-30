import React, { useMemo, useState } from 'react';
import {
  DollarSign,
  Clock,
  Banknote,
  ArrowRight,
  CreditCard,
  Building2,
  CheckCircle2,
  BarChart3,
  Receipt,
} from 'lucide-react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from 'recharts';

interface CashierOverviewTabProps {
  invoices: any[];
  tables: any[];
  pendingPaymentTables: any[];
  loading: boolean;
  onNavigateTab: (tabKey: string) => void;
  onOpenCheckout: (tableCode: string) => void;
  onSelectInvoice: (invoice: any) => void;
  branchName?: string;
}

const isSandboxInvoice = (inv: any): boolean => {
  const payments: any[] = Array.isArray(inv?.payments) ? inv.payments : [];
  if (payments.length === 0) return false;
  const completed = payments.filter((p) => p.status === 'SUCCESS' || p.status === 'REFUNDED');
  const targets = completed.length > 0 ? completed : payments;
  return targets.some(
    (p) =>
      p?.gatewayResponse?.isSandbox === true ||
      String(p?.gatewayResponse?.gatewayMode || '').toLowerCase() === 'sandbox'
  );
};

export const CashierOverviewTab: React.FC<CashierOverviewTabProps> = ({
  invoices,
  tables,
  pendingPaymentTables,
  loading,
  onNavigateTab,
  onOpenCheckout,
  onSelectInvoice,
  branchName = 'Chi nhánh Quận 1',
}) => {
  const [tableFilter, setTableFilter] = useState<'ALL' | 'ACTIONABLE' | 'PENDING'>('ALL');

  // Lọc các hóa đơn trong ngày hôm nay
  const todayStr = new Date().toISOString().slice(0, 10);
  const todayInvoices = useMemo(() => {
    return invoices.filter((inv) => {
      const invDate = (inv.paidAt || inv.createdAt || '').slice(0, 10);
      return invDate === todayStr || !inv.paidAt;
    });
  }, [invoices, todayStr]);

  // Các hóa đơn đã thanh toán thành công trong ca/ngày (LOẠI TRỪ giao dịch thử nghiệm Sandbox khỏi doanh thu thật)
  const paidInvoices = useMemo(() => {
    return todayInvoices.filter((inv) => inv.status === 'PAID' && !isSandboxInvoice(inv));
  }, [todayInvoices]);

  const sandboxTodayInvoices = useMemo(() => {
    return todayInvoices.filter((inv) => inv.status === 'PAID' && isSandboxInvoice(inv));
  }, [todayInvoices]);

  const sandboxTodayAmount = useMemo(() => {
    return sandboxTodayInvoices.reduce((sum, inv) => sum + Number(inv.finalAmount || 0), 0);
  }, [sandboxTodayInvoices]);

  // Doanh thu ca hôm nay
  const totalRevenue = useMemo(() => {
    return paidInvoices.reduce((sum, inv) => sum + Number(inv.finalAmount || 0), 0);
  }, [paidInvoices]);

  // Phân loại doanh thu theo phương thức
  const cashRevenue = useMemo(() => {
    return paidInvoices
      .filter((inv) => inv.paymentMethod === 'CASH')
      .reduce((sum, inv) => sum + Number(inv.finalAmount || 0), 0);
  }, [paidInvoices]);

  const cardRevenue = useMemo(() => {
    return paidInvoices
      .filter((inv) => inv.paymentMethod === 'CREDIT_CARD')
      .reduce((sum, inv) => sum + Number(inv.finalAmount || 0), 0);
  }, [paidInvoices]);

  const onlineRevenue = useMemo(() => {
    return paidInvoices
      .filter((inv) => ['VNPAY', 'MOMO', 'BANK_TRANSFER'].includes(inv.paymentMethod))
      .reduce((sum, inv) => sum + Number(inv.finalAmount || 0), 0);
  }, [paidInvoices]);

  // Biểu đồ doanh thu theo ngày từ dữ liệu hóa đơn PAID thực tế (loại trừ Sandbox, không tạo dữ liệu giả)
  const revenueByDayChart = useMemo(() => {
    const grouped: Record<string, { dateKey: string; label: string; revenue: number; count: number }> = {};
    invoices
      .filter((inv) => inv.status === 'PAID' && !isSandboxInvoice(inv))
      .forEach((inv) => {
        const rawDate = inv.paidAt || inv.createdAt;
        if (!rawDate) return;
        const d = new Date(rawDate);
        if (Number.isNaN(d.getTime())) return;
        const key = d.toISOString().slice(0, 10);
        const label = d.toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit' });
        if (!grouped[key]) {
          grouped[key] = { dateKey: key, label, revenue: 0, count: 0 };
        }
        grouped[key].revenue += Number(inv.finalAmount || 0);
        grouped[key].count += 1;
      });

    return Object.values(grouped)
      .sort((a, b) => a.dateKey.localeCompare(b.dateKey))
      .slice(-7);
  }, [invoices]);

  // Bàn đang phục vụ (có khách)
  const occupiedTables = useMemo(() => {
    return tables.filter((t) => t.status === 'OCCUPIED');
  }, [tables]);

  // Lọc danh sách bàn hiển thị trên sơ đồ tính tiền
  const displayedTables = useMemo(() => {
    if (tableFilter === 'PENDING') {
      return tables.filter(
        (t) => t.serviceSessions && t.serviceSessions.some((s: any) => s.status === 'PAYMENT_PENDING')
      );
    }
    if (tableFilter === 'ACTIONABLE') {
      return tables.filter(
        (t) =>
          t.status === 'OCCUPIED' ||
          (t.serviceSessions && t.serviceSessions.some((s: any) => s.status === 'PAYMENT_PENDING'))
      );
    }
    return tables;
  }, [tables, tableFilter]);

  // 8 hóa đơn gần nhất
  const recentInvoices = useMemo(() => {
    return [...invoices]
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
      .slice(0, 8);
  }, [invoices]);

  const getMethodLabel = (method?: string) => {
    switch (method) {
      case 'CASH':
        return 'Tiền mặt';
      case 'CREDIT_CARD':
        return 'Thẻ POS';
      case 'BANK_TRANSFER':
        return 'Chuyển khoản';
      case 'VNPAY':
        return 'VNPay';
      case 'MOMO':
        return 'MoMo';
      default:
        return method || '—';
    }
  };

  return (
    <div className="space-y-4">
      {/* 1. Header chi nhánh & trạng thái ca */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 bg-[#FFFFFF] rounded-lg border border-[#E5E5E5] shadow-sm">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-lg bg-[#263B35]/10 text-[#263B35] flex items-center justify-center shrink-0">
            <Building2 className="w-4 h-4" />
          </div>
          <div>
            <div className="text-xs text-[#777777]">Địa điểm làm việc & Ca hiện tại</div>
            <div className="text-sm font-semibold text-[#292929]">{branchName} — Quầy Thu Ngân POS</div>
          </div>
        </div>
        <div className="flex items-center gap-2.5 text-xs flex-wrap">
          <span className="px-2.5 py-1 rounded-md bg-emerald-50 text-emerald-800 font-semibold border border-emerald-200 inline-flex items-center gap-1.5">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-600" />
            Két tiền: Đang mở ca
          </span>
          <span className="text-[#777777] font-medium">
            {new Date().toLocaleDateString('vi-VN', {
              weekday: 'long',
              day: '2-digit',
              month: '2-digit',
              year: 'numeric',
            })}
          </span>
        </div>
      </div>

      {/* 2. Hàng chỉ số KPI doanh thu & phương thức thanh toán */}
      <div className="grid grid-cols-2 md:grid-cols-3 2xl:grid-cols-6 gap-3.5">
        <div
          onClick={() => onNavigateTab('invoices')}
          className="rounded-xl border border-[#8F2635]/20 border-t-2 border-t-[#8F2635] bg-[#8F2635]/[0.04] p-4 shadow-sm hover:shadow-md transition-all cursor-pointer"
        >
          <div className="flex items-center justify-between gap-2 text-[#6B7280] mb-1.5">
            <span className="text-xs font-semibold uppercase tracking-wide">Doanh thu ca</span>
            <span className="w-7 h-7 rounded-lg bg-[#8F2635]/10 text-[#8F2635] flex items-center justify-center shrink-0">
              <DollarSign className="w-4 h-4" />
            </span>
          </div>
          <div className="text-xl font-bold font-mono text-[#8F2635] tabular-nums">
            {loading ? '...' : `${totalRevenue.toLocaleString('vi-VN')} đ`}
          </div>
          <div className="text-xs text-[#6B7280] mt-1.5 flex items-center justify-between">
            <span>Hóa đơn đã thu</span>
            <ArrowRight className="w-3.5 h-3.5 text-[#8F2635]" />
          </div>
        </div>

        <div
          onClick={() => onNavigateTab('invoices')}
          className="rounded-xl border border-emerald-200 border-t-2 border-t-emerald-600 bg-emerald-50/55 p-4 shadow-sm hover:shadow-md transition-all cursor-pointer"
        >
          <div className="flex items-center justify-between gap-2 text-[#6B7280] mb-1.5">
            <span className="text-xs font-semibold uppercase tracking-wide">Đã thanh toán</span>
            <span className="w-7 h-7 rounded-lg bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
              <CheckCircle2 className="w-4 h-4" />
            </span>
          </div>
          <div className="text-xl font-bold font-mono text-emerald-800 tabular-nums">
            {loading ? '...' : `${paidInvoices.length} HĐ`}
          </div>
          <div className="text-xs text-[#6B7280] mt-1.5 flex items-center justify-between">
            <span>Giao dịch thành công</span>
            <ArrowRight className="w-3.5 h-3.5 text-emerald-700" />
          </div>
        </div>

        <div
          onClick={() => onNavigateTab('requests')}
          className="rounded-xl border border-amber-200 border-t-2 border-t-amber-600 bg-amber-50/60 p-4 shadow-sm hover:shadow-md transition-all cursor-pointer"
        >
          <div className="flex items-center justify-between gap-2 text-amber-800 mb-1.5">
            <span className="text-xs font-semibold uppercase tracking-wide">Chờ thanh toán</span>
            <span className="w-7 h-7 rounded-lg bg-amber-100 text-amber-700 flex items-center justify-center shrink-0">
              <Clock className="w-4 h-4" />
            </span>
          </div>
          <div className="text-xl font-bold font-mono text-amber-800 tabular-nums">
            {loading ? '...' : `${pendingPaymentTables.length} bàn`}
          </div>
          <div className="text-xs text-[#6B7280] mt-1.5 flex items-center justify-between">
            <span>Bàn yêu cầu tính tiền</span>
            <ArrowRight className="w-3.5 h-3.5 text-amber-700" />
          </div>
        </div>

        <div
          onClick={() => onNavigateTab('shifts')}
          className="rounded-xl border border-[#263B35]/20 border-t-2 border-t-[#263B35] bg-[#263B35]/[0.04] p-4 shadow-sm hover:shadow-md transition-all cursor-pointer"
        >
          <div className="flex items-center justify-between gap-2 text-[#6B7280] mb-1.5">
            <span className="text-xs font-semibold uppercase tracking-wide">Tiền mặt</span>
            <span className="w-7 h-7 rounded-lg bg-[#263B35]/10 text-[#263B35] flex items-center justify-center shrink-0">
              <Banknote className="w-4 h-4" />
            </span>
          </div>
          <div className="text-xl font-bold font-mono text-[#263B35] tabular-nums">
            {loading ? '...' : `${cashRevenue.toLocaleString('vi-VN')} đ`}
          </div>
          <div className="text-xs text-[#6B7280] mt-1.5 flex items-center justify-between">
            <span>Thu tại quầy</span>
            <ArrowRight className="w-3.5 h-3.5 text-[#263B35]" />
          </div>
        </div>

        <div
          onClick={() => onNavigateTab('shifts')}
          className="rounded-xl border border-blue-200 border-t-2 border-t-blue-600 bg-blue-50/55 p-4 shadow-sm hover:shadow-md transition-all cursor-pointer"
        >
          <div className="flex items-center justify-between gap-2 text-[#6B7280] mb-1.5">
            <span className="text-xs font-semibold uppercase tracking-wide">Thẻ ngân hàng</span>
            <span className="w-7 h-7 rounded-lg bg-blue-100 text-blue-700 flex items-center justify-center shrink-0">
              <CreditCard className="w-4 h-4" />
            </span>
          </div>
          <div className="text-xl font-bold font-mono text-blue-900 tabular-nums">
            {loading ? '...' : `${cardRevenue.toLocaleString('vi-VN')} đ`}
          </div>
          <div className="text-xs text-[#6B7280] mt-1.5 flex items-center justify-between">
            <span>Thanh toán qua thẻ</span>
            <ArrowRight className="w-3.5 h-3.5 text-blue-700" />
          </div>
        </div>

        <div
          onClick={() => onNavigateTab('shifts')}
          className="rounded-xl border border-purple-200 border-t-2 border-t-purple-600 bg-purple-50/55 p-4 shadow-sm hover:shadow-md transition-all cursor-pointer"
        >
          <div className="flex items-center justify-between gap-2 text-[#6B7280] mb-1.5">
            <span className="text-xs font-semibold uppercase tracking-wide">CK / VNPay</span>
            <span className="w-7 h-7 rounded-lg bg-purple-100 text-purple-700 flex items-center justify-center shrink-0">
              <CreditCard className="w-4 h-4" />
            </span>
          </div>
          <div className="text-xl font-bold font-mono text-purple-900 tabular-nums">
            {loading ? '...' : `${onlineRevenue.toLocaleString('vi-VN')} đ`}
          </div>
          <div className="text-xs text-[#777777] mt-1.5 flex items-center justify-between">
            <span>Chuyển khoản & QR thật</span>
            <ArrowRight className="w-3.5 h-3.5 text-[#777777]" />
          </div>
        </div>
      </div>

      {sandboxTodayInvoices.length > 0 && (
        <div className="p-3 bg-amber-50 border border-amber-200 rounded-lg text-xs text-amber-900 flex flex-wrap items-center justify-between gap-2">
          <span>
            <strong>Loại trừ giao dịch thử nghiệm VNPay Sandbox:</strong> {sandboxTodayInvoices.length} hóa đơn thử nghiệm (
            {sandboxTodayAmount.toLocaleString('vi-VN')} đ) không được cộng vào doanh thu thật.
          </span>
        </div>
      )}

      {/* 3. Khối hàng đợi bàn có yêu cầu thanh toán gấp */}
      {pendingPaymentTables.length > 0 && (
        <div className="p-4 bg-amber-50 border border-amber-200 rounded-lg">
          <div className="flex items-center justify-between mb-2.5">
            <div className="flex items-center gap-2">
              <Clock className="w-4 h-4 text-amber-700" />
              <span className="text-xs font-bold text-[#292929] uppercase tracking-wider">
                Yêu cầu thanh toán đang chờ xử lý ({pendingPaymentTables.length} bàn)
              </span>
            </div>
            <button
              onClick={() => onNavigateTab('requests')}
              className="text-xs text-[#8F2635] font-semibold hover:underline cursor-pointer"
            >
              Xem tất cả yêu cầu
            </button>
          </div>
          <div className="flex flex-wrap gap-2">
            {pendingPaymentTables.map((tbl) => (
              <button
                key={tbl.id}
                onClick={() => onOpenCheckout(tbl.code)}
                className="btn-rms-primary px-3.5 py-2 rounded-md text-xs font-semibold flex items-center gap-2 cursor-pointer"
              >
                <span className="font-mono font-bold">Bàn {tbl.code}</span>
                <span className="px-1.5 py-0.5 bg-white/20 text-white rounded text-[11px]">
                  Tính tiền ngay →
                </span>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* 4. Biểu đồ doanh thu theo ngày + Sơ đồ bàn cần thanh toán */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* Sơ đồ bàn phục vụ cần tính tiền */}
        <div className="lg:col-span-7 bg-[#FFFFFF] p-4 sm:p-5 rounded-lg border border-[#E5E5E5] shadow-sm space-y-3.5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-[#E5E5E5]">
            <div>
              <h2 className="text-base font-semibold text-[#292929]">
                Sơ đồ bàn cần thanh toán
              </h2>
              <p className="text-xs text-[#777777] mt-0.5">
                Chọn bàn đang sử dụng hoặc chờ tính tiền để mở hóa đơn thanh toán
              </p>
            </div>
            <div className="flex items-center gap-1.5 flex-wrap">
              {[
                { key: 'ALL', label: `Tất cả (${tables.length})` },
                { key: 'ACTIONABLE', label: `Có khách (${occupiedTables.length})` },
                { key: 'PENDING', label: `Chờ TT (${pendingPaymentTables.length})` },
              ].map((f) => (
                <button
                  key={f.key}
                  type="button"
                  onClick={() => setTableFilter(f.key as any)}
                  className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                    tableFilter === f.key
                      ? 'bg-[#263B35] text-white'
                      : 'bg-[#F7F7F7] text-[#777777] hover:text-[#292929] border border-[#E5E5E5]'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          {displayedTables.length === 0 ? (
            <div className="text-center py-8 text-xs text-[#777777]">
              {loading ? 'Đang nạp sơ đồ bàn...' : 'Không có bàn phù hợp bộ lọc hiện tại.'}
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2.5">
              {displayedTables.map((tbl) => {
                const isPending =
                  tbl.serviceSessions &&
                  tbl.serviceSessions.some((s: any) => s.status === 'PAYMENT_PENDING');
                const isOccupied = tbl.status === 'OCCUPIED';
                const canCheckout = isOccupied || isPending;

                return (
                  <button
                    key={tbl.id}
                    type="button"
                    onClick={() => onOpenCheckout(tbl.code)}
                    disabled={!canCheckout}
                    className={`p-3 rounded-lg border text-left transition-all flex flex-col justify-between min-h-[88px] ${
                      isPending
                        ? 'bg-amber-50 border-amber-400 text-[#292929] hover:shadow-md cursor-pointer'
                        : isOccupied
                        ? 'bg-white border-[#8F2635] text-[#292929] hover:bg-[#8F2635]/5 hover:shadow-sm cursor-pointer'
                        : 'bg-[#F7F7F7] border-[#E5E5E5] text-[#777777] cursor-not-allowed opacity-65'
                    }`}
                  >
                    <div className="flex items-center justify-between w-full">
                      <span className="font-mono font-bold text-sm">Bàn {tbl.code}</span>
                      <span
                        className={`w-2.5 h-2.5 rounded-full ${
                          isPending ? 'bg-amber-500 animate-pulse' : isOccupied ? 'bg-[#8F2635]' : 'bg-gray-300'
                        }`}
                      />
                    </div>
                    <div className="mt-2 flex items-center justify-between w-full text-[11px]">
                      {isPending ? (
                        <span className="font-semibold text-amber-800">Chờ tính tiền</span>
                      ) : isOccupied ? (
                        <span className="font-medium text-[#8F2635]">Đang dùng bữa</span>
                      ) : (
                        <span>Bàn trống</span>
                      )}
                      {canCheckout && (
                        <span className="px-1.5 py-0.5 rounded bg-[#8F2635] text-white font-medium text-[10px]">
                          Tính tiền
                        </span>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Biểu đồ doanh thu theo ngày */}
        <div className="lg:col-span-5 bg-[#FFFFFF] p-4 sm:p-5 rounded-lg border border-[#E5E5E5] shadow-sm space-y-3">
          <div className="flex items-center justify-between pb-3 border-b border-[#E5E5E5]">
            <div className="flex items-center gap-2">
              <BarChart3 className="w-4 h-4 text-[#8F2635]" />
              <h2 className="text-base font-semibold text-[#292929]">
                Biểu đồ doanh thu theo ngày
              </h2>
            </div>
            <span className="text-xs text-[#777777]">Hóa đơn PAID</span>
          </div>

          {revenueByDayChart.length === 0 ? (
            <div className="py-16 text-center text-xs text-[#777777]">
              Chưa có hóa đơn thanh toán để dựng biểu đồ doanh thu.
            </div>
          ) : (
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={revenueByDayChart} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E5E5E5" />
                  <XAxis dataKey="label" stroke="#777777" fontSize={12} tickLine={false} />
                  <YAxis
                    stroke="#777777"
                    fontSize={11}
                    tickLine={false}
                    tickFormatter={(v) => (v >= 1000000 ? `${(v / 1000000).toFixed(1)}M` : `${Math.round(v / 1000)}k`)}
                  />
                  <Tooltip
                    formatter={(value: any) => [`${Number(value).toLocaleString('vi-VN')} đ`, 'Doanh thu']}
                  />
                  <Bar dataKey="revenue" fill="#8F2635" radius={[4, 4, 0, 0]} maxBarSize={36} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      </div>

      {/* 5. Bảng giao dịch gần nhất */}
      <div className="bg-[#FFFFFF] rounded-lg border border-[#E5E5E5] shadow-sm overflow-hidden">
        <div className="p-4 border-b border-[#E5E5E5] flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Receipt className="w-4 h-4 text-[#263B35]" />
            <h2 className="text-base font-semibold text-[#292929]">Giao dịch gần nhất</h2>
          </div>
          <button
            onClick={() => onNavigateTab('invoices')}
            className="text-xs text-[#8F2635] font-semibold hover:underline cursor-pointer flex items-center gap-1"
          >
            <span>Xem toàn bộ hóa đơn</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        {recentInvoices.length === 0 ? (
          <div className="text-center py-8 text-xs text-[#777777]">
            {loading ? 'Đang nạp hóa đơn...' : 'Chưa có giao dịch hóa đơn nào được ghi nhận.'}
          </div>
        ) : (
          <div className="overflow-x-auto rounded-lg border border-[#E5E5E5]">
            <table className="w-full text-left text-sm border-collapse hv-table">
              <thead className="hv-table-head">
                <tr>
                  <th className="py-2.5 px-4">Mã hóa đơn</th>
                  <th className="py-2.5 px-4">Bàn</th>
                  <th className="py-2.5 px-4">Phương thức</th>
                  <th className="py-2.5 px-4">Thời gian</th>
                  <th className="py-2.5 px-4 text-center">Trạng thái</th>
                  <th className="py-2.5 px-4 text-right">Tổng tiền</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5E5E5]">
                {recentInvoices.map((inv) => (
                  <tr
                    key={inv.id}
                    onClick={() => onSelectInvoice(inv)}
                    className="hover:bg-[#F7F7F7] cursor-pointer transition-colors"
                  >
                    <td className="py-2.5 px-4 font-mono font-semibold text-[#8F2635]">
                      {inv.invoiceNumber}
                    </td>
                    <td className="py-2.5 px-4 font-medium text-[#292929]">
                      Bàn {inv.session?.table?.code || 'Mang về'}
                    </td>
                    <td className="py-2.5 px-4 text-xs text-[#777777]">
                      {getMethodLabel(inv.paymentMethod)}
                    </td>
                    <td className="py-2.5 px-4 text-xs text-[#777777]">
                      {new Date(inv.paidAt || inv.createdAt).toLocaleString('vi-VN', {
                        day: '2-digit',
                        month: '2-digit',
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </td>
                    <td className="py-2.5 px-4 text-center">
                      <span
                        className={`inline-block px-2 py-0.5 rounded text-[11px] font-semibold border ${
                          inv.status === 'PAID'
                            ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                            : inv.status === 'REFUNDED'
                            ? 'bg-red-50 text-red-700 border-red-200'
                            : 'bg-amber-50 text-amber-800 border-amber-200'
                        }`}
                      >
                        {inv.status === 'PAID'
                          ? 'Đã thanh toán'
                          : inv.status === 'REFUNDED'
                          ? 'Đã hoàn tiền'
                          : 'Chờ thanh toán'}
                      </span>
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono font-bold text-[#292929]">
                      {Number(inv.finalAmount || 0).toLocaleString('vi-VN')} đ
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};

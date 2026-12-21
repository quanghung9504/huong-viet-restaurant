import React, { useMemo } from 'react';
import {
  DollarSign,
  Receipt,
  Clock,
  Banknote,
  ArrowRight,
  TrendingUp,
  CreditCard,
  Building2,
  CheckCircle2,
  AlertTriangle,
} from 'lucide-react';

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
  // Lọc các hóa đơn trong ngày hôm nay
  const todayStr = new Date().toISOString().slice(0, 10);
  const todayInvoices = useMemo(() => {
    return invoices.filter((inv) => {
      const invDate = (inv.paidAt || inv.createdAt || '').slice(0, 10);
      return invDate === todayStr || !inv.paidAt;
    });
  }, [invoices, todayStr]);

  // Các hóa đơn đã thanh toán thành công
  const paidInvoices = useMemo(() => {
    return todayInvoices.filter((inv) => inv.status === 'PAID');
  }, [todayInvoices]);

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
      .filter((inv) => ['VNPAY', 'MOMO'].includes(inv.paymentMethod))
      .reduce((sum, inv) => sum + Number(inv.finalAmount || 0), 0);
  }, [paidInvoices]);

  // Bàn đang phục vụ (có khách)
  const occupiedTables = useMemo(() => {
    return tables.filter((t) => t.status === 'OCCUPIED');
  }, [tables]);

  // 5 hóa đơn gần nhất
  const recentInvoices = useMemo(() => {
    return [...invoices]
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
      .slice(0, 5);
  }, [invoices]);

  return (
    <div className="space-y-4">
      {/* 1. Header chi nhánh & trạng thái ca */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 bg-[#FFFFFF] rounded border border-[#E5E5E5] shadow-2xs">
        <div className="flex items-center gap-2.5">
          <Building2 className="w-4 h-4 text-[#8F2635] flex-shrink-0" />
          <div>
            <div className="text-xs text-[#777777]">Địa điểm làm việc & Ca hiện tại</div>
            <div className="text-sm font-semibold text-[#292929]">{branchName} — Quầy Thu Ngân POS</div>
          </div>
        </div>
        <div className="flex items-center gap-2 text-xs">
          <span className="px-2 py-0.5 rounded bg-[#27834A]/10 text-[#27834A] font-semibold border border-[#27834A]/30">
            Két tiền: Đang mở ca
          </span>
          <span className="text-[#777777]">
            {new Date().toLocaleDateString('vi-VN', { weekday: 'long', day: '2-digit', month: '2-digit', year: 'numeric' })}
          </span>
        </div>
      </div>

      {/* 2. Hàng chỉ số KPI chính (6 thẻ chuẩn Simple Business) */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3.5">
        {/* Doanh thu ca */}
        <div
          onClick={() => onNavigateTab('invoices')}
          className="bg-[#FFFFFF] p-4 rounded border border-[#E5E5E5] border-l-4 border-l-[#8F2635] shadow-2xs cursor-pointer hover:bg-[#F7F7F7] transition-colors"
        >
          <div className="flex items-center justify-between text-[#777777] mb-1.5">
            <span className="text-xs font-semibold uppercase tracking-wider">Doanh thu ca</span>
            <DollarSign className="w-4 h-4 text-[#8F2635]" />
          </div>
          <div className="text-xl font-bold font-mono text-[#8F2635]">
            {loading ? '...' : `${totalRevenue.toLocaleString('vi-VN')} đ`}
          </div>
          <div className="text-xs text-[#777777] mt-1.5 flex items-center justify-between">
            <span>Hóa đơn đã thanh toán</span>
            <ArrowRight className="w-3.5 h-3.5 text-[#8F2635]" />
          </div>
        </div>

        {/* Hóa đơn đã thanh toán */}
        <div
          onClick={() => onNavigateTab('invoices')}
          className="bg-[#FFFFFF] p-4 rounded border border-[#E5E5E5] shadow-2xs cursor-pointer hover:bg-[#F7F7F7] transition-colors"
        >
          <div className="flex items-center justify-between text-[#777777] mb-1.5">
            <span className="text-xs font-semibold uppercase tracking-wider">Đã thanh toán</span>
            <CheckCircle2 className="w-4 h-4 text-[#27834A]" />
          </div>
          <div className="text-xl font-bold font-mono text-[#27834A]">
            {loading ? '...' : paidInvoices.length}
          </div>
          <div className="text-xs text-[#777777] mt-1.5 flex items-center justify-between">
            <span>Giao dịch thành công</span>
            <ArrowRight className="w-3.5 h-3.5 text-[#777777]" />
          </div>
        </div>

        {/* Yêu cầu thanh toán đang chờ */}
        <div
          onClick={() => onNavigateTab('requests')}
          className="bg-[#FFFFFF] p-4 rounded border border-[#E5E5E5] border-l-4 border-l-[#D69A24] shadow-2xs cursor-pointer hover:bg-[#F7F7F7] transition-colors"
        >
          <div className="flex items-center justify-between text-[#777777] mb-1.5">
            <span className="text-xs font-semibold uppercase tracking-wider text-[#D69A24]">Chờ thanh toán</span>
            <Clock className="w-4 h-4 text-[#D69A24]" />
          </div>
          <div className="text-xl font-bold font-mono text-[#D69A24]">
            {loading ? '...' : pendingPaymentTables.length}
          </div>
          <div className="text-xs text-[#777777] mt-1.5 flex items-center justify-between">
            <span>Bàn yêu cầu tính tiền</span>
            <ArrowRight className="w-3.5 h-3.5 text-[#D69A24]" />
          </div>
        </div>

        {/* Tiền mặt thu ngân */}
        <div
          onClick={() => onNavigateTab('shifts')}
          className="bg-[#FFFFFF] p-4 rounded border border-[#E5E5E5] shadow-2xs cursor-pointer hover:bg-[#F7F7F7] transition-colors"
        >
          <div className="flex items-center justify-between text-[#777777] mb-1.5">
            <span className="text-xs font-semibold uppercase tracking-wider">Tiền mặt</span>
            <Banknote className="w-4 h-4 text-[#292929]" />
          </div>
          <div className="text-xl font-bold font-mono text-[#292929]">
            {loading ? '...' : `${cashRevenue.toLocaleString('vi-VN')} đ`}
          </div>
          <div className="text-xs text-[#777777] mt-1.5 flex items-center justify-between">
            <span>Két tiền mặt tại quầy</span>
            <ArrowRight className="w-3.5 h-3.5 text-[#777777]" />
          </div>
        </div>

        {/* Thẻ POS */}
        <div
          onClick={() => onNavigateTab('shifts')}
          className="bg-[#FFFFFF] p-4 rounded border border-[#E5E5E5] shadow-2xs cursor-pointer hover:bg-[#F7F7F7] transition-colors"
        >
          <div className="flex items-center justify-between text-[#777777] mb-1.5">
            <span className="text-xs font-semibold uppercase tracking-wider">Thẻ POS</span>
            <CreditCard className="w-4 h-4 text-[#292929]" />
          </div>
          <div className="text-xl font-bold font-mono text-[#292929]">
            {loading ? '...' : `${cardRevenue.toLocaleString('vi-VN')} đ`}
          </div>
          <div className="text-xs text-[#777777] mt-1.5 flex items-center justify-between">
            <span>Máy quẹt thẻ ngân hàng</span>
            <ArrowRight className="w-3.5 h-3.5 text-[#777777]" />
          </div>
        </div>

        {/* Cổng VNPay */}
        <div
          onClick={() => onNavigateTab('shifts')}
          className="bg-[#FFFFFF] p-4 rounded border border-[#E5E5E5] shadow-2xs cursor-pointer hover:bg-[#F7F7F7] transition-colors"
        >
          <div className="flex items-center justify-between text-[#777777] mb-1.5">
            <span className="text-xs font-semibold uppercase tracking-wider">VNPay</span>
            <CreditCard className="w-4 h-4 text-[#8F2635]" />
          </div>
          <div className="text-xl font-bold font-mono text-[#292929]">
            {loading ? '...' : `${onlineRevenue.toLocaleString('vi-VN')} đ`}
          </div>
          <div className="text-xs text-[#777777] mt-1.5 flex items-center justify-between">
            <span>Cổng thanh toán VNPay</span>
            <ArrowRight className="w-3.5 h-3.5 text-[#777777]" />
          </div>
        </div>
      </div>

      {/* 3. Khối hàng đợi bàn có yêu cầu thanh toán gấp (Pending Action Banner) */}
      {pendingPaymentTables.length > 0 && (
        <div className="p-3.5 bg-[#D69A24]/10 border border-[#D69A24]/30 rounded">
          <div className="flex items-center justify-between mb-2">
            <div className="flex items-center gap-2">
              <Clock className="w-4 h-4 text-[#D69A24]" />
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
                className="px-3 py-1.5 bg-[#FFFFFF] border border-[#D69A24] text-[#292929] rounded text-xs font-semibold hover:bg-[#D69A24] hover:text-[#FFFFFF] transition-colors flex items-center gap-2 cursor-pointer shadow-2xs"
              >
                <span className="font-mono font-bold">Bàn {tbl.code}</span>
                <span className="text-[11px] px-1.5 py-0.2 bg-[#D69A24]/20 text-[#D69A24] rounded group-hover:bg-[#FFFFFF] group-hover:text-[#292929]">
                  Tính tiền ngay
                </span>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* 4. Hai cột: Danh sách bàn phục vụ nhanh & Giao dịch hóa đơn gần nhất */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* Cột trái: Bàn ăn đang có khách (Chọn bàn tính tiền nhanh) */}
        <div className="lg:col-span-2 bg-[#FFFFFF] p-4 rounded border border-[#E5E5E5] shadow-2xs space-y-3">
          <div className="flex items-center justify-between pb-2 border-b border-[#E5E5E5]">
            <div>
              <div className="text-sm font-semibold text-[#292929]">Sơ đồ bàn phục vụ cần tính tiền</div>
              <div className="text-xs text-[#777777]">Nhấp vào bàn đang có khách để mở màn hình tính tiền và xuất hóa đơn</div>
            </div>
            <span className="text-xs px-2 py-0.5 rounded bg-[#F7F7F7] text-[#777777] border border-[#E5E5E5]">
              {occupiedTables.length} bàn đang mở phiên
            </span>
          </div>

          {tables.length === 0 ? (
            <div className="text-center py-8 text-xs text-[#777777]">
              {loading ? 'Đang nạp sơ đồ bàn...' : 'Chưa có dữ liệu bàn tại chi nhánh này.'}
            </div>
          ) : (
            <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-6 gap-2">
              {tables.map((tbl) => {
                const isPending =
                  tbl.serviceSessions &&
                  tbl.serviceSessions.some((s: any) => s.status === 'PAYMENT_PENDING');
                const isOccupied = tbl.status === 'OCCUPIED';

                return (
                  <button
                    key={tbl.id}
                    onClick={() => onOpenCheckout(tbl.code)}
                    disabled={!isOccupied && !isPending}
                    className={`p-2.5 rounded border text-left transition-colors flex flex-col justify-between h-20 ${
                      isPending
                        ? 'bg-[#D69A24]/10 border-[#D69A24] text-[#292929] hover:bg-[#D69A24]/20 cursor-pointer'
                        : isOccupied
                        ? 'bg-[#FFFFFF] border-[#8F2635] text-[#292929] hover:bg-[#8F2635]/5 cursor-pointer'
                        : 'bg-[#F7F7F7] border-[#E5E5E5] text-[#777777] cursor-not-allowed opacity-60'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-mono font-bold text-xs">{tbl.code}</span>
                      {isPending ? (
                        <span className="w-2 h-2 rounded-full bg-[#D69A24]" title="Yêu cầu thanh toán" />
                      ) : isOccupied ? (
                        <span className="w-2 h-2 rounded-full bg-[#8F2635]" title="Đang ăn" />
                      ) : (
                        <span className="w-2 h-2 rounded-full bg-[#E5E5E5]" />
                      )}
                    </div>
                    <div className="text-[10px] text-[#777777]">
                      {isPending ? (
                        <span className="text-[#D69A24] font-semibold">Chờ tính tiền</span>
                      ) : isOccupied ? (
                        <span>Đang ăn</span>
                      ) : (
                        <span>Bàn trống</span>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Cột phải: Giao dịch hóa đơn gần nhất */}
        <div className="bg-[#FFFFFF] p-4 rounded border border-[#E5E5E5] shadow-2xs space-y-3">
          <div className="flex items-center justify-between pb-2 border-b border-[#E5E5E5]">
            <div className="text-sm font-semibold text-[#292929]">Giao dịch gần nhất</div>
            <button
              onClick={() => onNavigateTab('invoices')}
              className="text-xs text-[#8F2635] font-semibold hover:underline cursor-pointer"
            >
              Xem tất cả
            </button>
          </div>

          {recentInvoices.length === 0 ? (
            <div className="text-center py-8 text-xs text-[#777777]">
              {loading ? 'Đang nạp hóa đơn...' : 'Chưa có hóa đơn nào được lập.'}
            </div>
          ) : (
            <div className="divide-y divide-[#E5E5E5]">
              {recentInvoices.map((inv) => (
                <div
                  key={inv.id}
                  onClick={() => onSelectInvoice(inv)}
                  className="py-2.5 flex items-center justify-between hover:bg-[#F7F7F7] px-1 rounded cursor-pointer transition-colors"
                >
                  <div>
                    <div className="font-mono font-bold text-xs text-[#8F2635]">
                      {inv.invoiceNumber}
                    </div>
                    <div className="text-[11px] text-[#777777]">
                      Bàn {inv.session?.table?.code || 'Mang về'} • {inv.paymentMethod}
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="font-mono font-bold text-xs text-[#292929]">
                      {Number(inv.finalAmount || 0).toLocaleString('vi-VN')} đ
                    </div>
                    <div className="text-[10px] text-[#777777]">
                      {inv.paidAt ? new Date(inv.paidAt).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }) : 'Chờ TT'}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

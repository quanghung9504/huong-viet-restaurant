import React, { useState, useMemo } from 'react';
import {
  Search,
  Filter,
  Eye,
  Printer,
  FileText,
  ChevronLeft,
  ChevronRight,
  Download,
  RotateCcw,
  RefreshCw,
  CreditCard,
} from 'lucide-react';

interface InvoicesListTabProps {
  invoices: any[];
  loading: boolean;
  onSelectInvoice: (invoice: any) => void;
  onPrintInvoice: (invoice: any) => void;
  onOpenRefundModal?: (invoice: any) => void;
  onOpenReconcileModal?: (invoice: any) => void;
  onPayVNPayInvoice?: (invoice: any) => void;
  branchName?: string;
  canRefund?: boolean;
  canReconcile?: boolean;
  busyInvoiceId?: string | null;
}

export const InvoicesListTab: React.FC<InvoicesListTabProps> = ({
  invoices,
  loading,
  onSelectInvoice,
  onPrintInvoice,
  onOpenRefundModal,
  onOpenReconcileModal,
  onPayVNPayInvoice,
  branchName = 'Chi nhánh Quận 1',
  canRefund = false,
  canReconcile = false,
  busyInvoiceId = null,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [methodFilter, setMethodFilter] = useState<string>('ALL');
  const [currentPage, setCurrentPage] = useState(1);
  const pageSize = 12;

  // Lọc danh sách hóa đơn
  const filteredInvoices = useMemo(() => {
    return invoices.filter((inv) => {
      // Tìm kiếm
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        const matchNumber = (inv.invoiceNumber || '').toLowerCase().includes(q);
        const matchTable = (inv.session?.table?.code || '').toLowerCase().includes(q);
        const matchCashier = (inv.cashier?.fullName || '').toLowerCase().includes(q);
        const matchSession = (inv.sessionId || '').toLowerCase().includes(q);
        if (!matchNumber && !matchTable && !matchCashier && !matchSession) {
          return false;
        }
      }

      // Lọc trạng thái
      if (statusFilter !== 'ALL' && inv.status !== statusFilter) {
        return false;
      }

      // Lọc phương thức
      if (methodFilter !== 'ALL' && inv.paymentMethod !== methodFilter) {
        return false;
      }

      return true;
    });
  }, [invoices, searchQuery, statusFilter, methodFilter]);

  // Phân trang
  const totalPages = Math.ceil(filteredInvoices.length / pageSize) || 1;
  const paginatedInvoices = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return filteredInvoices.slice(start, start + pageSize);
  }, [filteredInvoices, currentPage, pageSize]);

  // Badge trạng thái
  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'PAID':
        return (
          <span className="px-2 py-0.5 rounded text-[11px] font-semibold bg-[#1E6F43]/10 text-[#1E6F43] border border-[#1E6F43]/30">
            Đã thanh toán
          </span>
        );
      case 'PENDING':
        return (
          <span className="px-2 py-0.5 rounded text-[11px] font-semibold bg-[#D97706]/10 text-[#D97706] border border-[#D97706]/30">
            Chờ xử lý
          </span>
        );
      case 'REFUNDED':
        return (
          <span className="px-2 py-0.5 rounded text-[11px] font-semibold bg-[#B91C1C]/10 text-[#B91C1C] border border-[#B91C1C]/30">
            Đã hoàn tiền
          </span>
        );
      case 'CANCELLED':
        return (
          <span className="px-2 py-0.5 rounded text-[11px] font-semibold bg-[#777777]/10 text-[#777777] border border-[#777777]/30">
            Đã hủy
          </span>
        );
      default:
        return (
          <span className="px-2 py-0.5 rounded text-[11px] font-semibold bg-[#777777]/10 text-[#777777]">
            {status}
          </span>
        );
    }
  };

  const getMethodLabel = (method: string) => {
    switch (method) {
      case 'CASH':
        return 'Tiền mặt';
      case 'BANK_TRANSFER':
        return 'Chuyển khoản';
      case 'VNPAY':
        return 'VNPay';
      case 'MOMO':
        return 'MoMo';
      case 'CREDIT_CARD':
        return 'Thẻ POS';
      default:
        return method;
    }
  };

  return (
    <div className="space-y-3">
      {/* 1. Thanh tìm kiếm và bộ lọc */}
      <div className="p-4 bg-[#FFFFFF] rounded border border-[#E5E5E5] shadow-2xs flex flex-col md:flex-row items-center justify-between gap-3">
        {/* Tìm kiếm */}
        <div className="relative flex-1 w-full md:w-auto">
          <Search className="w-4 h-4 text-[#777777] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Tìm theo mã HĐ (INV-...), mã phiên, tên bàn, thu ngân..."
            value={searchQuery}
            onChange={(e) => {
              setSearchQuery(e.target.value);
              setCurrentPage(1);
            }}
            className="w-full h-10 pl-9 pr-3 text-sm bg-[#F5F5F5] border border-[#E5E5E5] rounded text-[#292929] focus:outline-none focus:border-[#8F2635]"
          />
        </div>

        {/* Bộ lọc trạng thái & phương thức */}
        <div className="flex items-center gap-2.5 w-full md:w-auto overflow-x-auto">
          <select
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setCurrentPage(1);
            }}
            className="h-10 px-3 text-sm bg-[#F5F5F5] border border-[#E5E5E5] rounded text-[#292929] focus:outline-none focus:border-[#8F2635] cursor-pointer"
          >
            <option value="ALL">Tất cả trạng thái</option>
            <option value="PAID">Đã thanh toán</option>
            <option value="PENDING">Chờ thanh toán</option>
            <option value="REFUNDED">Đã hoàn tiền</option>
            <option value="CANCELLED">Đã hủy</option>
          </select>

          <select
            value={methodFilter}
            onChange={(e) => {
              setMethodFilter(e.target.value);
              setCurrentPage(1);
            }}
            className="h-10 px-3 text-sm bg-[#F5F5F5] border border-[#E5E5E5] rounded text-[#292929] focus:outline-none focus:border-[#8F2635] cursor-pointer"
          >
            <option value="ALL">Tất cả phương thức</option>
            <option value="CASH">Tiền mặt</option>
            <option value="CREDIT_CARD">Thẻ POS</option>
            <option value="VNPAY">VNPay</option>
          </select>
        </div>
      </div>

      {/* 2. Bảng dữ liệu hóa đơn */}
      <div className="bg-[#FFFFFF] rounded-xl border border-[#E5E5E5] shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm border-collapse hv-table">
            <thead className="hv-table-head">
              <tr>
                <th className="py-3 px-3.5">Mã hóa đơn</th>
                <th className="py-3 px-3.5">Bàn</th>
                <th className="py-3 px-3.5">Thời gian</th>
                <th className="py-3 px-3.5">Thu ngân</th>
                <th className="py-3 px-3.5 text-right">Tiền món</th>
                <th className="py-3 px-3.5 text-right">Thuế + Phí</th>
                <th className="py-3 px-3.5 text-right">Giảm/Cọc</th>
                <th className="py-3 px-3.5 text-right">Tổng thực thu</th>
                <th className="py-3 px-3.5 text-center">Phương thức</th>
                <th className="py-3 px-3.5 text-center">Trạng thái</th>
                <th className="py-3 px-3.5 text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E5E5E5]">
              {paginatedInvoices.length === 0 ? (
                <tr>
                  <td colSpan={11} className="py-12 text-center text-[#777777]">
                    <FileText className="w-8 h-8 text-[#E5E5E5] mx-auto mb-2" />
                    <p className="font-medium text-[#292929]">Không tìm thấy hóa đơn nào</p>
                    <p className="text-xs mt-1">Vui lòng thử tìm kiếm với từ khóa hoặc bộ lọc khác.</p>
                  </td>
                </tr>
              ) : (
                paginatedInvoices.map((inv) => (
                  <tr key={inv.id} className="hover:bg-[#F5F5F5] transition-colors">
                    <td className="py-2.5 px-3 font-mono font-bold text-[#8F2635]">
                      {inv.invoiceNumber}
                    </td>
                    <td className="py-2.5 px-3 font-medium text-[#292929]">
                      Bàn {inv.session?.table?.code || 'Mang về'}
                    </td>
                    <td className="py-2.5 px-3 text-xs text-[#777777]">
                      {new Date(inv.paidAt || inv.createdAt).toLocaleString('vi-VN', {
                        day: '2-digit',
                        month: '2-digit',
                        year: 'numeric',
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </td>
                    <td className="py-2.5 px-3 text-xs text-[#292929]">
                      {inv.cashier?.fullName || 'Thu ngân tại quầy'}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono text-[#777777]">
                      {Number(inv.subtotal || 0).toLocaleString('vi-VN')} đ
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono text-xs text-[#777777]">
                      +{(Number(inv.taxAmount || 0) + Number(inv.serviceFeeAmount || 0)).toLocaleString('vi-VN')} đ
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono text-xs text-[#1E6F43]">
                      {Number(inv.discountAmount || 0) + Number(inv.depositDeducted || 0) > 0
                        ? `-${(Number(inv.discountAmount || 0) + Number(inv.depositDeducted || 0)).toLocaleString('vi-VN')} đ`
                        : '—'}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono font-bold text-[#8F2635]">
                      {Number(inv.finalAmount || 0).toLocaleString('vi-VN')} đ
                    </td>
                    <td className="py-2.5 px-3 text-center text-xs">
                      <span className="font-medium text-[#292929] block">
                        {getMethodLabel(inv.paymentMethod)}
                      </span>
                      {(inv.payments || []).some(
                        (p: any) =>
                          p?.gatewayResponse?.isSandbox === true ||
                          String(p?.gatewayResponse?.gatewayMode || '').toLowerCase() === 'sandbox'
                      ) && (
                        <span className="inline-block mt-0.5 px-1.5 py-0.5 rounded text-[10px] font-semibold bg-amber-50 text-amber-800 border border-amber-200">
                          Thử nghiệm (Sandbox)
                        </span>
                      )}
                    </td>
                    <td className="py-2.5 px-3 text-center">
                      {getStatusBadge(inv.status)}
                    </td>
                    <td className="py-2.5 px-3 text-right">
                      <div className="flex items-center justify-end gap-1.5 flex-wrap">
                        {inv.status === 'PENDING' && inv.paymentMethod === 'VNPAY' && onPayVNPayInvoice && (
                          <button
                            type="button"
                            disabled={busyInvoiceId === inv.id}
                            onClick={() => onPayVNPayInvoice(inv)}
                            className="px-2 py-1 text-[11px] font-semibold bg-[#8F2635] hover:bg-[#70202D] text-[#FFFFFF] rounded transition-colors cursor-pointer disabled:opacity-50 inline-flex items-center gap-1"
                            title="Thanh toán VNPay"
                          >
                            <CreditCard className="w-3 h-3" />
                            <span>{busyInvoiceId === inv.id ? 'Đang chuyển...' : 'Thanh toán VNPay'}</span>
                          </button>
                        )}
                        {inv.paymentMethod === 'VNPAY' &&
                          canReconcile &&
                          onOpenReconcileModal &&
                          inv.payments &&
                          inv.payments.length > 0 && (
                            <button
                              type="button"
                              disabled={busyInvoiceId === inv.id}
                              onClick={() => onOpenReconcileModal(inv)}
                              className="px-2 py-1 text-[11px] font-semibold border border-[#E5E5E5] bg-[#FFFFFF] hover:bg-[#F5F5F5] text-[#292929] rounded transition-colors cursor-pointer disabled:opacity-50 inline-flex items-center gap-1"
                              title="Đối soát giao dịch"
                            >
                              <RefreshCw className="w-3 h-3" />
                              <span>Đối soát giao dịch</span>
                            </button>
                          )}
                        <button
                          type="button"
                          onClick={() => onSelectInvoice(inv)}
                          className="p-1 text-[#777777] hover:text-[#8F2635] hover:bg-[#F5F5F5] rounded border border-[#E5E5E5] transition-colors cursor-pointer"
                          title="Xem chi tiết hóa đơn"
                        >
                          <Eye className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onPrintInvoice(inv)}
                          className="p-1 text-[#777777] hover:text-[#292929] hover:bg-[#F5F5F5] rounded border border-[#E5E5E5] transition-colors cursor-pointer"
                          title="In phiếu thu"
                        >
                          <Printer className="w-3.5 h-3.5" />
                        </button>
                        {inv.status === 'PAID' &&
                          canRefund &&
                          onOpenRefundModal &&
                          !(inv.payments || []).some((p: any) => p.gatewayResponse?.refundPending === true) && (
                            <button
                              type="button"
                              onClick={() => onOpenRefundModal(inv)}
                              className="px-2 py-1 text-[11px] font-semibold text-[#B91C1C] hover:bg-[#B91C1C]/10 rounded border border-[#B91C1C]/30 transition-colors cursor-pointer inline-flex items-center gap-1"
                              title="Hoàn tiền"
                            >
                              <RotateCcw className="w-3 h-3" />
                              <span>Hoàn tiền</span>
                            </button>
                          )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* 3. Phân trang */}
        <div className="p-3 border-t border-[#E5E5E5] bg-[#FFFFFF] flex items-center justify-between text-xs text-[#777777]">
          <div>
            Hiển thị <span className="font-medium text-[#292929]">{paginatedInvoices.length}</span> /{' '}
            <span className="font-medium text-[#292929]">{filteredInvoices.length}</span> hóa đơn
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
              disabled={currentPage <= 1}
              className="p-1.5 border border-[#E5E5E5] rounded hover:bg-[#F5F5F5] disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
            </button>
            <span>
              Trang <strong className="text-[#292929]">{currentPage}</strong> / {totalPages}
            </span>
            <button
              onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
              disabled={currentPage >= totalPages}
              className="p-1.5 border border-[#E5E5E5] rounded hover:bg-[#F5F5F5] disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
            >
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

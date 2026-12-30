import React, { useState, useMemo } from 'react';
import {
  CreditCard,
  Search,
  Filter,
  CheckCircle2,
  Clock,
  RotateCcw,
  RefreshCw,
  FileText,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';

interface TransactionsTabProps {
  invoices: any[];
  loading: boolean;
  branchName?: string;
  canReconcile?: boolean;
  canRefund?: boolean;
  onReconcileTransaction?: (payment: any) => void;
  onRefundTransaction?: (payment: any) => void;
}

export const TransactionsTab: React.FC<TransactionsTabProps> = ({
  invoices,
  loading,
  branchName = 'Chi nhánh Quận 1',
  canReconcile = false,
  canRefund = false,
  onReconcileTransaction,
  onRefundTransaction,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [methodFilter, setMethodFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [currentPage, setCurrentPage] = useState(1);
  const pageSize = 15;

  // Thu thập toàn bộ bản ghi Payment từ các hóa đơn
  const allPayments = useMemo(() => {
    const list: any[] = [];
    invoices.forEach((inv) => {
      if (inv.payments && inv.payments.length > 0) {
        inv.payments.forEach((p: any) => {
          list.push({
            ...p,
            invoiceNumber: inv.invoiceNumber,
            invoiceId: inv.id,
            invoiceStatus: inv.status,
            invoiceRef: inv,
            tableCode: inv.session?.table?.code || '—',
            cashierName: inv.cashier?.fullName || 'Thu ngân',
          });
        });
      } else {
        // Nếu hóa đơn đã tạo nhưng chưa có mảng payments riêng lẻ
        list.push({
          id: `virtual-${inv.id}`,
          transactionCode: `TXN-${inv.invoiceNumber.replace('INV-', '')}`,
          invoiceNumber: inv.invoiceNumber,
          invoiceId: inv.id,
          tableCode: inv.session?.table?.code || '—',
          cashierName: inv.cashier?.fullName || 'Thu ngân',
          amount: inv.finalAmount,
          paymentMethod: inv.paymentMethod,
          status: inv.status === 'REFUNDED' ? 'REFUNDED' : 'SUCCESS',
          idempotencyKey: `pay-${inv.sessionId}`,
          createdAt: inv.paidAt || inv.createdAt,
        });
      }
    });
    return list.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  }, [invoices]);

  // Bộ lọc
  const filteredPayments = useMemo(() => {
    return allPayments.filter((p) => {
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        const matchTx = (p.transactionCode || '').toLowerCase().includes(q);
        const matchInv = (p.invoiceNumber || '').toLowerCase().includes(q);
        const matchTable = (p.tableCode || '').toLowerCase().includes(q);
        if (!matchTx && !matchInv && !matchTable) return false;
      }
      if (methodFilter !== 'ALL' && p.paymentMethod !== methodFilter) {
        return false;
      }
      if (statusFilter !== 'ALL' && p.status !== statusFilter) {
        return false;
      }
      return true;
    });
  }, [allPayments, searchQuery, methodFilter, statusFilter]);

  const totalPages = Math.ceil(filteredPayments.length / pageSize) || 1;
  const paginatedPayments = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return filteredPayments.slice(start, start + pageSize);
  }, [filteredPayments, currentPage, pageSize]);

  return (
    <div className="space-y-3">
      {/* 1. Header & Bộ lọc */}
      <div className="p-3 bg-[#FFFFFF] rounded border border-[#E5E5E5] shadow-2xs flex flex-col md:flex-row items-center justify-between gap-3">
        <div className="relative flex-1 w-full md:w-auto">
          <Search className="w-4 h-4 text-[#777777] absolute left-2.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Tìm theo mã giao dịch (TXN-...), mã HĐ, tên bàn..."
            value={searchQuery}
            onChange={(e) => {
              setSearchQuery(e.target.value);
              setCurrentPage(1);
            }}
            className="w-full pl-8 pr-3 py-1.5 text-xs bg-[#F5F5F5] border border-[#E5E5E5] rounded text-[#292929] focus:outline-none focus:border-[#8F2635]"
          />
        </div>

        <div className="flex items-center gap-2 w-full md:w-auto">
          <select
            value={methodFilter}
            onChange={(e) => {
              setMethodFilter(e.target.value);
              setCurrentPage(1);
            }}
            className="py-1.5 px-2.5 text-xs bg-[#F5F5F5] border border-[#E5E5E5] rounded text-[#292929] focus:outline-none focus:border-[#8F2635] cursor-pointer"
          >
            <option value="ALL">Tất cả phương thức</option>
            <option value="CASH">Tiền mặt</option>
            <option value="CREDIT_CARD">Thẻ ngân hàng</option>
            <option value="VNPAY">VNPay</option>
          </select>

          <select
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setCurrentPage(1);
            }}
            className="py-1.5 px-2.5 text-xs bg-[#F5F5F5] border border-[#E5E5E5] rounded text-[#292929] focus:outline-none focus:border-[#8F2635] cursor-pointer"
          >
            <option value="ALL">Tất cả trạng thái</option>
            <option value="SUCCESS">Thành công</option>
            <option value="PENDING">Chờ xử lý</option>
            <option value="REFUNDED">Đã hoàn tiền</option>
            <option value="FAILED">Thất bại</option>
          </select>
        </div>
      </div>

      {/* 2. Bảng dữ liệu giao dịch */}
      <div className="bg-[#FFFFFF] rounded-xl border border-[#E5E5E5] shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-[13px] border-collapse hv-table">
            <thead className="hv-table-head">
              <tr>
                <th className="py-2.5 px-3">Mã giao dịch</th>
                <th className="py-2.5 px-3">Mã hóa đơn</th>
                <th className="py-2.5 px-3">Bàn</th>
                <th className="py-2.5 px-3">Phương thức</th>
                <th className="py-2.5 px-3 text-right">Số tiền GD</th>
                <th className="py-2.5 px-3 text-center">Trạng thái</th>
                <th className="py-2.5 px-3 text-right">Thời gian ghi sổ</th>
                <th className="py-2.5 px-3 text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E5E5E5]">
              {paginatedPayments.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-12 text-center text-[#777777]">
                    <FileText className="w-8 h-8 text-[#E5E5E5] mx-auto mb-2" />
                    <p className="font-semibold text-[#292929]">Chưa có bản ghi giao dịch nào</p>
                    <p className="text-xs mt-1">Khi thu ngân hoàn tất thanh toán, nhật ký sẽ lưu trữ tại đây.</p>
                  </td>
                </tr>
              ) : (
                paginatedPayments.map((p) => {
                  const isRefundPending = p.gatewayResponse?.refundPending === true;
                  const isVNPay = p.paymentMethod === 'VNPAY';
                  return (
                    <tr key={p.id} className="hover:bg-[#F5F5F5] transition-colors">
                      <td className="py-2.5 px-3 font-mono font-bold text-[#8F2635]">
                        {p.transactionCode}
                      </td>
                      <td className="py-2.5 px-3 font-mono text-xs text-[#292929]">
                        {p.invoiceNumber}
                      </td>
                      <td className="py-2.5 px-3 text-xs text-[#292929]">
                        Bàn {p.tableCode}
                      </td>
                      <td className="py-2.5 px-3 text-xs text-[#292929]">
                        <div>
                          {p.paymentMethod === 'CASH'
                            ? 'Tiền mặt'
                            : p.paymentMethod === 'BANK_TRANSFER'
                            ? 'Chuyển khoản'
                            : p.paymentMethod === 'CREDIT_CARD'
                            ? 'Thẻ ngân hàng'
                            : p.paymentMethod}
                        </div>
                        {(p.gatewayResponse?.isSandbox === true ||
                          String(p.gatewayResponse?.gatewayMode || '').toLowerCase() === 'sandbox') && (
                          <span className="inline-block mt-0.5 px-1.5 py-0.5 rounded text-[10px] font-semibold bg-amber-50 text-amber-800 border border-amber-200">
                            Thử nghiệm (Sandbox)
                          </span>
                        )}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono font-bold text-[#292929]">
                        {Number(p.amount || 0).toLocaleString('vi-VN')} đ
                      </td>
                      <td className="py-2.5 px-3 text-center">
                        {isRefundPending ? (
                          <span className="px-2 py-0.5 rounded text-[11px] font-semibold bg-[#D97706]/10 text-[#D97706] border border-[#D97706]/30">
                            Chờ xác minh hoàn tiền
                          </span>
                        ) : p.status === 'SUCCESS' ? (
                          <span className="px-2 py-0.5 rounded text-[11px] font-semibold bg-[#1E6F43]/10 text-[#1E6F43] border border-[#1E6F43]/30">
                            Thành công
                          </span>
                        ) : p.status === 'REFUNDED' ? (
                          <span className="px-2 py-0.5 rounded text-[11px] font-semibold bg-[#B91C1C]/10 text-[#B91C1C] border border-[#B91C1C]/30">
                            Đã hoàn tiền
                          </span>
                        ) : p.status === 'FAILED' ? (
                          <span className="px-2 py-0.5 rounded text-[11px] font-semibold bg-[#B91C1C]/10 text-[#B91C1C] border border-[#B91C1C]/30">
                            Thất bại
                          </span>
                        ) : (
                          <span className="px-2 py-0.5 rounded text-[11px] font-semibold bg-[#D97706]/10 text-[#D97706] border border-[#D97706]/30">
                            Chờ xử lý
                          </span>
                        )}
                      </td>
                      <td className="py-2.5 px-3 text-right text-xs text-[#777777]">
                        {new Date(p.createdAt).toLocaleString('vi-VN')}
                      </td>
                      <td className="py-2.5 px-3 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          {isVNPay && canReconcile && onReconcileTransaction && !String(p.id).startsWith('virtual-') && (
                            <button
                              type="button"
                              onClick={() => onReconcileTransaction(p)}
                              className="px-2 py-1 text-[11px] font-semibold border border-[#E5E5E5] bg-[#FFFFFF] hover:bg-[#F5F5F5] text-[#292929] rounded transition-colors cursor-pointer inline-flex items-center gap-1"
                            >
                              <RefreshCw className="w-3 h-3" />
                              <span>Đối soát giao dịch</span>
                            </button>
                          )}
                          {isVNPay &&
                            canRefund &&
                            onRefundTransaction &&
                            p.status === 'SUCCESS' &&
                            !isRefundPending &&
                            p.invoiceStatus === 'PAID' && (
                              <button
                                type="button"
                                onClick={() => onRefundTransaction(p)}
                                className="px-2 py-1 text-[11px] font-semibold text-[#B91C1C] hover:bg-[#B91C1C]/10 rounded border border-[#B91C1C]/30 transition-colors cursor-pointer inline-flex items-center gap-1"
                              >
                                <RotateCcw className="w-3 h-3" />
                                <span>Hoàn tiền</span>
                              </button>
                            )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* 3. Phân trang */}
        <div className="p-3 border-t border-[#E5E5E5] bg-[#FFFFFF] flex items-center justify-between text-xs text-[#777777]">
          <div>
            Hiển thị <span className="font-medium text-[#292929]">{paginatedPayments.length}</span> /{' '}
            <span className="font-medium text-[#292929]">{filteredPayments.length}</span> giao dịch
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

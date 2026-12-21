import React, { useState, useMemo } from 'react';
import {
  RotateCcw,
  ShieldAlert,
  AlertTriangle,
  CheckCircle2,
  FileText,
  Search,
} from 'lucide-react';
import { api } from '../../services/api';

interface RefundsTabProps {
  invoices: any[];
  loading: boolean;
  onRefresh: () => void;
  branchName?: string;
  canRefund?: boolean;
}

export const RefundsTab: React.FC<RefundsTabProps> = ({
  invoices,
  loading,
  onRefresh,
  branchName = 'Chi nhánh Quận 1',
  canRefund = false,
}) => {
  const [selectedInvoice, setSelectedInvoice] = useState<any | null>(null);
  const [refundReason, setRefundReason] = useState('');
  const [processing, setProcessing] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);

  // Lọc các hóa đơn đã được hoàn tiền (REFUNDED)
  const refundedInvoices = useMemo(() => {
    return invoices.filter((inv) => inv.status === 'REFUNDED');
  }, [invoices]);

  // Các hóa đơn có thể hoàn tiền (PAID)
  const refundableInvoices = useMemo(() => {
    return invoices.filter((inv) => inv.status === 'PAID');
  }, [invoices]);

  // Tổng số tiền đã hoàn
  const totalRefundedAmount = useMemo(() => {
    return refundedInvoices.reduce((sum, inv) => sum + Number(inv.finalAmount || 0), 0);
  }, [refundedInvoices]);

  const handleExecuteRefund = async () => {
    if (!selectedInvoice || !canRefund || processing) return;

    if (!refundReason.trim()) {
      setActionError('Vui lòng nhập lý do hoàn tiền hợp lệ trước khi xác nhận.');
      return;
    }

    try {
      setProcessing(true);
      setActionError(null);
      setActionSuccess(null);

      await api.refundInvoice(selectedInvoice.id, refundReason.trim());
      setActionSuccess(`Đã duyệt hoàn tiền thành công cho hóa đơn ${selectedInvoice.invoiceNumber}`);
      setSelectedInvoice(null);
      setRefundReason('');
      onRefresh();
    } catch (err: any) {
      console.error('Lỗi hoàn tiền hóa đơn:', err);
      setActionError(err.message || 'Lỗi khi xử lý hoàn tiền hóa đơn.');
    } finally {
      setProcessing(false);
    }
  };

  return (
    <div className="space-y-3">
      {/* 1. Header */}
      <div className="p-3.5 bg-[#FFFFFF] rounded border border-[#E5E5E5] shadow-2xs">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <RotateCcw className="w-4 h-4 text-[#C73535]" />
            <div className="text-sm font-semibold text-[#292929]">
              Quản Lý Yêu Cầu & Lịch Sử Hoàn Tiền Hóa Đơn
            </div>
          </div>
          <div className="text-right">
            <span className="text-xs text-[#777777] block">Tổng tiền đã hoàn:</span>
            <span className="font-mono font-bold text-sm text-[#C73535]">
              {totalRefundedAmount.toLocaleString('vi-VN')} đ
            </span>
          </div>
        </div>
      </div>

      {actionSuccess && (
        <div className="p-3 bg-[#27834A]/10 border border-[#27834A]/30 text-[#27834A] rounded text-xs flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 flex-shrink-0" />
          <span>{actionSuccess}</span>
        </div>
      )}

      {/* 1B. Danh sách hóa đơn PAID đủ điều kiện hoàn tiền (chỉ hiện với MANAGER / SUPER_ADMIN — DEF-FE-05) */}
      {canRefund && (
        <div className="bg-[#FFFFFF] rounded border border-[#E5E5E5] shadow-2xs overflow-hidden">
          <div className="bg-[#F7F7F7] px-3.5 py-2.5 border-b border-[#E5E5E5] flex items-center justify-between text-xs">
            <span className="font-semibold text-[#292929]">
              HÓA ĐƠN ĐÃ THANH TOÁN CÓ THỂ HOÀN TIỀN ({refundableInvoices.length} hóa đơn)
            </span>
            <span className="text-[#777777]">Chỉ cấp Quản lý</span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-[13px] border-collapse">
              <thead className="bg-[#F7F7F7] text-[#777777] font-semibold border-b border-[#E5E5E5]">
                <tr>
                  <th className="py-2 px-3">Mã hóa đơn</th>
                  <th className="py-2 px-3">Bàn</th>
                  <th className="py-2 px-3">Thời gian thanh toán</th>
                  <th className="py-2 px-3">Phương thức</th>
                  <th className="py-2 px-3 text-right">Tổng tiền</th>
                  <th className="py-2 px-3 text-right">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5E5E5]">
                {refundableInvoices.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-6 text-center text-xs text-[#777777]">
                      Không có hóa đơn đã thanh toán nào khả dụng để hoàn tiền.
                    </td>
                  </tr>
                ) : (
                  refundableInvoices.slice(0, 20).map((inv) => (
                    <tr key={inv.id} className="hover:bg-[#F7F7F7]">
                      <td className="py-2 px-3 font-mono font-semibold text-[#292929]">{inv.invoiceNumber}</td>
                      <td className="py-2 px-3 text-xs">Bàn {inv.session?.table?.code || '—'}</td>
                      <td className="py-2 px-3 text-xs text-[#777777]">
                        {new Date(inv.paidAt || inv.createdAt).toLocaleString('vi-VN')}
                      </td>
                      <td className="py-2 px-3 text-xs">{inv.paymentMethod}</td>
                      <td className="py-2 px-3 text-right font-mono font-bold text-[#8F2635]">
                        {Number(inv.finalAmount || 0).toLocaleString('vi-VN')} đ
                      </td>
                      <td className="py-2 px-3 text-right">
                        <button
                          type="button"
                          onClick={() => {
                            setActionError(null);
                            setRefundReason('');
                            setSelectedInvoice(inv);
                          }}
                          className="px-2.5 py-1 bg-[#C73535]/10 hover:bg-[#C73535] text-[#C73535] hover:text-[#FFFFFF] border border-[#C73535]/30 rounded text-xs font-semibold transition-colors cursor-pointer inline-flex items-center gap-1"
                        >
                          <RotateCcw className="w-3 h-3" />
                          <span>Hoàn tiền</span>
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* 2. Bảng lịch sử các hóa đơn đã hoàn tiền */}
      <div className="bg-[#FFFFFF] rounded border border-[#E5E5E5] shadow-2xs overflow-hidden">
        <div className="bg-[#F7F7F7] px-3.5 py-2.5 border-b border-[#E5E5E5] flex items-center justify-between text-xs">
          <span className="font-semibold text-[#777777]">
            LỊCH SỬ HOÀN TIỀN ĐÃ GHI NHẬN ({refundedInvoices.length} hóa đơn)
          </span>
          <span className="text-[#777777]">Đã lưu nhật ký</span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-[13px] border-collapse">
            <thead className="bg-[#F7F7F7] text-[#777777] font-semibold border-b border-[#E5E5E5]">
              <tr>
                <th className="py-2.5 px-3">Mã hóa đơn</th>
                <th className="py-2.5 px-3">Bàn</th>
                <th className="py-2.5 px-3">Thời gian lập</th>
                <th className="py-2.5 px-3">Phương thức gốc</th>
                <th className="py-2.5 px-3 text-right">Số tiền hoàn</th>
                <th className="py-2.5 px-3 text-center">Trạng thái</th>
                <th className="py-2.5 px-3">Lý do ghi nhận</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E5E5E5]">
              {refundedInvoices.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-[#777777]">
                    <CheckCircle2 className="w-8 h-8 text-[#27834A] mx-auto mb-2" />
                    <p className="font-semibold text-[#292929]">Không có giao dịch hoàn tiền nào</p>
                    <p className="text-xs mt-1">Toàn bộ các hóa đơn đã thanh toán đều ở trạng thái bình thường.</p>
                  </td>
                </tr>
              ) : (
                refundedInvoices.map((inv) => (
                  <tr key={inv.id} className="hover:bg-[#F7F7F7] transition-colors">
                    <td className="py-2.5 px-3 font-mono font-bold text-[#C73535]">
                      {inv.invoiceNumber}
                    </td>
                    <td className="py-2.5 px-3 font-medium text-[#292929]">
                      Bàn {inv.session?.table?.code || '—'}
                    </td>
                    <td className="py-2.5 px-3 text-xs text-[#777777]">
                      {new Date(inv.paidAt || inv.createdAt).toLocaleString('vi-VN')}
                    </td>
                    <td className="py-2.5 px-3 text-xs text-[#292929]">
                      {inv.paymentMethod}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono font-bold text-[#C73535]">
                      {Number(inv.finalAmount || 0).toLocaleString('vi-VN')} đ
                    </td>
                    <td className="py-2.5 px-3 text-center">
                      <span className="px-2 py-0.5 rounded text-[11px] font-semibold bg-[#C73535]/10 text-[#C73535] border border-[#C73535]/30">
                        REFUNDED
                      </span>
                    </td>
                    <td className="py-2.5 px-3 text-xs text-[#777777]">
                      Hoàn tiền theo phê duyệt của Quản lý nhà hàng
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* 3. Modal xác nhận hoàn tiền nếu tài khoản có quyền Quản lý */}
      {selectedInvoice && canRefund && (
        <div className="fixed inset-0 z-50 bg-[#292929]/50 flex items-center justify-center p-4">
          <div className="bg-[#FFFFFF] rounded border border-[#E5E5E5] shadow-lg w-full max-w-md p-5 space-y-4">
            <div className="flex items-center justify-between pb-2 border-b border-[#E5E5E5]">
              <span className="font-bold text-sm text-[#C73535] flex items-center gap-1.5">
                <RotateCcw className="w-4 h-4" />
                Duyệt Hoàn Tiền Hóa Đơn {selectedInvoice.invoiceNumber}
              </span>
              <button
                onClick={() => setSelectedInvoice(null)}
                className="text-[#777777] hover:text-[#292929] cursor-pointer"
              >
                ✕
              </button>
            </div>

            <div className="space-y-2 text-xs">
              <div className="p-3 bg-[#F7F7F7] rounded border border-[#E5E5E5] space-y-1">
                <div className="flex justify-between">
                  <span className="text-[#777777]">Bàn:</span>
                  <span className="font-semibold text-[#292929]">Bàn {selectedInvoice.session?.table?.code}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#777777]">Số tiền hoàn:</span>
                  <span className="font-mono font-bold text-[#C73535]">
                    {Number(selectedInvoice.finalAmount).toLocaleString('vi-VN')} đ
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#777777]">Phương thức ban đầu:</span>
                  <span className="font-semibold text-[#292929]">{selectedInvoice.paymentMethod}</span>
                </div>
              </div>

              <div>
                <label className="block text-[#777777] font-semibold mb-1">
                  Lý do hoàn tiền (Bắt buộc):
                </label>
                <textarea
                  rows={3}
                  value={refundReason}
                  onChange={(e) => setRefundReason(e.target.value)}
                  placeholder="Nhập lý do chi tiết (VD: Khách trả lại món, tính nhầm số lượng, khiếu nại chất lượng...)"
                  className="w-full p-2 bg-[#FFFFFF] border border-[#E5E5E5] rounded text-xs focus:outline-none focus:border-[#C73535]"
                />
              </div>

              {actionError && (
                <div className="p-2 bg-[#C73535]/10 text-[#C73535] rounded text-xs">
                  {actionError}
                </div>
              )}
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#E5E5E5]">
              <button
                type="button"
                onClick={() => setSelectedInvoice(null)}
                disabled={processing}
                className="px-3 py-1.5 border border-[#E5E5E5] bg-[#FFFFFF] hover:bg-[#F7F7F7] rounded text-xs font-semibold cursor-pointer"
              >
                Hủy
              </button>
              <button
                type="button"
                onClick={handleExecuteRefund}
                disabled={processing || !refundReason.trim()}
                className="px-3 py-1.5 bg-[#C73535] hover:bg-[#a82a2a] text-[#FFFFFF] rounded text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50"
              >
                {processing ? 'Đang duyệt...' : 'Xác nhận hoàn tiền'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

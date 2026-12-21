import React from 'react';
import {
  X,
  Printer,
  Receipt,
  UtensilsCrossed,
  Clock,
  Building2,
  CheckCircle2,
  RotateCcw,
} from 'lucide-react';

interface InvoiceDetailModalProps {
  invoice: any;
  onClose: () => void;
  onPrint: (invoice: any) => void;
  onOpenRefund?: (invoice: any) => void;
  canRefund?: boolean;
}

export const InvoiceDetailModal: React.FC<InvoiceDetailModalProps> = ({
  invoice,
  onClose,
  onPrint,
  onOpenRefund,
  canRefund = false,
}) => {
  if (!invoice) return null;

  // Lấy danh sách món từ session orders nếu có
  const orderedItems: any[] =
    invoice.session?.orders?.flatMap((o: any) => o.orderItems || o.items || []) || [];

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'PAID':
        return (
          <span className="px-2.5 py-1 rounded text-xs font-semibold bg-[#27834A]/10 text-[#27834A] border border-[#27834A]/30">
            Đã thanh toán
          </span>
        );
      case 'PENDING':
        return (
          <span className="px-2.5 py-1 rounded text-xs font-semibold bg-[#D69A24]/10 text-[#D69A24] border border-[#D69A24]/30">
            Chờ thanh toán
          </span>
        );
      case 'REFUNDED':
        return (
          <span className="px-2.5 py-1 rounded text-xs font-semibold bg-[#C73535]/10 text-[#C73535] border border-[#C73535]/30">
            Đã hoàn tiền
          </span>
        );
      case 'CANCELLED':
        return (
          <span className="px-2.5 py-1 rounded text-xs font-semibold bg-[#777777]/10 text-[#777777] border border-[#777777]/30">
            Đã hủy
          </span>
        );
      default:
        return (
          <span className="px-2.5 py-1 rounded text-xs font-semibold bg-[#777777]/10 text-[#777777]">
            {status}
          </span>
        );
    }
  };

  const getMethodLabel = (method: string) => {
    switch (method) {
      case 'CASH':
        return 'Tiền mặt tại quầy';
      case 'BANK_TRANSFER':
        return 'Chuyển khoản';
      case 'VNPAY':
        return 'Cổng thanh toán VNPay';
      case 'MOMO':
        return 'Ví điện tử MoMo';
      case 'CREDIT_CARD':
        return 'Quẹt thẻ máy POS';
      default:
        return method;
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-[#292929]/50 flex items-center justify-center p-4 overflow-y-auto">
      <div className="bg-[#FFFFFF] rounded border border-[#E5E5E5] shadow-lg w-full max-w-2xl overflow-hidden flex flex-col my-8">
        {/* Header Modal */}
        <div className="p-4 border-b border-[#E5E5E5] bg-[#FFFFFF] flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Receipt className="w-5 h-5 text-[#8F2635]" />
            <div>
              <div className="text-base font-bold text-[#292929]">
                Chi Tiết Hóa Đơn {invoice.invoiceNumber}
              </div>
              <div className="text-xs text-[#777777]">
                Bàn {invoice.session?.table?.code || 'Mang về'}
              </div>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1 text-[#777777] hover:text-[#292929] rounded transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Nội dung chi tiết */}
        <div className="p-5 space-y-4 max-h-[75vh] overflow-y-auto">
          {/* Thông tin metadata */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 p-3 bg-[#F7F7F7] rounded border border-[#E5E5E5] text-xs">
            <div>
              <span className="text-[#777777] block">Trạng thái:</span>
              <div className="mt-0.5">{getStatusBadge(invoice.status)}</div>
            </div>
            <div>
              <span className="text-[#777777] block">Phương thức:</span>
              <span className="font-semibold text-[#292929] block mt-0.5">
                {getMethodLabel(invoice.paymentMethod)}
              </span>
            </div>
            <div>
              <span className="text-[#777777] block">Thu ngân xử lý:</span>
              <span className="font-semibold text-[#292929] block mt-0.5">
                {invoice.cashier?.fullName || 'Thu ngân quầy'}
              </span>
            </div>
            <div>
              <span className="text-[#777777] block">Thời gian thanh toán:</span>
              <span className="font-semibold text-[#292929] block mt-0.5">
                {invoice.paidAt
                  ? new Date(invoice.paidAt).toLocaleString('vi-VN')
                  : new Date(invoice.createdAt).toLocaleString('vi-VN')}
              </span>
            </div>
          </div>

          {/* Danh sách món ăn trong hóa đơn */}
          <div className="border border-[#E5E5E5] rounded overflow-hidden">
            <div className="bg-[#F7F7F7] px-3 py-2 border-b border-[#E5E5E5] text-xs font-semibold text-[#777777] flex items-center justify-between">
              <span>BẢNG KÊ ĐƠN MÓN PHỤC VỤ</span>
              <span>{orderedItems.length} dòng món</span>
            </div>

            {orderedItems.length === 0 ? (
              <div className="p-6 text-center text-xs text-[#777777]">
                Thông tin chi tiết từng món được lưu tại phiên gọi món của bàn.
              </div>
            ) : (
              <table className="w-full text-left text-xs">
                <thead className="bg-[#F7F7F7] text-[#777777] font-semibold border-b border-[#E5E5E5]">
                  <tr>
                    <th className="py-2 px-3">Tên món</th>
                    <th className="py-2 px-3 text-center">SL</th>
                    <th className="py-2 px-3 text-right">Đơn giá</th>
                    <th className="py-2 px-3 text-right">Thành tiền</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E5E5E5]">
                  {orderedItems.map((itm: any, idx: number) => {
                    const price = Number(itm.itemPrice || itm.menuItem?.basePrice || 0);
                    const qty = Number(itm.quantity || 1);
                    return (
                      <tr key={idx} className="hover:bg-[#F7F7F7]">
                        <td className="py-2 px-3 text-[#292929] font-medium">
                          {itm.itemName || itm.menuItem?.name}
                          {itm.variantName && (
                            <span className="text-[11px] text-[#777777] ml-1">({itm.variantName})</span>
                          )}
                          {itm.notes && (
                            <span className="text-[10px] text-[#D69A24] block mt-0.5">Ghi chú: {itm.notes}</span>
                          )}
                        </td>
                        <td className="py-2 px-3 text-center font-mono font-medium text-[#292929]">
                          {qty}
                        </td>
                        <td className="py-2 px-3 text-right font-mono text-[#777777]">
                          {price.toLocaleString('vi-VN')} đ
                        </td>
                        <td className="py-2 px-3 text-right font-mono font-bold text-[#292929]">
                          {(price * qty).toLocaleString('vi-VN')} đ
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>

          {/* Bảng kê tính tiền chi tiết */}
          <div className="bg-[#F7F7F7] p-4 rounded border border-[#E5E5E5] space-y-2 text-xs">
            <div className="flex justify-between text-[#777777]">
              <span>Tổng tiền món ăn:</span>
              <span className="font-mono font-semibold text-[#292929]">
                {Number(invoice.subtotal || 0).toLocaleString('vi-VN')} đ
              </span>
            </div>
            <div className="flex justify-between text-[#777777]">
              <span>Thuế giá trị gia tăng VAT (8%):</span>
              <span className="font-mono font-semibold text-[#292929]">
                +{Number(invoice.taxAmount || 0).toLocaleString('vi-VN')} đ
              </span>
            </div>
            <div className="flex justify-between text-[#777777]">
              <span>Phí dịch vụ nhà hàng (5%):</span>
              <span className="font-mono font-semibold text-[#292929]">
                +{Number(invoice.serviceFeeAmount || 0).toLocaleString('vi-VN')} đ
              </span>
            </div>

            {Number(invoice.discountAmount || 0) > 0 && (
              <div className="flex justify-between text-[#27834A]">
                <span>Giảm giá khuyến mãi / Voucher:</span>
                <span className="font-mono font-bold">
                  -{Number(invoice.discountAmount || 0).toLocaleString('vi-VN')} đ
                </span>
              </div>
            )}

            {Number(invoice.depositDeducted || 0) > 0 && (
              <div className="flex justify-between text-[#2563eb]">
                <span>Khấu trừ tiền đặt cọc giữ chỗ:</span>
                <span className="font-mono font-bold">
                  -{Number(invoice.depositDeducted || 0).toLocaleString('vi-VN')} đ
                </span>
              </div>
            )}

            <div className="pt-2.5 border-t border-[#E5E5E5] flex justify-between items-baseline text-sm">
              <span className="font-bold text-[#292929]">TỔNG THỰC THU:</span>
              <span className="font-mono font-bold text-base text-[#8F2635]">
                {Number(invoice.finalAmount || 0).toLocaleString('vi-VN')} đ
              </span>
            </div>
          </div>

          {/* Lịch sử giao dịch liên quan */}
          {invoice.payments && invoice.payments.length > 0 && (
            <div className="border border-[#E5E5E5] rounded p-3 text-xs space-y-2 bg-[#FFFFFF]">
              <div className="font-semibold text-[#292929] flex items-center justify-between">
                <span>Nhật ký giao dịch ghi nhận</span>
                <span className="text-[11px] text-[#777777]">Idempotency Guard Enabled</span>
              </div>
              {invoice.payments.map((p: any) => (
                <div key={p.id} className="p-2 bg-[#F7F7F7] rounded flex items-center justify-between font-mono text-[11px]">
                  <div>
                    <span className="font-bold text-[#292929]">{p.transactionCode}</span>
                    <span className="text-[#777777] ml-2">({p.paymentMethod})</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-[#27834A] font-bold">
                      {Number(p.amount).toLocaleString('vi-VN')} đ
                    </span>
                    <span className="px-1.5 py-0.2 bg-[#27834A]/10 text-[#27834A] rounded text-[10px]">
                      {p.status}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Footer Actions */}
        <div className="p-4 border-t border-[#E5E5E5] bg-[#FFFFFF] flex items-center justify-between">
          <div>
            {invoice.status === 'PAID' && onOpenRefund && (
              <button
                type="button"
                onClick={() => onOpenRefund(invoice)}
                className="px-3 py-1.5 border border-[#C73535] text-[#C73535] hover:bg-[#C73535]/10 rounded text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
                title={canRefund ? 'Yêu cầu hoàn tiền hóa đơn' : 'Cần quyền Quản lý (Manager) để duyệt hoàn tiền'}
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Hoàn tiền hóa đơn</span>
              </button>
            )}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 border border-[#E5E5E5] bg-[#FFFFFF] hover:bg-[#F7F7F7] text-[#292929] rounded text-xs font-semibold transition-colors cursor-pointer"
            >
              Đóng
            </button>
            <button
              type="button"
              onClick={() => onPrint(invoice)}
              className="px-4 py-2 bg-[#8F2635] hover:bg-[#78202C] text-[#FFFFFF] rounded text-xs font-semibold shadow-xs flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>In Phiếu Thu POS</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

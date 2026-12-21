import React from 'react';
import {
  X,
  Printer,
  Receipt,
  Building2,
  CheckCircle2,
} from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';

interface InvoicePrintModalProps {
  invoice: any;
  onClose: () => void;
  branchName?: string;
}

export const InvoicePrintModal: React.FC<InvoicePrintModalProps> = ({
  invoice,
  onClose,
  branchName = 'Chi nhánh Quận 1',
}) => {
  if (!invoice) return null;

  const handlePrint = () => {
    window.print();
  };

  const orderedItems: any[] =
    invoice.session?.orders?.flatMap((o: any) => o.orderItems || o.items || []) || [];

  return (
    <div className="fixed inset-0 z-50 bg-[#292929]/50 flex items-center justify-center p-4 overflow-y-auto">
      <div className="bg-[#FFFFFF] rounded border border-[#E5E5E5] shadow-lg w-full max-w-lg overflow-hidden flex flex-col my-6">
        {/* Header Modal (Không in) */}
        <div className="p-3.5 border-b border-[#E5E5E5] bg-[#FFFFFF] flex items-center justify-between print:hidden">
          <div className="flex items-center gap-2">
            <Printer className="w-4 h-4 text-[#8F2635]" />
            <span className="text-sm font-bold text-[#292929]">
              Xem Trước Phiếu Thu POS — HĐ {invoice.invoiceNumber}
            </span>
          </div>
          <button
            onClick={onClose}
            className="p-1 text-[#777777] hover:text-[#292929] rounded cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Khổ in hóa đơn chuẩn POS 80mm */}
        <div className="p-6 bg-[#FFFFFF] text-xs space-y-4 max-h-[75vh] overflow-y-auto font-mono text-[#292929]">
          {/* Thông tin nhà hàng */}
          <div className="text-center space-y-1 pb-3 border-b border-dashed border-[#292929]">
            <h1 className="text-base font-bold tracking-wider font-sans">
              HƯƠNG VIỆT RESTAURANT
            </h1>
            <p className="text-[11px] font-sans text-[#777777]">
              Ẩm Thực Tinh Hoa Truyền Thống
            </p>
            <p className="text-[11px]">
              {branchName} — Hotline: 1900 6868
            </p>
          </div>

          {/* Tiêu đề phiếu */}
          <div className="text-center space-y-1">
            <h2 className="text-sm font-bold tracking-widest font-sans uppercase">
              PHIẾU THANH TOÁN
            </h2>
            <p className="text-[11px] text-[#777777]">
              (Hóa đơn bán lẻ dịch vụ ẩm thực)
            </p>
          </div>

          {/* Thông tin hóa đơn */}
          <div className="space-y-0.5 text-[11px] pt-1">
            <div className="flex justify-between">
              <span>Số HĐ:</span>
              <strong className="font-bold">{invoice.invoiceNumber}</strong>
            </div>
            <div className="flex justify-between">
              <span>Bàn ăn:</span>
              <strong className="font-bold">Bàn {invoice.session?.table?.code || 'Mang về'}</strong>
            </div>
            <div className="flex justify-between">
              <span>Thời gian in:</span>
              <span>
                {invoice.paidAt
                  ? new Date(invoice.paidAt).toLocaleString('vi-VN')
                  : new Date(invoice.createdAt).toLocaleString('vi-VN')}
              </span>
            </div>
            <div className="flex justify-between">
              <span>Thu ngân:</span>
              <span>{invoice.cashier?.fullName || 'Thu ngân tại quầy'}</span>
            </div>
            <div className="flex justify-between">
              <span>Phương thức:</span>
              <span>{invoice.paymentMethod}</span>
            </div>
          </div>

          {/* Bảng danh sách món */}
          <div className="border-t border-b border-dashed border-[#292929] py-2 space-y-1.5">
            <div className="grid grid-cols-12 font-bold text-[11px] pb-1 border-b border-dashed border-[#E5E5E5]">
              <span className="col-span-6">Tên món</span>
              <span className="col-span-2 text-center">SL</span>
              <span className="col-span-4 text-right">Thành tiền</span>
            </div>

            {orderedItems.length === 0 ? (
              <div className="py-2 text-center text-[11px] text-[#777777]">
                Đơn món phục vụ bàn {invoice.session?.table?.code}
              </div>
            ) : (
              orderedItems.map((itm: any, idx: number) => {
                const price = Number(itm.itemPrice || itm.menuItem?.basePrice || 0);
                const qty = Number(itm.quantity || 1);
                return (
                  <div key={idx} className="grid grid-cols-12 text-[11px]">
                    <span className="col-span-6 truncate pr-1">
                      {itm.itemName || itm.menuItem?.name}
                    </span>
                    <span className="col-span-2 text-center">{qty}</span>
                    <span className="col-span-4 text-right">
                      {(price * qty).toLocaleString('vi-VN')}
                    </span>
                  </div>
                );
              })
            )}
          </div>

          {/* Bảng kê số tiền */}
          <div className="space-y-1 text-[11px] pt-1">
            <div className="flex justify-between">
              <span>Tiền món ăn:</span>
              <span>{Number(invoice.subtotal || 0).toLocaleString('vi-VN')} đ</span>
            </div>
            <div className="flex justify-between">
              <span>Thuế VAT (8%):</span>
              <span>+{Number(invoice.taxAmount || 0).toLocaleString('vi-VN')} đ</span>
            </div>
            <div className="flex justify-between">
              <span>Phí dịch vụ (5%):</span>
              <span>+{Number(invoice.serviceFeeAmount || 0).toLocaleString('vi-VN')} đ</span>
            </div>

            {Number(invoice.discountAmount || 0) > 0 && (
              <div className="flex justify-between">
                <span>Giảm giá mã ưu đãi:</span>
                <span>-{Number(invoice.discountAmount || 0).toLocaleString('vi-VN')} đ</span>
              </div>
            )}

            {Number(invoice.depositDeducted || 0) > 0 && (
              <div className="flex justify-between">
                <span>Khấu trừ tiền cọc:</span>
                <span>-{Number(invoice.depositDeducted || 0).toLocaleString('vi-VN')} đ</span>
              </div>
            )}

            <div className="pt-2 border-t border-dashed border-[#292929] flex justify-between items-baseline text-xs">
              <span className="font-bold font-sans">TỔNG CỘNG:</span>
              <strong className="text-sm font-bold">
                {Number(invoice.finalAmount || 0).toLocaleString('vi-VN')} đ
              </strong>
            </div>
          </div>

          {/* Lời cảm ơn và chân trang */}
          <div className="pt-3 border-t border-dashed border-[#292929] text-center space-y-1 text-[10px]">
            <p className="font-sans font-medium">Cảm ơn Quý khách & Hẹn gặp lại!</p>
            <p className="text-[#777777]">Hóa đơn hợp lệ cho việc đối chiếu và tích điểm thành viên</p>
            <div className="pt-2 flex justify-center">
              <QRCodeSVG
                value={invoice.invoiceNumber || invoice.id}
                size={68}
                level="M"
              />
            </div>
            <p className="text-[9px] text-[#777777]">{invoice.invoiceNumber} • {invoice.id}</p>
          </div>
        </div>

        {/* Footer Actions (Không in) */}
        <div className="p-3.5 border-t border-[#E5E5E5] bg-[#FFFFFF] flex items-center justify-end gap-2 print:hidden">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 border border-[#E5E5E5] bg-[#FFFFFF] hover:bg-[#F7F7F7] text-[#292929] rounded text-xs font-semibold cursor-pointer"
          >
            Đóng
          </button>
          <button
            type="button"
            onClick={handlePrint}
            className="px-4 py-2 bg-[#8F2635] hover:bg-[#78202C] text-[#FFFFFF] rounded text-xs font-semibold shadow-xs flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>In Phiếu Thu</span>
          </button>
        </div>
      </div>
    </div>
  );
};

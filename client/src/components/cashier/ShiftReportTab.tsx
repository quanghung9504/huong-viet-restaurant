import React, { useMemo } from 'react';
import {
  FileText,
  Printer,
  DollarSign,
  Banknote,
  QrCode,
  CreditCard,
  Building2,
  Calendar,
  AlertTriangle,
  CheckCircle2,
} from 'lucide-react';

interface ShiftReportTabProps {
  invoices: any[];
  currentUserName?: string;
  branchName?: string;
  onPrintReport?: () => void;
}

export const ShiftReportTab: React.FC<ShiftReportTabProps> = ({
  invoices,
  currentUserName = 'Thu ngân',
  branchName = 'Chi nhánh Quận 1',
  onPrintReport = () => window.print(),
}) => {
  const todayStr = new Date().toISOString().slice(0, 10);

  // Chỉ lấy hóa đơn trong ngày hôm nay
  const todayInvoices = useMemo(() => {
    return invoices.filter((inv) => {
      const invDate = (inv.paidAt || inv.createdAt || '').slice(0, 10);
      return invDate === todayStr || !inv.paidAt;
    });
  }, [invoices, todayStr]);

  const paidInvoices = useMemo(() => {
    return todayInvoices.filter((inv) => inv.status === 'PAID');
  }, [todayInvoices]);

  const refundedInvoices = useMemo(() => {
    return todayInvoices.filter((inv) => inv.status === 'REFUNDED');
  }, [todayInvoices]);

  // Tổng doanh thu
  const totalRevenue = useMemo(() => {
    return paidInvoices.reduce((sum, inv) => sum + Number(inv.finalAmount || 0), 0);
  }, [paidInvoices]);

  // Doanh thu theo phương thức
  const cashPayments = useMemo(() => {
    const list = paidInvoices.filter((inv) => inv.paymentMethod === 'CASH');
    return {
      count: list.length,
      amount: list.reduce((sum, inv) => sum + Number(inv.finalAmount || 0), 0),
    };
  }, [paidInvoices]);

  const qrPayments = useMemo(() => {
    const list = paidInvoices.filter((inv) => inv.paymentMethod === 'BANK_TRANSFER');
    return {
      count: list.length,
      amount: list.reduce((sum, inv) => sum + Number(inv.finalAmount || 0), 0),
    };
  }, [paidInvoices]);

  const cardPayments = useMemo(() => {
    const list = paidInvoices.filter((inv) => inv.paymentMethod === 'CREDIT_CARD');
    return {
      count: list.length,
      amount: list.reduce((sum, inv) => sum + Number(inv.finalAmount || 0), 0),
    };
  }, [paidInvoices]);

  const onlinePayments = useMemo(() => {
    const list = paidInvoices.filter((inv) => ['VNPAY', 'MOMO'].includes(inv.paymentMethod));
    return {
      count: list.length,
      amount: list.reduce((sum, inv) => sum + Number(inv.finalAmount || 0), 0),
    };
  }, [paidInvoices]);

  const refundedTotal = useMemo(() => {
    return refundedInvoices.reduce((sum, inv) => sum + Number(inv.finalAmount || 0), 0);
  }, [refundedInvoices]);

  return (
    <div className="space-y-4">
      {/* 1. Header hành động */}
      <div className="p-3.5 bg-[#FFFFFF] rounded border border-[#E5E5E5] shadow-2xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <FileText className="w-4 h-4 text-[#8F2635]" />
          <div>
            <div className="text-sm font-semibold text-[#292929]">
              Báo Cáo Tổng Kết Ca Thu Ngân & Quyết Toán Hóa Đơn
            </div>
            <div className="text-xs text-[#777777]">
              Tổng hợp toàn bộ doanh thu thực tế phát sinh trong ngày làm việc theo phương thức thanh toán
            </div>
          </div>
        </div>

        <button
          onClick={onPrintReport}
          className="px-3.5 py-1.5 bg-[#8F2635] hover:bg-[#78202C] text-[#FFFFFF] rounded text-xs font-semibold shadow-xs flex items-center gap-1.5 transition-colors cursor-pointer self-start sm:self-auto"
        >
          <Printer className="w-3.5 h-3.5" />
          <span>In Báo Cáo Quyết Toán Ca</span>
        </button>
      </div>

      {/* 2. Phiếu báo cáo chi tiết */}
      <div className="bg-[#FFFFFF] p-6 rounded border border-[#E5E5E5] shadow-2xs max-w-3xl mx-auto space-y-5 print:shadow-none print:border-none">
        {/* Tiêu đề báo cáo */}
        <div className="text-center pb-4 border-b border-[#E5E5E5] space-y-1">
          <div className="text-xs font-semibold uppercase tracking-wider text-[#777777]">
            HỆ THỐNG NHÀ HÀNG HƯƠNG VIỆT
          </div>
          <h2 className="text-xl font-bold text-[#292929]">
            BÁO CÁO TỔNG KẾT DOANH THU CA THU NGÂN
          </h2>
          <div className="text-xs text-[#777777]">
            {branchName} • Ngày {new Date().toLocaleDateString('vi-VN')}
          </div>
        </div>

        {/* Thông tin ca làm việc */}
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 p-3 bg-[#F7F7F7] rounded border border-[#E5E5E5] text-xs">
          <div>
            <span className="text-[#777777] block">Thu ngân lập báo cáo:</span>
            <span className="font-semibold text-[#292929]">{currentUserName}</span>
          </div>
          <div>
            <span className="text-[#777777] block">Thời gian xuất báo cáo:</span>
            <span className="font-semibold text-[#292929]">{new Date().toLocaleString('vi-VN')}</span>
          </div>
          <div>
            <span className="text-[#777777] block">Trạng thái két:</span>
            <span className="font-semibold text-[#27834A]">Đã chốt sổ giao dịch</span>
          </div>
        </div>

        {/* Bảng phân tích chi tiết cơ cấu doanh thu */}
        <div className="border border-[#E5E5E5] rounded overflow-hidden">
          <div className="bg-[#F7F7F7] px-3.5 py-2 border-b border-[#E5E5E5] text-xs font-semibold text-[#777777]">
            CƠ CẤU DOANH THU THEO PHƯƠNG THỨC THANH TOÁN
          </div>
          <table className="w-full text-left text-xs border-collapse">
            <thead className="bg-[#F7F7F7] text-[#777777] font-semibold border-b border-[#E5E5E5]">
              <tr>
                <th className="py-2.5 px-3">Phương thức thanh toán</th>
                <th className="py-2.5 px-3 text-center">Số giao dịch</th>
                <th className="py-2.5 px-3 text-right">Tổng thực thu</th>
                <th className="py-2.5 px-3 text-right">Tỷ trọng</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E5E5E5]">
              <tr className="hover:bg-[#F7F7F7]">
                <td className="py-2.5 px-3 font-medium text-[#292929] flex items-center gap-2">
                  <Banknote className="w-3.5 h-3.5 text-[#27834A]" />
                  <span>Tiền mặt tại két (CASH)</span>
                </td>
                <td className="py-2.5 px-3 text-center font-mono">{cashPayments.count}</td>
                <td className="py-2.5 px-3 text-right font-mono font-bold text-[#292929]">
                  {cashPayments.amount.toLocaleString('vi-VN')} đ
                </td>
                <td className="py-2.5 px-3 text-right font-mono text-[#777777]">
                  {totalRevenue > 0 ? Math.round((cashPayments.amount / totalRevenue) * 100) : 0}%
                </td>
              </tr>
              <tr className="hover:bg-[#F7F7F7]">
                <td className="py-2.5 px-3 font-medium text-[#292929] flex items-center gap-2">
                  <QrCode className="w-3.5 h-3.5 text-[#2563eb]" />
                  <span>Chuyển khoản ngân hàng</span>
                </td>
                <td className="py-2.5 px-3 text-center font-mono">{qrPayments.count}</td>
                <td className="py-2.5 px-3 text-right font-mono font-bold text-[#292929]">
                  {qrPayments.amount.toLocaleString('vi-VN')} đ
                </td>
                <td className="py-2.5 px-3 text-right font-mono text-[#777777]">
                  {totalRevenue > 0 ? Math.round((qrPayments.amount / totalRevenue) * 100) : 0}%
                </td>
              </tr>
              <tr className="hover:bg-[#F7F7F7]">
                <td className="py-2.5 px-3 font-medium text-[#292929] flex items-center gap-2">
                  <CreditCard className="w-3.5 h-3.5 text-[#777777]" />
                  <span>Quẹt thẻ máy POS (CREDIT_CARD)</span>
                </td>
                <td className="py-2.5 px-3 text-center font-mono">{cardPayments.count}</td>
                <td className="py-2.5 px-3 text-right font-mono font-bold text-[#292929]">
                  {cardPayments.amount.toLocaleString('vi-VN')} đ
                </td>
                <td className="py-2.5 px-3 text-right font-mono text-[#777777]">
                  {totalRevenue > 0 ? Math.round((cardPayments.amount / totalRevenue) * 100) : 0}%
                </td>
              </tr>
              <tr className="hover:bg-[#F7F7F7]">
                <td className="py-2.5 px-3 font-medium text-[#292929] flex items-center gap-2">
                  <CreditCard className="w-3.5 h-3.5 text-[#8F2635]" />
                  <span>Cổng thanh toán online (VNPay / MoMo)</span>
                </td>
                <td className="py-2.5 px-3 text-center font-mono">{onlinePayments.count}</td>
                <td className="py-2.5 px-3 text-right font-mono font-bold text-[#292929]">
                  {onlinePayments.amount.toLocaleString('vi-VN')} đ
                </td>
                <td className="py-2.5 px-3 text-right font-mono text-[#777777]">
                  {totalRevenue > 0 ? Math.round((onlinePayments.amount / totalRevenue) * 100) : 0}%
                </td>
              </tr>
            </tbody>
            <tfoot className="bg-[#F7F7F7] font-semibold border-t border-[#E5E5E5]">
              <tr>
                <td className="py-2.5 px-3 text-[#292929]">TỔNG THỰC THU TRONG CA</td>
                <td className="py-2.5 px-3 text-center font-mono">{paidInvoices.length} HĐ</td>
                <td className="py-2.5 px-3 text-right font-mono font-bold text-sm text-[#8F2635]">
                  {totalRevenue.toLocaleString('vi-VN')} đ
                </td>
                <td className="py-2.5 px-3 text-right font-mono">100%</td>
              </tr>
            </tfoot>
          </table>
        </div>

        {/* Chỉ số hoàn tiền & Điều chỉnh */}
        <div className="grid grid-cols-2 gap-3 p-3 bg-[#F7F7F7] rounded border border-[#E5E5E5] text-xs">
          <div>
            <span className="text-[#777777] block">Hóa đơn hoàn tiền (REFUNDED):</span>
            <span className="font-mono font-bold text-[#C73535]">
              {refundedInvoices.length} HĐ ({refundedTotal.toLocaleString('vi-VN')} đ)
            </span>
          </div>
          <div>
            <span className="text-[#777777] block">Số hóa đơn thành công:</span>
            <span className="font-mono font-bold text-[#27834A]">
              {paidInvoices.length} hóa đơn hợp lệ
            </span>
          </div>
        </div>

        {/* Chữ ký xác nhận */}
        <div className="grid grid-cols-2 pt-6 text-center text-xs text-[#292929]">
          <div className="space-y-12">
            <span className="font-semibold uppercase block">Thu Ngân Trực Ca</span>
            <span className="text-[#777777] block">{currentUserName}</span>
          </div>
          <div className="space-y-12">
            <span className="font-semibold uppercase block">Quản Lý Phê Duyệt</span>
            <span className="text-[#777777] block">(Ký và ghi rõ họ tên)</span>
          </div>
        </div>
      </div>
    </div>
  );
};

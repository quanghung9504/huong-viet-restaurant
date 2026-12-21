import React, { useMemo } from 'react';
import {
  ShieldAlert,
  CalendarCheck,
  CheckCircle2,
  Receipt,
  FileText,
  Search,
  Building2,
} from 'lucide-react';

interface DepositsTabProps {
  invoices: any[];
  loading: boolean;
  onSelectInvoice: (invoice: any) => void;
  branchName?: string;
  userRole?: string;
}

export const DepositsTab: React.FC<DepositsTabProps> = ({
  invoices,
  loading,
  onSelectInvoice,
  branchName = 'Chi nhánh Quận 1',
  userRole = 'CASHIER',
}) => {
  const [searchQuery, setSearchQuery] = React.useState('');

  // Lọc các hóa đơn đã được khấu trừ tiền cọc
  const depositInvoices = useMemo(() => {
    return invoices.filter((inv) => Number(inv.depositDeducted || 0) > 0);
  }, [invoices]);

  const filteredInvoices = useMemo(() => {
    if (!searchQuery.trim()) return depositInvoices;
    const q = searchQuery.toLowerCase().trim();
    return depositInvoices.filter((inv) => {
      const matchInv = (inv.invoiceNumber || '').toLowerCase().includes(q);
      const matchTable = (inv.session?.table?.code || '').toLowerCase().includes(q);
      return matchInv || matchTable;
    });
  }, [depositInvoices, searchQuery]);

  // Tổng số tiền cọc đã khấu trừ
  const totalDeducted = useMemo(() => {
    return depositInvoices.reduce((sum, inv) => sum + Number(inv.depositDeducted || 0), 0);
  }, [depositInvoices]);

  const isCashierRole = userRole === 'CASHIER';

  return (
    <div className="space-y-3">
      {/* 1. Header */}
      <div className="p-3.5 bg-[#FFFFFF] rounded border border-[#E5E5E5] shadow-2xs">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <CalendarCheck className="w-4 h-4 text-[#8F2635]" />
            <div className="text-sm font-semibold text-[#292929]">
              Quản Lý Tiền Đặt Cọc & Đối Chiếu Hóa Đơn
            </div>
          </div>
          <div className="text-right">
            <span className="text-xs text-[#777777] block">Tổng tiền cọc đã khấu trừ:</span>
            <span className="font-mono font-bold text-sm text-[#8F2635]">
              {totalDeducted.toLocaleString('vi-VN')} đ
            </span>
          </div>
        </div>
      </div>

      {/* 2. Thanh tìm kiếm */}
      <div className="p-3 bg-[#FFFFFF] rounded border border-[#E5E5E5] shadow-2xs flex items-center justify-between">
        <div className="relative flex-1 max-w-sm">
          <Search className="w-4 h-4 text-[#777777] absolute left-2.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Tìm theo mã hóa đơn, tên bàn..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-8 pr-3 py-1.5 text-xs bg-[#F7F7F7] border border-[#E5E5E5] rounded text-[#292929] focus:outline-none focus:border-[#8F2635]"
          />
        </div>
        <span className="text-xs text-[#777777]">
          Tìm thấy <strong className="text-[#292929]">{filteredInvoices.length}</strong> hóa đơn có cọc
        </span>
      </div>

      {/* 3. Bảng đối chiếu tiền cọc */}
      <div className="bg-[#FFFFFF] rounded border border-[#E5E5E5] shadow-2xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-[13px] border-collapse">
            <thead className="bg-[#F7F7F7] text-[#777777] font-semibold border-b border-[#E5E5E5]">
              <tr>
                <th className="py-2.5 px-3">Mã hóa đơn</th>
                <th className="py-2.5 px-3">Bàn ăn</th>
                <th className="py-2.5 px-3">Thời gian thanh toán</th>
                <th className="py-2.5 px-3 text-right">Tổng tiền món</th>
                <th className="py-2.5 px-3 text-right">Tiền cọc khấu trừ</th>
                <th className="py-2.5 px-3 text-right">Thực thu còn lại</th>
                <th className="py-2.5 px-3 text-center">Trạng thái đối chiếu</th>
                <th className="py-2.5 px-3 text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E5E5E5]">
              {filteredInvoices.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-12 text-center text-[#777777]">
                    <FileText className="w-8 h-8 text-[#E5E5E5] mx-auto mb-2" />
                    <p className="font-semibold text-[#292929]">Chưa có hóa đơn nào khấu trừ tiền cọc</p>
                    <p className="text-xs mt-1">Khi khách đặt bàn có đặt cọc đến ăn và tính tiền, tiền cọc sẽ được trừ trực tiếp vào hóa đơn.</p>
                  </td>
                </tr>
              ) : (
                filteredInvoices.map((inv) => (
                  <tr key={inv.id} className="hover:bg-[#F7F7F7] transition-colors">
                    <td className="py-2.5 px-3 font-mono font-bold text-[#8F2635]">
                      {inv.invoiceNumber}
                    </td>
                    <td className="py-2.5 px-3 font-medium text-[#292929]">
                      Bàn {inv.session?.table?.code || '—'}
                    </td>
                    <td className="py-2.5 px-3 text-xs text-[#777777]">
                      {new Date(inv.paidAt || inv.createdAt).toLocaleString('vi-VN')}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono text-[#777777]">
                      {Number(inv.subtotal || 0).toLocaleString('vi-VN')} đ
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono font-bold text-[#2563eb]">
                      -{Number(inv.depositDeducted || 0).toLocaleString('vi-VN')} đ
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono font-bold text-[#292929]">
                      {Number(inv.finalAmount || 0).toLocaleString('vi-VN')} đ
                    </td>
                    <td className="py-2.5 px-3 text-center">
                      <span className="px-2 py-0.5 rounded text-[11px] font-semibold bg-[#27834A]/10 text-[#27834A] border border-[#27834A]/30">
                        Đã đối chiếu vào HĐ
                      </span>
                    </td>
                    <td className="py-2.5 px-3 text-right">
                      <button
                        type="button"
                        onClick={() => onSelectInvoice(inv)}
                        className="px-2.5 py-1 text-xs border border-[#E5E5E5] bg-[#FFFFFF] hover:bg-[#F7F7F7] text-[#8F2635] rounded font-semibold transition-colors cursor-pointer"
                      >
                        Xem HĐ
                      </button>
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

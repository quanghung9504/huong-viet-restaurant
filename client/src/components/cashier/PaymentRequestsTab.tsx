import React, { useMemo } from 'react';
import {
  Clock,
  ArrowRight,
  BellRing,
  CheckCircle2,
  AlertTriangle,
  RefreshCw,
  CreditCard,
} from 'lucide-react';

interface PaymentRequestsTabProps {
  tables: any[];
  pendingPaymentTables: any[];
  loading: boolean;
  onOpenCheckout: (tableCode: string) => void;
  onRefresh: () => void;
  branchName?: string;
}

export const PaymentRequestsTab: React.FC<PaymentRequestsTabProps> = ({
  tables,
  pendingPaymentTables,
  loading,
  onOpenCheckout,
  onRefresh,
  branchName = 'Chi nhánh Quận 1',
}) => {
  return (
    <div className="space-y-3">
      {/* 1. Header giải thích luồng realtime */}
      <div className="p-3.5 bg-[#FFFFFF] rounded border border-[#E5E5E5] shadow-2xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <Clock className="w-4 h-4 text-[#D69A24]" />
          <div>
            <div className="text-sm font-semibold text-[#292929]">
              Hàng đợi yêu cầu thanh toán tại bàn (Live Queue)
            </div>
            <div className="text-xs text-[#777777]">
              Cập nhật tức thời qua Socket.IO khi thực khách hoặc nhân viên bấm "Yêu cầu thanh toán"
            </div>
          </div>
        </div>

        <button
          onClick={onRefresh}
          disabled={loading}
          className="px-3 py-1.5 bg-[#FFFFFF] hover:bg-[#F7F7F7] border border-[#E5E5E5] text-[#292929] rounded text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer self-start sm:self-auto"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Làm mới danh sách</span>
        </button>
      </div>

      {/* 2. Danh sách các bàn đang chờ xử lý */}
      <div className="bg-[#FFFFFF] rounded border border-[#E5E5E5] shadow-2xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-[13px] border-collapse">
            <thead className="bg-[#F7F7F7] text-[#777777] font-semibold border-b border-[#E5E5E5]">
              <tr>
                <th className="py-2.5 px-3">Mã bàn</th>
                <th className="py-2.5 px-3">Khu vực / Tầng</th>
                <th className="py-2.5 px-3 text-center">Số khách</th>
                <th className="py-2.5 px-3 text-center">Số lượng món</th>
                <th className="py-2.5 px-3">Thời gian mở phiên</th>
                <th className="py-2.5 px-3 text-center">Trạng thái yêu cầu</th>
                <th className="py-2.5 px-3 text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E5E5E5]">
              {pendingPaymentTables.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-[#777777]">
                    <CheckCircle2 className="w-8 h-8 text-[#27834A] mx-auto mb-2" />
                    <p className="font-semibold text-[#292929]">Hiện không có bàn nào đang chờ thanh toán</p>
                    <p className="text-xs mt-1">Khi khách hàng hoặc bồi bàn gửi yêu cầu tính tiền, danh sách sẽ hiển thị tại đây.</p>
                  </td>
                </tr>
              ) : (
                pendingPaymentTables.map((tbl) => {
                  const activeSession = tbl.serviceSessions?.find(
                    (s: any) => s.status === 'PAYMENT_PENDING'
                  );
                  const orderCount = activeSession?.orders?.length || 0;
                  const guestCount = activeSession?.guestCount || tbl.capacity || 2;

                  return (
                    <tr key={tbl.id} className="hover:bg-[#F7F7F7] transition-colors">
                      <td className="py-2.5 px-3 font-mono font-bold text-[#8F2635] text-sm">
                        Bàn {tbl.code}
                      </td>
                      <td className="py-2.5 px-3 text-xs text-[#292929]">
                        {tbl.area?.name || 'Sảnh chính'} (Tầng {tbl.area?.floor || 1})
                      </td>
                      <td className="py-2.5 px-3 text-center font-mono font-medium text-[#292929]">
                        {guestCount} khách
                      </td>
                      <td className="py-2.5 px-3 text-center font-mono text-[#777777]">
                        {orderCount} đơn gọi
                      </td>
                      <td className="py-2.5 px-3 text-xs text-[#777777]">
                        {activeSession?.openedAt
                          ? new Date(activeSession.openedAt).toLocaleTimeString('vi-VN', {
                              hour: '2-digit',
                              minute: '2-digit',
                            })
                          : '—'}
                      </td>
                      <td className="py-2.5 px-3 text-center">
                        <span className="px-2 py-0.5 rounded text-[11px] font-semibold bg-[#D69A24]/10 text-[#D69A24] border border-[#D69A24]/30">
                          Khách yêu cầu tính tiền
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-right">
                        <button
                          type="button"
                          onClick={() => onOpenCheckout(tbl.code)}
                          className="px-3 py-1 bg-[#8F2635] hover:bg-[#78202C] text-[#FFFFFF] rounded text-xs font-semibold shadow-xs flex items-center gap-1.5 transition-colors cursor-pointer inline-flex"
                        >
                          <CreditCard className="w-3.5 h-3.5" />
                          <span>Tính tiền ngay</span>
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

import React, { useState, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Search,
  AlertCircle,
  CheckCircle2,
  Phone,
  Home,
  ChevronRight,
  Clock,
  Calendar,
  MapPin,
  Users,
} from 'lucide-react';
import { api } from '../services/api';
import { Reservation } from '../types';
import { useDocumentTitle } from '../hooks/useDocumentTitle';
import { SYSTEM_SHORT_NAME } from '../utils/pageTitle';

export const LookupPage: React.FC = () => {
  useDocumentTitle(
    `Tra cứu đặt bàn | ${SYSTEM_SHORT_NAME}`,
    'Tra cứu thông tin trạng thái đặt bàn trực tuyến bằng mã đặt bàn và số điện thoại.'
  );

  const [searchParams] = useSearchParams();
  const [code, setCode] = useState(searchParams.get('code') || '');
  const [phone, setPhone] = useState(searchParams.get('phone') || '');
  const [reservation, setReservation] = useState<Reservation | null>(null);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [cancelModalOpen, setCancelModalOpen] = useState(false);
  const [cancelReason, setCancelReason] = useState('');
  const [confirmPhone, setConfirmPhone] = useState('');
  const [cancelErrorMsg, setCancelErrorMsg] = useState('');
  const [cancelSuccess, setCancelSuccess] = useState(false);

  const fetchLookup = async (lookupCode: string, lookupPhone: string) => {
    const trimmedCode = lookupCode.trim().toUpperCase();
    const digitsPhone = lookupPhone.replace(/\D/g, '');
    if (!trimmedCode || digitsPhone.length < 9) {
      setErrorMsg('Vui lòng nhập đầy đủ mã đặt bàn và số điện thoại đã dùng khi đặt bàn (tối thiểu 9 số).');
      return;
    }
    try {
      setLoading(true);
      setErrorMsg('');
      setCancelSuccess(false);
      setReservation(null);
      const data = await api.lookupReservation(trimmedCode, lookupPhone.trim());
      setReservation(data);
      setConfirmPhone(lookupPhone.trim());
    } catch (err: any) {
      setErrorMsg(err.message || 'Không tìm thấy thông tin đặt bàn khớp với mã và số điện thoại đã nhập.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const queryCode = searchParams.get('code');
    const queryPhone = searchParams.get('phone');
    if (queryCode) setCode(queryCode.toUpperCase());
    if (queryPhone) setPhone(queryPhone);
    if (queryCode && queryPhone) {
      fetchLookup(queryCode, queryPhone);
    }
  }, [searchParams]);

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    fetchLookup(code, phone);
  };

  const handleCancelReservation = async () => {
    if (!reservation) return;
    setCancelErrorMsg('');
    try {
      setLoading(true);
      await api.cancelLookupReservation(
        reservation.reservationCode,
        confirmPhone.trim() || phone.trim(),
        cancelReason || 'Khách chủ động hủy qua tra cứu trực tuyến'
      );
      setCancelModalOpen(false);
      setCancelReason('');
      await fetchLookup(reservation.reservationCode, confirmPhone.trim() || phone.trim());
      setCancelSuccess(true);
    } catch (err: any) {
      setCancelErrorMsg(err.message || 'Không thể hủy đặt bàn. Vui lòng kiểm tra lại số điện thoại hoặc thời hạn hủy.');
    } finally {
      setLoading(false);
    }
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'CONFIRMED':
        return <span className="px-2.5 py-0.5 bg-[#1E6F43]/10 text-[#1E6F43] border border-[#1E6F43]/30 text-xs font-medium rounded">Đã Xác Nhận</span>;
      case 'CHECKED_IN':
        return <span className="px-2.5 py-0.5 bg-[#8F2635]/10 text-[#8F2635] border border-[#8F2635]/30 text-xs font-medium rounded">Đã Vào Bàn</span>;
      case 'PENDING':
        return <span className="px-2.5 py-0.5 bg-[#D97706]/10 text-[#D97706] border border-[#D97706]/30 text-xs font-medium rounded">Chờ Xác Nhận</span>;
      case 'COMPLETED':
        return <span className="px-2.5 py-0.5 bg-[#F5F5F5] text-[#777777] border border-[#E5E5E5] text-xs font-medium rounded">Đã Hoàn Tất</span>;
      case 'NO_SHOW':
        return <span className="px-2.5 py-0.5 bg-[#B91C1C]/10 text-[#B91C1C] border border-[#B91C1C]/30 text-xs font-medium rounded">Quá Hạn / Không Đến</span>;
      case 'CANCELLED':
        return <span className="px-2.5 py-0.5 bg-[#B91C1C]/10 text-[#B91C1C] border border-[#B91C1C]/30 text-xs font-medium rounded">Đã Hủy</span>;
      default:
        return <span className="px-2.5 py-0.5 bg-[#F5F5F5] text-[#777777] border border-[#E5E5E5] text-xs font-medium rounded">{status}</span>;
    }
  };

  return (
    <div className="min-h-[75vh] bg-[#FAF8F5] text-[#292929] py-8 px-4 sm:px-6 lg:px-8 space-y-5">
      <div className="max-w-2xl mx-auto flex items-center gap-2 text-xs text-[#777777]">
        <Home className="w-3.5 h-3.5" />
        <ChevronRight className="w-3 h-3 text-[#D4D4D4]" />
        <span>Trang chủ</span>
        <ChevronRight className="w-3 h-3 text-[#D4D4D4]" />
        <span className="text-[#292929] font-medium">Tra cứu đặt bàn</span>
      </div>

      <div className="max-w-2xl mx-auto space-y-4">
        <div className="text-center">
          <h1 className="text-2xl font-bold text-[#263B35]">
            Tra Cứu Thông Tin Đặt Bàn
          </h1>
          <p className="text-xs sm:text-sm text-[#6B7280] mt-1">
            Nhập đồng thời mã đặt bàn và số điện thoại đã đăng ký để bảo mật thông tin lịch hẹn của quý khách.
          </p>
        </div>

        {/* Search Form requiring BOTH Code + Phone */}
        <div className="bg-white p-4 sm:p-5 rounded-xl border border-[#E5E7EB] shadow-2xs">
          <form onSubmit={handleSearch} className="grid grid-cols-1 sm:grid-cols-12 gap-3">
            <div className="sm:col-span-5 relative">
              <Search className="w-4 h-4 text-[#777777] absolute left-3 top-3" />
              <input
                type="text"
                required
                placeholder="Mã đặt bàn (VD: RES-...)"
                value={code}
                onChange={(e) => setCode(e.target.value.toUpperCase())}
                className="w-full h-10 pl-9 pr-3 rounded-lg bg-[#F7F7F7] border border-[#E5E7EB] text-xs font-mono font-semibold text-[#292929] focus:outline-none focus:border-[#8F2635]"
              />
            </div>
            <div className="sm:col-span-4 relative">
              <Phone className="w-4 h-4 text-[#777777] absolute left-3 top-3" />
              <input
                type="tel"
                required
                placeholder="Số điện thoại đặt bàn"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="w-full h-10 pl-9 pr-3 rounded-lg bg-[#F7F7F7] border border-[#E5E7EB] text-xs text-[#292929] focus:outline-none focus:border-[#8F2635]"
              />
            </div>
            <div className="sm:col-span-3">
              <button
                type="submit"
                disabled={loading}
                className="w-full h-10 px-4 bg-[#8F2635] hover:bg-[#70202D] text-white rounded-lg text-xs font-semibold transition-colors cursor-pointer disabled:opacity-60"
              >
                {loading ? 'Đang tra cứu...' : 'Tra Cứu'}
              </button>
            </div>
          </form>
        </div>

        {cancelSuccess && (
          <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
            <span>Đã hủy lịch đặt bàn thành công.</span>
          </div>
        )}

        {errorMsg && (
          <div className="p-3.5 rounded-xl bg-[#B91C1C]/10 border border-[#B91C1C]/30 text-[#B91C1C] text-xs flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        {reservation && (
          <div className="bg-white rounded-xl border border-[#E5E7EB] p-5 shadow-2xs space-y-4">
            <div className="flex items-center justify-between border-b border-[#E5E7EB] pb-3">
              <div>
                <span className="text-[11px] font-mono text-[#6B7280] uppercase block">Mã đặt bàn</span>
                <span className="text-base font-bold font-mono text-[#8F2635]">{reservation.reservationCode}</span>
              </div>
              {getStatusBadge(reservation.status)}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 text-xs">
              <div>
                <span className="text-[#6B7280] block text-[11px]">Họ tên khách</span>
                <strong className="text-[#292929] text-sm">{reservation.guestName}</strong>
              </div>
              <div>
                <span className="text-[#6B7280] block text-[11px] flex items-center gap-1">
                  <Users className="w-3 h-3" /> Số lượng khách
                </span>
                <strong className="text-[#292929] text-sm">{reservation.guestCount} khách</strong>
              </div>
              <div>
                <span className="text-[#6B7280] block text-[11px] flex items-center gap-1">
                  <Calendar className="w-3 h-3" /> Thời gian hẹn
                </span>
                <strong className="text-[#292929]">
                  {new Date(reservation.reservationTime).toLocaleString('vi-VN', {
                    timeZone: 'Asia/Ho_Chi_Minh',
                    year: 'numeric',
                    month: '2-digit',
                    day: '2-digit',
                    hour: '2-digit',
                    minute: '2-digit',
                  })}
                  {reservation.durationMinutes ? ` (${reservation.durationMinutes} phút)` : ''}
                </strong>
              </div>
              <div>
                <span className="text-[#6B7280] block text-[11px] flex items-center gap-1">
                  <MapPin className="w-3 h-3" /> Chi nhánh
                </span>
                <strong className="text-[#292929]">{reservation.branch?.name || 'Hương Việt'}</strong>
                {reservation.branch?.address && (
                  <span className="block text-[11px] text-[#6B7280] mt-0.5">{reservation.branch.address}</span>
                )}
              </div>
              {reservation.table && (
                <div>
                  <span className="text-[#6B7280] block text-[11px]">Vị trí bàn dự kiến</span>
                  <strong className="text-[#263B35]">
                    Bàn {reservation.table.code}
                    {reservation.table.area?.name ? ` • ${reservation.table.area.name}` : ''}
                  </strong>
                </div>
              )}
              {Number(reservation.depositAmount || 0) > 0 && (
                <div>
                  <span className="text-[#6B7280] block text-[11px] flex items-center gap-1">
                    <Clock className="w-3 h-3" /> Tiền đặt cọc
                  </span>
                  <strong className={reservation.depositPaid ? 'text-emerald-700' : 'text-amber-700'}>
                    {Number(reservation.depositAmount).toLocaleString('vi-VN')}đ (
                    {reservation.depositPaid ? 'Đã xác nhận' : 'Chờ xác nhận'})
                  </strong>
                </div>
              )}
            </div>

            {reservation.specialRequests && (
              <div className="p-3 rounded-lg bg-[#F7F7F7] border border-[#E5E7EB] text-xs text-[#4B5563]">
                <strong className="text-[#292929] block mb-0.5">Ghi chú & Món đặt trước:</strong>
                <span>{reservation.specialRequests}</span>
              </div>
            )}

            {(reservation.status === 'CONFIRMED' || reservation.status === 'PENDING') && (
              <div className="pt-3 border-t border-[#E5E7EB] text-right">
                <button
                  type="button"
                  onClick={() => {
                    setCancelErrorMsg('');
                    setCancelModalOpen(true);
                  }}
                  className="h-9 px-4 text-xs font-semibold text-[#B91C1C] border border-[#B91C1C]/30 hover:bg-[#B91C1C]/10 rounded-lg transition-colors cursor-pointer"
                >
                  Hủy đặt bàn này
                </button>
              </div>
            )}
          </div>
        )}

        {cancelModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#292929]/50">
            <div className="bg-white border border-[#E5E7EB] rounded-xl p-5 max-w-sm w-full space-y-3 shadow-lg">
              <h3 className="text-sm font-bold text-[#292929]">Xác Nhận Hủy Đặt Bàn</h3>
              <p className="text-xs text-[#6B7280]">
                Nhập số điện thoại đặt bàn để xác thực yêu cầu hủy (trước giờ hẹn ít nhất 2 giờ).
              </p>
              {cancelErrorMsg && (
                <div className="p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{cancelErrorMsg}</span>
                </div>
              )}
              <input
                type="tel"
                placeholder="Số điện thoại đã dùng đặt bàn"
                value={confirmPhone}
                onChange={(e) => setConfirmPhone(e.target.value)}
                className="w-full h-9 px-3 bg-[#F7F7F7] border border-[#E5E7EB] rounded-lg text-xs focus:outline-none focus:border-[#8F2635]"
              />
              <textarea
                rows={2}
                placeholder="Lý do hủy..."
                value={cancelReason}
                onChange={(e) => setCancelReason(e.target.value)}
                className="w-full p-2.5 bg-[#F7F7F7] border border-[#E5E7EB] rounded-lg text-xs focus:outline-none focus:border-[#8F2635]"
              />
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setCancelModalOpen(false)}
                  className="h-9 px-3.5 bg-white border border-[#E5E7EB] rounded-lg text-xs font-medium text-[#292929]"
                >
                  Đóng
                </button>
                <button
                  type="button"
                  disabled={loading}
                  onClick={handleCancelReservation}
                  className="h-9 px-3.5 bg-[#B91C1C] hover:bg-[#991B1B] text-white rounded-lg text-xs font-semibold disabled:opacity-60"
                >
                  {loading ? 'Đang xử lý...' : 'Xác nhận hủy'}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

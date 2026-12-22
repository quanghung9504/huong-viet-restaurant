import React, { useState, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Search, Calendar, Users, MapPin, AlertCircle, XCircle, Clock, Home, ChevronRight } from 'lucide-react';
import { api } from '../services/api';
import { Reservation } from '../types';
import { useDocumentTitle } from '../hooks/useDocumentTitle';
import { SYSTEM_SHORT_NAME } from '../utils/pageTitle';

export const LookupPage: React.FC = () => {
  useDocumentTitle(
    `Tra cứu đặt bàn | ${SYSTEM_SHORT_NAME}`,
    'Tra cứu thông tin trạng thái đặt bàn trực tuyến theo mã số.'
  );

  const [searchParams] = useSearchParams();
  const [code, setCode] = useState(searchParams.get('code') || '');
  const [reservation, setReservation] = useState<Reservation | null>(null);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [cancelModalOpen, setCancelModalOpen] = useState(false);
  const [cancelReason, setCancelReason] = useState('');
  const [confirmPhone, setConfirmPhone] = useState('');
  const [cancelSuccess, setCancelSuccess] = useState(false);

  const fetchLookup = async (lookupCode: string) => {
    if (!lookupCode.trim()) return;
    try {
      setLoading(true);
      setErrorMsg('');
      setReservation(null);
      const data = await api.lookupReservation(lookupCode.trim());
      setReservation(data);
    } catch (err: any) {
      setErrorMsg(err.message || 'Không tìm thấy thông tin đặt bàn');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const queryCode = searchParams.get('code');
    if (queryCode) {
      setCode(queryCode);
      fetchLookup(queryCode);
    }
  }, [searchParams]);

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    fetchLookup(code);
  };

  const handleCancelReservation = async () => {
    if (!reservation) return;
    try {
      setLoading(true);
      await api.cancelLookupReservation(
        reservation.reservationCode,
        confirmPhone.trim(),
        cancelReason || 'Khách chủ động hủy qua tra cứu trực tuyến'
      );
      setCancelSuccess(true);
      setCancelModalOpen(false);
      setConfirmPhone('');
      fetchLookup(reservation.reservationCode);
    } catch (err: any) {
      setErrorMsg(err.message || 'Lỗi khi hủy đặt bàn');
    } finally {
      setLoading(false);
    }
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'CONFIRMED':
        return <span className="px-2 py-0.5 bg-[#27834A]/10 text-[#27834A] border border-[#27834A]/30 text-[10px] font-medium rounded">Đã Xác Nhận</span>;
      case 'CHECKED_IN':
        return <span className="px-2 py-0.5 bg-[#8F2635]/10 text-[#8F2635] border border-[#8F2635]/30 text-[10px] font-medium rounded">Đã Vào Bàn</span>;
      case 'PENDING':
        return <span className="px-2 py-0.5 bg-[#D69A24]/10 text-[#D69A24] border border-[#D69A24]/30 text-[10px] font-medium rounded">Chờ Xác Nhận</span>;
      case 'COMPLETED':
        return <span className="px-2 py-0.5 bg-[#F7F7F7] text-[#777777] border border-[#E5E5E5] text-[10px] font-medium rounded">Đã Hoàn Tất</span>;
      case 'NO_SHOW':
        return <span className="px-2 py-0.5 bg-[#C73535]/10 text-[#C73535] border border-[#C73535]/30 text-[10px] font-medium rounded">Quá Hạn / Không Đến</span>;
      case 'CANCELLED':
        return <span className="px-2 py-0.5 bg-[#C73535]/10 text-[#C73535] border border-[#C73535]/30 text-[10px] font-medium rounded">Đã Hủy</span>;
      default:
        return <span className="px-2 py-0.5 bg-[#F7F7F7] text-[#777777] border border-[#E5E5E5] text-[10px] font-medium rounded">{status}</span>;
    }
  };

  return (
    <div className="min-h-screen bg-[#F7F7F7] text-[#292929] py-8 px-4 sm:px-6 lg:px-8 space-y-4">
      {/* Breadcrumb */}
      <div className="max-w-2xl mx-auto flex items-center gap-2 text-xs text-[#777777]">
        <Home className="w-3.5 h-3.5" />
        <ChevronRight className="w-3 h-3 text-[#CCCCCC]" />
        <span>Trang chủ</span>
        <ChevronRight className="w-3 h-3 text-[#CCCCCC]" />
        <span className="text-[#292929] font-medium">Tra cứu đặt bàn</span>
      </div>

      <div className="max-w-2xl mx-auto space-y-4">
        {/* Header */}
        <div className="text-center">
          <h1 className="text-xl font-semibold text-[#292929]">
            Kiểm Tra Thông Tin Đặt Bàn
          </h1>
          <p className="text-xs text-[#777777] mt-0.5">
            Nhập mã đặt bàn của quý khách (VD: RES-202610-8472) để xem chi tiết hoặc thay đổi.
          </p>
        </div>

        {/* Search Bar */}
        <div className="bg-[#FFFFFF] p-3 rounded border border-[#E5E5E5] shadow-none">
          <form onSubmit={handleSearch} className="flex gap-2">
            <div className="relative flex-1">
              <Search className="w-3.5 h-3.5 text-[#777777] absolute left-3 top-2.5" />
              <input
                type="text"
                placeholder="Nhập mã đặt bàn..."
                value={code}
                onChange={(e) => setCode(e.target.value.toUpperCase())}
                className="w-full h-8 pl-8 pr-3 rounded bg-[#F7F7F7] border border-[#E5E5E5] text-xs font-mono font-medium text-[#292929] focus:outline-none focus:border-[#8F2635]"
              />
            </div>
            <button
              type="submit"
              disabled={loading}
              className="h-8 px-4 bg-[#8F2635] hover:bg-[#781f2c] text-white rounded text-xs font-medium transition-colors"
            >
              {loading ? 'Đang tra cứu...' : 'Tra Cứu'}
            </button>
          </form>
        </div>

        {/* Error Alert */}
        {errorMsg && (
          <div className="p-3 rounded bg-[#C73535]/10 border border-[#C73535]/30 text-[#C73535] text-xs flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        {/* Result Card */}
        {reservation && (
          <div className="bg-[#FFFFFF] rounded border border-[#E5E5E5] p-5 shadow-none space-y-4">
            <div className="flex items-center justify-between border-b border-[#E5E5E5] pb-3">
              <div>
                <span className="text-[10px] font-mono text-[#777777] uppercase block">Mã đặt bàn</span>
                <span className="text-sm font-semibold font-mono text-[#8F2635]">{reservation.reservationCode}</span>
              </div>
              {getStatusBadge(reservation.status)}
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs">
              <div>
                <span className="text-[#777777] block text-[11px]">Họ tên khách</span>
                <strong className="text-[#292929]">{reservation.guestName}</strong>
              </div>
              <div>
                <span className="text-[#777777] block text-[11px]">Số lượng khách</span>
                <strong className="text-[#292929]">{reservation.guestCount} khách</strong>
              </div>
              <div>
                <span className="text-[#777777] block text-[11px]">Thời gian hẹn</span>
                <strong className="text-[#292929]">
                  {new Date(reservation.reservationTime).toLocaleString('vi-VN', {
                    timeZone: 'Asia/Ho_Chi_Minh',
                    year: 'numeric',
                    month: '2-digit',
                    day: '2-digit',
                    hour: '2-digit',
                    minute: '2-digit',
                  })}
                </strong>
              </div>
              <div>
                <span className="text-[#777777] block text-[11px]">Chi nhánh</span>
                <strong className="text-[#292929]">{reservation.branch?.name || 'Hương Việt'}</strong>
              </div>
            </div>

            {(reservation.status === 'CONFIRMED' || reservation.status === 'PENDING') && (
              <div className="pt-3 border-t border-[#E5E5E5] text-right">
                <button
                  type="button"
                  onClick={() => setCancelModalOpen(true)}
                  className="h-7 px-3 text-xs font-medium text-[#C73535] border border-[#C73535]/30 hover:bg-[#C73535]/10 rounded transition-colors"
                >
                  Hủy đặt bàn này
                </button>
              </div>
            )}
          </div>
        )}

        {/* Cancel Modal */}
        {cancelModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#292929]/50">
            <div className="bg-[#FFFFFF] border border-[#E5E5E5] rounded p-5 max-w-sm w-full space-y-3 shadow-lg">
              <h3 className="text-sm font-semibold text-[#292929]">Xác Nhận Hủy Đặt Bàn</h3>
              <p className="text-xs text-[#777777]">
                Nhập số điện thoại đặt bàn để xác thực yêu cầu hủy.
              </p>
              <input
                type="tel"
                placeholder="Số điện thoại đã dùng đặt bàn"
                value={confirmPhone}
                onChange={(e) => setConfirmPhone(e.target.value)}
                className="w-full h-8 px-2.5 bg-[#F7F7F7] border border-[#E5E5E5] rounded text-xs focus:outline-none focus:border-[#8F2635]"
              />
              <textarea
                rows={2}
                placeholder="Lý do hủy..."
                value={cancelReason}
                onChange={(e) => setCancelReason(e.target.value)}
                className="w-full p-2 bg-[#F7F7F7] border border-[#E5E5E5] rounded text-xs focus:outline-none focus:border-[#8F2635]"
              />
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setCancelModalOpen(false)}
                  className="h-8 px-3 bg-[#FFFFFF] border border-[#E5E5E5] rounded text-xs text-[#292929]"
                >
                  Đóng
                </button>
                <button
                  type="button"
                  onClick={handleCancelReservation}
                  className="h-8 px-3 bg-[#C73535] text-white rounded text-xs font-medium hover:bg-[#b52a2a]"
                >
                  Xác nhận hủy
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

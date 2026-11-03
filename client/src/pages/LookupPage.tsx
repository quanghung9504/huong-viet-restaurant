import React, { useState, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Search, Calendar, Users, MapPin, AlertCircle, XCircle, Clock } from 'lucide-react';
import { api } from '../services/api';
import { Reservation } from '../types';

export const LookupPage: React.FC = () => {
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
        return <span className="px-3 py-1 bg-emerald-100 text-emerald-800 text-xs font-bold rounded-full">Đã Xác Nhận</span>;
      case 'CHECKED_IN':
        return <span className="px-3 py-1 bg-blue-100 text-blue-800 text-xs font-bold rounded-full">Đã Vào Bàn</span>;
      case 'PENDING':
        return <span className="px-3 py-1 bg-amber-100 text-amber-800 text-xs font-bold rounded-full">Chờ Xác Nhận</span>;
      case 'CANCELLED':
        return <span className="px-3 py-1 bg-rose-100 text-rose-800 text-xs font-bold rounded-full">Đã Hủy</span>;
      default:
        return <span className="px-3 py-1 bg-stone-100 text-stone-800 text-xs font-bold rounded-full">{status}</span>;
    }
  };

  return (
    <div className="min-h-screen bg-stone-50 py-12 px-4 sm:px-6 lg:px-8">
      <div className="max-w-2xl mx-auto">
        <div className="text-center mb-8">
          <span className="text-xs font-bold text-brand-600 uppercase tracking-widest block mb-2">
            Tra Cứu & Quản Lý Đặt Chỗ
          </span>
          <h1 className="text-3xl font-bold font-display text-stone-900 mb-3">
            Kiểm Tra Thông Tin Đặt Bàn
          </h1>
          <p className="text-sm text-stone-600">
            Nhập mã đặt bàn của quý khách (VD: RES-202610-8472) để xem thông tin chi tiết.
          </p>
        </div>

        {/* Search Bar */}
        <div className="bg-white p-4 rounded-2xl shadow-sm border border-stone-200 mb-8">
          <form onSubmit={handleSearch} className="flex gap-2">
            <div className="relative flex-1">
              <Search className="w-5 h-5 text-stone-400 absolute left-3.5 top-3.5" />
              <input
                type="text"
                placeholder="Nhập mã đặt bàn (VD: RES-202610-8472)..."
                value={code}
                onChange={(e) => setCode(e.target.value)}
                className="w-full h-12 pl-11 pr-4 rounded-xl bg-stone-50 border border-stone-200 text-stone-900 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500 font-mono font-medium"
              />
            </div>
            <button
              type="submit"
              disabled={loading}
              className="px-6 h-12 bg-brand-600 hover:bg-brand-500 text-white font-semibold text-sm rounded-xl shadow-sm transition-all"
            >
              {loading ? 'Đang tìm...' : 'Tra Cứu'}
            </button>
          </form>
        </div>

        {/* Error message */}
        {errorMsg && (
          <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-sm flex items-start gap-3 mb-6">
            <AlertCircle className="w-5 h-5 shrink-0 mt-0.5 text-rose-500" />
            <span>{errorMsg}</span>
          </div>
        )}

        {/* Result Card */}
        {reservation && (
          <div className="bg-white rounded-3xl p-6 sm:p-8 shadow-md border border-stone-200 text-stone-900">
            <div className="flex items-center justify-between pb-6 border-b border-stone-100 mb-6">
              <div>
                <span className="text-xs text-stone-400 uppercase tracking-wider block">Mã Đặt Bàn</span>
                <span className="text-2xl font-black font-mono text-brand-600">
                  {reservation.reservationCode}
                </span>
              </div>
              <div>{getStatusBadge(reservation.status)}</div>
            </div>

            <div className="space-y-4 text-sm mb-8">
              <div className="flex items-center justify-between py-2 border-b border-stone-50">
                <span className="text-stone-500">Khách Hàng</span>
                <strong className="text-stone-900">{reservation.guestName}</strong>
              </div>
              <div className="flex items-center justify-between py-2 border-b border-stone-50">
                <span className="text-stone-500">Số Điện Thoại</span>
                <strong className="text-stone-900">{reservation.guestPhone}</strong>
              </div>
              <div className="flex items-center justify-between py-2 border-b border-stone-50">
                <span className="text-stone-500 flex items-center gap-1.5">
                  <Calendar className="w-4 h-4 text-stone-400" /> Ngày & Giờ
                </span>
                <strong className="text-stone-900">
                  {new Date(reservation.reservationTime).toLocaleTimeString('vi-VN', {
                    hour: '2-digit',
                    minute: '2-digit',
                  })}{' '}
                  • {new Date(reservation.reservationTime).toLocaleDateString('vi-VN')}
                </strong>
              </div>
              <div className="flex items-center justify-between py-2 border-b border-stone-50">
                <span className="text-stone-500 flex items-center gap-1.5">
                  <Users className="w-4 h-4 text-stone-400" /> Số Lượng Khách
                </span>
                <strong className="text-stone-900">{reservation.guestCount} Người</strong>
              </div>
              <div className="flex items-center justify-between py-2 border-b border-stone-50">
                <span className="text-stone-500">Bàn Gán Dự Kiến</span>
                <strong className="text-stone-900">
                  {reservation.table?.code || 'Sẽ được xếp khi đến'}
                </strong>
              </div>
              {reservation.specialRequests && (
                <div className="py-2 border-b border-stone-50">
                  <span className="text-stone-500 block mb-1">Yêu Cầu Đặc Biệt</span>
                  <div className="bg-stone-50 p-2.5 rounded-lg text-xs text-stone-700 italic">
                    "{reservation.specialRequests}"
                  </div>
                </div>
              )}
            </div>

            {/* Cancel Button if active */}
            {['CONFIRMED', 'PENDING'].includes(reservation.status) && (
              <div className="pt-4 border-t border-stone-100 flex justify-end">
                <button
                  type="button"
                  onClick={() => setCancelModalOpen(true)}
                  className="px-4 py-2 text-rose-600 hover:bg-rose-50 border border-rose-200 rounded-xl text-xs font-semibold transition-all flex items-center gap-1.5"
                >
                  <XCircle className="w-4 h-4" />
                  Yêu Cầu Hủy Bàn
                </button>
              </div>
            )}
          </div>
        )}

        {/* Cancel Confirmation Modal */}
        {cancelModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
            <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl">
              <h3 className="text-lg font-bold text-stone-900 mb-2">
                Xác Nhận Hủy Đặt Bàn?
              </h3>
              <p className="text-xs text-stone-600 mb-3">
                Quý khách có chắc chắn muốn hủy lượt đặt bàn này? Bàn sẽ được giải phóng cho khách hàng khác trên hệ thống.
              </p>
              <div className="mb-3">
                <label className="block text-xs font-semibold text-stone-700 mb-1">
                  Số điện thoại đặt bàn (hoặc 4 số cuối để xác thực):
                </label>
                <input
                  type="tel"
                  placeholder="Nhập SĐT xác nhận..."
                  value={confirmPhone}
                  onChange={(e) => setConfirmPhone(e.target.value)}
                  className="w-full h-10 px-3 text-xs rounded-xl bg-stone-50 border border-stone-200 text-stone-900 focus:outline-none focus:ring-2 focus:ring-rose-500 font-medium"
                />
              </div>
              <textarea
                rows={2}
                placeholder="Lý do hủy (bận việc đột xuất, đổi địa điểm...)"
                value={cancelReason}
                onChange={(e) => setCancelReason(e.target.value)}
                className="w-full p-3 text-xs rounded-xl bg-stone-50 border border-stone-200 text-stone-900 mb-4"
              />
              <div className="flex items-center justify-end gap-3">
                <button
                  onClick={() => setCancelModalOpen(false)}
                  className="px-4 py-2 text-xs font-semibold text-stone-600 hover:bg-stone-100 rounded-lg"
                >
                  Đóng
                </button>
                <button
                  onClick={handleCancelReservation}
                  disabled={loading}
                  className="px-4 py-2 text-xs font-semibold text-white bg-rose-600 hover:bg-rose-500 rounded-lg shadow-sm"
                >
                  Xác Nhận Hủy
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

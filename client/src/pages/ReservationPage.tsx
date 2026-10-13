import React, { useState, useEffect } from 'react';
import { useSearchParams, useNavigate } from 'react-router-dom';
import {
  CalendarCheck,
  MapPin,
  Clock,
  Users,
  AlertCircle,
  CheckCircle2,
  Copy,
  ArrowRight,
  ShieldAlert,
  Info,
} from 'lucide-react';
import { api } from '../services/api';
import { Branch, Table } from '../types';

export const ReservationPage: React.FC = () => {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();

  // Form states
  const [branches, setBranches] = useState<Branch[]>([]);
  const [selectedBranchId, setSelectedBranchId] = useState('branch-001');
  const [date, setDate] = useState(
    searchParams.get('date') || new Date(Date.now() + 86400000).toISOString().split('T')[0]
  );
  const [time, setTime] = useState(searchParams.get('time') || '18:30');
  const [guestCount, setGuestCount] = useState(Number(searchParams.get('guests')) || 4);
  const [guestName, setGuestName] = useState('');
  const [guestPhone, setGuestPhone] = useState('');
  const [guestEmail, setGuestEmail] = useState('');
  const [specialRequests, setSpecialRequests] = useState('');

  // UI status
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [confirmedReservation, setConfirmedReservation] = useState<any | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);

  useEffect(() => {
    api.getBranches()
      .then((data) => {
        setBranches(data);
        if (data.length > 0) setSelectedBranchId(data[0].id);
      })
      .catch((err) => console.error('Lỗi tải chi nhánh:', err));
  }, []);

  const timeSlots = [
    '11:00', '11:30', '12:00', '12:30', '13:00',
    '17:30', '18:00', '18:30', '19:00', '19:30', '20:00'
  ];

  const requiresDeposit = guestCount >= 6;
  const depositAmount = requiresDeposit ? 200000 : 0;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    if (!guestName.trim()) {
      setErrorMsg('Vui lòng nhập họ và tên của bạn');
      return;
    }
    if (!guestPhone.trim() || !/^(0|\+84)[3|5|7|8|9][0-9]{8}$/.test(guestPhone)) {
      setErrorMsg('Vui lòng nhập số điện thoại Việt Nam hợp lệ (10 chữ số)');
      return;
    }

    const reservationTimeIso = `${date}T${time}:00.000Z`;

    try {
      setLoading(true);
      const res = await api.createReservation({
        branchId: selectedBranchId,
        guestName,
        guestPhone,
        guestEmail: guestEmail.trim() || undefined,
        guestCount,
        reservationTime: reservationTimeIso,
        durationMinutes: 90,
        specialRequests: specialRequests.trim() || undefined,
        depositAmount,
      });

      setConfirmedReservation(res);
    } catch (err: any) {
      setErrorMsg(err.message || 'Đã có lỗi xảy ra khi đặt bàn. Vui lòng thử lại.');
    } finally {
      setLoading(false);
    }
  };

  const copyCodeToClipboard = () => {
    if (confirmedReservation?.reservationCode) {
      navigator.clipboard.writeText(confirmedReservation.reservationCode);
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 2000);
    }
  };

  return (
    <div className="min-h-screen bg-stone-50 py-12 px-4 sm:px-6 lg:px-8">
      <div className="max-w-4xl mx-auto">
        {/* Header */}
        <div className="text-center mb-10">
          <span className="text-xs font-bold text-brand-600 uppercase tracking-widest block mb-2">
            Hệ Thống Đặt Bàn Trực Tuyến
          </span>
          <h1 className="text-3xl sm:text-5xl font-bold font-display text-stone-900 mb-4">
            Giữ Chỗ Bàn Tiệc Tại Hương Việt
          </h1>
          <p className="text-sm sm:text-base text-stone-600 max-w-2xl mx-auto">
            Hệ thống tự động kiểm tra xung đột thời gian thực, đảm bảo luôn có chỗ ngồi lý tưởng đúng theo yêu cầu của quý khách.
          </p>
        </div>

        {/* Confirmation Modal / Success Screen */}
        {confirmedReservation ? (
          <div className="bg-white rounded-3xl p-8 sm:p-10 shadow-xl border border-emerald-100 text-center animate-in fade-in duration-300">
            <div className="w-16 h-16 rounded-full bg-emerald-100 text-emerald-600 flex items-center justify-center mx-auto mb-6">
              <CheckCircle2 className="w-10 h-10" />
            </div>

            <span className="text-xs font-bold text-emerald-600 uppercase tracking-widest block mb-2">
              Đặt Bàn Thành Công
            </span>
            <h2 className="text-2xl sm:text-3xl font-bold font-display text-stone-900 mb-4">
              Cảm Ơn Quý Khách {confirmedReservation.guestName}!
            </h2>
            <p className="text-sm text-stone-600 mb-8 max-w-md mx-auto">
              Thông tin đặt bàn của quý khách đã được ghi nhận vào hệ thống quản lý chi nhánh. Vui lòng lưu lại mã đặt bàn dưới đây:
            </p>

            {/* Code Box */}
            <div className="bg-stone-50 border-2 border-dashed border-stone-300 rounded-2xl p-6 max-w-md mx-auto mb-8 relative">
              <div className="text-xs text-stone-500 font-medium mb-1 uppercase tracking-wider">
                Mã Đặt Bàn Của Bạn
              </div>
              <div className="text-2xl sm:text-3xl font-extrabold text-brand-600 tracking-wider mb-2 font-mono">
                {confirmedReservation.reservationCode}
              </div>
              <button
                onClick={copyCodeToClipboard}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-stone-600 hover:text-stone-900 bg-white px-3 py-1.5 rounded-lg border border-stone-200 shadow-sm transition-all"
              >
                <Copy className="w-3.5 h-3.5" />
                {copiedCode ? 'Đã sao chép!' : 'Sao chép mã'}
              </button>
            </div>

            {/* Detail Grid */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-left bg-stone-50 p-6 rounded-2xl max-w-2xl mx-auto mb-8 text-sm">
              <div>
                <span className="text-xs text-stone-500 block">Thời Gian</span>
                <strong className="text-stone-900">
                  {new Date(confirmedReservation.reservationTime).toLocaleTimeString('vi-VN', {
                    hour: '2-digit',
                    minute: '2-digit',
                  })}{' '}
                  • {new Date(confirmedReservation.reservationTime).toLocaleDateString('vi-VN')}
                </strong>
              </div>
              <div>
                <span className="text-xs text-stone-500 block">Số Lượng</span>
                <strong className="text-stone-900">{confirmedReservation.guestCount} Khách</strong>
              </div>
              <div>
                <span className="text-xs text-stone-500 block">Trạng Thái</span>
                <span className="inline-block text-xs font-bold text-emerald-700 bg-emerald-100 px-2 py-0.5 rounded-full mt-0.5">
                  Đã Xác Nhận
                </span>
              </div>
              <div>
                <span className="text-xs text-stone-500 block">Bàn Dự Kiến</span>
                <strong className="text-stone-900">
                  {confirmedReservation.table?.code || 'Bàn Tiêu Chuẩn'}
                </strong>
              </div>
            </div>

            {/* Policy notice */}
            <div className="flex items-start gap-3 bg-amber-50 text-amber-800 p-4 rounded-xl text-xs text-left max-w-xl mx-auto mb-8 border border-amber-200/60">
              <Info className="w-4 h-4 shrink-0 mt-0.5 text-amber-600" />
              <span>
                Nhà hàng giữ bàn tối đa <strong>15 phút</strong> sau giờ hẹn. Quý khách có thể hủy hoặc đổi lịch trước tối thiểu <strong>2 tiếng</strong> thông qua trang Tra cứu đặt bàn.
              </span>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-4">
              <button
                onClick={() => navigate(`/lookup?code=${confirmedReservation.reservationCode}`)}
                className="px-6 py-3 rounded-xl bg-brand-600 hover:bg-brand-500 text-white font-semibold text-sm shadow-md transition-all flex items-center gap-2"
              >
                Tra Cứu / Quản Lý Đặt Bàn
                <ArrowRight className="w-4 h-4" />
              </button>
              <button
                onClick={() => setConfirmedReservation(null)}
                className="px-6 py-3 rounded-xl bg-stone-100 hover:bg-stone-200 text-stone-700 font-semibold text-sm transition-all"
              >
                Đặt Thêm Bàn Khác
              </button>
            </div>
          </div>
        ) : (
          /* Booking Form */
          <div className="bg-white rounded-3xl p-6 sm:p-10 shadow-lg border border-stone-200/80">
            {errorMsg && (
              <div className="mb-6 p-4 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-sm flex items-start gap-3">
                <AlertCircle className="w-5 h-5 shrink-0 mt-0.5 text-rose-500" />
                <span>{errorMsg}</span>
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-8">
              {/* Section 1: Thời gian & Chi nhánh */}
              <div>
                <h3 className="text-lg font-bold text-stone-900 mb-4 flex items-center gap-2">
                  <MapPin className="w-5 h-5 text-brand-600" />
                  1. Chọn Chi Nhánh & Thời Gian
                </h3>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-4">
                  <div>
                    <label className="block text-xs font-semibold text-stone-700 mb-1.5">
                      Chi Nhánh Nhà Hàng
                    </label>
                    <select
                      value={selectedBranchId}
                      onChange={(e) => setSelectedBranchId(e.target.value)}
                      className="w-full h-12 px-3 text-sm rounded-xl bg-stone-50 border border-stone-300 text-stone-900 focus:outline-none focus:ring-2 focus:ring-brand-500"
                    >
                      {branches.map((b) => (
                        <option key={b.id} value={b.id}>
                          {b.name} - {b.address}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-stone-700 mb-1.5">
                      Ngày Đến
                    </label>
                    <input
                      type="date"
                      value={date}
                      min={new Date().toISOString().split('T')[0]}
                      onChange={(e) => setDate(e.target.value)}
                      className="w-full h-12 px-3 text-sm rounded-xl bg-stone-50 border border-stone-300 text-stone-900 focus:outline-none focus:ring-2 focus:ring-brand-500"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-stone-700 mb-2">
                    Khung Giờ Phục Vụ
                  </label>
                  <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
                    {timeSlots.map((slot) => (
                      <button
                        key={slot}
                        type="button"
                        onClick={() => setTime(slot)}
                        className={`py-2.5 px-2 rounded-xl text-xs font-semibold border transition-all ${
                          time === slot
                            ? 'bg-brand-600 text-white border-brand-600 shadow-sm'
                            : 'bg-stone-50 text-stone-700 border-stone-200 hover:border-brand-300'
                        }`}
                      >
                        {slot}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Section 2: Số khách */}
              <div className="pt-6 border-t border-stone-100">
                <h3 className="text-lg font-bold text-stone-900 mb-4 flex items-center gap-2">
                  <Users className="w-5 h-5 text-brand-600" />
                  2. Số Lượng Khách
                </h3>

                <div className="flex flex-wrap items-center gap-2 mb-3">
                  {[2, 3, 4, 5, 6, 8, 10, 12, 16].map((num) => (
                    <button
                      key={num}
                      type="button"
                      onClick={() => setGuestCount(num)}
                      className={`h-11 px-4 rounded-xl text-sm font-semibold border transition-all ${
                        guestCount === num
                          ? 'bg-brand-600 text-white border-brand-600 shadow-sm'
                          : 'bg-stone-50 text-stone-700 border-stone-200 hover:border-brand-300'
                      }`}
                    >
                      {num} người
                    </button>
                  ))}
                </div>

                {requiresDeposit && (
                  <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 flex items-start gap-2.5">
                    <ShieldAlert className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                    <div>
                      <strong>Chính sách đặt cọc bàn tiệc từ 6 người:</strong> Để đảm bảo giữ bàn chu đáo, đoàn khách từ 6 người áp dụng phí cọc <strong>200.000đ</strong>. Khoản cọc sẽ được hoàn lại hoặc trừ trực tiếp vào hóa đơn khi thanh toán.
                    </div>
                  </div>
                )}
              </div>

              {/* Section 3: Thông tin liên hệ */}
              <div className="pt-6 border-t border-stone-100">
                <h3 className="text-lg font-bold text-stone-900 mb-4 flex items-center gap-2">
                  <CalendarCheck className="w-5 h-5 text-brand-600" />
                  3. Thông Tin Liên Hệ Khách Hàng
                </h3>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-4">
                  <div>
                    <label className="block text-xs font-semibold text-stone-700 mb-1.5">
                      Họ và Tên Quý Khách *
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="VD: Nguyễn Văn Anh"
                      value={guestName}
                      onChange={(e) => setGuestName(e.target.value)}
                      className="w-full h-12 px-3 text-sm rounded-xl bg-stone-50 border border-stone-300 text-stone-900 focus:outline-none focus:ring-2 focus:ring-brand-500"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-stone-700 mb-1.5">
                      Số Điện Thoại (Nhận mã xác nhận) *
                    </label>
                    <input
                      type="tel"
                      required
                      placeholder="VD: 0901234567"
                      value={guestPhone}
                      onChange={(e) => setGuestPhone(e.target.value)}
                      className="w-full h-12 px-3 text-sm rounded-xl bg-stone-50 border border-stone-300 text-stone-900 focus:outline-none focus:ring-2 focus:ring-brand-500"
                    />
                  </div>
                </div>

                <div className="mb-4">
                  <label className="block text-xs font-semibold text-stone-700 mb-1.5">
                    Email (Không bắt buộc)
                  </label>
                  <input
                    type="email"
                    placeholder="VD: email@gmail.com"
                    value={guestEmail}
                    onChange={(e) => setGuestEmail(e.target.value)}
                    className="w-full h-12 px-3 text-sm rounded-xl bg-stone-50 border border-stone-300 text-stone-900 focus:outline-none focus:ring-2 focus:ring-brand-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-stone-700 mb-1.5">
                    Yêu Cầu Đặc Biệt (Ghi chú tiệc sinh nhật, kỷ niệm, ghế trẻ em...)
                  </label>
                  <textarea
                    rows={2}
                    placeholder="VD: Chúng tôi cần 1 ghế trẻ em và bàn gần cửa sổ..."
                    value={specialRequests}
                    onChange={(e) => setSpecialRequests(e.target.value)}
                    className="w-full p-3 text-sm rounded-xl bg-stone-50 border border-stone-300 text-stone-900 focus:outline-none focus:ring-2 focus:ring-brand-500"
                  />
                </div>
              </div>

              {/* Submit Button */}
              <div className="pt-4">
                <button
                  type="submit"
                  disabled={loading}
                  className="w-full h-14 rounded-xl bg-gradient-to-r from-brand-600 to-amber-600 hover:from-brand-500 hover:to-amber-500 text-white font-bold text-base shadow-lg shadow-brand-600/30 transition-all flex items-center justify-center gap-2 disabled:opacity-70"
                >
                  {loading ? 'Hệ Thống Đang Xử Lý & Khóa Chỗ...' : 'Hoàn Tất Đặt Bàn Ngay'}
                  {!loading && <ArrowRight className="w-5 h-5" />}
                </button>
              </div>
            </form>
          </div>
        )}
      </div>
    </div>
  );
};

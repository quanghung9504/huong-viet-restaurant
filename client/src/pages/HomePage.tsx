import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  CalendarCheck,
  BookOpen,
  QrCode,
  Sparkles,
  Clock,
  ShieldCheck,
  Award,
  ChevronRight,
  Flame,
  Users,
  MapPin,
} from 'lucide-react';

export const HomePage: React.FC = () => {
  const navigate = useNavigate();
  const [quickBranch, setQuickBranch] = useState('HV-Q1');
  const [quickDate, setQuickDate] = useState(
    new Date(Date.now() + 86400000).toISOString().split('T')[0]
  );
  const [quickTime, setQuickTime] = useState('18:30');
  const [quickGuests, setQuickGuests] = useState('4');

  const handleQuickBook = (e: React.FormEvent) => {
    e.preventDefault();
    navigate(
      `/reservation?branch=${quickBranch}&date=${quickDate}&time=${quickTime}&guests=${quickGuests}`
    );
  };

  return (
    <div className="min-h-screen">
      {/* HERO SECTION */}
      <section className="relative min-h-[640px] lg:min-h-[720px] flex items-center justify-center overflow-hidden bg-stone-950 text-white">
        {/* Background Image with culinary ambiance */}
        <div className="absolute inset-0 z-0">
          <img
            src="https://images.unsplash.com/photo-1517248135467-4c7edcad34c4?auto=format&fit=crop&w=2000&q=80"
            alt="Nhà hàng Hương Việt"
            className="w-full h-full object-cover object-center opacity-40 scale-105 transform hover:scale-100 transition-transform duration-1000"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-stone-950 via-stone-950/60 to-transparent" />
        </div>

        <div className="relative z-10 max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-20 text-center">
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-brand-500/20 border border-brand-500/40 text-brand-300 text-xs font-semibold uppercase tracking-wider mb-6 backdrop-blur">
            <Sparkles className="w-3.5 h-3.5 text-brand-400" />
            Nhà Hàng Ẩm Thực Cao Cấp • Chuẩn 5 Sao
          </div>

          <h1 className="text-4xl sm:text-6xl lg:text-7xl font-bold font-display tracking-tight text-white mb-6 leading-tight">
            Tinh Hoa Ẩm Thực <br />
            <span className="text-transparent bg-clip-text bg-gradient-to-r from-brand-400 via-amber-300 to-orange-400">
              Truyền Thống & Đương Đại
            </span>
          </h1>

          <p className="max-w-2xl mx-auto text-base sm:text-lg text-stone-300 mb-10 leading-relaxed font-light">
            Chào đón quý khách đến với Hương Việt — nơi từng hương vị bản địa được nâng tầm nghệ thuật ẩm thực. Đặt bàn trực tuyến nhanh chóng, quản lý theo thời gian thực và tận hưởng trải nghiệm khó quên.
          </p>

          {/* Action Buttons */}
          <div className="flex flex-wrap items-center justify-center gap-4 mb-14">
            <Link
              to="/reservation"
              className="px-8 py-4 rounded-xl bg-gradient-to-r from-brand-600 to-amber-600 hover:from-brand-500 hover:to-amber-500 text-white font-semibold text-base shadow-lg shadow-brand-600/30 hover:shadow-brand-600/50 hover:-translate-y-0.5 transition-all flex items-center gap-2"
            >
              <CalendarCheck className="w-5 h-5" />
              Đặt Bàn Giữ Chỗ Ngay
            </Link>
            <Link
              to="/menu"
              className="px-8 py-4 rounded-xl bg-white/10 hover:bg-white/20 text-white font-semibold text-base border border-white/20 backdrop-blur hover:-translate-y-0.5 transition-all flex items-center gap-2"
            >
              <BookOpen className="w-5 h-5" />
              Khám Phá Thực Đơn
            </Link>
            <Link
              to="/qr-order"
              className="px-6 py-4 rounded-xl bg-stone-900/80 hover:bg-stone-800 text-amber-300 font-semibold text-base border border-amber-500/30 backdrop-blur transition-all flex items-center gap-2"
            >
              <QrCode className="w-5 h-5" />
              QR Gọi Món Tại Bàn
            </Link>
          </div>

          {/* Quick Booking Strip */}
          <div className="max-w-4xl mx-auto bg-white/95 backdrop-blur-md rounded-2xl p-4 sm:p-5 shadow-2xl text-stone-900 border border-white/40">
            <form onSubmit={handleQuickBook} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 items-end">
              <div>
                <label className="block text-xs font-semibold text-stone-600 mb-1 text-left">
                  Chi Nhánh
                </label>
                <select
                  value={quickBranch}
                  onChange={(e) => setQuickBranch(e.target.value)}
                  className="w-full h-11 px-3 text-sm rounded-lg bg-stone-50 border border-stone-200 text-stone-800 focus:outline-none focus:ring-2 focus:ring-brand-500"
                >
                  <option value="HV-Q1">Hương Việt - Quận 1 (TP.HCM)</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-stone-600 mb-1 text-left">
                  Ngày Đến
                </label>
                <input
                  type="date"
                  value={quickDate}
                  min={new Date().toISOString().split('T')[0]}
                  onChange={(e) => setQuickDate(e.target.value)}
                  className="w-full h-11 px-3 text-sm rounded-lg bg-stone-50 border border-stone-200 text-stone-800 focus:outline-none focus:ring-2 focus:ring-brand-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-stone-600 mb-1 text-left">
                  Khung Giờ
                </label>
                <select
                  value={quickTime}
                  onChange={(e) => setQuickTime(e.target.value)}
                  className="w-full h-11 px-3 text-sm rounded-lg bg-stone-50 border border-stone-200 text-stone-800 focus:outline-none focus:ring-2 focus:ring-brand-500"
                >
                  <option value="11:30">11:30 (Trưa)</option>
                  <option value="12:00">12:00 (Trưa)</option>
                  <option value="12:30">12:30 (Trưa)</option>
                  <option value="18:00">18:00 (Tối)</option>
                  <option value="18:30">18:30 (Tối)</option>
                  <option value="19:00">19:00 (Tối)</option>
                  <option value="19:30">19:30 (Tối)</option>
                  <option value="20:00">20:00 (Tối)</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-stone-600 mb-1 text-left">
                  Số Lượng Khách
                </label>
                <select
                  value={quickGuests}
                  onChange={(e) => setQuickGuests(e.target.value)}
                  className="w-full h-11 px-3 text-sm rounded-lg bg-stone-50 border border-stone-200 text-stone-800 focus:outline-none focus:ring-2 focus:ring-brand-500"
                >
                  <option value="2">2 Khách (Bàn Đôi)</option>
                  <option value="4">4 Khách (Gia đình)</option>
                  <option value="6">6 Khách (Nhóm bạn)</option>
                  <option value="8">8 Khách (Tiệc đoàn)</option>
                  <option value="12">12 Khách (Phòng VIP)</option>
                </select>
              </div>

              <div>
                <button
                  type="submit"
                  className="w-full h-11 px-4 bg-brand-600 hover:bg-brand-500 text-white font-semibold text-sm rounded-lg shadow-md transition-all flex items-center justify-center gap-1.5"
                >
                  Tìm Bàn Trống
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </form>
          </div>
        </div>
      </section>

      {/* THREE SPECIAL SPACES */}
      <section className="py-20 bg-stone-100">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center max-w-3xl mx-auto mb-16">
            <span className="text-xs font-bold text-brand-600 uppercase tracking-widest block mb-2">
              Không Gian Đa Dạng
            </span>
            <h2 className="text-3xl sm:text-4xl font-bold font-display text-stone-900 mb-4">
              Không Gian Sang Trọng Cho Mọi Dịp Hội Ngộ
            </h2>
            <p className="text-stone-600 text-sm sm:text-base">
              Hương Việt sở hữu 3 khu vực bài trí độc đáo, đáp ứng hoàn hảo mọi nhu cầu từ hẹn hò lãng mạn, bữa cơm gia đình đầm ấm đến tiệc chiêu đãi đối tác cao cấp.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
            {/* Card 1 */}
            <div className="bg-white rounded-2xl overflow-hidden shadow-sm hover:shadow-xl transition-all group">
              <div className="h-56 overflow-hidden relative">
                <img
                  src="https://images.unsplash.com/photo-1550966871-3ed3cdb5ed0c?auto=format&fit=crop&w=700&q=80"
                  alt="Sảnh Trệt Trong Nhà"
                  className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                />
                <span className="absolute top-3 left-3 bg-stone-900/80 backdrop-blur text-white text-xs px-2.5 py-1 rounded-full font-medium">
                  Tầng 1 • Sảnh Trệt
                </span>
              </div>
              <div className="p-6">
                <h3 className="text-xl font-bold font-display text-stone-900 mb-2">
                  Sảnh Trệt Ấm Cúng
                </h3>
                <p className="text-sm text-stone-600 leading-relaxed mb-4">
                  Không gian mở thoáng đãng với ánh đèn vàng ấm, ghế da êm ái, thích hợp cho bữa trưa thân mật cùng đồng nghiệp hoặc gia đình nhỏ.
                </p>
                <div className="flex items-center gap-2 text-xs font-semibold text-brand-600">
                  <Users className="w-4 h-4" /> Bàn 2 - 8 chỗ • Sức chứa 60 khách
                </div>
              </div>
            </div>

            {/* Card 2 */}
            <div className="bg-white rounded-2xl overflow-hidden shadow-sm hover:shadow-xl transition-all group">
              <div className="h-56 overflow-hidden relative">
                <img
                  src="https://images.unsplash.com/photo-1543007630-9710e4a00a20?auto=format&fit=crop&w=700&q=80"
                  alt="Sân Vườn Sinh Thái"
                  className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                />
                <span className="absolute top-3 left-3 bg-emerald-800/80 backdrop-blur text-white text-xs px-2.5 py-1 rounded-full font-medium">
                  Ngoài Trời • Sân Vườn
                </span>
              </div>
              <div className="p-6">
                <h3 className="text-xl font-bold font-display text-stone-900 mb-2">
                  Sân Vườn Sinh Thái
                </h3>
                <p className="text-sm text-stone-600 leading-relaxed mb-4">
                  Bao bọc bởi cây xanh hữu cơ và hồ sen trong lành, mang đến cảm giác thư thái tách biệt hoàn toàn khỏi sự ồn ào của phố thị.
                </p>
                <div className="flex items-center gap-2 text-xs font-semibold text-emerald-700">
                  <Users className="w-4 h-4" /> Bàn 4 - 6 chỗ • Thoáng mát tự nhiên
                </div>
              </div>
            </div>

            {/* Card 3 */}
            <div className="bg-white rounded-2xl overflow-hidden shadow-sm hover:shadow-xl transition-all group">
              <div className="h-56 overflow-hidden relative">
                <img
                  src="https://images.unsplash.com/photo-1544025162-d76694265947?auto=format&fit=crop&w=700&q=80"
                  alt="Phòng VIP Hoàng Gia"
                  className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                />
                <span className="absolute top-3 left-3 bg-amber-800/80 backdrop-blur text-white text-xs px-2.5 py-1 rounded-full font-medium">
                  Tầng 2 • Phòng Riêng
                </span>
              </div>
              <div className="p-6">
                <h3 className="text-xl font-bold font-display text-stone-900 mb-2">
                  Phòng VIP Hoàng Gia
                </h3>
                <p className="text-sm text-stone-600 leading-relaxed mb-4">
                  Không gian cách âm tuyệt đối, nội thất gỗ óc chó cao cấp và quản gia phục vụ riêng, khẳng định đẳng cấp tiệc tiếp đón đối tác.
                </p>
                <div className="flex items-center gap-2 text-xs font-semibold text-amber-700">
                  <Users className="w-4 h-4" /> Bàn 8 - 12 chỗ • Phục vụ riêng chuẩn VIP
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* SIGNATURE DISHES TEASER */}
      <section className="py-20 bg-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col md:flex-row md:items-end justify-between mb-12">
            <div>
              <span className="text-xs font-bold text-brand-600 uppercase tracking-widest block mb-2">
                Món Ngon Tuyển Chọn
              </span>
              <h2 className="text-3xl sm:text-4xl font-bold font-display text-stone-900">
                Thực Đơn Trứ Danh Tại Hương Việt
              </h2>
            </div>
            <Link
              to="/menu"
              className="mt-4 md:mt-0 text-sm font-semibold text-brand-600 hover:text-brand-700 flex items-center gap-1.5"
            >
              Xem tất cả món ăn trong thực đơn
              <ChevronRight className="w-4 h-4" />
            </Link>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            <div className="bg-stone-50 rounded-2xl p-4 border border-stone-200/80 hover:shadow-lg transition-all group">
              <div className="h-44 rounded-xl overflow-hidden mb-4 relative">
                <img
                  src="https://images.unsplash.com/photo-1547928576-a4a33237cbc3?auto=format&fit=crop&w=500&q=80"
                  alt="Lẩu Cua Đồng"
                  className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                />
                <span className="absolute top-2 right-2 bg-brand-600 text-white text-[11px] font-bold px-2 py-0.5 rounded-full flex items-center gap-1">
                  <Flame className="w-3 h-3" /> Món Nổi Bật
                </span>
              </div>
              <h4 className="font-bold text-base text-stone-900 mb-1">Lẩu Cua Đồng Bắp Bò</h4>
              <p className="text-xs text-stone-500 mb-3 line-clamp-2">
                Riêu cua giã tay thơm lừng kết hợp bắp hoa bò Úc và mớ rau quê dân dã.
              </p>
              <div className="flex items-center justify-between pt-2 border-t border-stone-200">
                <span className="text-brand-600 font-bold text-base">395.000đ</span>
                <span className="text-[11px] text-stone-400">20 phút</span>
              </div>
            </div>

            <div className="bg-stone-50 rounded-2xl p-4 border border-stone-200/80 hover:shadow-lg transition-all group">
              <div className="h-44 rounded-xl overflow-hidden mb-4 relative">
                <img
                  src="https://images.unsplash.com/photo-1544025162-d76694265947?auto=format&fit=crop&w=500&q=80"
                  alt="Bò Wagyu Nướng Ống Tre"
                  className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                />
                <span className="absolute top-2 right-2 bg-amber-500 text-white text-[11px] font-bold px-2 py-0.5 rounded-full flex items-center gap-1">
                  <Flame className="w-3 h-3" /> Đặc Sản
                </span>
              </div>
              <h4 className="font-bold text-base text-stone-900 mb-1">Bò Wagyu Nướng Ống Tre</h4>
              <p className="text-xs text-stone-500 mb-3 line-clamp-2">
                Bò vân mỡ mềm tan thơm hương khói tre tự nhiên ăn kèm muối kiến vàng.
              </p>
              <div className="flex items-center justify-between pt-2 border-t border-stone-200">
                <span className="text-brand-600 font-bold text-base">320.000đ</span>
                <span className="text-[11px] text-stone-400">18 phút</span>
              </div>
            </div>

            <div className="bg-stone-50 rounded-2xl p-4 border border-stone-200/80 hover:shadow-lg transition-all group">
              <div className="h-44 rounded-xl overflow-hidden mb-4 relative">
                <img
                  src="https://images.unsplash.com/photo-1589302168068-964664d93dc0?auto=format&fit=crop&w=500&q=80"
                  alt="Cá Bống Kho Tộ"
                  className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                />
              </div>
              <h4 className="font-bold text-base text-stone-900 mb-1">Cá Bống Kho Tộ Niêu Đất</h4>
              <p className="text-xs text-stone-500 mb-3 line-clamp-2">
                Kho liu riu bằng nồi đất nung theo công thức miền Tây đậm đà mật thốt nốt.
              </p>
              <div className="flex items-center justify-between pt-2 border-t border-stone-200">
                <span className="text-brand-600 font-bold text-base">165.000đ</span>
                <span className="text-[11px] text-stone-400">20 phút</span>
              </div>
            </div>

            <div className="bg-stone-50 rounded-2xl p-4 border border-stone-200/80 hover:shadow-lg transition-all group">
              <div className="h-44 rounded-xl overflow-hidden mb-4 relative">
                <img
                  src="https://images.unsplash.com/photo-1556679343-c7306c1976bc?auto=format&fit=crop&w=500&q=80"
                  alt="Trà Sen Vàng"
                  className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                />
              </div>
              <h4 className="font-bold text-base text-stone-900 mb-1">Trà Sen Vàng Long Nhãn</h4>
              <p className="text-xs text-stone-500 mb-3 line-clamp-2">
                Trà ô long ướp hoa sen thanh mát phối hợp hạt sen bùi ngọt và long nhãn.
              </p>
              <div className="flex items-center justify-between pt-2 border-t border-stone-200">
                <span className="text-brand-600 font-bold text-base">55.000đ</span>
                <span className="text-[11px] text-stone-400">5 phút</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* WHY CHOOSE US STATS */}
      <section className="py-16 bg-stone-900 text-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-8 text-center">
            <div>
              <div className="text-3xl sm:text-4xl font-bold font-display text-brand-400 mb-2">
                100%
              </div>
              <div className="text-xs sm:text-sm text-stone-300 font-medium">
                Nguyên Liệu Hữu Cơ
              </div>
            </div>
            <div>
              <div className="text-3xl sm:text-4xl font-bold font-display text-brand-400 mb-2">
                &lt; 60s
              </div>
              <div className="text-xs sm:text-sm text-stone-300 font-medium">
                Xác Nhận Giữ Bàn Tức Thì
              </div>
            </div>
            <div>
              <div className="text-3xl sm:text-4xl font-bold font-display text-brand-400 mb-2">
                50+
              </div>
              <div className="text-xs sm:text-sm text-stone-300 font-medium">
                Món Ẩm Thực Tinh Hoa
              </div>
            </div>
            <div>
              <div className="text-3xl sm:text-4xl font-bold font-display text-brand-400 mb-2">
                4.9 / 5.0
              </div>
              <div className="text-xs sm:text-sm text-stone-300 font-medium">
                Hài Lòng Từ Hơn 10.000 Khách Hàng
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
};

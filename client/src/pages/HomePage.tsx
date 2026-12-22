import React, { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { api } from '../services/api';
import { HomeHeroSlideshow } from '../components/home/HomeHeroSlideshow';
import {
  CalendarCheck,
  BookOpen,
  UtensilsCrossed,
  Sparkles,
  ShieldCheck,
  Award,
  ChevronRight,
  Flame,
  Users,
  MapPin,
  ArrowRight,
  Phone,
  Mail,
  CheckCircle2,
  HeartHandshake,
} from 'lucide-react';

export const HomePage: React.FC = () => {
  const navigate = useNavigate();
  const { user } = useAuth();
  const [branches, setBranches] = useState<Array<{ id: string; code: string; name: string }>>([]);
  const [quickBranch, setQuickBranch] = useState('');
  const [quickDate, setQuickDate] = useState(
    new Date(Date.now() + 86400000).toISOString().split('T')[0]
  );
  const [quickTime, setQuickTime] = useState('18:30');
  const [quickGuests, setQuickGuests] = useState('4');

  useEffect(() => {
    api.getBranches()
      .then((list: any[]) => {
        if (Array.isArray(list) && list.length > 0) {
          setBranches(list);
          setQuickBranch((prev) => prev || list[0].id);
        }
      })
      .catch(() => {});
  }, []);

  const handleQuickBook = (e: React.FormEvent) => {
    e.preventDefault();
    const branchQuery = quickBranch ? `branchId=${encodeURIComponent(quickBranch)}&` : '';
    navigate(
      `/reservation?${branchQuery}date=${quickDate}&time=${quickTime}&guests=${quickGuests}`
    );
  };

  const getWorkspacePath = (r?: string) => {
    switch (r) {
      case 'SUPER_ADMIN': return '/super-admin';
      case 'MANAGER': case 'ADMIN': case 'RESTAURANT_MANAGER': return '/admin';
      case 'RECEPTIONIST': return '/reception';
      case 'WAITER': return '/waiter';
      case 'CHEF': case 'KITCHEN_STAFF': return '/kitchen';
      case 'CASHIER': return '/cashier';
      case 'INVENTORY_MANAGER': return '/inventory';
      default: return '/customer';
    }
  };

  return (
    <div className="min-h-screen bg-stone-50 text-stone-900">
      {/* 1. SLIDESHOW GIỚI THIỆU NHÀ HÀNG (10 Ảnh - 2.000ms chuyển mượt mà) */}
      <HomeHeroSlideshow />

      {/* Authenticated Role Shortcut Strip */}
      {user && (
        <div className="bg-stone-900 border-b border-amber-900/40 py-3 px-4">
          <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-3 text-sm text-stone-300">
            <div className="flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-amber-400" />
              <span>
                Xin chào: <strong className="text-white">{user.fullName || user.email}</strong>
              </span>
            </div>
            <Link
              to={getWorkspacePath(user.role)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-[#8F2635] hover:bg-[#781f2c] text-white font-medium text-xs transition-colors"
            >
              <span>Vào không gian {user.role === 'CUSTOMER' ? 'Khách hàng' : 'Nghiệp vụ'}</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
        </div>
      )}

      {/* 2. GIỚI THIỆU NGẮN VỀ HƯƠNG VIỆT */}
      <section className="py-10 sm:py-16 bg-white border-b border-stone-200">
        <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 sm:gap-12 items-center">
            <div>
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-amber-100 text-amber-900 text-xs font-semibold uppercase tracking-wider mb-4">
                <Sparkles className="w-3.5 h-3.5 text-amber-600" />
                Về Chúng Tôi • Tinh Hoa Ẩm Thực
              </div>
              <h2 className="text-3xl sm:text-4xl font-bold font-display text-stone-900 mb-6 leading-tight">
                Hương Việt — Trọn Vị Ẩm Thực Việt, Đậm Tình Sum Họp
              </h2>
              <p className="text-stone-600 text-base leading-relaxed mb-6 font-light">
                Ra đời với sứ mệnh gìn giữ và tôn vinh những giá trị ẩm thực truyền thống Việt Nam, 
                nhà hàng <strong>Hương Việt</strong> chọn lọc những nguyên liệu tươi ngon nhất từ các 
                vùng miền để kiến tạo nên những món ăn đậm đà bản sắc nhưng được trình bày theo phong 
                cách hiện đại, sang trọng chuẩn mực 5 sao.
              </p>
              <div className="grid grid-cols-2 gap-4 mb-8">
                <div className="flex items-start gap-3">
                  <CheckCircle2 className="w-5 h-5 text-brand-600 mt-0.5 shrink-0" />
                  <div>
                    <h4 className="font-semibold text-stone-900 text-sm">100% Tươi Sạch</h4>
                    <p className="text-xs text-stone-500">Nguyên liệu nhập mới trong ngày từ trang trại hữu cơ</p>
                  </div>
                </div>
                <div className="flex items-start gap-3">
                  <CheckCircle2 className="w-5 h-5 text-brand-600 mt-0.5 shrink-0" />
                  <div>
                    <h4 className="font-semibold text-stone-900 text-sm">Nghệ Nhân Ẩm Thực</h4>
                    <p className="text-xs text-stone-500">Bếp trưởng hơn 20 năm kinh nghiệm ẩm thực 3 miền</p>
                  </div>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <Link
                  to="/reservation"
                  className="px-5 py-2.5 bg-[#8F2635] hover:bg-[#781f2c] text-white font-medium text-xs rounded transition-colors flex items-center gap-1.5"
                >
                  <CalendarCheck className="w-3.5 h-3.5" />
                  Đặt Bàn Ngay
                </Link>
                <Link
                  to="/menu"
                  className="px-5 py-2.5 bg-[#F7F7F7] hover:bg-[#E5E5E5] text-[#292929] border border-[#E5E5E5] font-medium text-xs rounded transition-colors flex items-center gap-1.5"
                >
                  <BookOpen className="w-3.5 h-3.5" />
                  Khám Phá Thực Đơn
                </Link>
              </div>
            </div>

            <div className="relative">
              <div className="aspect-[4/3] rounded-2xl overflow-hidden shadow-2xl border-4 border-white">
                <img
                  src="https://images.unsplash.com/photo-1555396273-367ea4eb4db5?auto=format&fit=crop&w=1000&q=80"
                  alt="Không gian nhà hàng Hương Việt"
                  className="w-full h-full object-cover hover:scale-105 transition-transform duration-700"
                />
              </div>
              <div className="absolute -bottom-6 -left-6 bg-stone-900 text-white p-5 rounded-2xl shadow-xl border border-stone-800 max-w-xs hidden sm:block">
                <div className="flex items-center gap-3 mb-2">
                  <Award className="w-6 h-6 text-amber-400" />
                  <span className="font-bold text-sm">Chứng Nhận Chất Lượng</span>
                </div>
                <p className="text-xs text-stone-400">
                  Top 10 Nhà hàng Ẩm thực Việt Nam được thực khách yêu thích nhất 2026.
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 3. DANH MỤC & MÓN ĂN NỔI BẬT (Lọc bỏ ITEM-*) */}
      <section className="py-20 bg-stone-50">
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
            <div className="bg-white rounded-2xl p-4 border border-stone-200/80 hover:shadow-lg transition-all group">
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
              <div className="flex items-center justify-between pt-2 border-t border-stone-100">
                <span className="text-brand-600 font-bold text-base">395.000đ</span>
                <span className="text-[11px] text-stone-400">20 phút</span>
              </div>
            </div>

            <div className="bg-white rounded-2xl p-4 border border-stone-200/80 hover:shadow-lg transition-all group">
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
                Bò vân mỡ mềm tan thơm hương khói tre tự nhiên ăn kèm muối kiến vàng Phú Yên.
              </p>
              <div className="flex items-center justify-between pt-2 border-t border-stone-100">
                <span className="text-brand-600 font-bold text-base">320.000đ</span>
                <span className="text-[11px] text-stone-400">18 phút</span>
              </div>
            </div>

            <div className="bg-white rounded-2xl p-4 border border-stone-200/80 hover:shadow-lg transition-all group">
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
              <div className="flex items-center justify-between pt-2 border-t border-stone-100">
                <span className="text-brand-600 font-bold text-base">165.000đ</span>
                <span className="text-[11px] text-stone-400">20 phút</span>
              </div>
            </div>

            <div className="bg-white rounded-2xl p-4 border border-stone-200/80 hover:shadow-lg transition-all group">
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
              <div className="flex items-center justify-between pt-2 border-t border-stone-100">
                <span className="text-brand-600 font-bold text-base">55.000đ</span>
                <span className="text-[11px] text-stone-400">5 phút</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 4. KHÔNG GIAN NHÀ HÀNG: TRONG NHÀ, SÂN VƯỜN & PHÒNG VIP */}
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
            {/* Card 1: Trong nhà */}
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

            {/* Card 2: Sân vườn */}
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

            {/* Card 3: Phòng VIP */}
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

      {/* 5. CÁC TIỆN ÍCH HOẶC DỊCH VỤ ĐẶT BÀN */}
      <section className="py-10 sm:py-16 bg-white border-y border-stone-200">
        <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8">
          <div className="text-center max-w-2xl mx-auto mb-8 sm:mb-12">
            <span className="text-xs font-bold text-brand-600 uppercase tracking-widest block mb-2">
              Dịch Vụ Chu Đáo
            </span>
            <h2 className="text-2xl sm:text-3xl font-bold font-display text-stone-900">
              Tiện Ích Vượt Trội Dành Cho Thực Khách
            </h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-8">
            <div className="text-center p-6 rounded-2xl bg-stone-50 border border-stone-200/80">
              <div className="w-12 h-12 rounded-xl bg-brand-100 text-brand-600 mx-auto mb-4 flex items-center justify-center">
                <CalendarCheck className="w-6 h-6" />
              </div>
              <h4 className="font-bold text-stone-900 text-base mb-2">Đặt Bàn Linh Hoạt</h4>
              <p className="text-xs text-stone-500">Chọn khu vực yêu thích và tự động gợi ý ghép bàn phù hợp cho đoàn đông.</p>
            </div>

            <div className="text-center p-6 rounded-2xl bg-stone-50 border border-stone-200/80">
              <div className="w-12 h-12 rounded-xl bg-amber-100 text-amber-600 mx-auto mb-4 flex items-center justify-center">
                <UtensilsCrossed className="w-6 h-6" />
              </div>
              <h4 className="font-bold text-stone-900 text-base mb-2">Chế Biến Tươi Ngon</h4>
              <p className="text-xs text-stone-500">Nguyên liệu tuyển chọn mỗi ngày, lên món nhanh chóng và phục vụ nóng hổi.</p>
            </div>

            <div className="text-center p-6 rounded-2xl bg-stone-50 border border-stone-200/80">
              <div className="w-12 h-12 rounded-xl bg-emerald-100 text-emerald-600 mx-auto mb-4 flex items-center justify-center">
                <ShieldCheck className="w-6 h-6" />
              </div>
              <h4 className="font-bold text-stone-900 text-base mb-2">Thanh Toán An Toàn</h4>
              <p className="text-xs text-stone-500">Đa dạng phương thức chuyển khoản, tiền mặt, thẻ, minh bạch hóa đơn.</p>
            </div>

            <div className="text-center p-6 rounded-2xl bg-stone-50 border border-stone-200/80">
              <div className="w-12 h-12 rounded-xl bg-blue-100 text-blue-600 mx-auto mb-4 flex items-center justify-center">
                <HeartHandshake className="w-6 h-6" />
              </div>
              <h4 className="font-bold text-stone-900 text-base mb-2">Chăm Sóc Tận Tâm</h4>
              <p className="text-xs text-stone-500">Đội ngũ phục vụ chuyên nghiệp, hỗ trợ trang trí tiệc sinh nhật, kỷ niệm.</p>
            </div>
          </div>
        </div>
      </section>

      {/* 6. KHU VỰC KÊU GỌI ĐẶT BÀN (FORM ĐẶT BÀN NHANH) */}
      <section className="py-12 sm:py-20 bg-gradient-to-br from-stone-950 via-stone-900 to-amber-950 text-white relative overflow-hidden">
        <div className="absolute inset-0 opacity-10 bg-[radial-gradient(#d97706_1px,transparent_1px)] [background-size:16px_16px]" />
        <div className="max-w-5xl mx-auto px-3 sm:px-6 lg:px-8 relative z-10">
          <div className="text-center mb-6 sm:mb-10">
            <span className="text-xs font-bold text-amber-400 uppercase tracking-widest block mb-2">
              Đặt Bàn Trực Tuyến
            </span>
            <h2 className="text-2xl sm:text-4xl font-bold font-display text-white mb-3 sm:mb-4">
              Sẵn Sàng Cho Bữa Tiệc Ẩm Thực Tinh Hoa
            </h2>
            <p className="text-stone-300 text-xs sm:text-sm max-w-xl mx-auto">
              Đặt bàn trước để được ưu tiên sắp xếp vị trí ngắm cảnh đẹp nhất và phục vụ chu đáo nhất.
            </p>
          </div>

          <div className="bg-white rounded-2xl p-4 sm:p-8 shadow-lg text-stone-900 border border-stone-200">
            <form onSubmit={handleQuickBook} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4 items-end">
              <div>
                <label className="block text-xs font-semibold text-stone-700 mb-1.5 text-left">
                  Chi Nhánh
                </label>
                <select
                  value={quickBranch}
                  onChange={(e) => setQuickBranch(e.target.value)}
                  className="w-full h-11 px-3 text-sm rounded-xl bg-stone-50 border border-stone-200 text-stone-800 focus:outline-none focus:ring-2 focus:ring-brand-500"
                >
                  {branches.length > 0 ? (
                    branches.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name}
                      </option>
                    ))
                  ) : (
                    <option value="">Chọn chi nhánh</option>
                  )}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-stone-700 mb-1.5 text-left">
                  Ngày Đến
                </label>
                <input
                  type="date"
                  value={quickDate}
                  min={new Date().toISOString().split('T')[0]}
                  onChange={(e) => setQuickDate(e.target.value)}
                  className="w-full h-11 px-3 text-sm rounded-xl bg-stone-50 border border-stone-200 text-stone-800 focus:outline-none focus:ring-2 focus:ring-brand-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-stone-700 mb-1.5 text-left">
                  Khung Giờ
                </label>
                <select
                  value={quickTime}
                  onChange={(e) => setQuickTime(e.target.value)}
                  className="w-full h-11 px-3 text-sm rounded-xl bg-stone-50 border border-stone-200 text-stone-800 focus:outline-none focus:ring-2 focus:ring-brand-500"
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
                <label className="block text-xs font-semibold text-stone-700 mb-1.5 text-left">
                  Số Lượng Khách
                </label>
                <select
                  value={quickGuests}
                  onChange={(e) => setQuickGuests(e.target.value)}
                  className="w-full h-11 px-3 text-sm rounded-xl bg-stone-50 border border-stone-200 text-stone-800 focus:outline-none focus:ring-2 focus:ring-brand-500"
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
                  className="w-full h-11 px-4 bg-[#8F2635] hover:bg-[#781f2c] text-white font-medium text-xs rounded transition-colors flex items-center justify-center gap-1.5"
                >
                  Tìm Bàn Trống
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </form>
          </div>
        </div>
      </section>

      {/* 7. FOOTER CHỨA THÔNG TIN LIÊN HỆ THỰC TẾ */}
      <footer className="bg-stone-900 text-stone-400 py-12 border-t border-stone-800 text-sm">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-1 md:grid-cols-3 gap-8">
          <div>
            <h3 className="text-white font-display text-lg font-bold mb-3">
              Hương Việt — Ẩm Thực Tinh Hoa
            </h3>
            <p className="text-xs text-stone-400 leading-relaxed mb-4">
              Không gian ẩm thực truyền thống kết hợp chuẩn mực dịch vụ đương đại. Trọn vị quê hương, ấm tình sum vầy.
            </p>
            <div className="text-xs text-stone-500">
              © 2026 Nhà hàng Hương Việt. Bản quyền được bảo lưu.
            </div>
          </div>

          <div>
            <h4 className="text-white font-semibold text-sm mb-3">Thông Tin Liên Hệ</h4>
            <ul className="space-y-2 text-xs">
              <li className="flex items-center gap-2">
                <MapPin className="w-4 h-4 text-amber-500 shrink-0" />
                <span>Quận 12, TP. Hồ Chí Minh</span>
              </li>
              <li className="flex items-center gap-2">
                <Phone className="w-4 h-4 text-amber-500 shrink-0" />
                <span>Hotline Đặt Bàn: 0333937297</span>
              </li>
              <li className="flex items-center gap-2">
                <Mail className="w-4 h-4 text-amber-500 shrink-0" />
                <span>Email: quanghung@gmail.com</span>
              </li>
            </ul>
          </div>

          <div>
            <h4 className="text-white font-semibold text-sm mb-3">Thời Gian Hoạt Động</h4>
            <p className="text-xs text-stone-400 mb-2">
              Thứ Hai — Chủ Nhật: <strong>10:00 — 22:30</strong>
            </p>
            <p className="text-xs text-stone-500 mb-4">
              (Bao gồm các ngày lễ và Tết nguyên đán)
            </p>
            <div className="flex gap-3">
              <Link
                to="/reservation"
                className="text-xs font-semibold text-amber-400 hover:text-amber-300 underline"
              >
                Đặt bàn giữ chỗ
              </Link>
              <span>•</span>
              <Link
                to="/menu"
                className="text-xs font-semibold text-amber-400 hover:text-amber-300 underline"
              >
                Xem thực đơn
              </Link>
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
};

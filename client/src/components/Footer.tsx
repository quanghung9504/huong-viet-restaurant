import React from 'react';
import { UtensilsCrossed, Phone, Mail, MapPin, Clock, ShieldCheck } from 'lucide-react';
import { Link } from 'react-router-dom';

export const Footer: React.FC = () => {
  return (
    <footer className="bg-stone-900 text-stone-300 pt-16 pb-12 border-t border-stone-800">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-10 mb-12">
          {/* Brand Intro */}
          <div>
            <div className="flex items-center gap-3 mb-4">
              <div className="w-10 h-10 rounded-xl bg-brand-600 flex items-center justify-center text-white">
                <UtensilsCrossed className="w-5 h-5" />
              </div>
              <span className="text-xl font-bold font-display text-white">HƯƠNG VIỆT</span>
            </div>
            <p className="text-sm text-stone-400 leading-relaxed mb-4">
              Tinh hoa ẩm thực truyền thống & đương đại Việt Nam. Cam kết nguyên liệu hữu cơ tươi ngon, không gian ấm cúng và trải nghiệm dịch vụ đẳng cấp 5 sao.
            </p>
            <div className="flex items-center gap-2 text-xs text-amber-400 font-medium">
              <ShieldCheck className="w-4 h-4" />
              Chứng nhận An toàn Vệ sinh Thực phẩm Chuẩn Quốc Tế
            </div>
          </div>

          {/* Quick Links */}
          <div>
            <h4 className="text-white font-semibold text-sm uppercase tracking-wider mb-4">
              Dịch Vụ Trực Tuyến
            </h4>
            <ul className="space-y-2.5 text-sm">
              <li>
                <Link to="/reservation" className="hover:text-brand-400 transition-colors">
                  Đặt bàn trực tuyến giữ chỗ
                </Link>
              </li>
              <li>
                <Link to="/menu" className="hover:text-brand-400 transition-colors">
                  Khám phá thực đơn đặc sắc
                </Link>
              </li>
              <li>
                <Link to="/lookup" className="hover:text-brand-400 transition-colors">
                  Tra cứu thông tin đặt bàn
                </Link>
              </li>
              <li>
                <Link to="/qr-order" className="hover:text-brand-400 transition-colors">
                  Gọi món bằng mã QR tại bàn
                </Link>
              </li>
            </ul>
          </div>

          {/* Operating Hours & Policy */}
          <div>
            <h4 className="text-white font-semibold text-sm uppercase tracking-wider mb-4">
              Giờ Hoạt Động & Quy Định
            </h4>
            <ul className="space-y-2.5 text-sm text-stone-400">
              <li className="flex items-start gap-2">
                <Clock className="w-4 h-4 text-brand-500 shrink-0 mt-0.5" />
                <span>
                  Thứ 2 - Chủ Nhật: <br />
                  <strong className="text-stone-200">08:00 - 22:30</strong> (Nhận bàn muộn nhất 21:00)
                </span>
              </li>
              <li className="text-xs text-stone-500">
                * Giữ bàn tối đa 15 phút sau giờ hẹn trước khi chuyển sang danh sách chờ.
              </li>
              <li className="text-xs text-stone-500">
                * Khách đoàn từ 6 người vui lòng đặt cọc theo chính sách nhà hàng.
              </li>
            </ul>
          </div>

          {/* Contact Details */}
          <div>
            <h4 className="text-white font-semibold text-sm uppercase tracking-wider mb-4">
              Liên Hệ & Chi Nhánh
            </h4>
            <ul className="space-y-3 text-sm text-stone-400">
              <li className="flex items-start gap-2.5">
                <MapPin className="w-4 h-4 text-brand-500 shrink-0 mt-1" />
                <span>136 Nguyễn Du, Phường Bến Thành, Quận 1, TP. Hồ Chí Minh</span>
              </li>
              <li className="flex items-center gap-2.5">
                <Phone className="w-4 h-4 text-brand-500 shrink-0" />
                <span>Hotline: <strong className="text-stone-200">1900 6868</strong> - 028 3822 6868</span>
              </li>
              <li className="flex items-center gap-2.5">
                <Mail className="w-4 h-4 text-brand-500 shrink-0" />
                <span>contact@huongviet.com.vn</span>
              </li>
            </ul>
          </div>
        </div>

        <div className="pt-8 border-t border-stone-800 text-center text-xs text-stone-500">
          © 2026 Nhà Hàng Ẩm Thực Hương Việt. Đồ án tốt nghiệp Hệ thống quản lý nhà hàng & đặt bàn trực tuyến.
        </div>
      </div>
    </footer>
  );
};

import React from 'react';
import { UtensilsCrossed, Phone, Mail, MapPin, Clock, ShieldCheck } from 'lucide-react';
import { Link } from 'react-router-dom';

export const Footer: React.FC = () => {
  return (
    <footer className="bg-[#263B35] text-[#C5D2CE] pt-12 pb-10 border-t border-[#314B44]">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-8 mb-10">
          {/* Brand Intro */}
          <div>
            <div className="flex items-center gap-2.5 mb-3">
              <div className="w-9 h-9 rounded-lg bg-[#8F2635] border border-white/15 flex items-center justify-center text-white">
                <UtensilsCrossed className="w-5 h-5" />
              </div>
              <span className="text-lg font-bold text-white">Hương Việt – Ẩm thực Tinh hoa</span>
            </div>
            <p className="text-sm text-white/75 leading-relaxed mb-3">
              Hệ thống Quản lý Nhà hàng và Đặt bàn Trực tuyến Hương Việt — Hỗ trợ đặt bàn nhanh chóng, gọi món tại bàn và quản lý vận hành chi nhánh.
            </p>
            <div className="flex items-center gap-2 text-xs text-white/90 font-medium">
              <ShieldCheck className="w-4 h-4" />
              Tiêu chuẩn Vệ sinh An toàn Thực phẩm
            </div>
          </div>

          {/* Quick Links */}
          <div>
            <h4 className="text-white font-semibold text-sm uppercase tracking-wider mb-3">
              Dịch Vụ Trực Tuyến
            </h4>
            <ul className="space-y-2 text-sm">
              <li>
                <Link to="/reservation" className="text-white/75 hover:text-white transition-colors">
                  Đặt bàn trực tuyến
                </Link>
              </li>
              <li>
                <Link to="/menu" className="text-white/75 hover:text-white transition-colors">
                  Thực đơn & Bảng giá
                </Link>
              </li>
              <li>
                <Link to="/lookup" className="text-white/75 hover:text-white transition-colors">
                  Tra cứu đặt bàn
                </Link>
              </li>
              <li>
                <Link to="/order" className="text-white/75 hover:text-white transition-colors">
                  Gọi món tại bàn
                </Link>
              </li>
            </ul>
          </div>

          {/* Operating Hours & Policy */}
          <div>
            <h4 className="text-white font-semibold text-sm uppercase tracking-wider mb-3">
              Giờ Hoạt Động & Quy Định
            </h4>
            <ul className="space-y-2 text-sm text-white/75">
              <li className="flex items-start gap-2">
                <Clock className="w-4 h-4 text-white shrink-0 mt-0.5" />
                <span>
                  Thứ 2 - Chủ Nhật: <br />
                  <strong className="text-white">08:00 - 22:30</strong>
                </span>
              </li>
              <li className="text-xs text-white/70">
                * Giữ bàn tối đa 15 phút sau giờ hẹn trước khi hủy quá giờ.
              </li>
              <li className="text-xs text-white/70">
                * Đoàn từ 6 khách trở lên áp dụng đặt cọc theo chính sách nhà hàng.
              </li>
            </ul>
          </div>

          {/* Contact Details */}
          <div>
            <h4 className="text-white font-semibold text-sm uppercase tracking-wider mb-3">
              Liên Hệ & Chi Nhánh
            </h4>
            <ul className="space-y-2.5 text-sm text-white/75">
              <li className="flex items-start gap-2">
                <MapPin className="w-4 h-4 text-white shrink-0 mt-0.5" />
                <span>136 Nguyễn Du, Quận 1, TP. Hồ Chí Minh</span>
              </li>
              <li className="flex items-center gap-2">
                <Phone className="w-4 h-4 text-white shrink-0" />
                <span>Hotline: <strong className="text-white">0333937297</strong></span>
              </li>
              <li className="flex items-center gap-2">
                <Mail className="w-4 h-4 text-white shrink-0" />
                <span>quanghung@gmail.com</span>
              </li>
            </ul>
          </div>
        </div>

        <div className="pt-6 border-t border-white/15 text-center text-xs text-white/70">
          © 2026 Hương Việt – Ẩm thực Tinh hoa. Hệ thống quản lý nhà hàng và đặt bàn trực tuyến.
        </div>
      </div>
    </footer>
  );
};

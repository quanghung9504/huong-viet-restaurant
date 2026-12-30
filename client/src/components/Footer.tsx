import React from 'react';
import { UtensilsCrossed, Phone, Mail, MapPin, Clock, ShieldCheck } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useRestaurantPublicData } from '../hooks/useRestaurantPublicData';

export const Footer: React.FC = () => {
  const { branches, restaurantInfo, openHoursLabel } = useRestaurantPublicData();

  const hotline = restaurantInfo?.phone || '1900 6868';
  const email = restaurantInfo?.email || 'contact@huongviet.com.vn';
  const brandName = restaurantInfo?.name || 'Hương Việt – Ẩm thực Tinh hoa';
  const bufferMinutes = restaurantInfo?.bufferTimeMinutes ?? 15;
  const depositGuests = restaurantInfo?.depositRequiredGuest ?? 6;
  const depositAmount = Number(restaurantInfo?.defaultDepositAmount ?? 200000);
  const cancelHours = restaurantInfo?.cancellationHoursLimit ?? 2;

  return (
    <footer className="bg-[#263B35] text-[#C5D2CE] pt-10 pb-20 lg:pb-8 border-t border-[#314B44]">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-8 mb-8">
          {/* Giới thiệu thương hiệu */}
          <div>
            <div className="flex items-center gap-2.5 mb-3">
              <div className="w-9 h-9 rounded-lg bg-[#8F2635] border border-white/15 flex items-center justify-center text-white shrink-0">
                <UtensilsCrossed className="w-5 h-5" />
              </div>
              <span className="text-base font-bold text-white leading-tight">{brandName}</span>
            </div>
            <p className="text-xs sm:text-sm text-white/80 leading-relaxed mb-3">
              {restaurantInfo?.tagline ||
                'Không gian ẩm thực truyền thống Việt Nam tinh tế, đặt bàn trực tuyến nhanh chóng và phục vụ tận tâm.'}
            </p>
            <div className="flex items-center gap-2 text-xs text-white/90 font-medium">
              <ShieldCheck className="w-4 h-4 shrink-0 text-emerald-300" />
              <span>Tiêu chuẩn Vệ sinh An toàn Thực phẩm</span>
            </div>
          </div>

          {/* Điều hướng khách hàng */}
          <div>
            <h4 className="text-white font-semibold text-xs uppercase tracking-wider mb-3">
              Dịch Vụ Khách Hàng
            </h4>
            <ul className="space-y-2 text-sm">
              <li>
                <Link to="/menu" className="text-white/80 hover:text-white transition-colors">
                  Thực đơn & Bảng giá
                </Link>
              </li>
              <li>
                <Link to="/reservation" className="text-white/80 hover:text-white transition-colors">
                  Đặt bàn trực tuyến
                </Link>
              </li>
              <li>
                <Link to="/lookup" className="text-white/80 hover:text-white transition-colors">
                  Tra cứu & Hủy đặt bàn
                </Link>
              </li>
              <li>
                <Link to="/customer" className="text-white/80 hover:text-white transition-colors">
                  Tài khoản thành viên
                </Link>
              </li>
            </ul>
          </div>

          {/* Giờ mở cửa & Chính sách đồng bộ */}
          <div>
            <h4 className="text-white font-semibold text-xs uppercase tracking-wider mb-3">
              Giờ Mở Cửa & Chính Sách
            </h4>
            <ul className="space-y-2 text-xs sm:text-sm text-white/80">
              <li className="flex items-start gap-2">
                <Clock className="w-4 h-4 text-white shrink-0 mt-0.5" />
                <span>
                  Thứ 2 – Chủ Nhật:{' '}
                  <strong className="text-white">{openHoursLabel}</strong>
                </span>
              </li>
              <li className="text-xs text-white/75">
                • Giữ bàn tối đa {bufferMinutes} phút sau giờ hẹn.
              </li>
              <li className="text-xs text-white/75">
                • Đoàn từ {depositGuests} khách áp dụng cọc {depositAmount.toLocaleString('vi-VN')}đ.
              </li>
              <li className="text-xs text-white/75">
                • Hỗ trợ hủy bàn trực tuyến trước ít nhất {cancelHours} giờ.
              </li>
            </ul>
          </div>

          {/* Hệ thống chi nhánh & Liên hệ thật từ DB */}
          <div>
            <h4 className="text-white font-semibold text-xs uppercase tracking-wider mb-3">
              Hệ Thống Chi Nhánh & Liên Hệ
            </h4>
            <ul className="space-y-2.5 text-xs sm:text-sm text-white/80">
              {branches.length > 0 ? (
                branches.map((branch) => (
                  <li key={branch.id} className="flex items-start gap-2">
                    <MapPin className="w-4 h-4 text-white shrink-0 mt-0.5" />
                    <div>
                      <strong className="text-white block text-xs">{branch.name}</strong>
                      <span className="text-xs text-white/75 block">{branch.address}</span>
                      {(branch.phone || branch.openTime) && (
                        <span className="text-[11px] text-white/70 block">
                          {branch.phone ? `ĐT: ${branch.phone}` : ''}
                          {branch.phone && branch.openTime ? ' • ' : ''}
                          {branch.openTime && branch.closeTime ? `${branch.openTime}–${branch.closeTime}` : ''}
                        </span>
                      )}
                    </div>
                  </li>
                ))
              ) : (
                <li className="text-xs text-white/70">Đang tải danh sách chi nhánh...</li>
              )}
              <li className="flex items-center gap-2 pt-1">
                <Phone className="w-4 h-4 text-white shrink-0" />
                <span>
                  Tổng đài: <strong className="text-white">{hotline}</strong>
                </span>
              </li>
              <li className="flex items-center gap-2">
                <Mail className="w-4 h-4 text-white shrink-0" />
                <span>{email}</span>
              </li>
            </ul>
          </div>
        </div>

        <div className="pt-5 border-t border-white/15 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-white/75">
          <span>© 2026 {brandName}. Bản quyền được bảo lưu.</span>
          <span>Ẩm thực Việt Nam truyền thống & Đặt bàn trực tuyến</span>
        </div>
      </div>
    </footer>
  );
};

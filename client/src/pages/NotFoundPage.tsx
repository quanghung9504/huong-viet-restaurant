import React from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useDocumentTitle } from '../hooks/useDocumentTitle';
import { SYSTEM_SHORT_NAME } from '../utils/pageTitle';
import { Compass, Home, ArrowLeft, UtensilsCrossed } from 'lucide-react';

export const NotFoundPage: React.FC = () => {
  const navigate = useNavigate();
  const { user } = useAuth();

  useDocumentTitle(
    `Không tìm thấy trang | ${SYSTEM_SHORT_NAME}`,
    'Địa chỉ liên kết bạn đang truy cập không tồn tại trên hệ thống.'
  );

  const getRoleLandingPath = (role?: string) => {
    switch (role) {
      case 'SUPER_ADMIN':
        return '/super-admin';
      case 'ADMIN':
      case 'RESTAURANT_MANAGER':
      case 'MANAGER':
        return '/admin';
      case 'RECEPTIONIST':
        return '/reception';
      case 'WAITER':
        return '/waiter';
      case 'CHEF':
      case 'KITCHEN_STAFF':
        return '/kitchen';
      case 'CASHIER':
        return '/cashier';
      case 'INVENTORY_MANAGER':
        return '/inventory';
      case 'CUSTOMER':
        return '/customer';
      default:
        return '/';
    }
  };

  return (
    <div className="min-h-[75vh] flex items-center justify-center px-4 py-16 bg-[#F7F7F7] text-[#292929]">
      <div className="max-w-md w-full bg-[#FFFFFF] border border-[#E5E5E5] rounded p-6 text-center shadow-none">
        <div className="w-12 h-12 bg-[#8F2635]/10 text-[#8F2635] rounded-full flex items-center justify-center mx-auto mb-3">
          <Compass className="w-6 h-6" />
        </div>

        <span className="text-[11px] font-semibold text-[#8F2635] uppercase tracking-wider block mb-1">
          Mã Lỗi 404 • Không Tìm Thấy Trang
        </span>
        <h1 className="text-xl font-semibold text-[#292929] mb-2">
          Trang Này Không Tồn Tại
        </h1>
        <p className="text-[#777777] text-xs mb-6 leading-relaxed">
          Đường dẫn bạn vừa truy cập có thể đã được thay đổi hoặc tạm thời không khả dụng.
        </p>

        <div className="space-y-2">
          {user && (
            <button
              onClick={() => navigate(getRoleLandingPath(user.role))}
              className="w-full h-8 flex items-center justify-center gap-1.5 rounded text-xs font-medium bg-[#292929] hover:bg-[#1a1a1a] text-white transition-colors"
            >
              <UtensilsCrossed className="w-3.5 h-3.5 text-[#8F2635]" />
              Về không gian làm việc của bạn
            </button>
          )}

          <button
            onClick={() => navigate('/')}
            className="w-full h-8 flex items-center justify-center gap-1.5 rounded text-xs font-medium bg-[#8F2635] hover:bg-[#781f2c] text-white transition-colors"
          >
            <Home className="w-3.5 h-3.5" />
            Về trang chủ
          </button>

          <button
            onClick={() => navigate(-1)}
            className="w-full h-8 flex items-center justify-center gap-1.5 rounded text-xs font-medium bg-[#FFFFFF] border border-[#E5E5E5] text-[#292929] hover:bg-[#F7F7F7] transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Quay lại trang trước
          </button>
        </div>
      </div>
    </div>
  );
};

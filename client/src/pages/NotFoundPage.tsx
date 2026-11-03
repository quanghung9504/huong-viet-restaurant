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
      case 'INVENTORY_STAFF':
        return '/inventory';
      case 'CUSTOMER':
        return '/customer';
      default:
        return '/';
    }
  };

  return (
    <div className="min-h-[75vh] flex items-center justify-center px-4 py-16">
      <div className="max-w-lg w-full bg-white border border-stone-200 rounded-3xl p-8 sm:p-10 text-center shadow-xl shadow-stone-200/50 relative overflow-hidden">
        <div className="absolute -top-16 -right-16 w-36 h-36 bg-brand-500/10 rounded-full blur-2xl pointer-events-none" />
        <div className="absolute -bottom-16 -left-16 w-36 h-36 bg-amber-500/10 rounded-full blur-2xl pointer-events-none" />

        <div className="w-20 h-20 bg-gradient-to-tr from-brand-600 to-amber-500 text-white rounded-2xl flex items-center justify-center mx-auto mb-6 shadow-lg shadow-brand-500/20">
          <Compass className="w-10 h-10 animate-spin" style={{ animationDuration: '12s' }} />
        </div>

        <span className="text-xs font-bold text-brand-600 uppercase tracking-widest block mb-2">
          Mã Lỗi 404 • Không Tìm Thấy Trang
        </span>
        <h1 className="text-3xl sm:text-4xl font-extrabold font-display text-stone-900 mb-3">
          Trang Này Không Tồn Tại
        </h1>
        <p className="text-stone-600 text-sm leading-relaxed mb-8">
          Đường dẫn bạn vừa truy cập có thể đã bị đổi tên, xóa bỏ hoặc tạm thời không khả dụng trong Hệ thống quản lý nhà hàng Hương Việt.
        </p>

        <div className="space-y-3">
          {user && (
            <button
              onClick={() => navigate(getRoleLandingPath(user.role))}
              className="w-full flex items-center justify-center gap-2 py-3 px-5 rounded-xl font-bold bg-stone-900 hover:bg-stone-800 text-white transition-all shadow-md text-sm"
            >
              <UtensilsCrossed className="w-4 h-4 text-amber-400" />
              Về Không Gian Làm Việc Của Bạn
            </button>
          )}

          <button
            onClick={() => navigate('/')}
            className="w-full flex items-center justify-center gap-2 py-3 px-5 rounded-xl font-bold bg-brand-600 hover:bg-brand-700 text-white transition-all shadow-md text-sm"
          >
            <Home className="w-4 h-4" />
            Về Trang Chủ Hương Việt
          </button>

          <button
            onClick={() => navigate(-1)}
            className="w-full flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl font-semibold bg-stone-100 hover:bg-stone-200 text-stone-700 transition-colors text-sm"
          >
            <ArrowLeft className="w-4 h-4" />
            Quay Lại Trang Trước
          </button>
        </div>
      </div>
    </div>
  );
};

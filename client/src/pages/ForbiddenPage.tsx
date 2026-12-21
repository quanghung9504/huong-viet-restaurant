import React from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { ShieldAlert, ArrowLeft, Home } from 'lucide-react';
import { useDocumentTitle } from '../hooks/useDocumentTitle';
import { SYSTEM_SHORT_NAME } from '../utils/pageTitle';

export const ForbiddenPage: React.FC = () => {
  useDocumentTitle(
    `Truy cập bị từ chối | ${SYSTEM_SHORT_NAME}`,
    'Bạn không có quyền truy cập vào đường dẫn này.'
  );

  const navigate = useNavigate();
  const { user } = useAuth();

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

  const getRoleDisplayName = (role?: string) => {
    const roles: Record<string, string> = {
      SUPER_ADMIN: 'Quản Trị Hệ Thống',
      MANAGER: 'Quản Lý Chi Nhánh',
      RECEPTIONIST: 'Nhân Viên Lễ Tân',
      WAITER: 'Nhân Viên Phục Vụ',
      CHEF: 'Đầu Bếp / Bếp Trưởng',
      CASHIER: 'Nhân Viên Thu Ngân',
      INVENTORY_MANAGER: 'Quản Lý Kho',
      CUSTOMER: 'Khách Hàng',
    };
    return (role && roles[role]) || role || 'Khách vãng lai';
  };

  const targetPath = getRoleLandingPath(user?.role);

  return (
    <div className="min-h-[80vh] flex items-center justify-center px-4 py-12 bg-[#F7F7F7] text-[#292929]">
      <div className="max-w-md w-full bg-[#FFFFFF] border border-[#E5E5E5] rounded p-6 text-center shadow-none">
        <div className="w-12 h-12 bg-[#C73535]/10 text-[#C73535] rounded-full flex items-center justify-center mx-auto mb-4 border border-[#C73535]/20">
          <ShieldAlert className="w-6 h-6" />
        </div>

        <h1 className="text-xl font-semibold text-[#292929] mb-1">403 — Quyền Truy Cập Bị Từ Chối</h1>
        <p className="text-[#777777] text-xs mb-5">
          Tài khoản của bạn không có đủ quyền hạn phân quyền (RBAC) để truy cập chức năng này.
        </p>

        {user && (
          <div className="bg-[#F7F7F7] rounded p-3 mb-5 border border-[#E5E5E5] text-left text-xs space-y-1">
            <div className="text-[10px] text-[#777777] uppercase font-medium">Tài khoản hiện tại:</div>
            <div className="font-semibold text-[#292929]">{user.fullName || user.email}</div>
            <div className="text-[#8F2635] font-medium">Vai trò: {getRoleDisplayName(user.role)}</div>
            {user.branchId && (
              <div className="text-[#777777]">Chi nhánh: <span className="text-[#292929] font-medium">{user.branchId}</span></div>
            )}
          </div>
        )}

        <div className="space-y-2">
          <button
            onClick={() => navigate(targetPath)}
            className="w-full h-8 flex items-center justify-center gap-1.5 rounded text-xs font-medium bg-[#8F2635] hover:bg-[#781f2c] text-white transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Về không gian làm việc của bạn
          </button>

          <button
            onClick={() => navigate('/')}
            className="w-full h-8 flex items-center justify-center gap-1.5 rounded text-xs font-medium bg-[#FFFFFF] border border-[#E5E5E5] text-[#292929] hover:bg-[#F7F7F7] transition-colors"
          >
            <Home className="w-3.5 h-3.5" />
            Về trang chủ
          </button>
        </div>
      </div>
    </div>
  );
};

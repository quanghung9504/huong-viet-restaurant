import React from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { ShieldAlert, ArrowLeft, LogOut, Home } from 'lucide-react';

export const ForbiddenPage: React.FC = () => {
  const navigate = useNavigate();
  const { user, logout } = useAuth();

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

  const getRoleDisplayName = (role?: string) => {
    const roles: Record<string, string> = {
      SUPER_ADMIN: 'Quản Trị Hệ Thống (Super Admin)',
      MANAGER: 'Quản Lý Chi Nhánh (Manager)',
      RECEPTIONIST: 'Nhân Viên Lễ Tân (Receptionist)',
      WAITER: 'Nhân Viên Phục Vụ (Waiter)',
      CHEF: 'Đầu Bếp / Bếp Trưởng (Chef)',
      CASHIER: 'Nhân Viên Thu Ngân (Cashier)',
      INVENTORY_MANAGER: 'Quản Lý Kho (Inventory)',
      CUSTOMER: 'Khách Hàng (Customer)',
    };
    return (role && roles[role]) || role || 'Khách vãng lai';
  };

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  const targetPath = getRoleLandingPath(user?.role);

  return (
    <div className="min-h-[80vh] flex items-center justify-center px-4 py-12">
      <div className="max-w-md w-full bg-slate-900/80 border border-red-500/30 rounded-2xl p-8 text-center backdrop-blur-xl shadow-2xl relative overflow-hidden">
        <div className="absolute -top-12 -right-12 w-32 h-32 bg-red-500/10 rounded-full blur-2xl pointer-events-none" />
        <div className="absolute -bottom-12 -left-12 w-32 h-32 bg-amber-500/10 rounded-full blur-2xl pointer-events-none" />

        <div className="w-16 h-16 bg-red-500/20 text-red-400 rounded-full flex items-center justify-center mx-auto mb-6 border border-red-500/30">
          <ShieldAlert className="w-9 h-9" />
        </div>

        <h1 className="text-3xl font-extrabold text-white mb-2">403 - Truy Cập Bị Chặn</h1>
        <p className="text-slate-400 text-sm mb-6">
          Bạn không có đủ quyền hạn RBAC để truy cập vào phân hệ này. Hệ thống Hương Việt tuân thủ chính sách phân quyền tối thiểu (Least Privilege).
        </p>

        {user && (
          <div className="bg-slate-800/80 rounded-xl p-4 mb-6 border border-slate-700 text-left">
            <div className="text-xs text-slate-400 uppercase tracking-wider font-semibold mb-1">Tài khoản hiện tại:</div>
            <div className="text-sm font-bold text-white mb-1">{user.fullName || user.email}</div>
            <div className="text-xs text-amber-400 font-medium">Vai trò: {getRoleDisplayName(user.role)}</div>
            {user.branchId && (
              <div className="text-xs text-slate-400 mt-1">Phạm vi chi nhánh: <span className="text-emerald-400">{user.branchId}</span></div>
            )}
          </div>
        )}

        <div className="space-y-3">
          <button
            onClick={() => navigate(targetPath)}
            className="w-full flex items-center justify-center gap-2 py-3 px-4 rounded-xl font-semibold bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-400 hover:to-amber-500 text-slate-950 transition-all shadow-lg shadow-amber-500/20"
          >
            <ArrowLeft className="w-4 h-4" />
            Về Không Gian Làm Việc Của Bạn
          </button>

          <button
            onClick={() => navigate('/')}
            className="w-full flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl font-medium bg-slate-800 hover:bg-slate-700 text-slate-300 transition-colors"
          >
            <Home className="w-4 h-4" />
            Về Trang Chủ Hương Việt
          </button>

          <button
            onClick={handleLogout}
            className="w-full flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl font-medium text-red-400 hover:bg-red-500/10 transition-colors"
          >
            <LogOut className="w-4 h-4" />
            Đăng Xuất / Đổi Tài Khoản Khác
          </button>
        </div>
      </div>
    </div>
  );
};

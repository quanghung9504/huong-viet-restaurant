import React from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { Loader2 } from 'lucide-react';

interface ProtectedRouteProps {
  children?: React.ReactNode;
  allowedRoles?: string[];
}

export const ProtectedRoute: React.FC<ProtectedRouteProps> = ({ children, allowedRoles }) => {
  const location = useLocation();
  const { user, isAuthenticated, isLoading } = useAuth();

  // Prevent flash of unauthorized content while session is being verified against backend
  if (isLoading) {
    return (
      <div className="min-h-[60vh] flex flex-col items-center justify-center gap-3">
        <Loader2 className="w-8 h-8 animate-spin text-brand-600" />
        <span className="text-sm font-medium text-stone-500">Đang xác thực phiên làm việc...</span>
      </div>
    );
  }

  // Not logged in -> redirect to /login
  if (!isAuthenticated || !user) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  // Disabled account -> redirect to login with notification
  if (user.isActive === false) {
    return (
      <Navigate
        to="/login"
        state={{ message: 'Tài khoản của bạn đã bị vô hiệu hóa. Vui lòng liên hệ Quản trị viên hệ thống.' }}
        replace
      />
    );
  }

  // Check role authorization
  if (allowedRoles && allowedRoles.length > 0) {
    const hasRole = allowedRoles.includes(user.role);
    if (!hasRole) {
      return <Navigate to="/forbidden" replace />;
    }
  }

  return children ? <>{children}</> : null;
};

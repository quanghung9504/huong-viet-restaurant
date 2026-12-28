import React, { Suspense, lazy } from 'react';
import { BrowserRouter, Routes, Route } from 'react-router-dom';
import { AppLayout } from './components/AppLayout';
import { ProtectedRoute } from './components/ProtectedRoute';
import { PageTitleWatcher } from './components/PageTitleWatcher';
import { PageLoadingFallback } from './components/PageLoadingFallback';

// Public essential pages (tải trực tiếp tức thì)
import { HomePage } from './pages/HomePage';
import { ForbiddenPage } from './pages/ForbiddenPage';
import { NotFoundPage } from './pages/NotFoundPage';

// Lazy-loaded pages (Code Splitting để tối ưu bundle size)
const ReservationPage = lazy(() =>
  import('./pages/ReservationPage').then((m) => ({ default: m.ReservationPage }))
);
const LookupPage = lazy(() =>
  import('./pages/LookupPage').then((m) => ({ default: m.LookupPage }))
);
const MenuPage = lazy(() =>
  import('./pages/MenuPage').then((m) => ({ default: m.MenuPage }))
);
const QROrderPage = lazy(() =>
  import('./pages/QROrderPage').then((m) => ({ default: m.QROrderPage }))
);
const LoginPage = lazy(() =>
  import('./pages/LoginPage').then((m) => ({ default: m.LoginPage }))
);
const RegisterPage = lazy(() =>
  import('./pages/RegisterPage').then((m) => ({ default: m.RegisterPage }))
);
const CustomerPortalPage = lazy(() =>
  import('./pages/CustomerPortalPage').then((m) => ({ default: m.CustomerPortalPage }))
);
const ReceptionPage = lazy(() =>
  import('./pages/ReceptionPage').then((m) => ({ default: m.ReceptionPage }))
);
const WaiterPage = lazy(() =>
  import('./pages/WaiterPage').then((m) => ({ default: m.WaiterPage }))
);
const KitchenKDSPage = lazy(() =>
  import('./pages/KitchenKDSPage').then((m) => ({ default: m.KitchenKDSPage }))
);
const CashierPage = lazy(() =>
  import('./pages/CashierPage').then((m) => ({ default: m.CashierPage }))
);
const VNPayReturnPage = lazy(() =>
  import('./pages/VNPayReturnPage').then((m) => ({ default: m.VNPayReturnPage }))
);
const InventoryPage = lazy(() =>
  import('./pages/InventoryPage').then((m) => ({ default: m.InventoryPage }))
);
const AdminDashboardPage = lazy(() =>
  import('./pages/AdminDashboardPage').then((m) => ({ default: m.AdminDashboardPage }))
);
const AIForecastPage = lazy(() =>
  import('./pages/AIForecastPage').then((m) => ({ default: m.AIForecastPage }))
);
const SuperAdminDashboardPage = lazy(() =>
  import('./pages/SuperAdminDashboardPage').then((m) => ({ default: m.SuperAdminDashboardPage }))
);
const PromotionsPage = lazy(() =>
  import('./pages/PromotionsPage').then((m) => ({ default: m.PromotionsPage }))
);
const MenuManagementPage = lazy(() =>
  import('./pages/MenuManagementPage').then((m) => ({ default: m.MenuManagementPage }))
);
const ShiftSchedulerPage = lazy(() =>
  import('./pages/ShiftSchedulerPage').then((m) => ({ default: m.ShiftSchedulerPage }))
);
const NotificationsPage = lazy(() =>
  import('./pages/NotificationsPage').then((m) => ({ default: m.NotificationsPage }))
);
const AuditLogsPage = lazy(() =>
  import('./pages/AuditLogsPage').then((m) => ({ default: m.AuditLogsPage }))
);
const OperationalDashboardPage = lazy(() =>
  import('./pages/OperationalDashboardPage').then((m) => ({ default: m.OperationalDashboardPage }))
);

import { AuthProvider } from './context/AuthContext';

export function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        {/* Watcher tự động cập nhật document.title và metadata cho từng tab */}
        <PageTitleWatcher />
        <AppLayout>
          <Suspense fallback={<PageLoadingFallback />}>
            <Routes>
              {/* Public Customer Routes */}
              <Route path="/" element={<HomePage />} />
              <Route path="/reservation" element={<ReservationPage />} />
              <Route path="/lookup" element={<LookupPage />} />
              <Route path="/menu" element={<MenuPage />} />
              <Route path="/order" element={<QROrderPage />} />
              <Route path="/qr-order" element={<QROrderPage />} />
              <Route path="/login" element={<LoginPage />} />
              <Route path="/register" element={<RegisterPage />} />
              <Route path="/forbidden" element={<ForbiddenPage />} />

              {/* Authenticated Notification Center */}
              <Route
                path="/notifications"
                element={
                  <ProtectedRoute
                    allowedRoles={[
                      'SUPER_ADMIN',
                      'MANAGER',
                      'ADMIN',
                      'RESTAURANT_MANAGER',
                      'RECEPTIONIST',
                      'WAITER',
                      'CHEF',
                      'KITCHEN_STAFF',
                      'CASHIER',
                      'INVENTORY_MANAGER',
                      'CUSTOMER',
                    ]}
                  >
                    <NotificationsPage />
                  </ProtectedRoute>
                }
              />

              {/* Customer Dedicated Portal (Anti-IDOR) */}
              <Route
                path="/customer"
                element={
                  <ProtectedRoute allowedRoles={['CUSTOMER', 'SUPER_ADMIN']}>
                    <CustomerPortalPage />
                  </ProtectedRoute>
                }
              />

              {/* Receptionist Hub / Sơ đồ bàn 2D trực quan */}
              <Route
                path="/reception"
                element={
                  <ProtectedRoute allowedRoles={['SUPER_ADMIN', 'MANAGER', 'ADMIN', 'RESTAURANT_MANAGER', 'RECEPTIONIST', 'WAITER']}>
                    <ReceptionPage />
                  </ProtectedRoute>
                }
              />

              {/* Waiter Hub / Quản lý đơn hàng */}
              <Route
                path="/waiter"
                  element={
                    <ProtectedRoute allowedRoles={['SUPER_ADMIN', 'MANAGER', 'ADMIN', 'RESTAURANT_MANAGER', 'WAITER']}>
                      <WaiterPage />
                    </ProtectedRoute>
                  }
                />

                {/* Kitchen KDS Hub / Quản lý bếp */}
                <Route
                  path="/kitchen"
                  element={
                    <ProtectedRoute allowedRoles={['SUPER_ADMIN', 'MANAGER', 'ADMIN', 'RESTAURANT_MANAGER', 'CHEF', 'KITCHEN_STAFF']}>
                      <KitchenKDSPage />
                    </ProtectedRoute>
                  }
                />

                {/* Cashier & POS Hub / Quản lý hóa đơn */}
                <Route
                  path="/cashier"
                  element={
                    <ProtectedRoute allowedRoles={['SUPER_ADMIN', 'MANAGER', 'ADMIN', 'RESTAURANT_MANAGER', 'CASHIER']}>
                      <CashierPage />
                    </ProtectedRoute>
                  }
                />

                {/* Kết quả thanh toán VNPay (Chỉ đọc) */}
                <Route
                  path="/payment/vnpay-return"
                  element={
                    <ProtectedRoute allowedRoles={['SUPER_ADMIN', 'MANAGER', 'ADMIN', 'RESTAURANT_MANAGER', 'CASHIER', 'CUSTOMER']}>
                      <VNPayReturnPage />
                    </ProtectedRoute>
                  }
                />

                {/* Inventory Hub / Quản lý kho */}
                <Route
                  path="/inventory"
                  element={
                    <ProtectedRoute allowedRoles={['SUPER_ADMIN', 'MANAGER', 'ADMIN', 'RESTAURANT_MANAGER', 'INVENTORY_MANAGER']}>
                      <InventoryPage />
                    </ProtectedRoute>
                  }
                />

                {/* Super Admin Center / Quản trị hệ thống */}
                <Route
                  path="/super-admin"
                  element={
                    <ProtectedRoute allowedRoles={['SUPER_ADMIN']}>
                      <SuperAdminDashboardPage />
                    </ProtectedRoute>
                  }
                />

                {/* Restaurant Manager Dashboard / Quản lý nhà hàng */}
                <Route
                  path="/admin"
                  element={
                    <ProtectedRoute allowedRoles={['SUPER_ADMIN', 'MANAGER', 'ADMIN', 'RESTAURANT_MANAGER']}>
                      <AdminDashboardPage />
                    </ProtectedRoute>
                  }
                />

                {/* AI Forecast Hub / Dự báo AI */}
                <Route
                  path="/admin/forecast"
                  element={
                    <ProtectedRoute allowedRoles={['SUPER_ADMIN', 'MANAGER', 'ADMIN', 'RESTAURANT_MANAGER', 'INVENTORY_MANAGER']}>
                      <AIForecastPage />
                    </ProtectedRoute>
                  }
                />

                {/* Quản lý khuyến mãi */}
                <Route
                  path="/admin/promotions"
                  element={
                    <ProtectedRoute allowedRoles={['SUPER_ADMIN', 'MANAGER', 'ADMIN', 'RESTAURANT_MANAGER']}>
                      <PromotionsPage />
                    </ProtectedRoute>
                  }
                />

                {/* Quản lý thực đơn & BOM */}
                <Route
                  path="/admin/menu"
                  element={
                    <ProtectedRoute allowedRoles={['SUPER_ADMIN', 'MANAGER', 'ADMIN', 'RESTAURANT_MANAGER']}>
                      <MenuManagementPage />
                    </ProtectedRoute>
                  }
                />

                {/* Phân ca nhân viên theo tuần */}
                <Route
                  path="/admin/shifts"
                  element={
                    <ProtectedRoute allowedRoles={['SUPER_ADMIN', 'MANAGER', 'ADMIN', 'RESTAURANT_MANAGER']}>
                      <ShiftSchedulerPage />
                    </ProtectedRoute>
                  }
                />

                {/* Quản lý đặt bàn */}
                <Route
                  path="/admin/reservations"
                  element={
                    <ProtectedRoute allowedRoles={['SUPER_ADMIN', 'MANAGER', 'ADMIN', 'RESTAURANT_MANAGER', 'RECEPTIONIST']}>
                      <ReceptionPage />
                    </ProtectedRoute>
                  }
                />

                {/* Quản lý đơn hàng */}
                <Route
                  path="/admin/orders"
                  element={
                    <ProtectedRoute allowedRoles={['SUPER_ADMIN', 'MANAGER', 'ADMIN', 'RESTAURANT_MANAGER', 'WAITER']}>
                      <WaiterPage />
                    </ProtectedRoute>
                  }
                />

                {/* Quản lý hóa đơn */}
                <Route
                  path="/admin/invoices"
                  element={
                    <ProtectedRoute allowedRoles={['SUPER_ADMIN', 'MANAGER', 'ADMIN', 'RESTAURANT_MANAGER', 'CASHIER']}>
                      <CashierPage />
                    </ProtectedRoute>
                  }
                />

                {/* Báo cáo doanh thu */}
                <Route
                  path="/admin/reports"
                  element={
                    <ProtectedRoute allowedRoles={['SUPER_ADMIN', 'MANAGER', 'ADMIN', 'RESTAURANT_MANAGER']}>
                      <AdminDashboardPage />
                    </ProtectedRoute>
                  }
                />

                {/* Nhật ký hoạt động (Audit Log) */}
                <Route
                  path="/audit-logs"
                  element={
                    <ProtectedRoute allowedRoles={['SUPER_ADMIN', 'MANAGER', 'ADMIN', 'RESTAURANT_MANAGER']}>
                      <AuditLogsPage />
                    </ProtectedRoute>
                  }
                />

                {/* Dashboard vận hành tổng hợp */}
                <Route
                  path="/operations"
                  element={
                    <ProtectedRoute allowedRoles={['SUPER_ADMIN', 'MANAGER', 'ADMIN', 'RESTAURANT_MANAGER']}>
                      <OperationalDashboardPage />
                    </ProtectedRoute>
                  }
                />

                {/* Quản lý nhân viên */}
                <Route
                  path="/admin/staff"
                  element={
                    <ProtectedRoute allowedRoles={['SUPER_ADMIN']}>
                      <SuperAdminDashboardPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/admin/users"
                  element={
                    <ProtectedRoute allowedRoles={['SUPER_ADMIN']}>
                      <SuperAdminDashboardPage />
                    </ProtectedRoute>
                  }
                />

                {/* 404 Không tìm thấy trang */}
                <Route path="*" element={<NotFoundPage />} />
              </Routes>
            </Suspense>
        </AppLayout>
      </BrowserRouter>
    </AuthProvider>
  );
}

export default App;

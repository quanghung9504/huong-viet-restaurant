import React, { useState, useEffect } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import {
  UtensilsCrossed,
  CalendarCheck,
  Search,
  BookOpen,
  QrCode,
  LayoutDashboard,
  ChefHat,
  Receipt,
  Boxes,
  Users,
  LogOut,
  Sparkles,
  Menu as MenuIcon,
  X,
  UserCheck,
  ShieldCheck,
  User,
  UserPlus,
  Ticket,
  Calendar,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { GlobalSearchModal } from './common/GlobalSearchModal';

export const Navbar: React.FC = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const { user, isAuthenticated, logout } = useAuth();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [searchModalOpen, setSearchModalOpen] = useState(false);

  // Global Ctrl+K / Cmd+K shortcut
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchModalOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  const handleLogout = () => {
    logout();
    setMobileMenuOpen(false);
    navigate('/login');
  };

  const isActive = (path: string) => location.pathname === path;

  const role = user?.role;

  const getRoleDisplayName = (r?: string) => {
    const map: Record<string, string> = {
      SUPER_ADMIN: 'Super Admin (Hệ Thống)',
      MANAGER: 'Quản Lý Chi Nhánh',
      RECEPTIONIST: 'Lễ Tân Tiếp Đón',
      WAITER: 'Bồi Bàn Phục Vụ',
      CHEF: 'Bếp trưởng',
      CASHIER: 'Thu ngân',
      INVENTORY_MANAGER: 'Thủ Kho',
      CUSTOMER: 'Khách Hàng',
    };
    return (r && map[r]) || r || 'Khách vãng lai';
  };

  const getRoleBadgeStyle = (r?: string) => {
    const map: Record<string, string> = {
      SUPER_ADMIN: 'bg-purple-500/10 text-purple-600 border-purple-300',
      MANAGER: 'bg-blue-500/10 text-blue-600 border-blue-300',
      RECEPTIONIST: 'bg-pink-500/10 text-pink-600 border-pink-300',
      WAITER: 'bg-amber-500/10 text-amber-600 border-amber-300',
      CHEF: 'bg-red-500/10 text-red-600 border-red-300',
      CASHIER: 'bg-emerald-500/10 text-emerald-600 border-emerald-300',
      INVENTORY_MANAGER: 'bg-cyan-500/10 text-cyan-600 border-cyan-300',
      CUSTOMER: 'bg-amber-500/10 text-amber-700 border-amber-300',
    };
    return (r && map[r]) || 'bg-stone-100 text-stone-600 border-stone-200';
  };

  return (
    <header className="sticky top-0 z-50 bg-white/95 backdrop-blur border-b border-stone-200 shadow-sm transition-all">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex justify-between items-center h-20">
          {/* Logo & Brand */}
          <Link to="/" className="flex items-center gap-3 group">
            <div className="w-12 h-12 rounded-xl bg-gradient-to-tr from-brand-600 to-amber-500 flex items-center justify-center text-white shadow-md shadow-brand-500/20 group-hover:scale-105 transition-transform">
              <UtensilsCrossed className="w-6 h-6" />
            </div>
            <div>
              <span className="text-2xl font-bold font-display tracking-tight text-stone-900 block leading-tight">
                HƯƠNG VIỆT
              </span>
              <span className="text-xs tracking-widest text-brand-600 font-semibold uppercase block">
                Ẩm Thực Tinh Hoa
              </span>
            </div>
          </Link>

          {/* Navigation Items Filtered Strictly by Role */}
          <nav className="hidden lg:flex items-center gap-1">
            {/* 1. KHÁCH VÃNG LAI (CHƯA ĐĂNG NHẬP) */}
            {!isAuthenticated && (
              <>
                <Link
                  to="/"
                  className={`px-3.5 py-2 rounded-lg text-sm font-medium transition-colors ${
                    isActive('/') ? 'text-brand-600 bg-brand-50' : 'text-stone-700 hover:text-brand-600 hover:bg-stone-50'
                  }`}
                >
                  Trang Chủ
                </Link>
                <Link
                  to="/menu"
                  className={`px-3.5 py-2 rounded-lg text-sm font-medium transition-colors flex items-center gap-1.5 ${
                    isActive('/menu') ? 'text-brand-600 bg-brand-50' : 'text-stone-700 hover:text-brand-600 hover:bg-stone-50'
                  }`}
                >
                  <BookOpen className="w-4 h-4" />
                  Thực Đơn & Giá
                </Link>
                <Link
                  to="/reservation"
                  className={`px-3.5 py-2 rounded-lg text-sm font-medium transition-colors flex items-center gap-1.5 ${
                    isActive('/reservation') ? 'text-brand-600 bg-brand-50' : 'text-stone-700 hover:text-brand-600 hover:bg-stone-50'
                  }`}
                >
                  <CalendarCheck className="w-4 h-4" />
                  Đặt Bàn Trực Tuyến
                </Link>
                <Link
                  to="/lookup"
                  className={`px-3.5 py-2 rounded-lg text-sm font-medium transition-colors flex items-center gap-1.5 ${
                    isActive('/lookup') ? 'text-brand-600 bg-brand-50' : 'text-stone-700 hover:text-brand-600 hover:bg-stone-50'
                  }`}
                >
                  <Search className="w-4 h-4" />
                  Tra Cứu Đặt Bàn
                </Link>
                <Link
                  to="/order"
                  className={`px-3.5 py-2 rounded-lg text-sm font-medium transition-colors flex items-center gap-1.5 ${
                    isActive('/order') || isActive('/qr-order') ? 'text-brand-600 bg-brand-50' : 'text-stone-700 hover:text-brand-600 hover:bg-stone-50'
                  }`}
                >
                  <UtensilsCrossed className="w-4 h-4" />
                  Gọi Món
                </Link>
              </>
            )}

            {/* 2. KHÁCH HÀNG ĐÃ ĐĂNG NHẬP (CUSTOMER) */}
            {isAuthenticated && role === 'CUSTOMER' && (
              <>
                <Link
                  to="/"
                  className={`px-3.5 py-2 rounded-lg text-sm font-medium transition-colors ${
                    isActive('/') ? 'text-brand-600 bg-brand-50' : 'text-stone-700 hover:text-brand-600 hover:bg-stone-50'
                  }`}
                >
                  Trang Chủ
                </Link>
                <Link
                  to="/menu"
                  className={`px-3.5 py-2 rounded-lg text-sm font-medium transition-colors flex items-center gap-1.5 ${
                    isActive('/menu') ? 'text-brand-600 bg-brand-50' : 'text-stone-700 hover:text-brand-600 hover:bg-stone-50'
                  }`}
                >
                  <BookOpen className="w-4 h-4" />
                  Thực Đơn
                </Link>
                <Link
                  to="/reservation"
                  className={`px-3.5 py-2 rounded-lg text-sm font-medium transition-colors flex items-center gap-1.5 ${
                    isActive('/reservation') ? 'text-brand-600 bg-brand-50' : 'text-stone-700 hover:text-brand-600 hover:bg-stone-50'
                  }`}
                >
                  <CalendarCheck className="w-4 h-4" />
                  Đặt Bàn Online
                </Link>
                <Link
                  to="/order"
                  className={`px-3.5 py-2 rounded-lg text-sm font-medium transition-colors flex items-center gap-1.5 ${
                    isActive('/order') || isActive('/qr-order') ? 'text-brand-600 bg-brand-50' : 'text-stone-700 hover:text-brand-600 hover:bg-stone-50'
                  }`}
                >
                  <UtensilsCrossed className="w-4 h-4" />
                  Gọi Món
                </Link>
                <Link
                  to="/customer"
                  className={`px-3.5 py-2 rounded-lg text-sm font-bold transition-colors flex items-center gap-1.5 ${
                    isActive('/customer') ? 'text-amber-800 bg-amber-100/70' : 'text-amber-700 hover:bg-amber-50'
                  }`}
                >
                  <User className="w-4 h-4 text-amber-600" />
                  Cổng Khách Hàng (Đơn & Lịch Sử)
                </Link>
              </>
            )}

            {/* 3. SUPER ADMIN (QUẢN TRỊ TOÀN HỆ THỐNG) */}
            {isAuthenticated && role === 'SUPER_ADMIN' && (
              <>
                <Link
                  to="/super-admin"
                  className={`px-3.5 py-2 rounded-lg text-sm font-bold transition-colors flex items-center gap-1.5 ${
                    isActive('/super-admin') ? 'text-purple-700 bg-purple-100/70' : 'text-purple-600 hover:bg-purple-50'
                  }`}
                >
                  <ShieldCheck className="w-4 h-4 text-purple-600" />
                  Quản trị hệ thống
                </Link>
                <Link
                  to="/admin"
                  className={`px-3.5 py-2 rounded-lg text-sm font-medium transition-colors flex items-center gap-1.5 ${
                    isActive('/admin') ? 'text-purple-600 bg-purple-50' : 'text-stone-700 hover:text-purple-600 hover:bg-stone-50'
                  }`}
                >
                  <LayoutDashboard className="w-4 h-4" />
                  Dashboard Vận Hành
                </Link>
                <Link
                  to="/admin/forecast"
                  className={`px-3.5 py-2 rounded-lg text-sm font-medium transition-colors flex items-center gap-1.5 ${
                    isActive('/admin/forecast') ? 'text-amber-600 bg-amber-50' : 'text-stone-700 hover:text-amber-600 hover:bg-stone-50'
                  }`}
                >
                  <Sparkles className="w-4 h-4 text-amber-500" />
                  Dự báo
                </Link>
                <Link
                  to="/admin/promotions"
                  className={`px-3.5 py-2 rounded-lg text-sm font-medium transition-colors flex items-center gap-1.5 ${
                    isActive('/admin/promotions') ? 'text-rose-600 bg-rose-50' : 'text-stone-700 hover:text-rose-600 hover:bg-stone-50'
                  }`}
                >
                  <Ticket className="w-4 h-4 text-rose-500" />
                  Khuyến Mãi
                </Link>
                <Link
                  to="/admin/menu"
                  className={`px-3.5 py-2 rounded-lg text-sm font-medium transition-colors flex items-center gap-1.5 ${
                    isActive('/admin/menu') ? 'text-purple-600 bg-purple-50' : 'text-stone-700 hover:text-purple-600 hover:bg-stone-50'
                  }`}
                >
                  <UtensilsCrossed className="w-4 h-4 text-purple-500" />
                  Quản lý thực đơn
                </Link>
                <Link
                  to="/admin/shifts"
                  className={`px-3.5 py-2 rounded-lg text-sm font-medium transition-colors flex items-center gap-1.5 ${
                    isActive('/admin/shifts') ? 'text-indigo-600 bg-indigo-50' : 'text-stone-700 hover:text-indigo-600 hover:bg-stone-50'
                  }`}
                >
                  <Calendar className="w-4 h-4 text-indigo-500" />
                  Phân Ca Tuần
                </Link>
              </>
            )}

            {/* 4. RESTAURANT MANAGER (QUẢN LÝ NHÀ HÀNG / CHI NHÁNH) */}
            {isAuthenticated && (role === 'MANAGER' || role === 'ADMIN' || role === 'RESTAURANT_MANAGER') && (
              <>
                <Link
                  to="/admin"
                  className={`px-3.5 py-2 rounded-lg text-sm font-bold transition-colors flex items-center gap-1.5 ${
                    isActive('/admin') ? 'text-brand-600 bg-brand-50' : 'text-stone-700 hover:text-brand-600 hover:bg-stone-50'
                  }`}
                >
                  <LayoutDashboard className="w-4 h-4" />
                  Dashboard Chi Nhánh
                </Link>
                <Link
                  to="/admin/menu"
                  className={`px-3.5 py-2 rounded-lg text-sm font-medium transition-colors flex items-center gap-1.5 ${
                    isActive('/admin/menu') ? 'text-brand-600 bg-brand-50' : 'text-stone-700 hover:text-brand-600 hover:bg-stone-50'
                  }`}
                >
                  <UtensilsCrossed className="w-4 h-4 text-brand-600" />
                  Thực đơn
                </Link>
                <Link
                  to="/admin/shifts"
                  className={`px-3.5 py-2 rounded-lg text-sm font-medium transition-colors flex items-center gap-1.5 ${
                    isActive('/admin/shifts') ? 'text-indigo-600 bg-indigo-50' : 'text-stone-700 hover:text-indigo-600 hover:bg-stone-50'
                  }`}
                >
                  <Calendar className="w-4 h-4 text-indigo-600" />
                  Phân Ca Tuần
                </Link>
                <Link
                  to="/admin/forecast"
                  className={`px-3.5 py-2 rounded-lg text-sm font-medium transition-colors flex items-center gap-1.5 ${
                    isActive('/admin/forecast') ? 'text-amber-600 bg-amber-50' : 'text-stone-700 hover:text-amber-600 hover:bg-stone-50'
                  }`}
                >
                  <Sparkles className="w-4 h-4 text-amber-500" />
                  Dự báo
                </Link>
                <Link
                  to="/admin/promotions"
                  className={`px-3.5 py-2 rounded-lg text-sm font-medium transition-colors flex items-center gap-1.5 ${
                    isActive('/admin/promotions') ? 'text-rose-600 bg-rose-50' : 'text-stone-700 hover:text-rose-600 hover:bg-stone-50'
                  }`}
                >
                  <Ticket className="w-4 h-4 text-rose-500" />
                  Khuyến Mãi
                </Link>
                <Link
                  to="/reception"
                  className={`px-3.5 py-2 rounded-lg text-sm font-medium transition-colors flex items-center gap-1.5 ${
                    isActive('/reception') ? 'text-brand-600 bg-brand-50' : 'text-stone-700 hover:text-brand-600 hover:bg-stone-50'
                  }`}
                >
                  <UserCheck className="w-4 h-4" />
                  Sơ Đồ Bàn
                </Link>
                <Link
                  to="/inventory"
                  className={`px-3.5 py-2 rounded-lg text-sm font-medium transition-colors flex items-center gap-1.5 ${
                    isActive('/inventory') ? 'text-brand-600 bg-brand-50' : 'text-stone-700 hover:text-brand-600 hover:bg-stone-50'
                  }`}
                >
                  <Boxes className="w-4 h-4" />
                  Kho Hàng
                </Link>
              </>
            )}

            {/* 5. RECEPTIONIST (LỄ TÂN) */}
            {isAuthenticated && role === 'RECEPTIONIST' && (
              <>
                <Link
                  to="/reception"
                  className={`px-3.5 py-2 rounded-lg text-sm font-bold transition-colors flex items-center gap-1.5 ${
                    isActive('/reception') && !location.search.includes('tab=reservations') ? 'text-pink-600 bg-pink-50' : 'text-stone-700 hover:text-pink-600 hover:bg-stone-50'
                  }`}
                >
                  <UserCheck className="w-4 h-4 text-pink-600" />
                  Lễ Tân & Sơ Đồ Bàn
                </Link>
                <Link
                  to="/reception?tab=reservations"
                  className={`px-3.5 py-2 rounded-lg text-sm font-bold transition-colors flex items-center gap-1.5 ${
                    location.search.includes('tab=reservations') ? 'text-[#a3481e] bg-amber-50' : 'text-stone-700 hover:text-[#a3481e] hover:bg-stone-50'
                  }`}
                >
                  <CalendarCheck className="w-4 h-4 text-[#a3481e]" />
                  Sổ Đặt Bàn
                </Link>
                <Link
                  to="/lookup"
                  className={`px-3.5 py-2 rounded-lg text-sm font-medium transition-colors flex items-center gap-1.5 ${
                    isActive('/lookup') ? 'text-pink-600 bg-pink-50' : 'text-stone-700 hover:text-pink-600 hover:bg-stone-50'
                  }`}
                >
                  <Search className="w-4 h-4" />
                  Tra Cứu Đặt Bàn
                </Link>
                <Link
                  to="/menu"
                  className={`px-3.5 py-2 rounded-lg text-sm font-medium transition-colors flex items-center gap-1.5 ${
                    isActive('/menu') ? 'text-stone-700 bg-stone-100' : 'text-stone-700 hover:bg-stone-50'
                  }`}
                >
                  <BookOpen className="w-4 h-4" />
                  Thực Đơn
                </Link>
              </>
            )}

            {/* 6. WAITER (BỒI BÀN) */}
            {isAuthenticated && role === 'WAITER' && (
              <>
                <Link
                  to="/waiter"
                  className={`px-3.5 py-2 rounded-lg text-sm font-bold transition-colors flex items-center gap-1.5 ${
                    isActive('/waiter') ? 'text-amber-600 bg-amber-50' : 'text-stone-700 hover:text-amber-600 hover:bg-stone-50'
                  }`}
                >
                  <Users className="w-4 h-4 text-amber-600" />
                  Phục Vụ & Gọi Món
                </Link>
                <Link
                  to="/reception"
                  className={`px-3.5 py-2 rounded-lg text-sm font-medium transition-colors flex items-center gap-1.5 ${
                    isActive('/reception') ? 'text-amber-600 bg-amber-50' : 'text-stone-700 hover:text-amber-600 hover:bg-stone-50'
                  }`}
                >
                  <UserCheck className="w-4 h-4" />
                  Trạng Thái Bàn
                </Link>
                <Link
                  to="/menu"
                  className={`px-3.5 py-2 rounded-lg text-sm font-medium transition-colors flex items-center gap-1.5 ${
                    isActive('/menu') ? 'text-stone-700 bg-stone-100' : 'text-stone-700 hover:bg-stone-50'
                  }`}
                >
                  <BookOpen className="w-4 h-4" />
                  Thực Đơn Món
                </Link>
              </>
            )}

            {/* 7. CHEF (BẾP) */}
            {isAuthenticated && (role === 'CHEF' || role === 'KITCHEN_STAFF') && (
              <>
                <Link
                  to="/kitchen"
                  className={`px-3.5 py-2 rounded-lg text-sm font-bold transition-colors flex items-center gap-1.5 ${
                    isActive('/kitchen') ? 'text-red-600 bg-red-50' : 'text-stone-700 hover:text-red-600 hover:bg-stone-50'
                  }`}
                >
                  <ChefHat className="w-4 h-4 text-red-600" />
                  Màn hình bếp
                </Link>
                <Link
                  to="/menu"
                  className={`px-3.5 py-2 rounded-lg text-sm font-medium transition-colors flex items-center gap-1.5 ${
                    isActive('/menu') ? 'text-stone-700 bg-stone-100' : 'text-stone-700 hover:bg-stone-50'
                  }`}
                >
                  <BookOpen className="w-4 h-4" />
                  Thực Đơn Chế Biến
                </Link>
              </>
            )}

            {/* 8. CASHIER (THU NGÂN) */}
            {isAuthenticated && role === 'CASHIER' && (
              <>
                <Link
                  to="/cashier"
                  className={`px-3.5 py-2 rounded-lg text-sm font-bold transition-colors flex items-center gap-1.5 ${
                    isActive('/cashier') ? 'text-emerald-600 bg-emerald-50' : 'text-stone-700 hover:text-emerald-600 hover:bg-stone-50'
                  }`}
                >
                  <Receipt className="w-4 h-4 text-emerald-600" />
                  Thu ngân & Thanh toán
                </Link>
                <Link
                  to="/lookup"
                  className={`px-3.5 py-2 rounded-lg text-sm font-medium transition-colors flex items-center gap-1.5 ${
                    isActive('/lookup') ? 'text-emerald-600 bg-emerald-50' : 'text-stone-700 hover:text-emerald-600 hover:bg-stone-50'
                  }`}
                >
                  <Search className="w-4 h-4" />
                  Tra Cứu Hóa Đơn
                </Link>
              </>
            )}

            {/* 9. INVENTORY MANAGER (KHO) */}
            {isAuthenticated && role === 'INVENTORY_MANAGER' && (
              <>
                <Link
                  to="/inventory"
                  className={`px-3.5 py-2 rounded-lg text-sm font-bold transition-colors flex items-center gap-1.5 ${
                    isActive('/inventory') ? 'text-cyan-600 bg-cyan-50' : 'text-stone-700 hover:text-cyan-600 hover:bg-stone-50'
                  }`}
                >
                  <Boxes className="w-4 h-4 text-cyan-600" />
                  Quản Lý Kho & Nhập Xuất
                </Link>
                <Link
                  to="/admin/forecast"
                  className={`px-3.5 py-2 rounded-lg text-sm font-medium transition-colors flex items-center gap-1.5 ${
                    isActive('/admin/forecast') ? 'text-amber-600 bg-amber-50' : 'text-stone-700 hover:text-amber-600 hover:bg-stone-50'
                  }`}
                >
                  <Sparkles className="w-4 h-4 text-amber-500" />
                  Dự báo nguyên liệu
                </Link>
              </>
            )}
          </nav>

          {/* Right Action: Global Search & Profile or Login/Register */}
          <div className="hidden lg:flex items-center gap-3">
            {/* Global Search Trigger (Desktop) */}
            <button
              onClick={() => setSearchModalOpen(true)}
              className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-stone-100/90 hover:bg-stone-200/90 border border-stone-200 text-stone-500 hover:text-stone-900 text-xs font-medium transition-all group shadow-2xs"
              title="Tìm kiếm toàn hệ thống (Ctrl+K hoặc Cmd+K)"
            >
              <Search className="w-3.5 h-3.5 text-stone-400 group-hover:text-brand-600 transition-colors" />
              <span className="hidden xl:inline">Tìm chức năng, bàn, món...</span>
              <span className="xl:hidden">Tìm nhanh</span>
              <kbd className="inline-flex items-center px-1.5 py-0.5 text-[10px] font-mono font-bold text-stone-400 bg-white border border-stone-200 rounded">
                ⌘K
              </kbd>
            </button>

            {isAuthenticated && user ? (
              <div className="flex items-center gap-3 pl-3 border-l border-stone-200">
                <div className="text-right">
                  <span className="text-xs font-bold text-stone-900 block leading-tight">
                    {user.fullName || user.email}
                  </span>
                  <div className="flex items-center justify-end gap-1.5 mt-0.5">
                    <span
                      className={`inline-block px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider border ${getRoleBadgeStyle(
                        user.role
                      )}`}
                    >
                      {getRoleDisplayName(user.role)}
                    </span>
                    {user.branch && (
                      <span className="text-[10px] px-1.5 py-0.5 rounded bg-indigo-50 text-indigo-700 border border-indigo-200 font-semibold">
                        {user.branch.code || user.branch.name}
                      </span>
                    )}
                  </div>
                </div>
                <button
                  onClick={handleLogout}
                  className="p-2 text-stone-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors"
                  title="Đăng xuất khỏi hệ thống"
                >
                  <LogOut className="w-4 h-4" />
                </button>
              </div>
            ) : (
              <div className="flex items-center gap-2">
                <span className="hidden sm:inline-flex items-center px-2.5 py-1 rounded-full text-xs font-semibold bg-stone-100 text-stone-600 border border-stone-200">
                  Khách vãng lai
                </span>
                <Link
                  to="/register"
                  className="flex items-center gap-1 px-3 py-2 text-sm font-semibold text-stone-700 hover:text-brand-600 hover:bg-stone-50 rounded-lg transition-all"
                >
                  <UserPlus className="w-4 h-4" />
                  Đăng Ký
                </Link>
                <Link
                  to="/login"
                  className="px-4 py-2 text-sm font-semibold text-white bg-stone-900 hover:bg-brand-600 rounded-lg shadow-sm transition-all"
                >
                  Đăng Nhập
                </Link>
              </div>
            )}
          </div>

          {/* Mobile Menu & Search Triggers */}
          <div className="lg:hidden flex items-center gap-1">
            <button
              onClick={() => setSearchModalOpen(true)}
              className="p-2 text-stone-700 hover:text-brand-600 focus:outline-none rounded-xl hover:bg-stone-100"
              title="Tìm kiếm toàn hệ thống"
            >
              <Search className="w-5 h-5" />
            </button>
            <button
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
              className="p-2 text-stone-700 hover:text-brand-600 focus:outline-none rounded-xl hover:bg-stone-100"
            >
              {mobileMenuOpen ? <X className="w-6 h-6" /> : <MenuIcon className="w-6 h-6" />}
            </button>
          </div>
        </div>
      </div>

      {/* Mobile Menu Dropdown */}
      {mobileMenuOpen && (
        <div className="lg:hidden border-t border-stone-200 bg-white px-4 pt-3 pb-6 space-y-2">
          {/* Unauthenticated / Guest Mobile Menu */}
          {!isAuthenticated && (
            <>
              <Link
                to="/"
                onClick={() => setMobileMenuOpen(false)}
                className="block px-3 py-2 rounded-lg text-base font-medium text-stone-900 hover:bg-brand-50"
              >
                Trang Chủ
              </Link>
              <Link
                to="/menu"
                onClick={() => setMobileMenuOpen(false)}
                className="block px-3 py-2 rounded-lg text-base font-medium text-stone-900 hover:bg-brand-50"
              >
                Thực Đơn & Giá
              </Link>
              <Link
                to="/reservation"
                onClick={() => setMobileMenuOpen(false)}
                className="block px-3 py-2 rounded-lg text-base font-medium text-stone-900 hover:bg-brand-50"
              >
                Đặt Bàn Trực Tuyến
              </Link>
              <Link
                to="/lookup"
                onClick={() => setMobileMenuOpen(false)}
                className="block px-3 py-2 rounded-lg text-base font-medium text-stone-900 hover:bg-brand-50"
              >
                Tra Cứu Đặt Bàn
              </Link>
              <Link
                to="/order"
                onClick={() => setMobileMenuOpen(false)}
                className="block px-3 py-2 rounded-lg text-base font-medium text-stone-900 hover:bg-brand-50"
              >
                Gọi Món
              </Link>
            </>
          )}

          {/* Customer Mobile Menu */}
          {isAuthenticated && role === 'CUSTOMER' && (
            <>
              <Link
                to="/"
                onClick={() => setMobileMenuOpen(false)}
                className="block px-3 py-2 rounded-lg text-base font-medium text-stone-900 hover:bg-brand-50"
              >
                Trang Chủ
              </Link>
              <Link
                to="/menu"
                onClick={() => setMobileMenuOpen(false)}
                className="block px-3 py-2 rounded-lg text-base font-medium text-stone-900 hover:bg-brand-50"
              >
                Thực Đơn
              </Link>
              <Link
                to="/reservation"
                onClick={() => setMobileMenuOpen(false)}
                className="block px-3 py-2 rounded-lg text-base font-medium text-stone-900 hover:bg-brand-50"
              >
                Đặt Bàn Online
              </Link>
              <Link
                to="/customer"
                onClick={() => setMobileMenuOpen(false)}
                className="block px-3 py-2 rounded-lg text-base font-bold text-amber-800 bg-amber-50"
              >
                Cổng Khách Hàng (Đơn Hàng & Lịch Sử)
              </Link>
            </>
          )}

          {/* Super Admin Mobile Menu */}
          {isAuthenticated && role === 'SUPER_ADMIN' && (
            <>
              <Link
                to="/super-admin"
                onClick={() => setMobileMenuOpen(false)}
                className="block px-3 py-2 rounded-lg text-base font-bold text-purple-700 bg-purple-50"
              >
                Super Admin Command Center
              </Link>
              <Link
                to="/admin"
                onClick={() => setMobileMenuOpen(false)}
                className="block px-3 py-2 rounded-lg text-base font-medium text-stone-900 hover:bg-stone-50"
              >
                Dashboard Vận Hành
              </Link>
              <Link
                to="/admin/forecast"
                onClick={() => setMobileMenuOpen(false)}
                className="block px-3 py-2 rounded-lg text-base font-medium text-stone-900 hover:bg-stone-50"
              >
                AI Dự Báo
              </Link>
              <Link
                to="/admin/promotions"
                onClick={() => setMobileMenuOpen(false)}
                className="block px-3 py-2 rounded-lg text-base font-medium text-rose-700 hover:bg-rose-50"
              >
                Quản Lý Khuyến Mãi
              </Link>
              <Link
                to="/admin/menu"
                onClick={() => setMobileMenuOpen(false)}
                className="block px-3 py-2 rounded-lg text-base font-medium text-purple-700 hover:bg-purple-50"
              >
                Quản Lý Món & BOM
              </Link>
              <Link
                to="/admin/shifts"
                onClick={() => setMobileMenuOpen(false)}
                className="block px-3 py-2 rounded-lg text-base font-medium text-indigo-700 hover:bg-indigo-50"
              >
                Lịch Phân Ca Tuần
              </Link>
            </>
          )}

          {/* Manager Mobile Menu */}
          {isAuthenticated && (role === 'MANAGER' || role === 'ADMIN' || role === 'RESTAURANT_MANAGER') && (
            <>
              <Link
                to="/admin"
                onClick={() => setMobileMenuOpen(false)}
                className="block px-3 py-2 rounded-lg text-base font-bold text-brand-700 bg-brand-50"
              >
                Dashboard Chi Nhánh
              </Link>
              <Link
                to="/admin/menu"
                onClick={() => setMobileMenuOpen(false)}
                className="block px-3 py-2 rounded-lg text-base font-medium text-stone-900 hover:bg-stone-50"
              >
                Thực Đơn & BOM
              </Link>
              <Link
                to="/admin/shifts"
                onClick={() => setMobileMenuOpen(false)}
                className="block px-3 py-2 rounded-lg text-base font-medium text-indigo-700 hover:bg-indigo-50"
              >
                Lịch Phân Ca Tuần
              </Link>
              <Link
                to="/admin/forecast"
                onClick={() => setMobileMenuOpen(false)}
                className="block px-3 py-2 rounded-lg text-base font-medium text-stone-900 hover:bg-stone-50"
              >
                Dự báo doanh thu
              </Link>
              <Link
                to="/admin/promotions"
                onClick={() => setMobileMenuOpen(false)}
                className="block px-3 py-2 rounded-lg text-base font-medium text-rose-700 hover:bg-rose-50"
              >
                Quản Lý Khuyến Mãi
              </Link>
              <Link
                to="/reception"
                onClick={() => setMobileMenuOpen(false)}
                className="block px-3 py-2 rounded-lg text-base font-medium text-stone-900 hover:bg-stone-50"
              >
                Sơ Đồ Bàn
              </Link>
              <Link
                to="/inventory"
                onClick={() => setMobileMenuOpen(false)}
                className="block px-3 py-2 rounded-lg text-base font-medium text-stone-900 hover:bg-stone-50"
              >
                Kho Hàng
              </Link>
            </>
          )}

          {/* Staff Mobile Menu */}
          {isAuthenticated && role === 'RECEPTIONIST' && (
            <>
              <Link
                to="/reception"
                onClick={() => setMobileMenuOpen(false)}
                className="block px-3 py-2 rounded-lg text-base font-bold text-pink-700 bg-pink-50"
              >
                Lễ Tân & Sơ Đồ Bàn
              </Link>
              <Link
                to="/reception?tab=reservations"
                onClick={() => setMobileMenuOpen(false)}
                className="block px-3 py-2 rounded-lg text-base font-bold text-amber-800 bg-amber-50"
              >
                Sổ Đặt Bàn & Danh Sách
              </Link>
              <Link
                to="/lookup"
                onClick={() => setMobileMenuOpen(false)}
                className="block px-3 py-2 rounded-lg text-base font-medium text-stone-900 hover:bg-stone-50"
              >
                Tra Cứu Đặt Bàn
              </Link>
            </>
          )}

          {isAuthenticated && role === 'WAITER' && (
            <Link
              to="/waiter"
              onClick={() => setMobileMenuOpen(false)}
              className="block px-3 py-2 rounded-lg text-base font-bold text-amber-700 bg-amber-50"
            >
              Phục Vụ & Gọi Món
            </Link>
          )}

          {isAuthenticated && (role === 'CHEF' || role === 'KITCHEN_STAFF') && (
            <Link
              to="/kitchen"
              onClick={() => setMobileMenuOpen(false)}
              className="block px-3 py-2 rounded-lg text-base font-bold text-red-700 bg-red-50"
            >
              Màn Hình Bếp KDS Realtime
            </Link>
          )}

          {isAuthenticated && role === 'CASHIER' && (
            <Link
              to="/cashier"
              onClick={() => setMobileMenuOpen(false)}
              className="block px-3 py-2 rounded-lg text-base font-bold text-emerald-700 bg-emerald-50"
            >
              Thu ngân
            </Link>
          )}

          {isAuthenticated && role === 'INVENTORY_MANAGER' && (
            <Link
              to="/inventory"
              onClick={() => setMobileMenuOpen(false)}
              className="block px-3 py-2 rounded-lg text-base font-bold text-cyan-700 bg-cyan-50"
            >
              Quản Lý Kho Hàng
            </Link>
          )}

          <div className="pt-4 border-t border-stone-100">
            {isAuthenticated && user ? (
              <div className="flex items-center justify-between px-3 py-2">
                <div>
                  <div className="font-semibold text-stone-900">{user.fullName || user.email}</div>
                  <div className="text-xs text-brand-600">{getRoleDisplayName(user.role)}</div>
                </div>
                <button
                  onClick={handleLogout}
                  className="px-3 py-1.5 text-xs text-rose-600 bg-rose-50 rounded-lg font-medium"
                >
                  Đăng xuất
                </button>
              </div>
            ) : (
              <div className="space-y-2">
                <div className="flex items-center justify-between px-1 text-xs text-stone-500 font-medium">
                  <span>Trạng thái:</span>
                  <span className="font-bold text-stone-700 bg-stone-100 px-2.5 py-0.5 rounded-full border border-stone-200">
                    Khách vãng lai
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <Link
                    to="/register"
                    onClick={() => setMobileMenuOpen(false)}
                    className="block text-center py-2.5 bg-stone-100 text-stone-800 rounded-lg font-semibold"
                  >
                    Đăng Ký
                  </Link>
                  <Link
                    to="/login"
                    onClick={() => setMobileMenuOpen(false)}
                    className="block text-center py-2.5 bg-stone-900 text-white rounded-lg font-semibold"
                  >
                    Đăng Nhập
                  </Link>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Global Search Modal */}
      <GlobalSearchModal
        isOpen={searchModalOpen}
        onClose={() => setSearchModalOpen(false)}
      />
    </header>
  );
};

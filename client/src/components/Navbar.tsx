import React, { useState } from 'react';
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
} from 'lucide-react';
import { getCurrentUser, removeToken } from '../services/api';

export const Navbar: React.FC = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const currentUser = getCurrentUser();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const handleLogout = () => {
    removeToken();
    navigate('/login');
  };

  const isActive = (path: string) => location.pathname === path;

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

          {/* Public Nav Links */}
          <nav className="hidden lg:flex items-center gap-1">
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
              to="/lookup"
              className={`px-3.5 py-2 rounded-lg text-sm font-medium transition-colors flex items-center gap-1.5 ${
                isActive('/lookup') ? 'text-brand-600 bg-brand-50' : 'text-stone-700 hover:text-brand-600 hover:bg-stone-50'
              }`}
            >
              <Search className="w-4 h-4" />
              Tra Cứu
            </Link>
            <Link
              to="/qr-order"
              className={`px-3.5 py-2 rounded-lg text-sm font-medium transition-colors flex items-center gap-1.5 ${
                isActive('/qr-order') ? 'text-brand-600 bg-brand-50' : 'text-stone-700 hover:text-brand-600 hover:bg-stone-50'
              }`}
            >
              <QrCode className="w-4 h-4" />
              QR Tại Bàn
            </Link>
          </nav>

          {/* Operational Quick Switch Dropdown & User Area */}
          <div className="hidden lg:flex items-center gap-3">
            {/* Staff Quick Hub */}
            <div className="flex items-center gap-1 bg-stone-100 p-1 rounded-xl text-xs font-medium text-stone-600">
              <Link
                to="/reception"
                title="Lễ tân & Sơ đồ bàn"
                className={`p-1.5 rounded-lg hover:text-stone-900 transition-colors ${
                  isActive('/reception') ? 'bg-white text-brand-600 shadow-sm' : ''
                }`}
              >
                <UserCheck className="w-4 h-4" />
              </Link>
              <Link
                to="/waiter"
                title="Bồi bàn & Gọi món"
                className={`p-1.5 rounded-lg hover:text-stone-900 transition-colors ${
                  isActive('/waiter') ? 'bg-white text-brand-600 shadow-sm' : ''
                }`}
              >
                <Users className="w-4 h-4" />
              </Link>
              <Link
                to="/kitchen"
                title="Bếp KDS Realtime"
                className={`p-1.5 rounded-lg hover:text-stone-900 transition-colors ${
                  isActive('/kitchen') ? 'bg-white text-brand-600 shadow-sm' : ''
                }`}
              >
                <ChefHat className="w-4 h-4" />
              </Link>
              <Link
                to="/cashier"
                title="Thu ngân & POS"
                className={`p-1.5 rounded-lg hover:text-stone-900 transition-colors ${
                  isActive('/cashier') ? 'bg-white text-brand-600 shadow-sm' : ''
                }`}
              >
                <Receipt className="w-4 h-4" />
              </Link>
              <Link
                to="/inventory"
                title="Kho nguyên liệu"
                className={`p-1.5 rounded-lg hover:text-stone-900 transition-colors ${
                  isActive('/inventory') ? 'bg-white text-brand-600 shadow-sm' : ''
                }`}
              >
                <Boxes className="w-4 h-4" />
              </Link>
              <Link
                to="/admin"
                title="Dashboard Quản trị"
                className={`p-1.5 rounded-lg hover:text-stone-900 transition-colors ${
                  isActive('/admin') ? 'bg-white text-brand-600 shadow-sm' : ''
                }`}
              >
                <LayoutDashboard className="w-4 h-4" />
              </Link>
              <Link
                to="/admin/forecast"
                title="AI Dự báo"
                className={`p-1.5 rounded-lg hover:text-stone-900 transition-colors ${
                  isActive('/admin/forecast') ? 'bg-white text-amber-600 shadow-sm' : ''
                }`}
              >
                <Sparkles className="w-4 h-4 text-amber-500" />
              </Link>
            </div>

            {currentUser ? (
              <div className="flex items-center gap-3 pl-2 border-l border-stone-200">
                <div className="text-right">
                  <span className="text-xs font-semibold text-stone-900 block leading-none">
                    {currentUser.fullName}
                  </span>
                  <span className="text-[10px] text-brand-600 font-bold uppercase tracking-wider">
                    {currentUser.role}
                  </span>
                </div>
                <button
                  onClick={handleLogout}
                  className="p-2 text-stone-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors"
                  title="Đăng xuất"
                >
                  <LogOut className="w-4 h-4" />
                </button>
              </div>
            ) : (
              <Link
                to="/login"
                className="px-4 py-2 text-sm font-semibold text-white bg-stone-900 hover:bg-brand-600 rounded-lg shadow-sm transition-all"
              >
                Đăng Nhập
              </Link>
            )}
          </div>

          {/* Mobile menu button */}
          <div className="lg:hidden flex items-center">
            <button
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
              className="p-2 text-stone-700 hover:text-brand-600 focus:outline-none"
            >
              {mobileMenuOpen ? <X className="w-6 h-6" /> : <MenuIcon className="w-6 h-6" />}
            </button>
          </div>
        </div>
      </div>

      {/* Mobile Menu Dropdown */}
      {mobileMenuOpen && (
        <div className="lg:hidden border-t border-stone-200 bg-white px-4 pt-3 pb-6 space-y-2">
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
            to="/qr-order"
            onClick={() => setMobileMenuOpen(false)}
            className="block px-3 py-2 rounded-lg text-base font-medium text-stone-900 hover:bg-brand-50"
          >
            Gọi Món QR Tại Bàn
          </Link>

          <div className="pt-4 border-t border-stone-100">
            <span className="text-xs font-bold text-stone-400 uppercase tracking-wider block mb-2 px-3">
              Khu Vực Nghiệp Vụ
            </span>
            <div className="grid grid-cols-2 gap-2 text-sm">
              <Link
                to="/reception"
                onClick={() => setMobileMenuOpen(false)}
                className="px-3 py-2 rounded bg-stone-50 font-medium text-stone-700 hover:text-brand-600"
              >
                Lễ Tân & Sơ Đồ
              </Link>
              <Link
                to="/waiter"
                onClick={() => setMobileMenuOpen(false)}
                className="px-3 py-2 rounded bg-stone-50 font-medium text-stone-700 hover:text-brand-600"
              >
                Bồi Bàn Phục Vụ
              </Link>
              <Link
                to="/kitchen"
                onClick={() => setMobileMenuOpen(false)}
                className="px-3 py-2 rounded bg-stone-50 font-medium text-stone-700 hover:text-brand-600"
              >
                Màn Hình Bếp
              </Link>
              <Link
                to="/cashier"
                onClick={() => setMobileMenuOpen(false)}
                className="px-3 py-2 rounded bg-stone-50 font-medium text-stone-700 hover:text-brand-600"
              >
                Thu Ngân & POS
              </Link>
              <Link
                to="/inventory"
                onClick={() => setMobileMenuOpen(false)}
                className="px-3 py-2 rounded bg-stone-50 font-medium text-stone-700 hover:text-brand-600"
              >
                Kho Nguyên Liệu
              </Link>
              <Link
                to="/admin"
                onClick={() => setMobileMenuOpen(false)}
                className="px-3 py-2 rounded bg-stone-50 font-medium text-stone-700 hover:text-brand-600"
              >
                Dashboard Quản Lý
              </Link>
              <Link
                to="/admin/forecast"
                onClick={() => setMobileMenuOpen(false)}
                className="px-3 py-2 rounded bg-stone-50 font-medium text-amber-700 hover:text-amber-600 col-span-2 flex items-center gap-1.5"
              >
                <Sparkles className="w-4 h-4 text-amber-500" />
                AI Dự Báo Doanh Thu & Nguyên Liệu
              </Link>
            </div>
          </div>

          <div className="pt-4 border-t border-stone-100">
            {currentUser ? (
              <div className="flex items-center justify-between px-3 py-2">
                <div>
                  <div className="font-semibold text-stone-900">{currentUser.fullName}</div>
                  <div className="text-xs text-brand-600">{currentUser.role}</div>
                </div>
                <button
                  onClick={handleLogout}
                  className="px-3 py-1.5 text-xs text-rose-600 bg-rose-50 rounded-lg font-medium"
                >
                  Đăng xuất
                </button>
              </div>
            ) : (
              <Link
                to="/login"
                onClick={() => setMobileMenuOpen(false)}
                className="block text-center py-2.5 bg-stone-900 text-white rounded-lg font-semibold"
              >
                Đăng Nhập
              </Link>
            )}
          </div>
        </div>
      )}
    </header>
  );
};

import React, { useState, useEffect } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  Bell,
  LogOut,
  User,
  LogIn,
  Menu as MenuIcon,
  X,
  Search,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { GlobalSearchModal } from './common/GlobalSearchModal';
import { Footer } from './Footer';
import {
  getNavigationForUser,
  getDefaultLandingPage,
  getRoleDisplayName,
} from '../config/navigationConfig';

interface AppLayoutProps {
  children: React.ReactNode;
}

export const AppLayout: React.FC<AppLayoutProps> = ({ children }) => {
  const location = useLocation();
  const navigate = useNavigate();
  const { user, isAuthenticated, logout } = useAuth();

  const [searchModalOpen, setSearchModalOpen] = useState(false);
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);

  // Global Ctrl+K / Cmd+K listener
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

  // Close mobile sidebar on route change
  useEffect(() => {
    setMobileSidebarOpen(false);
  }, [location.pathname]);

  const isActive = (path: string, exact?: boolean) => {
    if (exact || path === '/') {
      return location.pathname === path;
    }
    return location.pathname.startsWith(path);
  };

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  // Nav item component
  const NavItem = ({
    to,
    icon: Icon,
    label,
    badge,
    exact,
  }: {
    to: string;
    icon: any;
    label: string;
    badge?: string;
    exact?: boolean;
  }) => {
    const active = isActive(to, exact);
    return (
      <Link
        to={to}
        className={`flex items-center justify-between px-3.5 py-2.5 rounded-2xl text-xs sm:text-sm font-semibold transition-all duration-150 ${
          active
            ? 'bg-[#a3481e] text-white shadow-sm font-bold scale-[1.02]'
            : 'text-stone-700 hover:text-stone-900 hover:bg-stone-100/80'
        }`}
      >
        <div className="flex items-center gap-3 min-w-0">
          <Icon className={`w-4 h-4 flex-shrink-0 ${active ? 'text-white' : 'text-stone-500'}`} />
          <span className="truncate">{label}</span>
        </div>
        {badge && (
          <span
            className={`text-[10px] font-bold px-2 py-0.5 rounded-full flex-shrink-0 ml-1.5 ${
              active ? 'bg-white/20 text-white' : 'bg-stone-200 text-stone-700'
            }`}
          >
            {badge}
          </span>
        )}
      </Link>
    );
  };

  // Lọc danh sách menu nghiêm ngặt theo vai trò RBAC
  const userNavCategories = getNavigationForUser(user?.role, isAuthenticated);

  const sidebarContent = (
    <div className="flex flex-col h-full justify-between bg-white select-none">
      <div className="flex flex-col flex-1 min-h-0">
        {/* Brand Logo & Lotus Mark */}
        <div className="p-5 pb-4 border-b border-stone-100 flex items-center gap-3.5 flex-shrink-0">
          <Link
            to={getDefaultLandingPage(user?.role)}
            className="flex items-center gap-3.5 group"
            title="Về trang chủ phân hệ"
          >
            <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-[#8a3311] to-[#c2410c] flex items-center justify-center text-white shadow-md shadow-brand-600/20 flex-shrink-0 group-hover:scale-105 transition-transform">
              {/* Custom stylized lotus SVG mark */}
              <svg
                className="w-6 h-6 fill-current"
                viewBox="0 0 24 24"
                xmlns="http://www.w3.org/2000/svg"
              >
                <path d="M12 2C11.5 5.5 8 9 4 10C7.5 12 11 15 12 22C13 15 16.5 12 20 10C16 9 12.5 5.5 12 2Z" />
                <circle cx="12" cy="11" r="1.5" />
              </svg>
            </div>
            <div>
              <h1 className="font-display font-extrabold text-base text-stone-900 tracking-tight leading-tight">
                HƯƠNG VIỆT
              </h1>
              <p className="text-[10px] tracking-widest text-[#a3481e] font-bold uppercase">
                ẨM THỰC TINH HOA
              </p>
            </div>
          </Link>
        </div>

        {/* Dynamic Navigation Categories strictly filtered by RBAC */}
        <div className="p-3 space-y-4 overflow-y-auto flex-1 custom-scrollbar">
          {userNavCategories.map((cat) => (
            <div key={cat.id} className="space-y-1">
              <span className="px-3.5 text-[10px] font-bold uppercase tracking-wider text-stone-400 block mb-1">
                {cat.title}
              </span>
              <div className="space-y-1">
                {cat.items.map((item) => (
                  <NavItem
                    key={item.to}
                    to={item.to}
                    icon={item.icon}
                    label={item.label}
                    badge={item.badge}
                    exact={item.exact}
                  />
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Sidebar Footer: Auth button & Lotus slogan */}
      <div className="p-4 border-t border-stone-100 space-y-2.5 flex-shrink-0 bg-stone-50/50">
        {isAuthenticated && user ? (
          <div className="flex items-center justify-between p-2.5 rounded-2xl bg-white border border-stone-200/80 shadow-2xs">
            <Link
              to={getDefaultLandingPage(user.role)}
              className="flex items-center gap-2.5 min-w-0 group"
              title="Vào không gian làm việc chính"
            >
              <div className="w-8 h-8 rounded-full bg-brand-100 text-brand-800 flex items-center justify-center font-bold text-xs flex-shrink-0 group-hover:bg-[#a3481e] group-hover:text-white transition-colors">
                {user.fullName ? user.fullName[0].toUpperCase() : 'U'}
              </div>
              <div className="min-w-0">
                <span className="text-xs font-bold text-stone-900 block truncate group-hover:text-[#a3481e] transition-colors">
                  {user.fullName || user.email}
                </span>
                <span className="text-[10px] text-brand-700 font-semibold block truncate">
                  {getRoleDisplayName(user.role)}
                </span>
              </div>
            </Link>
            <button
              onClick={handleLogout}
              className="p-1.5 text-stone-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors flex-shrink-0"
              title="Đăng xuất khỏi hệ thống"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        ) : (
          <Link
            to="/login"
            className="flex items-center justify-center gap-2 px-4 py-2.5 rounded-2xl bg-stone-900 hover:bg-[#a3481e] text-white text-xs font-bold transition-all shadow-sm"
          >
            <LogIn className="w-4 h-4" />
            <span>Đăng nhập hệ thống</span>
          </Link>
        )}

        {/* Traditional Lotus Motif & Slogan */}
        <div className="pt-1 text-center opacity-85">
          <div className="w-6 h-6 mx-auto text-[#c2410c]/40 mb-0.5 flex items-center justify-center">
            <svg viewBox="0 0 24 24" className="w-4 h-4 fill-current">
              <path d="M12 2C11.5 5.5 8 9 4 10C7.5 12 11 15 12 22C13 15 16.5 12 20 10C16 9 12.5 5.5 12 2Z" />
            </svg>
          </div>
          <p className="font-serif italic text-[11px] text-stone-500 leading-tight">
            Hương vị Việt <br />
            <span className="text-[10px] text-stone-400">trong từng khoảnh khắc</span>
          </p>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#faf8f5] flex text-stone-900">
      {/* 1. DESKTOP PERMANENT SIDEBAR */}
      <aside className="hidden lg:block w-64 border-r border-stone-200/90 bg-white flex-shrink-0 h-screen sticky top-0 z-30 shadow-xs">
        {sidebarContent}
      </aside>

      {/* 2. MOBILE SIDEBAR DRAWER */}
      {mobileSidebarOpen && (
        <div className="lg:hidden fixed inset-0 z-50 flex">
          <div
            onClick={() => setMobileSidebarOpen(false)}
            className="fixed inset-0 bg-stone-900/50 backdrop-blur-xs transition-opacity"
          />
          <div className="relative w-72 bg-white h-full shadow-2xl z-10">
            <div className="absolute top-4 right-4 z-20">
              <button
                onClick={() => setMobileSidebarOpen(false)}
                className="p-1 rounded-xl text-stone-400 hover:text-stone-700 bg-stone-100"
                title="Đóng menu"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            {sidebarContent}
          </div>
        </div>
      )}

      {/* 3. MAIN WORKSPACE */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* TOP HEADER */}
        <header className="sticky top-0 z-20 bg-white/90 backdrop-blur-md border-b border-stone-200/80 px-4 sm:px-6 h-16 flex items-center justify-between gap-4 transition-all">
          <div className="flex items-center gap-3 flex-1 max-w-xl">
            {/* Mobile Hamburger Button */}
            <button
              onClick={() => setMobileSidebarOpen(true)}
              className="lg:hidden p-2 rounded-xl text-stone-700 hover:bg-stone-100"
              title="Mở menu"
            >
              <MenuIcon className="w-5 h-5" />
            </button>

            {/* Global Search Bar (Trigger) */}
            <button
              onClick={() => setSearchModalOpen(true)}
              className="w-full flex items-center justify-between px-3.5 py-2 rounded-2xl bg-stone-100/80 hover:bg-stone-200/80 border border-stone-200 text-stone-400 hover:text-stone-700 text-xs transition-all group"
            >
              <div className="flex items-center gap-2.5 truncate">
                <Search className="w-4 h-4 text-stone-400 group-hover:text-brand-600 transition-colors" />
                <span className="truncate">
                  Tìm kiếm bàn, món ăn, đặt bàn, đơn hàng...
                </span>
              </div>
              <kbd className="hidden sm:inline-flex items-center px-2 py-0.5 text-[10px] font-mono font-bold text-stone-400 bg-white border border-stone-200 rounded-md">
                Ctrl + K
              </kbd>
            </button>
          </div>

          {/* Right Header: Notification & User Status */}
          <div className="flex items-center gap-3">
            {/* Notifications button */}
            <div className="relative">
              <button
                onClick={() => setNotificationsOpen(!notificationsOpen)}
                className="p-2 rounded-xl text-stone-600 hover:bg-stone-100 transition-colors relative"
                title="Thông báo hệ thống"
              >
                <Bell className="w-4 h-4" />
                <span className="w-2 h-2 rounded-full bg-rose-500 absolute top-1.5 right-1.5 ring-2 ring-white" />
              </button>

              {notificationsOpen && (
                <div className="absolute right-0 mt-2 w-80 bg-white rounded-2xl shadow-xl border border-stone-200 p-4 z-50 text-xs animate-in fade-in slide-in-from-top-1">
                  <div className="flex items-center justify-between border-b border-stone-100 pb-2 mb-2 font-bold text-stone-900">
                    <span>Thông Báo Vận Hành</span>
                    <button
                      onClick={() => setNotificationsOpen(false)}
                      className="text-[10px] text-brand-600 font-semibold hover:underline"
                    >
                      Đã đọc
                    </button>
                  </div>
                  <div className="space-y-2 text-stone-600">
                    <p className="p-2.5 rounded-xl bg-amber-50 text-amber-900 border border-amber-200/60 leading-relaxed">
                      Hệ thống Hương Việt phiên bản v1.9.6 đã chuẩn hóa giao diện RBAC theo đúng vai trò nghiệp vụ.
                    </p>
                  </div>
                </div>
              )}
            </div>

            {/* User status badge / login shortcut */}
            {isAuthenticated && user ? (
              <Link
                to={getDefaultLandingPage(user.role)}
                className="flex items-center gap-2.5 pl-2 border-l border-stone-200 group"
                title="Vào không gian làm việc chính"
              >
                <div className="text-right hidden sm:block">
                  <span className="text-xs font-bold text-stone-900 block leading-tight group-hover:text-[#a3481e] transition-colors">
                    {user.fullName || user.email}
                  </span>
                  <span className="text-[10px] text-brand-600 font-semibold block">
                    {getRoleDisplayName(user.role)}
                  </span>
                </div>
                <div className="w-8 h-8 rounded-full bg-[#a3481e] text-white flex items-center justify-center font-bold text-xs shadow-xs group-hover:scale-105 transition-transform">
                  {user.fullName ? user.fullName[0].toUpperCase() : 'U'}
                </div>
              </Link>
            ) : (
              <div className="flex items-center gap-2">
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-stone-100 text-stone-700 border border-stone-200">
                  <User className="w-3.5 h-3.5 text-stone-500" />
                  <span>Khách vãng lai</span>
                </span>
                <Link
                  to="/login"
                  className="px-3.5 py-1.5 rounded-xl bg-stone-900 hover:bg-[#a3481e] text-white text-xs font-bold transition-all shadow-2xs"
                >
                  Đăng nhập
                </Link>
              </div>
            )}
          </div>
        </header>

        {/* MAIN BODY CONTENT */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1600px] w-full mx-auto">
          {children}
        </main>

        <Footer />
      </div>

      {/* GLOBAL SEARCH MODAL */}
      <GlobalSearchModal
        isOpen={searchModalOpen}
        onClose={() => setSearchModalOpen(false)}
      />
    </div>
  );
};

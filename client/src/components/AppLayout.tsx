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
  Building2,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { GlobalSearchModal } from './common/GlobalSearchModal';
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

  // Nav item component conforming to Simple Business UI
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
        className={`flex items-center justify-between px-3 py-2.5 rounded-[5px] text-[0.84rem] font-medium transition-colors ${
          active
            ? 'bg-[#1B2A26] text-white border-l-2 border-[#8F2635] pl-2.5 font-semibold'
            : 'text-[#C5D2CE] hover:text-white hover:bg-[#1E302B]'
        }`}
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <Icon className={`w-[18px] h-[18px] flex-shrink-0 ${active ? 'text-white' : 'text-[#8FA59F]'}`} />
          <span className="truncate">{label}</span>
        </div>
        {badge && (
          <span
            className={`text-[11px] font-medium px-2 py-0.5 rounded-[4px] flex-shrink-0 ml-1.5 ${
              active ? 'bg-[#8F2635] text-white' : 'bg-[#314B44] text-[#C5D2CE]'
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

  // Hiển thị tên chi nhánh hiện tại
  const getBranchLabel = () => {
    if (!user) return 'Toàn hệ thống';
    if (user.branch?.name) return user.branch.name;
    if (user.branchId === 'branch-001') return 'Chi nhánh Quận 1 (HV-Q1)';
    if (user.branchId === 'branch-002' || user.branchId === 'HV-Q3') return 'Chi nhánh Quận 3 (HV-Q3)';
    return user.role === 'SUPER_ADMIN' ? 'Hội sở chính (Toàn quyền)' : 'Chi nhánh chính';
  };

  // Sidebar nội bộ theo chuẩn Simple Business UI (230px, #263B35)
  const sidebarContent = (
    <div className="flex flex-col h-full justify-between bg-[#263B35] text-white select-none">
      <div className="flex flex-col flex-1 min-h-0">
        {/* System Header (Văn bản thuần, không logo, không hoa sen, không slogan) */}
        <div className="h-16 px-4 border-b border-[#314B44] flex items-center justify-between flex-shrink-0">
          <Link
            to={getDefaultLandingPage(user?.role)}
            className="flex flex-col"
            title="Trang chủ phân hệ"
          >
            <span className="font-bold text-base text-white tracking-wide leading-tight uppercase font-sans">
              HƯƠNG VIỆT
            </span>
            <span className="text-xs text-[#A2B5B0] font-normal leading-tight font-sans mt-0.5">
              Hệ thống Quản lý Doanh nghiệp
            </span>
          </Link>
        </div>

        {/* Dynamic Navigation Categories strictly filtered by RBAC */}
        <div className="p-3 space-y-4 overflow-y-auto flex-1 custom-scrollbar">
          {userNavCategories.map((cat) => (
            <div key={cat.id} className="space-y-1">
              <span className="px-3.5 text-xs font-semibold uppercase tracking-wider text-[#8B9E98] block mb-1.5">
                {cat.title}
              </span>
              <div className="space-y-0.5">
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

      {/* Sidebar Footer: Thông tin người dùng & Đăng xuất */}
      <div className="p-3 border-t border-[#314B44] flex-shrink-0 bg-[#223530]">
        {isAuthenticated && user ? (
          <div className="flex items-center justify-between p-2.5 rounded-[5px] bg-[#1E302B] border border-[#314B44]">
            <Link
              to={getDefaultLandingPage(user.role)}
              className="flex items-center gap-3 min-w-0"
              title="Vào không gian làm việc chính"
            >
              <div className="w-8 h-8 rounded-[4px] bg-[#314B44] text-white flex items-center justify-center font-semibold text-sm flex-shrink-0">
                {user.fullName ? user.fullName[0].toUpperCase() : 'U'}
              </div>
              <div className="min-w-0">
                <span className="text-sm font-medium text-white block truncate leading-tight">
                  {user.fullName || user.email}
                </span>
                <span className="text-xs text-[#A2B5B0] block truncate leading-tight mt-0.5">
                  {getRoleDisplayName(user.role)}
                </span>
              </div>
            </Link>
            <button
              onClick={handleLogout}
              className="p-2 text-[#A2B5B0] hover:text-[#C73535] hover:bg-[#314B44] rounded-[4px] transition-colors flex-shrink-0"
              title="Đăng xuất khỏi hệ thống"
            >
              <LogOut className="w-[18px] h-[18px]" />
            </button>
          </div>
        ) : (
          <Link
            to="/login"
            className="flex items-center justify-center gap-2 h-10 px-4 rounded-[5px] bg-[#8F2635] hover:bg-[#781f2c] text-white text-sm font-medium transition-colors"
          >
            <LogIn className="w-[18px] h-[18px]" />
            <span>Đăng nhập hệ thống</span>
          </Link>
        )}
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#F7F7F7] flex text-[#292929] font-sans text-sm">
      {/* 1. DESKTOP PERMANENT SIDEBAR (Co giãn tỷ lệ rem ~284–320px, nền #263B35) */}
      <aside className="hidden lg:block w-[17.75rem] border-r border-[#E5E5E5] bg-[#263B35] flex-shrink-0 h-screen sticky top-0 z-30">
        {sidebarContent}
      </aside>

      {/* 2. MOBILE SIDEBAR DRAWER */}
      {mobileSidebarOpen && (
        <div className="lg:hidden fixed inset-0 z-50 flex">
          <div
            onClick={() => setMobileSidebarOpen(false)}
            className="fixed inset-0 bg-black/40 transition-opacity"
          />
          <div className="relative w-[17.75rem] bg-[#263B35] h-full z-10 border-r border-[#314B44]">
            <div className="absolute top-3 right-3 z-20">
              <button
                onClick={() => setMobileSidebarOpen(false)}
                className="p-1 rounded-[4px] text-[#C5D2CE] hover:text-white bg-[#1E302B]"
                title="Đóng menu"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            {sidebarContent}
          </div>
        </div>
      )}

      {/* 3. MAIN WORKSPACE */}
      <div className="flex-1 flex flex-col min-w-0 bg-[#F7F7F7]">
        {/* TOP HEADER (Cao 56-64px, tối ưu không gian cho điện thoại) */}
        <header className="sticky top-0 z-20 bg-white border-b border-[#E5E5E5] px-3 sm:px-6 h-14 sm:h-16 flex items-center justify-between gap-2 sm:gap-4">
          <div className="flex items-center gap-2 sm:gap-3 flex-1 min-w-0 max-w-2xl">
            {/* Mobile Hamburger Button */}
            <button
              onClick={() => setMobileSidebarOpen(true)}
              className="lg:hidden p-2 rounded-[4px] text-[#292929] hover:bg-[#F7F7F7] border border-[#E5E5E5] shrink-0"
              title="Mở menu"
              aria-label="Mở menu"
            >
              <MenuIcon className="w-5 h-5" />
            </button>

            {/* Chi nhánh hiện tại */}
            <div className="hidden sm:flex items-center gap-2 px-3 py-1.5 bg-[#F7F7F7] border border-[#E5E5E5] rounded-[4px] text-xs font-medium text-[#292929] flex-shrink-0">
              <Building2 className="w-4 h-4 text-[#777777]" />
              <span>{getBranchLabel()}</span>
            </div>

            {/* Global Search Bar (Trigger) */}
            <button
              onClick={() => setSearchModalOpen(true)}
              className="w-full max-w-md h-9 sm:h-10 flex items-center justify-between px-2.5 sm:px-3.5 rounded-[4px] bg-[#F7F7F7] hover:bg-white border border-[#E5E5E5] text-[#777777] text-xs transition-colors min-w-0"
            >
              <div className="flex items-center gap-2 truncate">
                <Search className="w-4 h-4 text-[#777777] shrink-0" />
                <span className="truncate">
                  Tìm kiếm...
                </span>
              </div>
              <kbd className="hidden md:inline-flex items-center px-2 py-0.5 text-[11px] font-mono text-[#777777] bg-white border border-[#E5E5E5] rounded-[3px]">
                Ctrl+K
              </kbd>
            </button>
          </div>

          {/* Right Header: Notification & User Account */}
          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            {/* Notifications button */}
            <div className="relative">
              <button
                onClick={() => setNotificationsOpen(!notificationsOpen)}
                className="w-9 h-9 sm:w-10 sm:h-10 flex items-center justify-center rounded-[4px] text-[#292929] hover:bg-[#F7F7F7] border border-[#E5E5E5] transition-colors relative"
                title="Thông báo hệ thống"
              >
                <Bell className="w-[18px] h-[18px] text-[#292929]" />
                <span className="w-2 h-2 rounded-full bg-[#C73535] absolute top-1.5 right-1.5 sm:top-2 sm:right-2" />
              </button>

              {notificationsOpen && (
                <div className="absolute right-0 mt-1.5 w-[calc(100vw-1.5rem)] max-w-80 bg-white rounded-[4px] border border-[#E5E5E5] p-3.5 z-50 text-xs shadow-sm">
                  <div className="flex items-center justify-between border-b border-[#E5E5E5] pb-2 mb-2 font-semibold text-[#292929]">
                    <span>Thông Báo Vận Hành</span>
                    <button
                      onClick={() => setNotificationsOpen(false)}
                      className="text-xs text-[#8F2635] hover:underline"
                    >
                      Đóng
                    </button>
                  </div>
                  <div className="space-y-1.5 text-[#777777]">
                    <div className="p-2.5 rounded-[4px] bg-[#F7F7F7] border border-[#E5E5E5] text-[#292929]">
                      <p className="font-medium text-xs">Hương Việt v2.0</p>
                      <p className="text-xs text-[#777777]">Đã chuẩn hóa giao diện Simple Business UI.</p>
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* User status badge / account display */}
            {isAuthenticated && user ? (
              <div className="flex items-center gap-1.5 sm:gap-2.5 pl-2 sm:pl-3 border-l border-[#E5E5E5]">
                <div className="text-right hidden sm:block">
                  <span className="text-sm font-medium text-[#292929] block leading-tight">
                    {user.fullName || user.email}
                  </span>
                  <span className="text-xs text-[#777777] block leading-tight">
                    {getRoleDisplayName(user.role)}
                  </span>
                </div>
                <div className="w-8 h-8 rounded-[4px] bg-[#263B35] text-white flex items-center justify-center font-medium text-sm flex-shrink-0">
                  {user.fullName ? user.fullName[0].toUpperCase() : 'U'}
                </div>
                <button
                  onClick={handleLogout}
                  className="p-1.5 sm:p-2 rounded-[4px] text-[#777777] hover:text-[#C73535] hover:bg-[#F7F7F7] transition-colors"
                  title="Đăng xuất"
                >
                  <LogOut className="w-[18px] h-[18px]" />
                </button>
              </div>
            ) : (
              <div className="flex items-center gap-2">
                <span className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[4px] text-xs bg-[#F7F7F7] text-[#777777] border border-[#E5E5E5]">
                  <User className="w-4 h-4" />
                  <span>Chưa đăng nhập</span>
                </span>
                <Link
                  to="/login"
                  className="h-9 sm:h-10 inline-flex items-center px-3 sm:px-4 rounded-[4px] bg-[#8F2635] hover:bg-[#781f2c] text-white text-xs sm:text-sm font-medium transition-colors whitespace-nowrap"
                >
                  Đăng nhập
                </Link>
              </div>
            )}
          </div>
        </header>

        {/* MAIN BODY CONTENT (Nền #F7F7F7, tối ưu padding mobile + chừa khoảng cho bottom bar) */}
        <main className="flex-1 p-2.5 sm:p-5 lg:p-7 pb-20 lg:pb-7 w-full mx-auto max-w-[1760px] overflow-x-hidden">
          {children}
        </main>

        {/* MINIMAL ENTERPRISE FOOTER */}
        <footer className="min-h-10 py-2 bg-white border-t border-[#E5E5E5] px-3 sm:px-6 flex flex-col sm:flex-row items-center justify-between gap-1 text-[11px] sm:text-xs text-[#777777] flex-shrink-0 mb-14 lg:mb-0">
          <span>© 2026 Hương Việt — Hệ thống Quản lý Doanh nghiệp</span>
          <span>Phiên bản v2.0 Enterprise</span>
        </footer>
      </div>

      {/* MOBILE BOTTOM NAVIGATION BAR (< lg) */}
      <nav
        aria-label="Điều hướng nhanh trên điện thoại"
        className="lg:hidden fixed bottom-0 inset-x-0 z-40 h-14 bg-white/95 backdrop-blur border-t border-[#E5E5E5] flex items-center justify-around px-1 shadow-[0_-2px_10px_rgba(0,0,0,0.05)]"
      >
        {(() => {
          const allFlatItems = userNavCategories.flatMap((c) => c.items);
          const mobileItems = allFlatItems.slice(0, 4);
          return (
            <>
              {mobileItems.map((item) => {
                const Icon = item.icon;
                const active = isActive(item.to.split('?')[0], item.exact);
                const shortLabel =
                  item.label.length > 14
                    ? item.label
                        .replace('Đặt bàn trực tuyến', 'Đặt bàn')
                        .replace('Thực đơn & Giá', 'Thực đơn')
                        .replace('Gọi món tại bàn', 'Gọi món')
                        .replace('Tra cứu đặt bàn', 'Tra cứu')
                        .replace('Cổng thông tin thành viên', 'Tài khoản')
                    : item.label;
                return (
                  <Link
                    key={item.to}
                    to={item.to}
                    className={`flex flex-col items-center justify-center flex-1 h-full px-1 text-[10px] font-medium transition-colors ${
                      active ? 'text-[#8F2635] font-semibold' : 'text-[#777777] hover:text-[#292929]'
                    }`}
                  >
                    <Icon className={`w-4 h-4 mb-0.5 ${active ? 'text-[#8F2635]' : 'text-[#777777]'}`} />
                    <span className="truncate max-w-full">{shortLabel}</span>
                  </Link>
                );
              })}
              <button
                type="button"
                onClick={() => setMobileSidebarOpen(true)}
                className="flex flex-col items-center justify-center flex-1 h-full px-1 text-[10px] font-medium text-[#777777] hover:text-[#292929]"
              >
                <MenuIcon className="w-4 h-4 mb-0.5 text-[#777777]" />
                <span>Thêm</span>
              </button>
            </>
          );
        })()}
      </nav>

      {/* GLOBAL SEARCH MODAL */}
      <GlobalSearchModal
        isOpen={searchModalOpen}
        onClose={() => setSearchModalOpen(false)}
      />
    </div>
  );
};

import React, { useState, useEffect } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  LogOut,
  User,
  LogIn,
  Menu as MenuIcon,
  X,
  Search,
  Building2,
  ChevronRight,
  PanelLeftClose,
  PanelLeftOpen,
  UtensilsCrossed,
  Clock,
  Phone,
  Home as HomeIcon,
  BookOpen,
  CalendarCheck,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { GlobalSearchModal } from './common/GlobalSearchModal';
import { NotificationBellDrawer } from './common/NotificationBellDrawer';
import { Footer } from './Footer';
import { useRestaurantPublicData } from '../hooks/useRestaurantPublicData';
import {
  getNavigationForUser,
  getDefaultLandingPage,
  getRoleDisplayName,
} from '../config/navigationConfig';
import { ROUTE_TITLE_MAP } from '../utils/pageTitle';

interface AppLayoutProps {
  children: React.ReactNode;
}

export const AppLayout: React.FC<AppLayoutProps> = ({ children }) => {
  const location = useLocation();
  const navigate = useNavigate();
  const { user, isAuthenticated, logout } = useAuth();

  const [searchModalOpen, setSearchModalOpen] = useState(false);
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const { openHoursLabel, restaurantInfo } = useRestaurantPublicData();

  const isStaffWorkspace = Boolean(isAuthenticated && user && user.role !== 'CUSTOMER');

  // Global Ctrl+K / Cmd+K listener (chỉ kích hoạt trong phân hệ nhân viên/quản trị)
  useEffect(() => {
    if (!isStaffWorkspace) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchModalOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isStaffWorkspace]);

  // Close mobile sidebar on route change
  useEffect(() => {
    setMobileSidebarOpen(false);
  }, [location.pathname]);

  const isActive = (path: string, exact?: boolean) => {
    const basePath = path.split('?')[0];
    if (exact || basePath === '/') {
      return location.pathname === basePath;
    }
    return location.pathname.startsWith(basePath);
  };

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  const currentRouteMeta = ROUTE_TITLE_MAP[location.pathname];
  const currentPageLabel = currentRouteMeta
    ? currentRouteMeta.title.split(' | ')[0]
    : 'Hệ thống quản lý';

  // Nav item component: Sidebar xanh lá đậm (#263B35) + điểm nhấn đỏ đô (#8F2635)
  const NavItem = ({
    to,
    icon: Icon,
    label,
    badge,
    exact,
    collapsed = false,
  }: {
    to: string;
    icon: any;
    label: string;
    badge?: string;
    exact?: boolean;
    collapsed?: boolean;
  }) => {
    const active = isActive(to, exact);
    return (
      <Link
        to={to}
        title={collapsed ? label : undefined}
        className={`group flex items-center ${
          collapsed ? 'justify-center px-2' : 'justify-between px-3'
        } py-2.5 rounded-md text-[13.5px] font-medium transition-all duration-150 ${
          active
            ? 'bg-[#1B2A26] text-white font-semibold shadow-sm border-l-[3px] border-[#8F2635]'
            : 'text-[#C5D2CE] hover:text-white hover:bg-[#1E302B] hover:translate-x-0.5'
        }`}
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <Icon className={`w-[18px] h-[18px] flex-shrink-0 transition-transform duration-150 group-hover:scale-110 ${active ? 'text-white' : 'text-[#8FA59F]'}`} />
          {!collapsed && <span className="truncate">{label}</span>}
        </div>
        {!collapsed && badge && (
          <span
            className={`text-[11px] font-medium px-1.5 py-0.5 rounded flex-shrink-0 ml-1.5 ${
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

  // =========================================================================
  // CHẾ ĐỘ 1: GIAO DIỆN KHÁCH HÀNG & CÔNG KHAI (TÁCH BIỆT HOÀN TOÀN QUẢN TRỊ)
  // =========================================================================
  if (!isStaffWorkspace) {
    const customerNavItems = [
      { to: '/', label: 'Trang chủ', icon: HomeIcon, exact: true },
      { to: '/menu', label: 'Thực đơn', icon: BookOpen },
      { to: '/reservation', label: 'Đặt bàn', icon: CalendarCheck },
      { to: '/lookup', label: 'Tra cứu đặt bàn', icon: Search },
      ...(isAuthenticated && user?.role === 'CUSTOMER'
        ? [{ to: '/customer', label: 'Thành viên', icon: User }]
        : []),
    ];
    const isHome = location.pathname === '/';

    return (
      <div className="min-h-screen bg-[#FAF8F5] flex flex-col text-[#292929] font-sans text-sm">
        {/* PUBLIC RESTAURANT HEADER (Không sidebar nội bộ, không chuông admin, không nhãn Enterprise) */}
        <header className="sticky top-0 z-40 bg-white/95 backdrop-blur border-b border-[#E5E7EB]">
          <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
            {/* Brand */}
            <Link to="/" className="flex items-center gap-2.5 shrink-0">
              <div className="w-9 h-9 rounded-lg bg-[#263B35] text-white flex items-center justify-center shadow-xs">
                <UtensilsCrossed className="w-4 h-4" />
              </div>
              <div>
                <span className="font-bold text-[15px] text-[#263B35] block leading-tight">
                  Hương Việt
                </span>
                <span className="text-[11px] text-[#8F2635] font-medium block leading-tight">
                  Ẩm thực Tinh hoa
                </span>
              </div>
            </Link>

            {/* Desktop Customer Navigation */}
            <nav aria-label="Điều hướng khách hàng" className="hidden lg:flex items-center gap-1">
              {customerNavItems.map((item) => {
                const active = isActive(item.to, item.exact);
                return (
                  <Link
                    key={item.to}
                    to={item.to}
                    className={`px-3.5 py-2 rounded-md text-[13.5px] font-medium transition-colors whitespace-nowrap ${
                      active
                        ? 'bg-[#263B35] text-white font-semibold'
                        : 'text-[#292929] hover:text-[#8F2635] hover:bg-[#F7F7F7]'
                    }`}
                  >
                    {item.label}
                  </Link>
                );
              })}
            </nav>

            {/* Right Actions & Live Hours */}
            <div className="flex items-center gap-2.5 shrink-0">
              <div className="hidden xl:flex items-center gap-3 px-3 py-1.5 rounded-md bg-[#F7F7F7] border border-[#E5E7EB] text-xs text-[#4B5563]">
                <span className="inline-flex items-center gap-1">
                  <Clock className="w-3.5 h-3.5 text-[#263B35]" />
                  <span>{openHoursLabel}</span>
                </span>
                <span className="text-[#D1D5DB]">|</span>
                <span className="inline-flex items-center gap-1 font-medium text-[#263B35]">
                  <Phone className="w-3.5 h-3.5 text-[#8F2635]" />
                  <span>{restaurantInfo?.phone || '1900 6868'}</span>
                </span>
              </div>

              {isAuthenticated && user?.role === 'CUSTOMER' ? (
                <div className="flex items-center gap-2">
                  <Link
                    to="/customer"
                    className="flex items-center gap-2 px-3 py-1.5 rounded-md bg-[#F7F7F7] hover:bg-[#EFEFEF] border border-[#E5E7EB] transition-colors"
                  >
                    <div className="w-7 h-7 rounded-full bg-[#263B35] text-white flex items-center justify-center font-semibold text-xs">
                      {user.fullName ? user.fullName[0].toUpperCase() : 'K'}
                    </div>
                    <div className="hidden sm:block text-left">
                      <span className="text-xs font-semibold text-[#292929] block leading-tight">
                        {user.fullName || user.email}
                      </span>
                      <span className="text-[11px] text-[#8F2635] font-medium block leading-tight">
                        Thành viên
                      </span>
                    </div>
                  </Link>
                  <button
                    type="button"
                    onClick={handleLogout}
                    className="p-2 rounded-md text-[#6B7280] hover:text-[#8F2635] hover:bg-[#F7F7F7] transition-colors"
                    title="Đăng xuất"
                    aria-label="Đăng xuất"
                  >
                    <LogOut className="w-4 h-4" />
                  </button>
                </div>
              ) : (
                <div className="flex items-center gap-2">
                  <Link
                    to="/register"
                    className="hidden sm:inline-flex items-center h-9 px-3 rounded-md text-xs font-semibold text-[#263B35] border border-[#D1D5DB] hover:bg-[#F7F7F7] transition-colors"
                  >
                    Đăng ký
                  </Link>
                  <Link
                    to="/login"
                    className="btn-rms-primary h-9 inline-flex items-center gap-1.5 px-3.5 rounded-md text-xs sm:text-sm font-semibold whitespace-nowrap"
                  >
                    <LogIn className="w-3.5 h-3.5" />
                    <span>Đăng nhập</span>
                  </Link>
                </div>
              )}

              <button
                type="button"
                onClick={() => setMobileSidebarOpen((v) => !v)}
                className="lg:hidden p-2 rounded-md text-[#292929] hover:bg-[#F7F7F7] border border-[#E5E7EB]"
                aria-label="Mở menu điều hướng"
              >
                {mobileSidebarOpen ? <X className="w-5 h-5" /> : <MenuIcon className="w-5 h-5" />}
              </button>
            </div>
          </div>

          {/* Mobile Dropdown Nav Drawer (Customer only) */}
          {mobileSidebarOpen && (
            <div className="lg:hidden bg-white border-t border-[#E5E7EB] px-4 py-3 space-y-1 shadow-md">
              {customerNavItems.map((item) => {
                const Icon = item.icon;
                const active = isActive(item.to, item.exact);
                return (
                  <Link
                    key={item.to}
                    to={item.to}
                    onClick={() => setMobileSidebarOpen(false)}
                    className={`flex items-center gap-2.5 px-3 py-2.5 rounded-md text-sm font-medium ${
                      active ? 'bg-[#263B35] text-white' : 'text-[#292929] hover:bg-[#F7F7F7]'
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                    <span>{item.label}</span>
                  </Link>
                );
              })}
              {!isAuthenticated && (
                <Link
                  to="/register"
                  onClick={() => setMobileSidebarOpen(false)}
                  className="flex items-center gap-2.5 px-3 py-2.5 rounded-md text-sm font-medium text-[#8F2635] hover:bg-[#F7F7F7]"
                >
                  <User className="w-4 h-4" />
                  <span>Đăng ký thành viên</span>
                </Link>
              )}
            </div>
          )}
        </header>

        {/* Main Public Content */}
        <main
          className={`flex-1 w-full [overflow-x:clip] ${
            isHome ? 'pb-16 lg:pb-0' : 'pb-16 lg:pb-0'
          }`}
        >
          <div key={location.pathname} className="animate-page-enter">
            {children}
          </div>
        </main>

        {/* Unified Dynamic Restaurant Footer */}
        <Footer />

        {/* Mobile Bottom Customer Bar */}
        <nav
          aria-label="Điều hướng nhanh trên điện thoại"
          className="lg:hidden fixed bottom-0 inset-x-0 z-40 h-14 bg-white border-t border-[#E5E7EB] flex items-center justify-around px-1"
        >
          {customerNavItems.slice(0, 4).map((item) => {
            const Icon = item.icon;
            const active = isActive(item.to, item.exact);
            const mobileLabel = item.label.replace('Tra cứu đặt bàn', 'Tra cứu');
            return (
              <Link
                key={item.to}
                to={item.to}
                className={`flex flex-col items-center justify-center flex-1 h-full px-1 text-[10px] font-medium ${
                  active ? 'text-[#8F2635] font-semibold' : 'text-[#6B7280] hover:text-[#292929]'
                }`}
              >
                <Icon className={`w-4 h-4 mb-0.5 ${active ? 'text-[#8F2635]' : 'text-[#6B7280]'}`} />
                <span className="truncate max-w-full">{mobileLabel}</span>
              </Link>
            );
          })}
        </nav>
      </div>
    );
  }

  // =========================================================================
  // CHẾ ĐỘ 2: GIAO DIỆN QUẢN TRỊ & VẬN HÀNH NỘI BỘ (7 VAI TRÒ NHÂN VIÊN)
  // =========================================================================
  // Sidebar xanh lá đậm (#263B35) kết hợp thu gọn an toàn & hiệu ứng chuyển động mượt
  const renderSidebarContent = (collapsed: boolean) => (
    <div className="flex flex-col h-full justify-between bg-[#263B35] text-white select-none">
      <div className="flex flex-col flex-1 min-h-0">
        {/* Brand Header */}
        <div className="h-16 px-3.5 border-b border-[#314B44] bg-[#223530] flex items-center justify-between flex-shrink-0">
          <Link
            to={getDefaultLandingPage(user?.role)}
            className="flex items-center gap-2.5 min-w-0"
            title="Trang chủ phân hệ"
          >
            <div className="w-8 h-8 rounded-md bg-[#314B44] flex items-center justify-center flex-shrink-0">
              <UtensilsCrossed className="w-4 h-4 text-white" />
            </div>
            {!collapsed && (
              <div className="min-w-0">
                <span className="font-bold text-[15px] text-white tracking-tight block leading-tight truncate">
                  Hương Việt
                </span>
                <span className="text-[11px] text-[#A2B5B0] font-normal block leading-tight truncate mt-0.5">
                  Ẩm thực Tinh hoa
                </span>
              </div>
            )}
          </Link>

          <button
            type="button"
            onClick={() => setSidebarCollapsed((prev) => !prev)}
            className="hidden lg:flex p-1.5 rounded-md text-[#A2B5B0] hover:text-white hover:bg-[#314B44] transition-colors flex-shrink-0"
            title={collapsed ? 'Mở rộng thanh bên' : 'Thu gọn thanh bên'}
            aria-label={collapsed ? 'Mở rộng thanh bên' : 'Thu gọn thanh bên'}
          >
            {collapsed ? (
              <PanelLeftOpen className="w-4 h-4" />
            ) : (
              <PanelLeftClose className="w-4 h-4" />
            )}
          </button>
        </div>

        {/* Dynamic Navigation Categories strictly filtered by RBAC */}
        <div className="p-2.5 space-y-4 overflow-y-auto flex-1">
          {userNavCategories.map((cat) => (
            <div key={cat.id} className="space-y-1">
              {!collapsed && (
                <span className="px-3 text-[11px] font-semibold uppercase tracking-wider text-[#8B9E98] block mb-1">
                  {cat.title}
                </span>
              )}
              <div className="space-y-0.5">
                {cat.items.map((item) => (
                  <NavItem
                    key={item.to}
                    to={item.to}
                    icon={item.icon}
                    label={item.label}
                    badge={item.badge}
                    exact={item.exact}
                    collapsed={collapsed}
                  />
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Sidebar Footer: Thông tin tài khoản & Đăng xuất */}
      <div className="p-2.5 border-t border-[#314B44] flex-shrink-0 bg-[#223530]">
        {isAuthenticated && user ? (
          collapsed ? (
            <button
              onClick={handleLogout}
              className="w-full h-10 flex items-center justify-center rounded-md text-[#A2B5B0] hover:text-[#FCA5A5] hover:bg-[#314B44] transition-colors"
              title="Đăng xuất"
            >
              <LogOut className="w-[18px] h-[18px]" />
            </button>
          ) : (
            <div className="flex items-center justify-between p-2 rounded-md bg-[#1E302B] border border-[#314B44]">
              <Link
                to={getDefaultLandingPage(user.role)}
                className="flex items-center gap-2.5 min-w-0"
                title="Vào không gian làm việc chính"
              >
                <div className="w-8 h-8 rounded-md bg-[#314B44] text-white flex items-center justify-center font-semibold text-sm flex-shrink-0">
                  {user.fullName ? user.fullName[0].toUpperCase() : 'U'}
                </div>
                <div className="min-w-0">
                  <span className="text-[13px] font-medium text-white block truncate leading-tight">
                    {user.fullName || user.email}
                  </span>
                  <span className="text-[11px] text-[#A2B5B0] block truncate leading-tight mt-0.5">
                    {getRoleDisplayName(user.role)}
                  </span>
                </div>
              </Link>
              <button
                onClick={handleLogout}
                className="p-1.5 text-[#A2B5B0] hover:text-[#FCA5A5] hover:bg-[#314B44] rounded-md transition-colors flex-shrink-0"
                title="Đăng xuất khỏi hệ thống"
              >
                <LogOut className="w-[17px] h-[17px]" />
              </button>
            </div>
          )
        ) : (
          <Link
            to="/login"
            title="Đăng nhập hệ thống"
            className={`btn-rms-primary flex items-center justify-center gap-2 h-10 ${
              collapsed ? 'px-2' : 'px-3'
            } rounded-md text-sm font-medium`}
          >
            <LogIn className="w-[18px] h-[18px] flex-shrink-0" />
            {!collapsed && <span>Đăng nhập</span>}
          </Link>
        )}
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#F7F7F7] flex text-[#292929] font-sans text-sm">
      {/* 1. DESKTOP FIXED SIDEBAR (240px mặc định, thu gọn 68px) */}
      <aside
        className={`hidden lg:block fixed inset-y-0 left-0 border-r border-[#314B44] bg-[#263B35] z-40 transition-all duration-200 ${
          sidebarCollapsed ? 'w-[68px]' : 'w-60'
        }`}
      >
        {renderSidebarContent(sidebarCollapsed)}
      </aside>

      {/* 2. MOBILE SIDEBAR DRAWER */}
      {mobileSidebarOpen && (
        <div className="lg:hidden fixed inset-0 z-50 flex">
          <div
            onClick={() => setMobileSidebarOpen(false)}
            className="fixed inset-0 bg-black/40 transition-opacity"
          />
          <div className="relative w-60 bg-[#263B35] h-full z-10 border-r border-[#314B44]">
            <div className="absolute top-3.5 right-3 z-20">
              <button
                onClick={() => setMobileSidebarOpen(false)}
                className="p-1.5 rounded-md text-[#C5D2CE] hover:text-white bg-[#1E302B]"
                title="Đóng menu"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            {renderSidebarContent(false)}
          </div>
        </div>
      )}

      {/* 3. MAIN WORKSPACE */}
      <div
        className={`flex-1 flex flex-col min-w-0 bg-[#F7F7F7] transition-all duration-200 ${
          sidebarCollapsed ? 'lg:pl-[68px]' : 'lg:pl-60'
        }`}
      >
        {/* TOP HEADER (Trắng, 64px, Breadcrumb trái - Thông báo & Tài khoản phải) */}
        <header className="sticky top-0 z-30 bg-[#FFFFFF] border-b border-[#E5E5E5] px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0 flex-1">
            {/* Mobile Hamburger Button */}
            <button
              onClick={() => setMobileSidebarOpen(true)}
              className="lg:hidden p-2 rounded-md text-[#292929] hover:bg-[#F5F5F5] border border-[#E5E5E5] shrink-0"
              title="Mở menu"
              aria-label="Mở menu"
            >
              <MenuIcon className="w-5 h-5" />
            </button>

            {/* Breadcrumb bên trái */}
            <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-sm min-w-0">
              <Link
                to={getDefaultLandingPage(user?.role)}
                className="text-[#777777] hover:text-[#8F2635] font-medium whitespace-nowrap hidden sm:inline"
              >
                Hương Việt
              </Link>
              <ChevronRight className="w-4 h-4 text-[#777777] shrink-0 hidden sm:inline" />
              <span className="font-semibold text-[#292929] truncate">
                {currentPageLabel}
              </span>
            </nav>

            {/* Chi nhánh hiện tại */}
            <div className="hidden md:flex items-center gap-1.5 px-2.5 py-1 bg-[#F5F5F5] border border-[#E5E5E5] rounded-md text-xs font-medium text-[#292929] flex-shrink-0">
              <Building2 className="w-3.5 h-3.5 text-[#8F2635]" />
              <span>{getBranchLabel()}</span>
            </div>
          </div>

          {/* Right Header: Tìm nhanh + Thông báo + Tài khoản & Vai trò */}
          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            {/* Search modal trigger */}
            <button
              onClick={() => setSearchModalOpen(true)}
              className="h-9 flex items-center gap-2 px-2.5 sm:px-3 rounded-md bg-[#F5F5F5] hover:bg-[#EBEBEB] border border-[#E5E5E5] text-[#777777] text-xs transition-colors"
              title="Tìm kiếm nhanh (Ctrl+K)"
            >
              <Search className="w-4 h-4 text-[#777777]" />
              <span className="hidden lg:inline">Tìm nhanh...</span>
              <kbd className="hidden xl:inline-flex items-center px-1.5 py-0.5 text-[11px] font-mono text-[#777777] bg-white border border-[#E5E5E5] rounded">
                Ctrl+K
              </kbd>
            </button>

            {/* Notifications button */}
            <NotificationBellDrawer />

            {/* User Avatar, Name & Role */}
            {isAuthenticated && user ? (
              <div className="flex items-center gap-2.5 pl-2.5 border-l border-[#E5E5E5]">
                <div className="w-8 h-8 rounded-full bg-[#263B35] text-white flex items-center justify-center font-semibold text-xs flex-shrink-0">
                  {user.fullName ? user.fullName[0].toUpperCase() : 'U'}
                </div>
                <div className="hidden sm:block text-left">
                  <span className="text-[13px] font-semibold text-[#292929] block leading-tight">
                    {user.fullName || user.email}
                  </span>
                  <span className="text-[11px] font-medium text-[#8F2635] block leading-tight">
                    {getRoleDisplayName(user.role)}
                  </span>
                </div>
                <button
                  onClick={handleLogout}
                  className="p-1.5 rounded-md text-[#777777] hover:text-[#8F2635] hover:bg-[#F5F5F5] transition-colors"
                  title="Đăng xuất"
                >
                  <LogOut className="w-4 h-4" />
                </button>
              </div>
            ) : (
              <div className="flex items-center gap-2">
                <span className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs bg-[#F5F5F5] text-[#777777] border border-[#E5E5E5]">
                  <User className="w-3.5 h-3.5" />
                  <span>Khách vãng lai</span>
                </span>
                <Link
                  to="/login"
                  className="btn-rms-primary h-9 inline-flex items-center px-3.5 rounded-md text-sm font-medium whitespace-nowrap"
                >
                  Đăng nhập
                </Link>
              </div>
            )}
          </div>
        </header>

        {/* MAIN BODY CONTENT (Nền #F7F7F7) */}
        <main className="flex-1 p-3 sm:p-5 lg:p-6 pb-20 lg:pb-6 w-full mx-auto max-w-[1680px] [overflow-x:clip]">
          <div key={location.pathname} className="animate-page-enter">
            {children}
          </div>
        </main>

        {/* SIMPLE FOOTER */}
        <footer className="min-h-10 py-2 bg-white border-t border-[#E5E7EB] px-4 sm:px-6 flex flex-col sm:flex-row items-center justify-between gap-1 text-xs text-[#6B7280] flex-shrink-0 mb-14 lg:mb-0">
          <span>© 2026 Hương Việt – Ẩm thực Tinh hoa</span>
          <span className="font-medium text-[#263B35]">Hệ thống Quản lý Nhà hàng & Đặt bàn Trực tuyến</span>
        </footer>
      </div>

      {/* MOBILE BOTTOM NAVIGATION BAR (< lg) */}
      <nav
        aria-label="Điều hướng nhanh trên điện thoại"
        className="lg:hidden fixed bottom-0 inset-x-0 z-40 h-14 bg-white border-t border-[#E5E5E5] flex items-center justify-around px-1"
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

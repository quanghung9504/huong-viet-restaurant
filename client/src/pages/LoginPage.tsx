import React, { useState, useEffect } from 'react';
import { useNavigate, Link, useLocation } from 'react-router-dom';
import {
  UtensilsCrossed,
  Lock,
  Mail,
  ArrowRight,
  ShieldCheck,
  UserCheck,
  ChefHat,
  Receipt,
  Boxes,
  Users,
  LayoutDashboard,
  AlertCircle,
  Eye,
  EyeOff,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { getDefaultLandingPage, canRoleAccessRoute } from '../config/navigationConfig';
import { useDocumentTitle } from '../hooks/useDocumentTitle';
import { SYSTEM_SHORT_NAME } from '../utils/pageTitle';

const REMEMBER_EMAIL_KEY = 'hv_remembered_email';

export const LoginPage: React.FC = () => {
  useDocumentTitle(
    `Đăng nhập | ${SYSTEM_SHORT_NAME}`,
    'Đăng nhập tài khoản Hệ thống Quản lý Nhà hàng và Đặt bàn Trực tuyến Hương Việt.'
  );

  const navigate = useNavigate();
  const location = useLocation();
  const { login } = useAuth();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [rememberMe, setRememberMe] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [showDemoList, setShowDemoList] = useState(true);
  const [loading, setLoading] = useState(false);

  const queryParams = new URLSearchParams(location.search);
  const redirectParam = queryParams.get('redirect');
  const messageParam = queryParams.get('message');
  const [errorMsg, setErrorMsg] = useState<string>(
    messageParam || (location.state as any)?.message || ''
  );

  useEffect(() => {
    try {
      const savedEmail = localStorage.getItem(REMEMBER_EMAIL_KEY);
      if (savedEmail) {
        setEmail(savedEmail);
        setRememberMe(true);
      }
    } catch {
      // ignore localStorage restrictions
    }
  }, []);

  const demoAccounts = [
    { role: 'Quản Trị Hệ Thống', email: 'superadmin@huongviet.vn', icon: ShieldCheck },
    { role: 'Quản Lý Chi Nhánh (Q1)', email: 'manager.q1@huongviet.vn', icon: LayoutDashboard },
    { role: 'Lễ Tân Tiếp Đón (Q1)', email: 'reception.q1@huongviet.vn', icon: UserCheck },
    { role: 'Bồi Bàn Phục Vụ (Q1)', email: 'waiter.q1@huongviet.vn', icon: Users },
    { role: 'Bếp Trưởng (Q1)', email: 'chef.q1@huongviet.vn', icon: ChefHat },
    { role: 'Thu Ngân (Q1)', email: 'cashier.q1@huongviet.vn', icon: Receipt },
    { role: 'Quản Lý Kho (Q1)', email: 'inventory.q1@huongviet.vn', icon: Boxes },
    { role: 'Khách Hàng Thành Viên', email: 'customer1@huongviet.vn', icon: UtensilsCrossed },
  ];

  const handleSelectDemo = (accEmail: string) => {
    setEmail(accEmail);
    setPassword('HuongViet@2026');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    try {
      setLoading(true);
      try {
        if (rememberMe) {
          localStorage.setItem(REMEMBER_EMAIL_KEY, email.trim());
        } else {
          localStorage.removeItem(REMEMBER_EMAIL_KEY);
        }
      } catch {
        // ignore storage errors
      }

      const user = await login({ email, password });

      const rawTarget = redirectParam || (location.state as any)?.from;
      const targetPath = typeof rawTarget === 'string' ? rawTarget : rawTarget?.pathname;
      const targetSearch = typeof rawTarget === 'string' ? '' : (rawTarget?.search || '');
      const targetHash = typeof rawTarget === 'string' ? '' : (rawTarget?.hash || '');

      if (targetPath && canRoleAccessRoute(user.role, targetPath)) {
        navigate(`${targetPath}${targetSearch}${targetHash}`);
        return;
      }

      navigate(getDefaultLandingPage(user.role));
    } catch (err: any) {
      setErrorMsg(err.message || 'Email hoặc mật khẩu không chính xác');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-[calc(100vh-8rem)] bg-[#F5F5F5] text-[#292929] py-2 sm:py-4 px-2 sm:px-6 flex items-center justify-center">
      <div className="max-w-5xl w-full bg-white rounded-lg border border-[#E5E5E5] shadow-sm overflow-hidden grid grid-cols-1 md:grid-cols-12">
        {/* Left Column: Restaurant Space Image */}
        <div className="hidden md:flex md:col-span-5 relative bg-[#263B35] flex-col justify-end min-h-[440px] overflow-hidden group">
          <img
            src="/images/tables/table-vip.jpg"
            alt="Không gian nhà hàng Hương Việt"
            className="absolute inset-0 w-full h-full object-cover group-hover:scale-105 transition-transform duration-700"
          />
          <div className="absolute inset-0 bg-[#1B2A26]/75" />
          <div className="relative z-10 p-6 text-white space-y-2">
            <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded bg-white/15 text-xs font-medium">
              <UtensilsCrossed className="w-3.5 h-3.5" />
              <span>Hương Việt – Ẩm thực Tinh hoa</span>
            </div>
            <h2 className="text-xl font-bold text-white leading-snug">
              Hệ thống Quản lý Nhà hàng & Đặt bàn Trực tuyến
            </h2>
            <p className="text-xs text-white/85 leading-relaxed">
              Đồng bộ tiếp đón bàn, gọi món, bếp KDS, thu ngân VNPay và quản lý kho đa chi nhánh.
            </p>
          </div>
        </div>

        {/* Right Column: Login Form & 1-Click Role Picker */}
        <div className="md:col-span-7 p-4 sm:p-6 flex flex-col justify-between">
          <div>
            <div className="flex items-center gap-3 mb-4">
              <div className="w-10 h-10 rounded-lg bg-[#8F2635] text-white flex items-center justify-center shrink-0">
                <UtensilsCrossed className="w-5 h-5" />
              </div>
              <div>
                <h1 className="text-[22px] font-semibold text-[#292929] leading-tight">
                  Hương Việt – Ẩm thực Tinh hoa
                </h1>
                <p className="text-xs text-[#777777]">
                  Đăng nhập tài khoản phân quyền hệ thống
                </p>
              </div>
            </div>

            {errorMsg && (
              <div className="mb-4 p-3 rounded-md bg-red-50 border border-red-200 text-red-700 text-xs flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{errorMsg}</span>
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-3.5">
              <div>
                <label htmlFor="login-email" className="block text-xs font-medium text-[#292929] mb-1">
                  Email / Tên đăng nhập
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-[#777777] absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    id="login-email"
                    type="email"
                    required
                    placeholder="email@huongviet.vn"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="w-full h-10 pl-9 pr-3 rounded-md bg-white border border-[#E5E5E5] text-[#292929] text-sm focus:outline-none focus:border-[#8F2635]"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="login-password" className="block text-xs font-medium text-[#292929] mb-1">
                  Mật khẩu
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-[#777777] absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    id="login-password"
                    type={showPassword ? 'text' : 'password'}
                    required
                    placeholder="••••••••"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="w-full h-10 pl-9 pr-10 rounded-md bg-white border border-[#E5E5E5] text-[#292929] text-sm focus:outline-none focus:border-[#8F2635]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-[#777777] hover:text-[#292929]"
                    title={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                    aria-label={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div className="flex items-center justify-between text-xs pt-0.5">
                <label className="inline-flex items-center gap-2 text-[#292929] cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={rememberMe}
                    onChange={(e) => setRememberMe(e.target.checked)}
                    className="rounded border-[#E5E5E5]"
                  />
                  <span>Ghi nhớ đăng nhập</span>
                </label>
                <Link to="/register" className="text-[#8F2635] font-medium hover:underline">
                  Đăng ký khách hàng
                </Link>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="btn-rms-primary group w-full h-10 rounded-md text-sm font-semibold flex items-center justify-center gap-2"
              >
                {loading ? 'Đang xác thực...' : 'Đăng nhập'}
                {!loading && <ArrowRight className="w-4 h-4 transition-transform duration-150 group-hover:translate-x-1" />}
              </button>
            </form>
          </div>

          {/* 1-Click Accounts Switcher */}
          <div className="mt-4 pt-3 border-t border-[#E5E5E5]">
            <button
              type="button"
              onClick={() => setShowDemoList((prev) => !prev)}
              className="w-full flex items-center justify-between text-xs font-semibold text-[#292929] hover:text-[#8F2635]"
            >
              <span>Chọn nhanh tài khoản theo 8 vai trò (Mật khẩu: HuongViet@2026)</span>
              {showDemoList ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
            </button>

            {showDemoList && (
              <div className="mt-2 grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                {demoAccounts.map((acc) => {
                  const Icon = acc.icon;
                  const isSelected = email === acc.email;
                  return (
                    <button
                      key={acc.email}
                      type="button"
                      onClick={() => handleSelectDemo(acc.email)}
                      className={`group p-2 rounded-md border text-left flex items-center gap-2 text-xs transition-all duration-150 ${
                        isSelected
                          ? 'bg-[#8F2635]/10 border-[#8F2635] text-[#8F2635] shadow-xs ring-1 ring-[#8F2635]/20'
                          : 'bg-[#F5F5F5] border-[#E5E5E5] hover:bg-white hover:border-[#8F2635]/40 hover:-translate-y-0.5 hover:shadow-xs text-[#292929]'
                      }`}
                    >
                      <Icon className={`w-4 h-4 shrink-0 transition-transform duration-150 group-hover:scale-110 ${isSelected ? 'text-[#8F2635]' : 'text-[#777777]'}`} />
                      <div className="min-w-0">
                        <div className="font-medium truncate leading-tight">{acc.role}</div>
                        <div className="text-[11px] text-[#777777] font-mono truncate">{acc.email}</div>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

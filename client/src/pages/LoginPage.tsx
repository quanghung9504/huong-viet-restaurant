import React, { useState, useEffect } from 'react';
import { useNavigate, Link, useLocation } from 'react-router-dom';
import {
  UtensilsCrossed,
  Lock,
  Mail,
  ArrowRight,
  AlertCircle,
  Eye,
  EyeOff,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { getDefaultLandingPage, canRoleAccessRoute } from '../config/navigationConfig';
import { useDocumentTitle } from '../hooks/useDocumentTitle';
import { SYSTEM_SHORT_NAME } from '../utils/pageTitle';

const REMEMBER_EMAIL_KEY = 'hv_remembered_email';

export const LoginPage: React.FC = () => {
  useDocumentTitle(
    `Đăng nhập | ${SYSTEM_SHORT_NAME}`,
    'Đăng nhập tài khoản Nhà hàng Hương Việt – Ẩm thực Tinh hoa.'
  );

  const navigate = useNavigate();
  const location = useLocation();
  const { login } = useAuth();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [rememberMe, setRememberMe] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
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

      const user = await login({ email: email.trim(), password });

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
    <div className="min-h-[calc(100vh-12rem)] bg-[#FAF8F5] text-[#292929] py-6 sm:py-10 px-3 sm:px-6 flex items-center justify-center">
      <div className="max-w-4xl w-full bg-white rounded-xl border border-[#E5E7EB] shadow-sm overflow-hidden grid grid-cols-1 md:grid-cols-12">
        {/* Cột trái: Hình ảnh không gian nhà hàng */}
        <div className="hidden md:flex md:col-span-5 relative bg-[#263B35] flex-col justify-end min-h-[420px] overflow-hidden group">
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
              Chào mừng quý khách & đội ngũ Hương Việt
            </h2>
            <p className="text-xs text-white/85 leading-relaxed">
              Đăng nhập để quản lý lịch đặt bàn, tích điểm thành viên hoặc truy cập không gian làm việc theo vai trò.
            </p>
          </div>
        </div>

        {/* Cột phải: Form đăng nhập chuẩn bảo mật */}
        <div className="md:col-span-7 p-6 sm:p-8 flex flex-col justify-center">
          <div className="flex items-center gap-3 mb-6">
            <div className="w-10 h-10 rounded-lg bg-[#8F2635] text-white flex items-center justify-center shrink-0">
              <UtensilsCrossed className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-[22px] font-bold text-[#263B35] leading-tight">
                Đăng nhập tài khoản
              </h1>
              <p className="text-xs text-[#6B7280]">
                Hương Việt – Ẩm thực Tinh hoa
              </p>
            </div>
          </div>

          {errorMsg && (
            <div className="mb-4 p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-xs flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label htmlFor="login-email" className="block text-xs font-semibold text-[#292929] mb-1.5">
                Email đăng nhập
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-[#6B7280] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  id="login-email"
                  type="email"
                  required
                  autoComplete="email"
                  placeholder="tenban@email.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full h-11 pl-9 pr-3 rounded-lg bg-[#F7F7F7] border border-[#E5E7EB] text-[#292929] text-sm focus:bg-white focus:outline-none focus:border-[#8F2635]"
                />
              </div>
            </div>

            <div>
              <label htmlFor="login-password" className="block text-xs font-semibold text-[#292929] mb-1.5">
                Mật khẩu
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-[#6B7280] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  id="login-password"
                  type={showPassword ? 'text' : 'password'}
                  required
                  autoComplete="current-password"
                  placeholder="Nhập mật khẩu..."
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full h-11 pl-9 pr-10 rounded-lg bg-[#F7F7F7] border border-[#E5E7EB] text-[#292929] text-sm focus:bg-white focus:outline-none focus:border-[#8F2635]"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-[#6B7280] hover:text-[#292929]"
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
                  className="rounded border-[#D1D5DB]"
                />
                <span>Ghi nhớ email đăng nhập</span>
              </label>
              <Link to="/register" className="text-[#8F2635] font-semibold hover:underline">
                Đăng ký tài khoản mới
              </Link>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="btn-rms-primary group w-full h-11 rounded-lg text-sm font-semibold flex items-center justify-center gap-2"
            >
              {loading ? 'Đang xác thực...' : 'Đăng nhập'}
              {!loading && <ArrowRight className="w-4 h-4 transition-transform duration-150 group-hover:translate-x-1" />}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
};

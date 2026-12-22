import React, { useState } from 'react';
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
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { getDefaultLandingPage, canRoleAccessRoute } from '../config/navigationConfig';
import { useDocumentTitle } from '../hooks/useDocumentTitle';
import { SYSTEM_SHORT_NAME } from '../utils/pageTitle';

export const LoginPage: React.FC = () => {
  useDocumentTitle(
    `Đăng nhập | ${SYSTEM_SHORT_NAME}`,
    'Đăng nhập tài khoản định danh Hệ thống Quản lý Nhà hàng Hương Việt.'
  );

  const navigate = useNavigate();
  const location = useLocation();
  const { login } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);

  const queryParams = new URLSearchParams(location.search);
  const redirectParam = queryParams.get('redirect');
  const messageParam = queryParams.get('message');
  const [errorMsg, setErrorMsg] = useState<string>(
    messageParam || (location.state as any)?.message || ''
  );

  const demoAccounts = [
    { role: 'Quản Trị Hệ Thống', email: 'superadmin@huongviet.vn', icon: ShieldCheck, desc: 'Quản trị hệ thống & toàn chi nhánh' },
    { role: 'Quản Lý Nhà Hàng (Q1)', email: 'manager.q1@huongviet.vn', icon: LayoutDashboard, desc: 'Báo cáo & Giám sát chi nhánh Q1' },
    { role: 'Lễ Tân Tiếp Đón (Q1)', email: 'reception.q1@huongviet.vn', icon: UserCheck, desc: 'Sơ đồ bàn & Đặt bàn Q1' },
    { role: 'Bồi Bàn Phục Vụ (Q1)', email: 'waiter.q1@huongviet.vn', icon: Users, desc: 'Mở bàn & Gọi món Q1' },
    { role: 'Bếp trưởng (Q1)', email: 'chef.q1@huongviet.vn', icon: ChefHat, desc: 'Màn hình chế biến Q1' },
    { role: 'Thu ngân (Q1)', email: 'cashier.q1@huongviet.vn', icon: Receipt, desc: 'Hóa đơn & Tính tiền Q1' },
    { role: 'Quản lý kho (Q1)', email: 'inventory.q1@huongviet.vn', icon: Boxes, desc: 'Tồn kho, nhập hàng & kiểm kê' },
    { role: 'Khách Hàng Thành Viên', email: 'customer1@huongviet.vn', icon: UtensilsCrossed, desc: 'Lịch sử đặt bàn & Đơn món' },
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
    <div className="min-h-screen bg-[#F7F7F7] text-[#292929] py-4 sm:py-12 px-2 sm:px-6 lg:px-8 flex items-center justify-center">
      <div className="max-w-4xl w-full">
        <div className="bg-[#FFFFFF] rounded border border-[#E5E5E5] p-4 sm:p-8 shadow-none grid grid-cols-1 md:grid-cols-2 gap-6 sm:gap-8">
          {/* Left Column: Form */}
          <div>
            <div className="flex items-center gap-3 mb-6">
              <div className="w-10 h-10 rounded bg-[#8F2635]/10 text-[#8F2635] flex items-center justify-center">
                <UtensilsCrossed className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-lg font-semibold text-[#292929]">
                  HƯƠNG VIỆT
                </h2>
                <span className="text-xs text-[#8F2635] font-medium tracking-wide uppercase">
                  Đăng Nhập Hệ Thống
                </span>
              </div>
            </div>

            {errorMsg && (
              <div className="mb-4 p-3 rounded bg-[#C73535]/10 border border-[#C73535]/30 text-[#C73535] text-xs flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{errorMsg}</span>
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-3.5">
              <div>
                <label className="block text-xs font-medium text-[#777777] uppercase mb-1.5">
                  Email Đăng Nhập
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-[#777777] absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="email"
                    required
                    placeholder="email@huongviet.com"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="w-full h-10 pl-9 pr-3 rounded bg-[#F7F7F7] border border-[#E5E5E5] text-[#292929] text-sm focus:outline-none focus:border-[#8F2635]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#777777] uppercase mb-1.5">
                  Mật Khẩu
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-[#777777] absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    placeholder="••••••••"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="w-full h-10 pl-9 pr-10 rounded bg-[#F7F7F7] border border-[#E5E5E5] text-[#292929] text-sm focus:outline-none focus:border-[#8F2635] font-mono"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-[#777777] hover:text-[#292929]"
                    title={showPassword ? 'Ẩn mật khẩu' : 'Hiển thị mật khẩu'}
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full h-10 bg-[#8F2635] hover:bg-[#781f2c] text-white rounded text-sm font-medium transition-colors flex items-center justify-center gap-2 mt-2"
              >
                {loading ? 'Đang xác thực...' : 'Đăng Nhập'}
                {!loading && <ArrowRight className="w-4 h-4" />}
              </button>
            </form>

            <div className="mt-5 pt-4 border-t border-[#E5E5E5] text-center text-sm text-[#777777]">
              Chưa có tài khoản khách hàng?{' '}
              <Link to="/register" className="text-[#8F2635] font-medium hover:underline">
                Đăng ký thành viên
              </Link>
            </div>
          </div>

          {/* Right Column: 1-Click Demo Accounts */}
          <div className="bg-[#F7F7F7] p-5 rounded border border-[#E5E5E5]">
            <span className="text-xs font-semibold text-[#777777] uppercase tracking-wider block mb-1">
              Chế Độ Trải Nghiệm Nhanh
            </span>
            <h3 className="text-sm font-semibold text-[#292929] mb-1">
              Chọn 1-Click Tài Khoản Theo 8 Vai Trò
            </h3>
            <p className="text-xs text-[#777777] mb-3">
              Mật khẩu mặc định: <code className="bg-[#FFFFFF] border border-[#E5E5E5] px-1.5 py-0.5 rounded font-mono text-[#292929]">HuongViet@2026</code>
            </p>

            <div className="space-y-2 max-h-[380px] overflow-y-auto pr-1">
              {demoAccounts.map((acc, idx) => {
                const Icon = acc.icon;
                const isSelected = email === acc.email;
                return (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => handleSelectDemo(acc.email)}
                    className={`w-full p-2.5 rounded border text-left flex items-center justify-between text-xs transition-colors ${
                      isSelected
                        ? 'bg-[#8F2635]/10 border-[#8F2635] text-[#8F2635]'
                        : 'bg-[#FFFFFF] border-[#E5E5E5] hover:bg-[#FFFFFF]/80 text-[#292929]'
                    }`}
                  >
                    <div className="flex items-center gap-2.5">
                      <div
                        className={`w-7 h-7 rounded flex items-center justify-center shrink-0 ${
                          isSelected ? 'bg-[#8F2635] text-white' : 'bg-[#F7F7F7] text-[#777777]'
                        }`}
                      >
                        <Icon className="w-4 h-4" />
                      </div>
                      <div>
                        <strong className="block text-xs leading-tight text-[#292929]">
                          {acc.role}
                        </strong>
                        <span className="text-xs text-[#777777] font-mono">
                          {acc.email}
                        </span>
                      </div>
                    </div>
                    <span className="text-[10px] font-medium text-[#8F2635]">
                      {isSelected ? 'Đang chọn' : 'Chọn'}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

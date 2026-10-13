import React, { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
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
} from 'lucide-react';
import { api, setToken, setCurrentUser } from '../services/api';

export const LoginPage: React.FC = () => {
  const navigate = useNavigate();
  const [email, setEmail] = useState('admin@huongviet.com');
  const [password, setPassword] = useState('Admin@123456');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const demoAccounts = [
    { role: 'Admin Quản Trị', email: 'admin@huongviet.com', icon: LayoutDashboard, desc: 'Toàn quyền hệ thống', target: '/admin' },
    { role: 'Quản Lý Nhà Hàng', email: 'quanly@huongviet.com', icon: Users, desc: 'Báo cáo & Giám sát', target: '/admin' },
    { role: 'Lễ Tân Tiếp Đón', email: 'letan@huongviet.com', icon: UserCheck, desc: 'Sơ đồ bàn & Đặt bàn', target: '/reception' },
    { role: 'Bồi Bàn Phục Vụ', email: 'phucvu@huongviet.com', icon: Users, desc: 'Mở bàn & Gọi món', target: '/waiter' },
    { role: 'Bếp Trưởng (KDS)', email: 'bep@huongviet.com', icon: ChefHat, desc: 'Màn hình chế biến', target: '/kitchen' },
    { role: 'Thu Ngân POS', email: 'thungan@huongviet.com', icon: Receipt, desc: 'Hóa đơn & Tính tiền', target: '/cashier' },
    { role: 'Quản Lý Kho', email: 'kho@huongviet.com', icon: Boxes, desc: 'Tồn kho & Thẻ kho', target: '/inventory' },
    { role: 'Khách Hàng', email: 'khachhang@gmail.com', icon: UtensilsCrossed, desc: 'Đặt bàn & Xem menu', target: '/reservation' },
  ];

  const handleSelectDemo = (accEmail: string) => {
    setEmail(accEmail);
    setPassword('Admin@123456');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    try {
      setLoading(true);
      const res = await api.login({ email, password });
      setToken(res.token);
      setCurrentUser(res.user);

      // Route according to role
      const role = res.user.role;
      if (role === 'SUPER_ADMIN' || role === 'MANAGER') navigate('/admin');
      else if (role === 'RECEPTIONIST') navigate('/reception');
      else if (role === 'WAITER') navigate('/waiter');
      else if (role === 'CHEF') navigate('/kitchen');
      else if (role === 'CASHIER') navigate('/cashier');
      else if (role === 'INVENTORY_MANAGER') navigate('/inventory');
      else navigate('/');
    } catch (err: any) {
      setErrorMsg(err.message || 'Email hoặc mật khẩu không chính xác');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-stone-100 py-12 px-4 sm:px-6 lg:px-8 flex items-center justify-center">
      <div className="max-w-4xl w-full">
        <div className="bg-white rounded-3xl p-6 sm:p-10 shadow-xl border border-stone-200 grid grid-cols-1 md:grid-cols-2 gap-10">
          {/* Left Column: Form */}
          <div>
            <div className="flex items-center gap-3 mb-6">
              <div className="w-12 h-12 rounded-2xl bg-gradient-to-tr from-brand-600 to-amber-500 flex items-center justify-center text-white shadow-md">
                <UtensilsCrossed className="w-6 h-6" />
              </div>
              <div>
                <h2 className="text-xl font-bold font-display text-stone-900 leading-tight">
                  HƯƠNG VIỆT POS
                </h2>
                <span className="text-xs text-brand-600 font-semibold tracking-wider uppercase">
                  Đăng Nhập Hệ Thống
                </span>
              </div>
            </div>

            {errorMsg && (
              <div className="mb-6 p-4 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-start gap-2.5">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" />
                <span>{errorMsg}</span>
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-stone-700 mb-1.5">
                  Email Đăng Nhập
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-stone-400 absolute left-3.5 top-3.5" />
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="w-full h-11 pl-10 pr-3 rounded-xl bg-stone-50 border border-stone-200 text-stone-900 text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-brand-500 font-medium"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-stone-700 mb-1.5">
                  Mật Khẩu
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-stone-400 absolute left-3.5 top-3.5" />
                  <input
                    type="password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="w-full h-11 pl-10 pr-3 rounded-xl bg-stone-50 border border-stone-200 text-stone-900 text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-brand-500 font-mono"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full h-12 bg-stone-900 hover:bg-brand-600 text-white rounded-xl text-xs sm:text-sm font-bold shadow-md transition-all flex items-center justify-center gap-2 mt-4"
              >
                {loading ? 'Đang Đăng Nhập...' : 'Đăng Nhập Ngay'}
                {!loading && <ArrowRight className="w-4 h-4" />}
              </button>
            </form>

            <div className="mt-6 pt-6 border-t border-stone-100 text-center text-xs text-stone-500">
              Chưa có tài khoản khách hàng?{' '}
              <Link to="/register" className="text-brand-600 font-bold hover:underline">
                Đăng ký thành viên
              </Link>
            </div>
          </div>

          {/* Right Column: 1-Click Demo Accounts */}
          <div className="bg-stone-50 p-6 rounded-2xl border border-stone-200/80">
            <span className="text-[11px] font-bold text-stone-500 uppercase tracking-wider block mb-2">
              Chế Độ Trải Nghiệm Nhanh
            </span>
            <h3 className="text-base font-bold text-stone-900 mb-1">
              Chọn 1-Click Tài Khoản Theo Vai Trò
            </h3>
            <p className="text-xs text-stone-500 mb-4">
              Mật khẩu mặc định cho toàn bộ tài khoản demo: <code className="bg-stone-200 px-1 py-0.5 rounded font-mono font-bold text-stone-800">Admin@123456</code>
            </p>

            <div className="space-y-2 max-h-[360px] overflow-y-auto pr-1">
              {demoAccounts.map((acc, idx) => {
                const Icon = acc.icon;
                const isSelected = email === acc.email;
                return (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => handleSelectDemo(acc.email)}
                    className={`w-full p-2.5 rounded-xl border text-left flex items-center justify-between text-xs transition-all ${
                      isSelected
                        ? 'bg-brand-50 border-brand-500 text-brand-900 shadow-sm'
                        : 'bg-white border-stone-200 hover:border-stone-300 text-stone-700'
                    }`}
                  >
                    <div className="flex items-center gap-2.5">
                      <div
                        className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${
                          isSelected ? 'bg-brand-600 text-white' : 'bg-stone-100 text-stone-600'
                        }`}
                      >
                        <Icon className="w-3.5 h-3.5" />
                      </div>
                      <div>
                        <strong className="block leading-tight text-stone-900">
                          {acc.role}
                        </strong>
                        <span className="text-[10px] text-stone-400 font-mono">
                          {acc.email}
                        </span>
                      </div>
                    </div>
                    <span className="text-[10px] font-bold text-brand-600">
                      {isSelected ? 'Đang Chọn' : 'Chọn'}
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

import React, { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { UtensilsCrossed, Lock, Mail, User, Phone, ArrowRight, AlertCircle } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useDocumentTitle } from '../hooks/useDocumentTitle';
import { SYSTEM_SHORT_NAME } from '../utils/pageTitle';

export const RegisterPage: React.FC = () => {
  useDocumentTitle(
    `Đăng ký thành viên | ${SYSTEM_SHORT_NAME}`,
    'Đăng ký tài khoản thành viên nhà hàng Hương Việt để tích điểm thưởng.'
  );

  const navigate = useNavigate();
  const { register } = useAuth();
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    try {
      setLoading(true);
      await register({ fullName, email, phone, password });
      navigate('/');
    } catch (err: any) {
      setErrorMsg(err.message || 'Lỗi khi đăng ký tài khoản');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F7F7F7] text-[#292929] py-12 px-4 sm:px-6 lg:px-8 flex items-center justify-center">
      <div className="max-w-md w-full bg-[#FFFFFF] rounded border border-[#E5E5E5] p-6 shadow-none">
        <div className="text-center mb-6">
          <div className="w-10 h-10 rounded bg-[#8F2635]/10 text-[#8F2635] flex items-center justify-center mx-auto mb-2">
            <UtensilsCrossed className="w-5 h-5" />
          </div>
          <h2 className="text-lg font-semibold text-[#292929]">
            Đăng Ký Thành Viên
          </h2>
          <p className="text-xs text-[#777777] mt-0.5">
            Trở thành khách hàng thân thiết để tích điểm và nhận ưu đãi khi dùng bữa.
          </p>
        </div>

        {errorMsg && (
          <div className="mb-4 p-3 rounded bg-[#C73535]/10 border border-[#C73535]/30 text-[#C73535] text-xs flex items-start gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{errorMsg}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-3 text-xs">
          <div>
            <label className="block text-[11px] font-medium text-[#777777] uppercase mb-1">
              Họ và Tên *
            </label>
            <div className="relative">
              <User className="w-3.5 h-3.5 text-[#777777] absolute left-3 top-2.5" />
              <input
                type="text"
                required
                placeholder="Nguyễn Văn A"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="w-full h-8 pl-8 pr-3 rounded bg-[#F7F7F7] border border-[#E5E5E5] text-[#292929] text-xs focus:outline-none focus:border-[#8F2635]"
              />
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-medium text-[#777777] uppercase mb-1">
              Số Điện Thoại *
            </label>
            <div className="relative">
              <Phone className="w-3.5 h-3.5 text-[#777777] absolute left-3 top-2.5" />
              <input
                type="tel"
                required
                placeholder="0901234567"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="w-full h-8 pl-8 pr-3 rounded bg-[#F7F7F7] border border-[#E5E5E5] text-[#292929] text-xs focus:outline-none focus:border-[#8F2635]"
              />
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-medium text-[#777777] uppercase mb-1">
              Email *
            </label>
            <div className="relative">
              <Mail className="w-3.5 h-3.5 text-[#777777] absolute left-3 top-2.5" />
              <input
                type="email"
                required
                placeholder="email@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full h-8 pl-8 pr-3 rounded bg-[#F7F7F7] border border-[#E5E5E5] text-[#292929] text-xs focus:outline-none focus:border-[#8F2635]"
              />
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-medium text-[#777777] uppercase mb-1">
              Mật Khẩu *
            </label>
            <div className="relative">
              <Lock className="w-3.5 h-3.5 text-[#777777] absolute left-3 top-2.5" />
              <input
                type="password"
                required
                placeholder="Tối thiểu 6 ký tự"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full h-8 pl-8 pr-3 rounded bg-[#F7F7F7] border border-[#E5E5E5] text-[#292929] text-xs focus:outline-none focus:border-[#8F2635]"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full h-8 bg-[#8F2635] hover:bg-[#781f2c] text-white rounded text-xs font-medium transition-colors flex items-center justify-center gap-1.5 mt-2"
          >
            {loading ? 'Đang tạo tài khoản...' : 'Đăng Ký Thành Viên'}
            {!loading && <ArrowRight className="w-3.5 h-3.5" />}
          </button>
        </form>

        <div className="mt-4 pt-3 border-t border-[#E5E5E5] text-center text-xs text-[#777777]">
          Đã có tài khoản?{' '}
          <Link to="/login" className="text-[#8F2635] font-medium hover:underline">
            Đăng nhập ngay
          </Link>
        </div>
      </div>
    </div>
  );
};

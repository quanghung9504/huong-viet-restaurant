import React, { useState, useEffect } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import {
  UtensilsCrossed,
  Lock,
  Mail,
  User,
  Phone,
  ArrowRight,
  AlertCircle,
  ShieldCheck,
  CheckCircle2,
  Send,
  KeyRound,
  Eye,
  EyeOff,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { api } from '../services/api';
import { useDocumentTitle } from '../hooks/useDocumentTitle';
import { SYSTEM_SHORT_NAME } from '../utils/pageTitle';

type VerificationChannel = 'EMAIL' | 'PHONE';

const normalizePhoneClient = (raw: string) => {
  const cleaned = raw.replace(/\s+/g, '').trim();
  return cleaned.startsWith('+84') ? `0${cleaned.slice(3)}` : cleaned;
};

const REG_OTP_STORAGE_KEY = 'hv_reg_otp_state';

export const RegisterPage: React.FC = () => {
  useDocumentTitle(
    `Đăng ký thành viên | ${SYSTEM_SHORT_NAME}`,
    'Đăng ký tài khoản thành viên nhà hàng Hương Việt với xác thực Email hoặc Số điện thoại.'
  );

  const navigate = useNavigate();
  const { register } = useAuth();
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  // OTP Verification state
  const [channel, setChannel] = useState<VerificationChannel>('EMAIL');
  const [challengeToken, setChallengeToken] = useState('');
  const [challengeTarget, setChallengeTarget] = useState('');
  const [otpInput, setOtpInput] = useState('');
  const [sandboxOtp, setSandboxOtp] = useState<string | null>(null);
  const [maskedTarget, setMaskedTarget] = useState('');
  const [countdown, setCountdown] = useState(0);
  const [sendingOtp, setSendingOtp] = useState(false);
  const [verifyingOtp, setVerifyingOtp] = useState(false);
  const [verificationToken, setVerificationToken] = useState('');
  const [verifiedInfo, setVerifiedInfo] = useState<{
    channel: VerificationChannel;
    target: string;
  } | null>(null);

  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [statusMsg, setStatusMsg] = useState('');

  // Khôi phục trạng thái OTP nếu trình duyệt trên điện thoại reload khi người dùng mở Gmail lấy mã
  useEffect(() => {
    try {
      const savedRaw = sessionStorage.getItem(REG_OTP_STORAGE_KEY);
      if (!savedRaw) return;
      const saved = JSON.parse(savedRaw);
      if (saved && saved.expiresAt && Number(saved.expiresAt) > Date.now()) {
        if (saved.channel === 'EMAIL' || saved.channel === 'PHONE') setChannel(saved.channel);
        if (saved.email) setEmail(saved.email);
        if (saved.phone) setPhone(saved.phone);
        if (saved.fullName) setFullName(saved.fullName);
        if (saved.challengeToken) setChallengeToken(saved.challengeToken);
        if (saved.challengeTarget) setChallengeTarget(saved.challengeTarget);
        if (saved.maskedTarget) setMaskedTarget(saved.maskedTarget);
        if (saved.verificationToken) setVerificationToken(saved.verificationToken);
        if (saved.verifiedInfo) setVerifiedInfo(saved.verifiedInfo);
      } else {
        sessionStorage.removeItem(REG_OTP_STORAGE_KEY);
      }
    } catch {
      sessionStorage.removeItem(REG_OTP_STORAGE_KEY);
    }
  }, []);

  useEffect(() => {
    if (!challengeToken && !verificationToken) return;
    try {
      sessionStorage.setItem(
        REG_OTP_STORAGE_KEY,
        JSON.stringify({
          channel,
          email,
          phone,
          fullName,
          challengeToken,
          challengeTarget,
          maskedTarget,
          verificationToken,
          verifiedInfo,
          expiresAt: Date.now() + 10 * 60 * 1000,
        })
      );
    } catch {
      // Ignore storage quota errors
    }
  }, [channel, email, phone, fullName, challengeToken, challengeTarget, maskedTarget, verificationToken, verifiedInfo]);

  useEffect(() => {
    if (countdown <= 0) return;
    const timer = setInterval(() => {
      setCountdown((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => clearInterval(timer);
  }, [countdown]);

  const currentChannelTarget =
    channel === 'EMAIL' ? email.trim().toLowerCase() : normalizePhoneClient(phone);

  const resetVerificationIfTargetChanged = (
    changedChannel: VerificationChannel,
    nextNormalizedValue: string
  ) => {
    if (verifiedInfo && verifiedInfo.channel === changedChannel && verifiedInfo.target !== nextNormalizedValue) {
      setVerificationToken('');
      setVerifiedInfo(null);
      setChallengeToken('');
      setChallengeTarget('');
      setOtpInput('');
      setSandboxOtp(null);
      setStatusMsg('');
    } else if (challengeToken && channel === changedChannel && challengeTarget && challengeTarget !== nextNormalizedValue) {
      setChallengeToken('');
      setChallengeTarget('');
      setOtpInput('');
      setSandboxOtp(null);
    }
  };

  const handleChannelChange = (nextChannel: VerificationChannel) => {
    if (nextChannel === channel) return;
    setChannel(nextChannel);
    setErrorMsg('');
    setStatusMsg('');
    setChallengeToken('');
    setChallengeTarget('');
    setOtpInput('');
    setSandboxOtp(null);
    // Nếu đổi kênh và chưa xác thực kênh mới thì reset verifiedToken
    if (verifiedInfo && verifiedInfo.channel !== nextChannel) {
      setVerificationToken('');
      setVerifiedInfo(null);
    }
  };

  const handleSendOtp = async () => {
    setErrorMsg('');
    setStatusMsg('');
    const target = channel === 'EMAIL' ? email.trim() : phone.trim();
    const normalized = channel === 'EMAIL' ? target.toLowerCase() : normalizePhoneClient(target);

    if (!target) {
      setErrorMsg(
        channel === 'EMAIL'
          ? 'Vui lòng nhập Email trước khi gửi mã xác thực.'
          : 'Vui lòng nhập Số điện thoại trước khi gửi mã xác thực.'
      );
      return;
    }

    try {
      setSendingOtp(true);
      const res = await api.sendRegistrationCode({ channel, target });
      setChallengeToken(res.challengeToken);
      setChallengeTarget(normalized);
      setMaskedTarget(res.maskedTarget || target);
      setCountdown(res.resendCooldownSeconds || 30);
      setSandboxOtp(res.sandboxOtp || null);
      setOtpInput('');
      setVerificationToken('');
      setVerifiedInfo(null);
      setStatusMsg(
        res.deliveryMode === 'SANDBOX'
          ? `Đã tạo mã OTP xác thực cho ${res.maskedTarget}.`
          : `Mã OTP 6 số đã được gửi tới ${res.maskedTarget} (hiệu lực 5 phút). Vui lòng nhập mã vào ô OTP bên dưới.`
      );
    } catch (err: any) {
      setErrorMsg(err.message || 'Không thể gửi mã xác thực OTP');
    } finally {
      setSendingOtp(false);
    }
  };

  const handleVerifyOtp = async () => {
    setErrorMsg('');
    setStatusMsg('');
    if (!challengeToken) {
      setErrorMsg('Vui lòng nhấn "Gửi mã OTP" trước.');
      return;
    }
    if (!/^\d{6}$/.test(otpInput.trim())) {
      setErrorMsg('Mã OTP phải gồm đúng 6 chữ số.');
      return;
    }

    try {
      setVerifyingOtp(true);
      const res = await api.verifyRegistrationCode({
        challengeToken,
        otp: otpInput.trim(),
      });
      setVerificationToken(res.verificationToken);
      setVerifiedInfo({
        channel: res.verifiedChannel,
        target: res.verifiedTarget,
      });
      setSandboxOtp(null);
      setChallengeToken('');
      setChallengeTarget('');
      setStatusMsg(
        `Đã xác thực ${res.verifiedChannel === 'EMAIL' ? 'Email' : 'Số điện thoại'} (${res.verifiedTarget}) thành công!`
      );
    } catch (err: any) {
      setErrorMsg(err.message || 'Mã OTP không chính xác');
    } finally {
      setVerifyingOtp(false);
    }
  };

  const isTargetCurrentlyVerified = Boolean(
    verificationToken &&
      verifiedInfo &&
      verifiedInfo.channel === channel &&
      verifiedInfo.target === currentChannelTarget
  );

  const canCompleteRegistration =
    isTargetCurrentlyVerified || (Boolean(challengeToken) && /^\d{6}$/.test(otpInput.trim()));

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    let activeVerificationToken = isTargetCurrentlyVerified ? verificationToken : '';

    // Nếu khách đã nhập đủ 6 số OTP mà bấm thẳng "Hoàn tất đăng ký" thì tự xác nhận OTP trước rồi đăng ký luôn
    if (!activeVerificationToken && challengeToken && /^\d{6}$/.test(otpInput.trim())) {
      try {
        setLoading(true);
        const verified = await api.verifyRegistrationCode({
          challengeToken,
          otp: otpInput.trim(),
        });
        activeVerificationToken = verified.verificationToken;
        setVerificationToken(verified.verificationToken);
        setVerifiedInfo({
          channel: verified.verifiedChannel,
          target: verified.verifiedTarget,
        });
        setChallengeToken('');
        setChallengeTarget('');
      } catch (err: any) {
        setErrorMsg(err.message || 'Mã OTP không chính xác hoặc đã hết hạn');
        setLoading(false);
        return;
      }
    }

    if (!activeVerificationToken) {
      setErrorMsg('Bạn bắt buộc phải gửi và nhập đúng mã OTP 6 số để xác thực Email hoặc Số điện thoại trước khi đăng ký.');
      return;
    }

    try {
      setLoading(true);
      await register({
        fullName: fullName.trim(),
        email: email.trim(),
        phone: phone.trim(),
        password,
        verificationToken: activeVerificationToken,
      });
      sessionStorage.removeItem(REG_OTP_STORAGE_KEY);
      navigate('/customer');
    } catch (err: any) {
      setErrorMsg(err.message || 'Lỗi khi đăng ký tài khoản');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-[calc(100vh-8rem)] bg-[#F7F7F7] text-[#292929] py-8 px-4 sm:px-6 lg:px-8 flex items-center justify-center">
      <div className="max-w-lg w-full bg-white rounded-lg border border-[#E5E5E5] p-6 sm:p-7 shadow-sm animate-page-enter">
        <div className="text-center mb-5">
          <div className="w-11 h-11 rounded-lg bg-[#8F2635]/10 text-[#8F2635] flex items-center justify-center mx-auto mb-2.5">
            <UtensilsCrossed className="w-5 h-5" />
          </div>
          <h1 className="text-[22px] font-semibold text-[#292929]">
            Đăng ký thành viên Hương Việt
          </h1>
          <p className="text-xs text-[#777777] mt-1">
            Yêu cầu xác thực Email hoặc Số điện thoại bằng mã OTP để bảo vệ tài khoản.
          </p>
        </div>

        {errorMsg && (
          <div className="mb-4 p-3 rounded-md bg-red-50 border border-red-200 text-red-700 text-xs flex items-start gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{errorMsg}</span>
          </div>
        )}

        {statusMsg && !errorMsg && (
          <div className="mb-4 p-3 rounded-md bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs flex items-start gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-600" />
            <span>{statusMsg}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-3.5 text-sm">
          <div>
            <label className="block text-xs font-medium text-[#292929] mb-1">
              Họ và Tên *
            </label>
            <div className="relative">
              <User className="w-4 h-4 text-[#777777] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                required
                minLength={2}
                maxLength={100}
                placeholder="Nguyễn Văn A"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="w-full h-10 pl-9 pr-3 rounded-md bg-white border border-[#E5E5E5] text-[#292929] text-sm focus:outline-none focus:border-[#8F2635]"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-[#292929] mb-1">
                Số Điện Thoại *
              </label>
              <div className="relative">
                <Phone className="w-4 h-4 text-[#777777] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="tel"
                  required
                  placeholder="0901234567"
                  value={phone}
                  onChange={(e) => {
                    const nextVal = e.target.value;
                    setPhone(nextVal);
                    resetVerificationIfTargetChanged('PHONE', normalizePhoneClient(nextVal));
                  }}
                  className="w-full h-10 pl-9 pr-3 rounded-md bg-white border border-[#E5E5E5] text-[#292929] text-sm focus:outline-none focus:border-[#8F2635]"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#292929] mb-1">
                Email *
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-[#777777] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="email"
                  required
                  placeholder="email@example.com"
                  value={email}
                  onChange={(e) => {
                    const nextVal = e.target.value;
                    setEmail(nextVal);
                    resetVerificationIfTargetChanged('EMAIL', nextVal.trim().toLowerCase());
                  }}
                  className="w-full h-10 pl-9 pr-3 rounded-md bg-white border border-[#E5E5E5] text-[#292929] text-sm focus:outline-none focus:border-[#8F2635]"
                />
              </div>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#292929] mb-1">
              Mật Khẩu *
            </label>
            <div className="relative">
              <Lock className="w-4 h-4 text-[#777777] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type={showPassword ? 'text' : 'password'}
                required
                minLength={6}
                placeholder="Tối thiểu 6 ký tự"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full h-10 pl-9 pr-10 rounded-md bg-white border border-[#E5E5E5] text-[#292929] text-sm focus:outline-none focus:border-[#8F2635]"
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#777777] hover:text-[#292929] p-1"
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          {/* Kênh & Xác thực OTP bắt buộc */}
          <div className="rounded-lg border border-[#E5E5E5] bg-[#F7F7F7] p-3.5 space-y-3">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-[#263B35]">
                <ShieldCheck className="w-4 h-4 text-[#8F2635]" />
                <span>Xác thực danh tính (Email hoặc SĐT) *</span>
              </div>
              {isTargetCurrentlyVerified && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-700 text-[11px] font-medium">
                  <CheckCircle2 className="w-3 h-3" />
                  Đã xác thực
                </span>
              )}
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => handleChannelChange('EMAIL')}
                className={`h-9 px-3 rounded-md text-xs font-medium border flex items-center justify-center gap-1.5 transition-colors ${
                  channel === 'EMAIL'
                    ? 'bg-[#263B35] text-white border-[#263B35]'
                    : 'bg-white text-[#292929] border-[#E5E5E5] hover:bg-gray-50'
                }`}
              >
                <Mail className="w-3.5 h-3.5" />
                Xác thực qua Email
              </button>
              <button
                type="button"
                onClick={() => handleChannelChange('PHONE')}
                className={`h-9 px-3 rounded-md text-xs font-medium border flex items-center justify-center gap-1.5 transition-colors ${
                  channel === 'PHONE'
                    ? 'bg-[#263B35] text-white border-[#263B35]'
                    : 'bg-white text-[#292929] border-[#E5E5E5] hover:bg-gray-50'
                }`}
              >
                <Phone className="w-3.5 h-3.5" />
                Xác thực qua SĐT
              </button>
            </div>

            {!isTargetCurrentlyVerified ? (
              <>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs text-[#777777] truncate">
                    Đích nhận OTP:{' '}
                    <strong className="text-[#292929]">
                      {(channel === 'EMAIL' ? email.trim() : phone.trim()) || '(Chưa nhập)'}
                    </strong>
                  </span>
                  <button
                    type="button"
                    disabled={sendingOtp || countdown > 0}
                    onClick={handleSendOtp}
                    className="btn-rms-secondary shrink-0 h-8 px-3 rounded-md text-xs font-medium inline-flex items-center gap-1.5 disabled:opacity-50"
                  >
                    <Send className="w-3.5 h-3.5" />
                    {sendingOtp
                      ? 'Đang gửi...'
                      : countdown > 0
                      ? `Gửi lại (${countdown}s)`
                      : challengeToken
                      ? 'Gửi lại OTP'
                      : 'Gửi mã OTP'}
                  </button>
                </div>

                {sandboxOtp && (
                  <div className="p-2.5 rounded-md bg-amber-50 border border-amber-200 text-amber-900 text-xs flex items-center justify-between gap-2">
                    <span>
                      Mã OTP xác thực cho{' '}
                      <strong>{maskedTarget}</strong>:{' '}
                      <strong className="font-mono text-sm text-[#8F2635]">{sandboxOtp}</strong>
                    </span>
                    <button
                      type="button"
                      onClick={() => setOtpInput(sandboxOtp)}
                      className="shrink-0 px-2 py-1 rounded bg-white border border-amber-300 text-[11px] font-medium hover:bg-amber-100"
                    >
                      Điền nhanh
                    </button>
                  </div>
                )}

                <div className="space-y-2">
                  <div className="flex items-center gap-2">
                    <div className="relative flex-1">
                      <KeyRound className="w-4 h-4 text-[#777777] absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        inputMode="numeric"
                        maxLength={6}
                        disabled={!challengeToken}
                        placeholder={
                          challengeToken
                            ? 'Nhập 6 số OTP từ email/SMS'
                            : 'Bấm "Gửi mã OTP" để nhận mã rồi nhập tại đây'
                        }
                        value={otpInput}
                        onChange={(e) => setOtpInput(e.target.value.replace(/\D/g, '').slice(0, 6))}
                        className="w-full h-9 pl-9 pr-3 rounded-md bg-white border border-[#E5E5E5] text-[#292929] font-mono tracking-widest text-sm focus:outline-none focus:border-[#8F2635] disabled:bg-stone-100 disabled:text-[#777777] disabled:tracking-normal disabled:font-sans disabled:text-xs"
                      />
                    </div>
                    <button
                      type="button"
                      disabled={!challengeToken || verifyingOtp || otpInput.trim().length !== 6}
                      onClick={handleVerifyOtp}
                      className="h-9 px-3.5 rounded-md bg-[#263B35] hover:bg-[#1B2A26] text-white text-xs font-medium transition-colors disabled:opacity-50"
                    >
                      {verifyingOtp ? 'Đang kiểm tra...' : 'Xác nhận OTP'}
                    </button>
                  </div>
                  {challengeToken && (
                    <p className="text-[11px] text-[#777777]">
                      Nhập 6 số OTP vừa nhận và bấm <strong>Xác nhận OTP</strong> (hoặc bấm trực tiếp nút đăng ký bên dưới).
                    </p>
                  )}
                </div>
              </>
            ) : (
              <div className="p-2.5 rounded-md bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs flex items-center justify-between gap-2">
                <span>
                  Đã xác thực{' '}
                  <strong>{verifiedInfo?.channel === 'EMAIL' ? 'Email' : 'SĐT'}</strong>:{' '}
                  <span className="font-mono font-semibold">{verifiedInfo?.target}</span>
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setVerificationToken('');
                    setVerifiedInfo(null);
                    setChallengeToken('');
                    setChallengeTarget('');
                    setStatusMsg('');
                    sessionStorage.removeItem(REG_OTP_STORAGE_KEY);
                  }}
                  className="text-[11px] underline text-emerald-700 hover:text-emerald-900"
                >
                  Xác thực lại
                </button>
              </div>
            )}
          </div>

          <button
            type="submit"
            disabled={loading || !canCompleteRegistration}
            className="w-full h-10 btn-rms-primary rounded-md text-sm font-medium flex items-center justify-center gap-2 mt-2 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {loading
              ? 'Đang tạo tài khoản...'
              : isTargetCurrentlyVerified
              ? 'Hoàn tất đăng ký thành viên'
              : canCompleteRegistration
              ? 'Xác thực OTP & Hoàn tất đăng ký'
              : 'Vui lòng gửi và nhập OTP 6 số trước khi đăng ký'}
            {!loading && <ArrowRight className="w-4 h-4" />}
          </button>
        </form>

        <div className="mt-5 pt-4 border-t border-[#E5E5E5] text-center text-xs text-[#777777]">
          Đã có tài khoản?{' '}
          <Link to="/login" className="text-[#8F2635] font-medium hover:underline">
            Đăng nhập ngay
          </Link>
        </div>
      </div>
    </div>
  );
};

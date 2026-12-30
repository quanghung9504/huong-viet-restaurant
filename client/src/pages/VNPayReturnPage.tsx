import React, { useEffect, useState, useCallback } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { CheckCircle2, Clock, XCircle, AlertTriangle, RefreshCw, ArrowLeft } from 'lucide-react';
import { api } from '../services/api';
import { useAuth } from '../context/AuthContext';

type ReturnStatus = 'LOADING' | 'PAID' | 'PENDING' | 'FAILED' | 'INVALID';

interface VNPayReturnResult {
  valid: boolean;
  status: 'PAID' | 'PENDING' | 'FAILED' | 'INVALID';
  message: string;
  invoiceNumber: string | null;
  transactionCode: string | null;
  amount: number | null;
  gatewayMode?: 'sandbox' | 'production';
  isSandbox?: boolean;
  gatewayNotice?: string | null;
}

const formatVND = (amount: number | null | undefined) => {
  if (amount === null || amount === undefined || Number.isNaN(amount)) return '—';
  return `${new Intl.NumberFormat('vi-VN').format(amount)} ₫`;
};

export const VNPayReturnPage: React.FC = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const { user } = useAuth();

  const [status, setStatus] = useState<ReturnStatus>('LOADING');
  const [result, setResult] = useState<VNPayReturnResult | null>(null);
  const [gatewayStatus, setGatewayStatus] = useState<{
    configured: boolean;
    mode: string;
    isSandbox: boolean;
    displayNotice: string | null;
  } | null>(null);
  const [isRefreshing, setIsRefreshing] = useState(false);

  const checkResult = useCallback(async () => {
    api
      .getVNPayGatewayStatus()
      .then((gw) => setGatewayStatus(gw))
      .catch(() => setGatewayStatus(null));

    if (!location.search) {
      setStatus('INVALID');
      setResult({
        valid: false,
        status: 'INVALID',
        message: 'Giao dịch không hợp lệ',
        invoiceNumber: null,
        transactionCode: null,
        amount: null,
      });
      return;
    }

    setIsRefreshing(true);
    try {
      let data = await api.verifyVNPayReturn(location.search);

      // Trên localhost, server VNPay không thể gọi IPN webhook từ internet về 127.0.0.1.
      // Nếu giao dịch hợp lệ chữ ký nhưng vẫn PENDING, gửi chính chuỗi đã ký HMAC-SHA512 từ VNPay tới endpoint IPN để đối soát hoàn tất.
      const isLocalhost =
        typeof window !== 'undefined' &&
        (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1');
      const allowSandboxClientSync = import.meta.env.VITE_VNPAY_AUTO_IPN_SYNC === 'true';

      if ((isLocalhost || allowSandboxClientSync) && data?.valid && data?.status === 'PENDING') {
        try {
          await api.syncLocalVNPayIPN(location.search);
          data = await api.verifyVNPayReturn(location.search);
        } catch {
          // Giữ nguyên trạng thái PENDING đọc từ DB nếu đồng bộ IPN cục bộ không thành công
        }
      }

      setResult(data);
      setStatus(data.status || 'INVALID');
    } catch {
      setStatus('INVALID');
      setResult({
        valid: false,
        status: 'INVALID',
        message: 'Giao dịch không hợp lệ',
        invoiceNumber: null,
        transactionCode: null,
        amount: null,
      });
    } finally {
      setIsRefreshing(false);
    }
  }, [location.search]);

  useEffect(() => {
    checkResult();
  }, [checkResult]);

  const handleBack = () => {
    if (user?.role === 'CUSTOMER') {
      navigate('/customer');
    } else {
      navigate('/cashier');
    }
  };

  const statusConfig: Record<
    Exclude<ReturnStatus, 'LOADING'>,
    { title: string; badge: string; icon: React.ReactNode; badgeClass: string }
  > = {
    PAID: {
      title: 'Thanh toán thành công',
      badge: 'Đã thanh toán',
      icon: <CheckCircle2 className="w-12 h-12 text-emerald-700" />,
      badgeClass: 'bg-emerald-50 text-emerald-800 border-emerald-200',
    },
    PENDING: {
      title: 'Đang chờ xác nhận',
      badge: 'Chờ xác nhận',
      icon: <Clock className="w-12 h-12 text-amber-700" />,
      badgeClass: 'bg-amber-50 text-amber-800 border-amber-200',
    },
    FAILED: {
      title: 'Thanh toán thất bại',
      badge: 'Thất bại',
      icon: <XCircle className="w-12 h-12 text-[#8F2635]" />,
      badgeClass: 'bg-red-50 text-[#8F2635] border-red-200',
    },
    INVALID: {
      title: 'Giao dịch không hợp lệ',
      badge: 'Không hợp lệ',
      icon: <AlertTriangle className="w-12 h-12 text-[#8F2635]" />,
      badgeClass: 'bg-red-50 text-[#8F2635] border-red-200',
    },
  };

  const activeConfig = status !== 'LOADING' ? statusConfig[status] : null;
  const isSandboxNoticeVisible = Boolean(
    result?.isSandbox === true || (result?.isSandbox === undefined && gatewayStatus?.isSandbox === true)
  );
  const sandboxNoticeText =
    result?.gatewayNotice ||
    gatewayStatus?.displayNotice ||
    'CHẾ ĐỘ THANH TOÁN THỬ NGHIỆM – KHÔNG PHẢI GIAO DỊCH TIỀN THẬT';

  return (
    <div className="min-h-[calc(100vh-4rem)] bg-[#F5F5F5] flex items-center justify-center p-4 sm:p-6">
      <div className="w-full max-w-lg bg-[#FFFFFF] border border-[#E5E5E5] rounded-xl shadow-sm p-6 sm:p-8">
        {status === 'LOADING' ? (
          <div className="flex flex-col items-center py-8 gap-4">
            <RefreshCw className="w-10 h-10 text-[#8F2635] animate-spin" />
            <h1 className="text-lg font-semibold text-[#292929]">Đang kiểm tra kết quả thanh toán</h1>
          </div>
        ) : (
          <>
            {isSandboxNoticeVisible && (
              <div className="mb-5 p-3 rounded-lg border border-amber-300 bg-amber-50 text-amber-900 text-xs text-center space-y-1">
                <div className="font-bold flex items-center justify-center gap-1.5">
                  <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0" />
                  <span>{sandboxNoticeText}</span>
                </div>
                <div className="text-amber-800">
                  Giao dịch Sandbox chỉ dùng để thử nghiệm, không ghi nhận vào doanh thu thật.
                </div>
              </div>
            )}

            <div className="flex flex-col items-center text-center pb-6 border-b border-[#E5E5E5]">
              <div className="mb-4">{activeConfig?.icon}</div>
              <h1 className="text-xl font-semibold text-[#292929]">{activeConfig?.title}</h1>
            </div>

            <div className="py-5 space-y-3.5 text-sm">
              <div className="flex items-center justify-between gap-4">
                <span className="text-neutral-500">Mã hóa đơn</span>
                <span className="font-medium text-[#292929]">{result?.invoiceNumber || '—'}</span>
              </div>
              <div className="flex items-center justify-between gap-4">
                <span className="text-neutral-500">Mã giao dịch</span>
                <span className="font-medium text-[#292929]">{result?.transactionCode || '—'}</span>
              </div>
              <div className="flex items-center justify-between gap-4">
                <span className="text-neutral-500">Số tiền</span>
                <span className="font-semibold text-[#292929]">{formatVND(result?.amount)}</span>
              </div>
              <div className="flex items-center justify-between gap-4">
                <span className="text-neutral-500">Trạng thái</span>
                <span
                  className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium border ${activeConfig?.badgeClass}`}
                >
                  {activeConfig?.badge}
                </span>
              </div>
            </div>

            <div className="pt-5 border-t border-[#E5E5E5] flex flex-col sm:flex-row gap-3">
              {status === 'PENDING' && (
                <button
                  type="button"
                  onClick={checkResult}
                  disabled={isRefreshing}
                  className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg border border-[#E5E5E5] bg-[#FFFFFF] text-[#292929] text-sm font-medium hover:bg-[#F5F5F5] disabled:opacity-60 transition-colors"
                >
                  <RefreshCw className={`w-4 h-4 ${isRefreshing ? 'animate-spin' : ''}`} />
                  Kiểm tra lại
                </button>
              )}
              <button
                type="button"
                onClick={handleBack}
                className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-[#8F2635] text-white text-sm font-medium hover:bg-[#7A1F2C] transition-colors"
              >
                <ArrowLeft className="w-4 h-4" />
                Quay lại trang hóa đơn
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
};

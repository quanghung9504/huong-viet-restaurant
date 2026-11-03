import React, { useState, useEffect } from 'react';
import { api } from '../services/api';
import { useDocumentTitle } from '../hooks/useDocumentTitle';
import { SYSTEM_SHORT_NAME } from '../utils/pageTitle';
import { Tag, Sparkles, Percent, DollarSign, Calendar, CheckCircle2, AlertCircle, RefreshCw, Ticket } from 'lucide-react';

export const PromotionsPage: React.FC = () => {
  useDocumentTitle(
    `Quản lý khuyến mãi | ${SYSTEM_SHORT_NAME}`,
    'Quản lý danh sách voucher, chương trình ưu đãi và mã giảm giá toàn hệ thống.'
  );

  const [vouchers, setVouchers] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [testCode, setTestCode] = useState('');
  const [testOrderValue, setTestOrderValue] = useState('500000');
  const [testResult, setTestResult] = useState<any | null>(null);
  const [testLoading, setTestLoading] = useState(false);

  const loadVouchers = async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await api.getVouchers();
      setVouchers(data || []);
    } catch (err: any) {
      setError(err.message || 'Không thể tải danh sách ưu đãi');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadVouchers();
  }, []);

  const handleTestVoucher = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!testCode.trim()) return;

    setTestLoading(true);
    setTestResult(null);
    try {
      const res = await api.validateVoucher(testCode.trim(), Number(testOrderValue) || 0);
      setTestResult({ success: true, ...res });
    } catch (err: any) {
      setTestResult({ success: false, message: err.message || 'Mã ưu đãi không hợp lệ' });
    } finally {
      setTestLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-stone-100 py-8 px-4 sm:px-6 lg:px-8">
      <div className="max-w-7xl mx-auto space-y-8">
        {/* Header */}
        <div className="bg-white p-6 rounded-3xl border border-stone-200 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <span className="text-xs font-bold text-amber-600 uppercase tracking-widest block">
                Phân Hệ Quản Trị Khuyến Mãi
              </span>
              <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase bg-amber-50 text-amber-700 border border-amber-200">
                Chính Sách & Voucher
              </span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-bold font-display text-stone-900">
              Quản Lý Khuyến Mãi & Voucher Giảm Giá
            </h1>
          </div>

          <button
            onClick={loadVouchers}
            disabled={loading}
            className="px-4 py-2.5 bg-stone-900 hover:bg-stone-800 text-white rounded-xl text-xs font-bold shadow-sm transition-all flex items-center gap-1.5 self-start sm:self-auto"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            Làm Mới
          </button>
        </div>

        {/* Content Layout */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          {/* Danh Sách Vouchers */}
          <div className="lg:col-span-2 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-stone-900 flex items-center gap-2">
                <Ticket className="w-5 h-5 text-brand-600" />
                Voucher Đang Áp Dụng ({vouchers.length})
              </h2>
            </div>

            {loading ? (
              <div className="bg-white rounded-2xl p-12 text-center border border-stone-200 animate-pulse text-stone-400 font-medium">
                Đang nạp danh sách voucher từ hệ thống...
              </div>
            ) : error ? (
              <div className="bg-red-50 border border-red-200 text-red-700 p-6 rounded-2xl flex items-center gap-3">
                <AlertCircle className="w-5 h-5 flex-shrink-0" />
                <span>{error}</span>
              </div>
            ) : vouchers.length === 0 ? (
              <div className="bg-white rounded-2xl p-12 text-center border border-stone-200 text-stone-500">
                Chưa có mã khuyến mãi nào đang kích hoạt.
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {vouchers.map((v) => (
                  <div
                    key={v.id || v.code}
                    className="bg-white rounded-2xl p-5 border border-stone-200 shadow-sm hover:border-amber-400 hover:shadow-md transition-all relative overflow-hidden group"
                  >
                    <div className="absolute top-0 right-0 bg-gradient-to-l from-amber-500 to-brand-500 text-white text-[10px] font-extrabold px-3 py-1 rounded-bl-xl tracking-wider uppercase">
                      {v.discountPercent ? `Giảm ${v.discountPercent}%` : `Giảm ${Number(v.discountAmount).toLocaleString('vi-VN')}đ`}
                    </div>

                    <div className="flex items-center gap-3 mb-3">
                      <div className="w-10 h-10 rounded-xl bg-amber-50 border border-amber-200 text-amber-600 flex items-center justify-center font-bold">
                        <Tag className="w-5 h-5" />
                      </div>
                      <div>
                        <span className="text-base font-extrabold font-mono text-stone-900 tracking-wider">
                          {v.code}
                        </span>
                        <span className="block text-xs text-stone-500 font-medium">{v.description}</span>
                      </div>
                    </div>

                    <div className="space-y-1.5 text-xs text-stone-600 pt-3 border-t border-stone-100">
                      <div className="flex justify-between">
                        <span>Đơn tối thiểu:</span>
                        <span className="font-semibold text-stone-900">
                          {Number(v.minOrderValue || 0).toLocaleString('vi-VN')} đ
                        </span>
                      </div>
                      {v.maxDiscount && (
                        <div className="flex justify-between">
                          <span>Giảm tối đa:</span>
                          <span className="font-semibold text-stone-900">
                            {Number(v.maxDiscount).toLocaleString('vi-VN')} đ
                          </span>
                        </div>
                      )}
                      <div className="flex justify-between">
                        <span>Số lượt đã dùng:</span>
                        <span className="font-semibold text-stone-900">
                          {v.usedCount || 0} / {v.maxUsage || '∞'}
                        </span>
                      </div>
                      <div className="flex justify-between text-[11px] text-stone-400 pt-1">
                        <span>Thời hạn:</span>
                        <span>
                          {v.startDate ? new Date(v.startDate).toLocaleDateString('vi-VN') : 'Hiện tại'} -{' '}
                          {v.endDate ? new Date(v.endDate).toLocaleDateString('vi-VN') : 'Vô thời hạn'}
                        </span>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Công cụ kiểm tra Voucher Realtime */}
          <div className="space-y-6">
            <div className="bg-white rounded-3xl p-6 border border-stone-200 shadow-sm">
              <h3 className="text-base font-bold text-stone-900 flex items-center gap-2 mb-4">
                <Sparkles className="w-5 h-5 text-amber-500" />
                Kiểm Tra Áp Dụng Mã Ưu Đãi
              </h3>
              <p className="text-xs text-stone-500 mb-4 leading-relaxed">
                Kiểm tra tính hợp lệ và số tiền chiết khấu thực tế của voucher dựa trên giá trị đơn hàng giả định.
              </p>

              <form onSubmit={handleTestVoucher} className="space-y-4">
                <div>
                  <label className="block text-xs font-bold text-stone-700 uppercase tracking-wider mb-1.5">
                    Mã Giảm Giá (Voucher Code)
                  </label>
                  <input
                    type="text"
                    value={testCode}
                    onChange={(e) => setTestCode(e.target.value.toUpperCase())}
                    placeholder="VD: HUONGVIET20, WELCOME50"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 font-mono text-sm uppercase focus:ring-2 focus:ring-brand-500 focus:border-brand-500"
                    required
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-stone-700 uppercase tracking-wider mb-1.5">
                    Giá Trị Đơn Hàng Thử Nghiệm (VNĐ)
                  </label>
                  <input
                    type="number"
                    value={testOrderValue}
                    onChange={(e) => setTestOrderValue(e.target.value)}
                    step="10000"
                    min="0"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 text-sm focus:ring-2 focus:ring-brand-500 focus:border-brand-500"
                    required
                  />
                </div>

                <button
                  type="submit"
                  disabled={testLoading}
                  className="w-full py-3 px-4 rounded-xl font-bold text-sm bg-gradient-to-r from-brand-600 to-amber-500 hover:from-brand-500 hover:to-amber-400 text-white shadow-md shadow-brand-500/20 transition-all flex items-center justify-center gap-2"
                >
                  {testLoading ? (
                    <RefreshCw className="w-4 h-4 animate-spin" />
                  ) : (
                    <CheckCircle2 className="w-4 h-4" />
                  )}
                  Kiểm Tra Ngay
                </button>
              </form>

              {testResult && (
                <div
                  className={`mt-4 p-4 rounded-2xl border text-sm ${
                    testResult.success
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                      : 'bg-rose-50 border-rose-200 text-rose-800'
                  }`}
                >
                  {testResult.success ? (
                    <div className="space-y-1">
                      <div className="font-bold flex items-center gap-1.5 text-emerald-700">
                        <CheckCircle2 className="w-4 h-4" />
                        {testResult.message}
                      </div>
                      <div className="text-xs text-stone-600">
                        Số tiền được giảm: <strong className="text-emerald-700 text-sm">{Number(testResult.discountAmount).toLocaleString('vi-VN')} đ</strong>
                      </div>
                      <div className="text-xs text-stone-500">
                        Tổng tiền sau giảm: <strong>{(Number(testOrderValue) - Number(testResult.discountAmount)).toLocaleString('vi-VN')} đ</strong>
                      </div>
                    </div>
                  ) : (
                    <div className="flex items-center gap-2">
                      <AlertCircle className="w-4 h-4 flex-shrink-0" />
                      <span>{testResult.message}</span>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

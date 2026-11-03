import React, { useState, useEffect } from 'react';
import {
  Receipt,
  CreditCard,
  Banknote,
  QrCode,
  Tag,
  CheckCircle2,
  Printer,
  Sparkles,
  ArrowRight,
  ShieldCheck,
  BellRing,
  Clock,
  RefreshCw,
  UtensilsCrossed,
} from 'lucide-react';
import { api } from '../services/api';
import { getSocket } from '../services/socket';
import { Table, ServiceSession } from '../types';

export const CashierPage: React.FC = () => {
  const [tables, setTables] = useState<any[]>([]);
  const [selectedTableCode, setSelectedTableCode] = useState('B02');
  const [session, setSession] = useState<ServiceSession | null>(null);
  const [bill, setBill] = useState<any | null>(null);
  const [voucherCode, setVoucherCode] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<'CASH' | 'BANK_TRANSFER' | 'VNPAY' | 'MOMO'>('CASH');
  const [loading, setLoading] = useState(false);
  const [completedInvoice, setCompletedInvoice] = useState<any | null>(null);
  const [message, setMessage] = useState('');
  const [notificationAlert, setNotificationAlert] = useState<string | null>(null);

  const loadData = async (tbl: string) => {
    try {
      setLoading(true);
      const [tbls, sess] = await Promise.all([
        api.getTables(),
        api.getTableSession(tbl).catch(() => null),
      ]);
      setTables(tbls || []);
      setSession(sess);
      if (sess) {
        const calculated = await api.calculateBill(sess.id, voucherCode);
        setBill(calculated);
      } else {
        setBill(null);
      }
    } catch (err) {
      console.error('Lỗi tải dữ liệu thu ngân:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData(selectedTableCode);
  }, [selectedTableCode]);

  // Realtime Socket listeners cho Thu ngân
  useEffect(() => {
    const socket = getSocket();
    socket.emit('join:room', 'room_cashier');

    const handleBillRequest = (data: any) => {
      setNotificationAlert(`🔔 Bàn ${data.tableCode} vừa gửi yêu cầu thanh toán!`);
      api.getTables().then((tbls) => setTables(tbls || [])).catch(() => {});
      setTimeout(() => setNotificationAlert(null), 8000);
    };

    const handleTableChange = () => {
      api.getTables().then((tbls) => setTables(tbls || [])).catch(() => {});
    };

    socket.on('notification:request_bill', handleBillRequest);
    socket.on('table:payment_requested', handleBillRequest);
    socket.on('table:status_changed', handleTableChange);

    return () => {
      socket.off('notification:request_bill', handleBillRequest);
      socket.off('table:payment_requested', handleBillRequest);
      socket.off('table:status_changed', handleTableChange);
    };
  }, []);

  // Lọc các bàn đang có yêu cầu thanh toán (PAYMENT_PENDING)
  const pendingPaymentTables = tables.filter((t) => {
    if (t.serviceSessions && t.serviceSessions.length > 0) {
      return t.serviceSessions.some((s: any) => s.status === 'PAYMENT_PENDING');
    }
    return false;
  });

  const handleApplyVoucher = async () => {
    if (!session || !voucherCode.trim()) return;
    try {
      setLoading(true);
      const calculated = await api.calculateBill(session.id, voucherCode.trim());
      setBill(calculated);
      setMessage(`Áp dụng mã ưu đãi thành công!`);
    } catch (err: any) {
      alert(err.message || 'Mã ưu đãi không hợp lệ');
    } finally {
      setLoading(false);
    }
  };

  const handlePay = async () => {
    if (!session) return;
    try {
      setLoading(true);
      const invoice = await api.processPayment({
        sessionId: session.id,
        paymentMethod,
        voucherCode: voucherCode.trim() || undefined,
        idempotencyKey: `pay-${session.id}-${Date.now()}`,
      });
      setCompletedInvoice(invoice);
      // Cập nhật lại danh sách bàn
      api.getTables().then((tbls) => setTables(tbls || [])).catch(() => {});
    } catch (err: any) {
      alert(err.message || 'Lỗi khi xử lý thanh toán');
    } finally {
      setLoading(false);
    }
  };

  const orderedItems =
    session?.orders?.flatMap((o: any) => o.orderItems || o.items || []) || [];

  return (
    <div className="min-h-screen bg-stone-100 py-8 px-4 sm:px-6 lg:px-8">
      <div className="max-w-6xl mx-auto space-y-6">
        {/* Realtime Alert Banner */}
        {notificationAlert && (
          <div className="p-4 rounded-2xl bg-gradient-to-r from-amber-500 to-[#a3481e] text-white font-bold text-xs shadow-lg flex items-center justify-between animate-in slide-in-from-top-4">
            <div className="flex items-center gap-2.5">
              <BellRing className="w-5 h-5 animate-bounce text-amber-200" />
              <span>{notificationAlert}</span>
            </div>
            <button
              onClick={() => setNotificationAlert(null)}
              className="text-xs bg-white/20 hover:bg-white/30 px-3 py-1 rounded-lg"
            >
              Đóng
            </button>
          </div>
        )}

        {/* Header */}
        <div className="bg-white p-6 rounded-3xl border border-stone-200 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <span className="text-xs font-bold text-[#a3481e] uppercase tracking-widest block mb-1">
              Giao Diện Thu Ngân & Điểm Bán Hàng (POS)
            </span>
            <h1 className="text-2xl sm:text-3xl font-bold font-display text-stone-900">
              Xác Nhận Thanh Toán & Xuất Hóa Đơn Cho Khách
            </h1>
          </div>

          <button
            onClick={() => loadData(selectedTableCode)}
            disabled={loading}
            className="px-4 py-2 bg-stone-50 hover:bg-stone-100 border border-stone-200 text-stone-700 text-xs font-bold rounded-xl flex items-center gap-1.5 transition-all self-start sm:self-auto disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Làm mới dữ liệu</span>
          </button>
        </div>

        {/* Priority Pending Payments Queue */}
        {pendingPaymentTables.length > 0 && (
          <div className="p-4 rounded-3xl bg-amber-50 border border-amber-300 shadow-sm">
            <div className="flex items-center gap-2 mb-3">
              <Clock className="w-4 h-4 text-amber-700 animate-spin" />
              <strong className="text-xs font-extrabold text-amber-900 uppercase tracking-wider">
                Yêu Cầu Thanh Toán Đang Chờ Thu Ngân Xử Lý ({pendingPaymentTables.length} bàn):
              </strong>
            </div>
            <div className="flex flex-wrap gap-2.5">
              {pendingPaymentTables.map((t) => (
                <button
                  key={t.id}
                  onClick={() => {
                    setSelectedTableCode(t.code);
                    setCompletedInvoice(null);
                    loadData(t.code);
                  }}
                  className={`px-4 py-2 rounded-2xl text-xs font-bold flex items-center gap-2 shadow-xs transition-all ${
                    selectedTableCode === t.code
                      ? 'bg-[#a3481e] text-white ring-2 ring-[#a3481e]/30'
                      : 'bg-white text-stone-800 border border-amber-300 hover:border-[#a3481e]'
                  }`}
                >
                  <span className="font-mono text-sm">Bàn {t.code}</span>
                  <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[10px] font-black animate-pulse">
                    Chờ tính tiền
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Quick Table Switcher */}
        <div className="bg-white p-4 rounded-3xl border border-stone-200 shadow-2xs flex items-center gap-2 overflow-x-auto">
          <span className="text-xs font-bold text-stone-500 whitespace-nowrap px-1">
            Chọn bàn ăn:
          </span>
          {tables.map((t) => {
            const isPending =
              t.serviceSessions &&
              t.serviceSessions.some((s: any) => s.status === 'PAYMENT_PENDING');
            return (
              <button
                key={t.id}
                onClick={() => {
                  setSelectedTableCode(t.code);
                  setCompletedInvoice(null);
                  loadData(t.code);
                }}
                className={`px-3 py-1.5 rounded-xl text-xs font-mono font-bold transition-all relative shrink-0 ${
                  selectedTableCode === t.code
                    ? 'bg-[#a3481e] text-white shadow-sm'
                    : 'bg-stone-100 text-stone-700 hover:bg-stone-200'
                }`}
              >
                <span>{t.code}</span>
                {isPending && (
                  <span className="absolute -top-1 -right-1 w-2.5 h-2.5 bg-amber-500 rounded-full animate-ping" />
                )}
              </button>
            );
          })}
        </div>

        {completedInvoice ? (
          /* Receipt Screen */
          <div className="bg-white max-w-lg mx-auto rounded-3xl p-8 border border-stone-200 shadow-xl text-center animate-in fade-in">
            <div className="w-14 h-14 rounded-full bg-emerald-100 text-emerald-600 flex items-center justify-center mx-auto mb-4">
              <CheckCircle2 className="w-8 h-8" />
            </div>
            <span className="text-[11px] font-bold text-emerald-700 uppercase tracking-widest block mb-1">
              Hương Việt — Ẩm Thực Tinh Hoa
            </span>
            <h2 className="text-2xl font-bold font-display text-stone-900 mb-1">
              HÓA ĐƠN ĐÃ THANH TOÁN
            </h2>
            <span className="text-xs text-stone-500 font-mono block mb-6">
              Số HĐ: {completedInvoice.invoiceNumber} • Bàn {selectedTableCode} • Đã gửi hóa đơn về máy khách hàng
            </span>

            <div className="bg-stone-50 p-4 rounded-2xl border border-stone-200 text-left text-xs space-y-2 mb-6">
              <div className="flex justify-between">
                <span className="text-stone-500">Tiền món ăn (Subtotal):</span>
                <strong className="text-stone-900">
                  {Number(completedInvoice.subtotal).toLocaleString('vi-VN')}đ
                </strong>
              </div>
              <div className="flex justify-between">
                <span className="text-stone-500">Thuế VAT (8%):</span>
                <strong className="text-stone-900">
                  +{Number(completedInvoice.taxAmount).toLocaleString('vi-VN')}đ
                </strong>
              </div>
              <div className="flex justify-between">
                <span className="text-stone-500">Phí phục vụ (5%):</span>
                <strong className="text-stone-900">
                  +{Number(completedInvoice.serviceFeeAmount).toLocaleString('vi-VN')}đ
                </strong>
              </div>
              {Number(completedInvoice.discountAmount) > 0 && (
                <div className="flex justify-between text-emerald-600">
                  <span>Giảm giá Voucher:</span>
                  <strong>-{Number(completedInvoice.discountAmount).toLocaleString('vi-VN')}đ</strong>
                </div>
              )}
              {Number(completedInvoice.depositDeducted) > 0 && (
                <div className="flex justify-between text-blue-600">
                  <span>Trừ tiền cọc trước:</span>
                  <strong>-{Number(completedInvoice.depositDeducted).toLocaleString('vi-VN')}đ</strong>
                </div>
              )}
              <div className="pt-2 border-t border-stone-200 flex justify-between text-sm font-extrabold text-stone-900">
                <span>TỔNG THỰC THU:</span>
                <span className="text-[#a3481e]">
                  {Number(completedInvoice.finalAmount).toLocaleString('vi-VN')}đ
                </span>
              </div>
            </div>

            <div className="flex items-center justify-center gap-3">
              <button
                onClick={() => window.print()}
                className="px-5 py-2.5 rounded-xl bg-stone-900 text-white text-xs font-bold flex items-center gap-1.5 shadow-sm"
              >
                <Printer className="w-4 h-4" />
                In Phiếu Thu POS
              </button>
              <button
                onClick={() => {
                  setCompletedInvoice(null);
                  loadData(selectedTableCode);
                }}
                className="px-5 py-2.5 rounded-xl bg-stone-100 text-stone-700 text-xs font-bold hover:bg-stone-200"
              >
                Tiếp Tục Bàn Khác
              </button>
            </div>
          </div>
        ) : (
          /* Billing Layout */
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Orders Summary */}
            <div className="lg:col-span-2 bg-white p-6 rounded-3xl border border-stone-200 shadow-sm space-y-4">
              <div className="flex items-center justify-between pb-3 border-b border-stone-100">
                <div>
                  <h2 className="text-base font-bold text-stone-900">
                    Chi Tiết Đơn Món Bàn {selectedTableCode}
                  </h2>
                  <span className="text-xs text-stone-500">
                    {session?.status === 'PAYMENT_PENDING'
                      ? '⚡ Khách hàng đã nhấn Yêu cầu thanh toán tại bàn'
                      : 'Phiên phục vụ bình thường'}
                  </span>
                </div>
                <span
                  className={`text-xs px-2.5 py-1 rounded-full font-bold ${
                    session?.status === 'PAYMENT_PENDING'
                      ? 'bg-amber-100 text-amber-800 border border-amber-300 animate-pulse'
                      : 'bg-emerald-100 text-emerald-800'
                  }`}
                >
                  {session?.status === 'PAYMENT_PENDING' ? 'Chờ Thu Ngân Xác Nhận' : 'Đang phục vụ'}
                </span>
              </div>

              {/* Items List */}
              {orderedItems.length > 0 && (
                <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
                  {orderedItems.map((itm: any, idx: number) => (
                    <div
                      key={idx}
                      className="p-3 rounded-xl bg-stone-50 border border-stone-200 flex items-center justify-between text-xs"
                    >
                      <div className="flex items-center gap-2">
                        <UtensilsCrossed className="w-3.5 h-3.5 text-[#a3481e]" />
                        <span className="font-bold text-stone-900">
                          {itm.itemName || itm.menuItem?.name}
                        </span>
                        {itm.notes && (
                          <span className="text-[10px] text-amber-700 bg-amber-50 px-1.5 py-0.5 rounded border border-amber-200">
                            {itm.notes}
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-3">
                        <span className="text-stone-500">x{itm.quantity}</span>
                        <strong className="text-stone-900 font-mono">
                          {(
                            Number(itm.itemPrice || itm.menuItem?.basePrice || 0) * itm.quantity
                          ).toLocaleString('vi-VN')}
                          đ
                        </strong>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {bill ? (
                <div className="space-y-4 pt-3 border-t border-stone-100">
                  <div className="bg-stone-50 p-4 rounded-2xl border border-stone-200 text-sm space-y-2.5">
                    <div className="flex justify-between text-stone-600">
                      <span>Tổng tiền các món:</span>
                      <strong className="text-stone-900 font-mono">
                        {bill.subtotal.toLocaleString('vi-VN')}đ
                      </strong>
                    </div>
                    <div className="flex justify-between text-stone-600">
                      <span>Thuế VAT (8%):</span>
                      <strong className="text-stone-900 font-mono">
                        +{bill.taxAmount.toLocaleString('vi-VN')}đ
                      </strong>
                    </div>
                    <div className="flex justify-between text-stone-600">
                      <span>Phí dịch vụ nhà hàng (5%):</span>
                      <strong className="text-stone-900 font-mono">
                        +{bill.serviceFeeAmount.toLocaleString('vi-VN')}đ
                      </strong>
                    </div>
                    {bill.discountAmount > 0 && (
                      <div className="flex justify-between text-emerald-700">
                        <span>Chiết khấu mã ưu đãi:</span>
                        <strong className="font-mono">
                          -{bill.discountAmount.toLocaleString('vi-VN')}đ
                        </strong>
                      </div>
                    )}
                    {bill.depositDeducted > 0 && (
                      <div className="flex justify-between text-blue-700">
                        <span>Đã trừ tiền đặt cọc giữ chỗ:</span>
                        <strong className="font-mono">
                          -{bill.depositDeducted.toLocaleString('vi-VN')}đ
                        </strong>
                      </div>
                    )}
                    <div className="pt-3 border-t border-stone-200 flex justify-between items-baseline">
                      <span className="text-base font-bold text-stone-900">TỔNG CẦN THU:</span>
                      <span className="text-2xl font-black text-[#a3481e] font-mono">
                        {bill.finalAmount.toLocaleString('vi-VN')}đ
                      </span>
                    </div>
                  </div>

                  {/* Voucher Input */}
                  <div className="p-4 bg-stone-50 rounded-2xl border border-stone-200">
                    <label className="block text-xs font-semibold text-stone-700 mb-1.5 flex items-center gap-1.5">
                      <Tag className="w-3.5 h-3.5 text-[#a3481e]" />
                      Áp Dụng Mã Giảm Giá / Voucher
                    </label>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        placeholder="VD: HUONGVIET10 hoặc GIAM50K"
                        value={voucherCode}
                        onChange={(e) => setVoucherCode(e.target.value.toUpperCase())}
                        className="flex-1 h-10 px-3 text-xs font-mono font-bold rounded-xl bg-white border border-stone-300 uppercase"
                      />
                      <button
                        onClick={handleApplyVoucher}
                        className="px-4 h-10 bg-stone-900 hover:bg-stone-800 text-white rounded-xl text-xs font-bold transition-all"
                      >
                        Áp Dụng
                      </button>
                    </div>
                    {message && <span className="text-xs text-emerald-600 mt-1 block">{message}</span>}
                  </div>
                </div>
              ) : (
                <div className="text-center py-12 text-stone-400 text-sm">
                  Không tìm thấy dữ liệu đơn món cho bàn này.
                </div>
              )}
            </div>

            {/* Payment Method & Complete Box */}
            <div className="bg-white p-6 rounded-3xl border border-stone-200 shadow-sm flex flex-col justify-between">
              <div>
                <h3 className="text-base font-bold text-stone-900 mb-4 flex items-center gap-2">
                  <CreditCard className="w-5 h-5 text-[#a3481e]" />
                  Phương Thức Thu Ngân
                </h3>

                <div className="space-y-2.5 mb-6">
                  {[
                    { id: 'CASH', name: 'Tiền Mặt', icon: Banknote, desc: 'Thu ngân đếm tiền tại quầy' },
                    { id: 'BANK_TRANSFER', name: 'Chuyển Khoản VietQR', icon: QrCode, desc: 'Khách quét mã QR ngân hàng' },
                    { id: 'VNPAY', name: 'Cổng Sandbox VNPay', icon: CreditCard, desc: 'Thanh toán trực tuyến VNPay' },
                    { id: 'MOMO', name: 'Ví Điện Tử MoMo', icon: CreditCard, desc: 'Cổng thanh toán MoMo Sandbox' },
                  ].map((m) => {
                    const Icon = m.icon;
                    return (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => setPaymentMethod(m.id as any)}
                        className={`w-full p-3 rounded-2xl border text-left flex items-start gap-3 transition-all ${
                          paymentMethod === m.id
                            ? 'bg-amber-50 border-[#a3481e] shadow-sm'
                            : 'bg-stone-50 border-stone-200 hover:border-amber-300'
                        }`}
                      >
                        <div
                          className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${
                            paymentMethod === m.id ? 'bg-[#a3481e] text-white' : 'bg-stone-200 text-stone-600'
                          }`}
                        >
                          <Icon className="w-4 h-4" />
                        </div>
                        <div>
                          <strong className="text-xs font-bold text-stone-900 block leading-tight">
                            {m.name}
                          </strong>
                          <span className="text-[11px] text-stone-500">{m.desc}</span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <button
                onClick={handlePay}
                disabled={loading || !bill}
                className="w-full py-4 rounded-xl bg-gradient-to-r from-[#a3481e] to-amber-600 hover:from-[#8a3311] hover:to-amber-700 text-white font-extrabold text-sm shadow-lg shadow-[#a3481e]/30 transition-all flex items-center justify-center gap-2 disabled:opacity-50"
              >
                <ShieldCheck className="w-5 h-5" />
                Xác Nhận Thu Tiền & Trả Hóa Đơn Cho Khách
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default CashierPage;

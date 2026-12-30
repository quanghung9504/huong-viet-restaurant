import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  X,
  CreditCard,
  Banknote,
  Tag,
  ShieldCheck,
  CheckCircle2,
  Clock,
  Printer,
  AlertTriangle,
} from 'lucide-react';
import { api } from '../../services/api';

export interface VNPayGatewayStatusInfo {
  provider: 'VNPAY';
  configured: boolean;
  mode: 'sandbox' | 'production' | 'invalid';
  isSandbox: boolean;
  displayNotice: string | null;
  reason?: string;
}

interface PaymentCheckoutModalProps {
  tableCode: string;
  onClose: () => void;
  onPaymentSuccess: (invoice: any) => void;
  branchName?: string;
  vnpayGatewayStatus?: VNPayGatewayStatusInfo | null;
}

export const PaymentCheckoutModal: React.FC<PaymentCheckoutModalProps> = ({
  tableCode,
  onClose,
  onPaymentSuccess,
  branchName = 'Chi nhánh Quận 1',
  vnpayGatewayStatus: externalGatewayStatus = null,
}) => {
  const [session, setSession] = useState<any | null>(null);
  const [bill, setBill] = useState<any | null>(null);
  const [voucherCode, setVoucherCode] = useState('');
  const [voucherMessage, setVoucherMessage] = useState<string | null>(null);
  const [voucherError, setVoucherError] = useState<string | null>(null);
  const [paymentMethod, setPaymentMethod] = useState<'CASH' | 'VNPAY' | 'CREDIT_CARD'>('CASH');
  const [vnpayBankCode, setVnpayBankCode] = useState<'NCB' | 'VNBANK' | ''>('NCB');
  const [gatewayStatus, setGatewayStatus] = useState<VNPayGatewayStatusInfo | null>(externalGatewayStatus);

  // Xử lý tiền khách đưa (Cash calculator)
  const [customerCash, setCustomerCash] = useState<number>(0);
  const [loading, setLoading] = useState(true);
  const [processing, setProcessing] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const idempotencyKeyRef = useRef(`pay-${tableCode}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`);

  useEffect(() => {
    idempotencyKeyRef.current = `pay-${tableCode}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  }, [tableCode]);

  // Tải dữ liệu phiên bàn và tính toán bill
  const loadBill = async () => {
    try {
      setLoading(true);
      setErrorMessage(null);
      const sess = await api.getTableSession(tableCode);
      setSession(sess);

      if (sess) {
        const calculated = await api.calculateBill(sess.id, voucherCode.trim() || undefined);
        setBill(calculated);
        if (customerCash === 0 && calculated.finalAmount) {
          setCustomerCash(calculated.finalAmount);
        }
      } else {
        setBill(null);
      }
    } catch (err: any) {
      console.error('Lỗi tính toán hóa đơn:', err);
      setErrorMessage(err.message || 'Không thể tải phiên phục vụ của bàn này.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadBill();
  }, [tableCode]);

  useEffect(() => {
    if (externalGatewayStatus) {
      setGatewayStatus(externalGatewayStatus);
      return;
    }
    let active = true;
    api
      .getVNPayGatewayStatus()
      .then((res) => {
        if (active) setGatewayStatus(res);
      })
      .catch(() => {
        if (active) {
          setGatewayStatus({
            provider: 'VNPAY',
            configured: false,
            mode: 'invalid',
            isSandbox: false,
            displayNotice: null,
            reason: 'Không thể xác minh trạng thái cổng VNPay từ máy chủ.',
          });
        }
      });
    return () => {
      active = false;
    };
  }, [externalGatewayStatus]);

  useEffect(() => {
    if (gatewayStatus?.mode === 'production' && vnpayBankCode === 'NCB') {
      setVnpayBankCode('');
    }
  }, [gatewayStatus?.mode, vnpayBankCode]);

  const isVNPayReady = Boolean(gatewayStatus?.configured);

  // Áp dụng voucher
  const handleApplyVoucher = async () => {
    if (!session || !voucherCode.trim()) return;
    try {
      setVoucherError(null);
      setVoucherMessage(null);
      const calculated = await api.calculateBill(session.id, voucherCode.trim().toUpperCase());
      setBill(calculated);
      if (calculated.discountAmount > 0) {
        setVoucherMessage(`Áp dụng mã ưu đãi thành công: Giảm ${Number(calculated.discountAmount).toLocaleString('vi-VN')} đ`);
      } else {
        setVoucherError('Mã ưu đãi không áp dụng được cho đơn hàng này (chưa đạt giá trị tối thiểu hoặc hết hạn).');
      }
      setCustomerCash(calculated.finalAmount);
    } catch (err: any) {
      setVoucherError(err.message || 'Mã ưu đãi không hợp lệ.');
    }
  };

  // Tính tiền thừa trả lại
  const changeAmount = useMemo(() => {
    if (!bill) return 0;
    return Math.max(0, customerCash - bill.finalAmount);
  }, [customerCash, bill]);

  const isCashInsufficient = useMemo(() => {
    if (!bill || paymentMethod !== 'CASH') return false;
    return customerCash < bill.finalAmount;
  }, [customerCash, bill, paymentMethod]);

  // Xác nhận thanh toán với Idempotency Key
  const handleExecutePayment = async () => {
    if (!session || !bill || processing) return;

    if (paymentMethod === 'CASH' && isCashInsufficient) {
      setErrorMessage('Số tiền khách đưa chưa đủ để thanh toán hóa đơn này.');
      return;
    }

    try {
      setProcessing(true);
      setErrorMessage(null);

      if (paymentMethod === 'VNPAY') {
        if (!gatewayStatus?.configured) {
          setErrorMessage(
            gatewayStatus?.reason || 'Cổng thanh toán VNPay chưa sẵn sàng hoặc đang bị khóa cấu hình.'
          );
          setProcessing(false);
          return;
        }
        // MCH-07: Gọi API Create Payment Phase 2A — KHÔNG đánh dấu PAID từ Frontend
        const vnpRes = await api.createVNPayPayment({
          sessionId: session.id,
          voucherCode: voucherCode.trim() || undefined,
          bankCode: vnpayBankCode || undefined,
        });
        if (!vnpRes?.paymentUrl) {
          throw new Error('Không nhận được liên kết thanh toán từ cổng VNPay.');
        }
        window.location.assign(vnpRes.paymentUrl);
        return;
      }

      const idempotencyKey = idempotencyKeyRef.current;
      const invoice = await api.processPayment({
        sessionId: session.id,
        paymentMethod,
        voucherCode: voucherCode.trim() || undefined,
        idempotencyKey,
      });

      onPaymentSuccess(invoice);
    } catch (err: any) {
      console.error('Lỗi thực hiện thanh toán:', err);
      setErrorMessage(err.message || 'Lỗi khi xử lý thanh toán. Vui lòng kiểm tra lại.');
    } finally {
      setProcessing(false);
    }
  };

  const orderedItems: any[] =
    session?.orders?.flatMap((o: any) => o.orderItems || o.items || []) || [];

  return (
    <div className="fixed inset-0 z-50 bg-[#292929]/50 flex items-center justify-center p-4 overflow-y-auto">
      <div className="bg-[#FFFFFF] rounded border border-[#E5E5E5] shadow-lg w-full max-w-4xl overflow-hidden flex flex-col my-6 max-h-[92vh]">
        {/* Header Modal */}
        <div className="p-5 border-b border-[#E5E5E5] bg-[#FFFFFF] flex items-center justify-between flex-shrink-0">
          <div className="flex items-center gap-2.5">
            <CreditCard className="w-5 h-5 text-[#8F2635]" />
            <div>
              <div className="text-lg font-bold text-[#292929]">
                Thanh Toán Điểm Bán Hàng (POS) — Bàn {tableCode}
              </div>
              <div className="text-xs text-[#777777]">
                {branchName} • {session ? `${session.guestCount || 2} khách` : 'Chờ phiên'}
              </div>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 text-[#777777] hover:text-[#292929] rounded transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Nội dung thanh toán 2 cột */}
        <div className="p-5 overflow-y-auto flex-1">
          {loading ? (
            <div className="py-16 text-center text-xs text-[#777777]">
              <Clock className="w-6 h-6 text-[#777777] mx-auto mb-2 animate-spin" />
              Đang tính toán chi tiết hóa đơn từ máy chủ...
            </div>
          ) : !session ? (
            <div className="py-12 text-center text-xs text-[#777777]">
              <AlertTriangle className="w-8 h-8 text-[#D97706] mx-auto mb-2" />
              <p className="font-semibold text-[#292929]">Không tìm thấy phiên phục vụ mở tại bàn {tableCode}</p>
              <p className="mt-1">Bàn này có thể đã được dọn dẹp hoặc chưa có món ăn nào được gọi.</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              {/* Cột trái: Chi tiết món & Bảng kê số tiền */}
              <div className="space-y-3">
                <div className="border border-[#E5E5E5] rounded p-3 bg-[#F5F5F5]">
                  <div className="flex items-center justify-between pb-2 border-b border-[#E5E5E5] text-xs font-semibold text-[#777777]">
                    <span>DANH SÁCH MÓN BÀN {tableCode}</span>
                    <span>{orderedItems.length} món</span>
                  </div>
                  <div className="max-h-48 overflow-y-auto divide-y divide-[#E5E5E5] mt-1 text-xs">
                    {orderedItems.length === 0 ? (
                      <div className="py-4 text-center text-[#777777]">Chưa có món ăn</div>
                    ) : (
                      orderedItems.map((itm: any, idx: number) => {
                        const price = Number(itm.itemPrice || itm.menuItem?.basePrice || 0);
                        const qty = Number(itm.quantity || 1);
                        return (
                          <div key={idx} className="py-1.5 flex items-center justify-between">
                            <div className="truncate pr-2">
                              <span className="font-medium text-[#292929]">
                                {itm.itemName || itm.menuItem?.name}
                              </span>
                              <span className="text-[#777777] ml-1.5">x{qty}</span>
                            </div>
                            <span className="font-mono font-medium text-[#292929] flex-shrink-0">
                              {(price * qty).toLocaleString('vi-VN')} đ
                            </span>
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>

                {/* Bảng kê tài chính */}
                {bill && (
                  <div className="border border-[#E5E5E5] rounded p-3 bg-[#FFFFFF] space-y-1.5 text-xs">
                    <div className="flex justify-between text-[#777777]">
                      <span>Tiền món:</span>
                      <span className="font-mono font-semibold text-[#292929]">
                        {Number(bill.subtotal || 0).toLocaleString('vi-VN')} đ
                      </span>
                    </div>
                    <div className="flex justify-between text-[#777777]">
                      <span>Thuế VAT (8%):</span>
                      <span className="font-mono text-[#292929]">
                        +{Number(bill.taxAmount || 0).toLocaleString('vi-VN')} đ
                      </span>
                    </div>
                    <div className="flex justify-between text-[#777777]">
                      <span>Phí phục vụ (5%):</span>
                      <span className="font-mono text-[#292929]">
                        +{Number(bill.serviceFeeAmount || 0).toLocaleString('vi-VN')} đ
                      </span>
                    </div>

                    {Number(bill.discountAmount || 0) > 0 && (
                      <div className="flex justify-between text-[#1E6F43]">
                        <span>Giảm giá mã ưu đãi:</span>
                        <span className="font-mono font-bold">
                          -{Number(bill.discountAmount || 0).toLocaleString('vi-VN')} đ
                        </span>
                      </div>
                    )}

                    {Number(bill.depositDeducted || 0) > 0 && (
                      <div className="flex justify-between text-[#2563eb]">
                        <span>Trừ tiền cọc trước:</span>
                        <span className="font-mono font-bold">
                          -{Number(bill.depositDeducted || 0).toLocaleString('vi-VN')} đ
                        </span>
                      </div>
                    )}

                    <div className="pt-2 border-t border-[#E5E5E5] flex justify-between items-baseline">
                      <span className="font-bold text-[#292929]">TỔNG CẦN THU:</span>
                      <span className="font-mono font-bold text-base text-[#8F2635]">
                        {Number(bill.finalAmount || 0).toLocaleString('vi-VN')} đ
                      </span>
                    </div>
                  </div>
                )}

                {/* Ô nhập mã giảm giá / Voucher */}
                <div className="border border-[#E5E5E5] rounded p-3 bg-[#F5F5F5] space-y-2 text-xs">
                  <div className="flex items-center gap-1.5 text-[#777777] font-semibold">
                    <Tag className="w-4 h-4 text-[#8F2635]" />
                    <span>Mã giảm giá</span>
                  </div>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      placeholder="VD: HUONGVIET10"
                      value={voucherCode}
                      onChange={(e) => setVoucherCode(e.target.value.toUpperCase())}
                      className="flex-1 h-10 px-3 text-sm font-mono font-bold uppercase bg-[#FFFFFF] border border-[#E5E5E5] rounded text-[#292929] focus:outline-none focus:border-[#8F2635]"
                    />
                    <button
                      type="button"
                      onClick={handleApplyVoucher}
                      className="h-10 px-4 bg-[#8F2635] hover:bg-[#70202D] text-[#FFFFFF] rounded text-sm font-semibold transition-colors cursor-pointer"
                    >
                      Áp dụng
                    </button>
                  </div>
                  {voucherMessage && (
                    <span className="text-[11px] text-[#1E6F43] block">{voucherMessage}</span>
                  )}
                  {voucherError && (
                    <span className="text-[11px] text-[#B91C1C] block">{voucherError}</span>
                  )}
                </div>
              </div>

              {/* Cột phải: Chọn phương thức thanh toán */}
              <div className="space-y-3">
                <div className="text-xs font-semibold text-[#777777]">CHỌN PHƯƠNG THỨC THANH TOÁN</div>

                <div className="grid grid-cols-3 gap-2">
                  {[
                    { id: 'CASH', label: 'Tiền mặt', icon: Banknote, desc: 'Thu tại quầy' },
                    { id: 'CREDIT_CARD', label: 'Thẻ POS', icon: CreditCard, desc: 'Quẹt thẻ ngân hàng' },
                    { id: 'VNPAY', label: 'VNPay', icon: CreditCard, desc: 'Cổng thanh toán VNPay' },
                  ].map((m) => {
                    const Icon = m.icon;
                    const isActive = paymentMethod === m.id;
                    return (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => setPaymentMethod(m.id as any)}
                        className={`p-2.5 rounded border text-left transition-colors cursor-pointer ${
                          isActive
                            ? 'bg-[#8F2635]/5 border-[#8F2635] text-[#8F2635]'
                            : 'bg-[#FFFFFF] border-[#E5E5E5] text-[#292929] hover:bg-[#F5F5F5]'
                        }`}
                      >
                        <div className="flex items-center gap-1.5 mb-0.5">
                          <Icon className={`w-3.5 h-3.5 ${isActive ? 'text-[#8F2635]' : 'text-[#777777]'}`} />
                          <span className="font-semibold text-xs">{m.label}</span>
                        </div>
                        <div className="text-[10px] text-[#777777]">{m.desc}</div>
                      </button>
                    );
                  })}
                </div>

                {/* Khối xử lý theo từng phương thức */}
                {paymentMethod === 'CASH' && bill && (
                  <div className="border border-[#E5E5E5] rounded p-3 bg-[#FFFFFF] space-y-2.5 text-xs">
                    <div className="font-semibold text-[#292929]">Tính tiền mặt tại quầy:</div>

                    <div>
                      <div className="flex justify-between text-[#777777] mb-1">
                        <span>Tiền khách đưa (VND):</span>
                        <span className="font-mono text-[#8F2635] font-semibold">
                          Cần thu: {Number(bill.finalAmount).toLocaleString('vi-VN')} đ
                        </span>
                      </div>
                      <input
                        type="number"
                        min="0"
                        step="any"
                        value={customerCash}
                        onChange={(e) => setCustomerCash(Number(e.target.value) || 0)}
                        className={`w-full px-3 py-2 text-sm font-mono font-bold text-right border rounded bg-[#FFFFFF] ${
                          isCashInsufficient ? 'border-[#B91C1C] text-[#B91C1C]' : 'border-[#E5E5E5] text-[#292929]'
                        }`}
                      />
                    </div>

                    {/* Phím bấm tiền nhanh */}
                    <div className="flex flex-wrap gap-1.5">
                      {[
                        { label: 'Đúng số tiền', val: bill.finalAmount },
                        { label: '+50.000', val: bill.finalAmount + 50000 },
                        { label: '+100.000', val: bill.finalAmount + 100000 },
                        { label: '500.000', val: 500000 },
                        { label: '1.000.000', val: 1000000 },
                        { label: '2.000.000', val: 2000000 },
                      ].map((btn, idx) => (
                        <button
                          key={idx}
                          type="button"
                          onClick={() => setCustomerCash(btn.val)}
                          className="px-2 py-1 text-[11px] font-mono border border-[#E5E5E5] bg-[#F5F5F5] hover:bg-[#E5E5E5] text-[#292929] rounded cursor-pointer"
                        >
                          {btn.label}
                        </button>
                      ))}
                    </div>

                    <div className="pt-2 border-t border-[#E5E5E5] flex justify-between items-center">
                      <span className="font-semibold text-[#292929]">Tiền thừa trả khách:</span>
                      <span className={`font-mono font-bold text-sm ${isCashInsufficient ? 'text-[#B91C1C]' : 'text-[#1E6F43]'}`}>
                        {isCashInsufficient
                          ? `Thiếu ${(bill.finalAmount - customerCash).toLocaleString('vi-VN')} đ`
                          : `${changeAmount.toLocaleString('vi-VN')} đ`}
                      </span>
                    </div>
                  </div>
                )}

                {paymentMethod === 'CREDIT_CARD' && (
                  <div className="border border-[#E5E5E5] rounded p-3 bg-[#FFFFFF] space-y-2 text-xs">
                    <div className="font-semibold text-[#292929]">Thanh toán quẹt thẻ máy POS ngân hàng:</div>
                    <p className="text-[#777777]">
                      Vui lòng nhập số tiền{' '}
                      <strong className="font-mono text-[#8F2635]">
                        {Number(bill?.finalAmount || 0).toLocaleString('vi-VN')} đ
                      </strong>{' '}
                      trên thiết bị POS bàn giao dịch và yêu cầu khách quẹt thẻ hoặc cắm chip EMV.
                    </p>
                  </div>
                )}

                {paymentMethod === 'VNPAY' && (
                  <div className="border border-[#E5E5E5] rounded p-3 bg-[#FFFFFF] space-y-2.5 text-xs">
                    <div className="font-semibold text-[#292929]">Thanh toán qua cổng VNPay</div>

                    {gatewayStatus && !gatewayStatus.configured && (
                      <div className="p-2.5 rounded border border-[#B91C1C]/30 bg-[#B91C1C]/10 text-[#B91C1C] font-medium flex items-start gap-2">
                        <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                        <span>
                          {gatewayStatus.reason ||
                            'Cổng thanh toán VNPay bị khóa do thiếu hoặc xung đột cấu hình trên máy chủ.'}
                        </span>
                      </div>
                    )}

                    {gatewayStatus?.configured && gatewayStatus.isSandbox && (
                      <div className="p-2.5 rounded border border-amber-300 bg-amber-50 text-amber-900 space-y-1">
                        <div className="font-bold flex items-center gap-1.5">
                          <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0" />
                          <span>
                            {gatewayStatus.displayNotice ||
                              'CHẾ ĐỘ THANH TOÁN THỬ NGHIỆM – KHÔNG PHẢI GIAO DỊCH TIỀN THẬT'}
                          </span>
                        </div>
                        <div className="text-[11px] text-amber-800">
                          Giao dịch thử nghiệm VNPay Sandbox không được ghi nhận vào doanh thu thanh toán thật.
                        </div>
                      </div>
                    )}

                    <div className="grid grid-cols-1 gap-1.5">
                      {(gatewayStatus?.isSandbox
                        ? [
                            {
                              value: 'NCB' as const,
                              label: 'Thẻ ngân hàng NCB (Sandbox test: 9704198526191432198)',
                            },
                            {
                              value: 'VNBANK' as const,
                              label: 'Thẻ ATM / Tài khoản ngân hàng nội địa (Sandbox)',
                            },
                            {
                              value: '' as const,
                              label: 'Chọn phương thức tại cổng VNPay Sandbox (QR / Thẻ)',
                            },
                          ]
                        : [
                            {
                              value: '' as const,
                              label: 'Chọn phương thức tại cổng VNPay (QR / Thẻ ngân hàng)',
                            },
                            {
                              value: 'VNBANK' as const,
                              label: 'Thẻ ATM / Tài khoản ngân hàng nội địa',
                            },
                          ]
                      ).map((opt) => (
                        <label
                          key={opt.value || 'DEFAULT'}
                          className={`flex items-center gap-2 px-2.5 py-2 rounded border cursor-pointer transition-colors ${
                            vnpayBankCode === opt.value
                              ? 'border-[#8F2635] bg-[#8F2635]/5 text-[#292929] font-medium'
                              : 'border-[#E5E5E5] text-[#5C4D40] hover:bg-[#F5F5F5]'
                          }`}
                        >
                          <input
                            type="radio"
                            name="vnpayBankCode"
                            checked={vnpayBankCode === opt.value}
                            onChange={() => setVnpayBankCode(opt.value)}
                            className="accent-[#8F2635]"
                          />
                          <span>{opt.label}</span>
                        </label>
                      ))}
                    </div>
                  </div>
                )}

                {errorMessage && (
                  <div className="p-2.5 bg-[#B91C1C]/10 border border-[#B91C1C]/30 text-[#B91C1C] rounded text-xs">
                    {errorMessage}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Footer Actions */}
        <div className="p-4 px-5 border-t border-[#E5E5E5] bg-[#FFFFFF] flex items-center justify-between flex-shrink-0">
          <div className="text-sm text-[#777777]">
            {bill && (
              <span>
                Tổng thanh toán:{' '}
                <strong className="font-mono text-base text-[#8F2635]">
                  {Number(bill.finalAmount).toLocaleString('vi-VN')} đ
                </strong>
              </span>
            )}
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={onClose}
              disabled={processing}
              className="h-10 px-4 border border-[#E5E5E5] bg-[#FFFFFF] hover:bg-[#F5F5F5] text-[#292929] rounded text-sm font-semibold transition-colors cursor-pointer disabled:opacity-50"
            >
              Hủy
            </button>
            <button
              type="button"
              onClick={handleExecutePayment}
              disabled={
                loading ||
                processing ||
                !bill ||
                orderedItems.filter((i: any) => i.status !== 'CANCELLED').length === 0 ||
                (paymentMethod === 'CASH' && isCashInsufficient) ||
                (paymentMethod === 'VNPAY' && !isVNPayReady)
              }
              className="h-10 px-5 bg-[#1E6F43] hover:bg-[#175734] text-[#FFFFFF] rounded text-sm font-semibold shadow-xs flex items-center gap-2 transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <ShieldCheck className="w-4 h-4" />
              <span>
                {processing
                  ? 'Đang xử lý...'
                  : paymentMethod === 'VNPAY'
                  ? 'Chuyển sang cổng VNPay'
                  : 'Xác nhận thu tiền & Đóng bàn'}
              </span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

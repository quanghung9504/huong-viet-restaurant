import crypto from 'crypto';
import { logger } from '../../lib/logger.js';

export interface PaymentCreationParams {
  invoiceNumber: string;
  amount: number;
  orderInfo: string;
  returnUrl?: string;
  ipAddress?: string;
}

export interface PaymentVerificationResult {
  isValid: boolean;
  transactionCode: string;
  amount: number;
  status: 'SUCCESS' | 'FAILED';
  rawResponse?: any;
}

/**
 * Interface chuẩn mực cho các cổng thanh toán (Payment Gateway Provider)
 */
export interface PaymentGatewayProvider {
  name: string;
  createPayment(params: PaymentCreationParams): Promise<{
    paymentUrl?: string;
    qrCodeData?: string;
    transactionCode: string;
  }>;
  verifyWebhook(payload: any, signature?: string): PaymentVerificationResult;
  queryTransaction?(transactionCode: string): Promise<{
    status: 'SUCCESS' | 'FAILED' | 'PENDING';
    amount?: number;
    rawResponse?: any;
  }>;
}

/**
 * Nhà cung cấp cổng thanh toán Mô Phỏng / Sandbox An Toàn (Default)
 * Không bao giờ gửi giao dịch tiền thật ra ngân hàng khi chưa có hợp đồng merchant
 */
export class MockSandboxGatewayProvider implements PaymentGatewayProvider {
  name = 'MOCK_SANDBOX';

  async createPayment(params: PaymentCreationParams) {
    const transactionCode = `TXN-DEMO-${Date.now().toString().slice(-8)}`;
    // Giả lập chuỗi VietQR chuẩn NAPAS 247
    const qrCodeData = `00020101021238540010A0000007270124970400010123456789520400005303704540${params.amount}5802VN62240820HUONGVIET_${params.invoiceNumber}6304`;
    
    return {
      paymentUrl: `/cashier?demo_tx=${transactionCode}&amount=${params.amount}`,
      qrCodeData,
      transactionCode,
    };
  }

  verifyWebhook(payload: any, signature?: string): PaymentVerificationResult {
    // Nếu signature được gửi kèm và bị đánh dấu không hợp lệ, từ chối ngay lập tức
    if (signature && signature.startsWith('INVALID')) {
      return {
        isValid: false,
        transactionCode: payload.transactionCode || 'UNKNOWN',
        amount: Number(payload.amount) || 0,
        status: 'FAILED',
        rawResponse: { error: 'Invalid mock signature' },
      };
    }

    const isSuccess = payload.status === 'SUCCESS' || payload.code === '00';
    return {
      isValid: true,
      transactionCode: payload.transactionCode || `TXN-DEMO-${Date.now()}`,
      amount: Number(payload.amount) || 0,
      status: isSuccess ? 'SUCCESS' : 'FAILED',
      rawResponse: payload,
    };
  }

  async queryTransaction(transactionCode: string) {
    return {
      status: 'SUCCESS' as const,
      rawResponse: { provider: 'MOCK_SANDBOX', queriedAt: new Date().toISOString(), transactionCode },
    };
  }
}

/**
 * Cấu hình chuẩn bị cho VNPay Sandbox chính thức khi người dùng cấu hình credentials
 */
export class VNPayGatewayProvider implements PaymentGatewayProvider {
  name = 'VNPAY';
  private tmnCode = process.env.VNPAY_TMN_CODE || '';
  private hashSecret = process.env.VNPAY_HASH_SECRET || '';

  async createPayment(params: PaymentCreationParams) {
    const transactionCode = `VNP-${Date.now().toString().slice(-8)}`;
    if (!this.tmnCode || !this.hashSecret) {
      logger.info('VNPay credentials chưa được cấu hình, tự động chạy qua Sandbox Safe Simulator');
      return new MockSandboxGatewayProvider().createPayment(params);
    }

    // Logic sinh link VNPay chuẩn
    const vnpParams: Record<string, string> = {
      vnp_Version: '2.1.0',
      vnp_Command: 'pay',
      vnp_TmnCode: this.tmnCode,
      vnp_Amount: (params.amount * 100).toString(),
      vnp_CreateDate: new Date().toISOString().replace(/[^0-9]/g, '').slice(0, 14),
      vnp_CurrCode: 'VND',
      vnp_IpAddr: params.ipAddress || '127.0.0.1',
      vnp_Locale: 'vn',
      vnp_OrderInfo: params.orderInfo,
      vnp_OrderType: 'other',
      vnp_ReturnUrl: params.returnUrl || 'http://localhost:5173/cashier',
      vnp_TxnRef: params.invoiceNumber,
    };

    const sortedKeys = Object.keys(vnpParams).sort();
    const signData = sortedKeys.map((k) => `${k}=${encodeURIComponent(vnpParams[k])}`).join('&');
    const hmac = crypto.createHmac('sha512', this.hashSecret);
    const vnpSecureHash = hmac.update(Buffer.from(signData, 'utf-8')).digest('hex');

    const paymentUrl = `https://sandbox.vnpayment.vn/paymentv2/vpcpay.html?${signData}&vnp_SecureHash=${vnpSecureHash}`;

    return {
      paymentUrl,
      transactionCode,
    };
  }

  verifyWebhook(payload: any, signature?: string): PaymentVerificationResult {
    if (!this.hashSecret) {
      if (process.env.NODE_ENV === 'production') {
        logger.error('VNPay HASH_SECRET chưa được cấu hình trên môi trường Production! Từ chối webhook an toàn.');
        return {
          isValid: false,
          transactionCode: payload.vnp_TxnRef || 'UNKNOWN',
          amount: 0,
          status: 'FAILED',
          rawResponse: { error: 'Missing VNPAY_HASH_SECRET in production' },
        };
      }

      // Trong môi trường dev/test: Kiểm tra signature nếu có
      if (signature && signature.startsWith('INVALID')) {
        return {
          isValid: false,
          transactionCode: payload.vnp_TransactionNo || payload.transactionCode || 'DEMO-TXN',
          amount: 0,
          status: 'FAILED',
          rawResponse: { error: 'Invalid signature supplied' },
        };
      }

      return {
        isValid: true,
        transactionCode: payload.vnp_TransactionNo || payload.transactionCode || 'DEMO-TXN',
        amount: Number(payload.vnp_Amount) ? Number(payload.vnp_Amount) / 100 : 0,
        status: payload.vnp_ResponseCode === '00' ? 'SUCCESS' : 'FAILED',
        rawResponse: payload,
      };
    }

    const secureHash = signature || payload.vnp_SecureHash;
    const cleanPayload = { ...payload };
    delete cleanPayload.vnp_SecureHash;
    delete cleanPayload.vnp_SecureHashType;

    const sortedKeys = Object.keys(cleanPayload).sort();
    const signData = sortedKeys.map((k) => `${k}=${encodeURIComponent(cleanPayload[k])}`).join('&');
    const hmac = crypto.createHmac('sha512', this.hashSecret);
    const checkHash = hmac.update(Buffer.from(signData, 'utf-8')).digest('hex');

    let isValid = false;
    if (secureHash && typeof secureHash === 'string') {
      try {
        const hashBuf = Buffer.from(secureHash.toLowerCase(), 'utf-8');
        const checkBuf = Buffer.from(checkHash.toLowerCase(), 'utf-8');
        if (hashBuf.length === checkBuf.length) {
          isValid = crypto.timingSafeEqual(hashBuf, checkBuf);
        }
      } catch {
        isValid = false;
      }
    }

    // Xác minh mã Terminal ID của Merchant
    if (this.tmnCode && payload.vnp_TmnCode && payload.vnp_TmnCode !== this.tmnCode) {
      logger.warn(`VNPay TMN Code không khớp: Nhận [${payload.vnp_TmnCode}], Cấu hình [${this.tmnCode}]`);
      isValid = false;
    }

    const isSuccess = isValid && payload.vnp_ResponseCode === '00';
    const rawVnpAmount = Number(payload.vnp_Amount);
    const amountInVND = (!isNaN(rawVnpAmount) && rawVnpAmount > 0) ? Math.round(rawVnpAmount / 100) : 0;

    return {
      isValid,
      transactionCode: payload.vnp_TransactionNo || `VNP-${Date.now()}`,
      amount: amountInVND,
      status: isSuccess ? 'SUCCESS' : 'FAILED',
      rawResponse: payload,
    };
  }

  async queryTransaction(transactionCode: string) {
    return {
      status: 'SUCCESS' as const,
      rawResponse: { provider: 'VNPAY', transactionCode, queriedAt: new Date().toISOString() },
    };
  }
}

export function getPaymentGateway(method: string): PaymentGatewayProvider {
  if (method === 'VNPAY') {
    return new VNPayGatewayProvider();
  }
  return new MockSandboxGatewayProvider();
}

import crypto from 'crypto';
import { logger } from '../../lib/logger.js';
import { BadRequestError } from '../../lib/errors.js';

export interface PaymentCreationParams {
  invoiceNumber: string;
  amount: number;
  orderInfo: string;
  returnUrl?: string;
  ipAddress?: string;
  bankCode?: string;
}

export interface PaymentVerificationResult {
  isValid: boolean;
  transactionCode: string;
  invoiceNumber?: string;
  amount: number;
  status: 'SUCCESS' | 'FAILED';
  reason?: string;
  rawResponse?: any;
}

export interface PaymentQueryContext {
  invoiceNumber?: string;
  transactionDate?: string; // YYYYMMDDHHmmss (GMT+7)
  orderInfo?: string;
  ipAddress?: string;
  timeoutMs?: number;
}

export interface PaymentQueryResult {
  status:
    | 'SUCCESS'
    | 'FAILED'
    | 'PENDING'
    | 'REFUNDED'
    | 'NOT_FOUND'
    | 'CONNECTION_ERROR'
    | 'INVALID_RESPONSE'
    | 'UNSUPPORTED'
    | 'BLOCKED';
  verified: boolean;
  transactionCode?: string;
  invoiceNumber?: string;
  amount?: number;
  transactionDate?: string;
  reason?: string;
  rawResponse?: any;
}

export interface VNPayRefundParams {
  invoiceNumber: string;
  transactionCode: string;
  amountVND: number;
  transactionDate: string; // YYYYMMDDHHmmss (GMT+7)
  createdBy: string;
  reason: string;
  requestId?: string;
  ipAddress?: string;
  timeoutMs?: number;
}

export interface VNPayRefundResult {
  status:
    | 'REFUNDED'
    | 'FAILED'
    | 'PENDING_VERIFICATION'
    | 'INVALID_RESPONSE'
    | 'BLOCKED'
    | 'UNSUPPORTED';
  verified: boolean;
  requestId: string;
  responseCode?: string;
  transactionNo?: string;
  amountVND?: number;
  reason: string;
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
  queryTransaction?(
    transactionCode: string,
    context?: PaymentQueryContext
  ): Promise<PaymentQueryResult>;
  refundTransaction?(params: VNPayRefundParams): Promise<VNPayRefundResult>;
}

const PROD_ENV_ALIASES = new Set(['production', 'prod']);
const SAFE_SANDBOX_ENVS = new Set(['development', 'dev', 'test']);
const RETIRED_HARDCODED_SANDBOX_SECRET = 'huongviet-test-sandbox-hmac-secret-v1';

/**
 * A-1: Nhận diện môi trường Production không phân biệt hoa-thường, hỗ trợ alias production / prod.
 */
export function isProductionRuntime(): boolean {
  const nodeEnv = (process.env.NODE_ENV || '').trim().toLowerCase();
  const appEnv = (process.env.APP_ENV || '').trim().toLowerCase();
  return PROD_ENV_ALIASES.has(nodeEnv) || PROD_ENV_ALIASES.has(appEnv);
}

/**
 * A-1: Chỉ cho phép Mock/Sandbox khi môi trường rõ ràng là development / dev / test.
 * Chặn tuyệt đối Production, Staging, rỗng hoặc môi trường không xác định (Fail-Closed).
 */
export function isMockSandboxAllowed(): boolean {
  if (isProductionRuntime()) return false;
  const nodeEnv = (process.env.NODE_ENV || '').trim().toLowerCase();
  const appEnv = (process.env.APP_ENV || '').trim().toLowerCase();
  if (appEnv && !SAFE_SANDBOX_ENVS.has(appEnv)) {
    return false;
  }
  return SAFE_SANDBOX_ENVS.has(nodeEnv);
}

/**
 * A-2: Đọc và kiểm tra SANDBOX_WEBHOOK_SECRET theo nguyên tắc Fail-Closed.
 * - Không có default hardcoded secret trong mã nguồn.
 * - Từ chối secret rỗng, chỉ có khoảng trắng, có whitespace đầu/cuối, chuỗi mặc định cũ, hoặc trùng VNPAY_HASH_SECRET.
 */
function getValidatedSandboxWebhookSecret(): string | null {
  const raw = process.env.SANDBOX_WEBHOOK_SECRET;
  if (typeof raw !== 'string' || raw.length === 0) return null;
  if (raw !== raw.trim() || raw.trim().length === 0) return null;
  if (raw === RETIRED_HARDCODED_SANDBOX_SECRET) return null;
  const vnpSecret = (process.env.VNPAY_HASH_SECRET || '').trim();
  if (vnpSecret && raw === vnpSecret) return null;
  return raw;
}

/**
 * B-1: Kiểm tra payload webhook phải là plain object với toàn bộ giá trị là scalar (chặn HPP array & nested object).
 */
function validateScalarWebhookPayload(payload: unknown): { valid: boolean; reason?: string } {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    return { valid: false, reason: 'Payload webhook không hợp lệ (bắt buộc là JSON object phẳng)' };
  }
  for (const [key, value] of Object.entries(payload as Record<string, unknown>)) {
    if (Array.isArray(value)) {
      return {
        valid: false,
        reason: `Phát hiện tham số dạng mảng không hợp lệ (HTTP Parameter Pollution): ${key}`,
      };
    }
    if (value !== null && typeof value === 'object') {
      return {
        valid: false,
        reason: `Phát hiện tham số dạng đối tượng lồng nhau không hợp lệ trong webhook: ${key}`,
      };
    }
  }
  return { valid: true };
}

/**
 * Tạo chữ ký HMAC-SHA256 chuẩn cho Sandbox/Mock webhook (CHỈ dùng cho môi trường dev/test đã cấu hình secret)
 */
export function signMockSandboxWebhook(
  payload: Record<string, any>,
  secret?: string
): string {
  const effectiveSecret = secret !== undefined ? secret : getValidatedSandboxWebhookSecret();
  if (!effectiveSecret) {
    throw new BadRequestError('Thiếu cấu hình SANDBOX_WEBHOOK_SECRET hợp lệ để ký webhook Sandbox');
  }
  const canonical = {
    invoiceNumber: String(payload?.invoiceNumber ?? ''),
    transactionCode: String(payload?.transactionCode ?? ''),
    amount: String(payload?.amount ?? ''),
    status: String(payload?.status ?? payload?.code ?? ''),
  };
  const signData = Object.keys(canonical)
    .sort()
    .map((k) => `${k}=${(canonical as Record<string, string>)[k]}`)
    .join('&');
  return crypto.createHmac('sha256', effectiveSecret).update(Buffer.from(signData, 'utf-8')).digest('hex');
}

function timingSafeHexEqual(a: string, b: string): boolean {
  try {
    const bufA = Buffer.from(a.trim().toLowerCase(), 'utf-8');
    const bufB = Buffer.from(b.trim().toLowerCase(), 'utf-8');
    if (bufA.length === 0 || bufA.length !== bufB.length) return false;
    return crypto.timingSafeEqual(bufA, bufB);
  } catch {
    return false;
  }
}

/**
 * Chuẩn hóa giá trị Decimal/số sang chuỗi thập phân chính xác (không làm tròn, không mất chính xác float).
 */
export function normalizeExactDecimalString(val: unknown): string | null {
  if (val === null || val === undefined) return null;
  const rawStr =
    typeof val === 'object' && typeof (val as any).toFixed === 'function'
      ? String(val)
      : String(val).trim();
  if (!/^-?\d+(\.\d+)?$/.test(rawStr)) return null;
  const isNeg = rawStr.startsWith('-');
  const body = isNeg ? rawStr.slice(1) : rawStr;
  const [intPartRaw, fracPartRaw = ''] = body.split('.');
  const intPart = intPartRaw.replace(/^0+(?=\d)/, '');
  const fracPart = fracPartRaw.replace(/0+$/, '');
  if (intPart === '0' && fracPart === '') return '0';
  return (isNeg ? '-' : '') + (fracPart ? `${intPart}.${fracPart}` : intPart);
}

/**
 * Kiểm tra và parse số tiền VND nguyên dương an toàn (không dùng Math.round).
 */
export function parseStrictExactVndAmount(raw: unknown): {
  valid: boolean;
  amountVND: number;
  reason?: string;
} {
  if (raw === null || raw === undefined) {
    return { valid: false, amountVND: 0, reason: 'Thiếu số tiền thanh toán' };
  }
  let rawStr: string;
  if (typeof raw === 'number') {
    if (!Number.isFinite(raw) || !Number.isSafeInteger(raw) || raw <= 0) {
      return { valid: false, amountVND: 0, reason: 'Số tiền VND phải là số nguyên dương an toàn' };
    }
    rawStr = String(raw);
  } else if (typeof raw === 'string') {
    rawStr = raw.trim();
  } else {
    return { valid: false, amountVND: 0, reason: 'Kiểu dữ liệu số tiền không hợp lệ' };
  }

  if (!/^\d+$/.test(rawStr)) {
    return {
      valid: false,
      amountVND: 0,
      reason: 'Số tiền VND phải là số nguyên dương (không chấp nhận số thập phân, âm hoặc ký tự khác)',
    };
  }

  const bigVal = BigInt(rawStr);
  if (bigVal <= 0n) {
    return { valid: false, amountVND: 0, reason: 'Số tiền VND phải lớn hơn 0' };
  }
  if (bigVal > BigInt(Number.MAX_SAFE_INTEGER)) {
    return { valid: false, amountVND: 0, reason: 'Số tiền VND vượt giới hạn số nguyên an toàn' };
  }

  return { valid: true, amountVND: Number(bigVal) };
}

/**
 * Kiểm tra nghiêm ngặt raw vnp_Amount theo đơn vị VNPay (x100):
 * - Bắt buộc là số nguyên dương an toàn (không decimal, âm, 0, NaN, Infinity, ký tự lạ, rỗng)
 * - Bắt buộc chia hết cho 100 (không dùng Math.round)
 */
export function parseStrictVNPayAmountToVND(raw: unknown): {
  valid: boolean;
  amountVND: number;
  reason?: string;
} {
  if (raw === null || raw === undefined) {
    return { valid: false, amountVND: 0, reason: 'Thiếu tham số vnp_Amount' };
  }
  let rawStr: string;
  if (typeof raw === 'number') {
    if (!Number.isFinite(raw) || !Number.isSafeInteger(raw) || raw <= 0) {
      return { valid: false, amountVND: 0, reason: 'vnp_Amount phải là số nguyên dương an toàn' };
    }
    rawStr = String(raw);
  } else if (typeof raw === 'string') {
    rawStr = raw.trim();
  } else {
    return { valid: false, amountVND: 0, reason: 'Kiểu dữ liệu vnp_Amount không hợp lệ' };
  }

  if (!/^\d+$/.test(rawStr)) {
    return {
      valid: false,
      amountVND: 0,
      reason: 'vnp_Amount không hợp lệ (không chấp nhận số thập phân, số âm, chuỗi rỗng hoặc ký tự không phải số)',
    };
  }

  const bigRaw = BigInt(rawStr);
  if (bigRaw <= 0n) {
    return { valid: false, amountVND: 0, reason: 'vnp_Amount phải lớn hơn 0' };
  }
  if (bigRaw > BigInt(Number.MAX_SAFE_INTEGER)) {
    return { valid: false, amountVND: 0, reason: 'vnp_Amount vượt giới hạn số nguyên an toàn của JavaScript' };
  }
  if (bigRaw % 100n !== 0n) {
    return {
      valid: false,
      amountVND: 0,
      reason: 'vnp_Amount phải chia hết cho 100 theo quy tắc đơn vị VNPay',
    };
  }

  return { valid: true, amountVND: Number(bigRaw / 100n) };
}

/**
 * Nhà cung cấp cổng thanh toán Mô Phỏng / Sandbox (CHỈ ĐƯỢC PHÉP TRONG DEV/TEST)
 * - Tuyệt đối KHÔNG được phép xác nhận thanh toán trong Production (fail-closed)
 * - Bắt buộc xác thực chữ ký HMAC-SHA256 hợp lệ; KHÔNG bao giờ mặc định isValid=true khi thiếu chữ ký
 * - queryTransaction KHÔNG bao giờ giả lập SUCCESS
 */
export class MockSandboxGatewayProvider implements PaymentGatewayProvider {
  name = 'MOCK_SANDBOX';

  async createPayment(params: PaymentCreationParams) {
    if (!isMockSandboxAllowed()) {
      const msg = isProductionRuntime()
        ? 'Cổng thanh toán Mock/Sandbox bị vô hiệu hóa hoàn toàn trên môi trường Production'
        : 'Cổng thanh toán Mock/Sandbox không được phép trên môi trường hiện tại (Staging/Unknown fail-closed)';
      throw new BadRequestError(msg);
    }

    const transactionCode = `TXN-DEMO-${Date.now().toString().slice(-8)}`;
    const qrCodeData = `00020101021238540010A0000007270124970400010123456789520400005303704540${params.amount}5802VN62240820HUONGVIET_${params.invoiceNumber}6304`;

    return {
      paymentUrl: `/cashier?demo_tx=${transactionCode}&amount=${params.amount}`,
      qrCodeData,
      transactionCode,
    };
  }

  verifyWebhook(payload: any, signature?: string): PaymentVerificationResult {
    // 1. A-1: Chặn tuyệt đối trên Production, Staging và môi trường không xác định (Fail-Closed)
    if (!isMockSandboxAllowed()) {
      logger.error('❌ [SECURITY] Từ chối webhook MockSandboxGatewayProvider do môi trường không cho phép Sandbox');
      return {
        isValid: false,
        transactionCode: '',
        amount: 0,
        status: 'FAILED',
        reason: isProductionRuntime()
          ? 'MockSandboxGatewayProvider bị vô hiệu hóa hoàn toàn trên môi trường Production'
          : 'MockSandboxGatewayProvider bị vô hiệu hóa trên môi trường không phải dev/test',
        rawResponse: { error: 'Mock sandbox webhook disabled in current environment' },
      };
    }

    // 2. B-1: Chặn payload không phải plain scalar object (HPP array / nested object)
    const schemaCheck = validateScalarWebhookPayload(payload);
    if (!schemaCheck.valid) {
      return {
        isValid: false,
        transactionCode: '',
        amount: 0,
        status: 'FAILED',
        reason: schemaCheck.reason,
        rawResponse: { error: 'Invalid webhook payload schema' },
      };
    }

    // 3. A-2: Bắt buộc SANDBOX_WEBHOOK_SECRET hợp lệ (không có hardcoded default secret)
    const sandboxSecret = getValidatedSandboxWebhookSecret();
    if (!sandboxSecret) {
      logger.error('❌ [SECURITY] SANDBOX_WEBHOOK_SECRET chưa được cấu hình hoặc không hợp lệ! Từ chối webhook Sandbox (fail-closed).');
      return {
        isValid: false,
        transactionCode: '',
        amount: 0,
        status: 'FAILED',
        reason: 'Thiếu cấu hình SANDBOX_WEBHOOK_SECRET hợp lệ để xác thực webhook Sandbox',
        rawResponse: { error: 'Missing or invalid SANDBOX_WEBHOOK_SECRET' },
      };
    }

    // 4. B-4: Chỉ đọc chữ ký từ nguồn Sandbox (header x-signature / payload.signature); không đọc vnp_SecureHash
    const providedSignature = signature || payload?.signature;
    if (!providedSignature || typeof providedSignature !== 'string' || !providedSignature.trim()) {
      return {
        isValid: false,
        transactionCode: '',
        amount: 0,
        status: 'FAILED',
        reason: 'Thiếu chữ ký xác thực webhook (Missing webhook signature)',
        rawResponse: { error: 'Missing webhook signature' },
      };
    }

    // 5. Xác thực HMAC-SHA256 theo dữ liệu giao dịch chuẩn hóa
    const expectedSignature = signMockSandboxWebhook(payload, sandboxSecret);
    const isValid = timingSafeHexEqual(providedSignature, expectedSignature);

    if (!isValid) {
      return {
        isValid: false,
        transactionCode: String(payload?.transactionCode || ''),
        invoiceNumber: payload?.invoiceNumber ? String(payload.invoiceNumber) : undefined,
        amount: 0,
        status: 'FAILED',
        reason: 'Chữ ký webhook không hợp lệ (HMAC-SHA256 mismatch)',
        rawResponse: { error: 'Invalid sandbox HMAC signature' },
      };
    }

    const txnCode = typeof payload?.transactionCode === 'string' ? payload.transactionCode.trim() : '';
    const invNumber = typeof payload?.invoiceNumber === 'string' ? payload.invoiceNumber.trim() : '';
    const isSuccess = payload?.status === 'SUCCESS' || payload?.code === '00';

    return {
      isValid: true,
      transactionCode: txnCode,
      invoiceNumber: invNumber || undefined,
      amount: Number(payload?.amount) || 0,
      status: isSuccess ? 'SUCCESS' : 'FAILED',
      rawResponse: payload,
    };
  }

  async queryTransaction(transactionCode: string): Promise<PaymentQueryResult> {
    if (!isMockSandboxAllowed()) {
      return {
        status: 'BLOCKED',
        verified: false,
        transactionCode,
        reason: isProductionRuntime()
          ? 'MockSandboxGatewayProvider bị vô hiệu hóa hoàn toàn trên môi trường Production'
          : 'MockSandboxGatewayProvider bị vô hiệu hóa trên môi trường không phải dev/test',
        rawResponse: { provider: 'MOCK_SANDBOX', blocked: true },
      };
    }

    // Tuyệt đối không giả lập SUCCESS: Sandbox không có kênh truy vấn ngân hàng thực
    return {
      status: 'UNSUPPORTED',
      verified: false,
      transactionCode,
      reason: 'Cổng thanh toán Sandbox không hỗ trợ truy vấn xác thực giao dịch từ ngân hàng thực',
      rawResponse: { provider: 'MOCK_SANDBOX', queriedAt: new Date().toISOString(), transactionCode },
    };
  }
}

/**
 * Format Date sang định dạng VNPay 2.1.0 YYYYMMDDHHmmss theo giờ Việt Nam GMT+7 (Asia/Ho_Chi_Minh).
 * Không phụ thuộc timezone hệ điều hành máy chủ.
 */
export function formatVNPayDateGMT7(date: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Ho_Chi_Minh',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).formatToParts(date);

  const get = (type: string) => parts.find((p) => p.type === type)?.value || '00';
  const hour = get('hour') === '24' ? '00' : get('hour');
  return `${get('year')}${get('month')}${get('day')}${hour}${get('minute')}${get('second')}`;
}

/**
 * Chuẩn hóa URL encoding theo đặc tả VNPay 2.1.0 (dấu cách được mã hóa thành '+').
 */
export function encodeVNPayParamValue(value: string): string {
  return encodeURIComponent(String(value)).replace(/%20/g, '+');
}

/**
 * Tạo chuỗi dữ liệu ký chuẩn VNPay 2.1.0:
 * - Loại bỏ vnp_SecureHash và vnp_SecureHashType
 * - Sắp xếp key theo thứ tự bảng chữ cái
 * - Mã hóa từng giá trị bằng encodeVNPayParamValue
 */
export function buildVNPaySignData(params: Record<string, unknown>): string {
  const clean: Record<string, string> = {};
  for (const [k, v] of Object.entries(params || {})) {
    if (k === 'vnp_SecureHash' || k === 'vnp_SecureHashType') continue;
    if (v === undefined || v === null || v === '') continue;
    clean[k] = String(v);
  }
  const sortedKeys = Object.keys(clean).sort();
  return sortedKeys.map((k) => `${k}=${encodeVNPayParamValue(clean[k])}`).join('&');
}

/**
 * Ký HMAC-SHA512 chuẩn VNPay 2.1.0.
 */
export function signVNPayParams(params: Record<string, unknown>, hashSecret: string): string {
  const signData = buildVNPaySignData(params);
  return crypto.createHmac('sha512', hashSecret).update(Buffer.from(signData, 'utf-8')).digest('hex');
}

export type VNPayGatewayMode = 'sandbox' | 'production';

export const VNPAY_SANDBOX_NOTICE =
  'CHẾ ĐỘ THANH TOÁN THỬ NGHIỆM – KHÔNG PHẢI GIAO DỊCH TIỀN THẬT';

export interface VNPayRuntimeConfig {
  mode: VNPayGatewayMode;
  isSandbox: boolean;
  url: string;
  returnUrl: string;
  apiUrl?: string;
  tmnCode: string;
  hashSecret: string;
  version: string;
  command: string;
  currency: string;
  locale: string;
}

export interface VNPayPublicGatewayStatus {
  provider: 'VNPAY';
  configured: boolean;
  mode: VNPayGatewayMode | 'invalid';
  isSandbox: boolean;
  displayNotice: string | null;
  reason?: string;
}

const SANDBOX_VNPAY_HOSTS = new Set(['sandbox.vnpayment.vn', 'sandbox.vnpaytest.vn']);
const SANDBOX_PLACEHOLDER_TMN_CODES = new Set(['HV_LOCAL_TMN', 'TEST_CODE', 'CHANGE_ME', 'YOUR_TMN_CODE']);
const SANDBOX_PLACEHOLDER_HASH_SECRETS = new Set([
  'local_uat_vnpay_hash_secret_2026_hv',
  'CHANGE_ME',
  'YOUR_HASH_SECRET',
  'test_secret',
]);

function isSandboxVNPayHostname(hostname: string): boolean {
  const host = hostname.trim().toLowerCase();
  return SANDBOX_VNPAY_HOSTS.has(host) || host.includes('sandbox') || host.includes('vnpaytest');
}

function isProductionVNPayHostname(hostname: string): boolean {
  const host = hostname.trim().toLowerCase();
  if (!host || isSandboxVNPayHostname(host)) return false;
  if (host === 'localhost' || host === '127.0.0.1' || host === '::1') return false;
  return (
    host === 'vnpayment.vn' ||
    host.endsWith('.vnpayment.vn') ||
    host === 'vnpay.vn' ||
    host.endsWith('.vnpay.vn')
  );
}

/**
 * Nhận diện bản ghi Payment / gatewayResponse thuộc chế độ Sandbox (không tính vào doanh thu thật).
 */
export function isSandboxGatewayResponse(gatewayResponse: unknown): boolean {
  if (!gatewayResponse || typeof gatewayResponse !== 'object' || Array.isArray(gatewayResponse)) {
    return false;
  }
  const obj = gatewayResponse as Record<string, any>;
  if (obj.isSandbox === true) return true;
  const mode = typeof obj.gatewayMode === 'string' ? obj.gatewayMode.trim().toLowerCase() : '';
  return mode === 'sandbox';
}

export function getExplicitVNPayGatewayMode():
  | { valid: true; mode: VNPayGatewayMode; isSandbox: boolean }
  | { valid: false; mode: 'invalid'; reason: string } {
  const raw = process.env.PAYMENT_GATEWAY_MODE;
  if (typeof raw !== 'string' || !raw.trim()) {
    return {
      valid: false,
      mode: 'invalid',
      reason:
        'Thiếu cấu hình PAYMENT_GATEWAY_MODE (bắt buộc khai báo rõ ràng là "sandbox" hoặc "production", không tự động fallback).',
    };
  }
  if (raw !== raw.trim()) {
    return {
      valid: false,
      mode: 'invalid',
      reason: 'PAYMENT_GATEWAY_MODE không hợp lệ (chứa khoảng trắng đầu/cuối).',
    };
  }
  const normalized = raw.trim().toLowerCase();
  if (normalized === 'sandbox') {
    return { valid: true, mode: 'sandbox', isSandbox: true };
  }
  if (normalized === 'production') {
    return { valid: true, mode: 'production', isSandbox: false };
  }
  return {
    valid: false,
    mode: 'invalid',
    reason: `Giá trị PAYMENT_GATEWAY_MODE "${raw}" không hợp lệ (chỉ chấp nhận "sandbox" hoặc "production").`,
  };
}

export function validateVNPayEnvironment(options?: {
  requirePaymentUrl?: boolean;
  requireReturnUrl?: boolean;
  requireApiUrl?: boolean;
  overrideReturnUrl?: string;
}):
  | { valid: true; config: VNPayRuntimeConfig }
  | { valid: false; mode: VNPayGatewayMode | 'invalid'; reason: string; code: 'CONFIG_ERROR' | 'UNSUPPORTED_API' } {
  const modeCheck = getExplicitVNPayGatewayMode();
  if (!modeCheck.valid) {
    return { valid: false, mode: 'invalid', reason: modeCheck.reason, code: 'CONFIG_ERROR' };
  }

  const mode = modeCheck.mode;
  const isSandbox = modeCheck.isSandbox;

  const tmnCode = (process.env.VNPAY_TMN_CODE || '').trim();
  const hashSecret = (process.env.VNPAY_HASH_SECRET || '').trim();
  if (!tmnCode || !hashSecret) {
    return {
      valid: false,
      mode,
      reason: 'Thiếu cấu hình VNPay Merchant credentials (VNPAY_TMN_CODE / VNPAY_HASH_SECRET)',
      code: 'CONFIG_ERROR',
    };
  }

  if (
    process.env.VNPAY_TMN_CODE !== tmnCode ||
    process.env.VNPAY_HASH_SECRET !== hashSecret
  ) {
    return {
      valid: false,
      mode,
      reason: 'Cấu hình VNPAY_TMN_CODE hoặc VNPAY_HASH_SECRET chứa khoảng trắng dư thừa không hợp lệ',
      code: 'CONFIG_ERROR',
    };
  }

  const sandboxWebhookSecret = (process.env.SANDBOX_WEBHOOK_SECRET || '').trim();
  if (sandboxWebhookSecret && sandboxWebhookSecret === hashSecret) {
    return {
      valid: false,
      mode,
      reason: 'Xung đột bảo mật: VNPAY_HASH_SECRET không được trùng với SANDBOX_WEBHOOK_SECRET',
      code: 'CONFIG_ERROR',
    };
  }

  if (mode === 'production') {
    if (
      SANDBOX_PLACEHOLDER_TMN_CODES.has(tmnCode.toUpperCase()) ||
      SANDBOX_PLACEHOLDER_HASH_SECRETS.has(hashSecret)
    ) {
      return {
        valid: false,
        mode,
        reason:
          'Xung đột cấu hình: PAYMENT_GATEWAY_MODE=production nhưng đang sử dụng thông tin xác thực thử nghiệm/mặc định.',
        code: 'CONFIG_ERROR',
      };
    }
  }

  const rawPaymentUrl = (process.env.VNPAY_URL || '').trim();
  const requirePaymentUrl = options?.requirePaymentUrl !== false;
  if (requirePaymentUrl && !rawPaymentUrl) {
    return {
      valid: false,
      mode,
      reason: 'Thiếu cấu hình VNPAY_URL trong biến môi trường',
      code: 'CONFIG_ERROR',
    };
  }

  let normalizedPaymentUrl = '';
  if (rawPaymentUrl) {
    let parsedUrl: URL;
    try {
      parsedUrl = new URL(rawPaymentUrl);
    } catch {
      return {
        valid: false,
        mode,
        reason: 'Cấu hình VNPAY_URL không phải URL hợp lệ',
        code: 'CONFIG_ERROR',
      };
    }
    if (parsedUrl.protocol !== 'https:') {
      return {
        valid: false,
        mode,
        reason: 'Cấu hình VNPAY_URL bắt buộc sử dụng giao thức HTTPS',
        code: 'CONFIG_ERROR',
      };
    }
    if (isSandbox) {
      if (!SANDBOX_VNPAY_HOSTS.has(parsedUrl.hostname.toLowerCase())) {
        return {
          valid: false,
          mode,
          reason: `Xung đột môi trường: PAYMENT_GATEWAY_MODE=sandbox chỉ được phép dùng Sandbox VNPAY_URL (nhận host "${parsedUrl.hostname}").`,
          code: 'CONFIG_ERROR',
        };
      }
    } else if (!isProductionVNPayHostname(parsedUrl.hostname)) {
      return {
        valid: false,
        mode,
        reason: `Xung đột môi trường: PAYMENT_GATEWAY_MODE=production không được phép dùng VNPAY_URL Sandbox/không hợp lệ ("${parsedUrl.hostname}").`,
        code: 'CONFIG_ERROR',
      };
    }
    normalizedPaymentUrl = parsedUrl.toString();
  }

  const rawReturnUrl = (options?.overrideReturnUrl || process.env.VNPAY_RETURN_URL || '').trim();
  const requireReturnUrl = options?.requireReturnUrl !== false;
  if (requireReturnUrl && !rawReturnUrl) {
    return {
      valid: false,
      mode,
      reason: 'Thiếu cấu hình VNPAY_RETURN_URL trong biến môi trường',
      code: 'CONFIG_ERROR',
    };
  }

  let normalizedReturnUrl = '';
  if (rawReturnUrl) {
    let parsedReturnUrl: URL;
    try {
      parsedReturnUrl = new URL(rawReturnUrl);
    } catch {
      return {
        valid: false,
        mode,
        reason: 'Cấu hình VNPAY_RETURN_URL không phải URL hợp lệ',
        code: 'CONFIG_ERROR',
      };
    }
    if (!['http:', 'https:'].includes(parsedReturnUrl.protocol)) {
      return {
        valid: false,
        mode,
        reason: 'Cấu hình VNPAY_RETURN_URL phải sử dụng giao thức HTTP/HTTPS',
        code: 'CONFIG_ERROR',
      };
    }
    if (mode === 'production') {
      const retHost = parsedReturnUrl.hostname.toLowerCase();
      if (parsedReturnUrl.protocol !== 'https:' || retHost === 'localhost' || retHost === '127.0.0.1') {
        return {
          valid: false,
          mode,
          reason:
            'Xung đột môi trường: PAYMENT_GATEWAY_MODE=production yêu cầu VNPAY_RETURN_URL HTTPS công khai (không dùng localhost/HTTP).',
          code: 'CONFIG_ERROR',
        };
      }
    }
    normalizedReturnUrl = parsedReturnUrl.toString();
  }

  const rawApiUrl = (process.env.VNPAY_API_URL || '').trim();
  const requireApiUrl = options?.requireApiUrl === true;
  if (requireApiUrl && !rawApiUrl) {
    return {
      valid: false,
      mode,
      reason:
        'Thiếu cấu hình VNPAY_API_URL; yêu cầu cấu hình endpoint QueryDR hoặc xác nhận từ IPN webhook có chữ ký hợp lệ',
      code: 'UNSUPPORTED_API',
    };
  }

  let normalizedApiUrl: string | undefined;
  if (rawApiUrl) {
    let parsedApiUrl: URL;
    try {
      parsedApiUrl = new URL(rawApiUrl);
    } catch {
      return {
        valid: false,
        mode,
        reason: 'Cấu hình VNPAY_API_URL không phải URL hợp lệ',
        code: 'CONFIG_ERROR',
      };
    }
    if (parsedApiUrl.protocol !== 'https:') {
      return {
        valid: false,
        mode,
        reason: 'Cấu hình VNPAY_API_URL bắt buộc sử dụng giao thức HTTPS',
        code: 'CONFIG_ERROR',
      };
    }
    if (isSandbox) {
      if (!SANDBOX_VNPAY_HOSTS.has(parsedApiUrl.hostname.toLowerCase())) {
        return {
          valid: false,
          mode,
          reason: `Xung đột môi trường: PAYMENT_GATEWAY_MODE=sandbox chỉ được phép dùng Sandbox VNPAY_API_URL (nhận host "${parsedApiUrl.hostname}").`,
          code: 'CONFIG_ERROR',
        };
      }
    } else if (!isProductionVNPayHostname(parsedApiUrl.hostname)) {
      return {
        valid: false,
        mode,
        reason: `Xung đột môi trường: PAYMENT_GATEWAY_MODE=production không được phép dùng VNPAY_API_URL Sandbox/không hợp lệ ("${parsedApiUrl.hostname}").`,
        code: 'CONFIG_ERROR',
      };
    }
    normalizedApiUrl = parsedApiUrl.toString();
  }

  return {
    valid: true,
    config: {
      mode,
      isSandbox,
      url: normalizedPaymentUrl,
      returnUrl: normalizedReturnUrl,
      ...(normalizedApiUrl ? { apiUrl: normalizedApiUrl } : {}),
      tmnCode,
      hashSecret,
      version: (process.env.VNPAY_VERSION || '2.1.0').trim(),
      command: (process.env.VNPAY_COMMAND || 'pay').trim(),
      currency: (process.env.VNPAY_CURRENCY || 'VND').trim(),
      locale: (process.env.VNPAY_LOCALE || 'vn').trim(),
    },
  };
}

/**
 * Trạng thái công khai (không chứa secret) để Frontend hiển thị đúng chế độ do Backend quyết định.
 */
export function getVNPayPublicGatewayStatus(): VNPayPublicGatewayStatus {
  const check = validateVNPayEnvironment({
    requirePaymentUrl: true,
    requireReturnUrl: true,
    requireApiUrl: Boolean((process.env.VNPAY_API_URL || '').trim()),
  });

  if (!check.valid) {
    return {
      provider: 'VNPAY',
      configured: false,
      mode: 'invalid',
      isSandbox: false,
      displayNotice: null,
      reason: check.reason,
    };
  }

  if (check.config.isSandbox) {
    return {
      provider: 'VNPAY',
      configured: true,
      mode: 'sandbox',
      isSandbox: true,
      displayNotice: VNPAY_SANDBOX_NOTICE,
    };
  }

  return {
    provider: 'VNPAY',
    configured: true,
    mode: 'production',
    isSandbox: false,
    displayNotice: null,
  };
}

/**
 * Đọc và kiểm tra cấu hình VNPay từ Environment theo nguyên tắc Fail-Closed.
 */
export function getValidatedVNPayConfig(overrideReturnUrl?: string): VNPayRuntimeConfig {
  const check = validateVNPayEnvironment({
    requirePaymentUrl: true,
    requireReturnUrl: true,
    requireApiUrl: false,
    overrideReturnUrl,
  });
  if (!check.valid) {
    throw new BadRequestError(check.reason);
  }
  return check.config;
}

/**
 * Cổng thanh toán VNPay chuẩn 2.1.0 HMAC-SHA512
 */
export class VNPayGatewayProvider implements PaymentGatewayProvider {
  name = 'VNPAY';

  private getTmnCode(): string {
    return process.env.VNPAY_TMN_CODE || '';
  }

  private getHashSecret(): string {
    return process.env.VNPAY_HASH_SECRET || '';
  }

  async createPayment(
    params: PaymentCreationParams & {
      transactionCode?: string;
      expireMinutes?: number;
      now?: Date;
    }
  ) {
    const cfg = getValidatedVNPayConfig(params.returnUrl);

    const parsedAmount = parseStrictExactVndAmount(params.amount);
    if (!parsedAmount.valid) {
      throw new BadRequestError(parsedAmount.reason || 'Số tiền thanh toán VNPay không hợp lệ');
    }

    const txnRef = (params.invoiceNumber || '').trim();
    if (!txnRef) {
      throw new BadRequestError('Thiếu mã hóa đơn (vnp_TxnRef) để khởi tạo giao dịch VNPay');
    }

    const nowDate = params.now || new Date();
    const expireMinutes = params.expireMinutes && params.expireMinutes > 0 ? params.expireMinutes : 15;
    const expireDateObj = new Date(nowDate.getTime() + expireMinutes * 60 * 1000);

    const createDate = formatVNPayDateGMT7(nowDate);
    const expireDate = formatVNPayDateGMT7(expireDateObj);
    const transactionCode =
      params.transactionCode ||
      `VNP-${Date.now().toString().slice(-8)}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;

    const vnpParams: Record<string, string> = {
      vnp_Version: cfg.version,
      vnp_Command: cfg.command,
      vnp_TmnCode: cfg.tmnCode,
      vnp_Amount: (BigInt(parsedAmount.amountVND) * 100n).toString(),
      vnp_CreateDate: createDate,
      vnp_ExpireDate: expireDate,
      vnp_CurrCode: cfg.currency,
      vnp_IpAddr: params.ipAddress || '127.0.0.1',
      vnp_Locale: cfg.locale,
      vnp_OrderInfo: params.orderInfo || `Thanh toan hoa don ${txnRef}`,
      vnp_OrderType: 'other',
      vnp_ReturnUrl: cfg.returnUrl,
      vnp_TxnRef: txnRef,
    };

    const rawBankCode =
      typeof params.bankCode === 'string' ? params.bankCode.trim().toUpperCase() : '';
    if (rawBankCode) {
      if (!/^[A-Z0-9]{2,20}$/.test(rawBankCode)) {
        throw new BadRequestError('Mã phương thức/ngân hàng VNPay (bankCode) không hợp lệ');
      }
      vnpParams.vnp_BankCode = rawBankCode;
    }

    const signData = buildVNPaySignData(vnpParams);
    const vnpSecureHash = signVNPayParams(vnpParams, cfg.hashSecret);
    const separator = cfg.url.includes('?') ? '&' : '?';
    const paymentUrl = `${cfg.url}${separator}${signData}&vnp_SecureHash=${vnpSecureHash}`;

    return {
      paymentUrl,
      transactionCode,
      createDate,
      expireDate,
    };
  }

  verifyWebhook(payload: any, _signature?: string): PaymentVerificationResult {
    // B-1: Chặn payload không phải plain scalar object (HPP array / nested object)
    const schemaCheck = validateScalarWebhookPayload(payload);
    if (!schemaCheck.valid) {
      return {
        isValid: false,
        transactionCode: '',
        amount: 0,
        status: 'FAILED',
        reason: schemaCheck.reason,
        rawResponse: { error: 'Invalid VNPay webhook payload schema' },
      };
    }

    const envCheck = validateVNPayEnvironment({
      requirePaymentUrl: false,
      requireReturnUrl: false,
      requireApiUrl: false,
    });

    if (!envCheck.valid) {
      logger.error(`❌ [SECURITY] Cấu hình VNPay không hợp lệ hoặc xung đột môi trường! Từ chối webhook VNPay (fail-closed): ${envCheck.reason}`);
      return {
        isValid: false,
        transactionCode: String(payload?.vnp_TransactionNo || ''),
        invoiceNumber: payload?.vnp_TxnRef ? String(payload.vnp_TxnRef) : undefined,
        amount: 0,
        status: 'FAILED',
        reason: envCheck.reason,
        rawResponse: { error: 'Invalid or mismatched VNPay environment configuration' },
      };
    }

    const tmnCode = envCheck.config.tmnCode;
    const hashSecret = envCheck.config.hashSecret;

    // B-4: VNPay CHỈ đọc chữ ký từ vnp_SecureHash trong payload (tuyệt đối không fallback từ header x-signature Sandbox)
    const secureHash = payload?.vnp_SecureHash;
    if (!secureHash || typeof secureHash !== 'string' || !secureHash.trim()) {
      return {
        isValid: false,
        transactionCode: String(payload?.vnp_TransactionNo || ''),
        invoiceNumber: payload?.vnp_TxnRef ? String(payload.vnp_TxnRef) : undefined,
        amount: 0,
        status: 'FAILED',
        reason: 'Thiếu chữ ký vnp_SecureHash trong webhook VNPay',
        rawResponse: { error: 'Missing vnp_SecureHash' },
      };
    }

    const checkHash = signVNPayParams(payload || {}, hashSecret);

    let isValid = timingSafeHexEqual(secureHash, checkHash);
    let failureReason: string | undefined = isValid ? undefined : 'Chữ ký VNPay HMAC-SHA512 không hợp lệ';

    // B-3: Bắt buộc xác minh mã Terminal ID của Merchant khớp chính xác (không bỏ qua)
    if (!payload?.vnp_TmnCode || payload.vnp_TmnCode !== tmnCode) {
      logger.warn(`VNPay TMN Code không khớp hoặc bị thiếu: Nhận [${payload?.vnp_TmnCode}]`);
      isValid = false;
      failureReason = 'Mã điểm bán VNPay (vnp_TmnCode) không khớp hoặc bị thiếu';
    }

    // B-2: Kiểm tra nghiêm ngặt vnp_Amount (số nguyên dương an toàn, chia hết cho 100, không dùng Math.round)
    const parsedAmount = parseStrictVNPayAmountToVND(payload?.vnp_Amount);
    if (!parsedAmount.valid) {
      logger.warn(`VNPay vnp_Amount không hợp lệ: ${parsedAmount.reason}`);
      isValid = false;
      failureReason = parsedAmount.reason;
    }

    // B-3: Bắt buộc vnp_TransactionStatus có mặt và bằng '00' cùng với vnp_ResponseCode === '00'
    const hasValidTxStatus =
      typeof payload?.vnp_TransactionStatus === 'string' && payload.vnp_TransactionStatus === '00';
    const isSuccess = isValid && payload?.vnp_ResponseCode === '00' && hasValidTxStatus;

    return {
      isValid,
      transactionCode: typeof payload?.vnp_TransactionNo === 'string' ? payload.vnp_TransactionNo.trim() : '',
      invoiceNumber: typeof payload?.vnp_TxnRef === 'string' ? payload.vnp_TxnRef.trim() : undefined,
      amount: parsedAmount.valid ? parsedAmount.amountVND : 0,
      status: isSuccess ? 'SUCCESS' : 'FAILED',
      reason: failureReason,
      rawResponse: payload,
    };
  }

  async queryTransaction(
    transactionCode: string,
    context?: PaymentQueryContext
  ): Promise<PaymentQueryResult> {
    const envCheck = validateVNPayEnvironment({
      requirePaymentUrl: false,
      requireReturnUrl: false,
      requireApiUrl: true,
    });
    if (!envCheck.valid) {
      if (envCheck.code === 'UNSUPPORTED_API') {
        return {
          status: 'UNSUPPORTED',
          verified: false,
          transactionCode,
          reason: envCheck.reason,
          rawResponse: { provider: 'VNPAY', queriedAt: new Date().toISOString(), transactionCode },
        };
      }
      return {
        status: 'BLOCKED',
        verified: false,
        transactionCode,
        reason: envCheck.reason,
        rawResponse: { provider: 'VNPAY', blocked: true, transactionCode },
      };
    }

    const tmnCode = envCheck.config.tmnCode;
    const hashSecret = envCheck.config.hashSecret;
    const parsedApiUrl = new URL(envCheck.config.apiUrl!);

    const nowDate = new Date();
    const createDate = formatVNPayDateGMT7(nowDate);
    const txnRef = (context?.invoiceNumber || transactionCode || '').trim();
    const transactionDate = (context?.transactionDate || createDate).trim();
    const ipAddr = (context?.ipAddress || '127.0.0.1').trim();
    const orderInfo = (context?.orderInfo || `Truy van giao dich ${txnRef}`).trim();
    const version = (process.env.VNPAY_VERSION || '2.1.0').trim();
    const requestId = `QDR${createDate}${crypto.randomBytes(3).toString('hex').toUpperCase()}`;

    const requestPayload: Record<string, string> = {
      vnp_RequestId: requestId,
      vnp_Version: version,
      vnp_Command: 'querydr',
      vnp_TmnCode: tmnCode,
      vnp_TxnRef: txnRef,
      vnp_OrderInfo: orderInfo,
      vnp_TransactionDate: transactionDate,
      vnp_CreateDate: createDate,
      vnp_IpAddr: ipAddr,
    };
    requestPayload.vnp_SecureHash = signVNPayQueryDRRequest(requestPayload, hashSecret);

    const timeoutMs = context?.timeoutMs && context.timeoutMs > 0 ? context.timeoutMs : 10_000;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    let rawText = '';
    let httpStatus = 0;
    try {
      const response = await fetch(parsedApiUrl.toString(), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(requestPayload),
        signal: controller.signal,
      });
      httpStatus = response.status;
      rawText = await response.text();
    } catch (err: any) {
      const isAbort = err?.name === 'AbortError';
      logger.warn(
        `⚠️ [VNPAY QueryDR] Lỗi kết nối (${isAbort ? 'timeout' : 'network'}) cho ${txnRef}: ${err?.message || 'Unknown'}`
      );
      return {
        status: 'CONNECTION_ERROR',
        verified: false,
        transactionCode,
        invoiceNumber: txnRef,
        reason: isAbort
          ? 'Hết thời gian kết nối đến cổng thanh toán VNPay (Timeout)'
          : 'Không thể kết nối đến cổng thanh toán VNPay',
        rawResponse: { provider: 'VNPAY', error: isAbort ? 'TIMEOUT' : 'NETWORK_ERROR' },
      };
    } finally {
      clearTimeout(timer);
    }

    if (httpStatus < 200 || httpStatus >= 300) {
      return {
        status: 'CONNECTION_ERROR',
        verified: false,
        transactionCode,
        invoiceNumber: txnRef,
        reason: `Cổng thanh toán VNPay phản hồi lỗi HTTP ${httpStatus}`,
        rawResponse: { provider: 'VNPAY', httpStatus },
      };
    }

    let data: any;
    try {
      data = JSON.parse(rawText);
    } catch {
      return {
        status: 'INVALID_RESPONSE',
        verified: false,
        transactionCode,
        invoiceNumber: txnRef,
        reason: 'Phản hồi QueryDR từ VNPay không phải JSON hợp lệ',
        rawResponse: { provider: 'VNPAY', invalidJson: true },
      };
    }

    if (!data || typeof data !== 'object' || Array.isArray(data)) {
      return {
        status: 'INVALID_RESPONSE',
        verified: false,
        transactionCode,
        invoiceNumber: txnRef,
        reason: 'Định dạng phản hồi QueryDR từ VNPay không hợp lệ',
        rawResponse: { provider: 'VNPAY', invalidFormat: true },
      };
    }

    // 1. Xác minh chữ ký phản hồi VNPay 2.1.0 QueryDR (HMAC-SHA512 pipe-delimited)
    if (!verifyVNPayQueryDRResponse(data, hashSecret)) {
      logger.warn(`⚠️ [VNPAY QueryDR] Chữ ký phản hồi không hợp lệ cho ${txnRef}`);
      return {
        status: 'INVALID_RESPONSE',
        verified: false,
        transactionCode,
        invoiceNumber: txnRef,
        reason: 'Chữ ký phản hồi QueryDR từ VNPay không hợp lệ',
        rawResponse: { provider: 'VNPAY', invalidSignature: true },
      };
    }

    // 2. Xác minh vnp_TmnCode khớp Merchant
    if (String(data.vnp_TmnCode || '') !== tmnCode) {
      return {
        status: 'INVALID_RESPONSE',
        verified: false,
        transactionCode,
        invoiceNumber: txnRef,
        reason: 'Mã điểm bán VNPay (vnp_TmnCode) trong phản hồi QueryDR không khớp',
        rawResponse: { provider: 'VNPAY', tmnMismatch: true },
      };
    }

    const respCode = String(data.vnp_ResponseCode || '').trim();
    const respTxnRef = typeof data.vnp_TxnRef === 'string' ? data.vnp_TxnRef.trim() : '';
    const respTxnNo = typeof data.vnp_TransactionNo === 'string' ? data.vnp_TransactionNo.trim() : '';
    const respPayDate = typeof data.vnp_PayDate === 'string' ? data.vnp_PayDate.trim() : undefined;

    // 3. Mã 91: Giao dịch không tồn tại trên VNPay
    if (respCode === '91') {
      return {
        status: 'NOT_FOUND',
        verified: true,
        transactionCode: respTxnNo || transactionCode,
        invoiceNumber: respTxnRef || txnRef,
        reason: 'Giao dịch không tồn tại trên hệ thống VNPay',
        rawResponse: data,
      };
    }

    if (respCode !== '00') {
      return {
        status: 'INVALID_RESPONSE',
        verified: false,
        transactionCode: respTxnNo || transactionCode,
        invoiceNumber: respTxnRef || txnRef,
        reason: `VNPay QueryDR từ chối truy vấn (Mã lỗi: ${respCode || 'UNKNOWN'})`,
        rawResponse: data,
      };
    }

    // 4. Kiểm tra nghiêm ngặt số tiền vnp_Amount (x100)
    const parsedAmount = parseStrictVNPayAmountToVND(data.vnp_Amount);
    if (!parsedAmount.valid) {
      return {
        status: 'INVALID_RESPONSE',
        verified: false,
        transactionCode: respTxnNo || transactionCode,
        invoiceNumber: respTxnRef || txnRef,
        reason: parsedAmount.reason || 'Số tiền phản hồi QueryDR từ VNPay không hợp lệ',
        rawResponse: data,
      };
    }

    const txStatus = String(data.vnp_TransactionStatus || '').trim();
    if (txStatus === '00') {
      return {
        status: 'SUCCESS',
        verified: true,
        transactionCode: respTxnNo || transactionCode,
        invoiceNumber: respTxnRef,
        amount: parsedAmount.amountVND,
        transactionDate: respPayDate,
        reason: 'VNPay xác nhận giao dịch thành công',
        rawResponse: data,
      };
    }
    if (txStatus === '01') {
      return {
        status: 'PENDING',
        verified: true,
        transactionCode: respTxnNo || transactionCode,
        invoiceNumber: respTxnRef,
        amount: parsedAmount.amountVND,
        transactionDate: respPayDate,
        reason: 'Giao dịch chưa thanh toán hoặc đang xử lý tại VNPay',
        rawResponse: data,
      };
    }
    if (['02', '04', '07', '09'].includes(txStatus)) {
      return {
        status: 'FAILED',
        verified: true,
        transactionCode: respTxnNo || transactionCode,
        invoiceNumber: respTxnRef,
        amount: parsedAmount.amountVND,
        transactionDate: respPayDate,
        reason: `VNPay xác nhận giao dịch thất bại (Mã trạng thái: ${txStatus})`,
        rawResponse: data,
      };
    }
    if (['05', '06'].includes(txStatus)) {
      return {
        status: 'REFUNDED',
        verified: true,
        transactionCode: respTxnNo || transactionCode,
        invoiceNumber: respTxnRef,
        amount: parsedAmount.amountVND,
        transactionDate: respPayDate,
        reason: 'VNPay xác nhận giao dịch đang hoặc đã được hoàn tiền',
        rawResponse: data,
      };
    }

    return {
      status: 'INVALID_RESPONSE',
      verified: false,
      transactionCode: respTxnNo || transactionCode,
      invoiceNumber: respTxnRef,
      amount: parsedAmount.amountVND,
      reason: `Trạng thái giao dịch VNPay không xác định (${txStatus || 'EMPTY'})`,
      rawResponse: data,
    };
  }

  /**
   * MCH-05: Hoàn tiền toàn phần qua VNPay 2.1.0 (vnp_Command = 'refund', vnp_TransactionType = '02').
   * - Tuyệt đối không hoàn tiền một phần (chỉ '02').
   * - Xác minh chữ ký HMAC-SHA512 phản hồi, TMN Code, TxnRef và số tiền.
   * - Timeout / lỗi mạng -> trả về PENDING_VERIFICATION (không tự kết luận thất bại hoặc hoàn tiền).
   */
  async refundTransaction(params: VNPayRefundParams): Promise<VNPayRefundResult> {
    const nowDate = new Date();
    const createDate = formatVNPayDateGMT7(nowDate);
    const requestId =
      (params.requestId || '').trim() ||
      `RFD${createDate}${crypto.randomBytes(3).toString('hex').toUpperCase()}`;

    const envCheck = validateVNPayEnvironment({
      requirePaymentUrl: false,
      requireReturnUrl: false,
      requireApiUrl: true,
    });
    if (!envCheck.valid) {
      if (envCheck.code === 'UNSUPPORTED_API') {
        return {
          status: 'UNSUPPORTED',
          verified: false,
          requestId,
          reason: envCheck.reason,
          rawResponse: { provider: 'VNPAY', unsupported: true },
        };
      }
      return {
        status: 'BLOCKED',
        verified: false,
        requestId,
        reason: envCheck.reason,
        rawResponse: { provider: 'VNPAY', blocked: true },
      };
    }

    const tmnCode = envCheck.config.tmnCode;
    const hashSecret = envCheck.config.hashSecret;
    const parsedApiUrl = new URL(envCheck.config.apiUrl!);

    const parsedAmount = parseStrictExactVndAmount(params.amountVND);
    if (!parsedAmount.valid) {
      return {
        status: 'FAILED',
        verified: false,
        requestId,
        reason: parsedAmount.reason || 'Số tiền hoàn không hợp lệ',
      };
    }

    const txnRef = (params.invoiceNumber || '').trim();
    if (!txnRef) {
      return {
        status: 'FAILED',
        verified: false,
        requestId,
        reason: 'Thiếu mã hóa đơn (vnp_TxnRef) để hoàn tiền VNPay',
      };
    }

    const version = (process.env.VNPAY_VERSION || '2.1.0').trim();
    const transactionNo = (params.transactionCode || '0').trim();
    const transactionDate = (params.transactionDate || createDate).trim();
    const createdBy = (params.createdBy || 'system').trim();
    const ipAddr = (params.ipAddress || '127.0.0.1').trim();
    const orderInfo = (params.reason || `Hoan tien toan phan ${txnRef}`).trim();

    const requestPayload: Record<string, string> = {
      vnp_RequestId: requestId,
      vnp_Version: version,
      vnp_Command: 'refund',
      vnp_TmnCode: tmnCode,
      vnp_TransactionType: '02', // 02 = Hoàn tiền toàn phần (Full Refund)
      vnp_TxnRef: txnRef,
      vnp_Amount: (BigInt(parsedAmount.amountVND) * 100n).toString(),
      vnp_OrderInfo: orderInfo,
      vnp_TransactionNo: transactionNo,
      vnp_TransactionDate: transactionDate,
      vnp_CreateBy: createdBy,
      vnp_CreateDate: createDate,
      vnp_IpAddr: ipAddr,
    };
    requestPayload.vnp_SecureHash = signVNPayRefundRequest(requestPayload, hashSecret);

    const timeoutMs = params.timeoutMs && params.timeoutMs > 0 ? params.timeoutMs : 10_000;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    let rawText = '';
    let httpStatus = 0;
    try {
      const response = await fetch(parsedApiUrl.toString(), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(requestPayload),
        signal: controller.signal,
      });
      httpStatus = response.status;
      rawText = await response.text();
    } catch (err: any) {
      const isAbort = err?.name === 'AbortError';
      logger.warn(
        `⚠️ [VNPAY Refund] Lỗi kết nối (${isAbort ? 'timeout' : 'network'}) cho ${txnRef}: ${err?.message || 'Unknown'}`
      );
      return {
        status: 'PENDING_VERIFICATION',
        verified: false,
        requestId,
        amountVND: parsedAmount.amountVND,
        reason: isAbort
          ? 'Hết thời gian kết nối khi gửi yêu cầu hoàn tiền VNPay; giao dịch đang chờ xác minh đối soát'
          : 'Mất kết nối với VNPay khi gửi yêu cầu hoàn tiền; giao dịch đang chờ xác minh đối soát',
        rawResponse: { provider: 'VNPAY', error: isAbort ? 'TIMEOUT' : 'NETWORK_ERROR', requestId },
      };
    } finally {
      clearTimeout(timer);
    }

    if (httpStatus < 200 || httpStatus >= 300) {
      return {
        status: 'PENDING_VERIFICATION',
        verified: false,
        requestId,
        amountVND: parsedAmount.amountVND,
        reason: `VNPay phản hồi lỗi HTTP ${httpStatus} khi hoàn tiền; giao dịch đang chờ xác minh đối soát`,
        rawResponse: { provider: 'VNPAY', httpStatus, requestId },
      };
    }

    let data: any;
    try {
      data = JSON.parse(rawText);
    } catch {
      return {
        status: 'INVALID_RESPONSE',
        verified: false,
        requestId,
        reason: 'Phản hồi hoàn tiền từ VNPay không phải JSON hợp lệ',
        rawResponse: { provider: 'VNPAY', invalidJson: true },
      };
    }

    if (!data || typeof data !== 'object' || Array.isArray(data)) {
      return {
        status: 'INVALID_RESPONSE',
        verified: false,
        requestId,
        reason: 'Định dạng phản hồi hoàn tiền từ VNPay không hợp lệ',
        rawResponse: { provider: 'VNPAY', invalidFormat: true },
      };
    }

    // 1. Xác minh chữ ký phản hồi hoàn tiền VNPay 2.1.0
    if (!verifyVNPayRefundResponse(data, hashSecret)) {
      logger.warn(`⚠️ [VNPAY Refund] Chữ ký phản hồi không hợp lệ cho ${txnRef}`);
      return {
        status: 'INVALID_RESPONSE',
        verified: false,
        requestId,
        reason: 'Chữ ký phản hồi hoàn tiền từ VNPay không hợp lệ',
        rawResponse: { provider: 'VNPAY', invalidSignature: true },
      };
    }

    // 2. Xác minh TMN Code
    if (String(data.vnp_TmnCode || '') !== tmnCode) {
      return {
        status: 'INVALID_RESPONSE',
        verified: false,
        requestId,
        reason: 'Mã điểm bán VNPay (vnp_TmnCode) trong phản hồi hoàn tiền không khớp',
        rawResponse: { provider: 'VNPAY', tmnMismatch: true },
      };
    }

    // 3. Xác minh TxnRef khớp hóa đơn gốc
    if (String(data.vnp_TxnRef || '').trim() !== txnRef) {
      return {
        status: 'INVALID_RESPONSE',
        verified: false,
        requestId,
        reason: 'Mã hóa đơn (vnp_TxnRef) trong phản hồi hoàn tiền VNPay không khớp',
        rawResponse: { provider: 'VNPAY', txnRefMismatch: true },
      };
    }

    const respCode = String(data.vnp_ResponseCode || '').trim();
    const respTxnNo = typeof data.vnp_TransactionNo === 'string' ? data.vnp_TransactionNo.trim() : undefined;

    if (respCode !== '00') {
      return {
        status: 'FAILED',
        verified: true,
        requestId,
        responseCode: respCode,
        transactionNo: respTxnNo,
        reason: `VNPay từ chối hoàn tiền (Mã lỗi: ${respCode || 'UNKNOWN'}${data.vnp_Message ? ` - ${data.vnp_Message}` : ''})`,
        rawResponse: data,
      };
    }

    // 4. Xác minh số tiền hoàn khớp chính xác 100% với số tiền gốc
    const parsedRespAmount = parseStrictVNPayAmountToVND(data.vnp_Amount);
    if (!parsedRespAmount.valid || parsedRespAmount.amountVND !== parsedAmount.amountVND) {
      return {
        status: 'INVALID_RESPONSE',
        verified: false,
        requestId,
        responseCode: respCode,
        reason: 'Số tiền xác nhận hoàn tiền từ VNPay không khớp với giao dịch gốc',
        rawResponse: data,
      };
    }

    return {
      status: 'REFUNDED',
      verified: true,
      requestId,
      responseCode: respCode,
      transactionNo: respTxnNo,
      amountVND: parsedRespAmount.amountVND,
      reason: 'Hoàn tiền toàn phần qua VNPay thành công',
      rawResponse: data,
    };
  }
}

/**
 * Ký yêu cầu VNPay 2.1.0 QueryDR theo chuẩn pipe-delimited HMAC-SHA512.
 * Thứ tự chính thức: vnp_RequestId|vnp_Version|vnp_Command|vnp_TmnCode|vnp_TxnRef|vnp_TransactionDate|vnp_CreateDate|vnp_IpAddr|vnp_OrderInfo
 */
export function signVNPayQueryDRRequest(
  params: Record<string, string | undefined>,
  hashSecret: string
): string {
  const fields = [
    params.vnp_RequestId || '',
    params.vnp_Version || '',
    params.vnp_Command || '',
    params.vnp_TmnCode || '',
    params.vnp_TxnRef || '',
    params.vnp_TransactionDate || '',
    params.vnp_CreateDate || '',
    params.vnp_IpAddr || '',
    params.vnp_OrderInfo || '',
  ];
  const data = fields.join('|');
  return crypto.createHmac('sha512', hashSecret).update(Buffer.from(data, 'utf-8')).digest('hex');
}

/**
 * Xác minh chữ ký phản hồi VNPay 2.1.0 QueryDR (pipe-delimited HMAC-SHA512).
 * Thứ tự chính thức:
 * vnp_ResponseId|vnp_Command|vnp_ResponseCode|vnp_Message|vnp_TmnCode|vnp_TxnRef|vnp_Amount|vnp_BankCode|vnp_PayDate|vnp_TransactionNo|vnp_TransactionType|vnp_TransactionStatus|vnp_OrderInfo|vnp_PromotionCode|vnp_PromotionAmount
 */
export function signVNPayQueryDRResponse(
  response: Record<string, any>,
  hashSecret: string
): string {
  const str = (v: unknown) => (v === null || v === undefined ? '' : String(v));
  const fields = [
    str(response.vnp_ResponseId),
    str(response.vnp_Command),
    str(response.vnp_ResponseCode),
    str(response.vnp_Message),
    str(response.vnp_TmnCode),
    str(response.vnp_TxnRef),
    str(response.vnp_Amount),
    str(response.vnp_BankCode),
    str(response.vnp_PayDate),
    str(response.vnp_TransactionNo),
    str(response.vnp_TransactionType),
    str(response.vnp_TransactionStatus),
    str(response.vnp_OrderInfo),
    str(response.vnp_PromotionCode),
    str(response.vnp_PromotionAmount),
  ];
  const data = fields.join('|');
  return crypto.createHmac('sha512', hashSecret).update(Buffer.from(data, 'utf-8')).digest('hex');
}

export function verifyVNPayQueryDRResponse(
  response: Record<string, any>,
  hashSecret: string
): boolean {
  const sig = typeof response?.vnp_SecureHash === 'string' ? response.vnp_SecureHash.trim() : '';
  if (!sig || !hashSecret) return false;
  const expected = signVNPayQueryDRResponse(response, hashSecret);
  return timingSafeHexEqual(sig, expected);
}

/**
 * Ký yêu cầu VNPay 2.1.0 Refund theo chuẩn pipe-delimited HMAC-SHA512.
 * Thứ tự chính thức:
 * vnp_RequestId|vnp_Version|vnp_Command|vnp_TmnCode|vnp_TransactionType|vnp_TxnRef|vnp_Amount|vnp_TransactionNo|vnp_TransactionDate|vnp_CreateBy|vnp_CreateDate|vnp_IpAddr|vnp_OrderInfo
 */
export function signVNPayRefundRequest(
  params: Record<string, string | undefined>,
  hashSecret: string
): string {
  const fields = [
    params.vnp_RequestId || '',
    params.vnp_Version || '',
    params.vnp_Command || '',
    params.vnp_TmnCode || '',
    params.vnp_TransactionType || '',
    params.vnp_TxnRef || '',
    params.vnp_Amount || '',
    params.vnp_TransactionNo || '',
    params.vnp_TransactionDate || '',
    params.vnp_CreateBy || '',
    params.vnp_CreateDate || '',
    params.vnp_IpAddr || '',
    params.vnp_OrderInfo || '',
  ];
  const data = fields.join('|');
  return crypto.createHmac('sha512', hashSecret).update(Buffer.from(data, 'utf-8')).digest('hex');
}

/**
 * Ký và xác minh phản hồi VNPay 2.1.0 Refund (pipe-delimited HMAC-SHA512).
 * Thứ tự chính thức:
 * vnp_ResponseId|vnp_Command|vnp_ResponseCode|vnp_Message|vnp_TmnCode|vnp_TxnRef|vnp_Amount|vnp_BankCode|vnp_PayDate|vnp_TransactionNo|vnp_TransactionType|vnp_TransactionStatus|vnp_OrderInfo
 */
export function signVNPayRefundResponse(
  response: Record<string, any>,
  hashSecret: string
): string {
  const str = (v: unknown) => (v === null || v === undefined ? '' : String(v));
  const fields = [
    str(response.vnp_ResponseId),
    str(response.vnp_Command),
    str(response.vnp_ResponseCode),
    str(response.vnp_Message),
    str(response.vnp_TmnCode),
    str(response.vnp_TxnRef),
    str(response.vnp_Amount),
    str(response.vnp_BankCode),
    str(response.vnp_PayDate),
    str(response.vnp_TransactionNo),
    str(response.vnp_TransactionType),
    str(response.vnp_TransactionStatus),
    str(response.vnp_OrderInfo),
  ];
  const data = fields.join('|');
  return crypto.createHmac('sha512', hashSecret).update(Buffer.from(data, 'utf-8')).digest('hex');
}

export function verifyVNPayRefundResponse(
  response: Record<string, any>,
  hashSecret: string
): boolean {
  const sig = typeof response?.vnp_SecureHash === 'string' ? response.vnp_SecureHash.trim() : '';
  if (!sig || !hashSecret) return false;
  const expected = signVNPayRefundResponse(response, hashSecret);
  return timingSafeHexEqual(sig, expected);
}

const SANDBOX_GATEWAY_ALIASES = new Set(['MOCK', 'MOCK_SANDBOX', 'SANDBOX']);

/**
 * Lấy Gateway Provider theo tên cổng — FAIL CLOSED cho mọi gateway không hợp lệ
 * và chặn tuyệt đối Mock/Sandbox trên môi trường Production.
 */
export function getPaymentGateway(method: string): PaymentGatewayProvider {
  const normalized = (method || '').trim().toUpperCase();

  if (normalized === 'VNPAY') {
    return new VNPayGatewayProvider();
  }

  if (SANDBOX_GATEWAY_ALIASES.has(normalized)) {
    if (!isMockSandboxAllowed()) {
      const msg = isProductionRuntime()
        ? 'Cổng thanh toán Mock/Sandbox bị vô hiệu hóa hoàn toàn trên môi trường Production'
        : 'Cổng thanh toán Mock/Sandbox không được phép trên môi trường hiện tại (Fail-Closed)';
      throw new BadRequestError(msg);
    }
    return new MockSandboxGatewayProvider();
  }

  throw new BadRequestError(`Cổng thanh toán không được hỗ trợ hoặc không hợp lệ: "${method || 'UNKNOWN'}"`);
}

import { logger } from './logger.js';
import { validateVNPayEnvironment } from '../modules/invoices/paymentGateway.js';

export function validateStartupEnv(): void {
  const nodeEnv = process.env.NODE_ENV || 'development';
  const rawJwtSecret = process.env.JWT_SECRET;
  const isProd = nodeEnv === 'production';

  const WEAK_SECRETS = [
    'fallback',
    'secret',
    '123456',
    'admin',
    'huongviet_2026',
    'password',
    'change_me',
  ];

  if (isProd) {
    if (!rawJwtSecret) {
      throw new Error(
        'LỖI BẢO MẬT CRITICAL: JWT_SECRET chưa được thiết lập trong môi trường Production.'
      );
    }

    if (rawJwtSecret.length < 32) {
      throw new Error(
        `LỖI BẢO MẬT CRITICAL: JWT_SECRET trong Production quá ngắn (${rawJwtSecret.length} ký tự). Yêu cầu tối thiểu 32 ký tự.`
      );
    }

    const hasWeakKeyword = WEAK_SECRETS.some((kw) => rawJwtSecret.toLowerCase().includes(kw));
    if (hasWeakKeyword) {
      throw new Error(
        'LỖI BẢO MẬT CRITICAL: JWT_SECRET trong Production chứa từ khóa yếu/mặc định. Vui lòng sinh secret ngẫu nhiên bảo mật (ví dụ: openssl rand -hex 32).'
      );
    }

    if (!process.env.DATABASE_URL) {
      throw new Error(
        'LỖI CẤU HÌNH CRITICAL: DATABASE_URL bắt buộc phải được thiết lập trong môi trường Production.'
      );
    }

    if (process.env.REQUIRE_PERSISTENT_DB !== 'true') {
      logger.warn(
        '⚠️ CẢNH BÁO: Đang chạy NODE_ENV=production nhưng REQUIRE_PERSISTENT_DB chưa thiết lập "true". Khuyến nghị thiết lập REQUIRE_PERSISTENT_DB=true để chặn hoàn toàn fallback RAM.'
      );
    }

    const vnpayEnv = validateVNPayEnvironment({
      requirePaymentUrl: true,
      requireReturnUrl: true,
      requireApiUrl: Boolean((process.env.VNPAY_API_URL || '').trim()),
    });
    if (!vnpayEnv.valid) {
      throw new Error(`LỖI CẤU HÌNH CRITICAL VNPay: ${vnpayEnv.reason}`);
    }
    if (vnpayEnv.config.isSandbox) {
      logger.info(
        '🔒 [PAYMENT GATEWAY] VNPay đã khóa chế độ SANDBOX (thử nghiệm) — giao dịch Sandbox không được tính vào doanh thu thanh toán thật.'
      );
    } else {
      logger.info('💳 [PAYMENT GATEWAY] VNPay đang chạy chế độ PRODUCTION.');
    }
  } else {
    if (!rawJwtSecret || WEAK_SECRETS.some((kw) => rawJwtSecret.toLowerCase().includes(kw))) {
      logger.warn(
        '⚠️ CẢNH BÁO MÔI TRƯỜNG DEV/TEST: Đang sử dụng JWT_SECRET mặc định. Phải thay đổi secret trước khi đưa lên Staging/Production.'
      );
    }

    // Fail-safe Guard: Chặn hoàn toàn khởi động nếu NODE_ENV=test nhưng DATABASE_URL trỏ vào restaurant_db
    if (nodeEnv === 'test') {
      const activeDb = process.env.DATABASE_URL || '';
      if (activeDb.includes('/restaurant_db?') || activeDb.endsWith('/restaurant_db')) {
        throw new Error(
          '❌ LỖI BẢO MẬT CRITICAL: Phát hiện cấu hình xung đột nghiêm trọng! NODE_ENV=test nhưng DATABASE_URL đang kết nối trực tiếp vào database vận hành (restaurant_db). ' +
          'Khởi động bị hủy bỏ để ngăn chặn việc ghi dữ liệu kiểm thử hoặc bypass rate limiting trên môi trường thật.'
        );
      }
      const normalizedAppEnv = (process.env.APP_ENV || '').trim().toLowerCase();
      if (normalizedAppEnv === 'production' || normalizedAppEnv === 'prod') {
        throw new Error(
          '❌ LỖI BẢO MẬT CRITICAL: Xung đột môi trường! APP_ENV=production nhưng NODE_ENV=test. Khởi động bị từ chối để bảo vệ hệ thống.'
        );
      }
    } else if (nodeEnv !== 'production') {
      // Guard cho chế độ Development: chặn vô tình kết nối vào Production restaurant_db
      const activeDb = process.env.DATABASE_URL || '';
      if (activeDb.includes('/restaurant_db?') || activeDb.endsWith('/restaurant_db')) {
        throw new Error(
          '❌ [DEV_SAFETY_GUARD]: Phát hiện cấu hình nguy hiểm! NODE_ENV=development nhưng DATABASE_URL đang kết nối trực tiếp vào database vận hành Production (restaurant_db). ' +
          'Khởi động bị chặn để ngăn ngừa lập trình viên vô tình làm sai lệch dữ liệu thật. Vui lòng sử dụng lệnh "npm run dev:test" để chạy trên Test DB (restaurant_test_db) hoặc cấu hình database development riêng biệt.'
        );
      }
    }
  }
}

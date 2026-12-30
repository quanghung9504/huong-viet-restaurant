import { Request, Response, NextFunction } from 'express';
import { logger } from '../lib/logger.js';

/**
 * Standard Security Headers Middleware
 * Protects against MIME-type sniffing, Clickjacking, and Cross-Site Scripting
 */
export function securityHeaders(_req: Request, res: Response, next: NextFunction) {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  res.setHeader('X-XSS-Protection', '1; mode=block');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader(
    'Permissions-Policy',
    'geolocation=(), camera=(), microphone=(), payment=()'
  );

  // If in production, enforce Strict-Transport-Security
  if (process.env.NODE_ENV === 'production') {
    res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  }

  next();
}

/**
 * Lightweight In-Memory Sliding-Window Rate Limiter
 * Zero external dependency, robust protection against DoS and credential stuffing
 */
interface RateLimitRecord {
  timestamps: number[];
}

function extractClientIp(req: Request): string {
  const isTrustProxy = Boolean(req.app.get('trust proxy'));
  if (isTrustProxy) {
    const forwarded = req.headers['x-forwarded-for'];
    if (typeof forwarded === 'string') {
      return forwarded.split(',')[0].trim();
    }
    if (Array.isArray(forwarded) && forwarded.length > 0) {
      return forwarded[0].trim();
    }
  }
  return req.socket.remoteAddress || req.ip || 'unknown-ip';
}

export function createRateLimiter(options: {
  windowMs: number;
  maxRequests: number;
  message?: string;
  keyGenerator?: (req: Request) => string;
}) {
  const hits = new Map<string, RateLimitRecord>();
  const { windowMs, maxRequests, message = 'Quá nhiều yêu cầu từ địa chỉ này, vui lòng thử lại sau.' } = options;

  // Cleanup expired entries periodically to prevent memory leak
  setInterval(() => {
    const now = Date.now();
    for (const [key, record] of hits.entries()) {
      record.timestamps = record.timestamps.filter((ts) => now - ts < windowMs);
      if (record.timestamps.length === 0) {
        hits.delete(key);
      }
    }
  }, Math.min(windowMs, 60000)).unref();

  return (req: Request, res: Response, next: NextFunction) => {
    // FAIL-SAFE RATE LIMIT BYPASS:
    // Chỉ bypass khi và chỉ khi:
    // 1. NODE_ENV === 'test'
    // 2. Không có cờ môi trường production (NODE_ENV !== 'production' & APP_ENV !== 'production')
    // 3. Database URL không phải database vận hành (restaurant_db)
    // 4. Request không chỉ định rõ ràng muốn kiểm thử rate limit (không có header x-test-rate-limit)
    const isTestMode = process.env.NODE_ENV === 'test';
    const isProductionMode = process.env.NODE_ENV === 'production' || process.env.APP_ENV === 'production';
    const isOperationalDb = Boolean(
      process.env.DATABASE_URL &&
      (process.env.DATABASE_URL.includes('/restaurant_db?') || process.env.DATABASE_URL.endsWith('/restaurant_db'))
    );

    if (isTestMode && !isProductionMode && !isOperationalDb && !req.headers['x-test-rate-limit']) {
      return next();
    }

    const key = options.keyGenerator ? options.keyGenerator(req) : extractClientIp(req);

    const now = Date.now();
    let record = hits.get(key);
    if (!record) {
      record = { timestamps: [] };
      hits.set(key, record);
    }

    // Filter out timestamps outside window
    record.timestamps = record.timestamps.filter((ts) => now - ts < windowMs);

    const remaining = Math.max(0, maxRequests - record.timestamps.length);
    res.setHeader('X-RateLimit-Limit', maxRequests.toString());
    res.setHeader('X-RateLimit-Remaining', remaining.toString());

    if (record.timestamps.length >= maxRequests) {
      const oldestTs = record.timestamps[0];
      const retryAfterSec = Math.ceil((oldestTs + windowMs - now) / 1000);
      res.setHeader('Retry-After', retryAfterSec.toString());

      logger.warn(`⚠️ Rate limit exceeded for IP/Key [${key}] on ${req.method} ${req.path}`);
      return res.status(429).json({
        success: false,
        message,
        retryAfter: retryAfterSec,
      });
    }

    record.timestamps.push(now);
    next();
  };
}

// Pre-configured rate limiters
export const authRateLimiter = createRateLimiter({
  windowMs: 60 * 1000, // 1 phút
  maxRequests: 10,     // Tối đa 10 lần đăng nhập/đăng ký mỗi phút
  message: 'Bạn đã thử đăng nhập/đăng ký quá nhiều lần. Vui lòng đợi 1 phút trước khi thử lại.',
});

export const publicBookingRateLimiter = createRateLimiter({
  windowMs: 60 * 1000, // 1 phút
  maxRequests: 25,     // Tối đa 25 lượt đặt bàn/phút
  message: 'Hệ thống nhận thấy lưu lượng đặt bàn cao từ thiết bị của bạn. Vui lòng thử lại sau giây lát.',
});

export const lookupReservationRateLimiter = createRateLimiter({
  windowMs: 5 * 60 * 1000, // 5 phút
  maxRequests: 15,         // Giới hạn tra cứu chống dò mã
  message: 'Quý khách đã tra cứu quá nhiều lần liên tiếp. Vui lòng thử lại sau ít phút.',
});

export const generalApiRateLimiter = createRateLimiter({
  windowMs: 60 * 1000, // 1 phút
  maxRequests: 300,    // 300 reqs/phút cho các API thông thường
  message: 'Quá nhiều yêu cầu gửi tới máy chủ. Vui lòng giảm tần suất thao tác.',
});

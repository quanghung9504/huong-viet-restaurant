import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import request from 'supertest';
import express from 'express';
import { createRateLimiter } from '../src/middleware/securityMiddleware.js';
import { validateStartupEnv } from '../src/lib/envValidator.js';

describe('V1.9.6 — Rate Limiting Security & Production Fail-Safe Verification', () => {
  const originalEnv = { ...process.env };

  beforeEach(() => {
    vi.resetModules();
    process.env = { ...originalEnv };
  });

  afterEach(() => {
    process.env = { ...originalEnv };
  });

  it('1. Fail-Safe Startup: Server từ chối khởi động nếu NODE_ENV=test nhưng DATABASE_URL trỏ vào restaurant_db', () => {
    process.env.NODE_ENV = 'test';
    process.env.DATABASE_URL = 'postgresql://postgres:pass@localhost:5432/restaurant_db?schema=public';

    expect(() => {
      validateStartupEnv();
    }).toThrow(/LỖI BẢO MẬT CRITICAL: Phát hiện cấu hình xung đột nghiêm trọng! NODE_ENV=test nhưng DATABASE_URL đang kết nối trực tiếp vào database vận hành/i);
  });

  it('2. Fail-Safe Startup: Server từ chối khởi động nếu APP_ENV=production nhưng NODE_ENV=test', () => {
    process.env.NODE_ENV = 'test';
    process.env.APP_ENV = 'production';
    process.env.DATABASE_URL = 'postgresql://postgres:pass@localhost:5432/restaurant_test_db?schema=public';

    expect(() => {
      validateStartupEnv();
    }).toThrow(/LỖI BẢO MẬT CRITICAL: Xung đột môi trường! APP_ENV=production nhưng NODE_ENV=test/i);
  });

  it('3. Client không thể tự bypass Rate Limiter bằng custom header khi server ở chế độ Production', async () => {
    process.env.NODE_ENV = 'production';
    process.env.APP_ENV = 'production';
    process.env.DATABASE_URL = 'postgresql://postgres:pass@localhost:5432/restaurant_db';

    const testApp = express();
    const limiter = createRateLimiter({
      windowMs: 60 * 1000,
      maxRequests: 3,
      message: 'Rate limit exceeded',
    });

    testApp.get('/test-endpoint', limiter, (req, res) => {
      res.json({ success: true, message: 'ok' });
    });

    // Client gửi các header giả mạo nhằm cố tình bypass rate limiting
    const spoofHeaders = [
      { 'x-bypass-rate-limit': 'true' },
      { 'x-test-mode': 'true' },
      { 'x-env': 'test' },
      { 'x-admin-bypass': '1' },
    ];

    for (const h of spoofHeaders) {
      // Gửi 3 requests đầu tiên (chấp nhận)
      for (let i = 0; i < 3; i++) {
        await request(testApp).get('/test-endpoint').set(h);
      }

      // Request thứ 4 phải bị CHẶN với status 429
      const blockedRes = await request(testApp).get('/test-endpoint').set(h);
      expect(blockedRes.status).toBe(429);
      expect(blockedRes.body.success).toBe(false);
      expect(blockedRes.body.message).toContain('Rate limit exceeded');
    }
  });

  it('4. Fail-safe Middleware: Nếu NODE_ENV=test nhưng DATABASE_URL trỏ vào restaurant_db -> Không cho phép bypass', async () => {
    // Tình huống nguy hiểm: ai đó cố gán NODE_ENV=test trên server production
    process.env.NODE_ENV = 'test';
    process.env.DATABASE_URL = 'postgresql://postgres:pass@localhost:5432/restaurant_db?schema=public';

    const testApp = express();
    const limiter = createRateLimiter({
      windowMs: 60 * 1000,
      maxRequests: 2,
      message: 'Blocked by fail-safe',
    });

    testApp.get('/api-protected', limiter, (req, res) => {
      res.json({ ok: true });
    });

    // 2 request đầu ok
    await request(testApp).get('/api-protected');
    await request(testApp).get('/api-protected');

    // Request thứ 3 phải bị chặn vì đang kết nối restaurant_db, middleware từ chối bypass!
    const res = await request(testApp).get('/api-protected');
    expect(res.status).toBe(429);
    expect(res.body.message).toContain('Blocked by fail-safe');
  });

  it('5. Trong môi trường test có chủ đích (restaurant_test_db), rate limit được bypass để phục vụ browser e2e', async () => {
    process.env.NODE_ENV = 'test';
    process.env.APP_ENV = 'test';
    process.env.DATABASE_URL = 'postgresql://postgres:pass@localhost:5432/restaurant_test_db?schema=public';

    const testApp = express();
    const limiter = createRateLimiter({
      windowMs: 60 * 1000,
      maxRequests: 2,
      message: 'Rate limit exceeded',
    });

    testApp.get('/api-test', limiter, (req, res) => {
      res.json({ ok: true });
    });

    // Gửi 10 requests liên tiếp mà không bị 429
    for (let i = 0; i < 10; i++) {
      const res = await request(testApp).get('/api-test');
      expect(res.status).toBe(200);
      expect(res.body.ok).toBe(true);
    }
  });

  it('6. Khi gửi header x-test-rate-limit trong môi trường test, rate limiting được tái kích hoạt có chủ đích', async () => {
    process.env.NODE_ENV = 'test';
    process.env.DATABASE_URL = 'postgresql://postgres:pass@localhost:5432/restaurant_test_db?schema=public';

    const testApp = express();
    const limiter = createRateLimiter({
      windowMs: 60 * 1000,
      maxRequests: 3,
      message: 'Rate limit test caught',
    });

    testApp.get('/api-rate-test', limiter, (req, res) => {
      res.json({ ok: true });
    });

    // Gửi 3 requests với header x-test-rate-limit
    for (let i = 0; i < 3; i++) {
      await request(testApp).get('/api-rate-test').set('x-test-rate-limit', 'true');
    }

    // Request 4 bị chặn
    const res = await request(testApp).get('/api-rate-test').set('x-test-rate-limit', 'true');
    expect(res.status).toBe(429);
    expect(res.body.message).toContain('Rate limit test caught');
  });
});

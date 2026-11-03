import { describe, it, expect } from 'vitest';
import { prisma, getEffectiveDatabaseUrl, getMaskedDatabaseUrl, isTestEnvironment } from '../src/lib/prisma.js';

describe('DB Isolation & Safety Guard Verification (v1.9.4)', () => {
  it('1. Xác nhận test runner đang ở chế độ TEST và nhận diện đúng môi trường', () => {
    expect(isTestEnvironment()).toBe(true);
  });

  it('2. Xác nhận DATABASE_URL_TEST đang trỏ chính xác vào restaurant_test_db (không phải restaurant_db)', () => {
    const effectiveUrl = getEffectiveDatabaseUrl();
    expect(effectiveUrl).toContain('restaurant_test_db');
    expect(effectiveUrl).not.toContain('/restaurant_db?');
    expect(effectiveUrl).not.toMatch(/\/restaurant_db$/);
  });

  it('3. Xác nhận truy vấn runtime PostgreSQL trả về database thực tế là restaurant_test_db', async () => {
    const result: any = await prisma.$queryRaw`SELECT current_database();`;
    expect(result).toBeDefined();
    expect(result[0].current_database).toBe('restaurant_test_db');
  });

  it('4. Xác nhận masked URL không hiển thị mật khẩu', () => {
    const masked = getMaskedDatabaseUrl();
    expect(masked).toContain('****');
    expect(masked).toContain('restaurant_test_db');
  });

  it('5. Guard bảo vệ: Ném lỗi nếu DATABASE_URL_TEST bị trỏ nhầm vào restaurant_db', () => {
    const originalTestUrl = process.env.DATABASE_URL_TEST;
    try {
      process.env.DATABASE_URL_TEST = 'postgresql://postgres:pass@localhost:5432/restaurant_db?schema=public';
      expect(() => getEffectiveDatabaseUrl()).toThrow(/DB_SAFETY_GUARD/);
    } finally {
      process.env.DATABASE_URL_TEST = originalTestUrl;
    }
  });

  it('6. Guard bảo vệ: Ném lỗi nếu DATABASE_URL_TEST không được thiết lập trong môi trường test', () => {
    const originalTestUrl = process.env.DATABASE_URL_TEST;
    try {
      delete process.env.DATABASE_URL_TEST;
      expect(() => getEffectiveDatabaseUrl()).toThrow(/DB_SAFETY_GUARD/);
    } finally {
      process.env.DATABASE_URL_TEST = originalTestUrl;
    }
  });
});

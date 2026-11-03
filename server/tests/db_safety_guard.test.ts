import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { isTestEnvironment, getEffectiveDatabaseUrl } from '../src/lib/prisma.js';
import { PrismaClient } from '@prisma/client';

describe('V1.9.6 — DB_SAFETY_GUARD Comprehensive Audit & Scenario Verification', () => {
  const originalEnv = { ...process.env };

  beforeEach(() => {
    vi.resetModules();
    process.env = { ...originalEnv };
  });

  afterEach(() => {
    process.env = { ...originalEnv };
  });

  it('Tình huống 1: DATABASE_URL_TEST hợp lệ trỏ vào restaurant_test_db', () => {
    process.env.NODE_ENV = 'test';
    process.env.DATABASE_URL_TEST = 'postgresql://postgres:postgrespassword@localhost:5432/restaurant_test_db?schema=public';

    const url = getEffectiveDatabaseUrl();
    expect(url).toBe(process.env.DATABASE_URL_TEST);
    expect(url).toContain('restaurant_test_db');
    expect(url).not.toContain('/restaurant_db?');
  });

  it('Tình huống 2: DATABASE_URL_TEST bị thiếu trong môi trường kiểm thử -> Phải chặn ngay lập tức', () => {
    process.env.NODE_ENV = 'test';
    delete process.env.DATABASE_URL_TEST;

    expect(() => {
      getEffectiveDatabaseUrl();
    }).toThrow(/\[DB_SAFETY_GUARD\]: Biến môi trường DATABASE_URL_TEST chưa được thiết lập/i);
  });

  it('Tình huống 3: DATABASE_URL_TEST trỏ nhầm vào restaurant_db -> Phải chặn đứng để bảo vệ dữ liệu vận hành', () => {
    process.env.NODE_ENV = 'test';
    process.env.DATABASE_URL_TEST = 'postgresql://postgres:postgrespassword@localhost:5432/restaurant_db?schema=public';

    expect(() => {
      getEffectiveDatabaseUrl();
    }).toThrow(/\[DB_SAFETY_GUARD\]: NGUY HIỂM! DATABASE_URL_TEST đang trỏ trực tiếp vào database vận hành/i);
  });

  it('Tình huống 4: Script tạo PrismaClient riêng mà không truyền config -> Tự động kế thừa DATABASE_URL_TEST', async () => {
    // Trong môi trường test, prisma.ts đã đồng bộ process.env.DATABASE_URL = effectiveUrl
    expect(process.env.DATABASE_URL).toContain('restaurant_test_db');

    const customClient = new PrismaClient();
    try {
      const res: any = await customClient.$queryRaw`SELECT current_database();`;
      expect(res[0].current_database).toBe('restaurant_test_db');
      expect(res[0].current_database).not.toBe('restaurant_db');
    } finally {
      await customClient.$disconnect();
    }
  });

  it('Tình huống 5: Backend khởi chạy ở môi trường production -> Không yêu cầu DATABASE_URL_TEST', () => {
    process.env.NODE_ENV = 'production';
    delete process.env.VITEST;
    delete process.env.VITEST_WORKER_ID;
    delete process.env.npm_lifecycle_event;
    delete process.env.DATABASE_URL_TEST;
    process.env.DATABASE_URL = 'postgresql://postgres:postgrespassword@localhost:5432/restaurant_db?schema=public';

    expect(isTestEnvironment()).toBe(false);
    const effectiveUrl = getEffectiveDatabaseUrl();
    expect(effectiveUrl).toBe(process.env.DATABASE_URL);
    expect(effectiveUrl).toContain('restaurant_db');
  });

  it('Tình huống 6: Build production khi không có DATABASE_URL_TEST -> Hoạt động bình thường không ném ngoại lệ', () => {
    // Giả lập runner CI/CD build production bundle
    process.env.NODE_ENV = 'production';
    delete process.env.VITEST;
    delete process.env.VITEST_WORKER_ID;
    delete process.env.DATABASE_URL_TEST;
    process.env.DATABASE_URL = 'postgresql://postgres:secure_prod_pass@prod-db.huongviet.com:5432/restaurant_db';

    expect(() => {
      const url = getEffectiveDatabaseUrl();
      expect(url).toBe(process.env.DATABASE_URL);
    }).not.toThrow();
  });
});

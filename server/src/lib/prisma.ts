import { PrismaClient } from '@prisma/client';
import { logger } from './logger.js';

import dotenv from 'dotenv';
import path from 'path';

// Nạp .env an toàn tương thích cả CommonJS lẫn ESM
dotenv.config();
dotenv.config({ path: path.resolve(process.cwd(), '.env') });
dotenv.config({ path: path.resolve(process.cwd(), 'server/.env') });

const globalForPrisma = globalThis as unknown as { prisma: PrismaClient };

export function isTestEnvironment(): boolean {
  return (
    process.env.NODE_ENV === 'test' ||
    process.env.VITEST === 'true' ||
    process.env.npm_lifecycle_event === 'test' ||
    Boolean(process.env.VITEST_WORKER_ID)
  );
}

export function getEffectiveDatabaseUrl(): string {
  const isTest = isTestEnvironment();
  if (isTest) {
    const testUrl = process.env.DATABASE_URL_TEST;
    if (!testUrl) {
      throw new Error(
        '❌ [DB_SAFETY_GUARD]: Biến môi trường DATABASE_URL_TEST chưa được thiết lập. ' +
        'Để bảo vệ tuyệt đối cơ sở dữ liệu vận hành (restaurant_db), test runner từ chối kết nối khi chưa có database test cô lập.'
      );
    }
    if (testUrl.includes('/restaurant_db?') || testUrl.endsWith('/restaurant_db')) {
      throw new Error(
        '❌ [DB_SAFETY_GUARD]: NGUY HIỂM! DATABASE_URL_TEST đang trỏ trực tiếp vào database vận hành (restaurant_db)! ' +
        'Tiến trình test bị từ chối khởi tạo để ngăn chặn ghi đè hoặc sinh fixture vào dữ liệu thật.'
      );
    }
    return testUrl;
  }
  return process.env.DATABASE_URL || '';
}

export function getMaskedDatabaseUrl(): string {
  try {
    const url = getEffectiveDatabaseUrl();
    if (!url) return '[DATABASE_URL CHƯA THIẾT LẬP]';
    const parsed = new URL(url);
    parsed.password = '****';
    return parsed.toString();
  } catch {
    return 'postgresql://****@masked';
  }
}

const effectiveUrl = getEffectiveDatabaseUrl();
if (isTestEnvironment() && effectiveUrl) {
  process.env.DATABASE_URL = effectiveUrl;
}

export const prisma =
  globalForPrisma.prisma ||
  new PrismaClient({
    datasources: effectiveUrl ? { db: { url: effectiveUrl } } : undefined,
    log:
      process.env.NODE_ENV === 'development'
        ? ['query', 'error', 'warn']
        : ['error'],
  });

if (process.env.NODE_ENV !== 'production') {
  globalForPrisma.prisma = prisma;
}

let dbConnectedState: boolean | null = null;
let lastProbeTime = 0;
const PROBE_TTL_MS = 10000; // 10 giây cache để giảm tải DB nhưng vẫn tự phục hồi khi DB online/offline

export function isPersistentDatabaseRequired(): boolean {
  return process.env.REQUIRE_PERSISTENT_DB === 'true' || process.env.NODE_ENV === 'production';
}

export async function isDatabaseOnline(forceProbe = false): Promise<boolean> {
  const now = Date.now();
  if (!forceProbe && dbConnectedState !== null && now - lastProbeTime < PROBE_TTL_MS) {
    return dbConnectedState;
  }
  try {
    await Promise.race([
      prisma.$queryRaw`SELECT 1`,
      new Promise((_, reject) => setTimeout(() => reject(new Error('DB probe timeout')), 1000)),
    ]);
    dbConnectedState = true;
    lastProbeTime = Date.now();
    return true;
  } catch {
    dbConnectedState = false;
    lastProbeTime = Date.now();
    return false;
  }
}

export async function checkDatabaseConnection(): Promise<boolean> {
  const online = await isDatabaseOnline(true);
  if (online) {
    logger.info(`✅ Kết nối PostgreSQL cơ sở dữ liệu thành công (${getMaskedDatabaseUrl()}).`);
  } else {
    if (isPersistentDatabaseRequired()) {
      logger.error(
        '❌ KHỞI ĐỘNG THẤT BẠI: REQUIRE_PERSISTENT_DB=true hoặc NODE_ENV=production yêu cầu kết nối cơ sở dữ liệu bền vững (PostgreSQL). Hệ thống từ chối chuyển sang In-Memory Mock Store trong môi trường này.'
      );
      throw new Error('REQUIRE_PERSISTENT_DB: PostgreSQL connection required in production mode');
    }
    logger.warn(
      `⚠️ Chưa thể kết nối PostgreSQL tại ${getMaskedDatabaseUrl()}. Hệ thống tự động kích hoạt In-Memory Mock Store đảm bảo kiểm thử và vận hành không gián đoạn (Chế độ Development/Test).`
    );
  }
  return online;
}

export function assertPersistentDatabaseAvailable(): void {
  if (isPersistentDatabaseRequired()) {
    throw new Error(
      'Hệ thống đang hoạt động ở chế độ bảo toàn dữ liệu bền vững (Production). Giao dịch bị từ chối do cơ sở dữ liệu PostgreSQL không khả dụng.'
    );
  }
}


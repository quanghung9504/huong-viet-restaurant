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

export async function isDatabaseOnline(forceProbe = false, timeoutMs = 4000): Promise<boolean> {
  const now = Date.now();
  if (!forceProbe && dbConnectedState !== null && now - lastProbeTime < PROBE_TTL_MS) {
    return dbConnectedState;
  }
  try {
    await Promise.race([
      prisma.$queryRaw`SELECT 1`,
      new Promise((_, reject) => setTimeout(() => reject(new Error(`DB probe timeout (${timeoutMs}ms)`)), timeoutMs)),
    ]);
    dbConnectedState = true;
    lastProbeTime = Date.now();
    return true;
  } catch (err: any) {
    logger.warn(`⚠️ [DB_PROBE]: Không thể kết nối PostgreSQL: ${err?.message || 'Unknown'}`);
    dbConnectedState = false;
    lastProbeTime = Date.now();
    return false;
  }
}

export async function checkDatabaseConnection(): Promise<boolean> {
  // Cho phép timeout dài hơn khi khởi động (cold start Neon Serverless / TLS cross-region)
  let online = await isDatabaseOnline(true, 10000);
  if (!online && (isPersistentDatabaseRequired() || isTestEnvironment())) {
    await new Promise((r) => setTimeout(r, 1500));
    online = await isDatabaseOnline(true, 10000);
  }
  const isTest = isTestEnvironment();

  if (!online) {
    if (isPersistentDatabaseRequired() || isTest) {
      logger.error(
        '❌ KHỞI ĐỘNG THẤT BẠI: Cơ sở dữ liệu PostgreSQL không khả dụng. Không thể tiếp tục trong môi trường Production/Test.'
      );
      throw new Error('Database connection failed: PostgreSQL unreachable');
    }
    logger.warn(
      `⚠️ Chưa thể kết nối PostgreSQL tại ${getMaskedDatabaseUrl()}. Hệ thống tự động kích hoạt In-Memory Mock Store đảm bảo kiểm thử và vận hành không gián đoạn (Chế độ Development).`
    );
    return false;
  }

  // XÁC MINH DATABASE VẬT LÝ BẰNG SQL (Không chỉ kiểm tra chuỗi URL)
  try {
    const rows = await prisma.$queryRawUnsafe<any[]>('SELECT current_database() as db');
    const physicalDb = rows?.[0]?.db;

    if (!physicalDb) {
      throw new Error('❌ [PHYSICAL_DB_GUARD]: Không thể xác định tên database vật lý qua SQL.');
    }

    if (isTest) {
      if (physicalDb !== 'restaurant_test_db') {
        logger.error(
          `❌ [PHYSICAL_DB_GUARD CRITICAL]: Chế độ Test yêu cầu database "restaurant_test_db", nhưng database vật lý trả về "${physicalDb}". Tiến trình bị hủy bỏ ngay lập tức để bảo vệ dữ liệu!`
        );
        await prisma.$disconnect();
        throw new Error(`[PHYSICAL_DB_GUARD]: Physical database is "${physicalDb}", expected "restaurant_test_db"`);
      }
      logger.info(`🛡️ [PHYSICAL_DB_GUARD]: Đã xác minh database vật lý PostgreSQL: "${physicalDb}" (Test DB an toàn).`);
    } else if (process.env.NODE_ENV !== 'production') {
      // Chế độ Development (ngăn chặn kết nối vào Production restaurant_db)
      if (physicalDb === 'restaurant_db') {
        logger.error(
          '❌ [DEV_SAFETY_GUARD CRITICAL]: Ngăn chặn khởi động! Phát hiện môi trường Development đang kết nối trực tiếp vào database vận hành Production (restaurant_db). Vui lòng sử dụng "npm run dev:local" để chạy trên Local UAT DB an toàn.'
        );
        await prisma.$disconnect();
        throw new Error(
          '[DEV_SAFETY_GUARD]: Refusing to connect to production database "restaurant_db" in development mode. Use "npm run dev:local".'
        );
      }
      if (process.env.REQUIRE_LOCAL_DB === 'true' && physicalDb !== 'restaurant_local_db') {
        logger.error(
          `❌ [LOCAL_DB_GUARD CRITICAL]: Chế độ Local UAT yêu cầu database "restaurant_local_db", nhưng database vật lý trả về "${physicalDb}". Tiến trình bị hủy bỏ ngay lập tức!`
        );
        await prisma.$disconnect();
        throw new Error(
          `[LOCAL_DB_GUARD]: Physical database is "${physicalDb}", expected "restaurant_local_db"`
        );
      }
    }

    logger.info(`✅ Kết nối PostgreSQL cơ sở dữ liệu thành công (${getMaskedDatabaseUrl()}).`);
    return true;
  } catch (err: any) {
    await prisma.$disconnect();
    throw err;
  }
}

export function assertPersistentDatabaseAvailable(): void {
  if (isPersistentDatabaseRequired()) {
    throw new Error(
      'Hệ thống đang hoạt động ở chế độ bảo toàn dữ liệu bền vững (Production). Giao dịch bị từ chối do cơ sở dữ liệu PostgreSQL không khả dụng.'
    );
  }
}


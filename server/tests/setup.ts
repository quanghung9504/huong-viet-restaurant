import dotenv from 'dotenv';
import path from 'path';
import crypto from 'crypto';
import { getEffectiveDatabaseUrl, getMaskedDatabaseUrl, prisma } from '../src/lib/prisma.js';

dotenv.config();
dotenv.config({ path: path.resolve(process.cwd(), '.env') });
dotenv.config({ path: path.resolve(process.cwd(), 'server/.env') });

// A-2: Khởi tạo secret ngẫu nhiên theo phiên chạy Vitest (tuyệt đối không dùng chuỗi hardcoded trong production code)
if (!process.env.SANDBOX_WEBHOOK_SECRET) {
  process.env.SANDBOX_WEBHOOK_SECRET = crypto.randomBytes(32).toString('hex');
}

const targetUrl = getEffectiveDatabaseUrl();
const maskedUrl = getMaskedDatabaseUrl();

console.log(`🛡️ [VITEST DB ISOLATION GUARD] Test runner active DB: ${maskedUrl}`);

// STRICT VERIFICATION: Target DB MUST be restaurant_test_db
if (!targetUrl.includes('restaurant_test_db')) {
  const errMsg = `❌ [CRITICAL SAFETY GUARD]: Test runner attempted to run against non-test DB: ${maskedUrl}! Aborting immediately to prevent writing to operational database.`;
  console.error(errMsg);
  throw new Error(errMsg);
}

if (targetUrl.includes('/restaurant_db?') || targetUrl.endsWith('/restaurant_db')) {
  const errMsg = `❌ [CRITICAL SAFETY GUARD]: Target database is restaurant_db! Forbidden in test environment.`;
  console.error(errMsg);
  throw new Error(errMsg);
}

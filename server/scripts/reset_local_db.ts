import dotenv from 'dotenv';
import path from 'path';
import fs from 'fs';
import { execSync } from 'child_process';
import { PrismaClient } from '@prisma/client';

const candidatePaths = [
  path.resolve(process.cwd(), '.env.local'),
  path.resolve(process.cwd(), 'server/.env.local'),
];

let loadedPath: string | null = null;
for (const p of candidatePaths) {
  if (fs.existsSync(p)) {
    dotenv.config({ path: p, override: true });
    loadedPath = p;
    break;
  }
}

if (!loadedPath) {
  console.error('❌ FATAL [RESET_LOCAL]: Không tìm thấy server/.env.local!');
  process.exit(1);
}

const localUrl = process.env.DATABASE_URL_LOCAL || process.env.DATABASE_URL || '';
let dbName = '';
try {
  dbName = new URL(localUrl).pathname.replace(/^\//, '');
} catch {
  console.error('❌ FATAL [RESET_LOCAL]: DATABASE_URL_LOCAL không hợp lệ.');
  process.exit(1);
}

if (dbName !== 'restaurant_local_db') {
  console.error(`❌ FATAL [RESET_LOCAL]: NGUY HIỂM! Chỉ cho phép reset database "restaurant_local_db", KHÔNG BAO GIỜ chạm vào "${dbName}".`);
  process.exit(1);
}

async function main() {
  const prisma = new PrismaClient({ datasources: { db: { url: localUrl } } });
  try {
    const rows = await prisma.$queryRawUnsafe<Array<{ current_database: string; current_user: string; inet_server_port: number }>>(
      'SELECT current_database(), current_user, inet_server_port()'
    );
    const physicalDb = rows[0]?.current_database;
    if (physicalDb !== 'restaurant_local_db') {
      throw new Error(`Physical DB guard mismatch: expected "restaurant_local_db", got "${physicalDb}"`);
    }
    console.log(`🛡️ [RESET_LOCAL]: Xác minh vật lý thành công -> ${JSON.stringify(rows[0])}`);

    // Truncate all application tables in public schema (preserving _prisma_migrations)
    const tables = await prisma.$queryRawUnsafe<Array<{ tablename: string }>>(
      "SELECT tablename FROM pg_tables WHERE schemaname = 'public' AND tablename <> '_prisma_migrations'"
    );
    if (tables.length > 0) {
      const quoted = tables.map((t) => `"public"."${t.tablename}"`).join(', ');
      await prisma.$executeRawUnsafe(`TRUNCATE TABLE ${quoted} RESTART IDENTITY CASCADE;`);
      console.log(`🧹 [RESET_LOCAL]: Đã làm sạch ${tables.length} bảng trên restaurant_local_db.`);
    }
  } finally {
    await prisma.$disconnect();
  }

  const serverDir = fs.existsSync(path.resolve(process.cwd(), 'prisma/seed_local_uat.ts'))
    ? process.cwd()
    : path.resolve(process.cwd(), 'server');

  console.log('🌱 [RESET_LOCAL]: Đang nạp lại dữ liệu UAT chuẩn hóa (seed_local_uat.ts)...');
  execSync('npx tsx prisma/seed_local_uat.ts', {
    cwd: serverDir,
    stdio: 'inherit',
    env: { ...process.env, DATABASE_URL: localUrl, DATABASE_URL_LOCAL: localUrl, REQUIRE_LOCAL_DB: 'true' },
  });
  console.log('✅ [RESET_LOCAL]: Hoàn tất reset & re-seed restaurant_local_db.');
}

main().catch((err) => {
  console.error('❌ [RESET_LOCAL ERROR]:', err.message);
  process.exit(1);
});

import dotenv from 'dotenv';
import path from 'path';
import fs from 'fs';

// Load server/.env.local strictly first (override existing env vars to guarantee isolation)
const candidatePaths = [
  path.resolve(process.cwd(), '.env.local'),
  path.resolve(process.cwd(), 'server/.env.local'),
];

let loadedEnvPath: string | null = null;
for (const p of candidatePaths) {
  if (fs.existsSync(p)) {
    dotenv.config({ path: p, override: true });
    loadedEnvPath = p;
    break;
  }
}

if (!loadedEnvPath) {
  console.error('❌ FATAL [LOCAL_LAUNCHER]: Không tìm thấy file server/.env.local! Vui lòng copy từ server/.env.local.example và trỏ DATABASE_URL_LOCAL vào restaurant_local_db.');
  process.exit(1);
}

if (process.env.APP_ENV === 'production' || process.env.NODE_ENV === 'production') {
  console.error('❌ FATAL [LOCAL_LAUNCHER]: Không được phép chạy dev:local trong môi trường Production!');
  process.exit(1);
}

const localUrl = process.env.DATABASE_URL_LOCAL || process.env.DATABASE_URL;
if (!localUrl) {
  console.error('❌ FATAL [LOCAL_LAUNCHER]: Biến DATABASE_URL_LOCAL chưa được thiết lập.');
  process.exit(1);
}

let parsedDbName = '';
try {
  const parsed = new URL(localUrl);
  parsedDbName = parsed.pathname.replace(/^\//, '');
} catch {
  console.error('❌ FATAL [LOCAL_LAUNCHER]: DATABASE_URL_LOCAL không phải chuỗi URL hợp lệ.');
  process.exit(1);
}

if (parsedDbName !== 'restaurant_local_db') {
  console.error(
    `❌ FATAL [LOCAL_LAUNCHER]: NGUY HIỂM! dev:local CHỈ được phép kết nối vào "restaurant_local_db", nhưng cấu hình hiện tại trỏ vào "${parsedDbName}". Khởi động bị chặn đứng!`
  );
  process.exit(1);
}

process.env.NODE_ENV = 'development';
process.env.REQUIRE_PERSISTENT_DB = 'true';
process.env.REQUIRE_LOCAL_DB = 'true';
process.env.DATABASE_URL = localUrl;

console.log(`🛡️ [LOCAL_LAUNCHER]: Nạp cấu hình từ ${path.basename(loadedEnvPath)} — database mục tiêu: restaurant_local_db (REQUIRE_PERSISTENT_DB=true, zero RAM fallback).`);

async function run() {
  await import('../src/server.js');
}

run().catch((err) => {
  console.error('❌ [LOCAL_LAUNCHER ERROR]: Lỗi khi khởi động Local Backend:', err);
  process.exit(1);
});

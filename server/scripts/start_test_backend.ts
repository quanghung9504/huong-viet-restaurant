import dotenv from 'dotenv';
import path from 'path';

// Nạp .env an toàn từ cả thư mục hiện tại lẫn thư mục server
dotenv.config();
dotenv.config({ path: path.resolve(process.cwd(), '.env') });
dotenv.config({ path: path.resolve(process.cwd(), 'server/.env') });

if (process.env.APP_ENV === 'production') {
  console.error('❌ FATAL [TEST_LAUNCHER]: APP_ENV=production xung đột với chế độ kiểm thử (NODE_ENV=test)! Khởi động bị từ chối để bảo vệ hệ thống.');
  process.exit(1);
}

const testUrl = process.env.DATABASE_URL_TEST;
if (!testUrl) {
  console.error('❌ FATAL [TEST_LAUNCHER]: Biến môi trường DATABASE_URL_TEST chưa được thiết lập. Không thể khởi động Backend kiểm thử!');
  process.exit(1);
}

if (testUrl.includes('/restaurant_db?') || testUrl.endsWith('/restaurant_db')) {
  console.error('❌ FATAL [TEST_LAUNCHER]: NGUY HIỂM! DATABASE_URL_TEST đang trỏ trực tiếp vào database vận hành Production (restaurant_db)! Khởi động bị chặn đứng.');
  process.exit(1);
}

// Thiết lập NODE_ENV=test, REQUIRE_PERSISTENT_DB=true và gán DATABASE_URL trước khi import server.ts
process.env.NODE_ENV = 'test';
process.env.REQUIRE_PERSISTENT_DB = 'true';
process.env.DATABASE_URL = testUrl;

console.log('🛡️ [TEST_LAUNCHER]: Khởi chạy Backend ở chế độ kiểm thử an toàn (NODE_ENV=test, REQUIRE_PERSISTENT_DB=true).');

async function run() {
  await import('../src/server.js');
}

run().catch((err) => {
  console.error('❌ [TEST_LAUNCHER ERROR]: Lỗi khi khởi động Test Backend:', err);
  process.exit(1);
});

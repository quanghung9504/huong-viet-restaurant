import dotenv from 'dotenv';
import path from 'path';

dotenv.config();
dotenv.config({ path: path.resolve(process.cwd(), '.env') });

const testUrl = process.env.DATABASE_URL_TEST;
if (!testUrl || !testUrl.includes('restaurant_test_db')) {
  console.error('❌ FATAL: DATABASE_URL_TEST is not configured or does not contain restaurant_test_db!');
  process.exit(1);
}

// Override DATABASE_URL so server.ts connects strictly to restaurant_test_db
process.env.DATABASE_URL = testUrl;
process.env.NODE_ENV = 'test';
console.log('🛡️ [TEST BACKEND LAUNCHER] DATABASE_URL redirected to restaurant_test_db (NODE_ENV=test)');

async function run() {
  await import('../src/server.js');
}

run().catch((err) => {
  console.error('Failed to start test backend:', err);
  process.exit(1);
});

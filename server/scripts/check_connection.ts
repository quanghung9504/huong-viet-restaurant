import { PrismaClient } from '@prisma/client';
import http from 'http';

const prisma = new PrismaClient();

async function checkHttp(url: string): Promise<{ status: number; data: string }> {
  return new Promise((resolve, reject) => {
    http.get(url, (res) => {
      let body = '';
      res.on('data', chunk => body += chunk);
      res.on('end', () => resolve({ status: res.statusCode || 0, data: body }));
    }).on('error', reject);
  });
}

async function run() {
  console.log('--- 1. DIRECT PRISMA DATABASE CONNECTION CHECK ---');
  const dbResult: any = await prisma.$queryRawUnsafe('SELECT current_database(), current_user, version()');
  const userCount = await prisma.user.count();
  const tableCount = await prisma.restaurantTable.count();
  const menuCount = await prisma.menuItem.count();
  const orderCount = await prisma.order.count();
  
  console.log('Connected Database:', dbResult[0]?.current_database);
  console.log('Connected User:', dbResult[0]?.current_user);
  console.log('Counts in Database:');
  console.log(`- Users: ${userCount}`);
  console.log(`- Tables: ${tableCount}`);
  console.log(`- Menu Items: ${menuCount}`);
  console.log(`- Orders: ${orderCount}`);

  console.log('\n--- 2. BACKEND API HEALTH CHECK (PORT 5000) ---');
  try {
    const health = await checkHttp('http://localhost:5000/api/v1/health');
    console.log(`GET /api/v1/health: HTTP ${health.status}`);
    console.log(`Response: ${health.data}`);
  } catch (err: any) {
    console.error('Failed to reach backend health:', err.message);
  }

  console.log('\n--- 3. BACKEND API QUERY VIA HTTP (TABLES) ---');
  try {
    const tablesRes = await checkHttp('http://localhost:5000/api/v1/tables');
    console.log(`GET /api/v1/tables: HTTP ${tablesRes.status}`);
    const parsed = JSON.parse(tablesRes.data);
    console.log(`Tables returned from API: ${parsed.data ? parsed.data.length : 'N/A'}`);
  } catch (err: any) {
    console.error('Failed to reach backend tables:', err.message);
  }

  console.log('\n--- 4. FRONTEND ACCESSIBILITY CHECK (PORT 5173) ---');
  try {
    const feRes = await checkHttp('http://localhost:5173/');
    console.log(`GET http://localhost:5173/: HTTP ${feRes.status} (Frontend is serving HTML)`);
  } catch (err: any) {
    console.error('Failed to reach frontend:', err.message);
  }

  await prisma.$disconnect();
}

run().catch(e => {
  console.error('Check failed:', e);
  process.exit(1);
});

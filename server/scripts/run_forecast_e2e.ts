import dotenv from 'dotenv';
import path from 'path';
import { chromium } from 'playwright-core';
import { PrismaClient, Prisma } from '@prisma/client';

dotenv.config({ path: path.resolve(process.cwd(), 'server/.env.local'), override: true });

const APP_BASE = 'http://localhost:5173';
const API_BASE = 'http://localhost:5000/api/v1';
const CHROME_PATH = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const PASSWORD = process.env.LOCAL_UAT_PASSWORD || 'HuongViet@2026';
const LOCAL_URL = process.env.DATABASE_URL_LOCAL || process.env.DATABASE_URL || '';

if (!LOCAL_URL.includes('/restaurant_local_db')) {
  throw new Error('E2E GUARD: run_forecast_e2e.ts MUST target ONLY restaurant_local_db');
}

const prisma = new PrismaClient({ datasources: { db: { url: LOCAL_URL } } });

interface E2ECheck {
  id: string;
  name: string;
  status: 'PASS' | 'FAIL';
  detail: string;
}

const checks: E2ECheck[] = [];
function rec(id: string, name: string, ok: boolean, detail: string) {
  checks.push({ id, name, status: ok ? 'PASS' : 'FAIL', detail });
  console.log(`${ok ? '✅' : '❌'} [${id}] ${name} — ${detail}`);
}

const tokenCache: Record<string, string> = {};

async function apiGet(endpoint: string, token: string) {
  const r = await fetch(`${API_BASE}${endpoint}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  const j = await r.json().catch(() => ({}));
  return { status: r.status, ok: r.ok, body: j };
}

async function loginViaBrowser(browser: any, email: string) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const page = await ctx.newPage();
  const pageErrors: string[] = [];
  const server5xx: string[] = [];

  page.on('pageerror', (e: Error) => pageErrors.push(e.message));
  page.on('response', async (r: any) => {
    if (r.status() >= 500) server5xx.push(`${r.status()} ${r.url()}`);
    if (r.url().includes('/api/v1/auth/login') && r.status() === 200) {
      try {
        const j = await r.json();
        if (j?.data?.token) tokenCache[email] = j.data.token;
      } catch {}
    }
  });

  await page.goto(`${APP_BASE}/login`, { waitUntil: 'domcontentloaded', timeout: 20000 });
  await page.waitForSelector('input[type="email"]', { state: 'visible', timeout: 15000 });
  await page.fill('input[type="email"]', email);
  await page.fill('input[type="password"]', PASSWORD);
  await page.click('button[type="submit"]');
  await page.waitForURL((u: URL) => !u.pathname.includes('/login'), { timeout: 15000 });
  await page.waitForLoadState('networkidle');

  return { ctx, page, pageErrors, server5xx };
}

async function main() {
  const dbCheck = await prisma.$queryRawUnsafe<Array<{ current_database: string }>>('SELECT current_database()');
  if (dbCheck[0]?.current_database !== 'restaurant_local_db') {
    throw new Error(`Physical DB mismatch: ${dbCheck[0]?.current_database}`);
  }
  console.log(`🛡️ [FORECAST E2E]: Physical DB verified -> ${dbCheck[0].current_database}`);

  const browser = await chromium.launch({
    executablePath: CHROME_PATH,
    headless: true,
    args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-gpu'],
  });

  try {
    // 1. FC-E2E-01: Horizon switching 7/14/30 + Reload + Vietnamese UI hygiene (SUPER_ADMIN)
    const saSession = await loginViaBrowser(browser, 'superadmin@huongviet.vn');
    const saTok = tokenCache['superadmin@huongviet.vn'];
    {
      const { page, pageErrors, server5xx } = saSession;
      await page.goto(`${APP_BASE}/admin/forecast`, { waitUntil: 'networkidle', timeout: 20000 });
      await page.waitForTimeout(500);
      const body7 = (await page.textContent('body')) || '';

      await page.click('button:has-text("14 ngày")');
      await page.waitForTimeout(500);
      await page.click('button:has-text("30 ngày")');
      await page.waitForTimeout(500);
      const body30 = (await page.textContent('body')) || '';
      await page.reload({ waitUntil: 'networkidle' });
      await page.waitForTimeout(400);

      const badDays = await apiGet('/forecasts/revenue?days=99', saTok);
      const ok =
        body7.includes('Doanh thu dự báo') &&
        body7.includes('Xu hướng theo thứ') &&
        body30.includes('30 ngày') &&
        !body7.includes('HW-DAMPED') &&
        !body7.includes('RMSE') &&
        !body7.includes('WAPE') &&
        badDays.status === 400 &&
        pageErrors.length === 0 &&
        server5xx.length === 0;
      rec('FC-E2E-01', 'Horizon switching 7/14/30 + Reload + 100% Vietnamese UI + badDays 400', ok, `badDays=${badDays.status}, pageErr=${pageErrors.length}, 5xx=${server5xx.length}`);
    }

    // 2. FC-E2E-02: Branch switching (Q1 <-> Q3) & PostgreSQL consistency
    {
      const { page, pageErrors, server5xx } = saSession;
      await page.selectOption('select', 'branch-001');
      await page.waitForTimeout(500);
      const q1Rev = await apiGet('/forecasts/revenue?days=7&branchId=branch-001', saTok);
      await page.selectOption('select', 'branch-002');
      await page.waitForTimeout(500);
      const q3Rev = await apiGet('/forecasts/revenue?days=7&branchId=branch-002', saTok);

      const ok =
        q1Rev.ok &&
        q3Rev.ok &&
        q1Rev.body?.data?.totalPredictedRevenue !== q3Rev.body?.data?.totalPredictedRevenue &&
        q1Rev.body?.data?.dataQuality?.branchScope === 'branch-001' &&
        q3Rev.body?.data?.dataQuality?.branchScope === 'branch-002' &&
        pageErrors.length === 0 &&
        server5xx.length === 0;
      rec(
        'FC-E2E-02',
        'Branch switching Q1 <-> Q3 & PostgreSQL scope consistency',
        ok,
        `q1Rev=${q1Rev.body?.data?.totalPredictedRevenue}, q3Rev=${q3Rev.body?.data?.totalPredictedRevenue}`
      );
    }

    // 3. FC-E2E-03: Revenue forecast visibility (MANAGER Q1 & MANAGER Q3)
    {
      const m1 = await loginViaBrowser(browser, 'manager.q1@huongviet.vn');
      await m1.page.goto(`${APP_BASE}/admin/forecast`, { waitUntil: 'networkidle', timeout: 20000 });
      await m1.page.waitForTimeout(400);
      const m1Body = (await m1.page.textContent('body')) || '';
      const m1Tok = tokenCache['manager.q1@huongviet.vn'];
      const m1Own = await apiGet('/forecasts/revenue?days=7', m1Tok);
      await m1.ctx.close();

      const m3 = await loginViaBrowser(browser, 'manager.q3@huongviet.vn');
      await m3.page.goto(`${APP_BASE}/admin/forecast`, { waitUntil: 'networkidle', timeout: 20000 });
      await m3.page.waitForTimeout(400);
      const m3Tok = tokenCache['manager.q3@huongviet.vn'];
      const m3Own = await apiGet('/forecasts/revenue?days=7', m3Tok);
      await m3.ctx.close();

      const ok =
        m1Body.includes('Doanh thu dự báo') &&
        m1Own.ok &&
        m3Own.ok &&
        m1Own.body?.data?.dataQuality?.branchScope === 'branch-001' &&
        m3Own.body?.data?.dataQuality?.branchScope === 'branch-002' &&
        m1.pageErrors.length === 0 &&
        m3.pageErrors.length === 0;
      rec('FC-E2E-03', 'Revenue forecast visibility for MANAGER Q1 & MANAGER Q3', ok, `m1=${m1Own.status}, m3=${m3Own.status}`);
    }

    // 4. FC-E2E-04: Inventory forecast visibility (INVENTORY_MANAGER Q1 & Q3 — zero revenue leak)
    {
      const i1 = await loginViaBrowser(browser, 'inventory.q1@huongviet.vn');
      await i1.page.goto(`${APP_BASE}/admin/forecast`, { waitUntil: 'networkidle', timeout: 20000 });
      await i1.page.waitForTimeout(400);
      const i1Body = (await i1.page.textContent('body')) || '';
      const i1Tok = tokenCache['inventory.q1@huongviet.vn'];
      const i1Ing = await apiGet('/forecasts/ingredients?days=7', i1Tok);
      await i1.ctx.close();

      const ok =
        i1Body.includes('Đề xuất nhập hàng') &&
        !i1Body.includes('Doanh thu dự báo') &&
        i1Ing.ok &&
        (i1Ing.body?.data?.length || 0) >= 8 &&
        i1.pageErrors.length === 0 &&
        i1.server5xx.length === 0;
      rec('FC-E2E-04', 'Inventory forecast visibility (INVENTORY_MANAGER Q1 — no revenue leak)', ok, `ingCount=${i1Ing.body?.data?.length}`);
    }

    // 5. FC-E2E-05: PO partial receipt & incoming PO consistency on Q1
    {
      const q1Ing = await apiGet('/forecasts/ingredients?days=7&branchId=branch-001', saTok);
      const ing008 = (q1Ing.body?.data || []).find((i: any) => i.ingredientCode === 'ING-008'); // 5kg APPROVED
      const ing007 = (q1Ing.body?.data || []).find((i: any) => i.ingredientCode === 'ING-007'); // 6kg PARTIALLY_RECEIVED rem
      const ok = ing008?.incomingPoQty === 5 && ing007?.incomingPoQty === 6;
      rec('FC-E2E-05', 'PO APPROVED (5kg) & PARTIALLY_RECEIVED remaining (6kg) counted exactly once', ok, `ing008=${ing008?.incomingPoQty}, ing007=${ing007?.incomingPoQty}`);
    }

    // 6. FC-E2E-06: Live inventory stock update & immediate recalculation (zero stale cache)
    {
      const orig = await prisma.branchInventory.findUnique({
        where: { branchId_ingredientId: { branchId: 'branch-001', ingredientId: 'ing-008' } },
      });
      try {
        await prisma.branchInventory.update({
          where: { branchId_ingredientId: { branchId: 'branch-001', ingredientId: 'ing-008' } },
          data: { currentStock: new Prisma.Decimal('15.8000') },
        });
        const updatedIng = await apiGet('/forecasts/ingredients?days=7&branchId=branch-001', saTok);
        const ing008 = (updatedIng.body?.data || []).find((i: any) => i.ingredientCode === 'ING-008');
        const ok = Math.abs((ing008?.currentStock || 0) - 15.8) < 0.01 && ing008?.recommendedOrderQty === 0;
        rec('FC-E2E-06', 'Live inventory stock update immediately recalculates forecast (no stale cache)', ok, `stock=${ing008?.currentStock}, rec=${ing008?.recommendedOrderQty}`);
      } finally {
        if (orig) {
          await prisma.branchInventory.update({
            where: { branchId_ingredientId: { branchId: 'branch-001', ingredientId: 'ing-008' } },
            data: { currentStock: orig.currentStock },
          });
        }
      }
    }

    // 7. FC-E2E-07: Missing purchase price renders "Chưa có giá" (no fake price!)
    {
      const tmpId = `ing-e2e-noprice-${Date.now()}`;
      try {
        await prisma.ingredient.create({
          data: {
            id: tmpId,
            code: `NP-${Date.now().toString().slice(-4)}`,
            name: 'Gia vị thiếu giá E2E',
            unit: 'kg',
            currentStock: new Prisma.Decimal('0.5'),
            minStockAlert: new Prisma.Decimal('5'),
            costPrice: new Prisma.Decimal('0'),
          },
        });
        await prisma.branchInventory.create({
          data: {
            branchId: 'branch-001',
            ingredientId: tmpId,
            currentStock: new Prisma.Decimal('0.5'),
            minStockAlert: new Prisma.Decimal('5'),
            averageCost: new Prisma.Decimal('0'),
            lastPurchasePrice: null,
          },
        });
        await saSession.page.selectOption('select', 'branch-001');
        await saSession.page.click('button:has-text("Cập nhật")');
        await saSession.page.waitForTimeout(600);
        const bodyTxt = (await saSession.page.textContent('body')) || '';
        const ok = bodyTxt.includes('Gia vị thiếu giá E2E') && bodyTxt.includes('Chưa có giá');
        rec('FC-E2E-07', 'Missing purchase price renders "Chưa có giá" without fabricating cost', ok, `foundLabel=${bodyTxt.includes('Chưa có giá')}`);
      } finally {
        await prisma.branchInventory.deleteMany({ where: { ingredientId: tmpId } });
        await prisma.ingredient.deleteMany({ where: { id: tmpId } });
      }
    }

    // 8. FC-E2E-08: Unauthorized branch access & role bypass attempts
    {
      const m1Tok = tokenCache['manager.q1@huongviet.vn'];
      const i1Tok = tokenCache['inventory.q1@huongviet.vn'];
      const crossMgr = await apiGet('/forecasts/revenue?days=7&branchId=branch-002', m1Tok);
      const invRev = await apiGet('/forecasts/revenue?days=7', i1Tok);
      const crossInv = await apiGet('/forecasts/ingredients?days=7&branchId=branch-002', i1Tok);
      const ok = crossMgr.status === 403 && invRev.status === 403 && crossInv.status === 403;
      rec('FC-E2E-08', 'Unauthorized branch access & INVENTORY_MANAGER revenue bypass blocked (403)', ok, `crossMgr=${crossMgr.status}, invRev=${invRev.status}, crossInv=${crossInv.status}`);
    }

    // 9. FC-E2E-09: Revenue cache invalidation on invoice/refund mutation
    {
      const before = await apiGet('/forecasts/revenue?days=7&branchId=branch-001', saTok);
      const beforeCount = before.body?.data?.dataQuality?.totalPaidInvoices;
      const targetInv = await prisma.invoice.findUnique({ where: { id: 'inv-uat-q1-paid' } });
      try {
        // Temporarily mark inv-uat-q1-paid as REFUNDED -> cache MUST invalidate immediately
        await prisma.invoice.update({ where: { id: 'inv-uat-q1-paid' }, data: { status: 'REFUNDED' } });
        const after = await apiGet('/forecasts/revenue?days=7&branchId=branch-001', saTok);
        const afterCount = after.body?.data?.dataQuality?.totalPaidInvoices;
        const ok = after.ok && afterCount === beforeCount - 1;
        rec('FC-E2E-09', 'Revenue cache invalidates immediately when invoice is REFUNDED', ok, `beforePaid=${beforeCount}, afterRefundPaid=${afterCount}`);
      } finally {
        if (targetInv) {
          await prisma.invoice.update({ where: { id: 'inv-uat-q1-paid' }, data: { status: targetInv.status } });
        }
      }
    }

    // 10. FC-E2E-10: Empty / insufficient-data state handled cleanly without 5xx
    {
      const tmpBranchId = `branch-e2e-empty-${Date.now()}`;
      try {
        await prisma.branch.create({
          data: {
            id: tmpBranchId,
            restaurantId: 'rest-huongviet-001',
            name: 'Chi nhánh mới E2E (Chưa có hóa đơn)',
            code: `E2E-${Date.now().toString().slice(-4)}`,
            address: 'TP.HCM',
            phone: '028 0000 0000',
          },
        });
        const emptyRev = await apiGet(`/forecasts/revenue?days=7&branchId=${tmpBranchId}`, saTok);
        const ok =
          emptyRev.status === 200 &&
          emptyRev.body?.data?.model?.status === 'INSUFFICIENT_DATA' &&
          emptyRev.body?.data?.forecastPoints?.length === 0;
        rec('FC-E2E-10', 'Empty branch returns INSUFFICIENT_DATA cleanly (200, 0 forecastPoints, no 5xx)', ok, `status=${emptyRev.status}, modelStatus=${emptyRev.body?.data?.model?.status}`);
      } finally {
        await prisma.branch.deleteMany({ where: { id: tmpBranchId } });
      }
    }

    await saSession.ctx.close();

    const passed = checks.filter((c) => c.status === 'PASS').length;
    console.log(`\n📊 WAVE 7 FORECAST E2E SUMMARY: ${passed}/${checks.length} PASS`);
    if (passed < checks.length) process.exitCode = 1;
  } finally {
    await browser.close();
    await prisma.$disconnect();
  }
}

main().catch((err) => {
  console.error('❌ Wave 7 Forecast E2E fatal:', err);
  process.exit(1);
});

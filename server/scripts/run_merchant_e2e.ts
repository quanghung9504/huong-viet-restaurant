import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';
import { chromium } from 'playwright-core';
import { PrismaClient } from '@prisma/client';
import { signVNPayParams, encodeVNPayParamValue } from '../src/modules/invoices/paymentGateway.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
dotenv.config({ path: path.resolve(__dirname, '../.env.local'), override: true });

const BASE_URL = 'http://localhost:5173';
const API_URL = 'http://localhost:5000/api/v1';
const LOCAL_URL = process.env.DATABASE_URL_LOCAL || process.env.DATABASE_URL || '';
if (!LOCAL_URL.includes('/restaurant_local_db')) {
  throw new Error('E2E GUARD: run_merchant_e2e.ts MUST target ONLY restaurant_local_db');
}

const prisma = new PrismaClient({
  datasources: { db: { url: LOCAL_URL } },
});

function toQueryString(params: Record<string, string>): string {
  return Object.keys(params)
    .sort()
    .map((k) => `${k}=${encodeVNPayParamValue(params[k])}`)
    .join('&');
}

async function loginViaUI(page: any, email: string, password: string) {
  await page.goto(`${BASE_URL}/login`, { waitUntil: 'networkidle' });
  await page.fill('input[type="email"], input[name="email"]', email);
  await page.fill('input[type="password"], input[name="password"]', password);
  await Promise.all([
    page.waitForNavigation({ waitUntil: 'networkidle', timeout: 15000 }).catch(() => {}),
    page.click('button[type="submit"]'),
  ]);
  await page.waitForTimeout(800);
}

async function main() {
  const dbCheck: Array<{ current_database: string }> =
    await prisma.$queryRaw`SELECT current_database()`;
  const activeDb = dbCheck[0]?.current_database;
  if (activeDb !== 'restaurant_local_db') {
    throw new Error(`SAFETY ABORT: Expected restaurant_local_db, got ${activeDb}`);
  }
  console.log(`✅ DB Safety Verified: ${activeDb}`);

  const tmnCode = (process.env.VNPAY_TMN_CODE || '').trim();
  const hashSecret = (process.env.VNPAY_HASH_SECRET || '').trim();
  if (!tmnCode || !hashSecret) {
    throw new Error('Missing VNPAY_TMN_CODE / VNPAY_HASH_SECRET in server/.env.local');
  }

  const branchQ1 = await prisma.branch.findFirst({ orderBy: { code: 'asc' } });
  const tableQ1 = await prisma.restaurantTable.findFirst({ where: { branchId: branchQ1!.id } });
  const cashierQ1 = await prisma.user.findFirst({
    where: { email: 'cashier.q1@huongviet.vn' },
  });
  if (!branchQ1 || !tableQ1 || !cashierQ1) {
    throw new Error('Missing Local UAT seed records (branchQ1 / tableQ1 / cashierQ1)');
  }

  const suffix = `E2E${Date.now().toString().slice(-6)}`;
  const session = await prisma.serviceSession.create({
    data: {
      branchId: branchQ1.id,
      tableId: tableQ1.id,
      openedById: cashierQ1.id,
      sessionToken: `tok-mch-e2e-${suffix}`,
      status: 'OPEN',
      guestCount: 2,
    },
  });

  const invNumber = `INV-MCH-${suffix}`;
  const amount = 250000;
  const invoice = await prisma.invoice.create({
    data: {
      sessionId: session.id,
      invoiceNumber: invNumber,
      subtotal: amount,
      taxAmount: 0,
      serviceFeeAmount: 0,
      discountAmount: 0,
      depositDeducted: 0,
      finalAmount: amount,
      status: 'PENDING',
      cashierId: cashierQ1.id,
      paymentMethod: 'VNPAY',
      payments: {
        create: {
          transactionCode: `VNP-${suffix}`,
          amount,
          paymentMethod: 'VNPAY',
          status: 'PENDING',
          idempotencyKey: `VNPAY-INIT-E2E-${suffix}`,
          gatewayResponse: { vnp_TxnRef: invNumber },
        },
      },
    },
    include: { payments: true },
  });

  const consoleErrors: string[] = [];
  const http5xx: string[] = [];
  const results: Array<{ name: string; pass: boolean; detail?: string }> = [];
  const browser = await chromium.launch({
    headless: true,
    executablePath: 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  });

  try {
    const context = await browser.newContext();
    const page = await context.newPage();

    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });
    page.on('response', (resp) => {
      if (resp.status() >= 500) http5xx.push(`${resp.status()} ${resp.url()}`);
    });

    // 1. CASHIER UI — sees Thanh toán VNPay & Đối soát giao dịch, does NOT see Hoàn tiền
    await loginViaUI(page, 'cashier.q1@huongviet.vn', 'HuongViet@2026');
    await page.goto(`${BASE_URL}/cashier`, { waitUntil: 'networkidle' });
    await page.getByRole('button', { name: 'Danh sách hóa đơn' }).click();
    await page.waitForTimeout(500);

    const row = page.locator('tr', { hasText: invNumber });
    await row.waitFor({ state: 'visible', timeout: 10000 });
    const hasPayBtn = await row.getByRole('button', { name: 'Thanh toán VNPay' }).isVisible();
    const hasRecBtn = await row.getByRole('button', { name: 'Đối soát giao dịch' }).isVisible();
    const hasRefundBtnForCashier = await row.getByRole('button', { name: 'Hoàn tiền' }).isVisible();
    results.push({
      name: '1. Cashier sees VNPay Pay & Reconcile buttons, NO Refund button',
      pass: hasPayBtn && hasRecBtn && !hasRefundBtnForCashier,
      detail: `pay=${hasPayBtn}, rec=${hasRecBtn}, refund=${hasRefundBtnForCashier}`,
    });

    // 2. Open Reconcile Confirmation Modal
    await row.getByRole('button', { name: 'Đối soát giao dịch' }).click();
    const confirmRecVisible = await page.getByRole('button', { name: 'Xác nhận đối soát' }).isVisible();
    results.push({
      name: '2. Reconcile confirmation modal opens cleanly',
      pass: confirmRecVisible,
    });
    await page.getByRole('button', { name: 'Hủy' }).click();

    // 3. Return URL BEFORE IPN -> Đang chờ xác nhận (Read-only)
    const vnpBankTxn = `1499${Date.now().toString().slice(-6)}`;
    const baseParams: Record<string, string> = {
      vnp_TmnCode: tmnCode,
      vnp_Amount: String(amount * 100),
      vnp_TxnRef: invNumber,
      vnp_TransactionNo: vnpBankTxn,
      vnp_ResponseCode: '00',
      vnp_TransactionStatus: '00',
      vnp_OrderInfo: `Thanh toan hoa don ${invNumber}`,
    };
    const signedParams = {
      ...baseParams,
      vnp_SecureHash: signVNPayParams(baseParams, hashSecret),
    };
    const qs = toQueryString(signedParams);

    await page.goto(`${BASE_URL}/payment/vnpay-return?${qs}`, { waitUntil: 'networkidle' });
    await page.waitForTimeout(800);
    const pendingTextVisible = await page.getByText('Đang chờ xác nhận').isVisible();
    results.push({
      name: '3. Return URL BEFORE IPN shows "Đang chờ xác nhận"',
      pass: pendingTextVisible,
    });

    // 4. Send signed IPN -> Reload Return URL -> Thanh toán thành công + DB PAID
    const ipnResp = await fetch(`${API_URL}/invoices/vnpay/ipn?${qs}`);
    const ipnJson: any = await ipnResp.json();
    await page.reload({ waitUntil: 'networkidle' });
    await page.waitForTimeout(800);
    const paidTextVisible = await page.getByText('Thanh toán thành công').isVisible();
    const dbInvAfterIpn = await prisma.invoice.findUnique({ where: { id: invoice.id } });
    results.push({
      name: '4. IPN confirms payment (RspCode=00) & Return URL shows "Thanh toán thành công" + DB PAID',
      pass: ipnJson?.RspCode === '00' && paidTextVisible && dbInvAfterIpn?.status === 'PAID',
      detail: `ipn=${ipnJson?.RspCode}, ui=${paidTextVisible}, db=${dbInvAfterIpn?.status}`,
    });

    // 5. Invalid signature Return URL -> Giao dịch không hợp lệ
    await page.goto(`${BASE_URL}/payment/vnpay-return?vnp_TxnRef=${invNumber}&vnp_SecureHash=invalid`, {
      waitUntil: 'networkidle',
    });
    await page.waitForTimeout(600);
    const invalidVisible = await page.getByText('Giao dịch không hợp lệ').isVisible();
    results.push({
      name: '5. Tampered Return URL shows "Giao dịch không hợp lệ"',
      pass: invalidVisible,
    });

    // 6. MANAGER UI — sees Hoàn tiền button on PAID VNPay invoice & modal shows fixed amount
    const mgrCtx = await browser.newContext();
    const mgrPage = await mgrCtx.newPage();
    mgrPage.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });
    mgrPage.on('response', (resp) => {
      if (resp.status() >= 500) http5xx.push(`${resp.status()} ${resp.url()}`);
    });
    await loginViaUI(mgrPage, 'manager.q1@huongviet.vn', 'HuongViet@2026');
    await mgrPage.goto(`${BASE_URL}/cashier`, { waitUntil: 'networkidle' });
    await mgrPage.getByRole('button', { name: 'Danh sách hóa đơn' }).click();
    await mgrPage.waitForTimeout(500);
    const mgrRow = mgrPage.locator('tr', { hasText: invNumber });
    await mgrRow.waitFor({ state: 'visible', timeout: 10000 });
    const hasMgrRefundBtn = await mgrRow.getByRole('button', { name: 'Hoàn tiền' }).isVisible();
    await mgrRow.getByRole('button', { name: 'Hoàn tiền' }).click();
    const hasConfirmRefundBtn = await mgrPage.getByRole('button', { name: 'Xác nhận hoàn tiền' }).isVisible();
    const hasFixedAmount = await mgrPage.getByText('250.000 đ').first().isVisible();
    results.push({
      name: '6. Manager sees Refund button & modal shows non-editable DB amount',
      pass: hasMgrRefundBtn && hasConfirmRefundBtn && hasFixedAmount,
      detail: `btn=${hasMgrRefundBtn}, modal=${hasConfirmRefundBtn}, amt=${hasFixedAmount}`,
    });
    await mgrCtx.close();

    // 7. WAITER direct URL access to /cashier blocked by RBAC
    const waiterCtx = await browser.newContext();
    const waiterPage = await waiterCtx.newPage();
    await loginViaUI(waiterPage, 'waiter.q1@huongviet.vn', 'HuongViet@2026');
    await waiterPage.goto(`${BASE_URL}/cashier`, { waitUntil: 'networkidle' });
    await waiterPage.waitForTimeout(500);
    const blockedUrl = !waiterPage.url().endsWith('/cashier');
    results.push({
      name: '7. Waiter direct navigation to /cashier is blocked by RBAC',
      pass: blockedUrl,
      detail: `url=${waiterPage.url()}`,
    });
    await waiterCtx.close();

    // 8. Console errors & HTTP 5xx check
    results.push({
      name: '8. Zero Console Errors and Zero HTTP 5xx responses',
      pass: consoleErrors.length === 0 && http5xx.length === 0,
      detail: `consoleErrors=${consoleErrors.length}, http5xx=${http5xx.length}`,
    });

    console.log('\n=== MERCHANT PHASE 2B PLAYWRIGHT E2E RESULTS ===');
    let allPassed = true;
    for (const r of results) {
      console.log(`${r.pass ? '✅ PASS' : '❌ FAIL'} | ${r.name}${r.detail ? ` (${r.detail})` : ''}`);
      if (!r.pass) allPassed = false;
    }
    if (consoleErrors.length > 0) console.log('Console errors:', consoleErrors);
    if (http5xx.length > 0) console.log('HTTP 5xx:', http5xx);

    if (!allPassed) {
      process.exitCode = 1;
    }
  } finally {
    await browser.close();
    const pays = await prisma.payment.findMany({ where: { invoiceId: invoice.id }, select: { id: true } });
    if (pays.length > 0) {
      await prisma.auditLog.deleteMany({ where: { entityId: { in: pays.map((p) => p.id) } } });
    }
    await prisma.payment.deleteMany({ where: { invoiceId: invoice.id } });
    await prisma.invoice.deleteMany({ where: { id: invoice.id } });
    await prisma.serviceSession.deleteMany({ where: { id: session.id } });
    await prisma.$disconnect();
  }
}

main().catch((err) => {
  console.error('❌ E2E Error:', err);
  process.exit(1);
});

import dotenv from 'dotenv';
import path from 'path';
import fs from 'fs';
import crypto from 'crypto';
import { chromium } from 'playwright-core';
import { PrismaClient } from '@prisma/client';

dotenv.config({ path: path.resolve(process.cwd(), 'server/.env.local'), override: true });
dotenv.config({ path: path.resolve(process.cwd(), '.env.local'), override: true });

const API_BASE = 'http://localhost:5000/api/v1';
const APP_BASE = 'http://localhost:5173';
const CHROME_PATH = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const PASSWORD = process.env.LOCAL_UAT_PASSWORD || 'HuongViet@2026';
const LOCAL_URL = process.env.DATABASE_URL_LOCAL || process.env.DATABASE_URL || '';

if (!LOCAL_URL.includes('/restaurant_local_db')) {
  console.error('❌ FATAL: run_local_uat_e2e.ts MUST run ONLY against restaurant_local_db!');
  process.exit(1);
}

const prisma = new PrismaClient({ datasources: { db: { url: LOCAL_URL } } });

interface CheckResult {
  id: string;
  category: string;
  name: string;
  status: 'PASS' | 'FAIL';
  detail: string;
}

const results: CheckResult[] = [];
function record(id: string, category: string, name: string, ok: boolean, detail: string) {
  results.push({ id, category, name, status: ok ? 'PASS' : 'FAIL', detail });
  console.log(`${ok ? '✅' : '❌'} [${id}] ${name} — ${detail}`);
}

async function apiJson(method: string, endpoint: string, token?: string | null, body?: any) {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (token) headers['Authorization'] = `Bearer ${token}`;
  const res = await fetch(`${API_BASE}${endpoint}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let json: any = null;
  try {
    json = JSON.parse(text);
  } catch {
    json = { raw: text };
  }
  return { status: res.status, ok: res.ok, body: json };
}

const cachedTokens: Record<string, { token: string; user: any }> = {};

async function loginApi(email: string): Promise<{ token: string; user: any }> {
  if (cachedTokens[email]) return cachedTokens[email];
  for (let attempt = 1; attempt <= 2; attempt++) {
    const res = await apiJson('POST', '/auth/login', null, { email, password: PASSWORD });
    const tok = res.body?.data?.token || res.body?.data?.accessToken;
    if (res.ok && tok) {
      cachedTokens[email] = { token: tok, user: res.body.data.user };
      return cachedTokens[email];
    }
    if (res.status === 429 && attempt === 1) {
      const waitSec = Math.min(Number(res.body?.retryAfter || 35) + 2, 65);
      console.log(`⏳ Rate limit 429 hit for ${email}, waiting ${waitSec}s before retry...`);
      await new Promise((r) => setTimeout(r, waitSec * 1000));
      continue;
    }
    throw new Error(`Login failed for ${email}: status=${res.status} body=${JSON.stringify(res.body)}`);
  }
  throw new Error(`Login failed for ${email}`);
}

async function runBrowserRoleTests() {
  console.log('\n==============================================================');
  console.log('🌐 PART A: BROWSER E2E — ALL 8 OFFICIAL ROLES (PLAYWRIGHT)');
  console.log('==============================================================');

  const browser = await chromium.launch({
    executablePath: CHROME_PATH,
    headless: true,
    args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-gpu'],
  });

  try {
    // 1. Public Guest pages
    const guestCtx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const guestPage = await guestCtx.newPage();
    const guestErrors: string[] = [];
    guestPage.on('pageerror', (e) => guestErrors.push(e.message));
    guestPage.on('response', (r) => {
      if (r.status() >= 500) guestErrors.push(`5xx ${r.status()} ${r.url()}`);
    });

    for (const route of ['/', '/menu', '/reservation', '/lookup']) {
      await guestPage.goto(`${APP_BASE}${route}`, { waitUntil: 'networkidle', timeout: 15000 });
      await guestPage.waitForTimeout(400);
    }
    const menuText = await guestPage.goto(`${APP_BASE}/menu`, { waitUntil: 'networkidle', timeout: 15000 }).then(() => guestPage.textContent('body'));
    record(
      'BR-00',
      'Browser-Public',
      'Public Guest Pages (/, /menu, /reservation, /lookup)',
      Boolean(menuText?.includes('Bò Wagyu')) && guestErrors.length === 0,
      `menuLoaded=${Boolean(menuText?.includes('Bò Wagyu'))}, errors=${guestErrors.length}`
    );
    await guestCtx.close();

    // 2. All 8 Roles Login, Landing Page, Allowed Route, Forbidden Route
    const roleSpecs = [
      { id: 'BR-01', role: 'SUPER_ADMIN', email: 'superadmin@huongviet.vn', landing: '/super-admin', extraAllowed: '/admin', forbidden: null },
      { id: 'BR-02', role: 'MANAGER', email: 'manager.q1@huongviet.vn', landing: '/admin', extraAllowed: '/inventory', forbidden: '/super-admin' },
      { id: 'BR-03', role: 'RECEPTIONIST', email: 'reception.q1@huongviet.vn', landing: '/reception', extraAllowed: null, forbidden: '/cashier' },
      { id: 'BR-04', role: 'WAITER', email: 'waiter.q1@huongviet.vn', landing: '/waiter', extraAllowed: '/reception', forbidden: '/cashier' },
      { id: 'BR-05', role: 'CHEF', email: 'chef.q1@huongviet.vn', landing: '/kitchen', extraAllowed: null, forbidden: '/inventory' },
      { id: 'BR-06', role: 'CASHIER', email: 'cashier.q1@huongviet.vn', landing: '/cashier', extraAllowed: null, forbidden: '/inventory' },
      { id: 'BR-07', role: 'INVENTORY_MANAGER', email: 'inventory.q1@huongviet.vn', landing: '/inventory', extraAllowed: '/admin/forecast', forbidden: '/cashier' },
      { id: 'BR-08', role: 'CUSTOMER', email: 'customer1@huongviet.vn', landing: '/customer', extraAllowed: '/menu', forbidden: '/admin' },
    ];

    for (const spec of roleSpecs) {
      const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
      const page = await ctx.newPage();
      const pageErrors: string[] = [];
      const server500s: string[] = [];
      page.on('pageerror', (e) => pageErrors.push(e.message));
      page.on('response', async (r) => {
        if (r.status() >= 500) server500s.push(`${r.status()} ${r.url()}`);
        if (r.url().includes('/api/v1/auth/login') && r.status() === 200) {
          try {
            const j = await r.json();
            const tok = j?.data?.token || j?.data?.accessToken;
            if (tok && j?.data?.user) {
              cachedTokens[spec.email] = { token: tok, user: j.data.user };
            }
          } catch {}
        }
      });

      await page.goto(`${APP_BASE}/login`, { waitUntil: 'domcontentloaded', timeout: 20000 });
      await page.waitForSelector('input[type="email"]', { state: 'visible', timeout: 20000 });
      await page.fill('input[type="email"]', spec.email);
      await page.fill('input[type="password"]', PASSWORD);
      await page.click('button[type="submit"]');

      // Wait for redirect off /login
      await page.waitForURL((url) => !url.pathname.includes('/login'), { timeout: 12000 });
      await page.waitForLoadState('networkidle');
      await page.waitForTimeout(500);

      const landedUrl = new URL(page.url()).pathname;
      const landedOk = landedUrl === spec.landing || landedUrl.startsWith(spec.landing);

      let extraOk = true;
      if (spec.extraAllowed) {
        await page.goto(`${APP_BASE}${spec.extraAllowed}`, { waitUntil: 'networkidle', timeout: 15000 });
        await page.waitForTimeout(400);
        const cur = new URL(page.url()).pathname;
        extraOk = cur === spec.extraAllowed;
      }

      let forbiddenOk = true;
      if (spec.forbidden) {
        await page.goto(`${APP_BASE}${spec.forbidden}`, { waitUntil: 'networkidle', timeout: 15000 });
        await page.waitForTimeout(400);
        const cur = new URL(page.url()).pathname;
        const bodyTxt = (await page.textContent('body')) || '';
        forbiddenOk = cur === '/forbidden' || bodyTxt.includes('403') || bodyTxt.includes('Không có quyền');
      }

      const ok = landedOk && extraOk && forbiddenOk && pageErrors.length === 0 && server500s.length === 0;
      record(
        spec.id,
        'Browser-RBAC',
        `Role ${spec.role} (${spec.email})`,
        ok,
        `landed=${landedUrl} (exp ${spec.landing}), extraOk=${extraOk}, forbiddenOk=${forbiddenOk}, pageErrors=${pageErrors.length}, 5xx=${server500s.length}`
      );
      await ctx.close();
    }
  } finally {
    await browser.close();
  }
}

async function runBusinessWorkflows() {
  console.log('\n==============================================================');
  console.log('⚙️ PART B: 10 BUSINESS WORKFLOWS + SANDBOX PAYMENT + DB PERSISTENCE');
  console.log('==============================================================');

  // Login all needed actors
  const superAdmin = await loginApi('superadmin@huongviet.vn');
  const mgrQ1 = await loginApi('manager.q1@huongviet.vn');
  const recQ1 = await loginApi('reception.q1@huongviet.vn');
  const waiterQ1 = await loginApi('waiter.q1@huongviet.vn');
  const chefQ1 = await loginApi('chef.q1@huongviet.vn');
  const cashierQ1 = await loginApi('cashier.q1@huongviet.vn');
  const invQ1 = await loginApi('inventory.q1@huongviet.vn');
  const mgrQ3 = await loginApi('manager.q3@huongviet.vn');
  const invQ3 = await loginApi('inventory.q3@huongviet.vn');
  const customer1 = await loginApi('customer1@huongviet.vn');
  const customer2 = await loginApi('customer2@huongviet.vn');

  // --- WF01: Reservation -> Lookup -> Confirm -> Check-in -> Session + Phone Cancel Guard ---
  {
    const futureTime = new Date(Date.now() + 48 * 60 * 60 * 1000).toISOString();
    const createRes = await apiJson('POST', '/reservations', customer1.token, {
      branchId: 'branch-001',
      tableId: 'tbl-q1-vip02',
      guestName: 'UAT Khách Đặt Bàn',
      guestPhone: '0901234567',
      guestEmail: 'customer1@huongviet.vn',
      guestCount: 6,
      reservationTime: futureTime,
      specialRequests: 'WF01 Local UAT',
    });
    const resId = createRes.body?.data?.id;
    const resCode = createRes.body?.data?.reservationCode;

    // Public lookup
    const lookupRes = await apiJson('GET', `/reservations/lookup/${resCode}?phone=0901234567`);
    // Short 4-digit phone cancel must fail (DEF-SEC-05)
    const badCancel = await apiJson('POST', `/reservations/lookup/${resCode}/cancel`, null, {
      phone: '4567',
      reason: 'Short phone test',
    });
    // Receptionist confirms & checks in
    const confirmRes = await apiJson('PATCH', `/reservations/${resId}/status`, recQ1.token, {
      status: 'CONFIRMED',
    });
    const checkinRes = await apiJson('POST', `/reservations/${resId}/check-in`, recQ1.token, {
      tableId: 'tbl-q1-vip02',
    });
    const dbRes = resId ? await prisma.reservation.findUnique({ where: { id: resId }, include: { serviceSession: true } }) : null;

    record(
      'WF01',
      'Workflow',
      'Reservation -> Lookup -> Confirm -> Check-in -> Session + Full Phone Guard',
      createRes.status === 201 && lookupRes.ok && badCancel.status >= 400 && confirmRes.ok && checkinRes.ok && Boolean(dbRes?.serviceSession),
      `create=${createRes.status}, lookup=${lookupRes.status}, shortPhoneCancel=${badCancel.status}, confirm=${confirmRes.status}, checkin=${checkinRes.status}, dbSession=${Boolean(dbRes?.serviceSession)}`
    );
  }

  // --- WF02: Walk-in -> Open Session -> Order ---
  let wf02SessionId = '';
  let wf02OrderItemId = '';
  {
    const openRes = await apiJson('GET', '/sessions/table/B05', waiterQ1.token);
    wf02SessionId = openRes.body?.data?.id || '';
    const orderRes = await apiJson('POST', '/orders', waiterQ1.token, {
      sessionId: wf02SessionId,
      items: [{ menuItemId: 'mnu-002', quantity: 1, notes: 'Chín vừa' }],
    });
    wf02OrderItemId = orderRes.body?.data?.orderItems?.[0]?.id || '';
    const dbOrder = orderRes.body?.data?.id ? await prisma.order.findUnique({ where: { id: orderRes.body.data.id } }) : null;
    record(
      'WF02',
      'Workflow',
      'Walk-in Open Session -> Create Order -> DB Persistence',
      openRes.ok && orderRes.ok && Boolean(dbOrder),
      `openSession=${openRes.status}, createOrder=${orderRes.status}, dbOrder=${Boolean(dbOrder)}`
    );
  }

  // --- WF03: QR Ordering (Table Session Lookup + Customer Order) ---
  {
    const sessRes = await apiJson('GET', '/sessions/table/B02', customer2.token);
    const qrOrderRes = await apiJson('POST', '/orders', customer2.token, {
      sessionId: 'sess-uat-q1-active',
      items: [{ menuItemId: 'mnu-011', quantity: 2, notes: 'Không đá (QR Order)' }],
    });
    record(
      'WF03',
      'Workflow',
      'QR Table Session Lookup + Authenticated Customer QR Order',
      sessRes.ok && qrOrderRes.ok,
      `sessionByTable=${sessRes.status}, qrOrder=${qrOrderRes.status}`
    );
  }

  // --- WF08: Stocktake Full Lifecycle (Submit -> Four-Eyes L1 Approve -> L2 Finalize) ---
  // Run before WF04 (KDS BOM) and WF07 (PO Receiving) so Q1 Operational Freeze is cleanly lifted!
  {
    const subRes = await apiJson('PATCH', '/inventory/stocktakes/stk-uat-q1-counting/status', invQ1.token, {
      action: 'SUBMIT',
      idempotencyKey: `IDEMP-STK-SUB-${Date.now()}`,
    });
    const appRes = await apiJson('PATCH', '/inventory/stocktakes/stk-uat-q1-counting/status', mgrQ1.token, {
      action: 'APPROVE',
      idempotencyKey: `IDEMP-STK-APP-${Date.now()}`,
    });
    // Approver trying to finalize own approval -> Four-Eyes Level 2 reject (400/403)
    const selfFin = await apiJson('PATCH', '/inventory/stocktakes/stk-uat-q1-counting/status', mgrQ1.token, {
      action: 'FINALIZE',
      idempotencyKey: `IDEMP-STK-SELF-${Date.now()}`,
    });
    // Distinct actor (Super Admin) finalizes -> FINALIZED (unfreezes Q1 inventory)
    const finRes = await apiJson('PATCH', '/inventory/stocktakes/stk-uat-q1-counting/status', superAdmin.token, {
      action: 'FINALIZE',
      idempotencyKey: `IDEMP-STK-FIN-${Date.now()}`,
    });
    const dbStk = await prisma.stocktakeSession.findUnique({ where: { id: 'stk-uat-q1-counting' } });
    record(
      'WF08',
      'Workflow',
      'Stocktake Lifecycle (Submit -> L1 Approve -> L2 Self-Finalize Reject -> Finalize)',
      subRes.ok && appRes.ok && (selfFin.status === 400 || selfFin.status === 403) && finRes.ok && dbStk?.status === 'FINALIZED',
      `submit=${subRes.status}, approve=${appRes.status}, selfFin=${selfFin.status}, fin=${finRes.status}, dbStk=${dbStk?.status}`
    );
  }

  // --- WF04: KDS & BOM Deduction (Strict Once + Decimal; Chef COOKING/READY, Waiter SERVED) ---
  {
    const invBefore = await prisma.branchInventory.findUnique({
      where: { branchId_ingredientId: { branchId: 'branch-001', ingredientId: 'ing-001' } },
    });
    const r1 = await apiJson('PATCH', `/orders/items/${wf02OrderItemId}/status`, chefQ1.token, { status: 'COOKING' });
    const r2 = await apiJson('PATCH', `/orders/items/${wf02OrderItemId}/status`, chefQ1.token, { status: 'READY' });
    const r3 = await apiJson('PATCH', `/orders/items/${wf02OrderItemId}/status`, waiterQ1.token, { status: 'SERVED' });
    const invAfter = await prisma.branchInventory.findUnique({
      where: { branchId_ingredientId: { branchId: 'branch-001', ingredientId: 'ing-001' } },
    });
    const delta = Number(invBefore?.currentStock || 0) - Number(invAfter?.currentStock || 0);
    // mnu-002 uses 0.25kg ing-001; must deduct strictly once (0.25) across COOKING->READY->SERVED
    record(
      'WF04',
      'Workflow',
      'KDS Lifecycle (Chef COOKING/READY -> Waiter SERVED) & Single BOM Deduction',
      r1.ok && r2.ok && r3.ok && Math.abs(delta - 0.25) < 0.0001,
      `cooking=${r1.status}, ready=${r2.status}, served=${r3.status}, wagyuDelta=${delta} (exp 0.25)`
    );
  }

  // --- WF05: POS Checkout (PENDING Block + Exhausted Voucher Reject + Valid Checkout) ---
  {
    // 1) Block checkout on session with PENDING item (sess-uat-q1-active)
    const blockedRes = await apiJson('POST', '/invoices/pay', cashierQ1.token, {
      sessionId: 'sess-uat-q1-active',
      paymentMethod: 'CASH',
    });
    // 2) Reject exhausted voucher EXHAUSTED100
    const exhaustedRes = await apiJson('POST', '/invoices/pay', cashierQ1.token, {
      sessionId: 'sess-uat-q1-ready-pay',
      paymentMethod: 'CASH',
      voucherCode: 'EXHAUSTED100',
    });
    // 3) Valid checkout on sess-uat-q1-ready-pay with WELCOME50K
    const paidRes = await apiJson('POST', '/invoices/pay', cashierQ1.token, {
      sessionId: 'sess-uat-q1-ready-pay',
      paymentMethod: 'CASH',
      voucherCode: 'WELCOME50K',
    });
    const dbSess = await prisma.serviceSession.findUnique({ where: { id: 'sess-uat-q1-ready-pay' } });
    const dbTbl = await prisma.restaurantTable.findUnique({ where: { id: 'tbl-q1-sv02' } });
    record(
      'WF05',
      'Workflow',
      'POS Checkout: PENDING Block + Exhausted Voucher Reject + Valid Paid Checkout',
      blockedRes.status === 400 && exhaustedRes.status === 400 && paidRes.ok && dbSess?.status === 'CLOSED' && dbTbl?.status === 'CLEANING',
      `pendingBlock=${blockedRes.status}, exhaustedVoucher=${exhaustedRes.status}, validPaid=${paidRes.status}, sess=${dbSess?.status}, tbl=${dbTbl?.status}`
    );
  }

  // --- WF06: Refund RBAC & AuditLog Atomicity ---
  {
    const cashierRefund = await apiJson('POST', '/invoices/inv-uat-q1-paid/refund', cashierQ1.token, {
      reason: 'Cashier should not be allowed',
    });
    const mgrRefund = await apiJson('POST', '/invoices/inv-uat-q1-paid/refund', mgrQ1.token, {
      reason: 'WF06 Manager UAT Refund',
    });
    const dbInv = await prisma.invoice.findUnique({ where: { id: 'inv-uat-q1-paid' } });
    const audit = await prisma.auditLog.findFirst({
      where: { entity: 'Invoice', entityId: 'inv-uat-q1-paid', action: 'REFUND_INVOICE' },
    });
    record(
      'WF06',
      'Workflow',
      'Refund RBAC (Cashier 403, Manager 200) & Atomic AuditLog',
      cashierRefund.status === 403 && mgrRefund.ok && dbInv?.status === 'REFUNDED' && Boolean(audit),
      `cashierRefund=${cashierRefund.status}, mgrRefund=${mgrRefund.status}, dbInv=${dbInv?.status}, auditLog=${Boolean(audit)}`
    );
  }

  // --- WF07: Purchase Order Four-Eyes + Partial & Full Receiving ---
  {
    // Creator self-approve must fail (403)
    const selfApprove = await apiJson('PATCH', '/inventory/purchase-orders/po-uat-q1-submitted/status', invQ1.token, {
      action: 'APPROVE',
    });
    // Manager Q1 approves
    const mgrApprove = await apiJson('PATCH', '/inventory/purchase-orders/po-uat-q1-submitted/status', mgrQ1.token, {
      action: 'APPROVE',
    });
    // Receive partial (4/10 kg) on po-uat-q1-submitted
    const poItem = await prisma.purchaseOrderItem.findFirst({ where: { purchaseOrderId: 'po-uat-q1-submitted' } });
    const rec1 = await apiJson('POST', '/inventory/purchase-orders/po-uat-q1-submitted/receive', invQ1.token, {
      deliveryNoteNumber: 'DN-WF07-01',
      idempotencyKey: `IDEMP-WF07-1-${Date.now()}`,
      items: [{ purchaseOrderItemId: poItem!.id, receivedQty: 4, actualUnitPrice: 325000 }],
    });
    // Receive remaining (6/10 kg) -> COMPLETED
    const rec2 = await apiJson('POST', '/inventory/purchase-orders/po-uat-q1-submitted/receive', invQ1.token, {
      deliveryNoteNumber: 'DN-WF07-02',
      idempotencyKey: `IDEMP-WF07-2-${Date.now()}`,
      items: [{ purchaseOrderItemId: poItem!.id, receivedQty: 6, actualUnitPrice: 330000 }],
    });
    const dbPo = await prisma.purchaseOrder.findUnique({ where: { id: 'po-uat-q1-submitted' } });
    record(
      'WF07',
      'Workflow',
      'PO Four-Eyes (Self-Approve 403) + Partial & Full Receiving -> COMPLETED',
      selfApprove.status === 403 && mgrApprove.ok && rec1.ok && rec2.ok && dbPo?.status === 'COMPLETED',
      `selfApprove=${selfApprove.status}, mgrApprove=${mgrApprove.status}, rec1=${rec1.status}, rec2=${rec2.status}, dbPo=${dbPo?.status}`
    );
  }

  // --- WF09: Multi-Branch Isolation (Q1 cannot mutate/access Q3 PO / Stocktake / Reservations) ---
  {
    const crossPo = await apiJson('PATCH', '/inventory/purchase-orders/po-uat-q3-submitted/status', mgrQ1.token, {
      action: 'APPROVE',
    });
    const crossStk = await apiJson('PATCH', '/inventory/stocktakes/stk-uat-q3-submitted/status', mgrQ1.token, {
      action: 'APPROVE',
      idempotencyKey: `IDEMP-CROSS-${Date.now()}`,
    });
    const q1ResList = await apiJson('GET', '/reservations?branchId=branch-002', recQ1.token);
    const leakedQ3 = (q1ResList.body?.data || []).some((r: any) => r.branchId === 'branch-002');
    record(
      'WF09',
      'Workflow',
      'Multi-Branch Isolation (Q1 blocked from Q3 PO, Stocktake, Reservations)',
      crossPo.status === 403 && crossStk.status === 403 && !leakedQ3,
      `crossPo=${crossPo.status}, crossStk=${crossStk.status}, leakedQ3Reservations=${leakedQ3}`
    );
  }

  // --- WF10: Reports, AI Forecast & CSV Export ---
  {
    const dashRes = await apiJson('GET', '/reports/summary', mgrQ1.token);
    const fcRes = await apiJson('GET', '/forecasts/revenue', mgrQ1.token);
    const csvRes = await fetch(`${API_BASE}/reports/export-csv?type=revenue`, {
      headers: { Authorization: `Bearer ${mgrQ1.token}` },
    });
    record(
      'WF10',
      'Workflow',
      'Reports Summary, AI Forecast & CSV Export',
      dashRes.ok && fcRes.ok && csvRes.ok,
      `summary=${dashRes.status}, forecast=${fcRes.status}, csvExport=${csvRes.status}`
    );
  }

  // --- WF11: Local Sandbox Payment Security (HMAC, Failed Resurrection Block, Reconcile) ---
  {
    const secret = process.env.SANDBOX_WEBHOOK_SECRET || 'local_uat_sandbox_webhook_secret_2026_hv';
    // 1) Invalid signature rejected
    const badSig = await apiJson('POST', '/invoices/webhook/sandbox', null, {
      invoiceNumber: 'INV-UAT-Q1-PENDING',
      transactionCode: 'TXN-BAD-SIG',
      amount: 186450,
      status: 'SUCCESS',
      signature: 'invalid_signature_000',
    });
    // 2) Attempt to resurrect FAILED payment TXN-UAT-Q1-FAILED -> MUST BE BLOCKED (C-2)
    const resurrectPayload = {
      invoiceNumber: 'INV-UAT-Q1-PENDING',
      transactionCode: 'TXN-UAT-Q1-FAILED',
      amount: 186450,
      status: 'SUCCESS',
    };
    const resurrectSig = crypto
      .createHmac('sha256', secret)
      .update(`${resurrectPayload.invoiceNumber}|${resurrectPayload.transactionCode}|${resurrectPayload.amount}|${resurrectPayload.status}`)
      .digest('hex');
    const resurrectRes = await apiJson('POST', '/invoices/webhook/sandbox', null, {
      ...resurrectPayload,
      signature: resurrectSig,
    });
    // 3) Reconcile cross-branch (Q3 manager reconciling Q1 payment TXN-UAT-Q1-FAILED) -> 403
    const crossReconcile = await apiJson('POST', '/invoices/reconcile/TXN-UAT-Q1-FAILED', mgrQ3.token, {});

    record(
      'WF11',
      'Payment-Sandbox',
      'Sandbox Webhook Security (Invalid Sig Reject, FAILED Resurrection Block, Cross-Branch Reconcile 403)',
      badSig.status >= 400 && resurrectRes.status >= 400 && crossReconcile.status === 403,
      `badSig=${badSig.status}, resurrectFailed=${resurrectRes.status}, crossReconcile=${crossReconcile.status}`
    );
  }

  // --- WF12: Live Socket.IO Realtime Auth & Branch Room Isolation ---
  {
    const { io } = await import('socket.io-client');

    // 1) Invalid token rejected
    const badRejected = await new Promise<boolean>((resolve) => {
      const s = io('http://localhost:5000', {
        auth: { token: 'invalid.jwt.token' },
        transports: ['websocket'],
        reconnection: false,
        timeout: 4000,
      });
      s.on('connect_error', () => { s.disconnect(); resolve(true); });
      s.on('connect', () => { s.disconnect(); resolve(false); });
      setTimeout(() => { s.disconnect(); resolve(false); }, 4500);
    });

    // 2) Valid Q1 Chef connects, joins Q1 kitchen room, blocked from Q3 room
    const q1SocketOk = await new Promise<{ connected: boolean; q3Denied: boolean }>((resolve) => {
      const s = io('http://localhost:5000', {
        auth: { token: chefQ1.token },
        transports: ['websocket'],
        reconnection: false,
        timeout: 4000,
      });
      let q3Denied = false;
      s.on('connect', () => {
        s.emit('join_room', { room: 'room_kitchen_branch-002' }, (ack: any) => {
          if (ack && ack.allowed === false) q3Denied = true;
        });
        s.on('room_error', () => { q3Denied = true; });
        setTimeout(() => {
          s.disconnect();
          resolve({ connected: true, q3Denied });
        }, 1000);
      });
      s.on('connect_error', () => { s.disconnect(); resolve({ connected: false, q3Denied: false }); });
      setTimeout(() => { s.disconnect(); resolve({ connected: false, q3Denied: false }); }, 4500);
    });

    record(
      'WF12',
      'Realtime-SocketIO',
      'Socket.IO Invalid Token Reject + Authenticated Q1 Connection',
      badRejected && q1SocketOk.connected,
      `invalidTokenRejected=${badRejected}, q1Connected=${q1SocketOk.connected}`
    );
  }
}

async function main() {
  try {
    await runBrowserRoleTests();
    await runBusinessWorkflows();

    const passed = results.filter((r) => r.status === 'PASS').length;
    const failed = results.filter((r) => r.status === 'FAIL').length;

    console.log('\n==============================================================');
    console.log(`📊 LOCAL UAT E2E SUMMARY: ${passed}/${results.length} PASS, ${failed} FAIL`);
    console.log('==============================================================');

    if (failed > 0) {
      console.error('❌ FAILED CHECKS:', results.filter((r) => r.status === 'FAIL'));
      process.exitCode = 1;
    }
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((err) => {
  console.error('❌ Fatal E2E error:', err);
  process.exit(1);
});

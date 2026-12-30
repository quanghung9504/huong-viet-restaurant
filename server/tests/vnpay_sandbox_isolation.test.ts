import { describe, it, expect, beforeAll, afterAll, afterEach } from 'vitest';
import request from 'supertest';
import { app } from '../src/app.js';
import { prisma } from '../src/lib/prisma.js';
import { generateToken } from '../src/lib/jwt.js';
import { validateStartupEnv } from '../src/lib/envValidator.js';
import {
  VNPayGatewayProvider,
  VNPAY_SANDBOX_NOTICE,
  getVNPayPublicGatewayStatus,
  signVNPayParams,
  encodeVNPayParamValue,
  validateVNPayEnvironment,
} from '../src/modules/invoices/paymentGateway.js';
import { invoiceService } from '../src/modules/invoices/invoice.service.js';
import { reportsService } from '../src/modules/reports/reports.service.js';

const SANDBOX_PAYMENT_URL = 'https://sandbox.vnpaytest.vn/paymentv2/vpcpay.html';
const SANDBOX_API_URL = 'https://sandbox.vnpaytest.vn/merchant_webapi/api/transaction';
const PROD_PAYMENT_URL = 'https://pay.vnpayment.vn/paymentv2/vpcpay.html';
const PROD_API_URL = 'https://pay.vnpayment.vn/merchant_webapi/api/transaction';
const PROD_RETURN_URL = 'https://huong-viet-restaurant.vercel.app/payment/vnpay-return';
const LOCAL_RETURN_URL = 'http://localhost:5173/payment/vnpay-return';

const TEST_TMN_SANDBOX = 'SBX_TEST_TMN';
const TEST_SECRET_SANDBOX = 'SBX_SECRET_KEY_ISOLATED_TEST_1234567890';
const TEST_TMN_PROD = 'PROD_MERCHANT_99';
const TEST_SECRET_PROD = 'PROD_SECRET_KEY_ISOLATED_TEST_0987654321';

function buildSignedVNPayParams(params: Record<string, string>, secret: string) {
  const clean: Record<string, string> = { ...params };
  delete clean.vnp_SecureHash;
  delete clean.vnp_SecureHashType;
  return { ...clean, vnp_SecureHash: signVNPayParams(clean, secret) };
}

function toQueryString(params: Record<string, string>): string {
  return Object.keys(params)
    .sort()
    .map((k) => `${k}=${encodeVNPayParamValue(params[k])}`)
    .join('&');
}

describe('VNPay Sandbox Lock, Anti-Mix Isolation & Real Revenue Exclusion', () => {
  let branchQ1: any;
  let tableQ1: any;
  let cashierQ1: any;
  let managerQ1: any;
  let cashierTokenQ1: string;
  const createdSessionIds: string[] = [];

  const envSnapshot = { ...process.env };

  function setValidSandboxEnv() {
    process.env.PAYMENT_GATEWAY_MODE = 'sandbox';
    process.env.VNPAY_TMN_CODE = TEST_TMN_SANDBOX;
    process.env.VNPAY_HASH_SECRET = TEST_SECRET_SANDBOX;
    process.env.VNPAY_URL = SANDBOX_PAYMENT_URL;
    process.env.VNPAY_API_URL = SANDBOX_API_URL;
    process.env.VNPAY_RETURN_URL = LOCAL_RETURN_URL;
    process.env.VNPAY_VERSION = '2.1.0';
    process.env.VNPAY_COMMAND = 'pay';
    process.env.VNPAY_CURRENCY = 'VND';
    process.env.VNPAY_LOCALE = 'vn';
  }

  function setValidProdEnv() {
    process.env.PAYMENT_GATEWAY_MODE = 'production';
    process.env.VNPAY_TMN_CODE = TEST_TMN_PROD;
    process.env.VNPAY_HASH_SECRET = TEST_SECRET_PROD;
    process.env.VNPAY_URL = PROD_PAYMENT_URL;
    process.env.VNPAY_API_URL = PROD_API_URL;
    process.env.VNPAY_RETURN_URL = PROD_RETURN_URL;
    process.env.VNPAY_VERSION = '2.1.0';
    process.env.VNPAY_COMMAND = 'pay';
    process.env.VNPAY_CURRENCY = 'VND';
    process.env.VNPAY_LOCALE = 'vn';
  }

  async function createInvoiceFixture(amount = 240000) {
    const suffix = `${Date.now()}-${Math.floor(Math.random() * 1_000_000)}`;
    await prisma.restaurantTable.update({
      where: { id: tableQ1.id },
      data: { status: 'OCCUPIED' },
    });
    const session = await prisma.serviceSession.create({
      data: {
        branchId: branchQ1.id,
        tableId: tableQ1.id,
        openedById: cashierQ1.id,
        sessionToken: `tok-sbx-${suffix}`,
        status: 'OPEN',
        guestCount: 2,
      },
    });
    createdSessionIds.push(session.id);

    const invoice = await prisma.invoice.create({
      data: {
        sessionId: session.id,
        invoiceNumber: `INV-SBX-${suffix}`,
        subtotal: amount,
        taxAmount: 0,
        serviceFeeAmount: 0,
        discountAmount: 0,
        depositDeducted: 0,
        finalAmount: amount,
        status: 'PENDING',
        paymentMethod: 'VNPAY',
      },
    });
    return { session, invoice };
  }

  beforeAll(async () => {
    const dbCheck: Array<{ current_database: string }> =
      await prisma.$queryRaw`SELECT current_database()`;
    expect(dbCheck[0]?.current_database).toBe('restaurant_test_db');

    branchQ1 = await prisma.branch.findFirst({ where: { code: 'HV-Q1' } });
    tableQ1 = await prisma.restaurantTable.findFirst({ where: { branchId: branchQ1.id } });
    cashierQ1 = await prisma.user.findFirst({ where: { role: 'CASHIER', branchId: branchQ1.id } });
    managerQ1 = await prisma.user.findFirst({ where: { role: 'MANAGER', branchId: branchQ1.id } });
    expect(branchQ1 && tableQ1 && cashierQ1 && managerQ1).toBeTruthy();

    cashierTokenQ1 = generateToken({
      userId: cashierQ1.id,
      email: cashierQ1.email,
      role: 'CASHIER',
      branchId: branchQ1.id,
    });
  });

  afterEach(() => {
    process.env = { ...envSnapshot };
  });

  afterAll(async () => {
    process.env = { ...envSnapshot };
    if (createdSessionIds.length > 0) {
      const invoices = await prisma.invoice.findMany({
        where: { sessionId: { in: createdSessionIds } },
        select: { id: true },
      });
      const invIds = invoices.map((i) => i.id);
      if (invIds.length > 0) {
        const payments = await prisma.payment.findMany({
          where: { invoiceId: { in: invIds } },
          select: { id: true },
        });
        const payIds = payments.map((p) => p.id);
        if (payIds.length > 0) {
          await prisma.auditLog.deleteMany({ where: { entityId: { in: payIds } } });
        }
        await prisma.payment.deleteMany({ where: { invoiceId: { in: invIds } } });
        await prisma.invoice.deleteMany({ where: { id: { in: invIds } } });
      }
      await prisma.serviceSession.deleteMany({ where: { id: { in: createdSessionIds } } });
    }
  });

  it('1. Fail-closed khi thiếu hoặc sai PAYMENT_GATEWAY_MODE — không tự chuyển sang Production hay fallback', async () => {
    setValidSandboxEnv();
    const { invoice } = await createInvoiceFixture(180000);
    const provider = new VNPayGatewayProvider();

    for (const invalidMode of [undefined, '', '   ', 'sandbox ', 'live', 'staging', 'auto']) {
      if (invalidMode === undefined) delete process.env.PAYMENT_GATEWAY_MODE;
      else process.env.PAYMENT_GATEWAY_MODE = invalidMode;

      const envCheck = validateVNPayEnvironment();
      expect(envCheck.valid).toBe(false);

      const statusRes = await request(app).get('/api/v1/invoices/vnpay/status');
      expect(statusRes.status).toBe(200);
      expect(statusRes.body.data.configured).toBe(false);
      expect(statusRes.body.data.mode).toBe('invalid');
      expect(statusRes.body.data.displayNotice).toBeNull();

      const createRes = await request(app)
        .post('/api/v1/invoices/vnpay/create')
        .set('Authorization', `Bearer ${cashierTokenQ1}`)
        .send({ invoiceId: invoice.id });
      expect(createRes.status).toBe(400);

      const qRes = await provider.queryTransaction(invoice.invoiceNumber, { invoiceNumber: invoice.invoiceNumber });
      expect(qRes.status).toBe('BLOCKED');
      expect(qRes.verified).toBe(false);

      const rRes = await provider.refundTransaction({
        invoiceNumber: invoice.invoiceNumber,
        transactionCode: '14999999',
        amountVND: 180000,
        transactionDate: '20261229120000',
        createdBy: cashierQ1.email,
        reason: 'Fail-closed test',
      });
      expect(rRes.status).toBe('BLOCKED');
      expect(rRes.verified).toBe(false);
    }

    const payments = await prisma.payment.findMany({ where: { invoiceId: invoice.id } });
    expect(payments).toHaveLength(0);
  });

  it('2. Chặn trộn cấu hình Sandbox và Production trên Create, Webhook/IPN, QueryDR, Refund và Startup', async () => {
    const { invoice } = await createInvoiceFixture(220000);
    const provider = new VNPayGatewayProvider();

    // Case A: PAYMENT_GATEWAY_MODE=sandbox nhưng VNPAY_URL / VNPAY_API_URL trỏ Production -> FAIL-CLOSED
    setValidSandboxEnv();
    process.env.VNPAY_URL = PROD_PAYMENT_URL;
    process.env.VNPAY_API_URL = PROD_API_URL;

    expect(validateVNPayEnvironment().valid).toBe(false);
    expect(getVNPayPublicGatewayStatus().configured).toBe(false);

    const mixedCreateA = await request(app)
      .post('/api/v1/invoices/vnpay/create')
      .set('Authorization', `Bearer ${cashierTokenQ1}`)
      .send({ invoiceId: invoice.id });
    expect(mixedCreateA.status).toBe(400);

    const mixedIpnA = buildSignedVNPayParams(
      {
        vnp_TmnCode: TEST_TMN_SANDBOX,
        vnp_Amount: '22000000',
        vnp_TxnRef: invoice.invoiceNumber,
        vnp_TransactionNo: '14500001',
        vnp_ResponseCode: '00',
        vnp_TransactionStatus: '00',
      },
      TEST_SECRET_SANDBOX
    );
    const ipnResA = await request(app).get(`/api/v1/invoices/vnpay/ipn?${toQueryString(mixedIpnA)}`);
    expect(ipnResA.body.RspCode).not.toBe('00');
    expect((await provider.queryTransaction(invoice.invoiceNumber)).status).toBe('BLOCKED');

    // Case B: PAYMENT_GATEWAY_MODE=production nhưng VNPAY_URL / VNPAY_API_URL trỏ Sandbox -> FAIL-CLOSED
    setValidProdEnv();
    process.env.VNPAY_URL = SANDBOX_PAYMENT_URL;
    process.env.VNPAY_API_URL = SANDBOX_API_URL;

    expect(validateVNPayEnvironment().valid).toBe(false);
    expect(getVNPayPublicGatewayStatus().configured).toBe(false);

    const mixedCreateB = await request(app)
      .post('/api/v1/invoices/vnpay/create')
      .set('Authorization', `Bearer ${cashierTokenQ1}`)
      .send({ invoiceId: invoice.id });
    expect(mixedCreateB.status).toBe(400);

    const mixedIpnB = buildSignedVNPayParams(
      {
        vnp_TmnCode: TEST_TMN_PROD,
        vnp_Amount: '22000000',
        vnp_TxnRef: invoice.invoiceNumber,
        vnp_TransactionNo: '14500002',
        vnp_ResponseCode: '00',
        vnp_TransactionStatus: '00',
      },
      TEST_SECRET_PROD
    );
    const ipnResB = await request(app).get(`/api/v1/invoices/vnpay/ipn?${toQueryString(mixedIpnB)}`);
    expect(ipnResB.body.RspCode).not.toBe('00');
    expect((await provider.queryTransaction(invoice.invoiceNumber)).status).toBe('BLOCKED');

    // Case C: NODE_ENV=production Startup Validator từ chối khởi động khi thiếu PAYMENT_GATEWAY_MODE hoặc trộn URL
    process.env.NODE_ENV = 'production';
    process.env.DATABASE_URL = 'postgresql://postgres:pass@localhost:5432/restaurant_db';
    process.env.JWT_SECRET = 'A'.repeat(40);
    setValidProdEnv();
    process.env.VNPAY_URL = SANDBOX_PAYMENT_URL;
    expect(() => validateStartupEnv()).toThrow(/CRITICAL VNPay/i);

    delete process.env.PAYMENT_GATEWAY_MODE;
    expect(() => validateStartupEnv()).toThrow(/PAYMENT_GATEWAY_MODE/i);
  });

  it('3. Backend quyết định chế độ Sandbox vs Production — nhãn hiển thị đúng và không lộ secret', async () => {
    // 3A. Chế độ Sandbox ngay cả khi NODE_ENV=production (Production deploy khóa Sandbox)
    process.env.NODE_ENV = 'production';
    process.env.DATABASE_URL = 'postgresql://postgres:pass@localhost:5432/restaurant_db';
    process.env.JWT_SECRET = 'B'.repeat(40);
    setValidSandboxEnv();

    expect(() => validateStartupEnv()).not.toThrow();

    const sbxRes = await request(app).get('/api/v1/invoices/vnpay/status');
    expect(sbxRes.status).toBe(200);
    expect(sbxRes.body.data).toEqual({
      provider: 'VNPAY',
      configured: true,
      mode: 'sandbox',
      isSandbox: true,
      displayNotice: VNPAY_SANDBOX_NOTICE,
    });
    const rawSbxText = JSON.stringify(sbxRes.body);
    expect(rawSbxText).not.toContain(TEST_TMN_SANDBOX);
    expect(rawSbxText).not.toContain(TEST_SECRET_SANDBOX);

    // 3B. Chế độ Production hợp lệ -> isSandbox=false, KHÔNG có nhãn Sandbox
    setValidProdEnv();
    expect(() => validateStartupEnv()).not.toThrow();

    const prodRes = await request(app).get('/api/v1/invoices/vnpay/status');
    expect(prodRes.status).toBe(200);
    expect(prodRes.body.data).toEqual({
      provider: 'VNPAY',
      configured: true,
      mode: 'production',
      isSandbox: false,
      displayNotice: null,
    });
  });

  it('4. Giao dịch VNPay Sandbox được đánh dấu isSandbox=true và KHÔNG tính vào doanh thu thanh toán thật', async () => {
    setValidSandboxEnv();

    const reportBefore = await reportsService.getDashboardSummary(branchQ1.id);
    const opsBefore = await reportsService.getOperationalOverview(branchQ1.id);

    // 4A. Thanh toán qua VNPay Sandbox -> PAID trong DB nhưng bị loại khỏi doanh thu thật
    const { invoice: sbxInv } = await createInvoiceFixture(350000);
    const createRes = await request(app)
      .post('/api/v1/invoices/vnpay/create')
      .set('Authorization', `Bearer ${cashierTokenQ1}`)
      .send({ invoiceId: sbxInv.id });
    expect(createRes.status).toBe(201);
    expect(createRes.body.data.isSandbox).toBe(true);
    expect(createRes.body.data.gatewayMode).toBe('sandbox');
    expect(createRes.body.data.gatewayNotice).toBe(VNPAY_SANDBOX_NOTICE);

    const ipnParams = buildSignedVNPayParams(
      {
        vnp_TmnCode: TEST_TMN_SANDBOX,
        vnp_Amount: '35000000',
        vnp_TxnRef: sbxInv.invoiceNumber,
        vnp_TransactionNo: `1490${Date.now().toString().slice(-6)}`,
        vnp_ResponseCode: '00',
        vnp_TransactionStatus: '00',
      },
      TEST_SECRET_SANDBOX
    );
    const ipnRes = await request(app).get(`/api/v1/invoices/vnpay/ipn?${toQueryString(ipnParams)}`);
    expect(ipnRes.status).toBe(200);
    expect(ipnRes.body.RspCode).toBe('00');

    const dbPay = await prisma.payment.findFirst({ where: { invoiceId: sbxInv.id } });
    expect(dbPay?.status).toBe('SUCCESS');
    expect((dbPay?.gatewayResponse as any)?.isSandbox).toBe(true);
    expect((dbPay?.gatewayResponse as any)?.gatewayMode).toBe('sandbox');

    const retRes = await request(app)
      .get(`/api/v1/invoices/vnpay/return?${toQueryString(ipnParams)}`)
      .set('Authorization', `Bearer ${cashierTokenQ1}`);
    expect(retRes.status).toBe(200);
    expect(retRes.body.data.status).toBe('PAID');
    expect(retRes.body.data.isSandbox).toBe(true);
    expect(retRes.body.data.gatewayNotice).toBe(VNPAY_SANDBOX_NOTICE);

    const reportAfterSandbox = await reportsService.getDashboardSummary(branchQ1.id);
    const opsAfterSandbox = await reportsService.getOperationalOverview(branchQ1.id);

    // Doanh thu thật KHÔNG tăng thêm 350.000đ từ giao dịch Sandbox
    expect(reportAfterSandbox.summary.totalRevenue).toBe(reportBefore.summary.totalRevenue);
    expect(reportAfterSandbox.summary.sandboxExcludedCount).toBeGreaterThanOrEqual(
      (reportBefore.summary.sandboxExcludedCount || 0) + 1
    );
    expect(reportAfterSandbox.summary.sandboxExcludedAmount).toBeGreaterThanOrEqual(
      (reportBefore.summary.sandboxExcludedAmount || 0) + 350000
    );
    expect(opsAfterSandbox.summary.paidInvoicesCount).toBe(opsBefore.summary.paidInvoicesCount);

    // 4B. Đối chứng: Thanh toán tiền mặt thật (CASH) vẫn được ghi nhận vào doanh thu thật
    const menuItem = await prisma.menuItem.findFirst({ where: { status: 'AVAILABLE' } });
    expect(menuItem).toBeTruthy();

    const suffix = `${Date.now()}-${Math.floor(Math.random() * 1_000_000)}`;
    const cashSession = await prisma.serviceSession.create({
      data: {
        branchId: branchQ1.id,
        tableId: tableQ1.id,
        openedById: cashierQ1.id,
        sessionToken: `tok-cash-${suffix}`,
        status: 'OPEN',
        guestCount: 2,
      },
    });
    createdSessionIds.push(cashSession.id);
    await prisma.order.create({
      data: {
        sessionId: cashSession.id,
        orderNumber: `ORD-CASH-${suffix}`,
        status: 'SERVED',
        createdById: cashierQ1.id,
        totalEstimatedAmount: 100000,
        orderItems: {
          create: {
            menuItemId: menuItem!.id,
            itemName: menuItem!.name,
            itemPrice: 100000,
            quantity: 1,
            status: 'SERVED',
          },
        },
      },
    });

    const cashInvoice = await invoiceService.processPayment(
      {
        sessionId: cashSession.id,
        paymentMethod: 'CASH',
        cashierId: cashierQ1.id,
        idempotencyKey: `cash-real-${suffix}`,
      },
      { role: 'CASHIER', branchId: branchQ1.id, email: cashierQ1.email }
    );

    const reportAfterCash = await reportsService.getDashboardSummary(branchQ1.id);
    expect(reportAfterCash.summary.totalRevenue).toBe(
      reportAfterSandbox.summary.totalRevenue + Number(cashInvoice.finalAmount)
    );
  });
});

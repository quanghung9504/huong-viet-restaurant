import { describe, it, expect, beforeAll, afterAll, afterEach } from 'vitest';
import request from 'supertest';
import { app } from '../src/app.js';
import { prisma } from '../src/lib/prisma.js';
import { generateToken } from '../src/lib/jwt.js';
import {
  VNPayGatewayProvider,
  formatVNPayDateGMT7,
  encodeVNPayParamValue,
  buildVNPaySignData,
  signVNPayParams,
} from '../src/modules/invoices/paymentGateway.js';

const TEST_VNPAY_URL = 'https://sandbox.vnpayment.vn/paymentv2/vpcpay.html';
const TEST_VNPAY_RETURN_URL = 'http://localhost:5173/payment/vnpay-return';
const TEST_TMN_CODE = 'MCH2A_TMN_01';
const TEST_HASH_SECRET = 'MCH2A_TEST_SECRET_KEY_VNPAY_210_ABCDEF1234567890';

function buildSignedVNPayParams(params: Record<string, string>, secret: string = TEST_HASH_SECRET) {
  const clean: Record<string, string> = { ...params };
  delete clean.vnp_SecureHash;
  delete clean.vnp_SecureHashType;
  const vnp_SecureHash = signVNPayParams(clean, secret);
  return { ...clean, vnp_SecureHash };
}

function toQueryString(params: Record<string, string>): string {
  return Object.keys(params)
    .sort()
    .map((k) => `${k}=${encodeVNPayParamValue(params[k])}`)
    .join('&');
}

describe('MERCHANT PHASE 2A — VNPay 2.1.0 Create Payment, IPN & Return URL', () => {
  let branchQ1: any;
  let branchQ3: any;
  let tableQ1: any;
  let cashierQ1: any;
  let cashierQ3: any;
  let waiterQ1: any;
  let cashierTokenQ1: string;
  let cashierTokenQ3: string;
  let waiterTokenQ1: string;

  const createdSessionIds: string[] = [];

  const savedEnv = {
    VNPAY_URL: process.env.VNPAY_URL,
    VNPAY_RETURN_URL: process.env.VNPAY_RETURN_URL,
    VNPAY_TMN_CODE: process.env.VNPAY_TMN_CODE,
    VNPAY_HASH_SECRET: process.env.VNPAY_HASH_SECRET,
    VNPAY_VERSION: process.env.VNPAY_VERSION,
    VNPAY_COMMAND: process.env.VNPAY_COMMAND,
    VNPAY_CURRENCY: process.env.VNPAY_CURRENCY,
    VNPAY_LOCALE: process.env.VNPAY_LOCALE,
  };

  function setTestVNPayEnv() {
    process.env.VNPAY_URL = TEST_VNPAY_URL;
    process.env.VNPAY_RETURN_URL = TEST_VNPAY_RETURN_URL;
    process.env.VNPAY_TMN_CODE = TEST_TMN_CODE;
    process.env.VNPAY_HASH_SECRET = TEST_HASH_SECRET;
    process.env.VNPAY_VERSION = '2.1.0';
    process.env.VNPAY_COMMAND = 'pay';
    process.env.VNPAY_CURRENCY = 'VND';
    process.env.VNPAY_LOCALE = 'vn';
  }

  async function createInvoiceFixture(opts?: {
    branchId?: string;
    invoiceStatus?: 'PENDING' | 'PAID' | 'REFUNDED' | 'CANCELLED';
    paymentMethod?: 'VNPAY' | 'CASH' | 'BANK_TRANSFER';
    finalAmount?: number;
    existingPayment?: { status: 'PENDING' | 'SUCCESS' | 'FAILED' | 'REFUNDED'; transactionCode?: string };
  }) {
    const suffix = `${Date.now()}-${Math.floor(Math.random() * 1_000_000)}`;
    const targetBranchId = opts?.branchId || branchQ1.id;

    await prisma.restaurantTable.update({
      where: { id: tableQ1.id },
      data: { status: 'OCCUPIED' },
    });

    const session = await prisma.serviceSession.create({
      data: {
        branchId: targetBranchId,
        tableId: tableQ1.id,
        openedById: cashierQ1.id,
        sessionToken: `tok-mch2a-${suffix}`,
        status: opts?.invoiceStatus === 'PAID' || opts?.invoiceStatus === 'REFUNDED' ? 'CLOSED' : 'OPEN',
        guestCount: 2,
      },
    });
    createdSessionIds.push(session.id);

    const amount = opts?.finalAmount ?? 350000;
    const invNumber = `INV-MCH2A-${suffix}`;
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
        status: opts?.invoiceStatus ?? 'PENDING',
        paymentMethod: opts?.paymentMethod ?? 'VNPAY',
        ...(opts?.existingPayment && {
          payments: {
            create: {
              transactionCode: opts.existingPayment.transactionCode || `TXN-MCH2A-${suffix}`,
              amount,
              paymentMethod: opts?.paymentMethod ?? 'VNPAY',
              status: opts.existingPayment.status,
            },
          },
        }),
      },
      include: { payments: true },
    });

    return { session, invoice };
  }

  beforeAll(async () => {
    // Database Safety Check: MUST only write to restaurant_test_db
    const dbCheck: Array<{ current_database: string }> =
      await prisma.$queryRaw`SELECT current_database()`;
    expect(dbCheck[0]?.current_database).toBe('restaurant_test_db');

    setTestVNPayEnv();

    const branches = await prisma.branch.findMany({ orderBy: { code: 'asc' } });
    branchQ1 = branches[0];
    branchQ3 = branches[1] || branches[0];
    expect(branchQ1).toBeTruthy();

    tableQ1 = await prisma.restaurantTable.findFirst({
      where: { branchId: branchQ1.id },
    });
    expect(tableQ1).toBeTruthy();

    cashierQ1 = await prisma.user.findFirst({
      where: { role: 'CASHIER', branchId: branchQ1.id },
    });
    if (!cashierQ1) {
      cashierQ1 = await prisma.user.findFirst({ where: { role: 'SUPER_ADMIN' } });
    }
    expect(cashierQ1).toBeTruthy();

    cashierQ3 = await prisma.user.findFirst({
      where: { role: 'CASHIER', branchId: branchQ3.id },
    });
    waiterQ1 = await prisma.user.findFirst({
      where: { role: 'WAITER', branchId: branchQ1.id },
    });

    cashierTokenQ1 = generateToken({
      userId: cashierQ1.id,
      email: cashierQ1.email,
      role: 'CASHIER',
      branchId: branchQ1.id,
    });
    cashierTokenQ3 = generateToken({
      userId: cashierQ3?.id || cashierQ1.id,
      email: cashierQ3?.email || 'cashier.q3@test.local',
      role: 'CASHIER',
      branchId: branchQ3.id,
    });
    waiterTokenQ1 = generateToken({
      userId: waiterQ1?.id || cashierQ1.id,
      email: waiterQ1?.email || 'waiter.q1@test.local',
      role: 'WAITER',
      branchId: branchQ1.id,
    });
  });

  afterEach(() => {
    setTestVNPayEnv();
  });

  afterAll(async () => {
    for (const [k, v] of Object.entries(savedEnv)) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }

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

  // =========================================================================
  // A. UNIT TESTS — MCH-01 VNPay 2.1.0 Standardization
  // =========================================================================
  describe('A. Unit Tests — VNPay 2.1.0 Encoding, Signing, Timestamps & Config', () => {
    it('A1. Encodes spaces as + and signs/verifies HMAC-SHA512 accurately', async () => {
      const provider = new VNPayGatewayProvider();
      const fixedNow = new Date('2026-05-10T03:00:00.000Z'); // 10:00:00 GMT+7

      const created = await provider.createPayment({
        invoiceNumber: 'INV-UNIT-001',
        amount: 250000,
        orderInfo: 'Thanh toan hoa don INV-UNIT-001',
        ipAddress: '127.0.0.1',
        now: fixedNow,
      });

      expect(created.paymentUrl).toContain(TEST_VNPAY_URL);
      expect(created.paymentUrl).toContain('vnp_OrderInfo=Thanh+toan+hoa+don+INV-UNIT-001');
      expect(created.paymentUrl).toContain('vnp_Amount=25000000');
      expect(created.paymentUrl).toContain('vnp_Version=2.1.0');
      expect(created.paymentUrl).toContain('vnp_Command=pay');
      expect(created.paymentUrl).toContain('vnp_CurrCode=VND');
      expect(created.paymentUrl).toContain('vnp_Locale=vn');
      expect(created.createDate).toBe('20260510100000');
      expect(created.expireDate).toBe('20260510101500');

      // Re-verify signature extracted from generated URL
      const urlObj = new URL(created.paymentUrl);
      const rawHash = urlObj.searchParams.get('vnp_SecureHash')!;
      expect(rawHash).toMatch(/^[a-f0-9]{128}$/);

      const extracted: Record<string, string> = {};
      urlObj.searchParams.forEach((val, key) => {
        if (key !== 'vnp_SecureHash' && key !== 'vnp_SecureHashType') {
          extracted[key] = val;
        }
      });
      const recomputed = signVNPayParams(extracted, TEST_HASH_SECRET);
      expect(recomputed).toBe(rawHash);
    });

    it('A2. Formats GMT+7 timestamps accurately across midnight UTC boundary', () => {
      const utcLate = new Date('2026-12-31T18:30:45.000Z'); // 2027-01-01 01:30:45 GMT+7
      expect(formatVNPayDateGMT7(utcLate)).toBe('20270101013045');
      expect(encodeVNPayParamValue('A B C')).toBe('A+B+C');
      expect(buildVNPaySignData({ b: '2', a: '1 0' })).toBe('a=1+0&b=2');
    });

    it('A3. Rejects invalid HMAC-SHA512 signature and wrong vnp_TmnCode', () => {
      const provider = new VNPayGatewayProvider();
      const base = {
        vnp_TmnCode: TEST_TMN_CODE,
        vnp_Amount: '25000000',
        vnp_TxnRef: 'INV-UNIT-002',
        vnp_TransactionNo: '14567890',
        vnp_ResponseCode: '00',
        vnp_TransactionStatus: '00',
        vnp_OrderInfo: 'Thanh toan hoa don INV-UNIT-002',
      };

      const badHash = { ...base, vnp_SecureHash: '0'.repeat(128) };
      expect(provider.verifyWebhook(badHash).isValid).toBe(false);

      const wrongTmnPayload = buildSignedVNPayParams({ ...base, vnp_TmnCode: 'WRONG_TMN' });
      expect(provider.verifyWebhook(wrongTmnPayload).isValid).toBe(false);
    });

    it('A4. Rejects non-positive or fractional VND amounts and generates unique transactionCode', async () => {
      const provider = new VNPayGatewayProvider();
      await expect(
        provider.createPayment({ invoiceNumber: 'INV-BAD-0', amount: 0, orderInfo: 'Test' })
      ).rejects.toThrow();
      await expect(
        provider.createPayment({ invoiceNumber: 'INV-BAD-NEG', amount: -1000, orderInfo: 'Test' })
      ).rejects.toThrow();
      await expect(
        provider.createPayment({ invoiceNumber: 'INV-BAD-DEC', amount: 100.5, orderInfo: 'Test' })
      ).rejects.toThrow();

      const c1 = await provider.createPayment({ invoiceNumber: 'INV-U1', amount: 100000, orderInfo: 'T1' });
      const c2 = await provider.createPayment({ invoiceNumber: 'INV-U2', amount: 100000, orderInfo: 'T2' });
      expect(c1.transactionCode).not.toBe(c2.transactionCode);
    });

    it('A5. Fails closed when required VNPay environment variables are missing', async () => {
      const provider = new VNPayGatewayProvider();
      delete process.env.VNPAY_HASH_SECRET;
      await expect(
        provider.createPayment({ invoiceNumber: 'INV-NO-ENV', amount: 100000, orderInfo: 'Test' })
      ).rejects.toThrow(/Thiếu cấu hình VNPAY/i);

      setTestVNPayEnv();
      delete process.env.VNPAY_URL;
      await expect(
        provider.createPayment({ invoiceNumber: 'INV-NO-URL', amount: 100000, orderInfo: 'Test' })
      ).rejects.toThrow(/Thiếu cấu hình VNPAY/i);
    });

    it('A6. Appends and signs vnp_BankCode when valid bankCode is specified and rejects invalid values', async () => {
      const provider = new VNPayGatewayProvider();
      const created = await provider.createPayment({
        invoiceNumber: 'INV-UNIT-BANK',
        amount: 150000,
        orderInfo: 'Thanh toan NCB',
        bankCode: 'ncb',
      });

      const urlObj = new URL(created.paymentUrl);
      expect(urlObj.searchParams.get('vnp_BankCode')).toBe('NCB');

      const rawHash = urlObj.searchParams.get('vnp_SecureHash')!;
      const extracted: Record<string, string> = {};
      urlObj.searchParams.forEach((val, key) => {
        if (key !== 'vnp_SecureHash' && key !== 'vnp_SecureHashType') {
          extracted[key] = val;
        }
      });
      expect(signVNPayParams(extracted, TEST_HASH_SECRET)).toBe(rawHash);

      await expect(
        provider.createPayment({
          invoiceNumber: 'INV-BAD-BANK',
          amount: 150000,
          orderInfo: 'Bad bank',
          bankCode: 'NCB$BAD',
        })
      ).rejects.toThrow(/bankCode/i);
    });
  });

  // =========================================================================
  // B. API CREATE PAYMENT TESTS — POST /api/v1/invoices/vnpay/create
  // =========================================================================
  describe('B. API Tests — POST /api/v1/invoices/vnpay/create', () => {
    it('B1. Creates VNPay payment URL, persists Payment PENDING, keeps Invoice PENDING, ignores spoofed client amount', async () => {
      const { invoice } = await createInvoiceFixture({ finalAmount: 420000 });

      const res = await request(app)
        .post('/api/v1/invoices/vnpay/create')
        .set('Authorization', `Bearer ${cashierTokenQ1}`)
        .send({ invoiceId: invoice.id, amount: 1000 }); // Spoofed amount MUST be ignored

      expect(res.status).toBe(201);
      expect(res.body.data.invoiceId).toBe(invoice.id);
      expect(res.body.data.amount).toBe(420000);
      expect(res.body.data.status).toBe('PENDING');
      expect(res.body.data.paymentUrl).toContain('vnp_Amount=42000000');
      expect(res.body.data.paymentUrl).toContain(`vnp_TxnRef=${invoice.invoiceNumber}`);

      const dbInvoice = await prisma.invoice.findUnique({
        where: { id: invoice.id },
        include: { payments: true },
      });
      expect(dbInvoice?.status).toBe('PENDING');
      expect(dbInvoice?.payments).toHaveLength(1);
      expect(dbInvoice?.payments[0].status).toBe('PENDING');
      expect(Number(dbInvoice?.payments[0].amount)).toBe(420000);
    });

    it('B2. Rejects duplicate active PENDING payment with 409 Conflict', async () => {
      const { invoice } = await createInvoiceFixture({ finalAmount: 180000 });

      const first = await request(app)
        .post('/api/v1/invoices/vnpay/create')
        .set('Authorization', `Bearer ${cashierTokenQ1}`)
        .send({ invoiceId: invoice.id });
      expect(first.status).toBe(201);

      const second = await request(app)
        .post('/api/v1/invoices/vnpay/create')
        .set('Authorization', `Bearer ${cashierTokenQ1}`)
        .send({ invoiceId: invoice.id });
      expect(second.status).toBe(409);
    });

    it('B3. Returns 404 for unknown invoice, 400 for PAID invoice, 403 for cross-branch or unauthorized role', async () => {
      const notFound = await request(app)
        .post('/api/v1/invoices/vnpay/create')
        .set('Authorization', `Bearer ${cashierTokenQ1}`)
        .send({ invoiceId: '00000000-0000-0000-0000-000000000000' });
      expect(notFound.status).toBe(404);

      const { invoice: paidInv } = await createInvoiceFixture({ invoiceStatus: 'PAID', finalAmount: 200000 });
      const paidRes = await request(app)
        .post('/api/v1/invoices/vnpay/create')
        .set('Authorization', `Bearer ${cashierTokenQ1}`)
        .send({ invoiceId: paidInv.id });
      expect(paidRes.status).toBe(400);

      const { invoice: q1Inv } = await createInvoiceFixture({ branchId: branchQ1.id, finalAmount: 200000 });
      if (branchQ3.id !== branchQ1.id) {
        const crossBranchRes = await request(app)
          .post('/api/v1/invoices/vnpay/create')
          .set('Authorization', `Bearer ${cashierTokenQ3}`)
          .send({ invoiceId: q1Inv.id });
        expect(crossBranchRes.status).toBe(403);
      }

      const waiterRes = await request(app)
        .post('/api/v1/invoices/vnpay/create')
        .set('Authorization', `Bearer ${waiterTokenQ1}`)
        .send({ invoiceId: q1Inv.id });
      expect(waiterRes.status).toBe(403);
    });

    it('B4. Rolls back cleanly (zero Payment created) when VNPay env config is missing', async () => {
      const { invoice } = await createInvoiceFixture({ finalAmount: 150000 });
      delete process.env.VNPAY_RETURN_URL;

      const res = await request(app)
        .post('/api/v1/invoices/vnpay/create')
        .set('Authorization', `Bearer ${cashierTokenQ1}`)
        .send({ invoiceId: invoice.id });

      expect(res.status).toBe(400);
      const payments = await prisma.payment.findMany({ where: { invoiceId: invoice.id } });
      expect(payments).toHaveLength(0);
    });
  });

  // =========================================================================
  // C. IPN TESTS — GET /api/v1/invoices/vnpay/ipn
  // =========================================================================
  describe('C. IPN Tests — GET /api/v1/invoices/vnpay/ipn', () => {
    it('C1. End-to-end create -> valid IPN updates Payment SUCCESS, Invoice PAID, AuditLog, and is idempotent on replay', async () => {
      const { invoice } = await createInvoiceFixture({ finalAmount: 500000 });

      const createRes = await request(app)
        .post('/api/v1/invoices/vnpay/create')
        .set('Authorization', `Bearer ${cashierTokenQ1}`)
        .send({ invoiceId: invoice.id });
      expect(createRes.status).toBe(201);

      const vnpBankTxnNo = `1499${Date.now().toString().slice(-6)}`;
      const ipnParams = buildSignedVNPayParams({
        vnp_TmnCode: TEST_TMN_CODE,
        vnp_Amount: '50000000',
        vnp_TxnRef: invoice.invoiceNumber,
        vnp_TransactionNo: vnpBankTxnNo,
        vnp_ResponseCode: '00',
        vnp_TransactionStatus: '00',
        vnp_OrderInfo: `Thanh toan hoa don ${invoice.invoiceNumber}`,
      });

      const ipn1 = await request(app).get(`/api/v1/invoices/vnpay/ipn?${toQueryString(ipnParams)}`);
      expect(ipn1.status).toBe(200);
      expect(ipn1.body).toEqual({ RspCode: '00', Message: 'Confirm Success' });

      const updatedInv = await prisma.invoice.findUnique({
        where: { id: invoice.id },
        include: { payments: true },
      });
      expect(updatedInv?.status).toBe('PAID');
      expect(updatedInv?.payments).toHaveLength(1);
      expect(updatedInv?.payments[0].status).toBe('SUCCESS');
      expect(updatedInv?.payments[0].transactionCode).toBe(vnpBankTxnNo);

      const auditLogsBefore = await prisma.auditLog.findMany({
        where: { entityId: updatedInv!.payments[0].id, action: 'WEBHOOK_PAYMENT_SUCCESS' },
      });
      expect(auditLogsBefore).toHaveLength(1);

      // Replay identical IPN -> Idempotent '00', zero duplicate AuditLog
      const ipn2 = await request(app).get(`/api/v1/invoices/vnpay/ipn?${toQueryString(ipnParams)}`);
      expect(ipn2.status).toBe(200);
      expect(ipn2.body).toEqual({ RspCode: '00', Message: 'Confirm Success' });

      const auditLogsAfter = await prisma.auditLog.findMany({
        where: { entityId: updatedInv!.payments[0].id, action: 'WEBHOOK_PAYMENT_SUCCESS' },
      });
      expect(auditLogsAfter).toHaveLength(1);
    });

    it('C2. Returns exact VNPay RspCodes for invalid signature (97), wrong TMN (97), wrong amount (04), unknown order (01)', async () => {
      const { invoice } = await createInvoiceFixture({ finalAmount: 300000 });
      await request(app)
        .post('/api/v1/invoices/vnpay/create')
        .set('Authorization', `Bearer ${cashierTokenQ1}`)
        .send({ invoiceId: invoice.id });

      const base = {
        vnp_TmnCode: TEST_TMN_CODE,
        vnp_Amount: '30000000',
        vnp_TxnRef: invoice.invoiceNumber,
        vnp_TransactionNo: `1488${Date.now().toString().slice(-6)}`,
        vnp_ResponseCode: '00',
        vnp_TransactionStatus: '00',
        vnp_OrderInfo: `Thanh toan hoa don ${invoice.invoiceNumber}`,
      };

      // Invalid signature -> 97
      const badSigRes = await request(app).get(
        `/api/v1/invoices/vnpay/ipn?${toQueryString({ ...base, vnp_SecureHash: 'a'.repeat(128) })}`
      );
      expect(badSigRes.status).toBe(200);
      expect(badSigRes.body.RspCode).toBe('97');

      // Wrong TMN -> 97
      const wrongTmnRes = await request(app).get(
        `/api/v1/invoices/vnpay/ipn?${toQueryString(buildSignedVNPayParams({ ...base, vnp_TmnCode: 'BAD_TMN' }))}`
      );
      expect(wrongTmnRes.status).toBe(200);
      expect(wrongTmnRes.body.RspCode).toBe('97');

      // Wrong amount -> 04
      const wrongAmtRes = await request(app).get(
        `/api/v1/invoices/vnpay/ipn?${toQueryString(buildSignedVNPayParams({ ...base, vnp_Amount: '29900000' }))}`
      );
      expect(wrongAmtRes.status).toBe(200);
      expect(wrongAmtRes.body.RspCode).toBe('04');

      // Order not found -> 01
      const notFoundRes = await request(app).get(
        `/api/v1/invoices/vnpay/ipn?${toQueryString(buildSignedVNPayParams({ ...base, vnp_TxnRef: 'INV-NOT-EXIST-999999' }))}`
      );
      expect(notFoundRes.status).toBe(200);
      expect(notFoundRes.body.RspCode).toBe('01');

      // Invoice MUST still be PENDING
      const checkInv = await prisma.invoice.findUnique({ where: { id: invoice.id } });
      expect(checkInv?.status).toBe('PENDING');
    });

    it('C3. Failed payment IPN marks Payment FAILED, keeps Invoice PENDING, and blocks subsequent resurrection (02)', async () => {
      const { invoice } = await createInvoiceFixture({ finalAmount: 275000 });
      await request(app)
        .post('/api/v1/invoices/vnpay/create')
        .set('Authorization', `Bearer ${cashierTokenQ1}`)
        .send({ invoiceId: invoice.id });

      const txnNo = `1477${Date.now().toString().slice(-6)}`;
      const failedIpn = buildSignedVNPayParams({
        vnp_TmnCode: TEST_TMN_CODE,
        vnp_Amount: '27500000',
        vnp_TxnRef: invoice.invoiceNumber,
        vnp_TransactionNo: txnNo,
        vnp_ResponseCode: '24',
        vnp_TransactionStatus: '02',
        vnp_OrderInfo: `Thanh toan hoa don ${invoice.invoiceNumber}`,
      });

      const res1 = await request(app).get(`/api/v1/invoices/vnpay/ipn?${toQueryString(failedIpn)}`);
      expect(res1.status).toBe(200);
      expect(res1.body.RspCode).toBe('00');

      const invAfterFail = await prisma.invoice.findUnique({
        where: { id: invoice.id },
        include: { payments: true },
      });
      expect(invAfterFail?.status).toBe('PENDING');
      expect(invAfterFail?.payments[0].status).toBe('FAILED');

      // Attempt to resurrect same FAILED transaction with SUCCESS -> RspCode '02'
      const resurrectIpn = buildSignedVNPayParams({
        vnp_TmnCode: TEST_TMN_CODE,
        vnp_Amount: '27500000',
        vnp_TxnRef: invoice.invoiceNumber,
        vnp_TransactionNo: txnNo,
        vnp_ResponseCode: '00',
        vnp_TransactionStatus: '00',
        vnp_OrderInfo: `Thanh toan hoa don ${invoice.invoiceNumber}`,
      });
      const res2 = await request(app).get(`/api/v1/invoices/vnpay/ipn?${toQueryString(resurrectIpn)}`);
      expect(res2.status).toBe(200);
      expect(res2.body.RspCode).toBe('02');

      const invAfterResurrect = await prisma.invoice.findUnique({ where: { id: invoice.id } });
      expect(invAfterResurrect?.status).toBe('PENDING');
    });

    it('C4. Rejects callback after REFUNDED invoice with RspCode 02 and handles concurrent IPN safely', async () => {
      // 1. REFUNDED invoice guard
      const { invoice: refundedInv } = await createInvoiceFixture({
        invoiceStatus: 'REFUNDED',
        finalAmount: 190000,
        existingPayment: { status: 'REFUNDED' },
      });
      const refundIpn = buildSignedVNPayParams({
        vnp_TmnCode: TEST_TMN_CODE,
        vnp_Amount: '19000000',
        vnp_TxnRef: refundedInv.invoiceNumber,
        vnp_TransactionNo: refundedInv.payments[0].transactionCode,
        vnp_ResponseCode: '00',
        vnp_TransactionStatus: '00',
      });
      const refundRes = await request(app).get(`/api/v1/invoices/vnpay/ipn?${toQueryString(refundIpn)}`);
      expect(refundRes.status).toBe(200);
      expect(refundRes.body.RspCode).toBe('02');

      // 2. Concurrent IPN race condition test
      const { invoice: concInv } = await createInvoiceFixture({ finalAmount: 410000 });
      await request(app)
        .post('/api/v1/invoices/vnpay/create')
        .set('Authorization', `Bearer ${cashierTokenQ1}`)
        .send({ invoiceId: concInv.id });

      const concTxn = `1466${Date.now().toString().slice(-6)}`;
      const concIpn = buildSignedVNPayParams({
        vnp_TmnCode: TEST_TMN_CODE,
        vnp_Amount: '41000000',
        vnp_TxnRef: concInv.invoiceNumber,
        vnp_TransactionNo: concTxn,
        vnp_ResponseCode: '00',
        vnp_TransactionStatus: '00',
      });
      const qs = toQueryString(concIpn);

      const results = await Promise.all([
        request(app).get(`/api/v1/invoices/vnpay/ipn?${qs}`),
        request(app).get(`/api/v1/invoices/vnpay/ipn?${qs}`),
        request(app).get(`/api/v1/invoices/vnpay/ipn?${qs}`),
      ]);

      for (const r of results) {
        expect(r.status).toBe(200);
        expect(r.body.RspCode).toBe('00');
      }

      const finalInv = await prisma.invoice.findUnique({
        where: { id: concInv.id },
        include: { payments: true },
      });
      expect(finalInv?.status).toBe('PAID');
      expect(finalInv?.payments).toHaveLength(1);

      const audits = await prisma.auditLog.findMany({
        where: { entityId: finalInv!.payments[0].id, action: 'WEBHOOK_PAYMENT_SUCCESS' },
      });
      expect(audits).toHaveLength(1);
    });
  });

  // =========================================================================
  // D. RETURN URL TESTS — GET /api/v1/invoices/vnpay/return (STRICT READ-ONLY)
  // =========================================================================
  describe('D. Return URL Tests — GET /api/v1/invoices/vnpay/return (Read-Only)', () => {
    it('D1. Valid Return URL BEFORE IPN returns PENDING and performs ZERO database writes', async () => {
      const { invoice } = await createInvoiceFixture({ finalAmount: 320000 });
      const createRes = await request(app)
        .post('/api/v1/invoices/vnpay/create')
        .set('Authorization', `Bearer ${cashierTokenQ1}`)
        .send({ invoiceId: invoice.id });
      const paymentId = createRes.body.data.paymentId;

      const returnParams = buildSignedVNPayParams({
        vnp_TmnCode: TEST_TMN_CODE,
        vnp_Amount: '32000000',
        vnp_TxnRef: invoice.invoiceNumber,
        vnp_TransactionNo: `1455${Date.now().toString().slice(-6)}`,
        vnp_ResponseCode: '00',
        vnp_TransactionStatus: '00',
        vnp_OrderInfo: `Thanh toan hoa don ${invoice.invoiceNumber}`,
      });

      const retRes = await request(app)
        .get(`/api/v1/invoices/vnpay/return?${toQueryString(returnParams)}`)
        .set('Authorization', `Bearer ${cashierTokenQ1}`);

      expect(retRes.status).toBe(200);
      expect(retRes.body.data.valid).toBe(true);
      expect(retRes.body.data.status).toBe('PENDING');
      expect(retRes.body.data.message).toBe('Đang chờ xác nhận');

      // Verify ZERO DB writes!
      const dbInv = await prisma.invoice.findUnique({
        where: { id: invoice.id },
        include: { payments: true },
      });
      expect(dbInv?.status).toBe('PENDING');
      expect(dbInv?.paidAt).toBeNull();
      expect(dbInv?.payments[0].status).toBe('PENDING');

      const audits = await prisma.auditLog.findMany({ where: { entityId: paymentId } });
      expect(audits).toHaveLength(0);

      // Now send IPN -> PAID -> Return URL reflects DB truth (PAID)
      const ipnRes = await request(app).get(`/api/v1/invoices/vnpay/ipn?${toQueryString(returnParams)}`);
      expect(ipnRes.body.RspCode).toBe('00');

      const retAfterIpn = await request(app)
        .get(`/api/v1/invoices/vnpay/return?${toQueryString(returnParams)}`)
        .set('Authorization', `Bearer ${cashierTokenQ1}`);

      expect(retAfterIpn.status).toBe(200);
      expect(retAfterIpn.body.data.valid).toBe(true);
      expect(retAfterIpn.body.data.status).toBe('PAID');
      expect(retAfterIpn.body.data.message).toBe('Thanh toán thành công');
    });

    it('D2. Returns INVALID for bad signature, wrong amount, missing invoice; 403 for cross-branch; 401 unauthenticated', async () => {
      const { invoice } = await createInvoiceFixture({ finalAmount: 220000 });
      const base = {
        vnp_TmnCode: TEST_TMN_CODE,
        vnp_Amount: '22000000',
        vnp_TxnRef: invoice.invoiceNumber,
        vnp_TransactionNo: '14440001',
        vnp_ResponseCode: '00',
        vnp_TransactionStatus: '00',
      };

      // Unauthenticated -> 401
      const unauth = await request(app).get(
        `/api/v1/invoices/vnpay/return?${toQueryString(buildSignedVNPayParams(base))}`
      );
      expect(unauth.status).toBe(401);

      // Invalid signature -> INVALID
      const badSig = await request(app)
        .get(`/api/v1/invoices/vnpay/return?${toQueryString({ ...base, vnp_SecureHash: 'b'.repeat(128) })}`)
        .set('Authorization', `Bearer ${cashierTokenQ1}`);
      expect(badSig.status).toBe(200);
      expect(badSig.body.data.valid).toBe(false);
      expect(badSig.body.data.status).toBe('INVALID');

      // Wrong amount -> INVALID
      const wrongAmt = await request(app)
        .get(`/api/v1/invoices/vnpay/return?${toQueryString(buildSignedVNPayParams({ ...base, vnp_Amount: '11100000' }))}`)
        .set('Authorization', `Bearer ${cashierTokenQ1}`);
      expect(wrongAmt.status).toBe(200);
      expect(wrongAmt.body.data.valid).toBe(false);
      expect(wrongAmt.body.data.status).toBe('INVALID');

      // Missing invoice -> INVALID
      const missingInv = await request(app)
        .get(`/api/v1/invoices/vnpay/return?${toQueryString(buildSignedVNPayParams({ ...base, vnp_TxnRef: 'INV-MISSING-000' }))}`)
        .set('Authorization', `Bearer ${cashierTokenQ1}`);
      expect(missingInv.status).toBe(200);
      expect(missingInv.body.data.valid).toBe(false);
      expect(missingInv.body.data.status).toBe('INVALID');

      // Cross-branch staff -> 403
      if (branchQ3.id !== branchQ1.id) {
        const crossBranch = await request(app)
          .get(`/api/v1/invoices/vnpay/return?${toQueryString(buildSignedVNPayParams(base))}`)
          .set('Authorization', `Bearer ${cashierTokenQ3}`);
        expect(crossBranch.status).toBe(403);
      }
    });
  });
});

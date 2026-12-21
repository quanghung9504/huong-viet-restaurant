import { describe, it, expect, beforeAll, afterAll, afterEach, vi } from 'vitest';
import request from 'supertest';
import { app } from '../src/app.js';
import { prisma } from '../src/lib/prisma.js';
import { generateToken } from '../src/lib/jwt.js';
import {
  signVNPayQueryDRResponse,
  signVNPayRefundResponse,
  formatVNPayDateGMT7,
} from '../src/modules/invoices/paymentGateway.js';

const TEST_API_URL = 'https://sandbox.vnpayment.vn/merchant_webapi/api/transaction';
const TEST_VNPAY_URL = 'https://sandbox.vnpayment.vn/paymentv2/vpcpay.html';
const TEST_RETURN_URL = 'http://localhost:5173/payment/vnpay-return';
const TEST_TMN_CODE = 'MCH2B_TMN_01';
const TEST_HASH_SECRET = 'MCH2B_TEST_SECRET_KEY_VNPAY_210_9876543210ABCDEF';

function makeSignedQueryDRResponse(overrides: Record<string, any>, secret: string = TEST_HASH_SECRET) {
  const base: Record<string, any> = {
    vnp_ResponseId: `RESP-${Date.now()}`,
    vnp_Command: 'querydr',
    vnp_ResponseCode: '00',
    vnp_Message: 'Query success',
    vnp_TmnCode: TEST_TMN_CODE,
    vnp_TxnRef: 'INV-DEFAULT',
    vnp_Amount: '30000000',
    vnp_BankCode: 'NCB',
    vnp_PayDate: formatVNPayDateGMT7(new Date()),
    vnp_TransactionNo: '14900001',
    vnp_TransactionType: '01',
    vnp_TransactionStatus: '00',
    vnp_OrderInfo: 'Thanh toan hoa don',
    vnp_PromotionCode: '',
    vnp_PromotionAmount: '',
    ...overrides,
  };
  base.vnp_SecureHash = signVNPayQueryDRResponse(base, secret);
  return base;
}

function makeSignedRefundResponse(overrides: Record<string, any>, secret: string = TEST_HASH_SECRET) {
  const base: Record<string, any> = {
    vnp_ResponseId: `RRESP-${Date.now()}`,
    vnp_Command: 'refund',
    vnp_ResponseCode: '00',
    vnp_Message: 'Refund success',
    vnp_TmnCode: TEST_TMN_CODE,
    vnp_TxnRef: 'INV-DEFAULT',
    vnp_Amount: '30000000',
    vnp_BankCode: 'NCB',
    vnp_PayDate: formatVNPayDateGMT7(new Date()),
    vnp_TransactionNo: '14900001',
    vnp_TransactionType: '02',
    vnp_TransactionStatus: '05',
    vnp_OrderInfo: 'Hoan tien toan phan',
    ...overrides,
  };
  base.vnp_SecureHash = signVNPayRefundResponse(base, secret);
  return base;
}

function mockFetchJson(body: any, status = 200, delayMs = 0) {
  return vi.fn(async () => {
    if (delayMs > 0) {
      await new Promise((r) => setTimeout(r, delayMs));
    }
    return {
      status,
      ok: status >= 200 && status < 300,
      text: async () => (typeof body === 'string' ? body : JSON.stringify(body)),
    } as any;
  });
}

describe('MERCHANT PHASE 2B — VNPay 2.1.0 QueryDR, Full Refund & 8-Role RBAC', () => {
  let branchQ1: any;
  let branchQ3: any;
  let tableQ1: any;
  let managerQ1: any;
  let cashierQ1: any;
  let superAdmin: any;

  let superAdminToken: string;
  let managerTokenQ1: string;
  let managerTokenQ3: string;
  let cashierTokenQ1: string;
  let cashierTokenQ3: string;

  const createdSessionIds: string[] = [];

  const savedEnv = {
    VNPAY_API_URL: process.env.VNPAY_API_URL,
    VNPAY_URL: process.env.VNPAY_URL,
    VNPAY_RETURN_URL: process.env.VNPAY_RETURN_URL,
    VNPAY_TMN_CODE: process.env.VNPAY_TMN_CODE,
    VNPAY_HASH_SECRET: process.env.VNPAY_HASH_SECRET,
    VNPAY_VERSION: process.env.VNPAY_VERSION,
    VNPAY_RECONCILE_COOLDOWN_MS: process.env.VNPAY_RECONCILE_COOLDOWN_MS,
  };

  function setTestEnv() {
    process.env.VNPAY_API_URL = TEST_API_URL;
    process.env.VNPAY_URL = TEST_VNPAY_URL;
    process.env.VNPAY_RETURN_URL = TEST_RETURN_URL;
    process.env.VNPAY_TMN_CODE = TEST_TMN_CODE;
    process.env.VNPAY_HASH_SECRET = TEST_HASH_SECRET;
    process.env.VNPAY_VERSION = '2.1.0';
    process.env.VNPAY_RECONCILE_COOLDOWN_MS = '0';
  }

  function makeRoleToken(role: string, branchId: string | null) {
    return generateToken({
      userId: managerQ1.id,
      email: `${role.toLowerCase()}@test.huongviet.vn`,
      role,
      branchId,
    });
  }

  async function createFixture(opts?: {
    branchId?: string;
    invoiceStatus?: 'PENDING' | 'PAID' | 'REFUNDED' | 'CANCELLED';
    paymentStatus?: 'PENDING' | 'SUCCESS' | 'FAILED' | 'REFUNDED';
    finalAmount?: number;
    vnpayInitPending?: boolean;
  }) {
    const suffix = `${Date.now()}-${Math.floor(Math.random() * 1_000_000)}`;
    const branchId = opts?.branchId || branchQ1.id;

    await prisma.restaurantTable.update({
      where: { id: tableQ1.id },
      data: { status: 'OCCUPIED' },
    });

    const invStatus = opts?.invoiceStatus ?? 'PENDING';
    const payStatus = opts?.paymentStatus ?? (invStatus === 'PAID' ? 'SUCCESS' : 'PENDING');
    const amount = opts?.finalAmount ?? 300000;

    const session = await prisma.serviceSession.create({
      data: {
        branchId,
        tableId: tableQ1.id,
        openedById: cashierQ1.id,
        sessionToken: `tok-mch2b-${suffix}`,
        status: invStatus === 'PAID' || invStatus === 'REFUNDED' ? 'CLOSED' : 'OPEN',
        guestCount: 2,
      },
    });
    createdSessionIds.push(session.id);

    const invNumber = `INV-MCH2B-${suffix}`;
    const txnCode = opts?.vnpayInitPending ? `VNP-INIT-${suffix}` : `1490${suffix.slice(-6)}`;
    const createDate = formatVNPayDateGMT7(new Date());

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
        status: invStatus,
        paymentMethod: 'VNPAY',
        paidAt: invStatus === 'PAID' ? new Date() : null,
        payments: {
          create: {
            transactionCode: txnCode,
            amount,
            paymentMethod: 'VNPAY',
            status: payStatus,
            idempotencyKey: opts?.vnpayInitPending
              ? `VNPAY-INIT-${suffix}`
              : `MCH2B-${suffix}`,
            gatewayResponse: {
              vnp_TxnRef: invNumber,
              vnp_CreateDate: createDate,
              vnp_PayDate: createDate,
            },
          },
        },
      },
      include: { payments: true },
    });

    return { session, invoice, payment: invoice.payments[0] };
  }

  beforeAll(async () => {
    const dbCheck: Array<{ current_database: string }> =
      await prisma.$queryRaw`SELECT current_database()`;
    expect(dbCheck[0]?.current_database).toBe('restaurant_test_db');

    setTestEnv();

    const branches = await prisma.branch.findMany({ orderBy: { code: 'asc' } });
    branchQ1 = branches[0];
    branchQ3 = branches[1] || branches[0];

    tableQ1 = await prisma.restaurantTable.findFirst({ where: { branchId: branchQ1.id } });
    superAdmin = await prisma.user.findFirst({ where: { role: 'SUPER_ADMIN' } });
    managerQ1 =
      (await prisma.user.findFirst({ where: { role: 'MANAGER', branchId: branchQ1.id } })) ||
      superAdmin;
    cashierQ1 =
      (await prisma.user.findFirst({ where: { role: 'CASHIER', branchId: branchQ1.id } })) ||
      managerQ1;

    superAdminToken = generateToken({
      userId: superAdmin.id,
      email: superAdmin.email,
      role: 'SUPER_ADMIN',
      branchId: null,
    });
    managerTokenQ1 = generateToken({
      userId: managerQ1.id,
      email: managerQ1.email,
      role: 'MANAGER',
      branchId: branchQ1.id,
    });
    managerTokenQ3 = generateToken({
      userId: managerQ1.id,
      email: 'manager.q3@test.huongviet.vn',
      role: 'MANAGER',
      branchId: branchQ3.id,
    });
    cashierTokenQ1 = generateToken({
      userId: cashierQ1.id,
      email: cashierQ1.email,
      role: 'CASHIER',
      branchId: branchQ1.id,
    });
    cashierTokenQ3 = generateToken({
      userId: cashierQ1.id,
      email: 'cashier.q3@test.huongviet.vn',
      role: 'CASHIER',
      branchId: branchQ3.id,
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    setTestEnv();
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
  // A. QUERYDR TESTS (MCH-04)
  // =========================================================================
  describe('A. MCH-04 — VNPay 2.1.0 QueryDR (POST /api/v1/invoices/vnpay/reconcile)', () => {
    it('Q1. Reconciles verified SUCCESS from VNPay QueryDR -> updates Payment SUCCESS, Invoice PAID & AuditLog', async () => {
      const { invoice, payment } = await createFixture({
        finalAmount: 350000,
        vnpayInitPending: true,
      });

      const vnpBankTxn = `14991${Date.now().toString().slice(-5)}`;
      const mockResp = makeSignedQueryDRResponse({
        vnp_TxnRef: invoice.invoiceNumber,
        vnp_Amount: '35000000',
        vnp_TransactionNo: vnpBankTxn,
        vnp_TransactionStatus: '00',
      });
      vi.stubGlobal('fetch', mockFetchJson(mockResp));

      const res = await request(app)
        .post('/api/v1/invoices/vnpay/reconcile')
        .set('Authorization', `Bearer ${cashierTokenQ1}`)
        .send({ transactionCode: payment.transactionCode });

      expect(res.status).toBe(200);
      expect(res.body.data.reconciled).toBe(true);
      expect(res.body.data.status).toBe('SUCCESS');
      expect(res.body.data.invoiceStatus).toBe('PAID');

      const dbInv = await prisma.invoice.findUnique({
        where: { id: invoice.id },
        include: { payments: true },
      });
      expect(dbInv?.status).toBe('PAID');
      expect(dbInv?.payments[0].status).toBe('SUCCESS');
      expect(dbInv?.payments[0].transactionCode).toBe(vnpBankTxn);

      const audits = await prisma.auditLog.findMany({
        where: { entityId: payment.id, action: 'RECONCILE_PAYMENT_SUCCESS' },
      });
      expect(audits).toHaveLength(1);
    });

    it('Q2. Reconciles verified FAILED from VNPay QueryDR -> marks Payment FAILED, keeps Invoice PENDING', async () => {
      const { invoice, payment } = await createFixture({ finalAmount: 220000 });
      const mockResp = makeSignedQueryDRResponse({
        vnp_TxnRef: invoice.invoiceNumber,
        vnp_Amount: '22000000',
        vnp_TransactionNo: payment.transactionCode,
        vnp_TransactionStatus: '02',
      });
      vi.stubGlobal('fetch', mockFetchJson(mockResp));

      const res = await request(app)
        .post('/api/v1/invoices/vnpay/reconcile')
        .set('Authorization', `Bearer ${cashierTokenQ1}`)
        .send({ invoiceId: invoice.id });

      expect(res.status).toBe(200);
      expect(res.body.data.reconciled).toBe(true);
      expect(res.body.data.status).toBe('FAILED');
      expect(res.body.data.invoiceStatus).toBe('PENDING');

      const dbInv = await prisma.invoice.findUnique({
        where: { id: invoice.id },
        include: { payments: true },
      });
      expect(dbInv?.status).toBe('PENDING');
      expect(dbInv?.payments[0].status).toBe('FAILED');
    });

    it('Q3. Handles PENDING (01) and NOT_FOUND (91) from VNPay QueryDR without mutating Invoice/Payment', async () => {
      const { invoice, payment } = await createFixture({ finalAmount: 180000 });

      vi.stubGlobal(
        'fetch',
        mockFetchJson(
          makeSignedQueryDRResponse({
            vnp_TxnRef: invoice.invoiceNumber,
            vnp_Amount: '18000000',
            vnp_TransactionNo: payment.transactionCode,
            vnp_TransactionStatus: '01',
          })
        )
      );
      const pendingRes = await request(app)
        .post('/api/v1/invoices/vnpay/reconcile')
        .set('Authorization', `Bearer ${cashierTokenQ1}`)
        .send({ transactionCode: payment.transactionCode });
      expect(pendingRes.status).toBe(200);
      expect(pendingRes.body.data.reconciled).toBe(false);
      expect(pendingRes.body.data.status).toBe('PENDING');

      vi.stubGlobal(
        'fetch',
        mockFetchJson(
          makeSignedQueryDRResponse({
            vnp_TxnRef: invoice.invoiceNumber,
            vnp_ResponseCode: '91',
            vnp_Message: 'Transaction not found',
          })
        )
      );
      const notFoundVnp = await request(app)
        .post('/api/v1/invoices/vnpay/reconcile')
        .set('Authorization', `Bearer ${cashierTokenQ1}`)
        .send({ transactionCode: payment.transactionCode });
      expect(notFoundVnp.status).toBe(200);
      expect(notFoundVnp.body.data.reconciled).toBe(false);
      expect(notFoundVnp.body.data.status).toBe('NOT_FOUND');

      const unknownLocal = await request(app)
        .post('/api/v1/invoices/vnpay/reconcile')
        .set('Authorization', `Bearer ${cashierTokenQ1}`)
        .send({ transactionCode: 'TXN-DOES-NOT-EXIST-999' });
      expect(unknownLocal.status).toBe(404);
    });

    it('Q4. Rejects bad signature, wrong TMN, mismatched amount, malformed JSON & never marks FAILED on timeout', async () => {
      const { invoice, payment } = await createFixture({ finalAmount: 250000 });

      // 1. Bad signature
      const badSig = makeSignedQueryDRResponse({
        vnp_TxnRef: invoice.invoiceNumber,
        vnp_Amount: '25000000',
        vnp_TransactionNo: payment.transactionCode,
      });
      badSig.vnp_SecureHash = 'f'.repeat(128);
      vi.stubGlobal('fetch', mockFetchJson(badSig));
      const r1 = await request(app)
        .post('/api/v1/invoices/vnpay/reconcile')
        .set('Authorization', `Bearer ${cashierTokenQ1}`)
        .send({ transactionCode: payment.transactionCode });
      expect(r1.status).toBe(200);
      expect(r1.body.data.status).toBe('INVALID_RESPONSE');
      expect(r1.body.data.reconciled).toBe(false);

      // 2. Wrong TMN Code
      vi.stubGlobal(
        'fetch',
        mockFetchJson(
          makeSignedQueryDRResponse({
            vnp_TmnCode: 'WRONG_TMN',
            vnp_TxnRef: invoice.invoiceNumber,
            vnp_Amount: '25000000',
            vnp_TransactionNo: payment.transactionCode,
          })
        )
      );
      const r2 = await request(app)
        .post('/api/v1/invoices/vnpay/reconcile')
        .set('Authorization', `Bearer ${cashierTokenQ1}`)
        .send({ transactionCode: payment.transactionCode });
      expect(r2.status).toBe(200);
      expect(r2.body.data.status).toBe('INVALID_RESPONSE');

      // 3. Mismatched amount -> 400
      vi.stubGlobal(
        'fetch',
        mockFetchJson(
          makeSignedQueryDRResponse({
            vnp_TxnRef: invoice.invoiceNumber,
            vnp_Amount: '99900000',
            vnp_TransactionNo: payment.transactionCode,
          })
        )
      );
      const r3 = await request(app)
        .post('/api/v1/invoices/vnpay/reconcile')
        .set('Authorization', `Bearer ${cashierTokenQ1}`)
        .send({ transactionCode: payment.transactionCode });
      expect(r3.status).toBe(400);

      // 4. Malformed non-JSON
      vi.stubGlobal('fetch', mockFetchJson('<html>Bad Gateway</html>', 200));
      const r4 = await request(app)
        .post('/api/v1/invoices/vnpay/reconcile')
        .set('Authorization', `Bearer ${cashierTokenQ1}`)
        .send({ transactionCode: payment.transactionCode });
      expect(r4.status).toBe(200);
      expect(r4.body.data.status).toBe('INVALID_RESPONSE');

      // 5. Timeout (AbortError) -> CONNECTION_ERROR, NEVER FAILED!
      vi.stubGlobal(
        'fetch',
        vi.fn(async () => {
          const e = new Error('The operation was aborted');
          e.name = 'AbortError';
          throw e;
        })
      );
      const r5 = await request(app)
        .post('/api/v1/invoices/vnpay/reconcile')
        .set('Authorization', `Bearer ${cashierTokenQ1}`)
        .send({ transactionCode: payment.transactionCode });
      expect(r5.status).toBe(200);
      expect(r5.body.data.status).toBe('CONNECTION_ERROR');
      expect(r5.body.data.reconciled).toBe(false);

      const dbPay = await prisma.payment.findUnique({ where: { id: payment.id } });
      expect(dbPay?.status).toBe('PENDING');
    });

    it('Q5. Enforces idempotency on PAID, blocks terminal FAILED/REFUNDED resurrection, and enforces cooldown rate limit', async () => {
      // Idempotent PAID
      const { payment: paidPay } = await createFixture({ invoiceStatus: 'PAID', paymentStatus: 'SUCCESS' });
      const resPaid = await request(app)
        .post('/api/v1/invoices/vnpay/reconcile')
        .set('Authorization', `Bearer ${cashierTokenQ1}`)
        .send({ transactionCode: paidPay.transactionCode });
      expect(resPaid.status).toBe(200);
      expect(resPaid.body.data.reconciled).toBe(true);

      // Terminal FAILED blocked
      const { payment: failPay } = await createFixture({ invoiceStatus: 'PENDING', paymentStatus: 'FAILED' });
      const resFail = await request(app)
        .post('/api/v1/invoices/vnpay/reconcile')
        .set('Authorization', `Bearer ${cashierTokenQ1}`)
        .send({ transactionCode: failPay.transactionCode });
      expect(resFail.status).toBe(200);
      expect(resFail.body.data.blocked).toBe(true);

      // Rate-limit cooldown check
      process.env.VNPAY_RECONCILE_COOLDOWN_MS = '5000';
      const { payment: rlPay } = await createFixture({ invoiceStatus: 'PAID', paymentStatus: 'SUCCESS' });
      const first = await request(app)
        .post('/api/v1/invoices/vnpay/reconcile')
        .set('Authorization', `Bearer ${cashierTokenQ1}`)
        .send({ transactionCode: rlPay.transactionCode });
      expect(first.status).toBe(200);

      const second = await request(app)
        .post('/api/v1/invoices/vnpay/reconcile')
        .set('Authorization', `Bearer ${cashierTokenQ1}`)
        .send({ transactionCode: rlPay.transactionCode });
      expect(second.status).toBe(400);
    });
  });

  // =========================================================================
  // B. FULL REFUND TESTS (MCH-05)
  // =========================================================================
  describe('B. MCH-05 — VNPay 2.1.0 Full Refund (POST /api/v1/invoices/vnpay/refund)', () => {
    it('R1. Full refund succeeds using strictly DB amount (ignores spoofed client amount) & writes atomic AuditLog', async () => {
      const { invoice, payment } = await createFixture({
        invoiceStatus: 'PAID',
        paymentStatus: 'SUCCESS',
        finalAmount: 450000,
      });

      let capturedBody: any = null;
      vi.stubGlobal(
        'fetch',
        vi.fn(async (_url: any, init: any) => {
          capturedBody = JSON.parse(init.body);
          return {
            status: 200,
            ok: true,
            text: async () =>
              JSON.stringify(
                makeSignedRefundResponse({
                  vnp_TxnRef: invoice.invoiceNumber,
                  vnp_Amount: '45000000',
                  vnp_TransactionNo: payment.transactionCode,
                })
              ),
          } as any;
        })
      );

      const res = await request(app)
        .post('/api/v1/invoices/vnpay/refund')
        .set('Authorization', `Bearer ${managerTokenQ1}`)
        .send({
          invoiceId: invoice.id,
          amount: 9999999, // Spoofed amount MUST be ignored
          reason: 'Khách yêu cầu hủy và hoàn tiền toàn phần',
        });

      expect(res.status).toBe(200);
      expect(res.body.data.refunded).toBe(true);
      expect(res.body.data.status).toBe('REFUNDED');
      expect(res.body.data.amount).toBe(450000);
      expect(capturedBody.vnp_Command).toBe('refund');
      expect(capturedBody.vnp_TransactionType).toBe('02');
      expect(capturedBody.vnp_Amount).toBe('45000000');

      const dbInv = await prisma.invoice.findUnique({
        where: { id: invoice.id },
        include: { payments: true },
      });
      expect(dbInv?.status).toBe('REFUNDED');
      expect(dbInv?.payments[0].status).toBe('REFUNDED');

      const audits = await prisma.auditLog.findMany({
        where: { entityId: payment.id, action: 'VNPAY_REFUND_SUCCESS' },
      });
      expect(audits).toHaveLength(1);

      // Repeat refund on already REFUNDED payment -> 400
      const repeat = await request(app)
        .post('/api/v1/invoices/vnpay/refund')
        .set('Authorization', `Bearer ${managerTokenQ1}`)
        .send({ invoiceId: invoice.id, reason: 'Thử hoàn tiền lần 2' });
      expect(repeat.status).toBe(400);
    });

    it('R2. Rejects refund on PENDING, FAILED, and unknown transaction reference', async () => {
      const { invoice: pendInv } = await createFixture({ invoiceStatus: 'PENDING', paymentStatus: 'PENDING' });
      const rPend = await request(app)
        .post('/api/v1/invoices/vnpay/refund')
        .set('Authorization', `Bearer ${managerTokenQ1}`)
        .send({ invoiceId: pendInv.id, reason: 'Test' });
      expect(rPend.status).toBe(400);

      const { invoice: failInv } = await createFixture({ invoiceStatus: 'PENDING', paymentStatus: 'FAILED' });
      const rFail = await request(app)
        .post('/api/v1/invoices/vnpay/refund')
        .set('Authorization', `Bearer ${managerTokenQ1}`)
        .send({ invoiceId: failInv.id, reason: 'Test' });
      expect(rFail.status).toBe(400);

      const rUnknown = await request(app)
        .post('/api/v1/invoices/vnpay/refund')
        .set('Authorization', `Bearer ${managerTokenQ1}`)
        .send({ transactionCode: 'TXN-UNKNOWN-9999', reason: 'Test' });
      expect(rUnknown.status).toBe(404);
    });

    it('R3. Prevents concurrent double refund via FOR UPDATE + refundPending lock (exactly 1 succeeds)', async () => {
      const { invoice, payment } = await createFixture({
        invoiceStatus: 'PAID',
        paymentStatus: 'SUCCESS',
        finalAmount: 380000,
      });

      const fetchMock = mockFetchJson(
        makeSignedRefundResponse({
          vnp_TxnRef: invoice.invoiceNumber,
          vnp_Amount: '38000000',
          vnp_TransactionNo: payment.transactionCode,
        }),
        200,
        60
      );
      vi.stubGlobal('fetch', fetchMock);

      const [r1, r2] = await Promise.all([
        request(app)
          .post('/api/v1/invoices/vnpay/refund')
          .set('Authorization', `Bearer ${managerTokenQ1}`)
          .send({ invoiceId: invoice.id, reason: 'Concurrent refund 1' }),
        request(app)
          .post('/api/v1/invoices/vnpay/refund')
          .set('Authorization', `Bearer ${managerTokenQ1}`)
          .send({ invoiceId: invoice.id, reason: 'Concurrent refund 2' }),
      ]);

      const statuses = [r1.status, r2.status].sort();
      expect(statuses[0]).toBe(200);
      expect([400, 409]).toContain(statuses[1]);
      expect(fetchMock).toHaveBeenCalledTimes(1);

      const audits = await prisma.auditLog.findMany({
        where: { entityId: payment.id, action: 'VNPAY_REFUND_SUCCESS' },
      });
      expect(audits).toHaveLength(1);
    });

    it('R4. On VNPay timeout, holds PENDING_VERIFICATION (blocks blind retry) and rejects bad signature/amount responses', async () => {
      // 1. Timeout -> PENDING_VERIFICATION
      const { invoice: tInv, payment: tPay } = await createFixture({
        invoiceStatus: 'PAID',
        paymentStatus: 'SUCCESS',
        finalAmount: 290000,
      });
      vi.stubGlobal(
        'fetch',
        vi.fn(async () => {
          const err = new Error('Timeout');
          err.name = 'AbortError';
          throw err;
        })
      );

      const tRes = await request(app)
        .post('/api/v1/invoices/vnpay/refund')
        .set('Authorization', `Bearer ${managerTokenQ1}`)
        .send({ invoiceId: tInv.id, reason: 'Timeout test' });

      expect(tRes.status).toBe(200);
      expect(tRes.body.data.status).toBe('PENDING_VERIFICATION');
      expect(tRes.body.data.pendingVerification).toBe(true);

      const dbTPay = await prisma.payment.findUnique({ where: { id: tPay.id } });
      expect(dbTPay?.status).toBe('SUCCESS'); // NOT REFUNDED and NOT FAILED
      expect((dbTPay?.gatewayResponse as any)?.refundPending).toBe(true);

      // Blind retry MUST be blocked with 409 Conflict
      const retryRes = await request(app)
        .post('/api/v1/invoices/vnpay/refund')
        .set('Authorization', `Bearer ${managerTokenQ1}`)
        .send({ invoiceId: tInv.id, reason: 'Blind retry' });
      expect(retryRes.status).toBe(409);

      // 2. Invalid signature response -> 400, DB stays PAID/SUCCESS
      const { invoice: sInv, payment: sPay } = await createFixture({
        invoiceStatus: 'PAID',
        paymentStatus: 'SUCCESS',
        finalAmount: 260000,
      });
      const badSigResp = makeSignedRefundResponse({
        vnp_TxnRef: sInv.invoiceNumber,
        vnp_Amount: '26000000',
        vnp_TransactionNo: sPay.transactionCode,
      });
      badSigResp.vnp_SecureHash = '0'.repeat(128);
      vi.stubGlobal('fetch', mockFetchJson(badSigResp));

      const sRes = await request(app)
        .post('/api/v1/invoices/vnpay/refund')
        .set('Authorization', `Bearer ${managerTokenQ1}`)
        .send({ invoiceId: sInv.id, reason: 'Bad sig test' });
      expect(sRes.status).toBe(400);

      const dbSPay = await prisma.payment.findUnique({ where: { id: sPay.id } });
      expect(dbSPay?.status).toBe('SUCCESS');
      expect((dbSPay?.gatewayResponse as any)?.refundPending).toBe(false);

      // 3. Mismatched amount response -> 400, DB stays PAID/SUCCESS
      vi.stubGlobal(
        'fetch',
        mockFetchJson(
          makeSignedRefundResponse({
            vnp_TxnRef: sInv.invoiceNumber,
            vnp_Amount: '10000000',
            vnp_TransactionNo: sPay.transactionCode,
          })
        )
      );
      const amtRes = await request(app)
        .post('/api/v1/invoices/vnpay/refund')
        .set('Authorization', `Bearer ${managerTokenQ1}`)
        .send({ invoiceId: sInv.id, reason: 'Wrong amount resp' });
      expect(amtRes.status).toBe(400);
    });
  });

  // =========================================================================
  // C. FULL 8-ROLE RBAC & CROSS-BRANCH MATRIX
  // =========================================================================
  describe('C. RBAC & Branch Scope Matrix (All 8 Roles + Unauthenticated + Cross-Branch)', () => {
    it('RBAC1. Enforces exact permissions for all 8 roles and blocks cross-branch access on both Reconcile and Refund', async () => {
      const { invoice, payment } = await createFixture({
        branchId: branchQ1.id,
        invoiceStatus: 'PAID',
        paymentStatus: 'SUCCESS',
        finalAmount: 310000,
      });

      // Unauthenticated -> 401
      expect(
        (await request(app).post('/api/v1/invoices/vnpay/reconcile').send({ invoiceId: invoice.id })).status
      ).toBe(401);
      expect(
        (await request(app).post('/api/v1/invoices/vnpay/refund').send({ invoiceId: invoice.id })).status
      ).toBe(401);

      // 5 non-payment roles -> 403 on BOTH reconcile and refund
      for (const role of ['RECEPTIONIST', 'WAITER', 'CHEF', 'INVENTORY_MANAGER', 'CUSTOMER']) {
        const token = makeRoleToken(role, branchQ1.id);
        const recRes = await request(app)
          .post('/api/v1/invoices/vnpay/reconcile')
          .set('Authorization', `Bearer ${token}`)
          .send({ transactionCode: payment.transactionCode });
        expect(recRes.status).toBe(403);

        const refRes = await request(app)
          .post('/api/v1/invoices/vnpay/refund')
          .set('Authorization', `Bearer ${token}`)
          .send({ invoiceId: invoice.id, reason: 'Unauthorized attempt' });
        expect(refRes.status).toBe(403);
      }

      // CASHIER -> allowed reconcile (200), FORBIDDEN refund (403)
      const cashierRec = await request(app)
        .post('/api/v1/invoices/vnpay/reconcile')
        .set('Authorization', `Bearer ${cashierTokenQ1}`)
        .send({ transactionCode: payment.transactionCode });
      expect(cashierRec.status).toBe(200);

      const cashierRef = await request(app)
        .post('/api/v1/invoices/vnpay/refund')
        .set('Authorization', `Bearer ${cashierTokenQ1}`)
        .send({ invoiceId: invoice.id, reason: 'Cashier should not refund' });
      expect(cashierRef.status).toBe(403);

      // Cross-branch CASHIER & MANAGER (Q3 on Q1 invoice) -> 403
      if (branchQ3.id !== branchQ1.id) {
        const crossCashierRec = await request(app)
          .post('/api/v1/invoices/vnpay/reconcile')
          .set('Authorization', `Bearer ${cashierTokenQ3}`)
          .send({ transactionCode: payment.transactionCode });
        expect(crossCashierRec.status).toBe(403);

        const crossMgrRec = await request(app)
          .post('/api/v1/invoices/vnpay/reconcile')
          .set('Authorization', `Bearer ${managerTokenQ3}`)
          .send({ transactionCode: payment.transactionCode });
        expect(crossMgrRec.status).toBe(403);

        const crossMgrRef = await request(app)
          .post('/api/v1/invoices/vnpay/refund')
          .set('Authorization', `Bearer ${managerTokenQ3}`)
          .send({ invoiceId: invoice.id, reason: 'Cross branch refund' });
        expect(crossMgrRef.status).toBe(403);
      }

      // SUPER_ADMIN -> allowed reconcile (200)
      const saRec = await request(app)
        .post('/api/v1/invoices/vnpay/reconcile')
        .set('Authorization', `Bearer ${superAdminToken}`)
        .send({ transactionCode: payment.transactionCode });
      expect(saRec.status).toBe(200);
    });
  });
});

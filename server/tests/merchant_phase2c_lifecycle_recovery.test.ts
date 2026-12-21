import { describe, it, expect, beforeAll, afterAll, afterEach, vi } from 'vitest';
import request from 'supertest';
import { app } from '../src/app.js';
import { prisma } from '../src/lib/prisma.js';
import { generateToken } from '../src/lib/jwt.js';
import {
  signVNPayParams,
  encodeVNPayParamValue,
  signVNPayQueryDRResponse,
  signVNPayRefundResponse,
  formatVNPayDateGMT7,
} from '../src/modules/invoices/paymentGateway.js';

const TEST_API_URL = 'https://sandbox.vnpayment.vn/merchant_webapi/api/transaction';
const TEST_VNPAY_URL = 'https://sandbox.vnpayment.vn/paymentv2/vpcpay.html';
const TEST_RETURN_URL = 'http://localhost:5173/payment/vnpay-return';
const TEST_TMN_CODE = 'MCH2C_TMN_01';
const TEST_HASH_SECRET = 'MCH2C_TEST_SECRET_KEY_VNPAY_210_ZYXWVUTSRQPONMLK';

function toQueryString(params: Record<string, string>): string {
  return Object.keys(params)
    .sort()
    .map((k) => `${k}=${encodeVNPayParamValue(params[k])}`)
    .join('&');
}

function buildSignedVNPay(params: Record<string, string>) {
  const clean = { ...params };
  delete clean.vnp_SecureHash;
  delete clean.vnp_SecureHashType;
  return { ...clean, vnp_SecureHash: signVNPayParams(clean, TEST_HASH_SECRET) };
}

function mockFetchJson(body: any, status = 200) {
  return vi.fn(async () => ({
    status,
    ok: status >= 200 && status < 300,
    text: async () => JSON.stringify(body),
  })) as any;
}

describe('MERCHANT PHASE 2C — Full Lifecycle, Failure Recovery & AUD-2C-01 Verification', () => {
  let branchQ1: any;
  let tableQ1: any;
  let managerQ1: any;
  let cashierQ1: any;
  let managerTokenQ1: string;
  let cashierTokenQ1: string;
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

  function setEnv() {
    process.env.VNPAY_API_URL = TEST_API_URL;
    process.env.VNPAY_URL = TEST_VNPAY_URL;
    process.env.VNPAY_RETURN_URL = TEST_RETURN_URL;
    process.env.VNPAY_TMN_CODE = TEST_TMN_CODE;
    process.env.VNPAY_HASH_SECRET = TEST_HASH_SECRET;
    process.env.VNPAY_VERSION = '2.1.0';
    process.env.VNPAY_RECONCILE_COOLDOWN_MS = '0';
  }

  async function createPendingInvoice(amount = 400000) {
    const suffix = `${Date.now()}-${Math.floor(Math.random() * 1_000_000)}`;
    await prisma.restaurantTable.update({ where: { id: tableQ1.id }, data: { status: 'OCCUPIED' } });
    const session = await prisma.serviceSession.create({
      data: {
        branchId: branchQ1.id,
        tableId: tableQ1.id,
        openedById: cashierQ1.id,
        sessionToken: `tok-mch2c-${suffix}`,
        status: 'OPEN',
        guestCount: 2,
      },
    });
    createdSessionIds.push(session.id);

    const invoice = await prisma.invoice.create({
      data: {
        sessionId: session.id,
        invoiceNumber: `INV-MCH2C-${suffix}`,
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
    setEnv();

    const branches = await prisma.branch.findMany({ orderBy: { code: 'asc' } });
    branchQ1 = branches[0];
    tableQ1 = await prisma.restaurantTable.findFirst({ where: { branchId: branchQ1.id } });
    const superAdmin = await prisma.user.findFirst({ where: { role: 'SUPER_ADMIN' } });
    managerQ1 =
      (await prisma.user.findFirst({ where: { role: 'MANAGER', branchId: branchQ1.id } })) || superAdmin;
    cashierQ1 =
      (await prisma.user.findFirst({ where: { role: 'CASHIER', branchId: branchQ1.id } })) || managerQ1;

    managerTokenQ1 = generateToken({
      userId: managerQ1.id,
      email: managerQ1.email,
      role: 'MANAGER',
      branchId: branchQ1.id,
    });
    cashierTokenQ1 = generateToken({
      userId: cashierQ1.id,
      email: cashierQ1.email,
      role: 'CASHIER',
      branchId: branchQ1.id,
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    setEnv();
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
        if (payments.length > 0) {
          await prisma.auditLog.deleteMany({
            where: { entityId: { in: payments.map((p) => p.id) } },
          });
        }
        await prisma.payment.deleteMany({ where: { invoiceId: { in: invIds } } });
        await prisma.invoice.deleteMany({ where: { id: { in: invIds } } });
      }
      await prisma.serviceSession.deleteMany({ where: { id: { in: createdSessionIds } } });
    }
  });

  it('LC1. Full lifecycle: CREATE -> RETURN(before IPN) -> IPN -> RETURN(after IPN) -> RECONCILE -> REFUND -> RECONCILE(terminal)', async () => {
    const { invoice } = await createPendingInvoice(400000);

    // 1. Create Payment
    const createRes = await request(app)
      .post('/api/v1/invoices/vnpay/create')
      .set('Authorization', `Bearer ${cashierTokenQ1}`)
      .send({ invoiceId: invoice.id });
    expect(createRes.status).toBe(201);
    const paymentId = createRes.body.data.paymentId;

    // 2. Return BEFORE IPN -> PENDING, 0 writes
    const vnpBankTxn = `1488${Date.now().toString().slice(-6)}`;
    const signedCb = buildSignedVNPay({
      vnp_TmnCode: TEST_TMN_CODE,
      vnp_Amount: '40000000',
      vnp_TxnRef: invoice.invoiceNumber,
      vnp_TransactionNo: vnpBankTxn,
      vnp_ResponseCode: '00',
      vnp_TransactionStatus: '00',
    });
    const ret1 = await request(app)
      .get(`/api/v1/invoices/vnpay/return?${toQueryString(signedCb)}`)
      .set('Authorization', `Bearer ${cashierTokenQ1}`);
    expect(ret1.body.data.status).toBe('PENDING');

    // 3. IPN confirms payment -> PAID
    const ipnRes = await request(app).get(`/api/v1/invoices/vnpay/ipn?${toQueryString(signedCb)}`);
    expect(ipnRes.status).toBe(200);
    expect(ipnRes.body.RspCode).toBe('00');

    // 4. Return AFTER IPN -> PAID
    const ret2 = await request(app)
      .get(`/api/v1/invoices/vnpay/return?${toQueryString(signedCb)}`)
      .set('Authorization', `Bearer ${cashierTokenQ1}`);
    expect(ret2.body.data.status).toBe('PAID');

    // 5. Reconcile on PAID -> idempotent
    const rec1 = await request(app)
      .post('/api/v1/invoices/vnpay/reconcile')
      .set('Authorization', `Bearer ${cashierTokenQ1}`)
      .send({ invoiceId: invoice.id });
    expect(rec1.status).toBe(200);
    expect(rec1.body.data.reconciled).toBe(true);

    // 6. Full Refund by Manager
    const refundBody: Record<string, any> = {
      vnp_ResponseId: `RR-${Date.now()}`,
      vnp_Command: 'refund',
      vnp_ResponseCode: '00',
      vnp_Message: 'OK',
      vnp_TmnCode: TEST_TMN_CODE,
      vnp_TxnRef: invoice.invoiceNumber,
      vnp_Amount: '40000000',
      vnp_BankCode: 'NCB',
      vnp_PayDate: formatVNPayDateGMT7(new Date()),
      vnp_TransactionNo: vnpBankTxn,
      vnp_TransactionType: '02',
      vnp_TransactionStatus: '05',
      vnp_OrderInfo: 'Hoan tien toan phan',
    };
    refundBody.vnp_SecureHash = signVNPayRefundResponse(refundBody, TEST_HASH_SECRET);
    vi.stubGlobal('fetch', mockFetchJson(refundBody));

    const refRes = await request(app)
      .post('/api/v1/invoices/vnpay/refund')
      .set('Authorization', `Bearer ${managerTokenQ1}`)
      .send({ invoiceId: invoice.id, reason: 'Hoan tien kiem thu vong doi' });
    expect(refRes.status).toBe(200);
    expect(refRes.body.data.status).toBe('REFUNDED');

    // 7. Reconcile after REFUNDED -> blocked (terminal)
    const rec2 = await request(app)
      .post('/api/v1/invoices/vnpay/reconcile')
      .set('Authorization', `Bearer ${cashierTokenQ1}`)
      .send({ invoiceId: invoice.id });
    expect(rec2.status).toBe(200);
    expect(rec2.body.data.blocked).toBe(true);

    const audits = await prisma.auditLog.findMany({ where: { entityId: paymentId } });
    const actions = audits.map((a) => a.action);
    expect(actions).toContain('WEBHOOK_PAYMENT_SUCCESS');
    expect(actions).toContain('VNPAY_REFUND_SUCCESS');
  });

  it('LC2. AUD-2C-01 Recovery: Refund timeout -> PENDING_VERIFICATION -> QueryDR confirms REFUNDED (05)', async () => {
    const { invoice } = await createPendingInvoice(320000);
    const createRes = await request(app)
      .post('/api/v1/invoices/vnpay/create')
      .set('Authorization', `Bearer ${cashierTokenQ1}`)
      .send({ invoiceId: invoice.id });
    const paymentId = createRes.body.data.paymentId;

    const vnpBankTxn = `1487${Date.now().toString().slice(-6)}`;
    const ipn = buildSignedVNPay({
      vnp_TmnCode: TEST_TMN_CODE,
      vnp_Amount: '32000000',
      vnp_TxnRef: invoice.invoiceNumber,
      vnp_TransactionNo: vnpBankTxn,
      vnp_ResponseCode: '00',
      vnp_TransactionStatus: '00',
    });
    await request(app).get(`/api/v1/invoices/vnpay/ipn?${toQueryString(ipn)}`);

    // Refund times out -> PENDING_VERIFICATION
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        const e = new Error('Timeout');
        e.name = 'AbortError';
        throw e;
      })
    );
    const refTimeout = await request(app)
      .post('/api/v1/invoices/vnpay/refund')
      .set('Authorization', `Bearer ${managerTokenQ1}`)
      .send({ invoiceId: invoice.id, reason: 'Timeout recovery test' });
    expect(refTimeout.status).toBe(200);
    expect(refTimeout.body.data.status).toBe('PENDING_VERIFICATION');

    // Reconcile via QueryDR -> VNPay returns vnp_TransactionStatus='05' (REFUNDED)
    const qResp: Record<string, any> = {
      vnp_ResponseId: `QR-${Date.now()}`,
      vnp_Command: 'querydr',
      vnp_ResponseCode: '00',
      vnp_Message: 'OK',
      vnp_TmnCode: TEST_TMN_CODE,
      vnp_TxnRef: invoice.invoiceNumber,
      vnp_Amount: '32000000',
      vnp_BankCode: 'NCB',
      vnp_PayDate: formatVNPayDateGMT7(new Date()),
      vnp_TransactionNo: vnpBankTxn,
      vnp_TransactionType: '01',
      vnp_TransactionStatus: '05',
      vnp_OrderInfo: 'Check refund',
      vnp_PromotionCode: '',
      vnp_PromotionAmount: '',
    };
    qResp.vnp_SecureHash = signVNPayQueryDRResponse(qResp, TEST_HASH_SECRET);
    vi.stubGlobal('fetch', mockFetchJson(qResp));

    const recRes = await request(app)
      .post('/api/v1/invoices/vnpay/reconcile')
      .set('Authorization', `Bearer ${managerTokenQ1}`)
      .send({ invoiceId: invoice.id });

    expect(recRes.status).toBe(200);
    expect(recRes.body.data.reconciled).toBe(true);
    expect(recRes.body.data.status).toBe('REFUNDED');
    expect(recRes.body.data.invoiceStatus).toBe('REFUNDED');

    const dbInv = await prisma.invoice.findUnique({
      where: { id: invoice.id },
      include: { payments: true },
    });
    expect(dbInv?.status).toBe('REFUNDED');
    expect(dbInv?.payments[0].status).toBe('REFUNDED');
    expect((dbInv?.payments[0].gatewayResponse as any)?.refundPending).toBe(false);

    const audits = await prisma.auditLog.findMany({
      where: { entityId: paymentId, action: 'RECONCILE_REFUND_CONFIRMED' },
    });
    expect(audits).toHaveLength(1);
  });

  it('LC3. AUD-2C-01 Recovery: Refund timeout -> QueryDR confirms still PAID (00) -> unlocks for safe retry', async () => {
    const { invoice } = await createPendingInvoice(260000);
    await request(app)
      .post('/api/v1/invoices/vnpay/create')
      .set('Authorization', `Bearer ${cashierTokenQ1}`)
      .send({ invoiceId: invoice.id });

    const vnpBankTxn = `1486${Date.now().toString().slice(-6)}`;
    const ipn = buildSignedVNPay({
      vnp_TmnCode: TEST_TMN_CODE,
      vnp_Amount: '26000000',
      vnp_TxnRef: invoice.invoiceNumber,
      vnp_TransactionNo: vnpBankTxn,
      vnp_ResponseCode: '00',
      vnp_TransactionStatus: '00',
    });
    await request(app).get(`/api/v1/invoices/vnpay/ipn?${toQueryString(ipn)}`);

    // Timeout
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        const e = new Error('Timeout');
        e.name = 'AbortError';
        throw e;
      })
    );
    await request(app)
      .post('/api/v1/invoices/vnpay/refund')
      .set('Authorization', `Bearer ${managerTokenQ1}`)
      .send({ invoiceId: invoice.id, reason: 'Timeout test 2' });

    // QueryDR confirms VNPay never refunded (still '00')
    const qResp: Record<string, any> = {
      vnp_ResponseId: `QR2-${Date.now()}`,
      vnp_Command: 'querydr',
      vnp_ResponseCode: '00',
      vnp_Message: 'OK',
      vnp_TmnCode: TEST_TMN_CODE,
      vnp_TxnRef: invoice.invoiceNumber,
      vnp_Amount: '26000000',
      vnp_BankCode: 'NCB',
      vnp_PayDate: formatVNPayDateGMT7(new Date()),
      vnp_TransactionNo: vnpBankTxn,
      vnp_TransactionType: '01',
      vnp_TransactionStatus: '00',
      vnp_OrderInfo: 'Check refund',
      vnp_PromotionCode: '',
      vnp_PromotionAmount: '',
    };
    qResp.vnp_SecureHash = signVNPayQueryDRResponse(qResp, TEST_HASH_SECRET);
    vi.stubGlobal('fetch', mockFetchJson(qResp));

    const recRes = await request(app)
      .post('/api/v1/invoices/vnpay/reconcile')
      .set('Authorization', `Bearer ${managerTokenQ1}`)
      .send({ invoiceId: invoice.id });
    expect(recRes.status).toBe(200);
    expect(recRes.body.data.status).toBe('SUCCESS');
    expect(recRes.body.data.invoiceStatus).toBe('PAID');

    // Now safe retry succeeds!
    const refundOk: Record<string, any> = {
      vnp_ResponseId: `RR2-${Date.now()}`,
      vnp_Command: 'refund',
      vnp_ResponseCode: '00',
      vnp_Message: 'OK',
      vnp_TmnCode: TEST_TMN_CODE,
      vnp_TxnRef: invoice.invoiceNumber,
      vnp_Amount: '26000000',
      vnp_BankCode: 'NCB',
      vnp_PayDate: formatVNPayDateGMT7(new Date()),
      vnp_TransactionNo: vnpBankTxn,
      vnp_TransactionType: '02',
      vnp_TransactionStatus: '05',
      vnp_OrderInfo: 'Retry refund',
    };
    refundOk.vnp_SecureHash = signVNPayRefundResponse(refundOk, TEST_HASH_SECRET);
    vi.stubGlobal('fetch', mockFetchJson(refundOk));

    const retryRef = await request(app)
      .post('/api/v1/invoices/vnpay/refund')
      .set('Authorization', `Bearer ${managerTokenQ1}`)
      .send({ invoiceId: invoice.id, reason: 'Safe retry after QueryDR' });
    expect(retryRef.status).toBe(200);
    expect(retryRef.body.data.status).toBe('REFUNDED');
  });

  it('LC4. Out-of-order recovery: QueryDR confirms PAID first, then late IPN arrives idempotently with 0 duplicate updates', async () => {
    const { invoice } = await createPendingInvoice(210000);
    await request(app)
      .post('/api/v1/invoices/vnpay/create')
      .set('Authorization', `Bearer ${cashierTokenQ1}`)
      .send({ invoiceId: invoice.id });

    const vnpBankTxn = `1485${Date.now().toString().slice(-6)}`;
    const qResp: Record<string, any> = {
      vnp_ResponseId: `QR3-${Date.now()}`,
      vnp_Command: 'querydr',
      vnp_ResponseCode: '00',
      vnp_Message: 'OK',
      vnp_TmnCode: TEST_TMN_CODE,
      vnp_TxnRef: invoice.invoiceNumber,
      vnp_Amount: '21000000',
      vnp_BankCode: 'NCB',
      vnp_PayDate: formatVNPayDateGMT7(new Date()),
      vnp_TransactionNo: vnpBankTxn,
      vnp_TransactionType: '01',
      vnp_TransactionStatus: '00',
      vnp_OrderInfo: 'Query first',
      vnp_PromotionCode: '',
      vnp_PromotionAmount: '',
    };
    qResp.vnp_SecureHash = signVNPayQueryDRResponse(qResp, TEST_HASH_SECRET);
    vi.stubGlobal('fetch', mockFetchJson(qResp));

    const rec = await request(app)
      .post('/api/v1/invoices/vnpay/reconcile')
      .set('Authorization', `Bearer ${cashierTokenQ1}`)
      .send({ invoiceId: invoice.id });
    expect(rec.body.data.status).toBe('SUCCESS');

    // Late IPN arrives with same vnp_TransactionNo -> idempotent '00', zero duplicate AuditLog
    const lateIpn = buildSignedVNPay({
      vnp_TmnCode: TEST_TMN_CODE,
      vnp_Amount: '21000000',
      vnp_TxnRef: invoice.invoiceNumber,
      vnp_TransactionNo: vnpBankTxn,
      vnp_ResponseCode: '00',
      vnp_TransactionStatus: '00',
    });
    const ipnRes = await request(app).get(`/api/v1/invoices/vnpay/ipn?${toQueryString(lateIpn)}`);
    expect(ipnRes.status).toBe(200);
    expect(ipnRes.body.RspCode).toBe('00');

    const payments = await prisma.payment.findMany({ where: { invoiceId: invoice.id } });
    expect(payments).toHaveLength(1);
    const webhookAudits = await prisma.auditLog.findMany({
      where: { entityId: payments[0].id, action: 'WEBHOOK_PAYMENT_SUCCESS' },
    });
    expect(webhookAudits).toHaveLength(0); // Already confirmed by QueryDR
  });

  it('LC5. Retry after FAILED payment: customer cancels first attempt, Cashier creates second VNPay URL & IPN completes PAID', async () => {
    const { invoice } = await createPendingInvoice(175000);

    // Attempt 1 -> cancelled by customer
    const c1 = await request(app)
      .post('/api/v1/invoices/vnpay/create')
      .set('Authorization', `Bearer ${cashierTokenQ1}`)
      .send({ invoiceId: invoice.id });
    expect(c1.status).toBe(201);

    const failIpn = buildSignedVNPay({
      vnp_TmnCode: TEST_TMN_CODE,
      vnp_Amount: '17500000',
      vnp_TxnRef: invoice.invoiceNumber,
      vnp_TransactionNo: `1484F${Date.now().toString().slice(-5)}`,
      vnp_ResponseCode: '24',
      vnp_TransactionStatus: '02',
    });
    await request(app).get(`/api/v1/invoices/vnpay/ipn?${toQueryString(failIpn)}`);

    // Attempt 2 -> Cashier retries VNPay
    const c2 = await request(app)
      .post('/api/v1/invoices/vnpay/create')
      .set('Authorization', `Bearer ${cashierTokenQ1}`)
      .send({ invoiceId: invoice.id });
    expect(c2.status).toBe(201);

    const okIpn = buildSignedVNPay({
      vnp_TmnCode: TEST_TMN_CODE,
      vnp_Amount: '17500000',
      vnp_TxnRef: invoice.invoiceNumber,
      vnp_TransactionNo: `1484S${Date.now().toString().slice(-5)}`,
      vnp_ResponseCode: '00',
      vnp_TransactionStatus: '00',
    });
    const okRes = await request(app).get(`/api/v1/invoices/vnpay/ipn?${toQueryString(okIpn)}`);
    expect(okRes.status).toBe(200);
    expect(okRes.body.RspCode).toBe('00');

    const dbInv = await prisma.invoice.findUnique({
      where: { id: invoice.id },
      include: { payments: true },
    });
    expect(dbInv?.status).toBe('PAID');
    expect(dbInv?.payments.filter((p) => p.status === 'SUCCESS')).toHaveLength(1);
    expect(dbInv?.payments.filter((p) => p.status === 'FAILED')).toHaveLength(1);
  });
});

import { describe, it, expect, beforeAll, afterAll, afterEach, vi } from 'vitest';
import crypto from 'crypto';
import request from 'supertest';
import { app } from '../src/app.js';
import { prisma } from '../src/lib/prisma.js';
import { generateToken } from '../src/lib/jwt.js';
import {
  VNPayGatewayProvider,
  signMockSandboxWebhook,
} from '../src/modules/invoices/paymentGateway.js';

function signVNPayPayload(params: Record<string, string>, secret: string): string {
  const clean: Record<string, string> = { ...params };
  delete clean.vnp_SecureHash;
  delete clean.vnp_SecureHashType;
  const sortedKeys = Object.keys(clean).sort();
  const signData = sortedKeys.map((k) => `${k}=${encodeURIComponent(clean[k])}`).join('&');
  return crypto.createHmac('sha512', secret).update(Buffer.from(signData, 'utf-8')).digest('hex');
}

describe('WAVE 1A.2B — Payment Amount Integrity, Transaction Consistency & Concurrency Hardening', () => {
  let branchQ1: any;
  let tableQ1: any;
  let cashierQ1: any;
  let cashierTokenQ1: string;

  const createdSessionIds: string[] = [];
  const origTmn = process.env.VNPAY_TMN_CODE;
  const origSecret = process.env.VNPAY_HASH_SECRET;

  async function createFixture(opts: {
    invoiceStatus?: 'PENDING' | 'PAID' | 'REFUNDED' | 'CANCELLED';
    paymentStatus?: 'PENDING' | 'SUCCESS' | 'FAILED' | 'REFUNDED';
    paymentMethod?: 'VNPAY' | 'BANK_TRANSFER' | 'CASH' | 'MOMO' | 'CREDIT_CARD';
    tableStatus?: 'OCCUPIED' | 'CLEANING' | 'AVAILABLE';
    sessionStatus?: 'OPEN' | 'CLOSED';
    finalAmount?: number | string;
    createPayment?: boolean;
    customTxnCode?: string;
  }) {
    const suffix = `${Date.now()}-${Math.floor(Math.random() * 1000000)}`;
    const initialTableStatus = opts.tableStatus ?? 'OCCUPIED';
    await prisma.restaurantTable.update({
      where: { id: tableQ1.id },
      data: { status: initialTableStatus },
    });

    const initialSessionStatus =
      opts.sessionStatus ??
      (opts.invoiceStatus === 'PAID' || opts.invoiceStatus === 'REFUNDED' ? 'CLOSED' : 'OPEN');

    const session = await prisma.serviceSession.create({
      data: {
        branchId: branchQ1.id,
        tableId: tableQ1.id,
        openedById: cashierQ1.id,
        sessionToken: `tok-w1a2b-${suffix}`,
        status: initialSessionStatus,
        guestCount: 2,
      },
    });
    createdSessionIds.push(session.id);

    const amount = opts.finalAmount ?? 226000;
    const invNumber = `INV-W1A2B-${suffix}`;
    const txnCode = opts.customTxnCode ?? `TXN-W1A2B-${suffix}`;
    const method = opts.paymentMethod ?? 'VNPAY';

    const invoice = await prisma.invoice.create({
      data: {
        sessionId: session.id,
        invoiceNumber: invNumber,
        subtotal: 200000,
        taxAmount: 16000,
        serviceFeeAmount: 10000,
        discountAmount: 0,
        depositDeducted: 0,
        finalAmount: amount,
        status: opts.invoiceStatus ?? 'PENDING',
        paymentMethod: method,
        ...(opts.createPayment !== false && {
          payments: {
            create: {
              transactionCode: txnCode,
              amount,
              paymentMethod: method,
              status: opts.paymentStatus ?? 'PENDING',
            },
          },
        }),
      },
      include: { payments: true },
    });

    return {
      session,
      invoice,
      payment: invoice.payments[0] || null,
      invNumber,
      txnCode,
      amount: Number(amount),
      initialSessionStatus,
      initialTableStatus,
    };
  }

  async function expectUnchanged(
    fix: Awaited<ReturnType<typeof createFixture>>,
    expected: {
      invoiceStatus: string;
      paymentStatus?: string;
      sessionStatus: string;
      tableStatus: string;
      paymentCount?: number;
    }
  ) {
    const dbInv = await prisma.invoice.findUnique({
      where: { id: fix.invoice.id },
      include: { payments: true, session: { include: { table: true } } },
    });
    expect(dbInv).toBeTruthy();
    expect(dbInv!.status).toBe(expected.invoiceStatus);
    expect(dbInv!.session.status).toBe(expected.sessionStatus);
    expect(dbInv!.session.table.status).toBe(expected.tableStatus);
    if (expected.paymentCount !== undefined) {
      expect(dbInv!.payments.length).toBe(expected.paymentCount);
    }
    if (expected.paymentStatus !== undefined && fix.payment) {
      const dbPay = dbInv!.payments.find((p) => p.id === fix.payment!.id);
      expect(dbPay).toBeTruthy();
      expect(dbPay!.status).toBe(expected.paymentStatus);
    }
  }

  function makeSignedVNPay(overrides: Record<string, any>) {
    const secret = process.env.VNPAY_HASH_SECRET!;
    const base: Record<string, string> = {
      vnp_TmnCode: process.env.VNPAY_TMN_CODE!,
      vnp_ResponseCode: '00',
      vnp_TransactionStatus: '00',
    };
    for (const [k, v] of Object.entries(overrides)) {
      if (v === undefined) {
        delete base[k];
      } else {
        base[k] = String(v);
      }
    }
    base.vnp_SecureHash = signVNPayPayload(base, secret);
    return base;
  }

  beforeAll(async () => {
    // Physical DB Safety Guard — MUST be restaurant_test_db on port 5432
    const rows = await prisma.$queryRawUnsafe<
      Array<{ current_database: string; current_user: string; inet_server_port: number }>
    >('SELECT current_database(), current_user, inet_server_port()');
    expect(rows[0]?.current_database).toBe('restaurant_test_db');
    expect(rows[0]?.inet_server_port).toBe(5432);

    branchQ1 = await prisma.branch.findFirst({ where: { code: 'HV-Q1' } });
    tableQ1 = await prisma.restaurantTable.findFirst({ where: { branchId: branchQ1.id } });
    cashierQ1 = await prisma.user.findFirst({ where: { email: 'thungan@huongviet.com' } });
    expect(branchQ1 && tableQ1 && cashierQ1).toBeTruthy();

    cashierTokenQ1 = generateToken({
      userId: cashierQ1.id,
      email: cashierQ1.email,
      role: 'CASHIER',
      fullName: cashierQ1.fullName,
      branchId: branchQ1.id,
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
    if (origTmn === undefined) delete process.env.VNPAY_TMN_CODE;
    else process.env.VNPAY_TMN_CODE = origTmn;
    if (origSecret === undefined) delete process.env.VNPAY_HASH_SECRET;
    else process.env.VNPAY_HASH_SECRET = origSecret;
  });

  afterAll(async () => {
    if (createdSessionIds.length > 0) {
      await prisma.serviceSession.deleteMany({
        where: { id: { in: createdSessionIds } },
      });
    }
  });

  // =========================================================================
  // 1. B-2: VNPay AMOUNT INTEGRITY
  // =========================================================================
  describe('B-2 — VNPay Amount Integrity (No Math.round, Strict /100, Safe Int)', () => {
    it('B2-1. Từ chối raw vnp_Amount không chia hết cho 100, decimal, âm, 0, NaN/Infinity, quá lớn, chuỗi chữ/rỗng — không đổi DB', async () => {
      process.env.VNPAY_TMN_CODE = 'HVTEST01';
      process.env.VNPAY_HASH_SECRET = 'test-vnpay-secret-32-chars-minimum-ok';

      const fix = await createFixture({ paymentMethod: 'VNPAY', finalAmount: 10000 });

      const invalidRawAmounts = [
        '1000001',              // Không chia hết cho 100 (Math.round cũ sẽ làm tròn về 10000!)
        '1000049',              // Không chia hết cho 100 (Math.round cũ sẽ làm tròn về 10000!)
        '1000000.5',            // Decimal
        '0',                    // 0
        '-1000000',             // Âm
        'abc',                  // Không phải số
        '',                     // Rỗng
        'NaN',                  // NaN
        'Infinity',             // Infinity
        '99999999999999999900', // Vượt Number.MAX_SAFE_INTEGER
      ];

      for (const rawAmt of invalidRawAmounts) {
        const payload = makeSignedVNPay({
          vnp_TxnRef: fix.invNumber,
          vnp_TransactionNo: fix.txnCode,
          vnp_Amount: rawAmt,
        });
        const res = await request(app).post('/api/v1/invoices/webhook/vnpay').send(payload);
        expect(res.status, `Raw amount "${rawAmt}" phải bị từ chối 400`).toBe(400);
        expect(res.body.success).toBe(false);
      }

      await expectUnchanged(fix, {
        invoiceStatus: 'PENDING',
        paymentStatus: 'PENDING',
        sessionStatus: 'OPEN',
        tableStatus: 'OCCUPIED',
        paymentCount: 1,
      });
    });

    it('B2-2. Raw vnp_Amount hợp lệ (chia hết cho 100) nhưng không khớp Invoice.finalAmount -> từ chối, không đổi DB; khớp chính xác -> chấp nhận PAID', async () => {
      process.env.VNPAY_TMN_CODE = 'HVTEST01';
      process.env.VNPAY_HASH_SECRET = 'test-vnpay-secret-32-chars-minimum-ok';

      const fix = await createFixture({ paymentMethod: 'VNPAY', finalAmount: 10000 });

      // Sai số tiền (9000 VND thay vì 10000 VND)
      const mismatchPayload = makeSignedVNPay({
        vnp_TxnRef: fix.invNumber,
        vnp_TransactionNo: fix.txnCode,
        vnp_Amount: '900000',
      });
      const mismatchRes = await request(app).post('/api/v1/invoices/webhook/vnpay').send(mismatchPayload);
      expect(mismatchRes.body.success).toBe(false);
      expect(mismatchRes.body.code).toBe('04');

      await expectUnchanged(fix, {
        invoiceStatus: 'PENDING',
        paymentStatus: 'PENDING',
        sessionStatus: 'OPEN',
        tableStatus: 'OCCUPIED',
      });

      // Chính xác 10000 * 100 = 1000000 -> chấp nhận
      const validPayload = makeSignedVNPay({
        vnp_TxnRef: fix.invNumber,
        vnp_TransactionNo: fix.txnCode,
        vnp_Amount: '1000000',
      });
      const okRes = await request(app).post('/api/v1/invoices/webhook/vnpay').send(validPayload);
      expect(okRes.status).toBe(200);
      expect(okRes.body.success).toBe(true);
      expect(okRes.body.code).toBe('00');

      await expectUnchanged(fix, {
        invoiceStatus: 'PAID',
        paymentStatus: 'SUCCESS',
        sessionStatus: 'CLOSED',
        tableStatus: 'CLEANING',
      });
    });
  });

  // =========================================================================
  // 2. B-3: VNPay MERCHANT CONFIG & vnp_TransactionStatus
  // =========================================================================
  describe('B-3 — VNPay Merchant Credentials Fail-Closed & Mandatory vnp_TransactionStatus', () => {
    it('B3-1. Thiếu VNPAY_TMN_CODE hoặc thiếu VNPAY_HASH_SECRET -> gateway fail-closed (400), không chốt PAID', async () => {
      const fix = await createFixture({ paymentMethod: 'VNPAY', finalAmount: 100000 });

      // 1a. Thiếu VNPAY_TMN_CODE nhưng có VNPAY_HASH_SECRET
      delete process.env.VNPAY_TMN_CODE;
      process.env.VNPAY_HASH_SECRET = 'test-vnpay-secret-32-chars-minimum-ok';
      const payloadNoTmn: Record<string, string> = {
        vnp_TmnCode: 'ANY_TMN',
        vnp_TxnRef: fix.invNumber,
        vnp_TransactionNo: fix.txnCode,
        vnp_Amount: '10000000',
        vnp_ResponseCode: '00',
        vnp_TransactionStatus: '00',
      };
      payloadNoTmn.vnp_SecureHash = signVNPayPayload(payloadNoTmn, process.env.VNPAY_HASH_SECRET);

      const resNoTmn = await request(app).post('/api/v1/invoices/webhook/vnpay').send(payloadNoTmn);
      expect(resNoTmn.status).toBe(400);
      expect(resNoTmn.body.success).toBe(false);

      // 1b. Thiếu VNPAY_HASH_SECRET nhưng có VNPAY_TMN_CODE
      process.env.VNPAY_TMN_CODE = 'HVTEST01';
      delete process.env.VNPAY_HASH_SECRET;
      const resNoSecret = await request(app).post('/api/v1/invoices/webhook/vnpay').send(payloadNoTmn);
      expect(resNoSecret.status).toBe(400);
      expect(resNoSecret.body.success).toBe(false);

      await expectUnchanged(fix, {
        invoiceStatus: 'PENDING',
        paymentStatus: 'PENDING',
        sessionStatus: 'OPEN',
        tableStatus: 'OCCUPIED',
      });
    });

    it('B3-2. Thiếu vnp_TransactionStatus hoặc vnp_TransactionStatus != "00" (dù vnp_ResponseCode="00" & HMAC hợp lệ) -> KHÔNG chốt PAID', async () => {
      process.env.VNPAY_TMN_CODE = 'HVTEST01';
      process.env.VNPAY_HASH_SECRET = 'test-vnpay-secret-32-chars-minimum-ok';

      // 2a. Thiếu vnp_TransactionStatus hoàn toàn
      const fixMissing = await createFixture({ paymentMethod: 'VNPAY', finalAmount: 100000 });
      const payloadMissing = makeSignedVNPay({
        vnp_TxnRef: fixMissing.invNumber,
        vnp_TransactionNo: fixMissing.txnCode,
        vnp_Amount: '10000000',
        vnp_ResponseCode: '00',
        vnp_TransactionStatus: undefined,
      });
      const resMissing = await request(app).post('/api/v1/invoices/webhook/vnpay').send(payloadMissing);
      expect(resMissing.body.success).toBe(false);
      await expectUnchanged(fixMissing, {
        invoiceStatus: 'PENDING',
        sessionStatus: 'OPEN',
        tableStatus: 'OCCUPIED',
      });

      // 2b. vnp_TransactionStatus = '02' (failed) dù vnp_ResponseCode = '00'
      const fixFailed = await createFixture({ paymentMethod: 'VNPAY', finalAmount: 100000 });
      const payloadFailed = makeSignedVNPay({
        vnp_TxnRef: fixFailed.invNumber,
        vnp_TransactionNo: fixFailed.txnCode,
        vnp_Amount: '10000000',
        vnp_ResponseCode: '00',
        vnp_TransactionStatus: '02',
      });
      const resFailed = await request(app).post('/api/v1/invoices/webhook/vnpay').send(payloadFailed);
      expect(resFailed.body.success).toBe(false);
      await expectUnchanged(fixFailed, {
        invoiceStatus: 'PENDING',
        sessionStatus: 'OPEN',
        tableStatus: 'OCCUPIED',
      });
    });
  });

  // =========================================================================
  // 3. C-1: CONCURRENT DUPLICATE transactionCode & PRISMA P2002 MAPPING
  // =========================================================================
  describe('C-1 — Concurrent Duplicate transactionCode (Real PostgreSQL) & P2002 Mapping', () => {
    it('C1-1. Hai Invoice độc lập nhận đồng thời 2 webhook cùng transactionCode trên PostgreSQL thật -> tối đa 1 PAID, request kia nhận 400/409 (KHÔNG 500)', async () => {
      const fixA = await createFixture({ paymentMethod: 'BANK_TRANSFER', createPayment: false, finalAmount: 150000 });
      const fixB = await createFixture({ paymentMethod: 'BANK_TRANSFER', createPayment: false, finalAmount: 150000 });
      const sharedTxnCode = `TXN-RACE-${Date.now()}-${Math.floor(Math.random() * 10000)}`;

      const payloadA = {
        invoiceNumber: fixA.invNumber,
        transactionCode: sharedTxnCode,
        amount: 150000,
        status: 'SUCCESS',
      };
      const payloadB = {
        invoiceNumber: fixB.invNumber,
        transactionCode: sharedTxnCode,
        amount: 150000,
        status: 'SUCCESS',
      };

      const [resA, resB] = await Promise.all([
        request(app)
          .post('/api/v1/invoices/webhook/mock')
          .set('x-signature', signMockSandboxWebhook(payloadA))
          .send(payloadA),
        request(app)
          .post('/api/v1/invoices/webhook/mock')
          .set('x-signature', signMockSandboxWebhook(payloadB))
          .send(payloadB),
      ]);

      const statuses = [resA.status, resB.status].sort((a, b) => a - b);
      // Không bao giờ trả 500
      expect(statuses).not.toContain(500);
      // Đúng 1 thành công (200) và 1 từ chối có kiểm soát (400 hoặc 409)
      expect(statuses[0]).toBe(200);
      expect([400, 409]).toContain(statuses[1]);

      // Kiểm chứng trạng thái vật lý PostgreSQL
      const dbInvA = await prisma.invoice.findUnique({ where: { id: fixA.invoice.id } });
      const dbInvB = await prisma.invoice.findUnique({ where: { id: fixB.invoice.id } });
      const paidCount = [dbInvA!.status, dbInvB!.status].filter((s) => s === 'PAID').length;
      expect(paidCount).toBe(1);

      const paymentsWithTxn = await prisma.payment.findMany({
        where: { transactionCode: sharedTxnCode },
      });
      expect(paymentsWithTxn.length).toBe(1);
    });

    it('C1-2. Mapping P2002 chính xác: P2002 trên transactionCode -> 409; P2002 trên constraint khác hoặc DB error khác -> KHÔNG map nhầm sang 409', async () => {
      const fix1 = await createFixture({ paymentMethod: 'BANK_TRANSFER', createPayment: false, finalAmount: 120000 });
      const p1 = {
        invoiceNumber: fix1.invNumber,
        transactionCode: `TXN-P2002-1-${Date.now()}`,
        amount: 120000,
        status: 'SUCCESS',
      };

      // Mô phỏng P2002 đúng target transactionCode từ prisma.$transaction
      const p2002TxnErr: any = new Error('Unique constraint failed on the fields: (`transactionCode`)');
      p2002TxnErr.code = 'P2002';
      p2002TxnErr.meta = { target: ['transactionCode'] };
      vi.spyOn(prisma, '$transaction').mockRejectedValueOnce(p2002TxnErr);

      const res409 = await request(app)
        .post('/api/v1/invoices/webhook/mock')
        .set('x-signature', signMockSandboxWebhook(p1))
        .send(p1);
      expect(res409.status).toBe(409);
      expect(res409.body.message).toContain('Duplicate transactionCode conflict');

      // Mô phỏng P2002 trên constraint KHÁC (không phải transactionCode) -> KHÔNG map nhầm thành lỗi Duplicate transactionCode
      const p2002OtherErr: any = new Error('Unique constraint failed on the fields: (`invoiceNumber`)');
      p2002OtherErr.code = 'P2002';
      p2002OtherErr.meta = { target: ['invoiceNumber'] };
      vi.spyOn(prisma, '$transaction').mockRejectedValueOnce(p2002OtherErr);

      const resOtherP2002 = await request(app)
        .post('/api/v1/invoices/webhook/mock')
        .set('x-signature', signMockSandboxWebhook(p1))
        .send(p1);
      expect(resOtherP2002.status).toBe(409);
      expect(resOtherP2002.body.message).toContain('invoiceNumber');
      expect(resOtherP2002.body.message).not.toContain('Duplicate transactionCode');

      // Mô phỏng lỗi DB không liên quan -> KHÔNG map thành 409
      vi.spyOn(prisma, '$transaction').mockRejectedValueOnce(new Error('Database connection lost'));
      const resDbErr = await request(app)
        .post('/api/v1/invoices/webhook/mock')
        .set('x-signature', signMockSandboxWebhook(p1))
        .send(p1);
      expect(resDbErr.status).toBe(500);
    });
  });

  // =========================================================================
  // 4. C-3: GATEWAY NAME VS INVOICE.PAYMENT_METHOD
  // =========================================================================
  describe('C-3 — Gateway Name vs Invoice.paymentMethod Strict Matching', () => {
    it('C3-1. Invoice VNPAY + webhook MOCK (kể cả giả mạo gatewayName/paymentMethod trong body) -> từ chối 400 & DB không đổi', async () => {
      const fix = await createFixture({ paymentMethod: 'VNPAY', finalAmount: 180000 });
      const payload = {
        invoiceNumber: fix.invNumber,
        transactionCode: fix.txnCode,
        amount: 180000,
        status: 'SUCCESS',
        gatewayName: 'VNPAY',
        paymentMethod: 'VNPAY',
      };

      const res = await request(app)
        .post('/api/v1/invoices/webhook/mock')
        .set('x-signature', signMockSandboxWebhook(payload))
        .send(payload);

      expect(res.status).toBe(400);
      expect(res.body.success).toBe(false);

      await expectUnchanged(fix, {
        invoiceStatus: 'PENDING',
        paymentStatus: 'PENDING',
        sessionStatus: 'OPEN',
        tableStatus: 'OCCUPIED',
      });
    });

    it('C3-2. Invoice BANK_TRANSFER (Sandbox) + webhook VNPAY -> từ chối 400 & DB không đổi', async () => {
      process.env.VNPAY_TMN_CODE = 'HVTEST01';
      process.env.VNPAY_HASH_SECRET = 'test-vnpay-secret-32-chars-minimum-ok';

      const fix = await createFixture({ paymentMethod: 'BANK_TRANSFER', finalAmount: 180000 });
      const payload = makeSignedVNPay({
        vnp_TxnRef: fix.invNumber,
        vnp_TransactionNo: fix.txnCode,
        vnp_Amount: '18000000',
      });

      const res = await request(app).post('/api/v1/invoices/webhook/vnpay').send(payload);
      expect(res.status).toBe(400);
      expect(res.body.success).toBe(false);

      await expectUnchanged(fix, {
        invoiceStatus: 'PENDING',
        paymentStatus: 'PENDING',
        sessionStatus: 'OPEN',
        tableStatus: 'OCCUPIED',
      });
    });

    it('C3-3. Invoice CASH hoặc MOMO (không hỗ trợ webhook) -> fail-closed 400 & DB không đổi', async () => {
      for (const method of ['CASH', 'MOMO'] as const) {
        const fix = await createFixture({ paymentMethod: method, finalAmount: 180000 });
        const payload = {
          invoiceNumber: fix.invNumber,
          transactionCode: fix.txnCode,
          amount: 180000,
          status: 'SUCCESS',
        };
        const res = await request(app)
          .post('/api/v1/invoices/webhook/mock')
          .set('x-signature', signMockSandboxWebhook(payload))
          .send(payload);
        expect(res.status).toBe(400);

        await expectUnchanged(fix, {
          invoiceStatus: 'PENDING',
          paymentStatus: 'PENDING',
          sessionStatus: 'OPEN',
          tableStatus: 'OCCUPIED',
        });
      }
    });
  });

  // =========================================================================
  // 5. C-4: PAID IDEMPOTENCY TRANSACTION REFERENCE VERIFICATION
  // =========================================================================
  describe('C-4 — PAID Idempotency Full Matrix Verification', () => {
    it('C4-1. Invoice PAID + đúng transactionCode + Payment SUCCESS -> idempotent; không tạo thêm Payment', async () => {
      const fix = await createFixture({
        invoiceStatus: 'PAID',
        paymentStatus: 'SUCCESS',
        paymentMethod: 'BANK_TRANSFER',
        sessionStatus: 'CLOSED',
        tableStatus: 'CLEANING',
      });
      const payload = {
        invoiceNumber: fix.invNumber,
        transactionCode: fix.txnCode,
        amount: fix.amount,
        status: 'SUCCESS',
      };

      const res = await request(app)
        .post('/api/v1/invoices/webhook/mock')
        .set('x-signature', signMockSandboxWebhook(payload))
        .send(payload);

      expect(res.status).toBe(200);
      expect(res.body.code).toBe('00');
      expect(res.body.message).toContain('Idempotent confirmed');
      await expectUnchanged(fix, {
        invoiceStatus: 'PAID',
        paymentStatus: 'SUCCESS',
        sessionStatus: 'CLOSED',
        tableStatus: 'CLEANING',
        paymentCount: 1,
      });
    });

    it('C4-2. Invoice PAID + (txn khác / Payment FAILED / Payment REFUNDED / không có Payment / Payment thuộc Invoice khác) -> từ chối 400', async () => {
      // a) Invoice PAID + Payment FAILED
      const fixFailed = await createFixture({
        invoiceStatus: 'PAID',
        paymentStatus: 'FAILED',
        paymentMethod: 'BANK_TRANSFER',
        sessionStatus: 'CLOSED',
        tableStatus: 'CLEANING',
      });
      const pFailed = {
        invoiceNumber: fixFailed.invNumber,
        transactionCode: fixFailed.txnCode,
        amount: fixFailed.amount,
        status: 'SUCCESS',
      };
      const resFailed = await request(app)
        .post('/api/v1/invoices/webhook/mock')
        .set('x-signature', signMockSandboxWebhook(pFailed))
        .send(pFailed);
      expect(resFailed.status).toBe(400);

      // b) Invoice PAID + Payment REFUNDED
      const fixRef = await createFixture({
        invoiceStatus: 'PAID',
        paymentStatus: 'REFUNDED',
        paymentMethod: 'BANK_TRANSFER',
        sessionStatus: 'CLOSED',
        tableStatus: 'CLEANING',
      });
      const pRef = {
        invoiceNumber: fixRef.invNumber,
        transactionCode: fixRef.txnCode,
        amount: fixRef.amount,
        status: 'SUCCESS',
      };
      const resRef = await request(app)
        .post('/api/v1/invoices/webhook/mock')
        .set('x-signature', signMockSandboxWebhook(pRef))
        .send(pRef);
      expect(resRef.status).toBe(400);

      // c) Invoice PAID + không có Payment
      const fixNoPay = await createFixture({
        invoiceStatus: 'PAID',
        paymentMethod: 'BANK_TRANSFER',
        sessionStatus: 'CLOSED',
        tableStatus: 'CLEANING',
        createPayment: false,
      });
      const pNoPay = {
        invoiceNumber: fixNoPay.invNumber,
        transactionCode: fixNoPay.txnCode,
        amount: fixNoPay.amount,
        status: 'SUCCESS',
      };
      const resNoPay = await request(app)
        .post('/api/v1/invoices/webhook/mock')
        .set('x-signature', signMockSandboxWebhook(pNoPay))
        .send(pNoPay);
      expect(resNoPay.status).toBe(400);

      // d) Invoice PAID + Payment thuộc Invoice khác
      const fixOther = await createFixture({
        invoiceStatus: 'PAID',
        paymentStatus: 'SUCCESS',
        paymentMethod: 'BANK_TRANSFER',
        sessionStatus: 'CLOSED',
        tableStatus: 'CLEANING',
      });
      const fixTarget = await createFixture({
        invoiceStatus: 'PAID',
        paymentStatus: 'SUCCESS',
        paymentMethod: 'BANK_TRANSFER',
        sessionStatus: 'CLOSED',
        tableStatus: 'CLEANING',
      });
      const pCross = {
        invoiceNumber: fixTarget.invNumber,
        transactionCode: fixOther.txnCode,
        amount: fixTarget.amount,
        status: 'SUCCESS',
      };
      const resCross = await request(app)
        .post('/api/v1/invoices/webhook/mock')
        .set('x-signature', signMockSandboxWebhook(pCross))
        .send(pCross);
      expect(resCross.status).toBe(400);
    });
  });

  // =========================================================================
  // 6. E-3: RECONCILE FAILED RESULT REFERENCE VALIDATION
  // =========================================================================
  describe('E-3 — Reconcile FAILED Reference Validation', () => {
    it('E3-1. FAILED nhưng sai hoặc thiếu transactionCode / invoiceNumber -> từ chối 400, KHÔNG cập nhật Payment -> FAILED', async () => {
      const fix = await createFixture({ paymentMethod: 'VNPAY', invoiceStatus: 'PENDING', paymentStatus: 'PENDING' });

      const badCases = [
        { status: 'FAILED' as const, verified: true, transactionCode: 'TXN-WRONG', invoiceNumber: fix.invNumber },
        { status: 'FAILED' as const, verified: true, transactionCode: fix.txnCode, invoiceNumber: 'INV-WRONG' },
        { status: 'FAILED' as const, verified: true, invoiceNumber: fix.invNumber },
        { status: 'FAILED' as const, verified: true, transactionCode: fix.txnCode },
      ];

      for (const mockRes of badCases) {
        vi.spyOn(VNPayGatewayProvider.prototype, 'queryTransaction').mockResolvedValueOnce(mockRes);
        const res = await request(app)
          .post(`/api/v1/invoices/reconcile/${fix.txnCode}`)
          .set('Authorization', `Bearer ${cashierTokenQ1}`);
        expect(res.status).toBe(400);
      }

      // verified: false -> không cập nhật DB
      vi.spyOn(VNPayGatewayProvider.prototype, 'queryTransaction').mockResolvedValueOnce({
        status: 'FAILED',
        verified: false,
        transactionCode: fix.txnCode,
        invoiceNumber: fix.invNumber,
      });
      const resUnverified = await request(app)
        .post(`/api/v1/invoices/reconcile/${fix.txnCode}`)
        .set('Authorization', `Bearer ${cashierTokenQ1}`);
      expect(resUnverified.status).toBe(200);
      expect(resUnverified.body.data.reconciled).toBe(false);

      await expectUnchanged(fix, {
        invoiceStatus: 'PENDING',
        paymentStatus: 'PENDING',
        sessionStatus: 'OPEN',
        tableStatus: 'OCCUPIED',
      });
    });

    it('E3-2. FAILED + verified:true + đúng transactionCode & invoiceNumber -> cập nhật Payment sang FAILED, giữ Invoice PENDING & Table OCCUPIED', async () => {
      const fix = await createFixture({ paymentMethod: 'VNPAY', invoiceStatus: 'PENDING', paymentStatus: 'PENDING' });
      vi.spyOn(VNPayGatewayProvider.prototype, 'queryTransaction').mockResolvedValueOnce({
        status: 'FAILED',
        verified: true,
        transactionCode: fix.txnCode,
        invoiceNumber: fix.invNumber,
      });

      const res = await request(app)
        .post(`/api/v1/invoices/reconcile/${fix.txnCode}`)
        .set('Authorization', `Bearer ${cashierTokenQ1}`);
      expect(res.status).toBe(200);
      expect(res.body.data.status).toBe('FAILED');

      await expectUnchanged(fix, {
        invoiceStatus: 'PENDING',
        paymentStatus: 'FAILED',
        sessionStatus: 'OPEN',
        tableStatus: 'OCCUPIED',
      });
    });
  });

  // =========================================================================
  // 7. E-4: RECHECK AMOUNT AFTER SELECT ... FOR UPDATE (EXACT DECIMAL)
  // =========================================================================
  describe('E-4 — Reconcile Re-Check Amount After FOR UPDATE & Exact Precision', () => {
    it('E4-1. Gateway amount khớp giá trị đọc trước lock nhưng Invoice.finalAmount đổi trước khi khóa FOR UPDATE -> từ chối 400 & không chốt PAID', async () => {
      const fix = await createFixture({ paymentMethod: 'VNPAY', finalAmount: 200000 });

      // Mô phỏng giữa lúc đọc ban đầu (200000) và lúc vào transaction FOR UPDATE, finalAmount bị đổi thành 250000
      vi.spyOn(VNPayGatewayProvider.prototype, 'queryTransaction').mockImplementationOnce(async () => {
        await prisma.invoice.update({
          where: { id: fix.invoice.id },
          data: { finalAmount: 250000 },
        });
        return {
          status: 'SUCCESS',
          verified: true,
          transactionCode: fix.txnCode,
          invoiceNumber: fix.invNumber,
          amount: 200000, // Khớp giá trị CŨ trước lock, KHÔNG khớp giá trị MỚI sau lock!
        };
      });

      const res = await request(app)
        .post(`/api/v1/invoices/reconcile/${fix.txnCode}`)
        .set('Authorization', `Bearer ${cashierTokenQ1}`);

      expect(res.status).toBe(400);
      expect(res.body.success).toBe(false);

      await expectUnchanged(fix, {
        invoiceStatus: 'PENDING',
        paymentStatus: 'PENDING',
        sessionStatus: 'OPEN',
        tableStatus: 'OCCUPIED',
      });
    });

    it('E4-2. Gateway amount decimal (200000.4) hoặc vượt MAX_SAFE_INTEGER -> từ chối 400 (KHÔNG dùng Math.round che sai lệch)', async () => {
      const fix = await createFixture({ paymentMethod: 'VNPAY', finalAmount: 200000 });

      for (const badAmt of [200000.4, 200000.01, Number.MAX_SAFE_INTEGER + 10, NaN, Infinity, -200000]) {
        vi.spyOn(VNPayGatewayProvider.prototype, 'queryTransaction').mockResolvedValueOnce({
          status: 'SUCCESS',
          verified: true,
          transactionCode: fix.txnCode,
          invoiceNumber: fix.invNumber,
          amount: badAmt,
        });

        const res = await request(app)
          .post(`/api/v1/invoices/reconcile/${fix.txnCode}`)
          .set('Authorization', `Bearer ${cashierTokenQ1}`);

        expect(res.status, `Amount ${badAmt} phải bị từ chối 400`).toBe(400);
      }

      await expectUnchanged(fix, {
        invoiceStatus: 'PENDING',
        paymentStatus: 'PENDING',
        sessionStatus: 'OPEN',
        tableStatus: 'OCCUPIED',
      });
    });
  });
});

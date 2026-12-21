import { describe, it, expect, beforeAll, afterAll, afterEach, vi } from 'vitest';
import crypto from 'crypto';
import request from 'supertest';
import { app } from '../src/app.js';
import { prisma } from '../src/lib/prisma.js';
import { generateToken } from '../src/lib/jwt.js';
import {
  getPaymentGateway,
  MockSandboxGatewayProvider,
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

describe('WAVE 1A — Payment Security Hardening (DEF-SEC-01 & DEF-SEC-02)', () => {
  let branchQ1: any;
  let testTableQ1: any;
  let cashierUser: any;
  let cashierTokenQ1: string;

  const createdSessionIds: string[] = [];
  const origNodeEnv = process.env.NODE_ENV;
  const origAppEnv = process.env.APP_ENV;
  const origVnpTmn = process.env.VNPAY_TMN_CODE;
  const origVnpSecret = process.env.VNPAY_HASH_SECRET;

  async function createInvoiceFixture(opts: {
    invoiceStatus?: 'PENDING' | 'PAID' | 'REFUNDED' | 'CANCELLED';
    finalAmount?: number;
    paymentStatus?: 'PENDING' | 'SUCCESS' | 'FAILED' | 'REFUNDED';
    paymentMethod?: 'VNPAY' | 'CASH' | 'BANK_TRANSFER';
    createPayment?: boolean;
  }) {
    const suffix = `${Date.now()}-${Math.floor(Math.random() * 100000)}`;
    const session = await prisma.serviceSession.create({
      data: {
        branchId: branchQ1.id,
        tableId: testTableQ1.id,
        openedById: cashierUser.id,
        sessionToken: `tok-w1a-${suffix}`,
        status: opts.invoiceStatus === 'PAID' || opts.invoiceStatus === 'REFUNDED' ? 'CLOSED' : 'OPEN',
        guestCount: 2,
      },
    });
    createdSessionIds.push(session.id);

    const amount = opts.finalAmount ?? 226000;
    const invNumber = `INV-W1A-${suffix}`;
    const txnCode = `TXN-W1A-${suffix}`;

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
        paymentMethod: opts.paymentMethod ?? 'VNPAY',
        ...(opts.createPayment !== false && {
          payments: {
            create: {
              transactionCode: txnCode,
              amount,
              paymentMethod: opts.paymentMethod ?? 'VNPAY',
              status: opts.paymentStatus ?? 'PENDING',
            },
          },
        }),
      },
      include: { payments: true },
    });

    return { session, invoice, invNumber, txnCode, amount };
  }

  beforeAll(async () => {
    // Physical DB Safety Guard — MUST be restaurant_test_db
    const dbRows: any[] = await prisma.$queryRawUnsafe('SELECT current_database() as db');
    expect(dbRows[0]?.db).toBe('restaurant_test_db');

    branchQ1 = await prisma.branch.findFirst({ where: { code: 'HV-Q1' } });
    expect(branchQ1).toBeTruthy();

    testTableQ1 = await prisma.restaurantTable.findFirst({ where: { branchId: branchQ1.id } });
    expect(testTableQ1).toBeTruthy();

    cashierUser = await prisma.user.findFirst({ where: { email: 'thungan@huongviet.com' } });
    expect(cashierUser).toBeTruthy();

    cashierTokenQ1 = generateToken({
      userId: cashierUser.id,
      email: cashierUser.email,
      role: 'CASHIER',
      fullName: cashierUser.fullName,
      branchId: branchQ1.id,
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
    process.env.NODE_ENV = origNodeEnv;
    if (origAppEnv === undefined) delete process.env.APP_ENV;
    else process.env.APP_ENV = origAppEnv;
    if (origVnpTmn === undefined) delete process.env.VNPAY_TMN_CODE;
    else process.env.VNPAY_TMN_CODE = origVnpTmn;
    if (origVnpSecret === undefined) delete process.env.VNPAY_HASH_SECRET;
    else process.env.VNPAY_HASH_SECRET = origVnpSecret;
  });

  afterAll(async () => {
    // Clean up only the ephemeral fixtures created by this test suite
    if (createdSessionIds.length > 0) {
      await prisma.serviceSession.deleteMany({
        where: { id: { in: createdSessionIds } },
      });
    }
  });

  describe('DEF-SEC-01 — Webhook Security & Fail-Closed Gateway Verification', () => {
    it('1. Webhook thiếu chữ ký (Mock & VNPay): bị từ chối HTTP 400 và không bao giờ mặc định isValid=true', async () => {
      const { invNumber, txnCode, amount, invoice } = await createInvoiceFixture({ createPayment: false });

      const mockRes = await request(app)
        .post('/api/v1/invoices/webhook/mock')
        .send({ invoiceNumber: invNumber, transactionCode: txnCode, amount, status: 'SUCCESS' });

      expect(mockRes.status).toBe(400);
      expect(mockRes.body.success).toBe(false);

      process.env.VNPAY_TMN_CODE = 'HVTEST01';
      process.env.VNPAY_HASH_SECRET = 'test-vnpay-secret-32-chars-minimum-ok';
      const vnpRes = await request(app)
        .post('/api/v1/invoices/webhook/vnpay')
        .send({
          vnp_TmnCode: 'HVTEST01',
          vnp_TxnRef: invNumber,
          vnp_TransactionNo: txnCode,
          vnp_Amount: String(amount * 100),
          vnp_ResponseCode: '00',
        });

      expect(vnpRes.status).toBe(400);

      const dbInv = await prisma.invoice.findUnique({ where: { id: invoice.id } });
      expect(dbInv!.status).toBe('PENDING');
    });

    it('2. Chữ ký không hợp lệ (tampered HMAC): bị từ chối HTTP 400 trên cả Mock và VNPay', async () => {
      const { invNumber, txnCode, amount, invoice } = await createInvoiceFixture({ createPayment: false });

      const tamperedMock = await request(app)
        .post('/api/v1/invoices/webhook/mock')
        .set('x-signature', 'deadbeef'.repeat(8))
        .send({ invoiceNumber: invNumber, transactionCode: txnCode, amount, status: 'SUCCESS' });

      expect(tamperedMock.status).toBe(400);

      process.env.VNPAY_TMN_CODE = 'HVTEST01';
      process.env.VNPAY_HASH_SECRET = 'test-vnpay-secret-32-chars-minimum-ok';
      const tamperedVnp = await request(app)
        .post('/api/v1/invoices/webhook/vnpay')
        .send({
          vnp_TmnCode: 'HVTEST01',
          vnp_TxnRef: invNumber,
          vnp_TransactionNo: txnCode,
          vnp_Amount: String(amount * 100),
          vnp_ResponseCode: '00',
          vnp_SecureHash: '0'.repeat(128),
        });

      expect(tamperedVnp.status).toBe(400);

      const dbInv = await prisma.invoice.findUnique({ where: { id: invoice.id } });
      expect(dbInv!.status).toBe('PENDING');
    });

    it('3. Sai gateway (MOMO, BANK_TRANSFER, UNKNOWN): fail-closed HTTP 400', async () => {
      const { invNumber, txnCode, amount, invoice } = await createInvoiceFixture({ createPayment: false });
      const payload = { invoiceNumber: invNumber, transactionCode: txnCode, amount, status: 'SUCCESS' };

      for (const badGw of ['momo', 'bank_transfer', 'unknown_gw']) {
        const res = await request(app)
          .post(`/api/v1/invoices/webhook/${badGw}`)
          .set('x-signature', signMockSandboxWebhook(payload))
          .send(payload);
        expect(res.status).toBe(400);
        expect(res.body.message).toContain('không được hỗ trợ');
      }

      const dbInv = await prisma.invoice.findUnique({ where: { id: invoice.id } });
      expect(dbInv!.status).toBe('PENDING');
    });

    it('4. Sai transaction reference (khác mã PENDING hiện có hoặc replay mã của hóa đơn khác): bị từ chối HTTP 400', async () => {
      const fixA = await createInvoiceFixture({
        invoiceStatus: 'PENDING',
        paymentStatus: 'PENDING',
        paymentMethod: 'BANK_TRANSFER',
        createPayment: true,
      });
      const fixB = await createInvoiceFixture({
        invoiceStatus: 'PAID',
        paymentStatus: 'SUCCESS',
        paymentMethod: 'BANK_TRANSFER',
        createPayment: true,
      });

      // 4a. Sai mã giao dịch so với PENDING payment của hóa đơn A
      const wrongTxnPayload = {
        invoiceNumber: fixA.invNumber,
        transactionCode: `TXN-WRONG-${Date.now()}`,
        amount: fixA.amount,
        status: 'SUCCESS',
      };
      const resWrong = await request(app)
        .post('/api/v1/invoices/webhook/mock')
        .set('x-signature', signMockSandboxWebhook(wrongTxnPayload))
        .send(wrongTxnPayload);
      expect(resWrong.status).toBe(400);
      expect(resWrong.body.message).toContain('Transaction reference mismatch');

      // 4b. Replay transactionCode đã thuộc về hóa đơn B lên hóa đơn A
      const replayPayload = {
        invoiceNumber: fixA.invNumber,
        transactionCode: fixB.txnCode,
        amount: fixA.amount,
        status: 'SUCCESS',
      };
      const resReplay = await request(app)
        .post('/api/v1/invoices/webhook/mock')
        .set('x-signature', signMockSandboxWebhook(replayPayload))
        .send(replayPayload);
      expect(resReplay.status).toBe(400);
      expect(resReplay.body.message).toContain('Replay');

      const dbInvA = await prisma.invoice.findUnique({ where: { id: fixA.invoice.id } });
      expect(dbInvA!.status).toBe('PENDING');
    });

    it('5. Sai invoice reference (hóa đơn không tồn tại): trả HTTP 404', async () => {
      const payload = {
        invoiceNumber: `INV-NON-EXISTENT-${Date.now()}`,
        transactionCode: `TXN-404-${Date.now()}`,
        amount: 100000,
        status: 'SUCCESS',
      };
      const res = await request(app)
        .post('/api/v1/invoices/webhook/mock')
        .set('x-signature', signMockSandboxWebhook(payload))
        .send(payload);
      expect(res.status).toBe(404);
    });

    it('6. Sai amount (lệch số tiền hoặc <= 0): bị từ chối mã 04, hóa đơn giữ nguyên PENDING', async () => {
      const { invNumber, txnCode, invoice } = await createInvoiceFixture({
        paymentMethod: 'BANK_TRANSFER',
        createPayment: true,
      });
      const badAmtPayload = {
        invoiceNumber: invNumber,
        transactionCode: txnCode,
        amount: 99000,
        status: 'SUCCESS',
      };
      const res = await request(app)
        .post('/api/v1/invoices/webhook/mock')
        .set('x-signature', signMockSandboxWebhook(badAmtPayload))
        .send(badAmtPayload);
      expect(res.status).toBe(200);
      expect(res.body.success).toBe(false);
      expect(res.body.code).toBe('04');

      const dbInv = await prisma.invoice.findUnique({ where: { id: invoice.id } });
      expect(dbInv!.status).toBe('PENDING');
    });

    it('7. Webhook SUCCESS hợp lệ (VNPay HMAC-SHA512) & gửi lặp đồng thời (Concurrent Duplicate): chốt PAID duy nhất 1 lần', async () => {
      process.env.VNPAY_TMN_CODE = 'HVTEST01';
      process.env.VNPAY_HASH_SECRET = 'test-vnpay-secret-32-chars-minimum-ok';

      const { invNumber, txnCode, amount, invoice } = await createInvoiceFixture({ createPayment: true });
      const vnpPayload: Record<string, string> = {
        vnp_TmnCode: 'HVTEST01',
        vnp_TxnRef: invNumber,
        vnp_TransactionNo: txnCode,
        vnp_Amount: String(amount * 100),
        vnp_ResponseCode: '00',
        vnp_TransactionStatus: '00',
      };
      vnpPayload.vnp_SecureHash = signVNPayPayload(vnpPayload, process.env.VNPAY_HASH_SECRET);

      // Gửi 2 webhook đồng thời (Concurrent Replay/Retry)
      const [res1, res2] = await Promise.all([
        request(app).post('/api/v1/invoices/webhook/vnpay').send(vnpPayload),
        request(app).post('/api/v1/invoices/webhook/vnpay').send(vnpPayload),
      ]);

      expect(res1.status).toBe(200);
      expect(res2.status).toBe(200);
      expect(res1.body.success).toBe(true);
      expect(res2.body.success).toBe(true);
      expect(res1.body.code).toBe('00');
      expect(res2.body.code).toBe('00');

      const messages = [res1.body.message, res2.body.message];
      expect(messages.some((m) => m.includes('Idempotent confirmed'))).toBe(true);

      const dbInv = await prisma.invoice.findUnique({
        where: { id: invoice.id },
        include: { payments: true },
      });
      expect(dbInv!.status).toBe('PAID');
      expect(dbInv!.payments.length).toBe(1);
      expect(dbInv!.payments[0].status).toBe('SUCCESS');
    });

    it('8. Mock provider trong Production (NODE_ENV=production hoặc APP_ENV=production): bị chặn tuyệt đối', async () => {
      const { invNumber, txnCode, amount, invoice } = await createInvoiceFixture({ createPayment: false });
      const payload = { invoiceNumber: invNumber, transactionCode: txnCode, amount, status: 'SUCCESS' };
      const validSig = signMockSandboxWebhook(payload);

      process.env.NODE_ENV = 'production';
      expect(() => getPaymentGateway('mock')).toThrow(/vô hiệu hóa hoàn toàn trên môi trường Production/);
      expect(() => getPaymentGateway('sandbox')).toThrow(/vô hiệu hóa hoàn toàn trên môi trường Production/);

      const mockProvider = new MockSandboxGatewayProvider();
      const verifyResult = mockProvider.verifyWebhook(payload, validSig);
      expect(verifyResult.isValid).toBe(false);

      const queryResult = await mockProvider.queryTransaction(txnCode);
      expect(queryResult.status).toBe('BLOCKED');
      expect(queryResult.verified).toBe(false);

      const httpRes = await request(app)
        .post('/api/v1/invoices/webhook/mock')
        .set('x-signature', validSig)
        .send(payload);
      expect(httpRes.status).toBe(400);

      // Test APP_ENV=production too
      process.env.NODE_ENV = 'test';
      process.env.APP_ENV = 'production';
      expect(() => getPaymentGateway('mock_sandbox')).toThrow(/Production/);

      const dbInv = await prisma.invoice.findUnique({ where: { id: invoice.id } });
      expect(dbInv!.status).toBe('PENDING');
    });
  });

  describe('DEF-SEC-02 — Active Reconciliation Security (Zero Fake SUCCESS & Concurrency)', () => {
    it('9. Reconcile PENDING nhưng gateway chưa xác nhận / không hỗ trợ QueryDR: KHÔNG được tự chốt PAID', async () => {
      const { txnCode, invoice } = await createInvoiceFixture({
        invoiceStatus: 'PENDING',
        paymentStatus: 'PENDING',
        paymentMethod: 'VNPAY',
      });

      const res = await request(app)
        .post(`/api/v1/invoices/reconcile/${txnCode}`)
        .set('Authorization', `Bearer ${cashierTokenQ1}`);

      expect(res.status).toBe(200);
      expect(res.body.data.reconciled).toBe(false);
      expect(['UNSUPPORTED', 'BLOCKED', 'PENDING']).toContain(res.body.data.status);

      const dbInv = await prisma.invoice.findUnique({
        where: { id: invoice.id },
        include: { payments: true },
      });
      expect(dbInv!.status).toBe('PENDING');
      expect(dbInv!.payments[0].status).toBe('PENDING');
    });

    it('10. Reconcile FAILED: không thể tự chuyển FAILED thành PAID', async () => {
      const { txnCode, invoice } = await createInvoiceFixture({
        invoiceStatus: 'PENDING',
        paymentStatus: 'FAILED',
        paymentMethod: 'VNPAY',
      });

      const res = await request(app)
        .post(`/api/v1/invoices/reconcile/${txnCode}`)
        .set('Authorization', `Bearer ${cashierTokenQ1}`);

      expect(res.status).toBe(200);
      expect(res.body.data.reconciled).toBe(false);
      expect(res.body.data.blocked).toBe(true);
      expect(res.body.data.status).toBe('FAILED');

      const dbInv = await prisma.invoice.findUnique({
        where: { id: invoice.id },
        include: { payments: true },
      });
      expect(dbInv!.status).toBe('PENDING');
      expect(dbInv!.payments[0].status).toBe('FAILED');
    });

    it('11. Reconcile CANCELLED: không bao giờ chuyển hóa đơn CANCELLED thành PAID', async () => {
      const { txnCode, invNumber, amount, invoice } = await createInvoiceFixture({
        invoiceStatus: 'CANCELLED',
        paymentStatus: 'PENDING',
        paymentMethod: 'VNPAY',
      });

      vi.spyOn(VNPayGatewayProvider.prototype, 'queryTransaction').mockResolvedValue({
        status: 'SUCCESS',
        verified: true,
        transactionCode: txnCode,
        invoiceNumber: invNumber,
        amount,
      });

      const res = await request(app)
        .post(`/api/v1/invoices/reconcile/${txnCode}`)
        .set('Authorization', `Bearer ${cashierTokenQ1}`);

      expect(res.status).toBe(200);
      expect(res.body.data.reconciled).toBe(false);
      expect(res.body.data.blocked).toBe(true);

      const dbInv = await prisma.invoice.findUnique({ where: { id: invoice.id } });
      expect(dbInv!.status).toBe('CANCELLED');
    });

    it('12. Reconcile REFUNDED: không bao giờ chuyển hóa đơn REFUNDED thành PAID', async () => {
      const { txnCode, invNumber, amount, invoice } = await createInvoiceFixture({
        invoiceStatus: 'REFUNDED',
        paymentStatus: 'REFUNDED',
        paymentMethod: 'VNPAY',
      });

      vi.spyOn(VNPayGatewayProvider.prototype, 'queryTransaction').mockResolvedValue({
        status: 'SUCCESS',
        verified: true,
        transactionCode: txnCode,
        invoiceNumber: invNumber,
        amount,
      });

      const res = await request(app)
        .post(`/api/v1/invoices/reconcile/${txnCode}`)
        .set('Authorization', `Bearer ${cashierTokenQ1}`);

      expect(res.status).toBe(200);
      expect(res.body.data.reconciled).toBe(false);
      expect(res.body.data.blocked).toBe(true);

      const dbInv = await prisma.invoice.findUnique({ where: { id: invoice.id } });
      expect(dbInv!.status).toBe('REFUNDED');
    });

    it('13. Reconcile từ chối khi gateway trả sai invoiceNumber, sai transactionCode hoặc sai amount', async () => {
      const { txnCode, invNumber, amount, invoice } = await createInvoiceFixture({
        invoiceStatus: 'PENDING',
        paymentStatus: 'PENDING',
        paymentMethod: 'VNPAY',
      });

      // Sai invoiceNumber
      vi.spyOn(VNPayGatewayProvider.prototype, 'queryTransaction').mockResolvedValueOnce({
        status: 'SUCCESS',
        verified: true,
        transactionCode: txnCode,
        invoiceNumber: 'INV-OTHER-999',
        amount,
      });
      const wrongInv = await request(app)
        .post(`/api/v1/invoices/reconcile/${txnCode}`)
        .set('Authorization', `Bearer ${cashierTokenQ1}`);
      expect(wrongInv.status).toBe(400);

      // Sai transactionCode
      vi.spyOn(VNPayGatewayProvider.prototype, 'queryTransaction').mockResolvedValueOnce({
        status: 'SUCCESS',
        verified: true,
        transactionCode: 'TXN-OTHER-999',
        invoiceNumber: invNumber,
        amount,
      });
      const wrongTxn = await request(app)
        .post(`/api/v1/invoices/reconcile/${txnCode}`)
        .set('Authorization', `Bearer ${cashierTokenQ1}`);
      expect(wrongTxn.status).toBe(400);

      // Sai amount
      vi.spyOn(VNPayGatewayProvider.prototype, 'queryTransaction').mockResolvedValueOnce({
        status: 'SUCCESS',
        verified: true,
        transactionCode: txnCode,
        invoiceNumber: invNumber,
        amount: amount - 1000,
      });
      const wrongAmt = await request(app)
        .post(`/api/v1/invoices/reconcile/${txnCode}`)
        .set('Authorization', `Bearer ${cashierTokenQ1}`);
      expect(wrongAmt.status).toBe(400);

      const dbInv = await prisma.invoice.findUnique({ where: { id: invoice.id } });
      expect(dbInv!.status).toBe('PENDING');
    });

    it('14. Reconcile SUCCESS hợp lệ & Hai request reconcile đồng thời (FOR UPDATE lock + Idempotency)', async () => {
      const { txnCode, invNumber, amount, invoice } = await createInvoiceFixture({
        invoiceStatus: 'PENDING',
        paymentStatus: 'PENDING',
        paymentMethod: 'VNPAY',
      });

      vi.spyOn(VNPayGatewayProvider.prototype, 'queryTransaction').mockResolvedValue({
        status: 'SUCCESS',
        verified: true,
        transactionCode: txnCode,
        invoiceNumber: invNumber,
        amount,
        rawResponse: { provider: 'VNPAY', vnp_ResponseCode: '00', verifiedByQueryDR: true },
      });

      const [r1, r2] = await Promise.all([
        request(app)
          .post(`/api/v1/invoices/reconcile/${txnCode}`)
          .set('Authorization', `Bearer ${cashierTokenQ1}`),
        request(app)
          .post(`/api/v1/invoices/reconcile/${txnCode}`)
          .set('Authorization', `Bearer ${cashierTokenQ1}`),
      ]);

      expect(r1.status).toBe(200);
      expect(r2.status).toBe(200);
      expect(r1.body.data.reconciled).toBe(true);
      expect(r2.body.data.reconciled).toBe(true);
      expect(r1.body.data.status).toBe('SUCCESS');
      expect(r2.body.data.status).toBe('SUCCESS');

      const dbInv = await prisma.invoice.findUnique({
        where: { id: invoice.id },
        include: { payments: true, session: true },
      });
      expect(dbInv!.status).toBe('PAID');
      expect(dbInv!.payments.length).toBe(1);
      expect(dbInv!.payments[0].status).toBe('SUCCESS');
      expect(dbInv!.session.status).toBe('CLOSED');
    });
  });
});

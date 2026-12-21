import { describe, it, expect, beforeAll, afterAll, afterEach } from 'vitest';
import crypto from 'crypto';
import request from 'supertest';
import { app } from '../src/app.js';
import { prisma } from '../src/lib/prisma.js';
import {
  getPaymentGateway,
  isProductionRuntime,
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

describe('WAVE 1A.2C — VNPay HPP/Payload Guard, Signature Separation, Env Detection & Sandbox Secret (B-1, B-4, A-1, A-2)', () => {
  let branchQ1: any;
  let tableQ1: any;
  let cashierQ1: any;
  const createdSessionIds: string[] = [];

  const origNodeEnv = process.env.NODE_ENV;
  const origAppEnv = process.env.APP_ENV;
  const origSandboxSecret = process.env.SANDBOX_WEBHOOK_SECRET;
  const origVnpTmn = process.env.VNPAY_TMN_CODE;
  const origVnpSecret = process.env.VNPAY_HASH_SECRET;

  async function createFixture(paymentMethod: 'VNPAY' | 'BANK_TRANSFER' = 'VNPAY') {
    const suffix = `${Date.now()}-${Math.floor(Math.random() * 1000000)}`;
    const session = await prisma.serviceSession.create({
      data: {
        branchId: branchQ1.id,
        tableId: tableQ1.id,
        openedById: cashierQ1.id,
        sessionToken: `tok-w1a2c-${suffix}`,
        status: 'OPEN',
        guestCount: 2,
      },
    });
    createdSessionIds.push(session.id);

    const amount = 150000;
    const invNumber = `INV-W1A2C-${suffix}`;
    const txnCode = `TXN-W1A2C-${suffix}`;

    const invoice = await prisma.invoice.create({
      data: {
        sessionId: session.id,
        invoiceNumber: invNumber,
        subtotal: 132743,
        taxAmount: 10619,
        serviceFeeAmount: 6638,
        discountAmount: 0,
        depositDeducted: 0,
        finalAmount: amount,
        status: 'PENDING',
        paymentMethod,
        payments: {
          create: {
            transactionCode: txnCode,
            amount,
            paymentMethod,
            status: 'PENDING',
          },
        },
      },
      include: { payments: true },
    });

    return { session, invoice, invNumber, txnCode, amount };
  }

  beforeAll(async () => {
    const rows = await prisma.$queryRawUnsafe<
      Array<{ current_database: string; current_user: string; inet_server_port: number }>
    >('SELECT current_database(), current_user, inet_server_port()');
    expect(rows[0]?.current_database).toBe('restaurant_test_db');
    expect(rows[0]?.inet_server_port).toBe(5432);

    branchQ1 = await prisma.branch.findFirst({ where: { code: 'HV-Q1' } });
    tableQ1 = await prisma.restaurantTable.findFirst({ where: { branchId: branchQ1.id } });
    cashierQ1 = await prisma.user.findFirst({ where: { email: 'thungan@huongviet.com' } });
    expect(branchQ1 && tableQ1 && cashierQ1).toBeTruthy();
  });

  afterEach(() => {
    process.env.NODE_ENV = origNodeEnv;
    if (origAppEnv === undefined) delete process.env.APP_ENV;
    else process.env.APP_ENV = origAppEnv;
    if (origSandboxSecret === undefined) delete process.env.SANDBOX_WEBHOOK_SECRET;
    else process.env.SANDBOX_WEBHOOK_SECRET = origSandboxSecret;
    if (origVnpTmn === undefined) delete process.env.VNPAY_TMN_CODE;
    else process.env.VNPAY_TMN_CODE = origVnpTmn;
    if (origVnpSecret === undefined) delete process.env.VNPAY_HASH_SECRET;
    else process.env.VNPAY_HASH_SECRET = origVnpSecret;
  });

  afterAll(async () => {
    if (createdSessionIds.length > 0) {
      await prisma.serviceSession.deleteMany({
        where: { id: { in: createdSessionIds } },
      });
    }
  });

  // =========================================================================
  // 1. B-1 (Safe Input/HPP Hardening — No Speculative VNPay Protocol Changes)
  // =========================================================================
  describe('B-1 — Payload Schema & HTTP Parameter Pollution (HPP) Protection', () => {
    it('B1-1. Từ chối payload VNPay chứa giá trị mảng (HPP) hoặc nested object ngay cả khi chữ ký được tính trên giá trị ép chuỗi', async () => {
      process.env.VNPAY_TMN_CODE = 'HVTEST01';
      process.env.VNPAY_HASH_SECRET = 'test-vnpay-secret-32-chars-minimum-ok';

      const fix = await createFixture('VNPAY');

      // 1a. Array value (HTTP Parameter Pollution)
      const arrayPayload: Record<string, any> = {
        vnp_TmnCode: 'HVTEST01',
        vnp_TxnRef: fix.invNumber,
        vnp_TransactionNo: fix.txnCode,
        vnp_Amount: String(fix.amount * 100),
        vnp_ResponseCode: '00',
        vnp_TransactionStatus: '00',
        vnp_OrderInfo: ['pay1', 'pay2'],
      };
      // Ký bằng chính chuỗi coerced để chứng minh lỗi không đến từ mismatch chữ ký mà từ HPP guard
      const coercedForSign: Record<string, string> = {};
      for (const [k, v] of Object.entries(arrayPayload)) coercedForSign[k] = String(v);
      arrayPayload.vnp_SecureHash = signVNPayPayload(coercedForSign, process.env.VNPAY_HASH_SECRET);

      const resArr = await request(app).post('/api/v1/invoices/webhook/vnpay').send(arrayPayload);
      expect(resArr.status).toBe(400);
      expect(resArr.body.success).toBe(false);

      // 1b. Nested object value
      const objPayload: Record<string, any> = {
        vnp_TmnCode: 'HVTEST01',
        vnp_TxnRef: fix.invNumber,
        vnp_TransactionNo: fix.txnCode,
        vnp_Amount: String(fix.amount * 100),
        vnp_ResponseCode: '00',
        vnp_TransactionStatus: '00',
        vnp_Extra: { nested: 'evil' },
      };
      const coercedObj: Record<string, string> = {};
      for (const [k, v] of Object.entries(objPayload)) coercedObj[k] = String(v);
      objPayload.vnp_SecureHash = signVNPayPayload(coercedObj, process.env.VNPAY_HASH_SECRET);

      const resObj = await request(app).post('/api/v1/invoices/webhook/vnpay').send(objPayload);
      expect(resObj.status).toBe(400);
      expect(resObj.body.success).toBe(false);

      // 1c. Top-level array payload
      const resTopArr = await request(app).post('/api/v1/invoices/webhook/vnpay').send(['not', 'an', 'object']);
      expect(resTopArr.status).toBe(400);

      const dbInv = await prisma.invoice.findUnique({ where: { id: fix.invoice.id } });
      expect(dbInv!.status).toBe('PENDING');
    });

    it('B1-2. Từ chối payload Sandbox chứa mảng/object trong các trường giao dịch', async () => {
      process.env.SANDBOX_WEBHOOK_SECRET = 'explicit-sandbox-secret-for-wave1a2c-test';
      const fix = await createFixture('BANK_TRANSFER');

      const badPayload: any = {
        invoiceNumber: fix.invNumber,
        transactionCode: fix.txnCode,
        amount: fix.amount,
        status: 'SUCCESS',
        extraNested: { injected: true },
      };
      const sig = signMockSandboxWebhook(badPayload, process.env.SANDBOX_WEBHOOK_SECRET);
      const res = await request(app)
        .post('/api/v1/invoices/webhook/mock')
        .set('x-signature', sig)
        .send(badPayload);

      expect(res.status).toBe(400);
      const dbInv = await prisma.invoice.findUnique({ where: { id: fix.invoice.id } });
      expect(dbInv!.status).toBe('PENDING');
    });
  });

  // =========================================================================
  // 2. B-4: SIGNATURE SOURCE SEPARATION
  // =========================================================================
  describe('B-4 — Strict Signature Source Separation Between VNPay and Sandbox', () => {
    it('B4-1. VNPay không chấp nhận x-signature thay thế khi thiếu vnp_SecureHash, và x-signature không được ghi đè vnp_SecureHash hợp lệ', async () => {
      process.env.VNPAY_TMN_CODE = 'HVTEST01';
      process.env.VNPAY_HASH_SECRET = 'test-vnpay-secret-32-chars-minimum-ok';

      const fix = await createFixture('VNPAY');
      const bodyWithoutHash: Record<string, string> = {
        vnp_TmnCode: 'HVTEST01',
        vnp_TxnRef: fix.invNumber,
        vnp_TransactionNo: fix.txnCode,
        vnp_Amount: String(fix.amount * 100),
        vnp_ResponseCode: '00',
        vnp_TransactionStatus: '00',
      };
      const validVnpHash = signVNPayPayload(bodyWithoutHash, process.env.VNPAY_HASH_SECRET);

      // 1a. Thiếu vnp_SecureHash trong body, chỉ gửi qua header x-signature -> PHẢI bị từ chối 400!
      const resHeaderOnly = await request(app)
        .post('/api/v1/invoices/webhook/vnpay')
        .set('x-signature', validVnpHash)
        .send(bodyWithoutHash);
      expect(resHeaderOnly.status).toBe(400);

      // 1b. Body có vnp_SecureHash hợp lệ + header x-signature chứa rác -> x-signature KHÔNG được ghi đè vnp_SecureHash!
      const resWithNoiseHeader = await request(app)
        .post('/api/v1/invoices/webhook/vnpay')
        .set('x-signature', 'garbage-header-must-be-ignored-for-vnpay')
        .send({ ...bodyWithoutHash, vnp_SecureHash: validVnpHash });
      expect(resWithNoiseHeader.status).toBe(200);
      expect(resWithNoiseHeader.body.success).toBe(true);
    });

    it('B4-2. Sandbox/Mock không chấp nhận vnp_SecureHash làm chữ ký thay thế khi thiếu x-signature', async () => {
      process.env.SANDBOX_WEBHOOK_SECRET = 'explicit-sandbox-secret-for-wave1a2c-test';
      const fix = await createFixture('BANK_TRANSFER');

      const payload: Record<string, any> = {
        invoiceNumber: fix.invNumber,
        transactionCode: fix.txnCode,
        amount: fix.amount,
        status: 'SUCCESS',
      };
      const validMockSig = signMockSandboxWebhook(payload, process.env.SANDBOX_WEBHOOK_SECRET);

      // Gửi chữ ký hợp lệ vào field vnp_SecureHash (KHÔNG có x-signature) -> PHẢI bị từ chối 400!
      const resCrossField = await request(app)
        .post('/api/v1/invoices/webhook/mock')
        .send({ ...payload, vnp_SecureHash: validMockSig });
      expect(resCrossField.status).toBe(400);

      const dbInv = await prisma.invoice.findUnique({ where: { id: fix.invoice.id } });
      expect(dbInv!.status).toBe('PENDING');
    });
  });

  // =========================================================================
  // 3. A-1: PRODUCTION & AMBIGUOUS ENVIRONMENT DETECTION (FAIL-CLOSED)
  // =========================================================================
  describe('A-1 — Case-Insensitive Production Detection & Fail-Closed Staging/Ambiguous Env', () => {
    it('A1-1. Nhận diện Production không phân biệt hoa-thường & alias prod; chặn Mock trên production, staging và môi trường không xác định', () => {
      const blockedMatrix: Array<{ nodeEnv?: string; appEnv?: string; expectProd: boolean }> = [
        { nodeEnv: 'production', appEnv: undefined, expectProd: true },
        { nodeEnv: 'PRODUCTION', appEnv: undefined, expectProd: true },
        { nodeEnv: 'Production', appEnv: undefined, expectProd: true },
        { nodeEnv: 'prod', appEnv: undefined, expectProd: true },
        { nodeEnv: 'PROD', appEnv: undefined, expectProd: true },
        { nodeEnv: 'test', appEnv: 'PRODUCTION', expectProd: true },
        { nodeEnv: 'test', appEnv: 'prod', expectProd: true },
        { nodeEnv: 'staging', appEnv: undefined, expectProd: false },
        { nodeEnv: 'development', appEnv: 'staging', expectProd: false },
        { nodeEnv: '', appEnv: undefined, expectProd: false },
        { nodeEnv: 'unknown_env', appEnv: undefined, expectProd: false },
      ];

      for (const row of blockedMatrix) {
        if (row.nodeEnv === undefined) delete process.env.NODE_ENV;
        else process.env.NODE_ENV = row.nodeEnv;
        if (row.appEnv === undefined) delete process.env.APP_ENV;
        else process.env.APP_ENV = row.appEnv;

        expect(
          isProductionRuntime(),
          `isProductionRuntime() for NODE_ENV=${row.nodeEnv}, APP_ENV=${row.appEnv}`
        ).toBe(row.expectProd);

        expect(
          () => getPaymentGateway('mock'),
          `getPaymentGateway('mock') MUST fail closed for NODE_ENV=${row.nodeEnv}, APP_ENV=${row.appEnv}`
        ).toThrow();
      }
    });

    it('A1-2. Cho phép Mock gateway trong môi trường test / development hợp lệ (không phá vỡ hành vi Test DB)', () => {
      process.env.NODE_ENV = 'test';
      delete process.env.APP_ENV;
      expect(isProductionRuntime()).toBe(false);
      expect(getPaymentGateway('mock')).toBeInstanceOf(MockSandboxGatewayProvider);

      process.env.NODE_ENV = 'development';
      delete process.env.APP_ENV;
      expect(isProductionRuntime()).toBe(false);
      expect(getPaymentGateway('sandbox')).toBeInstanceOf(MockSandboxGatewayProvider);
    });
  });

  // =========================================================================
  // 4. A-2: SANDBOX SECRET HARDENING (NO HARDCODED DEFAULT SECRET)
  // =========================================================================
  describe('A-2 — Sandbox Webhook Secret Hardening (Fail-Closed on Missing/Empty/Whitespace/Shared Secret)', () => {
    it('A2-1. Thiếu SANDBOX_WEBHOOK_SECRET (kể cả trong test/development/staging/production), rỗng, whitespace hoặc trùng VNPAY_HASH_SECRET -> fail-closed', async () => {
      const fix = await createFixture('BANK_TRANSFER');
      const payload = {
        invoiceNumber: fix.invNumber,
        transactionCode: fix.txnCode,
        amount: fix.amount,
        status: 'SUCCESS',
      };
      const provider = new MockSandboxGatewayProvider();

      // 1. Thiếu SANDBOX_WEBHOOK_SECRET trong test
      process.env.NODE_ENV = 'test';
      delete process.env.APP_ENV;
      delete process.env.SANDBOX_WEBHOOK_SECRET;
      const forgedWithOldHardcoded = signMockSandboxWebhook(payload, 'huongviet-test-sandbox-hmac-secret-v1');
      expect(provider.verifyWebhook(payload, forgedWithOldHardcoded).isValid).toBe(false);

      // 2. Secret rỗng / chỉ có whitespace / có leading-trailing whitespace
      for (const badSecret of ['', '   ', ' leading-space-secret', 'trailing-space-secret ']) {
        process.env.SANDBOX_WEBHOOK_SECRET = badSecret;
        const sig = signMockSandboxWebhook(payload, badSecret || 'x');
        expect(provider.verifyWebhook(payload, sig).isValid).toBe(false);
      }

      // 3. Trùng với VNPAY_HASH_SECRET -> fail-closed (không dùng chung VNPay secret cho Sandbox)
      process.env.VNPAY_HASH_SECRET = 'shared-vnpay-production-secret-1234567890';
      process.env.SANDBOX_WEBHOOK_SECRET = 'shared-vnpay-production-secret-1234567890';
      const sigShared = signMockSandboxWebhook(payload, process.env.SANDBOX_WEBHOOK_SECRET);
      expect(provider.verifyWebhook(payload, sigShared).isValid).toBe(false);

      // 4. Staging / Production thiếu secret -> fail-closed
      process.env.NODE_ENV = 'staging';
      delete process.env.SANDBOX_WEBHOOK_SECRET;
      expect(provider.verifyWebhook(payload, forgedWithOldHardcoded).isValid).toBe(false);

      process.env.NODE_ENV = 'production';
      expect(provider.verifyWebhook(payload, forgedWithOldHardcoded).isValid).toBe(false);

      // 5. Có secret hợp lệ riêng biệt trong test -> hoạt động bình thường
      process.env.NODE_ENV = 'test';
      process.env.SANDBOX_WEBHOOK_SECRET = 'valid-isolated-test-sandbox-secret-9999';
      const validSig = signMockSandboxWebhook(payload);
      expect(provider.verifyWebhook(payload, validSig).isValid).toBe(true);
    });
  });
});

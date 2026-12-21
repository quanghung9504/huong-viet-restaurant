import { describe, it, expect, beforeAll, afterAll, afterEach, vi } from 'vitest';
import request from 'supertest';
import { app } from '../src/app.js';
import { prisma } from '../src/lib/prisma.js';
import { generateToken } from '../src/lib/jwt.js';
import { ROLE_PERMISSIONS } from '../src/lib/permissions.js';
import { invoiceService } from '../src/modules/invoices/invoice.service.js';
import {
  VNPayGatewayProvider,
  signMockSandboxWebhook,
} from '../src/modules/invoices/paymentGateway.js';

describe('WAVE 1A.2A — Payment State & Branch Authorization Hardening (C-2, E-2, E-1)', () => {
  let branchQ1: any;
  let branchQ3: any;
  let tableQ1: any;
  let tableQ3: any;
  let cashierQ1: any;
  let managerQ1: any;
  let superAdminUser: any;
  let customerUser: any;

  const createdSessionIds: string[] = [];

  async function createFixture(opts: {
    branch?: 'Q1' | 'Q3';
    invoiceStatus?: 'PENDING' | 'PAID' | 'REFUNDED' | 'CANCELLED';
    paymentStatus?: 'PENDING' | 'SUCCESS' | 'FAILED' | 'REFUNDED';
    paymentMethod?: 'VNPAY' | 'CASH' | 'BANK_TRANSFER';
    tableStatus?: 'OCCUPIED' | 'AVAILABLE' | 'CLEANING';
    sessionStatus?: 'OPEN' | 'PAYMENT_PENDING' | 'CLOSED';
    finalAmount?: number;
    createPayment?: boolean;
  }) {
    const isQ3 = opts.branch === 'Q3';
    const targetBranch = isQ3 ? branchQ3 : branchQ1;
    const targetTable = isQ3 ? tableQ3 : tableQ1;
    const suffix = `${Date.now()}-${Math.floor(Math.random() * 100000)}`;

    // Ensure table starts at known status before each test
    const initialTableStatus = opts.tableStatus ?? 'OCCUPIED';
    await prisma.restaurantTable.update({
      where: { id: targetTable.id },
      data: { status: initialTableStatus },
    });

    const initialSessionStatus =
      opts.sessionStatus ??
      (opts.invoiceStatus === 'PAID' || opts.invoiceStatus === 'REFUNDED' ? 'CLOSED' : 'OPEN');

    const session = await prisma.serviceSession.create({
      data: {
        branchId: targetBranch.id,
        tableId: targetTable.id,
        openedById: cashierQ1.id,
        sessionToken: `tok-w1a2a-${suffix}`,
        status: initialSessionStatus,
        guestCount: 2,
      },
    });
    createdSessionIds.push(session.id);

    const amount = opts.finalAmount ?? 226000;
    const invNumber = `INV-W1A2A-${suffix}`;
    const txnCode = `TXN-W1A2A-${suffix}`;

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

    return {
      session,
      invoice,
      payment: invoice.payments[0] || null,
      table: targetTable,
      branch: targetBranch,
      invNumber,
      txnCode,
      amount,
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

  beforeAll(async () => {
    // Physical DB Safety Guard — MUST be restaurant_test_db with persistent DB required
    const rows = await prisma.$queryRawUnsafe<
      Array<{ current_database: string; current_user: string; inet_server_port: number }>
    >('SELECT current_database(), current_user, inet_server_port()');
    expect(rows[0]?.current_database).toBe('restaurant_test_db');
    expect(rows[0]?.inet_server_port).toBe(5432);

    branchQ1 = await prisma.branch.findFirst({ where: { code: 'HV-Q1' } });
    branchQ3 = await prisma.branch.findFirst({ where: { code: 'HV-Q3' } });
    expect(branchQ1).toBeTruthy();
    expect(branchQ3).toBeTruthy();

    tableQ1 = await prisma.restaurantTable.findFirst({ where: { branchId: branchQ1.id } });
    tableQ3 = await prisma.restaurantTable.findFirst({ where: { branchId: branchQ3.id } });
    expect(tableQ1).toBeTruthy();
    expect(tableQ3).toBeTruthy();

    cashierQ1 = await prisma.user.findFirst({ where: { email: 'thungan@huongviet.com' } });
    managerQ1 = await prisma.user.findFirst({ where: { role: 'MANAGER', branchId: branchQ1.id } });
    superAdminUser = await prisma.user.findFirst({ where: { role: 'SUPER_ADMIN' } });
    customerUser = await prisma.user.findFirst({ where: { role: 'CUSTOMER' } });
    expect(cashierQ1).toBeTruthy();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    delete (ROLE_PERMISSIONS as any).READ_ONLY_AUDITOR_TEST;
  });

  afterAll(async () => {
    if (createdSessionIds.length > 0) {
      await prisma.serviceSession.deleteMany({
        where: { id: { in: createdSessionIds } },
      });
    }
  });

  // =========================================================================
  // 1. DEF-SEC-01 / C-2: BLOCK FAILED / REFUNDED PAYMENT REVIVAL IN WEBHOOK
  // =========================================================================
  describe('C-2 — Webhook Terminal Payment Guard & Desync Protection', () => {
    it('C2-1. Payment FAILED + webhook HMAC hợp lệ SUCCESS -> từ chối, không đổi Invoice/Payment/Session/Table', async () => {
      const fix = await createFixture({
        invoiceStatus: 'PENDING',
        paymentStatus: 'FAILED',
        paymentMethod: 'BANK_TRANSFER',
        sessionStatus: 'OPEN',
        tableStatus: 'OCCUPIED',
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

      expect(res.status).toBe(400);
      expect(res.body.success).toBe(false);

      await expectUnchanged(fix, {
        invoiceStatus: 'PENDING',
        paymentStatus: 'FAILED',
        sessionStatus: 'OPEN',
        tableStatus: 'OCCUPIED',
        paymentCount: 1,
      });
    });

    it('C2-2. Payment REFUNDED (ngay cả khi Invoice PENDING bị lệch) + webhook HMAC hợp lệ SUCCESS -> từ chối, không đổi DB', async () => {
      const fix = await createFixture({
        invoiceStatus: 'PENDING',
        paymentStatus: 'REFUNDED',
        paymentMethod: 'BANK_TRANSFER',
        sessionStatus: 'OPEN',
        tableStatus: 'OCCUPIED',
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

      expect(res.status).toBe(400);
      expect(res.body.success).toBe(false);

      await expectUnchanged(fix, {
        invoiceStatus: 'PENDING',
        paymentStatus: 'REFUNDED',
        sessionStatus: 'OPEN',
        tableStatus: 'OCCUPIED',
        paymentCount: 1,
      });
    });

    it('C2-3. Invoice PENDING + Payment FAILED + webhook mang transactionCode mới -> không tạo Payment mới thay thế terminal', async () => {
      const fix = await createFixture({
        invoiceStatus: 'PENDING',
        paymentStatus: 'FAILED',
        paymentMethod: 'BANK_TRANSFER',
        sessionStatus: 'OPEN',
        tableStatus: 'OCCUPIED',
      });

      const payload = {
        invoiceNumber: fix.invNumber,
        transactionCode: `TXN-REPLACE-${Date.now()}`,
        amount: fix.amount,
        status: 'SUCCESS',
      };

      const res = await request(app)
        .post('/api/v1/invoices/webhook/mock')
        .set('x-signature', signMockSandboxWebhook(payload))
        .send(payload);

      expect(res.status).toBe(400);
      expect(res.body.success).toBe(false);

      await expectUnchanged(fix, {
        invoiceStatus: 'PENDING',
        paymentStatus: 'FAILED',
        sessionStatus: 'OPEN',
        tableStatus: 'OCCUPIED',
        paymentCount: 1,
      });
    });

    it('C2-4. Payment SUCCESS + đúng transactionCode -> idempotent (200 code 00)', async () => {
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
      expect(res.body.success).toBe(true);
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

    it('C2-5. Payment SUCCESS + transactionCode KHÁC -> từ chối 400, không tạo payment hay sửa DB', async () => {
      const fix = await createFixture({
        invoiceStatus: 'PAID',
        paymentStatus: 'SUCCESS',
        paymentMethod: 'BANK_TRANSFER',
        sessionStatus: 'CLOSED',
        tableStatus: 'CLEANING',
      });

      const payload = {
        invoiceNumber: fix.invNumber,
        transactionCode: `TXN-OTHER-${Date.now()}`,
        amount: fix.amount,
        status: 'SUCCESS',
      };

      const res = await request(app)
        .post('/api/v1/invoices/webhook/mock')
        .set('x-signature', signMockSandboxWebhook(payload))
        .send(payload);

      expect(res.status).toBe(400);
      expect(res.body.success).toBe(false);

      await expectUnchanged(fix, {
        invoiceStatus: 'PAID',
        paymentStatus: 'SUCCESS',
        sessionStatus: 'CLOSED',
        tableStatus: 'CLEANING',
        paymentCount: 1,
      });
    });

    it('C2-6. Invoice và Payment không đồng bộ (Invoice PENDING + Payment SUCCESS, hoặc Invoice PAID + Payment PENDING) -> từ chối an toàn, không tự sửa dữ liệu', async () => {
      // 6a. Invoice PENDING + Payment SUCCESS
      const desyncA = await createFixture({
        invoiceStatus: 'PENDING',
        paymentStatus: 'SUCCESS',
        paymentMethod: 'BANK_TRANSFER',
        sessionStatus: 'OPEN',
        tableStatus: 'OCCUPIED',
      });
      const payloadA = {
        invoiceNumber: desyncA.invNumber,
        transactionCode: desyncA.txnCode,
        amount: desyncA.amount,
        status: 'SUCCESS',
      };
      const resA = await request(app)
        .post('/api/v1/invoices/webhook/mock')
        .set('x-signature', signMockSandboxWebhook(payloadA))
        .send(payloadA);
      expect(resA.status).toBe(400);
      await expectUnchanged(desyncA, {
        invoiceStatus: 'PENDING',
        paymentStatus: 'SUCCESS',
        sessionStatus: 'OPEN',
        tableStatus: 'OCCUPIED',
        paymentCount: 1,
      });

      // 6b. Invoice PAID + Payment PENDING
      const desyncB = await createFixture({
        invoiceStatus: 'PAID',
        paymentStatus: 'PENDING',
        paymentMethod: 'BANK_TRANSFER',
        sessionStatus: 'CLOSED',
        tableStatus: 'CLEANING',
      });
      const payloadB = {
        invoiceNumber: desyncB.invNumber,
        transactionCode: desyncB.txnCode,
        amount: desyncB.amount,
        status: 'SUCCESS',
      };
      const resB = await request(app)
        .post('/api/v1/invoices/webhook/mock')
        .set('x-signature', signMockSandboxWebhook(payloadB))
        .send(payloadB);
      expect(resB.status).toBe(400);
      await expectUnchanged(desyncB, {
        invoiceStatus: 'PAID',
        paymentStatus: 'PENDING',
        sessionStatus: 'CLOSED',
        tableStatus: 'CLEANING',
        paymentCount: 1,
      });
    });

    it('C2-7. Hai webhook đồng thời cho cùng invoice và transactionCode -> chỉ chuyển trạng thái đúng 1 lần', async () => {
      const fix = await createFixture({
        invoiceStatus: 'PENDING',
        paymentStatus: 'PENDING',
        paymentMethod: 'BANK_TRANSFER',
        sessionStatus: 'OPEN',
        tableStatus: 'OCCUPIED',
      });

      const payload = {
        invoiceNumber: fix.invNumber,
        transactionCode: fix.txnCode,
        amount: fix.amount,
        status: 'SUCCESS',
      };
      const sig = signMockSandboxWebhook(payload);

      const [r1, r2] = await Promise.all([
        request(app).post('/api/v1/invoices/webhook/mock').set('x-signature', sig).send(payload),
        request(app).post('/api/v1/invoices/webhook/mock').set('x-signature', sig).send(payload),
      ]);

      expect(r1.status).toBe(200);
      expect(r2.status).toBe(200);
      const msgs = [r1.body.message, r2.body.message];
      expect(msgs.some((m) => m.includes('Idempotent confirmed'))).toBe(true);

      await expectUnchanged(fix, {
        invoiceStatus: 'PAID',
        paymentStatus: 'SUCCESS',
        sessionStatus: 'CLOSED',
        tableStatus: 'CLEANING',
        paymentCount: 1,
      });
    });
  });

  // =========================================================================
  // 2. DEF-SEC-02 / E-2: FAIL-CLOSED BRANCH AUTHORIZATION MATRIX
  // =========================================================================
  describe('E-2 — Reconciliation Fail-Closed Branch Authorization', () => {
    it('E2-0. Service-level fail-closed: reconcilePayment từ chối 403 khi callerBranchId=null (CASHIER/MANAGER) hoặc role ADMIN không tồn tại', async () => {
      const fix = await createFixture({ branch: 'Q1', invoiceStatus: 'PENDING', paymentStatus: 'PENDING' });

      await expect(
        invoiceService.reconcilePayment(fix.txnCode, null, 'CASHIER')
      ).rejects.toThrow(/chi nhánh|không có quyền/i);

      await expect(
        invoiceService.reconcilePayment(fix.txnCode, undefined, 'MANAGER')
      ).rejects.toThrow(/chi nhánh|không có quyền/i);

      await expect(
        invoiceService.reconcilePayment(fix.txnCode, null, 'ADMIN')
      ).rejects.toThrow(/chi nhánh|không có quyền/i);

      await expectUnchanged(fix, {
        invoiceStatus: 'PENDING',
        paymentStatus: 'PENDING',
        sessionStatus: 'OPEN',
        tableStatus: 'OCCUPIED',
      });
    });

    function makeToken(role: string, branchId?: string | null) {
      return generateToken({
        userId: `u-${role.toLowerCase()}-${Date.now()}`,
        email: `${role.toLowerCase()}@huongviet.com`,
        role,
        fullName: `Test ${role}`,
        ...(branchId !== undefined ? { branchId: branchId as any } : {}),
      });
    }

    it('E2-1. CASHIER với branchId=null (kể cả tự gửi branchId trong body/query) -> 403 & DB không đổi', async () => {
      const fix = await createFixture({ branch: 'Q1', invoiceStatus: 'PENDING', paymentStatus: 'PENDING' });
      vi.spyOn(VNPayGatewayProvider.prototype, 'queryTransaction').mockResolvedValue({
        status: 'SUCCESS',
        verified: true,
        transactionCode: fix.txnCode,
        invoiceNumber: fix.invNumber,
        amount: fix.amount,
      });

      const tokenNullBranch = makeToken('CASHIER', null);
      const res = await request(app)
        .post(`/api/v1/invoices/reconcile/${fix.txnCode}?branchId=${branchQ1.id}`)
        .set('Authorization', `Bearer ${tokenNullBranch}`)
        .send({ branchId: branchQ1.id, role: 'SUPER_ADMIN' });

      expect(res.status).toBe(403);
      await expectUnchanged(fix, {
        invoiceStatus: 'PENDING',
        paymentStatus: 'PENDING',
        sessionStatus: 'OPEN',
        tableStatus: 'OCCUPIED',
      });
    });

    it('E2-2. MANAGER với branchId=null -> 403 & DB không đổi', async () => {
      const fix = await createFixture({ branch: 'Q1', invoiceStatus: 'PENDING', paymentStatus: 'PENDING' });
      vi.spyOn(VNPayGatewayProvider.prototype, 'queryTransaction').mockResolvedValue({
        status: 'SUCCESS',
        verified: true,
        transactionCode: fix.txnCode,
        invoiceNumber: fix.invNumber,
        amount: fix.amount,
      });

      const tokenNullBranch = makeToken('MANAGER', null);
      const res = await request(app)
        .post(`/api/v1/invoices/reconcile/${fix.txnCode}`)
        .set('Authorization', `Bearer ${tokenNullBranch}`)
        .send({ branchId: branchQ1.id });

      expect(res.status).toBe(403);
      await expectUnchanged(fix, {
        invoiceStatus: 'PENDING',
        paymentStatus: 'PENDING',
        sessionStatus: 'OPEN',
        tableStatus: 'OCCUPIED',
      });
    });

    it('E2-3. CASHIER HV-Q1 đối soát HV-Q1 -> qua branch auth (200)', async () => {
      const fix = await createFixture({ branch: 'Q1', invoiceStatus: 'PENDING', paymentStatus: 'PENDING' });
      const tokenQ1 = makeToken('CASHIER', branchQ1.id);

      const res = await request(app)
        .post(`/api/v1/invoices/reconcile/${fix.txnCode}`)
        .set('Authorization', `Bearer ${tokenQ1}`);

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.reconciled).toBe(false);
      await expectUnchanged(fix, {
        invoiceStatus: 'PENDING',
        paymentStatus: 'PENDING',
        sessionStatus: 'OPEN',
        tableStatus: 'OCCUPIED',
      });
    });

    it('E2-4. CASHIER HV-Q1 đối soát HV-Q3 -> 403 & DB không đổi', async () => {
      const fix = await createFixture({ branch: 'Q3', invoiceStatus: 'PENDING', paymentStatus: 'PENDING' });
      const tokenQ1 = makeToken('CASHIER', branchQ1.id);

      const res = await request(app)
        .post(`/api/v1/invoices/reconcile/${fix.txnCode}`)
        .set('Authorization', `Bearer ${tokenQ1}`);

      expect(res.status).toBe(403);
      await expectUnchanged(fix, {
        invoiceStatus: 'PENDING',
        paymentStatus: 'PENDING',
        sessionStatus: 'OPEN',
        tableStatus: 'OCCUPIED',
      });
    });

    it('E2-5. MANAGER HV-Q1 đối soát HV-Q3 -> 403 & DB không đổi', async () => {
      const fix = await createFixture({ branch: 'Q3', invoiceStatus: 'PENDING', paymentStatus: 'PENDING' });
      const tokenManagerQ1 = makeToken('MANAGER', branchQ1.id);

      const res = await request(app)
        .post(`/api/v1/invoices/reconcile/${fix.txnCode}`)
        .set('Authorization', `Bearer ${tokenManagerQ1}`);

      expect(res.status).toBe(403);
      await expectUnchanged(fix, {
        invoiceStatus: 'PENDING',
        paymentStatus: 'PENDING',
        sessionStatus: 'OPEN',
        tableStatus: 'OCCUPIED',
      });
    });

    it('E2-6. SUPER_ADMIN đối soát được cả HV-Q1 và HV-Q3', async () => {
      const fixQ1 = await createFixture({ branch: 'Q1', invoiceStatus: 'PENDING', paymentStatus: 'PENDING' });
      const fixQ3 = await createFixture({ branch: 'Q3', invoiceStatus: 'PENDING', paymentStatus: 'PENDING' });
      const superToken = makeToken('SUPER_ADMIN', null);

      const resQ1 = await request(app)
        .post(`/api/v1/invoices/reconcile/${fixQ1.txnCode}`)
        .set('Authorization', `Bearer ${superToken}`);
      expect(resQ1.status).toBe(200);

      const resQ3 = await request(app)
        .post(`/api/v1/invoices/reconcile/${fixQ3.txnCode}`)
        .set('Authorization', `Bearer ${superToken}`);
      expect(resQ3.status).toBe(200);
    });

    it('E2-7. CUSTOMER không được truy cập đối soát giao dịch của người khác (403) & DB không đổi', async () => {
      const fix = await createFixture({ branch: 'Q1', invoiceStatus: 'PENDING', paymentStatus: 'PENDING' });
      const customerToken = makeToken('CUSTOMER', null);

      const resPost = await request(app)
        .post(`/api/v1/invoices/reconcile/${fix.txnCode}`)
        .set('Authorization', `Bearer ${customerToken}`);
      expect(resPost.status).toBe(403);

      const resGet = await request(app)
        .get(`/api/v1/invoices/reconcile/${fix.txnCode}`)
        .set('Authorization', `Bearer ${customerToken}`);
      expect(resGet.status).toBe(403);

      await expectUnchanged(fix, {
        invoiceStatus: 'PENDING',
        paymentStatus: 'PENDING',
        sessionStatus: 'OPEN',
        tableStatus: 'OCCUPIED',
      });
    });
  });

  // =========================================================================
  // 3. DEF-SEC-02 / E-1: POST RECONCILE, NO SIDE-EFFECT GET & PERMISSION
  // =========================================================================
  describe('E-1 — POST Reconcile Endpoint, Read-Only GET & payments.reconcile Permission', () => {
    it('E1-1. GET /reconcile/:transactionCode KHÔNG ĐƯỢC gây bất kỳ side effect nào (kể cả khi gateway trả verified SUCCESS)', async () => {
      const fix = await createFixture({ branch: 'Q1', invoiceStatus: 'PENDING', paymentStatus: 'PENDING' });
      const querySpy = vi.spyOn(VNPayGatewayProvider.prototype, 'queryTransaction').mockResolvedValue({
        status: 'SUCCESS',
        verified: true,
        transactionCode: fix.txnCode,
        invoiceNumber: fix.invNumber,
        amount: fix.amount,
      });

      const cashierToken = generateToken({
        userId: cashierQ1.id,
        email: cashierQ1.email,
        role: 'CASHIER',
        branchId: branchQ1.id,
      });

      const res = await request(app)
        .get(`/api/v1/invoices/reconcile/${fix.txnCode}`)
        .set('Authorization', `Bearer ${cashierToken}`);

      // GET chỉ đọc trạng thái hiện tại hoặc bị chặn (405/404), tuyệt đối KHÔNG gọi queryTransaction hay đổi DB
      expect(querySpy).not.toHaveBeenCalled();
      if (res.status === 200) {
        expect(res.body.data.reconciled).toBe(false);
        expect(res.body.data.status).toBe('PENDING');
      }

      await expectUnchanged(fix, {
        invoiceStatus: 'PENDING',
        paymentStatus: 'PENDING',
        sessionStatus: 'OPEN',
        tableStatus: 'OCCUPIED',
      });
    });

    it('E1-2. Tài khoản chỉ có payments.read (không có payments.reconcile) gọi POST reconcile -> 403 & DB không đổi', async () => {
      const fix = await createFixture({ branch: 'Q1', invoiceStatus: 'PENDING', paymentStatus: 'PENDING' });
      (ROLE_PERMISSIONS as any).READ_ONLY_AUDITOR_TEST = ['payments.read'];

      const readOnlyToken = generateToken({
        userId: 'auditor-readonly-1',
        email: 'auditor@huongviet.com',
        role: 'READ_ONLY_AUDITOR_TEST',
        branchId: branchQ1.id,
      });

      const res = await request(app)
        .post(`/api/v1/invoices/reconcile/${fix.txnCode}`)
        .set('Authorization', `Bearer ${readOnlyToken}`);

      expect(res.status).toBe(403);
      expect(res.body.message).toContain('payments.reconcile');

      await expectUnchanged(fix, {
        invoiceStatus: 'PENDING',
        paymentStatus: 'PENDING',
        sessionStatus: 'OPEN',
        tableStatus: 'OCCUPIED',
      });
    });

    it('E1-3. Tài khoản không có payments.reconcile (WAITER, CHEF, RECEPTIONIST, INVENTORY_MANAGER) -> 403', async () => {
      const fix = await createFixture({ branch: 'Q1', invoiceStatus: 'PENDING', paymentStatus: 'PENDING' });
      for (const role of ['WAITER', 'CHEF', 'RECEPTIONIST', 'INVENTORY_MANAGER']) {
        const tok = generateToken({
          userId: `u-${role}`,
          email: `${role.toLowerCase()}@huongviet.com`,
          role,
          branchId: branchQ1.id,
        });
        const res = await request(app)
          .post(`/api/v1/invoices/reconcile/${fix.txnCode}`)
          .set('Authorization', `Bearer ${tok}`);
        expect(res.status).toBe(403);
      }

      await expectUnchanged(fix, {
        invoiceStatus: 'PENDING',
        paymentStatus: 'PENDING',
        sessionStatus: 'OPEN',
        tableStatus: 'OCCUPIED',
      });
    });

    it('E1-4. Request thiếu transactionCode (rỗng hoặc whitespace) -> 400 hoặc 404', async () => {
      const cashierToken = generateToken({
        userId: cashierQ1.id,
        email: cashierQ1.email,
        role: 'CASHIER',
        branchId: branchQ1.id,
      });

      const resMissing = await request(app)
        .post('/api/v1/invoices/reconcile/')
        .set('Authorization', `Bearer ${cashierToken}`);
      expect([400, 404]).toContain(resMissing.status);

      const resBlank = await request(app)
        .post('/api/v1/invoices/reconcile/%20%20%20')
        .set('Authorization', `Bearer ${cashierToken}`);
      expect(resBlank.status).toBe(400);
    });

    it('E1-5. POST reconcile UNSUPPORTED và verified:false -> giữ nguyên PENDING', async () => {
      const fix = await createFixture({ branch: 'Q1', invoiceStatus: 'PENDING', paymentStatus: 'PENDING' });
      const cashierToken = generateToken({
        userId: cashierQ1.id,
        email: cashierQ1.email,
        role: 'CASHIER',
        branchId: branchQ1.id,
      });

      // UNSUPPORTED (default VNPayGatewayProvider.queryTransaction)
      const resUnsupported = await request(app)
        .post(`/api/v1/invoices/reconcile/${fix.txnCode}`)
        .set('Authorization', `Bearer ${cashierToken}`);
      expect(resUnsupported.status).toBe(200);
      expect(resUnsupported.body.data.reconciled).toBe(false);

      // verified: false dù status='SUCCESS'
      vi.spyOn(VNPayGatewayProvider.prototype, 'queryTransaction').mockResolvedValueOnce({
        status: 'SUCCESS',
        verified: false,
        transactionCode: fix.txnCode,
        invoiceNumber: fix.invNumber,
        amount: fix.amount,
      });
      const resUnverified = await request(app)
        .post(`/api/v1/invoices/reconcile/${fix.txnCode}`)
        .set('Authorization', `Bearer ${cashierToken}`);
      expect(resUnverified.status).toBe(200);
      expect(resUnverified.body.data.reconciled).toBe(false);

      await expectUnchanged(fix, {
        invoiceStatus: 'PENDING',
        paymentStatus: 'PENDING',
        sessionStatus: 'OPEN',
        tableStatus: 'OCCUPIED',
      });
    });

    it('E1-6. POST reconcile hợp lệ (đủ payments.reconcile + đúng branch + verified:true) -> chốt PAID/SUCCESS/CLOSED/CLEANING nguyên tử', async () => {
      const fix = await createFixture({ branch: 'Q1', invoiceStatus: 'PENDING', paymentStatus: 'PENDING' });
      vi.spyOn(VNPayGatewayProvider.prototype, 'queryTransaction').mockResolvedValue({
        status: 'SUCCESS',
        verified: true,
        transactionCode: fix.txnCode,
        invoiceNumber: fix.invNumber,
        amount: fix.amount,
      });

      const cashierToken = generateToken({
        userId: cashierQ1.id,
        email: cashierQ1.email,
        role: 'CASHIER',
        branchId: branchQ1.id,
      });

      const res = await request(app)
        .post(`/api/v1/invoices/reconcile/${fix.txnCode}`)
        .set('Authorization', `Bearer ${cashierToken}`);

      expect(res.status).toBe(200);
      expect(res.body.data.reconciled).toBe(true);
      expect(res.body.data.status).toBe('SUCCESS');

      await expectUnchanged(fix, {
        invoiceStatus: 'PAID',
        paymentStatus: 'SUCCESS',
        sessionStatus: 'CLOSED',
        tableStatus: 'CLEANING',
        paymentCount: 1,
      });
    });
  });
});

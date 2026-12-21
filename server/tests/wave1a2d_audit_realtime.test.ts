import { describe, it, expect, beforeAll, afterAll, afterEach, vi } from 'vitest';
import request from 'supertest';
import { app } from '../src/app.js';
import { prisma } from '../src/lib/prisma.js';
import { generateToken } from '../src/lib/jwt.js';
import { realtimeEvents } from '../src/realtime/socket.js';
import {
  VNPayGatewayProvider,
  signMockSandboxWebhook,
} from '../src/modules/invoices/paymentGateway.js';

describe('WAVE 1A.2D — Payment AuditLog Atomicity, Order/KDS Preservation & Branch-Scoped Realtime (D-1, D-2, D-3)', () => {
  let branchQ1: any;
  let branchQ3: any;
  let tableQ1A: any;
  let tableQ1B: any;
  let cashierQ1: any;
  let cashierTokenQ1: string;
  let menuItem: any;

  const createdSessionIds: string[] = [];
  const createdAuditIds: string[] = [];

  async function createFixture(opts: {
    paymentMethod?: 'VNPAY' | 'BANK_TRANSFER';
    withPendingOrder?: boolean;
  } = {}) {
    const suffix = `${Date.now()}-${Math.floor(Math.random() * 1000000)}`;
    const method = opts.paymentMethod ?? 'BANK_TRANSFER';

    await prisma.restaurantTable.update({
      where: { id: tableQ1A.id },
      data: { status: 'OCCUPIED' },
    });

    const session = await prisma.serviceSession.create({
      data: {
        branchId: branchQ1.id,
        tableId: tableQ1A.id,
        openedById: cashierQ1.id,
        sessionToken: `tok-w1a2d-${suffix}`,
        status: 'OPEN',
        guestCount: 2,
      },
    });
    createdSessionIds.push(session.id);

    let createdOrder: any = null;
    if (opts.withPendingOrder && menuItem) {
      createdOrder = await prisma.order.create({
        data: {
          sessionId: session.id,
          orderNumber: `ORD-W1A2D-${suffix}`,
          status: 'IN_PROGRESS',
          createdById: cashierQ1.id,
          totalEstimatedAmount: 150000,
          orderItems: {
            create: {
              menuItemId: menuItem.id,
              itemName: menuItem.name,
              itemPrice: 150000,
              quantity: 1,
              status: 'COOKING',
            },
          },
        },
        include: { orderItems: true },
      });
    }

    const amount = 169500;
    const invNumber = `INV-W1A2D-${suffix}`;
    const txnCode = `TXN-W1A2D-${suffix}`;

    const invoice = await prisma.invoice.create({
      data: {
        sessionId: session.id,
        invoiceNumber: invNumber,
        subtotal: 150000,
        taxAmount: 12000,
        serviceFeeAmount: 7500,
        discountAmount: 0,
        depositDeducted: 0,
        finalAmount: amount,
        status: 'PENDING',
        paymentMethod: method,
        payments: {
          create: {
            transactionCode: txnCode,
            amount,
            paymentMethod: method,
            status: 'PENDING',
          },
        },
      },
      include: { payments: true },
    });

    return {
      session,
      invoice,
      payment: invoice.payments[0],
      order: createdOrder,
      invNumber,
      txnCode,
      amount,
    };
  }

  beforeAll(async () => {
    const rows = await prisma.$queryRawUnsafe<
      Array<{ current_database: string; current_user: string; inet_server_port: number }>
    >('SELECT current_database(), current_user, inet_server_port()');
    expect(rows[0]?.current_database).toBe('restaurant_test_db');
    expect(rows[0]?.inet_server_port).toBe(5432);

    branchQ1 = await prisma.branch.findFirst({ where: { code: 'HV-Q1' } });
    branchQ3 = await prisma.branch.findFirst({ where: { code: 'HV-Q3' } });
    const tablesQ1 = await prisma.restaurantTable.findMany({
      where: { branchId: branchQ1.id },
      take: 2,
    });
    tableQ1A = tablesQ1[0];
    tableQ1B = tablesQ1[1] || tablesQ1[0];
    cashierQ1 = await prisma.user.findFirst({ where: { email: 'thungan@huongviet.com' } });
    menuItem = await prisma.menuItem.findFirst();

    expect(branchQ1 && branchQ3 && tableQ1A && cashierQ1).toBeTruthy();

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
  });

  afterAll(async () => {
    if (createdAuditIds.length > 0) {
      await prisma.auditLog.deleteMany({ where: { id: { in: createdAuditIds } } });
    }
    if (createdSessionIds.length > 0) {
      await prisma.serviceSession.deleteMany({
        where: { id: { in: createdSessionIds } },
      });
    }
  });

  // =========================================================================
  // 1. D-1: WEBHOOK AUDIT EVIDENCE, NO DUPLICATE ON IDEMPOTENT, KDS UNTOUCHED
  // =========================================================================
  describe('D-1 — Webhook Audit Evidence & Order/KDS Preservation', () => {
    it('D1-1. Webhook SUCCESS ghi AuditLog với actor hệ thống, không đụng Order/OrderItem KDS, và retry idempotent không tạo AuditLog trùng', async () => {
      const fix = await createFixture({ paymentMethod: 'BANK_TRANSFER', withPendingOrder: true });
      const payload = {
        invoiceNumber: fix.invNumber,
        transactionCode: fix.txnCode,
        amount: fix.amount,
        status: 'SUCCESS',
      };
      const sig = signMockSandboxWebhook(payload);

      // Lần 1: chốt thanh toán thành công
      const res1 = await request(app)
        .post('/api/v1/invoices/webhook/mock')
        .set('x-signature', sig)
        .send(payload);
      expect(res1.status).toBe(200);
      expect(res1.body.code).toBe('00');

      // Kiểm tra AuditLog ghi nhận cho giao dịch thành công với actor hệ thống (không giả mạo user)
      const auditsAfter1 = await prisma.auditLog.findMany({
        where: { entity: 'Payment', entityId: fix.payment.id, action: 'WEBHOOK_PAYMENT_SUCCESS' },
      });
      expect(auditsAfter1.length).toBe(1);
      createdAuditIds.push(auditsAfter1[0].id);
      expect(auditsAfter1[0].userId).toBeNull();
      expect(auditsAfter1[0].userEmail).toContain('system:webhook:');
      const vals = auditsAfter1[0].newValues as any;
      expect(vals.transactionCode).toBe(fix.txnCode);
      expect(vals.invoiceNumber).toBe(fix.invNumber);
      expect(vals.branchId).toBe(branchQ1.id);
      expect(vals.amount).toBe(fix.amount);
      expect(vals.pendingKitchenItemCount).toBe(1);

      // Quy tắc Order/KDS: Tuyệt đối KHÔNG tự động chuyển Order -> SERVED hay OrderItem -> SERVED
      if (fix.order) {
        const dbOrder = await prisma.order.findUnique({
          where: { id: fix.order.id },
          include: { orderItems: true },
        });
        expect(dbOrder!.status).toBe('IN_PROGRESS');
        expect(dbOrder!.orderItems[0].status).toBe('COOKING');
      }

      // Lần 2 (Duplicate idempotent): KHÔNG tạo thêm AuditLog trùng
      const res2 = await request(app)
        .post('/api/v1/invoices/webhook/mock')
        .set('x-signature', sig)
        .send(payload);
      expect(res2.status).toBe(200);
      expect(res2.body.message).toContain('Idempotent confirmed');

      const auditsAfter2 = await prisma.auditLog.findMany({
        where: { entity: 'Payment', entityId: fix.payment.id, action: 'WEBHOOK_PAYMENT_SUCCESS' },
      });
      expect(auditsAfter2.length).toBe(1);
    });
  });

  // =========================================================================
  // 2. D-2: AUDITLOG ATOMICITY (ROLLBACK IF AUDITLOG FAILS + USER ACTOR)
  // =========================================================================
  describe('D-2 — AuditLog Atomicity & Actor Attribution', () => {
    it('D2-1. Reconcile SUCCESS ghi AuditLog trong cùng transaction kèm userId/userEmail của người thực hiện, và giữ nguyên Order/KDS', async () => {
      const fix = await createFixture({ paymentMethod: 'VNPAY', withPendingOrder: true });
      vi.spyOn(VNPayGatewayProvider.prototype, 'queryTransaction').mockResolvedValueOnce({
        status: 'SUCCESS',
        verified: true,
        transactionCode: fix.txnCode,
        invoiceNumber: fix.invNumber,
        amount: fix.amount,
      });

      const res = await request(app)
        .post(`/api/v1/invoices/reconcile/${fix.txnCode}`)
        .set('Authorization', `Bearer ${cashierTokenQ1}`);
      expect(res.status).toBe(200);
      expect(res.body.data.reconciled).toBe(true);

      const audits = await prisma.auditLog.findMany({
        where: { entity: 'Payment', entityId: fix.payment.id, action: 'RECONCILE_PAYMENT_SUCCESS' },
      });
      expect(audits.length).toBe(1);
      createdAuditIds.push(audits[0].id);
      expect(audits[0].userId).toBe(cashierQ1.id);
      expect(audits[0].userEmail).toBe(cashierQ1.email);
      expect((audits[0].newValues as any).branchId).toBe(branchQ1.id);

      if (fix.order) {
        const dbOrder = await prisma.order.findUnique({
          where: { id: fix.order.id },
          include: { orderItems: true },
        });
        expect(dbOrder!.status).toBe('IN_PROGRESS');
        expect(dbOrder!.orderItems[0].status).toBe('COOKING');
      }
    });

    it('D2-2. Nếu ghi AuditLog thất bại trong transaction reconcile -> ROLLBACK toàn bộ Payment/Invoice/Session/Table và KHÔNG phát realtime event', async () => {
      const fix = await createFixture({ paymentMethod: 'VNPAY' });
      vi.spyOn(VNPayGatewayProvider.prototype, 'queryTransaction').mockResolvedValueOnce({
        status: 'SUCCESS',
        verified: true,
        transactionCode: fix.txnCode,
        invoiceNumber: fix.invNumber,
        amount: fix.amount,
      });

      const notifySpy = vi.spyOn(realtimeEvents, 'notifyPaymentCompleted');

      // Mô phỏng tx.auditLog.create thất bại ngay bên trong prisma.$transaction
      const origTx = prisma.$transaction.bind(prisma);
      vi.spyOn(prisma, '$transaction').mockImplementationOnce(async (cb: any, ...rest: any[]) => {
        if (typeof cb === 'function') {
          return origTx(async (tx: any) => {
            const wrappedTx = new Proxy(tx, {
              get(target, prop) {
                if (prop === 'auditLog') {
                  return {
                    ...target.auditLog,
                    create: async () => {
                      throw new Error('Simulated AuditLog write failure');
                    },
                  };
                }
                return target[prop];
              },
            });
            return cb(wrappedTx);
          }, ...rest);
        }
        return origTx(cb, ...rest);
      });

      const res = await request(app)
        .post(`/api/v1/invoices/reconcile/${fix.txnCode}`)
        .set('Authorization', `Bearer ${cashierTokenQ1}`);

      expect(res.status).toBe(500);
      expect(notifySpy).not.toHaveBeenCalled();

      // Toàn bộ trạng thái tài chính phải được ROLLBACK nguyên vẹn
      const dbInv = await prisma.invoice.findUnique({
        where: { id: fix.invoice.id },
        include: { payments: true, session: { include: { table: true } } },
      });
      expect(dbInv!.status).toBe('PENDING');
      expect(dbInv!.payments[0].status).toBe('PENDING');
      expect(dbInv!.session.status).toBe('OPEN');
      expect(dbInv!.session.table.status).toBe('OCCUPIED');
    });
  });

  // =========================================================================
  // 3. D-3: LOCKED TABLE READ & AFTER-COMMIT BRANCH-SCOPED REALTIME
  // =========================================================================
  describe('D-3 — Locked ServiceSession/Table Read & Branch-Scoped After-Commit Realtime', () => {
    it('D3-1. Reconcile đọc tableId sau khóa (nếu bàn chuyển trước lock thì cập nhật đúng bàn mới), phát notifyPaymentCompleted kèm branchId sau commit, và không phát lặp khi idempotent', async () => {
      const fix = await createFixture({ paymentMethod: 'VNPAY' });
      const notifySpy = vi.spyOn(realtimeEvents, 'notifyPaymentCompleted');

      if (tableQ1B.id !== tableQ1A.id) {
        await prisma.restaurantTable.update({
          where: { id: tableQ1B.id },
          data: { status: 'OCCUPIED' },
        });
      }

      vi.spyOn(VNPayGatewayProvider.prototype, 'queryTransaction').mockImplementationOnce(async () => {
        // Giả lập bàn của phiên bị chuyển sang tableQ1B trước khi vào transaction FOR UPDATE
        if (tableQ1B.id !== tableQ1A.id) {
          await prisma.serviceSession.update({
            where: { id: fix.session.id },
            data: { tableId: tableQ1B.id },
          });
        }
        return {
          status: 'SUCCESS',
          verified: true,
          transactionCode: fix.txnCode,
          invoiceNumber: fix.invNumber,
          amount: fix.amount,
        };
      });

      // Lần 1: Reconcile thành công -> phát đúng 1 event có branchId & tableId mới
      const res1 = await request(app)
        .post(`/api/v1/invoices/reconcile/${fix.txnCode}`)
        .set('Authorization', `Bearer ${cashierTokenQ1}`);
      expect(res1.status).toBe(200);
      expect(res1.body.data.reconciled).toBe(true);
      expect(notifySpy).toHaveBeenCalledTimes(1);
      const emitted = notifySpy.mock.calls[0][0] as any;
      expect(emitted.branchId).toBe(branchQ1.id);
      expect(emitted.tableId).toBe(tableQ1B.id);

      if (tableQ1B.id !== tableQ1A.id) {
        const dbTableB = await prisma.restaurantTable.findUnique({ where: { id: tableQ1B.id } });
        const dbTableA = await prisma.restaurantTable.findUnique({ where: { id: tableQ1A.id } });
        expect(dbTableB!.status).toBe('CLEANING');
        expect(dbTableA!.status).toBe('OCCUPIED'); // Bàn cũ không bị đổi nhầm!
      }

      // Lần 2: Reconcile idempotent -> KHÔNG phát trùng event
      const res2 = await request(app)
        .post(`/api/v1/invoices/reconcile/${fix.txnCode}`)
        .set('Authorization', `Bearer ${cashierTokenQ1}`);
      expect(res2.status).toBe(200);
      expect(notifySpy).toHaveBeenCalledTimes(1);
    });

    it('D3-2. Sai branch bị từ chối 403 -> KHÔNG phát notifyPaymentCompleted', async () => {
      const fix = await createFixture({ paymentMethod: 'VNPAY' });
      const notifySpy = vi.spyOn(realtimeEvents, 'notifyPaymentCompleted');
      const cashierTokenQ3 = generateToken({
        userId: 'cashier-q3-test',
        email: 'cashier_q3@huongviet.com',
        role: 'CASHIER',
        branchId: branchQ3.id,
      });

      const res = await request(app)
        .post(`/api/v1/invoices/reconcile/${fix.txnCode}`)
        .set('Authorization', `Bearer ${cashierTokenQ3}`);
      expect(res.status).toBe(403);
      expect(notifySpy).not.toHaveBeenCalled();
    });
  });
});

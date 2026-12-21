import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import { app } from '../src/app.js';
import { prisma, isTestEnvironment, getEffectiveDatabaseUrl } from '../src/lib/prisma.js';

describe('QR Guest Ordering via sessionToken (No Login Required)', () => {
  let tableId = '';
  let tableCode = '';
  let branchId = '';
  let menuItemId = '';
  let sessionId = '';
  let validSessionToken = '';
  let previousTableStatus: any = 'AVAILABLE';

  beforeAll(async () => {
    expect(isTestEnvironment()).toBe(true);
    expect(getEffectiveDatabaseUrl()).toContain('restaurant_test_db');

    const tbl = await prisma.restaurantTable.findFirst({
      where: { isActive: true, status: { in: ['AVAILABLE', 'CLEANING'] } },
      orderBy: { code: 'asc' },
    });
    if (!tbl) throw new Error('Không tìm thấy bàn trống để kiểm thử QR');

    tableId = tbl.id;
    tableCode = tbl.code;
    branchId = tbl.branchId;
    previousTableStatus = tbl.status;

    const waiter = await prisma.user.findFirst({
      where: { branchId, isActive: true },
    });
    if (!waiter) throw new Error('Không tìm thấy user mẫu');

    const menuItem = await prisma.menuItem.findFirst({
      where: { status: 'AVAILABLE' },
    });
    if (!menuItem) throw new Error('Không tìm thấy món ăn AVAILABLE để kiểm thử');
    menuItemId = menuItem.id;

    validSessionToken = `qr-test-token-${Date.now()}`;
    const createdSession = await prisma.serviceSession.create({
      data: {
        branchId,
        tableId,
        openedById: waiter.id,
        sessionToken: validSessionToken,
        guestCount: 2,
        status: 'OPEN',
      },
    });
    sessionId = createdSession.id;

    await prisma.restaurantTable.update({
      where: { id: tableId },
      data: { status: 'OCCUPIED' },
    });
  });

  afterAll(async () => {
    if (sessionId) {
      const orders = await prisma.order.findMany({ where: { sessionId }, select: { id: true } });
      const orderIds = orders.map((o) => o.id);
      if (orderIds.length > 0) {
        await prisma.orderItem.deleteMany({ where: { orderId: { in: orderIds } } });
        await prisma.order.deleteMany({ where: { id: { in: orderIds } } });
      }
      await prisma.invoice.deleteMany({ where: { sessionId } });
      await prisma.serviceSession.deleteMany({ where: { id: sessionId } });
    }
    if (tableId) {
      await prisma.restaurantTable.update({
        where: { id: tableId },
        data: { status: previousTableStatus },
      });
    }
  });

  it('1. Khách không có token và chưa đăng nhập bị từ chối 401 khi xem phiên bàn & tạo đơn', async () => {
    const rSess = await request(app).get(`/api/v1/sessions/table/${tableCode}`);
    expect(rSess.status).toBe(401);

    const rOrd = await request(app)
      .post('/api/v1/orders')
      .send({ sessionId, items: [{ menuItemId, quantity: 1 }] });
    expect(rOrd.status).toBe(401);
  });

  it('2. Khách gửi sai sessionToken bị từ chối 403 Forbidden', async () => {
    const wrong = 'wrong-qr-token-000';
    const rSess = await request(app)
      .get(`/api/v1/sessions/table/${tableCode}?token=${wrong}&branchId=${branchId}`);
    expect(rSess.status).toBe(403);

    const rOrd = await request(app)
      .post('/api/v1/orders')
      .set('x-session-token', wrong)
      .send({ sessionId, items: [{ menuItemId, quantity: 1 }] });
    expect(rOrd.status).toBe(403);
  });

  it('3. Khách quét đúng QR kèm sessionToken mở được phiên bàn, gọi món & gửi yêu cầu thanh toán không cần đăng nhập', async () => {
    const rSess = await request(app)
      .get(`/api/v1/sessions/table/${tableCode}?token=${encodeURIComponent(validSessionToken)}&branchId=${branchId}`);
    expect(rSess.status).toBe(200);
    expect(rSess.body.success).toBe(true);
    expect(rSess.body.data.id).toBe(sessionId);
    expect(rSess.body.data.sessionToken).toBe(validSessionToken);

    const rOrd = await request(app)
      .post('/api/v1/orders')
      .set('x-session-token', validSessionToken)
      .send({
        sessionId,
        items: [{ menuItemId, quantity: 2, notes: 'Quét QR không cần đăng nhập' }],
      });
    expect(rOrd.status).toBe(201);
    expect(rOrd.body.success).toBe(true);
    expect(rOrd.body.data.sessionId).toBe(sessionId);
    expect(rOrd.body.data.orderItems[0].quantity).toBe(2);

    const rGetOrders = await request(app)
      .get(`/api/v1/orders/session/${sessionId}`)
      .set('x-session-token', validSessionToken);
    expect(rGetOrders.status).toBe(200);
    expect(rGetOrders.body.data.length).toBeGreaterThanOrEqual(1);

    const rPayReq = await request(app)
      .post(`/api/v1/sessions/${sessionId}/request-payment`)
      .set('x-session-token', validSessionToken)
      .send({ sessionToken: validSessionToken });
    expect(rPayReq.status).toBe(200);
    expect(rPayReq.body.success).toBe(true);
    expect(rPayReq.body.session.status).toBe('PAYMENT_PENDING');
  });
});

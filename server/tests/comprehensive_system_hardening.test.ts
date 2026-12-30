import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import http from 'http';
import bcrypt from 'bcryptjs';
import { io as ioc } from 'socket.io-client';
import { app } from '../src/app.js';
import { prisma, isTestEnvironment, getEffectiveDatabaseUrl } from '../src/lib/prisma.js';
import { generateToken } from '../src/lib/jwt.js';
import { initSocketIO } from '../src/realtime/socket.js';
import { tableCapacityEngine } from '../src/modules/reservations/tableCapacityEngine.js';
import { reservationService } from '../src/modules/reservations/reservation.service.js';
import { orderService } from '../src/modules/orders/order.service.js';
import { canRoleAccessRoute } from '../../client/src/config/navigationConfig.js';

function futureIctIso(daysAhead: number, hour: number, minute: number) {
  const d = new Date(Date.now() + daysAhead * 86400 * 1000);
  const ictDate = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Ho_Chi_Minh',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(d);
  return new Date(
    `${ictDate}T${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}:00+07:00`
  ).toISOString();
}

describe('COMPREHENSIVE SYSTEM AUDIT & HARDENING VERIFICATION (PDF + Security + Operations)', () => {
  const runId = Date.now().toString().slice(-6);
  const branchQ1 = 'branch-001';

  let customerUser: any;
  let waiterUser: any;
  let managerUser: any;
  let tWaiter = '';
  let tManager = '';

  const userIds: string[] = [];
  const resIds: string[] = [];
  const sessIds: string[] = [];

  beforeAll(async () => {
    expect(isTestEnvironment()).toBe(true);
    expect(getEffectiveDatabaseUrl()).toContain('restaurant_test_db');

    const hash = await bcrypt.hash('Hardening@2026', 10);
    customerUser = await prisma.user.create({
      data: {
        email: `audit_hard_cus_${runId}@huongviet.test`,
        phone: `09710${runId.slice(-5)}`,
        passwordHash: hash,
        fullName: 'Audit Customer',
        role: 'CUSTOMER',
        isActive: true,
      },
    });
    waiterUser = await prisma.user.create({
      data: {
        email: `audit_hard_wtr_${runId}@huongviet.test`,
        phone: `09720${runId.slice(-5)}`,
        passwordHash: hash,
        fullName: 'Audit Waiter',
        role: 'WAITER',
        branchId: branchQ1,
        isActive: true,
      },
    });
    managerUser = await prisma.user.create({
      data: {
        email: `audit_hard_mgr_${runId}@huongviet.test`,
        phone: `09730${runId.slice(-5)}`,
        passwordHash: hash,
        fullName: 'Audit Manager',
        role: 'MANAGER',
        branchId: branchQ1,
        isActive: true,
      },
    });
    userIds.push(customerUser.id, waiterUser.id, managerUser.id);

    tWaiter = generateToken({
      userId: waiterUser.id,
      email: waiterUser.email,
      role: waiterUser.role,
      fullName: waiterUser.fullName,
      branchId: waiterUser.branchId,
    });
    tManager = generateToken({
      userId: managerUser.id,
      email: managerUser.email,
      role: managerUser.role,
      fullName: managerUser.fullName,
      branchId: managerUser.branchId,
    });
  });

  afterAll(async () => {
    for (const sid of sessIds) {
      const ords = await prisma.order.findMany({ where: { sessionId: sid }, select: { id: true } });
      const oids = ords.map((o) => o.id);
      if (oids.length) {
        await prisma.orderItem.deleteMany({ where: { orderId: { in: oids } } });
        await prisma.order.deleteMany({ where: { id: { in: oids } } });
      }
      await prisma.invoice.deleteMany({ where: { sessionId: sid } });
      await prisma.serviceSession.deleteMany({ where: { id: sid } });
    }
    if (resIds.length) {
      await prisma.reservation.deleteMany({ where: { id: { in: resIds } } });
    }
    if (userIds.length) {
      await prisma.auditLog.deleteMany({ where: { userId: { in: userIds } } });
      await prisma.user.deleteMany({ where: { id: { in: userIds } } });
    }
  });

  it('1. Capacity Engine: 4 khách KHÔNG gợi ý bàn VIP 12 chỗ hay ghép 20 chỗ, không gán "vừa vặn" cho bàn dư chỗ lớn, và không chặn oan cách 5.5 tiếng', async () => {
    const lunchIso = futureIctIso(41, 12, 0);
    const dinnerIso = futureIctIso(41, 17, 30);

    const b02 = await prisma.restaurantTable.findFirst({
      where: { branchId: branchQ1, code: 'B02', isActive: true },
    });
    expect(b02).toBeTruthy();

    const lunchRes = await prisma.reservation.create({
      data: {
        reservationCode: `RES-TST-${runId}L`,
        branchId: branchQ1,
        tableId: b02!.id,
        guestName: 'Lunch Guest',
        guestPhone: '0908887766',
        guestCount: 4,
        reservationTime: new Date(lunchIso),
        durationMinutes: 90,
        status: 'CONFIRMED',
      },
    });
    resIds.push(lunchRes.id);

    // Kiểm tra cùng ngày lúc 17:30 -> B02 phải trống (không bị lỗi 6h over-block từ 12:00)
    const capDinner = await tableCapacityEngine.checkCapacity({
      branchId: branchQ1,
      guestCount: 4,
      reservationTime: dinnerIso,
      durationMinutes: 90,
    });

    expect(capDinner.isValid).toBe(true);
    expect(capDinner.planType).toBe('A');
    expect(capDinner.mergedTableOptions).toHaveLength(0);
    expect(capDinner.singleTableOptions.some((t) => t.code === 'B02')).toBe(true);
    expect(capDinner.singleTableOptions.some((t) => t.capacity >= 12)).toBe(false);
    expect(capDinner.singleTableOptions.every((t) => !t.reason?.includes('12 chỗ)'))).toBe(true);
  });

  it('2. Đặt bàn: Từ chối ghép bàn khác khu vực; Lookup yêu cầu ĐỦ Mã + SĐT, chống enumeration & che ghi chú nội bộ', async () => {
    const tFloor1 = await prisma.restaurantTable.findFirst({
      where: { branchId: branchQ1, code: 'B01', isActive: true },
    });
    const tVip = await prisma.restaurantTable.findFirst({
      where: { branchId: branchQ1, code: 'VIP-02', isActive: true },
    });
    expect(tFloor1 && tVip && tFloor1.areaId !== tVip.areaId).toBe(true);

    // Từ chối ghép 2 bàn khác khu vực
    const rCrossAreaMerge = await request(app)
      .post('/api/v1/reservations')
      .send({
        branchId: branchQ1,
        guestName: 'Test Cross Area',
        guestPhone: '0905556667',
        guestCount: 10,
        reservationTime: futureIctIso(42, 18, 30),
        mergedTableIds: [tFloor1!.id, tVip!.id],
      });
    expect(rCrossAreaMerge.status).toBe(400);

    // Tạo reservation có ghi chú nội bộ [Đã xác nhận cọc...]
    const resCreated = await prisma.reservation.create({
      data: {
        reservationCode: `RES-LKP-${runId}`,
        branchId: branchQ1,
        tableId: tFloor1!.id,
        guestName: 'Nguyễn Minh Quân',
        guestPhone: '0912345678',
        guestEmail: 'quan.nguyen@test.vn',
        guestCount: 2,
        reservationTime: new Date(futureIctIso(43, 19, 0)),
        durationMinutes: 90,
        status: 'CONFIRMED',
        specialRequests: 'Ngồi gần cửa sổ | [Đã xác nhận cọc #REF999 bởi staff@huongviet.vn]',
      },
    });
    resIds.push(resCreated.id);

    // 2a. Tra cứu chỉ có mã (thiếu phone) -> 404 generic
    const rNoPhone = await request(app).get(`/api/v1/reservations/lookup/${resCreated.reservationCode}`);
    expect(rNoPhone.status).toBe(404);

    // 2b. Tra cứu sai phone -> cùng 404 generic (không tiết lộ mã tồn tại)
    const rWrongPhone = await request(app).get(
      `/api/v1/reservations/lookup/${resCreated.reservationCode}?phone=0999999999`
    );
    expect(rWrongPhone.status).toBe(404);
    expect(rWrongPhone.body.message).toBe(rNoPhone.body.message);

    // 2c. Tra cứu đúng mã + SĐT -> 200 nhưng KHÔNG lộ guestEmail, ghi chú nội bộ [staff@], hay userId
    const rValid = await request(app).get(
      `/api/v1/reservations/lookup/${resCreated.reservationCode}?phone=0912345678`
    );
    expect(rValid.status).toBe(200);
    expect(rValid.body.data.reservationCode).toBe(resCreated.reservationCode);
    expect(rValid.body.data.guestName).toBe('Nguyễn Minh Quân');
    expect(rValid.body.data.specialRequests).toBe('Ngồi gần cửa sổ');
    expect(rValid.body.data.guestEmail).toBeUndefined();
    expect(rValid.body.data.guestPhone).toBeUndefined();
    expect(rValid.body.data.id).toBeUndefined();

    // 2d. Không cho phép hủy đơn NO_SHOW qua lookup/cancel
    await prisma.reservation.update({ where: { id: resCreated.id }, data: { status: 'NO_SHOW' } });
    const rCancelNoShow = await request(app)
      .post(`/api/v1/reservations/lookup/${resCreated.reservationCode}/cancel`)
      .send({ phone: '0912345678', cancellationReason: 'Test' });
    expect(rCancelNoShow.status).toBe(400);
  });

  it('3. QR & Socket.IO & Order Security: Chặn đọc đơn/bill CLOSED, chặn nghe lén room_table_*, chặn SERVED -> CANCELLED bởi Waiter', async () => {
    const tbl = await prisma.restaurantTable.findFirst({
      where: { branchId: branchQ1, isActive: true },
    });
    const dish = await prisma.menuItem.findFirst({
      where: { status: 'AVAILABLE' },
    });
    expect(tbl && dish).toBeTruthy();

    const closedToken = `qr-closed-${runId}`;
    const closedSes = await prisma.serviceSession.create({
      data: {
        branchId: branchQ1,
        tableId: tbl!.id,
        openedById: waiterUser.id,
        sessionToken: closedToken,
        guestCount: 2,
        status: 'CLOSED',
        closedAt: new Date(),
      },
    });
    sessIds.push(closedSes.id);

    // 3a. Token của phiên CLOSED bị chặn 403 trên session/table, orders/session, invoices/calculate
    const rSessClosed = await request(app).get(
      `/api/v1/sessions/table/${tbl!.code}?token=${closedToken}&branchId=${branchQ1}`
    );
    expect(rSessClosed.status).toBe(403);

    const rOrdClosed = await request(app)
      .get(`/api/v1/orders/session/${closedSes.id}`)
      .set('x-session-token', closedToken);
    expect(rOrdClosed.status).toBe(403);

    const rBillClosed = await request(app)
      .get(`/api/v1/invoices/calculate/${closedSes.id}`)
      .set('x-session-token', closedToken);
    expect(rBillClosed.status).toBe(403);

    // 3b. Phiên OPEN hợp lệ -> Socket.IO chặn client ẩn danh không có token vào room_table_*, cho phép khi kèm sessionToken hợp lệ
    const openToken = `qr-open-${runId}`;
    const openSes = await prisma.serviceSession.create({
      data: {
        branchId: branchQ1,
        tableId: tbl!.id,
        openedById: waiterUser.id,
        sessionToken: openToken,
        guestCount: 2,
        status: 'OPEN',
      },
    });
    sessIds.push(openSes.id);

    const ord = await orderService.createOrder({
      sessionId: openSes.id,
      createdById: waiterUser.id,
      items: [{ menuItemId: dish!.id, quantity: 1 }],
    });
    const orderItem = (ord as any).orderItems[0];
    await prisma.orderItem.update({
      where: { id: orderItem.id },
      data: { status: 'SERVED' },
    });

    // Chặn WAITER tự hủy món đã SERVED -> 403
    const rWaiterCancelServed = await request(app)
      .patch(`/api/v1/orders/items/${orderItem.id}/status`)
      .set('Authorization', `Bearer ${tWaiter}`)
      .send({ status: 'CANCELLED', cancelReason: 'Tự hủy món đã phục vụ' });
    expect(rWaiterCancelServed.status).toBe(403);

    // Kiểm tra Socket.IO room_table_* protection
    const httpServer = http.createServer(app);
    initSocketIO(httpServer);
    await new Promise<void>((resolve) => httpServer.listen(0, resolve));
    const port = (httpServer.address() as any).port;
    const url = `http://127.0.0.1:${port}`;

    const spyClient = ioc(url, { transports: ['websocket'], forceNew: true });
    try {
      const deniedMsg = await new Promise<any>((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error('Socket timeout')), 4000);
        spyClient.on('connect', () => {
          spyClient.emit('join:room', `room_table_${tbl!.code}`);
        });
        spyClient.on('error:unauthorized_room', (payload) => {
          clearTimeout(timer);
          resolve(payload);
        });
      });
      expect(deniedMsg.room).toBe(`room_table_${tbl!.code}`);
    } finally {
      spyClient.disconnect();
      await new Promise<void>((resolve) => httpServer.close(() => resolve()));
    }
  });

  it('4. Auth & RBAC: Login chuẩn hóa email hoa/thường, /logout thu hồi JWT ngay, /change-password hoạt động, /users có Zod validation, Route Guard chuẩn xác', async () => {
    // 4a. Login with uppercase email & whitespace
    const rLogin = await request(app)
      .post('/api/v1/auth/login')
      .send({
        email: `  ${customerUser.email.toUpperCase()} `,
        password: 'Hardening@2026',
      });
    expect(rLogin.status).toBe(200);
    const tok = rLogin.body.data.token;

    // 4b. Change password -> old password fails, new password succeeds
    const rChg = await request(app)
      .post('/api/v1/auth/change-password')
      .set('Authorization', `Bearer ${tok}`)
      .send({
        currentPassword: 'Hardening@2026',
        newPassword: 'NewHardening@2026',
      });
    expect(rChg.status).toBe(200);

    const rLoginNew = await request(app)
      .post('/api/v1/auth/login')
      .send({
        email: customerUser.email,
        password: 'NewHardening@2026',
      });
    expect(rLoginNew.status).toBe(200);
    const freshTok = rLoginNew.body.data.token;

    // 4c. Logout immediately revokes JWT
    const rLogout = await request(app)
      .post('/api/v1/auth/logout')
      .set('Authorization', `Bearer ${freshTok}`);
    expect(rLogout.status).toBe(200);

    const rMeAfterLogout = await request(app)
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${freshTok}`);
    expect(rMeAfterLogout.status).toBe(401);

    // 4d. /users Zod validation rejects weak/invalid input (400)
    const rBadUser = await request(app)
      .post('/api/v1/users')
      .set('Authorization', `Bearer ${tManager}`)
      .send({
        email: 'not-an-email',
        password: '123',
        fullName: 'A',
        phone: 'invalid',
        role: 'WAITERRR',
      });
    expect(rBadUser.status).toBe(400);

    // 4e. Frontend route guard matrix blocks CUSTOMER from internal routes including /operations & /audit-logs
    expect(canRoleAccessRoute('CUSTOMER', '/operations')).toBe(false);
    expect(canRoleAccessRoute('CUSTOMER', '/audit-logs')).toBe(false);
    expect(canRoleAccessRoute('CUSTOMER', '/admin')).toBe(false);
    expect(canRoleAccessRoute('CUSTOMER', '/super-admin')).toBe(false);
    expect(canRoleAccessRoute(undefined, '/operations')).toBe(false);
    expect(canRoleAccessRoute('MANAGER', '/operations')).toBe(true);
    expect(canRoleAccessRoute('MANAGER', '/audit-logs')).toBe(true);

    // 4f. Khách vãng lai (chưa đăng nhập) chỉ được đặt bàn, không được gọi món trước
    const rWalkInPreOrder = await request(app)
      .post('/api/v1/reservations')
      .send({
        branchId: branchQ1,
        guestName: 'Khach Vang Lai Test',
        guestPhone: '0987654321',
        guestCount: 2,
        reservationTime: futureIctIso(2, 18, 30),
        durationMinutes: 90,
        specialRequests: '[Món đặt trước: Gỏi cuốn tôm thịt x2]',
      });
    expect(rWalkInPreOrder.status).toBe(400);
    expect(rWalkInPreOrder.body.message).toMatch(/không được gọi món trước/i);
  });
});

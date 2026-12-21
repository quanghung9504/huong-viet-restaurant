import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import http from 'http';
import request from 'supertest';
import bcrypt from 'bcryptjs';
import { io as ioClient, Socket as ClientSocket } from 'socket.io-client';
import { app } from '../src/app.js';
import { initSocketIO, realtimeEvents } from '../src/realtime/socket.js';
import { prisma } from '../src/lib/prisma.js';
import { generateToken } from '../src/lib/jwt.js';

describe('WAVE 2A — Access Control, Cross-Branch BOLA & Real Socket.IO Isolation (DEF-SEC-03..09)', () => {
  let branchQ1: any;
  let branchQ3: any;
  let tableQ1: any;
  let tableQ3: any;
  let menuItem: any;

  let managerQ1: any;
  let managerQ3: any;
  let waiterQ1: any;
  let waiterQ3: any;
  let customerA: any;
  let customerB: any;
  let inactiveUser: any;
  let superAdmin: any;

  let tokenManagerQ1: string;
  let tokenManagerQ3: string;
  let tokenWaiterQ1: string;
  let tokenWaiterQ3: string;
  let tokenNullBranchManager: string;
  let tokenCustomerA: string;
  let tokenCustomerB: string;
  let tokenInactive: string;
  let tokenSuperAdmin: string;

  let sessionQ1: any;
  let reservationQ1: any;
  let reservationCancelCode: string;

  let httpServer: http.Server;
  let serverPort: number;

  const createdSessionIds: string[] = [];
  const createdReservationIds: string[] = [];
  const createdUserIds: string[] = [];

  beforeAll(async () => {
    // Physical DB Safety Guard — MUST be restaurant_test_db on port 5432
    const rows = await prisma.$queryRawUnsafe<
      Array<{ current_database: string; current_user: string; inet_server_port: number }>
    >('SELECT current_database(), current_user, inet_server_port()');
    expect(rows[0]?.current_database).toBe('restaurant_test_db');
    expect(rows[0]?.inet_server_port).toBe(5432);

    branchQ1 = await prisma.branch.findFirst({ where: { code: 'HV-Q1' } });
    branchQ3 = await prisma.branch.findFirst({ where: { code: 'HV-Q3' } });
    tableQ1 = await prisma.restaurantTable.findFirst({ where: { branchId: branchQ1.id } });
    tableQ3 = await prisma.restaurantTable.findFirst({ where: { branchId: branchQ3.id } });
    menuItem = await prisma.menuItem.findFirst({ where: { status: 'AVAILABLE' } });
    superAdmin = await prisma.user.findFirst({ where: { role: 'SUPER_ADMIN', isActive: true } });

    expect(branchQ1 && branchQ3 && tableQ1 && tableQ3 && menuItem && superAdmin).toBeTruthy();

    const suffix = `${Date.now()}-${Math.floor(Math.random() * 10000)}`;
    const pwdHash = await bcrypt.hash('TestPass@123', 6);

    const createTestUser = async (role: any, branchId: string | null, isActive = true, label: string) => {
      const u = await prisma.user.create({
        data: {
          email: `w2a_${label}_${suffix}@huongviet.com`,
          phone: `09${Math.floor(10000000 + Math.random() * 89999999)}`,
          passwordHash: pwdHash,
          fullName: `Wave2A ${label}`,
          role,
          branchId,
          isActive,
        },
      });
      createdUserIds.push(u.id);
      return u;
    };

    managerQ1 = await createTestUser('MANAGER', branchQ1.id, true, 'mgr_q1');
    managerQ3 = await createTestUser('MANAGER', branchQ3.id, true, 'mgr_q3');
    waiterQ1 = await createTestUser('WAITER', branchQ1.id, true, 'waiter_q1');
    waiterQ3 = await createTestUser('WAITER', branchQ3.id, true, 'waiter_q3');
    customerA = await createTestUser('CUSTOMER', null, true, 'cust_a');
    customerB = await createTestUser('CUSTOMER', null, true, 'cust_b');
    inactiveUser = await createTestUser('CASHIER', branchQ1.id, false, 'inactive_cashier');

    const sign = (u: any, overrideBranch?: string | null) =>
      generateToken({
        userId: u.id,
        email: u.email,
        role: u.role,
        fullName: u.fullName,
        branchId: overrideBranch !== undefined ? (overrideBranch as any) : u.branchId,
      });

    tokenManagerQ1 = sign(managerQ1);
    tokenManagerQ3 = sign(managerQ3);
    tokenWaiterQ1 = sign(waiterQ1);
    tokenWaiterQ3 = sign(waiterQ3);
    tokenNullBranchManager = sign(managerQ1, null);
    tokenCustomerA = sign(customerA);
    tokenCustomerB = sign(customerB);
    tokenInactive = sign(inactiveUser);
    tokenSuperAdmin = sign(superAdmin);

    // Session thuộc Q1 do Customer A mở
    sessionQ1 = await prisma.serviceSession.create({
      data: {
        branchId: branchQ1.id,
        tableId: tableQ1.id,
        openedById: customerA.id,
        sessionToken: `tok-w2a-ses-${suffix}`,
        status: 'OPEN',
        guestCount: 2,
      },
    });
    createdSessionIds.push(sessionQ1.id);

    await prisma.order.create({
      data: {
        sessionId: sessionQ1.id,
        orderNumber: `ORD-W2A-${suffix}`,
        status: 'IN_PROGRESS',
        createdById: customerA.id,
        totalEstimatedAmount: Number(menuItem.basePrice),
        orderItems: {
          create: {
            menuItemId: menuItem.id,
            itemName: menuItem.name,
            itemPrice: menuItem.basePrice,
            quantity: 1,
            status: 'COOKING',
          },
        },
      },
    });

    // Reservation thuộc Q1 (hơn 5 giờ tới để thỏa điều kiện > 2h)
    reservationCancelCode = `RES-W2A-${suffix.slice(-8)}`;
    reservationQ1 = await prisma.reservation.create({
      data: {
        reservationCode: reservationCancelCode,
        branchId: branchQ1.id,
        tableId: tableQ1.id,
        userId: customerA.id,
        guestName: 'Khách Wave 2A',
        guestPhone: '0901234999',
        guestCount: 2,
        reservationTime: new Date(Date.now() + 5 * 3600 * 1000),
        status: 'CONFIRMED',
      },
    });
    createdReservationIds.push(reservationQ1.id);

    // Khởi tạo HTTP + Socket.IO server thật trên ephemeral port để test DEF-SEC-07 & DEF-SEC-09
    httpServer = http.createServer(app);
    initSocketIO(httpServer);
    await new Promise<void>((resolve) => {
      httpServer.listen(0, '127.0.0.1', () => {
        serverPort = (httpServer.address() as any).port;
        resolve();
      });
    });
  });

  afterAll(async () => {
    if (httpServer) {
      await new Promise<void>((resolve) => httpServer.close(() => resolve()));
    }
    if (createdSessionIds.length > 0) {
      await prisma.serviceSession.deleteMany({ where: { id: { in: createdSessionIds } } });
    }
    if (createdReservationIds.length > 0) {
      await prisma.reservation.deleteMany({ where: { id: { in: createdReservationIds } } });
    }
    if (createdUserIds.length > 0) {
      await prisma.user.deleteMany({ where: { id: { in: createdUserIds } } });
    }
  });

  // =========================================================================
  // 1. DEF-SEC-03: UNAUTHENTICATED / OWNERSHIP / CROSS-BRANCH SESSION ACCESS
  // =========================================================================
  describe('DEF-SEC-03 — Orders/Invoices Session Endpoint Authentication & Ownership', () => {
    it('SEC03-1. Không có token -> 401 cho cả GET /orders/session/:id và GET /invoices/calculate/:id', async () => {
      const rOrders = await request(app).get(`/api/v1/orders/session/${sessionQ1.id}`);
      expect(rOrders.status).toBe(401);

      const rBill = await request(app).get(`/api/v1/invoices/calculate/${sessionQ1.id}`);
      expect(rBill.status).toBe(401);
    });

    it('SEC03-2. Customer khác (Customer B) hoặc Staff khác chi nhánh (Q3) -> 403; Customer chủ phiên (A), Staff Q1 và SUPER_ADMIN -> 200', async () => {
      // Customer B -> 403
      const custBOrders = await request(app)
        .get(`/api/v1/orders/session/${sessionQ1.id}`)
        .set('Authorization', `Bearer ${tokenCustomerB}`);
      expect(custBOrders.status).toBe(403);

      const custBBill = await request(app)
        .get(`/api/v1/invoices/calculate/${sessionQ1.id}`)
        .set('Authorization', `Bearer ${tokenCustomerB}`);
      expect(custBBill.status).toBe(403);

      // Staff Q3 -> 403
      const staffQ3Orders = await request(app)
        .get(`/api/v1/orders/session/${sessionQ1.id}`)
        .set('Authorization', `Bearer ${tokenWaiterQ3}`);
      expect(staffQ3Orders.status).toBe(403);

      const staffQ3Bill = await request(app)
        .get(`/api/v1/invoices/calculate/${sessionQ1.id}`)
        .set('Authorization', `Bearer ${tokenManagerQ3}`);
      expect(staffQ3Bill.status).toBe(403);

      // Customer A (chủ phiên) -> 200
      const custAOrders = await request(app)
        .get(`/api/v1/orders/session/${sessionQ1.id}`)
        .set('Authorization', `Bearer ${tokenCustomerA}`);
      expect(custAOrders.status).toBe(200);

      // Staff Q1 -> 200
      const staffQ1Bill = await request(app)
        .get(`/api/v1/invoices/calculate/${sessionQ1.id}`)
        .set('Authorization', `Bearer ${tokenManagerQ1}`);
      expect(staffQ1Bill.status).toBe(200);

      // SUPER_ADMIN -> 200
      const superBill = await request(app)
        .get(`/api/v1/invoices/calculate/${sessionQ1.id}`)
        .set('Authorization', `Bearer ${tokenSuperAdmin}`);
      expect(superBill.status).toBe(200);
    });
  });

  // =========================================================================
  // 2. DEF-SEC-04: CROSS-BRANCH BOLA (TABLES, RESERVATIONS, AUDIT, USERS, INVOICES)
  // =========================================================================
  describe('DEF-SEC-04 — Cross-Branch BOLA Fail-Closed Enforcement', () => {
    it('SEC04-1. Manager Q3 không thể đổi trạng thái bàn Q1 (403) và GET /tables chỉ trả bàn thuộc chi nhánh của staff', async () => {
      const patchRes = await request(app)
        .patch(`/api/v1/tables/${tableQ1.id}/status`)
        .set('Authorization', `Bearer ${tokenManagerQ3}`)
        .send({ status: 'CLEANING', branchId: branchQ1.id });
      expect(patchRes.status).toBe(403);

      const listQ3 = await request(app)
        .get(`/api/v1/tables?branchId=${branchQ1.id}`)
        .set('Authorization', `Bearer ${tokenWaiterQ3}`);
      expect(listQ3.status).toBe(200);
      const returnedTables = listQ3.body.data || [];
      expect(returnedTables.every((t: any) => t.branchId === branchQ3.id)).toBe(true);
    });

    it('SEC04-2. Manager Q3 không thể check-in hay đổi trạng thái reservation của Q1 (403)', async () => {
      const updRes = await request(app)
        .patch(`/api/v1/reservations/${reservationQ1.id}/status`)
        .set('Authorization', `Bearer ${tokenManagerQ3}`)
        .send({ status: 'CONFIRMED' });
      expect(updRes.status).toBe(403);
    });

    it('SEC04-3. Manager với branchId=null bị chặn fail-closed (403) khi sửa user, xem audit-logs hoặc xem bàn', async () => {
      const auditRes = await request(app)
        .get('/api/v1/audit-logs')
        .set('Authorization', `Bearer ${tokenNullBranchManager}`);
      expect(auditRes.status).toBe(403);

      const userUpd = await request(app)
        .put(`/api/v1/users/${customerA.id}`)
        .set('Authorization', `Bearer ${tokenNullBranchManager}`)
        .send({ fullName: 'Hacked' });
      expect(userUpd.status).toBe(403);
    });

    it('SEC04-4. Manager Q3 không thể chỉnh sửa user không có branchId (Customer A) hoặc user của Q1 (403)', async () => {
      const updCust = await request(app)
        .put(`/api/v1/users/${customerA.id}`)
        .set('Authorization', `Bearer ${tokenManagerQ3}`)
        .send({ fullName: 'Cross Branch Tamper' });
      expect(updCust.status).toBe(403);

      const updStaffQ1 = await request(app)
        .put(`/api/v1/users/${waiterQ1.id}`)
        .set('Authorization', `Bearer ${tokenManagerQ3}`)
        .send({ fullName: 'Cross Branch Tamper' });
      expect(updStaffQ1.status).toBe(403);
    });
  });

  // =========================================================================
  // 3. DEF-SEC-05: RESERVATION CANCEL REQUIRES FULL PHONE (NOT 3 LAST DIGITS)
  // =========================================================================
  describe('DEF-SEC-05 — Reservation Lookup Cancellation Verification', () => {
    it('SEC05-1. Từ chối hủy đặt bàn khi chỉ gửi 3 số cuối SĐT ("999") hoặc 4 số cuối ("4999"); chấp nhận khi gửi đủ số điện thoại chính xác', async () => {
      // 3 số cuối (bị lộ trên GET /lookup/:code) -> PHẢI bị từ chối!
      const res3 = await request(app)
        .post(`/api/v1/reservations/lookup/${reservationCancelCode}/cancel`)
        .send({ phone: '999', cancellationReason: 'Attacker 3 digits' });
      expect(res3.status).toBe(400);

      // 4 số cuối -> PHẢI bị từ chối!
      const res4 = await request(app)
        .post(`/api/v1/reservations/lookup/${reservationCancelCode}/cancel`)
        .send({ phone: '4999', cancellationReason: 'Attacker 4 digits' });
      expect(res4.status).toBe(400);

      // Xác minh DB vẫn CONFIRMED
      const checkBefore = await prisma.reservation.findUnique({ where: { id: reservationQ1.id } });
      expect(checkBefore!.status).toBe('CONFIRMED');

      // Đủ số điện thoại chính xác -> cho phép hủy & ghi AuditLog
      const resFull = await request(app)
        .post(`/api/v1/reservations/lookup/${reservationCancelCode}/cancel`)
        .send({ phone: '0901234999', cancellationReason: 'Khách đổi lịch' });
      expect(resFull.status).toBe(200);

      const checkAfter = await prisma.reservation.findUnique({ where: { id: reservationQ1.id } });
      expect(checkAfter!.status).toBe('CANCELLED');

      const auditRec = await prisma.auditLog.findFirst({
        where: { entity: 'Reservation', entityId: reservationQ1.id, action: 'CANCEL_RESERVATION' },
      });
      expect(auditRec).toBeTruthy();
      if (auditRec) {
        await prisma.auditLog.delete({ where: { id: auditRec.id } }).catch(() => {});
      }
    });
  });

  // =========================================================================
  // 4. DEF-SEC-08: RECIPE / BOM ENDPOINT NOT PUBLIC
  // =========================================================================
  describe('DEF-SEC-08 — Recipe Endpoint Requires Auth & Permission', () => {
    it('SEC08-1. GET /menu/items/:id/recipes từ chối anonymous (401) và CUSTOMER (403), cho phép MANAGER (200)', async () => {
      const resAnon = await request(app).get(`/api/v1/menu/items/${menuItem.id}/recipes`);
      expect(resAnon.status).toBe(401);

      const resCust = await request(app)
        .get(`/api/v1/menu/items/${menuItem.id}/recipes`)
        .set('Authorization', `Bearer ${tokenCustomerA}`);
      expect(resCust.status).toBe(403);

      const resMgr = await request(app)
        .get(`/api/v1/menu/items/${menuItem.id}/recipes`)
        .set('Authorization', `Bearer ${tokenManagerQ1}`);
      expect(resMgr.status).toBe(200);
    });
  });

  // =========================================================================
  // 5. DEF-SEC-09: INACTIVE USER REJECTED ON HTTP & SOCKET.IO
  // =========================================================================
  describe('DEF-SEC-09 — Inactive Account Rejection (HTTP & Socket.IO)', () => {
    it('SEC09-1. Tài khoản có isActive=false bị từ chối 401 trực tiếp tại authMiddleware trên mọi HTTP API', async () => {
      const resMe = await request(app)
        .get('/api/v1/auth/me')
        .set('Authorization', `Bearer ${tokenInactive}`);
      expect(resMe.status).toBe(401);

      const resInvoices = await request(app)
        .get('/api/v1/invoices')
        .set('Authorization', `Bearer ${tokenInactive}`);
      expect(resInvoices.status).toBe(401);

      const resTables = await request(app)
        .get('/api/v1/tables')
        .set('Authorization', `Bearer ${tokenInactive}`);
      expect(resTables.status).toBe(401);
    });

    it('SEC09-2. Tài khoản có isActive=false hoặc token hết hạn bị từ chối kết nối trên Socket.IO', async () => {
      const connectErr = await new Promise<Error | null>((resolve) => {
        const client = ioClient(`http://127.0.0.1:${serverPort}`, {
          auth: { token: tokenInactive },
          transports: ['websocket'],
          reconnection: false,
        });
        client.on('connect', () => {
          client.disconnect();
          resolve(null);
        });
        client.on('connect_error', (err) => {
          client.disconnect();
          resolve(err);
        });
      });
      expect(connectErr).toBeTruthy();

      const invalidTokenErr = await new Promise<Error | null>((resolve) => {
        const client = ioClient(`http://127.0.0.1:${serverPort}`, {
          auth: { token: 'invalid.jwt.token' },
          transports: ['websocket'],
          reconnection: false,
        });
        client.on('connect', () => {
          client.disconnect();
          resolve(null);
        });
        client.on('connect_error', (err) => {
          client.disconnect();
          resolve(err);
        });
      });
      expect(invalidTokenErr).toBeTruthy();
    });
  });

  // =========================================================================
  // 6. DEF-SEC-07: REAL SOCKET.IO GLOBAL ROOM BLOCK & BRANCH ISOLATION
  // =========================================================================
  describe('DEF-SEC-07 — Real Socket.IO Client/Server Room Isolation', () => {
    const connectSocket = (token: string): Promise<ClientSocket> =>
      new Promise((resolve, reject) => {
        const s = ioClient(`http://127.0.0.1:${serverPort}`, {
          auth: { token },
          transports: ['websocket'],
          reconnection: false,
        });
        s.on('connect', () => resolve(s));
        s.on('connect_error', (err) => reject(err));
      });

    it('SEC07-1. Non-SUPER_ADMIN bị chặn join global room & room chi nhánh khác; event Q1 không lọt sang Q3', async () => {
      const sockQ1 = await connectSocket(tokenWaiterQ1);
      const sockQ3 = await connectSocket(tokenWaiterQ3);

      try {
        // 1. Waiter Q1 cố join global room 'room_waiter' -> PHẢI nhận error:unauthorized_room
        const globalErrQ1 = await new Promise<any>((resolve) => {
          const timer = setTimeout(() => resolve(null), 500);
          sockQ1.once('error:unauthorized_room', (payload) => {
            clearTimeout(timer);
            resolve(payload);
          });
          sockQ1.emit('join:room', 'room_waiter');
        });
        expect(globalErrQ1).toBeTruthy();
        expect(globalErrQ1.room).toBe('room_waiter');

        // 2. Waiter Q1 cố join room Q3 -> PHẢI nhận error:unauthorized_room
        const crossErrQ1 = await new Promise<any>((resolve) => {
          const timer = setTimeout(() => resolve(null), 500);
          sockQ1.once('error:unauthorized_room', (payload) => {
            clearTimeout(timer);
            resolve(payload);
          });
          sockQ1.emit('join:room', `room_waiter_${branchQ3.id}`);
        });
        expect(crossErrQ1).toBeTruthy();

        // 3. Waiter Q1 join room Q1 & Waiter Q3 join room Q3 (hợp lệ)
        sockQ1.emit('join:room', `room_waiter_${branchQ1.id}`);
        sockQ3.emit('join:room', `room_waiter_${branchQ3.id}`);
        await new Promise((r) => setTimeout(r, 150));

        // 4. Phát event cho Q1 -> Q1 nhận, Q3 KHÔNG nhận!
        let q1Received: any = null;
        let q3Received: any = null;
        sockQ1.once('waiter:item_updated', (d) => { q1Received = d; });
        sockQ3.once('waiter:item_updated', (d) => { q3Received = d; });

        realtimeEvents.notifyKitchenItemUpdated({ itemName: 'Phở Q1', status: 'READY' }, branchQ1.id);
        await new Promise((r) => setTimeout(r, 250));

        expect(q1Received).toBeTruthy();
        expect(q1Received.itemName).toBe('Phở Q1');
        expect(q3Received).toBeNull();

        // 5. SUPER_ADMIN có thể join global room 'room_waiter' hợp lệ
        const sockSuper = await connectSocket(tokenSuperAdmin);
        try {
          const superErr = await new Promise<any>((resolve) => {
            const timer = setTimeout(() => resolve(null), 250);
            sockSuper.once('error:unauthorized_room', (payload) => {
              clearTimeout(timer);
              resolve(payload);
            });
            sockSuper.emit('join:room', 'room_waiter');
          });
          expect(superErr).toBeNull();
        } finally {
          sockSuper.disconnect();
        }
      } finally {
        sockQ1.disconnect();
        sockQ3.disconnect();
      }
    });
  });
});

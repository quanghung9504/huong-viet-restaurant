import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import bcrypt from 'bcryptjs';
import { app } from '../src/app.js';
import { prisma } from '../src/lib/prisma.js';
import { generateToken } from '../src/lib/jwt.js';
import { reservationService } from '../src/modules/reservations/reservation.service.js';
import {
  startReservationExpiryScheduler,
  stopReservationExpiryScheduler,
  getReservationSchedulerState,
} from '../src/modules/reservations/reservationScheduler.js';
import { invoiceService } from '../src/modules/invoices/invoice.service.js';
import { clawbackLoyaltyPointsOnRefundInTx } from '../src/modules/invoices/loyaltyHelper.js';
import { reportsService } from '../src/modules/reports/reports.service.js';

function futureOpenSlotISO(daysAhead: number, hour = 12, minute = 0): string {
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

describe('MASTER UPGRADE — Integrated Business Verification (Waves 1–7)', () => {
  const runId = Date.now().toString().slice(-6);
  const branchQ1Id = 'branch-001';
  const branchQ3Id = 'branch-002';

  let managerQ1Token = '';
  let waiterQ1Token = '';
  let cashierQ1Token = '';
  let customerToken = '';
  let managerQ1Id = '';
  let customerId = '';
  let availableDish: any;

  let tblSrc: any;
  let tblDestVip: any;
  let tblSmall: any;
  let tblCleaning: any;
  let tblMaintenance: any;
  let tblQ3: any;
  let tblSecondSrc: any;
  let tblConcurrentDest: any;

  const createdReservationIds: string[] = [];
  const createdSessionIds: string[] = [];
  const createdVoucherIds: string[] = [];
  const createdTableIds: string[] = [];
  const createdUserIds: string[] = [];

  beforeAll(async () => {
    const pwdHash = await bcrypt.hash('Test@123456', 10);

    const areaQ1 = await prisma.area.findFirst({ where: { branchId: branchQ1Id } });
    const areaQ3 = await prisma.area.findFirst({ where: { branchId: branchQ3Id } });
    if (!areaQ1 || !areaQ3) {
      throw new Error('Missing seeded areas on branch-001 / branch-002');
    }

    const mgr = await prisma.user.create({
      data: {
        email: `up_mgr_${runId}@huongviet.test`,
        phone: `0911${runId}`,
        passwordHash: pwdHash,
        fullName: 'Quản Lý Nâng Cấp Q1',
        role: 'MANAGER',
        branchId: branchQ1Id,
        isActive: true,
      },
    });
    const waiter = await prisma.user.create({
      data: {
        email: `up_waiter_${runId}@huongviet.test`,
        phone: `0912${runId}`,
        passwordHash: pwdHash,
        fullName: 'Phục Vụ Nâng Cấp Q1',
        role: 'WAITER',
        branchId: branchQ1Id,
        isActive: true,
      },
    });
    const cashier = await prisma.user.create({
      data: {
        email: `up_cashier_${runId}@huongviet.test`,
        phone: `0913${runId}`,
        passwordHash: pwdHash,
        fullName: 'Thu Ngân Nâng Cấp Q1',
        role: 'CASHIER',
        branchId: branchQ1Id,
        isActive: true,
      },
    });
    const cus = await prisma.user.create({
      data: {
        email: `up_cus_${runId}@huongviet.test`,
        phone: `0914${runId}`,
        passwordHash: pwdHash,
        fullName: 'Khách Thành Viên Nâng Cấp',
        role: 'CUSTOMER',
        loyaltyPoints: 0,
        membershipTier: 'BRONZE',
        isActive: true,
      },
    });

    createdUserIds.push(mgr.id, waiter.id, cashier.id, cus.id);
    managerQ1Id = mgr.id;
    customerId = cus.id;

    managerQ1Token = generateToken({ userId: mgr.id, email: mgr.email, role: mgr.role, fullName: mgr.fullName, branchId: mgr.branchId });
    waiterQ1Token = generateToken({ userId: waiter.id, email: waiter.email, role: waiter.role, fullName: waiter.fullName, branchId: waiter.branchId });
    cashierQ1Token = generateToken({ userId: cashier.id, email: cashier.email, role: cashier.role, fullName: cashier.fullName, branchId: cashier.branchId });
    customerToken = generateToken({ userId: cus.id, email: cus.email, role: cus.role, fullName: cus.fullName, branchId: null });

    tblSrc = await prisma.restaurantTable.create({
      data: { branchId: branchQ1Id, areaId: areaQ1.id, code: `UPB2-${runId}`, capacity: 4, status: 'AVAILABLE', isActive: true },
    });
    tblDestVip = await prisma.restaurantTable.create({
      data: { branchId: branchQ1Id, areaId: areaQ1.id, code: `UPVIP-${runId}`, capacity: 8, status: 'AVAILABLE', isActive: true },
    });
    tblSmall = await prisma.restaurantTable.create({
      data: { branchId: branchQ1Id, areaId: areaQ1.id, code: `UPSML-${runId}`, capacity: 2, status: 'AVAILABLE', isActive: true },
    });
    tblCleaning = await prisma.restaurantTable.create({
      data: { branchId: branchQ1Id, areaId: areaQ1.id, code: `UPCLN-${runId}`, capacity: 6, status: 'CLEANING', isActive: true },
    });
    tblMaintenance = await prisma.restaurantTable.create({
      data: { branchId: branchQ1Id, areaId: areaQ1.id, code: `UPMNT-${runId}`, capacity: 6, status: 'MAINTENANCE', isActive: true },
    });
    tblQ3 = await prisma.restaurantTable.create({
      data: { branchId: branchQ3Id, areaId: areaQ3.id, code: `UPQ3-${runId}`, capacity: 8, status: 'AVAILABLE', isActive: true },
    });
    tblSecondSrc = await prisma.restaurantTable.create({
      data: { branchId: branchQ1Id, areaId: areaQ1.id, code: `UPS2-${runId}`, capacity: 4, status: 'AVAILABLE', isActive: true },
    });
    tblConcurrentDest = await prisma.restaurantTable.create({
      data: { branchId: branchQ1Id, areaId: areaQ1.id, code: `UPCD-${runId}`, capacity: 6, status: 'AVAILABLE', isActive: true },
    });
    createdTableIds.push(
      tblSrc.id,
      tblDestVip.id,
      tblSmall.id,
      tblCleaning.id,
      tblMaintenance.id,
      tblQ3.id,
      tblSecondSrc.id,
      tblConcurrentDest.id
    );

    availableDish = await prisma.menuItem.findFirst({ where: { status: 'AVAILABLE' } });
    if (!availableDish) throw new Error('Missing seeded available dish');
  });

  afterAll(async () => {
    stopReservationExpiryScheduler();

    if (createdSessionIds.length > 0) {
      await prisma.voucherUsage.deleteMany({ where: { invoice: { sessionId: { in: createdSessionIds } } } }).catch(() => {});
      await prisma.payment.deleteMany({ where: { invoice: { sessionId: { in: createdSessionIds } } } }).catch(() => {});
      await prisma.invoice.deleteMany({ where: { sessionId: { in: createdSessionIds } } }).catch(() => {});
      await prisma.orderItem.deleteMany({ where: { order: { sessionId: { in: createdSessionIds } } } }).catch(() => {});
      await prisma.order.deleteMany({ where: { sessionId: { in: createdSessionIds } } }).catch(() => {});
      await prisma.serviceSession.deleteMany({ where: { id: { in: createdSessionIds } } }).catch(() => {});
    }
    if (createdReservationIds.length > 0) {
      await prisma.reservation.deleteMany({ where: { id: { in: createdReservationIds } } }).catch(() => {});
    }
    if (createdVoucherIds.length > 0) {
      await prisma.voucher.deleteMany({ where: { id: { in: createdVoucherIds } } }).catch(() => {});
    }
    if (createdUserIds.length > 0) {
      await prisma.loyaltyPointHistory.deleteMany({ where: { userId: { in: createdUserIds } } }).catch(() => {});
      await prisma.auditLog.deleteMany({ where: { userId: { in: createdUserIds } } }).catch(() => {});
      await prisma.user.deleteMany({ where: { id: { in: createdUserIds } } }).catch(() => {});
    }
    if (createdTableIds.length > 0) {
      await prisma.restaurantTable.deleteMany({ where: { id: { in: createdTableIds } } }).catch(() => {});
    }
  });

  // =========================================================================
  // WAVE 1: TỰ ĐỘNG XỬ LÝ ĐẶT BÀN NO_SHOW & GIẢI PHÓNG BÀN AN TOÀN
  // =========================================================================
  describe('WAVE 1 — Scheduler & Tự động xử lý NO_SHOW', () => {
    it('1.1 Scheduler lifecycle chống trùng timer & dừng sạch khi stop()', () => {
      stopReservationExpiryScheduler();
      expect(getReservationSchedulerState().active).toBe(false);

      const t1 = startReservationExpiryScheduler(60000);
      const t2 = startReservationExpiryScheduler(60000);
      expect(t1).toBe(t2);
      expect(getReservationSchedulerState().active).toBe(true);

      stopReservationExpiryScheduler();
      expect(getReservationSchedulerState().active).toBe(false);
    });

    it('1.2 Tự động chuyển NO_SHOW khi quá 15 phút, giữ nguyên thông tin cọc, giải phóng bàn RESERVED khi không có phiên OPEN', async () => {
      // Tạo 1 đặt bàn quá hạn 25 phút gắn bàn RESERVED (tblDestVip) + 1 đặt bàn còn trong hạn (còn 30 phút tới)
      await prisma.restaurantTable.update({
        where: { id: tblDestVip.id },
        data: { status: 'RESERVED' },
      });

      const overdueRes = await prisma.reservation.create({
        data: {
          reservationCode: `RES-W1-OVER-${runId}`,
          branchId: branchQ1Id,
          tableId: tblDestVip.id,
          guestName: 'Khách Quá Hạn Wave 1',
          guestPhone: '0901112233',
          guestCount: 6,
          reservationTime: new Date(Date.now() - 25 * 60 * 1000),
          durationMinutes: 90,
          status: 'CONFIRMED',
          depositAmount: 200000,
          depositPaid: true,
        },
      });
      const validRes = await prisma.reservation.create({
        data: {
          reservationCode: `RES-W1-VAL-${runId}`,
          branchId: branchQ1Id,
          tableId: tblSrc.id,
          guestName: 'Khách Trong Hạn Wave 1',
          guestPhone: '0901112244',
          guestCount: 4,
          reservationTime: new Date(Date.now() + 30 * 60 * 1000),
          durationMinutes: 90,
          status: 'CONFIRMED',
        },
      });
      createdReservationIds.push(overdueRes.id, validRes.id);

      const sweep = await reservationService.expireOverdueReservations(branchQ1Id);
      expect(sweep.expiredCount).toBeGreaterThanOrEqual(1);

      const updatedOverdue = await prisma.reservation.findUnique({ where: { id: overdueRes.id } });
      expect(updatedOverdue?.status).toBe('NO_SHOW');
      // Không làm mất dữ liệu tiền cọc
      expect(Number(updatedOverdue?.depositAmount)).toBe(200000);
      expect(updatedOverdue?.depositPaid).toBe(true);

      // Đặt bàn còn trong hạn vẫn nguyên CONFIRMED
      const updatedValid = await prisma.reservation.findUnique({ where: { id: validRes.id } });
      expect(updatedValid?.status).toBe('CONFIRMED');

      // Bàn tblDestVip phải được giải phóng về AVAILABLE
      const freedTbl = await prisma.restaurantTable.findUnique({ where: { id: tblDestVip.id } });
      expect(freedTbl?.status).toBe('AVAILABLE');

      // Dọn dẹp validRes để không ảnh hưởng bước sau
      await prisma.reservation.update({ where: { id: validRes.id }, data: { status: 'CANCELLED' } });
    });

    it('1.3 KHÔNG giải phóng bàn sang AVAILABLE nếu trên bàn vẫn đang có ServiceSession OPEN', async () => {
      await prisma.restaurantTable.update({ where: { id: tblSmall.id }, data: { status: 'RESERVED' } });
      const activeSess = await prisma.serviceSession.create({
        data: {
          branchId: branchQ1Id,
          tableId: tblSmall.id,
          openedById: managerQ1Id,
          guestCount: 2,
          status: 'OPEN',
        },
      });
      createdSessionIds.push(activeSess.id);

      const overdueWithSess = await prisma.reservation.create({
        data: {
          reservationCode: `RES-W1-SES-${runId}`,
          branchId: branchQ1Id,
          tableId: tblSmall.id,
          guestName: 'Khách Có Phiên Mở',
          guestPhone: '0901112255',
          guestCount: 2,
          reservationTime: new Date(Date.now() - 25 * 60 * 1000),
          durationMinutes: 90,
          status: 'CONFIRMED',
        },
      });
      createdReservationIds.push(overdueWithSess.id);

      await reservationService.expireOverdueReservations(branchQ1Id);

      const resAfter = await prisma.reservation.findUnique({ where: { id: overdueWithSess.id } });
      expect(resAfter?.status).toBe('NO_SHOW');

      const tblAfter = await prisma.restaurantTable.findUnique({ where: { id: tblSmall.id } });
      expect(tblAfter?.status).toBe('RESERVED');

      // Reset bàn nhỏ & đóng phiên test
      await prisma.serviceSession.update({ where: { id: activeSess.id }, data: { status: 'CLOSED', closedAt: new Date() } });
      await prisma.restaurantTable.update({ where: { id: tblSmall.id }, data: { status: 'AVAILABLE' } });
    });
  });

  // =========================================================================
  // WAVE 2: CHUYỂN BÀN KHI KHÁCH ĐANG SỬ DỤNG DỊCH VỤ
  // =========================================================================
  describe('WAVE 2 — Chuyển bàn khi khách đang phục vụ (ServiceSession OPEN)', () => {
    let openSessionId = '';
    let originalSessionToken = '';
    let expectedSubtotal = 0;

    it('2.1 Chuyển bàn thành công (B02 -> VIP-01): giữ nguyên phiên, món ăn, giá snapshot & hóa đơn tạm tính', async () => {
      await prisma.restaurantTable.update({ where: { id: tblSrc.id }, data: { status: 'OCCUPIED' } });
      await prisma.restaurantTable.update({ where: { id: tblDestVip.id }, data: { status: 'AVAILABLE' } });

      const sess = await prisma.serviceSession.create({
        data: {
          branchId: branchQ1Id,
          tableId: tblSrc.id,
          openedById: managerQ1Id,
          guestCount: 4,
          status: 'OPEN',
        },
      });
      createdSessionIds.push(sess.id);
      openSessionId = sess.id;
      originalSessionToken = sess.sessionToken;

      const unitPrice = Number(availableDish.basePrice);
      expectedSubtotal = unitPrice * 3;

      await prisma.order.create({
        data: {
          sessionId: sess.id,
          orderNumber: `ORD-W2-${runId}`,
          status: 'IN_PROGRESS',
          createdById: managerQ1Id,
          totalEstimatedAmount: expectedSubtotal,
          orderItems: {
            create: {
              menuItemId: availableDish.id,
              itemName: availableDish.name,
              itemPrice: availableDish.basePrice,
              quantity: 3,
              status: 'COOKING',
            },
          },
        },
      });

      await prisma.invoice.create({
        data: {
          sessionId: sess.id,
          invoiceNumber: `INV-W2-${runId}`,
          subtotal: expectedSubtotal,
          taxAmount: Math.round(expectedSubtotal * 0.08),
          serviceFeeAmount: Math.round(expectedSubtotal * 0.05),
          finalAmount: expectedSubtotal + Math.round(expectedSubtotal * 0.08) + Math.round(expectedSubtotal * 0.05),
          status: 'PENDING',
        },
      });

      const billBefore = await invoiceService.calculateBill(sess.id);

      const res = await request(app)
        .post(`/api/v1/sessions/${sess.id}/transfer-table`)
        .set('Authorization', `Bearer ${waiterQ1Token}`)
        .send({
          targetTableId: tblDestVip.id,
          reason: 'Khách đổi sang phòng yên tĩnh hơn',
        });

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.fromTable.id).toBe(tblSrc.id);
      expect(res.body.data.fromTable.status).toBe('CLEANING');
      expect(res.body.data.toTable.id).toBe(tblDestVip.id);
      expect(res.body.data.toTable.status).toBe('OCCUPIED');

      const sessAfter = await prisma.serviceSession.findUnique({
        where: { id: sess.id },
        include: { orders: { include: { orderItems: true } }, invoice: true },
      });
      expect(sessAfter?.tableId).toBe(tblDestVip.id);
      expect(sessAfter?.sessionToken).toBe(originalSessionToken);
      expect(sessAfter?.orders.length).toBe(1);
      expect(sessAfter?.orders[0].orderItems[0].quantity).toBe(3);

      const billAfter = await invoiceService.calculateBill(sess.id);
      expect(billAfter.finalAmount).toBe(billBefore.finalAmount);

      const srcDb = await prisma.restaurantTable.findUnique({ where: { id: tblSrc.id } });
      const dstDb = await prisma.restaurantTable.findUnique({ where: { id: tblDestVip.id } });
      expect(srcDb?.status).toBe('CLEANING');
      expect(dstDb?.status).toBe('OCCUPIED');
    });

    it('2.2 Từ chối chuyển sang bàn CLEANING (409), MAINTENANCE (400), không đủ sức chứa (400), khác chi nhánh (403), hoặc CUSTOMER (403)', async () => {
      const rClean = await request(app)
        .post(`/api/v1/sessions/${openSessionId}/transfer-table`)
        .set('Authorization', `Bearer ${waiterQ1Token}`)
        .send({ targetTableId: tblCleaning.id });
      expect(rClean.status).toBe(409);

      const rMaint = await request(app)
        .post(`/api/v1/sessions/${openSessionId}/transfer-table`)
        .set('Authorization', `Bearer ${waiterQ1Token}`)
        .send({ targetTableId: tblMaintenance.id });
      expect(rMaint.status).toBe(400);

      const rSmall = await request(app)
        .post(`/api/v1/sessions/${openSessionId}/transfer-table`)
        .set('Authorization', `Bearer ${waiterQ1Token}`)
        .send({ targetTableId: tblSmall.id });
      expect(rSmall.status).toBe(400);

      const rCrossBranch = await request(app)
        .post(`/api/v1/sessions/${openSessionId}/transfer-table`)
        .set('Authorization', `Bearer ${waiterQ1Token}`)
        .send({ targetTableId: tblQ3.id });
      expect(rCrossBranch.status).toBe(403);

      const rCus = await request(app)
        .post(`/api/v1/sessions/${openSessionId}/transfer-table`)
        .set('Authorization', `Bearer ${customerToken}`)
        .send({ targetTableId: tblSmall.id });
      expect(rCus.status).toBe(403);
    });

    it('2.3 Chống Race Condition: Hai nhân viên đồng thời chuyển 2 phiên khác nhau vào cùng 1 bàn trống', async () => {
      await prisma.restaurantTable.update({ where: { id: tblSecondSrc.id }, data: { status: 'OCCUPIED' } });
      await prisma.restaurantTable.update({ where: { id: tblConcurrentDest.id }, data: { status: 'AVAILABLE' } });

      const sess2 = await prisma.serviceSession.create({
        data: {
          branchId: branchQ1Id,
          tableId: tblSecondSrc.id,
          openedById: managerQ1Id,
          guestCount: 2,
          status: 'OPEN',
        },
      });
      createdSessionIds.push(sess2.id);

      const [tx1, tx2] = await Promise.all([
        request(app)
          .post(`/api/v1/sessions/${openSessionId}/transfer-table`)
          .set('Authorization', `Bearer ${waiterQ1Token}`)
          .send({ targetTableId: tblConcurrentDest.id, reason: 'Nhân viên 1 chuyển' }),
        request(app)
          .post(`/api/v1/sessions/${sess2.id}/transfer-table`)
          .set('Authorization', `Bearer ${managerQ1Token}`)
          .send({ targetTableId: tblConcurrentDest.id, reason: 'Nhân viên 2 chuyển' }),
      ]);

      const statuses = [tx1.status, tx2.status].sort((a, b) => a - b);
      expect(statuses).toEqual([200, 409]);

      // Đóng 2 phiên test sau kiểm thử
      await prisma.serviceSession.updateMany({
        where: { id: { in: [openSessionId, sess2.id] } },
        data: { status: 'CLOSED', closedAt: new Date() },
      });
      await prisma.restaurantTable.updateMany({
        where: { id: { in: [tblSrc.id, tblDestVip.id, tblSecondSrc.id, tblConcurrentDest.id] } },
        data: { status: 'AVAILABLE' },
      });
    });
  });

  // =========================================================================
  // WAVE 3: QUẢN LÝ TIỀN CỌC NHÓM KHÁCH ĐÔNG
  // =========================================================================
  describe('WAVE 3 — Quản lý tiền cọc cho nhóm khách đông (>= 6 khách)', () => {
    it('3.1 Nhóm >= 6 khách khởi tạo PENDING với cọc 200.000đ, depositPaid=false; chặn duyệt/check-in khi chưa xác nhận cọc', async () => {
      const slot = futureOpenSlotISO(21, 18, 30);
      const created = await reservationService.createReservation({
        branchId: branchQ1Id,
        tableId: tblDestVip.id,
        guestName: 'Đoàn 8 Khách Cọc',
        guestPhone: '0907778899',
        guestCount: 8,
        reservationTime: slot,
        durationMinutes: 90,
        userId: customerId,
      });
      createdReservationIds.push(created.id);

      expect(created.status).toBe('PENDING');
      expect(Number(created.depositAmount)).toBe(200000);
      expect(created.depositPaid).toBe(false);
      expect(created.depositRequired).toBe(true);
      expect(created.depositDeadline).toBeTruthy();

      // Chặn khách hàng tự xác nhận cọc (403)
      const cusConfirm = await request(app)
        .post(`/api/v1/reservations/${created.id}/confirm-deposit`)
        .set('Authorization', `Bearer ${customerToken}`)
        .send({ mode: 'PAID', paymentReference: 'FAKE-SELF' });
      expect(cusConfirm.status).toBe(403);

      // Chặn chuyển thẳng status -> CONFIRMED qua endpoint cập nhật trạng thái thông thường
      await expect(
        reservationService.updateStatus(created.id, 'CONFIRMED', undefined, {
          userId: managerQ1Id,
          email: 'mgr@test',
          fullName: 'Manager Test',
          role: 'MANAGER',
          branchId: branchQ1Id,
        })
      ).rejects.toThrow(/tiền cọc/i);

      // Thu ngân/Quản lý xác nhận tiền cọc hợp lệ & thử đồng thời (Idempotent / safe)
      const [c1, c2] = await Promise.all([
        request(app)
          .post(`/api/v1/reservations/${created.id}/confirm-deposit`)
          .set('Authorization', `Bearer ${cashierQ1Token}`)
          .send({ mode: 'PAID', paymentReference: `CK-${runId}` }),
        request(app)
          .post(`/api/v1/reservations/${created.id}/confirm-deposit`)
          .set('Authorization', `Bearer ${managerQ1Token}`)
          .send({ mode: 'PAID', paymentReference: `CK-${runId}` }),
      ]);
      expect(c1.status).toBe(200);
      expect(c2.status).toBe(200);

      const confirmedDb = await prisma.reservation.findUnique({ where: { id: created.id } });
      expect(confirmedDb?.status).toBe('CONFIRMED');
      expect(confirmedDb?.depositPaid).toBe(true);
    });

    it('3.2 Duyệt ngoại lệ bắt buộc có lý do; giao dịch cọc đến muộn trên đơn NO_SHOW bị từ chối và vẫn lưu AuditLog', async () => {
      const slot = futureOpenSlotISO(22, 19, 0);
      const excRes = await reservationService.createReservation({
        branchId: branchQ1Id,
        tableId: tblDestVip.id,
        guestName: 'Đoàn Ngoại Lệ',
        guestPhone: '0906667788',
        guestCount: 6,
        reservationTime: slot,
        durationMinutes: 90,
      });
      createdReservationIds.push(excRes.id);

      // Thiếu lý do -> 400
      const noReason = await request(app)
        .post(`/api/v1/reservations/${excRes.id}/confirm-deposit`)
        .set('Authorization', `Bearer ${managerQ1Token}`)
        .send({ mode: 'EXCEPTION', reason: 'VIP' });
      expect(noReason.status).toBe(400);

      // Có lý do >= 5 ký tự -> 200
      const okExc = await request(app)
        .post(`/api/v1/reservations/${excRes.id}/confirm-deposit`)
        .set('Authorization', `Bearer ${managerQ1Token}`)
        .send({ mode: 'EXCEPTION', reason: 'Khách đối tác thân thiết xác nhận qua quản lý' });
      expect(okExc.status).toBe(200);
      expect(okExc.body.data.status).toBe('CONFIRMED');
      expect(okExc.body.data.depositPaid).toBe(false);

      // Đơn đã NO_SHOW + xác nhận cọc muộn -> 409 nhưng phải lưu LATE_DEPOSIT_ON_EXPIRED_RESERVATION trong AuditLog
      const expiredDepositRes = await prisma.reservation.create({
        data: {
          reservationCode: `RES-LATE-${runId}`,
          branchId: branchQ1Id,
          tableId: tblDestVip.id,
          guestName: 'Khách Cọc Muộn',
          guestPhone: '0905556677',
          guestCount: 6,
          reservationTime: futureOpenSlotISO(23, 12, 0),
          createdAt: new Date(Date.now() - 45 * 60 * 1000), // quá hạn 30p giữ cọc
          status: 'PENDING',
          depositAmount: 200000,
          depositPaid: false,
        },
      });
      createdReservationIds.push(expiredDepositRes.id);

      const lateConfirm = await request(app)
        .post(`/api/v1/reservations/${expiredDepositRes.id}/confirm-deposit`)
        .set('Authorization', `Bearer ${cashierQ1Token}`)
        .send({ mode: 'PAID', paymentReference: `LATE-TXN-${runId}` });
      expect(lateConfirm.status).toBe(409);

      const auditEntry = await prisma.auditLog.findFirst({
        where: { entityId: expiredDepositRes.id, action: 'LATE_DEPOSIT_ON_EXPIRED_RESERVATION' },
      });
      expect(auditEntry).toBeTruthy();
      expect((auditEntry?.newValues as any)?.paymentReference).toBe(`LATE-TXN-${runId}`);
    });
  });

  // =========================================================================
  // WAVE 4 & WAVE 5: CÔNG THỨC VAT/VOUCHER + TỰ ĐỘNG CỘNG/HOÀN ĐIỂM THÀNH VIÊN
  // =========================================================================
  describe('WAVE 4 & WAVE 5 — VAT/Voucher Transparency & Loyalty Points Auto-Earn / Clawback', () => {
    it('4.1 & 5.1 Thanh toán PAID cộng điểm đúng 1 lần (Idempotent), cập nhật hạng thành viên & đối chiếu doanh thu; hoàn tiền thu hồi điểm an toàn (kể cả khi đã dùng bớt điểm)', async () => {
      const voucher = await prisma.voucher.create({
        data: {
          code: `W45VCH${runId}`,
          description: 'Voucher kiểm định Wave 4-5',
          discountAmount: 50000,
          minOrderValue: 100000,
          maxUsage: 10,
          startDate: new Date(Date.now() - 86400000),
          endDate: new Date(Date.now() + 86400000),
          isActive: true,
        },
      });
      createdVoucherIds.push(voucher.id);

      const sess = await prisma.serviceSession.create({
        data: {
          branchId: branchQ1Id,
          tableId: tblSrc.id,
          openedById: customerId,
          guestCount: 2,
          status: 'OPEN',
        },
      });
      createdSessionIds.push(sess.id);

      await prisma.order.create({
        data: {
          sessionId: sess.id,
          orderNumber: `ORD-W45-${runId}`,
          status: 'SERVED',
          createdById: customerId,
          totalEstimatedAmount: 300000,
          orderItems: {
            create: {
              menuItemId: availableDish.id,
              itemName: availableDish.name,
              itemPrice: 150000,
              quantity: 2,
              status: 'SERVED',
            },
          },
        },
      });

      const preview = await invoiceService.calculateBill(sess.id, voucher.code);
      expect(preview.subtotal).toBe(300000);
      expect(preview.taxRate).toBe(0.08);
      expect(preview.serviceFeeRate).toBe(0.05);
      expect(preview.taxAmount).toBe(24000);
      expect(preview.serviceFeeAmount).toBe(15000);
      expect(preview.discountAmount).toBe(50000);
      expect(preview.voucherDetail?.type).toBe('FIXED_AMOUNT');
      expect(preview.finalAmount).toBe(300000 + 24000 + 15000 - 50000); // 289,000đ -> 28 điểm

      const idemKey = `pay-w5-${runId}`;
      const inv1 = await invoiceService.processPayment(
        {
          sessionId: sess.id,
          paymentMethod: 'CASH',
          cashierId: managerQ1Id,
          voucherCode: voucher.code,
          idempotencyKey: idemKey,
        },
        { role: 'MANAGER', branchId: branchQ1Id, email: 'mgr@test' }
      );
      // Gửi lặp cùng idempotencyKey -> KHÔNG cộng trùng điểm
      const inv2 = await invoiceService.processPayment(
        {
          sessionId: sess.id,
          paymentMethod: 'CASH',
          cashierId: managerQ1Id,
          voucherCode: voucher.code,
          idempotencyKey: idemKey,
        },
        { role: 'MANAGER', branchId: branchQ1Id, email: 'mgr@test' }
      );
      expect(inv1.id).toBe(inv2.id);

      const expectedEarned = Math.floor(289000 / 10000); // 28 điểm
      const userAfterEarn = await prisma.user.findUnique({ where: { id: customerId } });
      expect(userAfterEarn?.loyaltyPoints).toBe(expectedEarned);

      const earnLogs = await prisma.loyaltyPointHistory.findMany({
        where: { userId: customerId, type: 'EARN' },
      });
      expect(earnLogs.length).toBe(1);
      expect(earnLogs[0].points).toBe(expectedEarned);

      // Khách tiêu bớt 20 điểm trước khi hoàn tiền (chỉ còn 8 điểm) -> hoàn tiền toàn bộ không làm số dư bị âm!
      await prisma.user.update({
        where: { id: customerId },
        data: { loyaltyPoints: 8 },
      });

      const refundedInv = await invoiceService.refundInvoice(
        inv1.id,
        'Kiểm thử hoàn tiền & thu hồi điểm Wave 5',
        managerQ1Id,
        'mgr@test',
        'MANAGER',
        branchQ1Id
      );
      expect(refundedInv.status).toBe('REFUNDED');

      const userAfterRefund = await prisma.user.findUnique({ where: { id: customerId } });
      expect(userAfterRefund?.loyaltyPoints).toBe(0); // clamped >= 0, không bị âm

      const revokeLogs = await prisma.loyaltyPointHistory.findMany({
        where: { userId: customerId, type: 'REVOKE' },
      });
      expect(revokeLogs.length).toBe(1);
      expect(revokeLogs[0].points).toBe(-8);
      expect(revokeLogs[0].description).toContain('thiếu 20 điểm');

      // Không xóa lịch sử EARN cũ
      const earnLogsAfter = await prisma.loyaltyPointHistory.findMany({
        where: { userId: customerId, type: 'EARN' },
      });
      expect(earnLogsAfter.length).toBe(1);

      // Chống hoàn tiền lặp (400) -> không tạo thêm dòng REVOKE
      await expect(
        invoiceService.refundInvoice(
          inv1.id,
          'Hoàn lặp',
          managerQ1Id,
          'mgr@test',
          'MANAGER',
          branchQ1Id
        )
      ).rejects.toThrow();

      // Kiểm tra hoàn tiền một phần trên 1 hóa đơn đủ điểm
      const sessPartial = await prisma.serviceSession.create({
        data: { branchId: branchQ1Id, tableId: tblSrc.id, openedById: customerId, guestCount: 2, status: 'OPEN' },
      });
      createdSessionIds.push(sessPartial.id);
      await prisma.order.create({
        data: {
          sessionId: sessPartial.id,
          orderNumber: `ORD-W5P-${runId}`,
          status: 'SERVED',
          createdById: customerId,
          totalEstimatedAmount: 200000,
          orderItems: {
            create: { menuItemId: availableDish.id, itemName: availableDish.name, itemPrice: 200000, quantity: 1, status: 'SERVED' },
          },
        },
      });
      const paidPartialInv = await invoiceService.processPayment(
        { sessionId: sessPartial.id, paymentMethod: 'CASH', cashierId: managerQ1Id, idempotencyKey: `pay-p-${runId}` },
        { role: 'MANAGER', branchId: branchQ1Id, email: 'mgr@test' }
      );
      const earnedP = Math.floor(Number(paidPartialInv.finalAmount) / 10000); // 226,000 -> 22 pts
      await prisma.$transaction(async (tx) => {
        await clawbackLoyaltyPointsOnRefundInTx(tx, {
          invoiceId: paidPartialInv.id,
          invoiceNumber: paidPartialInv.invoiceNumber,
          refundedAmountVnd: Number(paidPartialInv.finalAmount) / 2,
          originalFinalAmountVnd: Number(paidPartialInv.finalAmount),
          refundReference: `PARTIAL-${runId}-1`,
        });
      });
      const cusPartialAfter = await prisma.user.findUnique({ where: { id: customerId } });
      expect(cusPartialAfter?.loyaltyPoints).toBe(earnedP - Math.round(earnedP * 0.5));

      // Kiểm tra báo cáo doanh thu tính chính xác ngày hiện tại
      const todayIct = new Intl.DateTimeFormat('en-CA', {
        timeZone: 'Asia/Ho_Chi_Minh',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
      }).format(new Date());
      const report = await reportsService.getDashboardSummary(branchQ1Id, {
        startDate: todayIct,
        endDate: todayIct,
      });
      expect(report.summary.totalRevenue).toBeGreaterThanOrEqual(Number(paidPartialInv.finalAmount));
      expect(report.summary.refundedCount).toBeGreaterThanOrEqual(1);
    });
  });

  // =========================================================================
  // WAVE 7: OTP COOLDOWN & RATE LIMIT HARDENING
  // =========================================================================
  describe('WAVE 7 — OTP Cooldown & Rate Limiting', () => {
    it('7.1 Chặn gửi lại OTP trong thời gian chờ 30s khi bật ENFORCE_OTP_RATE_LIMIT', async () => {
      const prev = process.env.ENFORCE_OTP_RATE_LIMIT;
      process.env.ENFORCE_OTP_RATE_LIMIT = 'true';
      try {
        const email = `otp_limit_${runId}@gmail.com`;
        const first = await request(app)
          .post('/api/v1/auth/register/send-code')
          .send({ channel: 'EMAIL', target: email });
        expect(first.status).toBe(200);

        const secondImmediate = await request(app)
          .post('/api/v1/auth/register/send-code')
          .send({ channel: 'EMAIL', target: email });
        expect(secondImmediate.status).toBe(400);
        expect(secondImmediate.body.message).toMatch(/chờ \d+ giây/i);
      } finally {
        if (prev === undefined) delete process.env.ENFORCE_OTP_RATE_LIMIT;
        else process.env.ENFORCE_OTP_RATE_LIMIT = prev;
      }
    });
  });
});

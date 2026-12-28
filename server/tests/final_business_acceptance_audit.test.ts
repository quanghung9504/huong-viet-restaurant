import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import request from 'supertest';
import bcrypt from 'bcryptjs';
import { app } from '../src/app.js';
import { prisma } from '../src/lib/prisma.js';
import { generateToken } from '../src/lib/jwt.js';
import { reservationService } from '../src/modules/reservations/reservation.service.js';
import { invoiceService } from '../src/modules/invoices/invoice.service.js';
import { clawbackLoyaltyPointsOnRefundInTx } from '../src/modules/invoices/loyaltyHelper.js';
import { createDebouncedRealtimeController } from '../../client/src/utils/realtimeDebounce.js';

function futureOpenIso(daysAhead: number, hour = 18, minute = 30) {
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

describe('FINAL BUSINESS ACCEPTANCE AUDIT — Edge Cases, 8-Role Security, Debounce & 15-Step E2E', () => {
  const runId = Date.now().toString().slice(-6);
  const branchQ1 = 'branch-001';
  const branchQ3 = 'branch-002';

  let mgrQ1: any;
  let mgrQ3: any;
  let receptionQ1: any;
  let waiterQ1: any;
  let chefQ1: any;
  let cashierQ1: any;
  let invQ1: any;
  let superAdmin: any;
  let customerUser: any;
  let customerConcurrentUser: any;

  let tMgrQ1 = '';
  let tMgrQ3 = '';
  let tRecQ1 = '';
  let tWaiterQ1 = '';
  let tChefQ1 = '';
  let tCashierQ1 = '';
  let tInvQ1 = '';
  let tSuperAdmin = '';
  let tCustomer = '';

  let dish: any;
  let tblA: any;
  let tblB: any;
  let tblMerged1: any;
  let tblMerged2: any;

  const userIds: string[] = [];
  const tableIds: string[] = [];
  const resIds: string[] = [];
  const sessIds: string[] = [];
  const voucherIds: string[] = [];

  beforeAll(async () => {
    const hash = await bcrypt.hash('Audit@123456', 10);
    const areaQ1 = await prisma.area.findFirst({ where: { branchId: branchQ1 } });
    if (!areaQ1) throw new Error('Missing area-001');

    let userSeq = 0;
    const mkUser = async (suffix: string, role: any, branchId: string | null) => {
      userSeq += 1;
      const u = await prisma.user.create({
        data: {
          email: `audit_${suffix}_${runId}@huongviet.test`,
          phone: `098${String(userSeq).padStart(2, '0')}${runId.slice(-5)}`,
          passwordHash: hash,
          fullName: `Audit ${suffix}`,
          role,
          branchId,
          isActive: true,
        },
      });
      userIds.push(u.id);
      return u;
    };

    superAdmin = await mkUser('sa', 'SUPER_ADMIN', null);
    mgrQ1 = await mkUser('mg1', 'MANAGER', branchQ1);
    mgrQ3 = await mkUser('mg3', 'MANAGER', branchQ3);
    receptionQ1 = await mkUser('rec', 'RECEPTIONIST', branchQ1);
    waiterQ1 = await mkUser('wtr', 'WAITER', branchQ1);
    chefQ1 = await mkUser('chf', 'CHEF', branchQ1);
    cashierQ1 = await mkUser('csh', 'CASHIER', branchQ1);
    invQ1 = await mkUser('inv', 'INVENTORY_MANAGER', branchQ1);
    customerUser = await mkUser('cus1', 'CUSTOMER', null);
    customerConcurrentUser = await mkUser('cus2', 'CUSTOMER', null);

    const tok = (u: any) =>
      generateToken({
        userId: u.id,
        email: u.email,
        role: u.role,
        fullName: u.fullName,
        branchId: u.branchId,
      });

    tSuperAdmin = tok(superAdmin);
    tMgrQ1 = tok(mgrQ1);
    tMgrQ3 = tok(mgrQ3);
    tRecQ1 = tok(receptionQ1);
    tWaiterQ1 = tok(waiterQ1);
    tChefQ1 = tok(chefQ1);
    tCashierQ1 = tok(cashierQ1);
    tInvQ1 = tok(invQ1);
    tCustomer = tok(customerUser);

    const mkTable = async (code: string, capacity: number) => {
      const t = await prisma.restaurantTable.create({
        data: {
          branchId: branchQ1,
          areaId: areaQ1.id,
          code: `${code}-${runId}`,
          capacity,
          status: 'AVAILABLE',
          isActive: true,
        },
      });
      tableIds.push(t.id);
      return t;
    };

    tblA = await mkTable('FA', 6);
    tblB = await mkTable('FB', 8);
    tblMerged1 = await mkTable('FM1', 4);
    tblMerged2 = await mkTable('FM2', 4);

    dish = await prisma.menuItem.findFirst({ where: { status: 'AVAILABLE' } });
    if (!dish) throw new Error('Missing seeded dish');
  });

  afterAll(async () => {
    if (sessIds.length > 0) {
      await prisma.voucherUsage.deleteMany({ where: { invoice: { sessionId: { in: sessIds } } } }).catch(() => {});
      await prisma.payment.deleteMany({ where: { invoice: { sessionId: { in: sessIds } } } }).catch(() => {});
      await prisma.invoice.deleteMany({ where: { sessionId: { in: sessIds } } }).catch(() => {});
      await prisma.orderItem.deleteMany({ where: { order: { sessionId: { in: sessIds } } } }).catch(() => {});
      await prisma.order.deleteMany({ where: { sessionId: { in: sessIds } } }).catch(() => {});
      await prisma.serviceSession.deleteMany({ where: { id: { in: sessIds } } }).catch(() => {});
    }
    if (resIds.length > 0) {
      await prisma.auditLog.deleteMany({ where: { entityId: { in: resIds } } }).catch(() => {});
      await prisma.reservation.deleteMany({ where: { id: { in: resIds } } }).catch(() => {});
    }
    if (voucherIds.length > 0) {
      await prisma.voucher.deleteMany({ where: { id: { in: voucherIds } } }).catch(() => {});
    }
    if (userIds.length > 0) {
      await prisma.loyaltyPointHistory.deleteMany({ where: { userId: { in: userIds } } }).catch(() => {});
      await prisma.auditLog.deleteMany({ where: { userId: { in: userIds } } }).catch(() => {});
      await prisma.user.deleteMany({ where: { id: { in: userIds } } }).catch(() => {});
    }
    if (tableIds.length > 0) {
      await prisma.restaurantTable.deleteMany({ where: { id: { in: tableIds } } }).catch(() => {});
    }
  });

  // =========================================================================
  // WAVE 1 EDGE CASES: CONCURRENT SCHEDULERS & MERGED CLUSTER PROTECTION
  // =========================================================================
  describe('Wave 1 Deep Audit — Dual Concurrent Schedulers & Merged Table Release', () => {
    it('Hai sweep expireOverdueReservations chạy đồng thời KHÔNG ghi trùng AuditLog & bảo vệ bàn ghép còn phiên OPEN', async () => {
      await prisma.restaurantTable.updateMany({
        where: { id: { in: [tblMerged1.id, tblMerged2.id] } },
        data: { status: 'RESERVED' },
      });

      // Mở phiên trên tblMerged1 (bàn 1 trong cụm ghép đang có khách)
      const openSess = await prisma.serviceSession.create({
        data: {
          branchId: branchQ1,
          tableId: tblMerged1.id,
          openedById: mgrQ1.id,
          guestCount: 2,
          status: 'OPEN',
        },
      });
      sessIds.push(openSess.id);

      const overdueMergedRes = await prisma.reservation.create({
        data: {
          reservationCode: `RES-FA-MRG-${runId}`,
          branchId: branchQ1,
          tableId: tblMerged1.id,
          mergedTableIds: JSON.stringify([tblMerged1.id, tblMerged2.id]),
          guestName: 'Đoàn Bàn Ghép Quá Hạn',
          guestPhone: '0901119988',
          guestCount: 8,
          reservationTime: new Date(Date.now() - 25 * 60 * 1000),
          durationMinutes: 90,
          status: 'CONFIRMED',
        },
      });
      resIds.push(overdueMergedRes.id);

      const [r1, r2] = await Promise.all([
        reservationService.expireOverdueReservations(),
        reservationService.expireOverdueReservations(),
      ]);

      // Tổng số lượng AuditLog AUTO_EXPIRE_NO_SHOW cho reservation này phải ĐÚNG BẰNG 1
      const autoLogs = await prisma.auditLog.findMany({
        where: { entityId: overdueMergedRes.id, action: 'AUTO_EXPIRE_NO_SHOW' },
      });
      expect(autoLogs.length).toBe(1);
      expect(r1.expiredCount + r2.expiredCount).toBeGreaterThanOrEqual(1);

      // tblMerged1 vẫn có phiên OPEN -> KHÔNG được giải phóng sang AVAILABLE
      const m1After = await prisma.restaurantTable.findUnique({ where: { id: tblMerged1.id } });
      expect(m1After?.status).toBe('RESERVED');

      // tblMerged2 không có phiên hay đặt bàn active nào -> ĐƯỢC giải phóng sang AVAILABLE
      const m2After = await prisma.restaurantTable.findUnique({ where: { id: tblMerged2.id } });
      expect(m2After?.status).toBe('AVAILABLE');

      await prisma.serviceSession.update({
        where: { id: openSess.id },
        data: { status: 'CLOSED', closedAt: new Date() },
      });
      await prisma.restaurantTable.updateMany({
        where: { id: { in: [tblMerged1.id, tblMerged2.id] } },
        data: { status: 'AVAILABLE' },
      });
    });
  });

  // =========================================================================
  // WAVE 2 SECURITY & MERGED TABLE CONFLICT CHECK
  // =========================================================================
  describe('Wave 2 Deep Audit — Role Matrix, Cross-Branch & Merged Cluster Conflict', () => {
    it('Từ chối chuyển sang bàn nằm trong mergedTableIds sắp tới (409) & chặn đúng RBAC/Cross-Branch', async () => {
      await prisma.restaurantTable.update({ where: { id: tblA.id }, data: { status: 'OCCUPIED' } });
      const activeSess = await prisma.serviceSession.create({
        data: { branchId: branchQ1, tableId: tblA.id, openedById: waiterQ1.id, guestCount: 2, status: 'OPEN' },
      });
      sessIds.push(activeSess.id);

      // Tạo đặt bàn ghép sắp tới (còn 20 phút nữa) chiếm [tblMerged1, tblMerged2]
      const upcomingMerged = await prisma.reservation.create({
        data: {
          reservationCode: `RES-FA-UPM-${runId}`,
          branchId: branchQ1,
          tableId: tblMerged1.id,
          mergedTableIds: JSON.stringify([tblMerged1.id, tblMerged2.id]),
          guestName: 'Khách Đặt Cụm Ghép',
          guestPhone: '0902229988',
          guestCount: 6,
          reservationTime: new Date(Date.now() + 20 * 60 * 1000),
          durationMinutes: 90,
          status: 'CONFIRMED',
        },
      });
      resIds.push(upcomingMerged.id);

      // Cố chuyển sang tblMerged2 (thành phần cụm ghép) -> 409 Conflict
      const conflictRes = await request(app)
        .post(`/api/v1/sessions/${activeSess.id}/transfer-table`)
        .set('Authorization', `Bearer ${tRecQ1}`)
        .send({ targetTableId: tblMerged2.id });
      expect(conflictRes.status).toBe(409);

      // Chặn CHEF, CASHIER, INVENTORY_MANAGER (403) & Quản lý Q3 chéo chi nhánh (403)
      for (const badToken of [tChefQ1, tCashierQ1, tInvQ1, tMgrQ3]) {
        const forbidden = await request(app)
          .post(`/api/v1/sessions/${activeSess.id}/transfer-table`)
          .set('Authorization', `Bearer ${badToken}`)
          .send({ targetTableId: tblB.id });
        expect(forbidden.status).toBe(403);
      }

      // Cho phép SUPER_ADMIN chuyển bàn hợp lệ
      const saTransfer = await request(app)
        .post(`/api/v1/sessions/${activeSess.id}/transfer-table`)
        .set('Authorization', `Bearer ${tSuperAdmin}`)
        .send({ targetTableId: tblB.id, reason: 'Super Admin hỗ trợ chuyển bàn' });
      expect(saTransfer.status).toBe(200);

      await prisma.serviceSession.update({
        where: { id: activeSess.id },
        data: { status: 'CLOSED', closedAt: new Date() },
      });
      await prisma.restaurantTable.updateMany({
        where: { id: { in: [tblA.id, tblB.id] } },
        data: { status: 'AVAILABLE' },
      });
    });
  });

  // =========================================================================
  // WAVE 5 DEEP AUDIT: CONCURRENCY, TIER PROGRESSION & FAILED PAYMENT GUARD
  // =========================================================================
  describe('Wave 5 Deep Audit — Concurrency, Membership Tier & Failed Payment Isolation', () => {
    it('Hai hóa đơn thanh toán đồng thời cộng dồn đúng điểm & nâng hạng SILVER; giao dịch FAILED không cộng điểm', async () => {
      await prisma.user.update({
        where: { id: customerConcurrentUser.id },
        data: { loyaltyPoints: 0, membershipTier: 'BRONZE' },
      });

      const mkPaidSession = async (tbl: any, qty: number) => {
        const s = await prisma.serviceSession.create({
          data: { branchId: branchQ1, tableId: tbl.id, openedById: customerConcurrentUser.id, guestCount: 2, status: 'OPEN' },
        });
        sessIds.push(s.id);
        await prisma.order.create({
          data: {
            sessionId: s.id,
            orderNumber: `ORD-CONC-${qty}-${runId}`,
            status: 'SERVED',
            createdById: customerConcurrentUser.id,
            totalEstimatedAmount: 1000000,
            orderItems: {
              create: {
                menuItemId: dish.id,
                itemName: dish.name,
                itemPrice: 1000000,
                quantity: qty,
                status: 'SERVED',
              },
            },
          },
        });
        return s.id;
      };

      const s1 = await mkPaidSession(tblA, 1); // 1,130,000 -> 113 pts
      const s2 = await mkPaidSession(tblB, 1); // 1,130,000 -> 113 pts

      await Promise.all([
        invoiceService.processPayment(
          { sessionId: s1, paymentMethod: 'CASH', cashierId: cashierQ1.id, idempotencyKey: `conc1-${runId}` },
          { role: 'CASHIER', branchId: branchQ1, email: cashierQ1.email }
        ),
        invoiceService.processPayment(
          { sessionId: s2, paymentMethod: 'CASH', cashierId: cashierQ1.id, idempotencyKey: `conc2-${runId}` },
          { role: 'CASHIER', branchId: branchQ1, email: cashierQ1.email }
        ),
      ]);

      const afterConcurrent = await prisma.user.findUnique({ where: { id: customerConcurrentUser.id } });
      expect(afterConcurrent?.loyaltyPoints).toBe(226); // 113 + 113, không lost-update
      expect(afterConcurrent?.membershipTier).toBe('SILVER'); // >= 200 pts

      // Kiểm tra giao dịch thất bại (hóa đơn có món PENDING bị reject -> 0 điểm)
      const failSess = await prisma.serviceSession.create({
        data: { branchId: branchQ1, tableId: tblA.id, openedById: customerConcurrentUser.id, guestCount: 2, status: 'OPEN' },
      });
      sessIds.push(failSess.id);
      await prisma.order.create({
        data: {
          sessionId: failSess.id,
          orderNumber: `ORD-FAIL-${runId}`,
          status: 'PENDING',
          createdById: customerConcurrentUser.id,
          totalEstimatedAmount: 500000,
          orderItems: {
            create: { menuItemId: dish.id, itemName: dish.name, itemPrice: 500000, quantity: 1, status: 'PENDING' },
          },
        },
      });
      await expect(
        invoiceService.processPayment(
          { sessionId: failSess.id, paymentMethod: 'CASH', cashierId: cashierQ1.id },
          { role: 'CASHIER', branchId: branchQ1, email: cashierQ1.email }
        )
      ).rejects.toThrow();

      const afterFail = await prisma.user.findUnique({ where: { id: customerConcurrentUser.id } });
      expect(afterFail?.loyaltyPoints).toBe(226);

      await prisma.serviceSession.update({
        where: { id: failSess.id },
        data: { status: 'CLOSED', closedAt: new Date() },
      });
      await prisma.restaurantTable.updateMany({
        where: { id: { in: [tblA.id, tblB.id] } },
        data: { status: 'AVAILABLE' },
      });
    });
  });

  // =========================================================================
  // WAVE 6: FRONTEND DEBOUNCE & UNMOUNT CLEANUP WITH FAKE TIMERS
  // =========================================================================
  describe('Wave 6 Audit — Debounce Realtime Dashboard (Fake Timers & Pending Queue)', () => {
    it('Gộp 10 sự kiện liên tiếp thành 1 fetch sau 700ms, xử lý pending khi đang fetch, không debounce payment & cleanup khi dispose()', async () => {
      vi.useFakeTimers();
      try {
        let resolves: Array<() => void> = [];
        let callCount = 0;

        const controller = createDebouncedRealtimeController(() => {
          callCount += 1;
          return new Promise<void>((res) => {
            resolves.push(res);
          });
        }, 700);

        // 1. Bắn 10 sự kiện kitchen:item_updated trong vòng 200ms
        for (let i = 0; i < 10; i += 1) {
          controller.scheduleDebounced();
          vi.advanceTimersByTime(20);
        }
        expect(callCount).toBe(0);

        // Đủ 700ms tính từ event cuối -> chỉ gọi đúng 1 lần
        vi.advanceTimersByTime(700);
        expect(callCount).toBe(1);
        expect(controller.getState().isFetching).toBe(true);

        // 2. Trong lúc fetch 1 chưa xong, có sự kiện mới -> queued 1 lần
        controller.scheduleDebounced();
        vi.advanceTimersByTime(700);
        expect(callCount).toBe(1);
        expect(controller.getState().hasPendingRefresh).toBe(true);

        // Hoàn tất fetch 1 -> tự động chạy fetch 2 ngay để không mất state cuối
        resolves.shift()?.();
        await Promise.resolve();
        expect(callCount).toBe(2);

        // Hoàn tất fetch 2
        resolves.shift()?.();
        await Promise.resolve();
        expect(controller.getState().isFetching).toBe(false);

        // 3. Sự kiện payment:completed (triggerImmediate) hủy timer debounce & chạy tức thì
        controller.scheduleDebounced();
        expect(controller.getState().hasActiveTimer).toBe(true);
        controller.triggerImmediate();
        expect(controller.getState().hasActiveTimer).toBe(false);
        expect(callCount).toBe(3);

        resolves.shift()?.();
        await Promise.resolve();

        // 4. Rời trang -> dispose() hủy timer chưa chạy, không phát sinh call thừa
        controller.scheduleDebounced();
        controller.dispose();
        vi.advanceTimersByTime(2000);
        expect(callCount).toBe(3);
        expect(controller.getState().disposed).toBe(true);
      } finally {
        vi.useRealTimers();
      }
    });
  });

  // =========================================================================
  // WAVE 7: OTP NORMALIZATION EQUIVALENCE & 5-ISSUES/15-MIN CAP
  // =========================================================================
  describe('Wave 7 Deep Audit — Email/Phone Normalization & 15-Minute Rate Cap', () => {
    it('Không thể lách giới hạn OTP bằng cách đổi chữ hoa/thường email; vượt 5 lần/15p bị chặn', async () => {
      const prev = process.env.ENFORCE_OTP_RATE_LIMIT;
      process.env.ENFORCE_OTP_RATE_LIMIT = 'true';
      vi.useFakeTimers({ toFake: ['Date'] });
      vi.setSystemTime(new Date('2026-12-28T12:00:00Z'));

      try {
        const baseEmail = `NormTest_${runId}@Gmail.com`;
        for (let i = 0; i < 5; i += 1) {
          const target = i % 2 === 0 ? baseEmail.toLowerCase() : ` ${baseEmail.toUpperCase()} `;
          const r = await request(app)
            .post('/api/v1/auth/register/send-code')
            .send({ channel: 'EMAIL', target });
          expect(r.status).toBe(200);
          // Vượt cooldown 30s nhưng vẫn trong cửa sổ 15 phút
          vi.advanceTimersByTime(35 * 1000);
        }

        // Lần thứ 6 trong vòng 15 phút -> bị chặn 400
        const sixth = await request(app)
          .post('/api/v1/auth/register/send-code')
          .send({ channel: 'EMAIL', target: baseEmail });
        expect(sixth.status).toBe(400);
        expect(sixth.body.message).toContain('quá nhiều lần');
      } finally {
        vi.useRealTimers();
        if (prev === undefined) delete process.env.ENFORCE_OTP_RATE_LIMIT;
        else process.env.ENFORCE_OTP_RATE_LIMIT = prev;
      }
    });
  });

  // =========================================================================
  // SECTION X: KIỂM THỬ XUYÊN SUỐT NGHIỆP VỤ 15 BƯỚC LIÊN HOÀN
  // =========================================================================
  describe('Section X — 15-Step Cross-Module E2E Lifecycle', () => {
    it('Đặt bàn cọc -> Xác nhận cọc -> Check-in -> Chuyển bàn -> Gọi món -> Bếp -> Voucher & Thanh toán -> Cộng điểm -> Hoàn tiền một phần -> Thu hồi điểm', async () => {
      // Reset điểm khách hàng về 0 trước chuỗi E2E
      await prisma.user.update({
        where: { id: customerUser.id },
        data: { loyaltyPoints: 0, membershipTier: 'BRONZE' },
      });

      const vch = await prisma.voucher.create({
        data: {
          code: `E2E15-${runId}`,
          description: 'Voucher kiểm thử 15 bước',
          discountAmount: 50000,
          minOrderValue: 100000,
          maxUsage: 5,
          startDate: new Date(Date.now() - 86400000),
          endDate: new Date(Date.now() + 86400000),
          isActive: true,
        },
      });
      voucherIds.push(vch.id);

      // 1-2. Khách đặt bàn 6 người -> PENDING, cọc 200.000đ
      const resResp = await request(app)
        .post('/api/v1/reservations')
        .set('Authorization', `Bearer ${tCustomer}`)
        .send({
          branchId: branchQ1,
          tableId: tblA.id,
          guestName: customerUser.fullName,
          guestPhone: '0901239876',
          guestCount: 6,
          reservationTime: futureOpenIso(25, 19, 0),
          durationMinutes: 90,
        });
      expect(resResp.status).toBe(201);
      const reservationId = resResp.body.data.id;
      resIds.push(reservationId);
      expect(resResp.body.data.status).toBe('PENDING');
      expect(Number(resResp.body.data.depositAmount)).toBe(200000);
      expect(resResp.body.data.depositPaid).toBe(false);

      // 3. Nhân viên xác nhận tiền cọc -> CONFIRMED, depositPaid = true
      const depResp = await request(app)
        .post(`/api/v1/reservations/${reservationId}/confirm-deposit`)
        .set('Authorization', `Bearer ${tRecQ1}`)
        .send({ mode: 'PAID', paymentReference: `CK-E2E-${runId}` });
      expect(depResp.status).toBe(200);
      expect(depResp.body.data.status).toBe('CONFIRMED');
      expect(depResp.body.data.depositPaid).toBe(true);

      // 4-5. Đưa về cận giờ 20p & Lễ tân check-in -> ServiceSession OPEN tại tblA
      await prisma.reservation.update({
        where: { id: reservationId },
        data: { reservationTime: new Date(Date.now() + 20 * 60 * 1000) },
      });
      const ciResp = await request(app)
        .post(`/api/v1/reservations/${reservationId}/check-in`)
        .set('Authorization', `Bearer ${tRecQ1}`)
        .send({});
      expect(ciResp.status).toBe(200);
      const sessionId = ciResp.body.data.session.id;
      sessIds.push(sessionId);

      // 6. Chuyển bàn từ tblA -> tblB (tblA -> CLEANING, tblB -> OCCUPIED)
      await prisma.restaurantTable.update({ where: { id: tblB.id }, data: { status: 'AVAILABLE' } });
      const trResp = await request(app)
        .post(`/api/v1/sessions/${sessionId}/transfer-table`)
        .set('Authorization', `Bearer ${tWaiterQ1}`)
        .send({ targetTableId: tblB.id, reason: 'Đoàn cần bàn rộng hơn' });
      expect(trResp.status).toBe(200);
      expect(trResp.body.data.fromTable.status).toBe('CLEANING');
      expect(trResp.body.data.toTable.status).toBe('OCCUPIED');

      // 7. Gọi món (tổng món >= 500k để sau trừ cọc 200k + voucher 50k vẫn dư thanh toán)
      const unitPrice = Number(dish.basePrice);
      const qty = Math.max(4, Math.ceil(600000 / Math.max(1, unitPrice)));
      const ordResp = await request(app)
        .post('/api/v1/orders')
        .set('Authorization', `Bearer ${tWaiterQ1}`)
        .send({
          sessionId,
          items: [{ menuItemId: dish.id, quantity: qty, notes: 'Không cay' }],
        });
      expect(ordResp.status).toBe(201);
      const orderItemId = ordResp.body.data.orderItems[0].id;

      // 8. Bếp & Phục vụ hoàn thành món: PENDING -> COOKING -> READY -> SERVED
      for (const st of ['COOKING', 'READY']) {
        const kResp = await request(app)
          .patch(`/api/v1/orders/items/${orderItemId}/status`)
          .set('Authorization', `Bearer ${tChefQ1}`)
          .send({ status: st });
        expect(kResp.status).toBe(200);
      }
      const srvResp = await request(app)
        .patch(`/api/v1/orders/items/${orderItemId}/status`)
        .set('Authorization', `Bearer ${tWaiterQ1}`)
        .send({ status: 'SERVED' });
      expect(srvResp.status).toBe(200);

      // 9-11. Thu ngân tính bill áp voucher & thanh toán PAID
      const billResp = await request(app)
        .get(`/api/v1/invoices/calculate/${sessionId}?voucherCode=${vch.code}`)
        .set('Authorization', `Bearer ${tCashierQ1}`);
      expect(billResp.status).toBe(200);
      expect(billResp.body.data.depositDeducted).toBe(200000);
      expect(billResp.body.data.discountAmount).toBe(50000);

      const expectedSubtotal = unitPrice * qty;
      const expectedTax = Math.round(expectedSubtotal * 0.08);
      const expectedFee = Math.round(expectedSubtotal * 0.05);
      const expectedFinal = expectedSubtotal + expectedTax + expectedFee - 50000 - 200000;
      expect(billResp.body.data.finalAmount).toBe(expectedFinal);

      const payResp = await request(app)
        .post('/api/v1/invoices/pay')
        .set('Authorization', `Bearer ${tCashierQ1}`)
        .send({
          sessionId,
          paymentMethod: 'CASH',
          voucherCode: vch.code,
          idempotencyKey: `e2e15-pay-${runId}`,
        });
      expect(payResp.status).toBe(200);
      const invoice = payResp.body.data;
      expect(invoice.status).toBe('PAID');
      expect(Number(invoice.finalAmount)).toBe(expectedFinal);

      // 12. Cộng điểm thành viên theo số tiền thực trả
      const expectedPoints = Math.floor(expectedFinal / 10000);
      const cusAfterPay = await prisma.user.findUnique({ where: { id: customerUser.id } });
      expect(cusAfterPay?.loyaltyPoints).toBe(expectedPoints);

      // 13-14. Hoàn tiền một phần (50%) -> thu hồi điểm tương ứng
      await prisma.$transaction(async (tx) => {
        await clawbackLoyaltyPointsOnRefundInTx(tx, {
          invoiceId: invoice.id,
          invoiceNumber: invoice.invoiceNumber,
          refundedAmountVnd: expectedFinal * 0.5,
          originalFinalAmountVnd: expectedFinal,
          refundReference: `E2E15-PART-${runId}`,
        });
      });

      const expectedRevoked = Math.round(expectedPoints * 0.5);
      const cusAfterPartial = await prisma.user.findUnique({ where: { id: customerUser.id } });
      expect(cusAfterPartial?.loyaltyPoints).toBe(expectedPoints - expectedRevoked);

      // 15. Kiểm tra liên kết nhất quán Reservation / ServiceSession / Table / AuditLog / LoyaltyPointHistory
      const [dbRes, dbSess, dbTblB, dbLogs, dbLoyalty] = await Promise.all([
        prisma.reservation.findUnique({ where: { id: reservationId } }),
        prisma.serviceSession.findUnique({ where: { id: sessionId } }),
        prisma.restaurantTable.findUnique({ where: { id: tblB.id } }),
        prisma.auditLog.findMany({ where: { entityId: { in: [reservationId, sessionId, invoice.id] } } }),
        prisma.loyaltyPointHistory.findMany({ where: { userId: customerUser.id } }),
      ]);

      expect(dbRes?.status).toBe('COMPLETED');
      expect(dbSess?.status).toBe('CLOSED');
      expect(dbTblB?.status).toBe('CLEANING');
      expect(dbLogs.length).toBeGreaterThanOrEqual(4); // confirm-deposit, check-in, transfer, pos-payment
      expect(dbLoyalty.some((l) => l.type === 'EARN' && l.points === expectedPoints)).toBe(true);
      expect(dbLoyalty.some((l) => l.type === 'REVOKE' && l.points === -expectedRevoked)).toBe(true);

      await prisma.restaurantTable.updateMany({
        where: { id: { in: [tblA.id, tblB.id] } },
        data: { status: 'AVAILABLE' },
      });
    });
  });
});

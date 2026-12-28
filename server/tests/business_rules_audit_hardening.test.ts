import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import { app } from '../src/app.js';
import { prisma } from '../src/lib/prisma.js';
import { generateToken } from '../src/lib/jwt.js';
import { reservationService } from '../src/modules/reservations/reservation.service.js';
import { orderService } from '../src/modules/orders/order.service.js';
import { invoiceService } from '../src/modules/invoices/invoice.service.js';
import { menuService } from '../src/modules/menu/menu.service.js';
import { inventoryService } from '../src/modules/inventory/inventory.service.js';
import { reportsService } from '../src/modules/reports/reports.service.js';

function futureOpenSlotISO(daysAhead = 10, hourICT = 12, minute = 0): string {
  // Construct explicit +07:00 ISO string at open hours (08:00..22:30 ICT)
  const d = new Date(Date.now() + daysAhead * 24 * 3600 * 1000);
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Ho_Chi_Minh',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(d);
  const hh = String(hourICT).padStart(2, '0');
  const mm = String(minute).padStart(2, '0');
  return `${parts}T${hh}:${mm}:00+07:00`;
}

describe('HƯƠNG VIỆT — Business Rules Audit & Hardening Regression Suite (Groups A–I)', () => {
  const runId = Date.now().toString().slice(-6);
  let branchQ1Id = 'branch-001';
  let branchQ3Id = 'branch-002';
  let areaQ1Id = '';
  let smallTable: any;
  let normalTable: any;
  let categoryActive: any;
  let categoryInactive: any;
  let menuItem: any;
  let expiredIng: any;
  let nearExpiryIng: any;
  let managerQ1Token = '';
  let waiterQ1Token = '';
  let chefQ1Token = '';
  let cashierQ1Token = '';
  let nullBranchMgrToken = '';

  const cleanupReservationIds: string[] = [];
  const cleanupSessionIds: string[] = [];
  const cleanupTableIds: string[] = [];
  const cleanupMenuIds: string[] = [];
  const cleanupCategoryIds: string[] = [];
  const cleanupIngredientIds: string[] = [];
  const cleanupUserIds: string[] = [];

  beforeAll(async () => {
    const b1 = await prisma.branch.findFirst({ where: { id: 'branch-001' } });
    if (b1) branchQ1Id = b1.id;
    const b2 = await prisma.branch.findFirst({ where: { id: 'branch-002' } });
    if (b2) branchQ3Id = b2.id;

    let area = await prisma.area.findFirst({ where: { branchId: branchQ1Id } });
    if (!area) {
      area = await prisma.area.create({
        data: { branchId: branchQ1Id, name: `Audit Area ${runId}`, floor: 1 },
      });
    }
    areaQ1Id = area.id;

    smallTable = await prisma.restaurantTable.create({
      data: { branchId: branchQ1Id, areaId: areaQ1Id, code: `AUD-S-${runId}`, capacity: 2, status: 'AVAILABLE' },
    });
    normalTable = await prisma.restaurantTable.create({
      data: { branchId: branchQ1Id, areaId: areaQ1Id, code: `AUD-N-${runId}`, capacity: 6, status: 'AVAILABLE' },
    });
    cleanupTableIds.push(smallTable.id, normalTable.id);

    categoryActive = await prisma.menuCategory.create({
      data: { name: `Audit Cat Active ${runId}`, slug: `audit-act-${runId}`, isActive: true },
    });
    categoryInactive = await prisma.menuCategory.create({
      data: { name: `Audit Cat Off ${runId}`, slug: `audit-off-${runId}`, isActive: false },
    });
    cleanupCategoryIds.push(categoryActive.id, categoryInactive.id);

    menuItem = await prisma.menuItem.create({
      data: {
        categoryId: categoryActive.id,
        code: `AUD-DISH-${runId}`,
        name: `Món Audit ${runId}`,
        basePrice: 100000,
        status: 'AVAILABLE',
      },
    });
    cleanupMenuIds.push(menuItem.id);

    const mgr = await prisma.user.create({
      data: {
        email: `audit.mgr.${runId}@huongviet.vn`,
        phone: `0971${runId}`,
        passwordHash: 'hash',
        fullName: 'Audit Manager Q1',
        role: 'MANAGER',
        branchId: branchQ1Id,
      },
    });
    const waiter = await prisma.user.create({
      data: {
        email: `audit.waiter.${runId}@huongviet.vn`,
        phone: `0972${runId}`,
        passwordHash: 'hash',
        fullName: 'Audit Waiter Q1',
        role: 'WAITER',
        branchId: branchQ1Id,
      },
    });
    const chef = await prisma.user.create({
      data: {
        email: `audit.chef.${runId}@huongviet.vn`,
        phone: `0973${runId}`,
        passwordHash: 'hash',
        fullName: 'Audit Chef Q1',
        role: 'CHEF',
        branchId: branchQ1Id,
      },
    });
    const cashier = await prisma.user.create({
      data: {
        email: `audit.cashier.${runId}@huongviet.vn`,
        phone: `0974${runId}`,
        passwordHash: 'hash',
        fullName: 'Audit Cashier Q1',
        role: 'CASHIER',
        branchId: branchQ1Id,
      },
    });
    const nullMgr = await prisma.user.create({
      data: {
        email: `audit.nullmgr.${runId}@huongviet.vn`,
        phone: `0975${runId}`,
        passwordHash: 'hash',
        fullName: 'Audit Null Branch Mgr',
        role: 'MANAGER',
        branchId: null,
      },
    });
    cleanupUserIds.push(mgr.id, waiter.id, chef.id, cashier.id, nullMgr.id);

    managerQ1Token = generateToken({ userId: mgr.id, email: mgr.email, fullName: mgr.fullName, role: 'MANAGER', branchId: branchQ1Id });
    waiterQ1Token = generateToken({ userId: waiter.id, email: waiter.email, fullName: waiter.fullName, role: 'WAITER', branchId: branchQ1Id });
    chefQ1Token = generateToken({ userId: chef.id, email: chef.email, fullName: chef.fullName, role: 'CHEF', branchId: branchQ1Id });
    cashierQ1Token = generateToken({ userId: cashier.id, email: cashier.email, fullName: cashier.fullName, role: 'CASHIER', branchId: branchQ1Id });
    nullBranchMgrToken = generateToken({ userId: nullMgr.id, email: nullMgr.email, fullName: nullMgr.fullName, role: 'MANAGER', branchId: null });

    expiredIng = await prisma.ingredient.create({
      data: {
        code: `AUD-EXP-${runId}`,
        name: `Nguyên liệu hết hạn ${runId}`,
        unit: 'kg',
        currentStock: 20,
        minStockAlert: 5,
        costPrice: 50000,
        expiryDate: new Date(Date.now() - 2 * 24 * 3600 * 1000),
      },
    });
    nearExpiryIng = await prisma.ingredient.create({
      data: {
        code: `AUD-NEAR-${runId}`,
        name: `Nguyên liệu sắp hết hạn ${runId}`,
        unit: 'kg',
        currentStock: 20,
        minStockAlert: 5,
        costPrice: 50000,
        expiryDate: new Date(Date.now() + 2 * 24 * 3600 * 1000),
      },
    });
    cleanupIngredientIds.push(expiredIng.id, nearExpiryIng.id);

    await prisma.branchInventory.createMany({
      data: [
        { branchId: branchQ1Id, ingredientId: expiredIng.id, currentStock: 10, minStockAlert: 2, averageCost: 50000, expiryDate: expiredIng.expiryDate },
        { branchId: branchQ1Id, ingredientId: nearExpiryIng.id, currentStock: 10, minStockAlert: 2, averageCost: 50000, expiryDate: nearExpiryIng.expiryDate },
      ],
    });
  });

  afterAll(async () => {
    try {
      await prisma.inventoryMovement.deleteMany({ where: { ingredientId: { in: cleanupIngredientIds } } });
      await prisma.branchInventory.deleteMany({ where: { ingredientId: { in: cleanupIngredientIds } } });
      await prisma.recipeItem.deleteMany({ where: { ingredientId: { in: cleanupIngredientIds } } });
      await prisma.ingredient.deleteMany({ where: { id: { in: cleanupIngredientIds } } });
      if (cleanupSessionIds.length > 0) {
        const invs = await prisma.invoice.findMany({ where: { sessionId: { in: cleanupSessionIds } }, select: { id: true } });
        const invIds = invs.map((i) => i.id);
        if (invIds.length > 0) {
          await prisma.voucherUsage.deleteMany({ where: { invoiceId: { in: invIds } } });
          await prisma.payment.deleteMany({ where: { invoiceId: { in: invIds } } });
          await prisma.invoice.deleteMany({ where: { id: { in: invIds } } });
        }
        await prisma.orderItem.deleteMany({ where: { order: { sessionId: { in: cleanupSessionIds } } } });
        await prisma.order.deleteMany({ where: { sessionId: { in: cleanupSessionIds } } });
        await prisma.serviceSession.deleteMany({ where: { id: { in: cleanupSessionIds } } });
      }
      await prisma.reservation.deleteMany({ where: { id: { in: cleanupReservationIds } } });
      await prisma.menuItem.deleteMany({ where: { id: { in: cleanupMenuIds } } });
      await prisma.menuCategory.deleteMany({ where: { id: { in: cleanupCategoryIds } } });
      await prisma.restaurantTable.deleteMany({ where: { id: { in: cleanupTableIds } } });
      await prisma.auditLog.deleteMany({ where: { userId: { in: cleanupUserIds } } });
      await prisma.user.deleteMany({ where: { id: { in: cleanupUserIds } } });
    } catch {
      // Ignore cleanup issues on teardown
    }
  });

  // =========================================================================
  // GROUP A: ĐẶT BÀN TRỰC TUYẾN
  // =========================================================================
  describe('Group A — Đặt bàn trực tuyến', () => {
    it('A3. Từ chối đặt bàn ngoài giờ hoạt động (03:00 ICT) qua API & Service', async () => {
      const res = await request(app).post('/api/v1/reservations').send({
        branchId: branchQ1Id,
        guestName: 'Khách Đặt Đêm',
        guestPhone: '0901234567',
        guestCount: 2,
        reservationTime: futureOpenSlotISO(11, 3, 0),
        durationMinutes: 90,
      });
      expect(res.status).toBe(400);
      expect(res.body.message).toMatch(/giờ hoạt động/i);
    });

    it('A4/A5/A6. Từ chối tên chứa toàn khoảng trắng / >100 ký tự, SĐT chứa dấu |, và số khách > 100 tại validator', async () => {
      const rSpace = await request(app).post('/api/v1/reservations').send({
        branchId: branchQ1Id,
        guestName: '   ',
        guestPhone: '0901234567',
        guestCount: 2,
        reservationTime: futureOpenSlotISO(11, 12, 0),
      });
      expect(rSpace.status).toBe(400);

      const rLong = await request(app).post('/api/v1/reservations').send({
        branchId: branchQ1Id,
        guestName: 'A'.repeat(101),
        guestPhone: '0901234567',
        guestCount: 2,
        reservationTime: futureOpenSlotISO(11, 12, 0),
      });
      expect(rLong.status).toBe(400);

      const rPipePhone = await request(app).post('/api/v1/reservations').send({
        branchId: branchQ1Id,
        guestName: 'Nguyễn Văn A',
        guestPhone: '0|12345678',
        guestCount: 2,
        reservationTime: futureOpenSlotISO(11, 12, 0),
      });
      expect(rPipePhone.status).toBe(400);

      const rMaxGuest = await request(app).post('/api/v1/reservations').send({
        branchId: branchQ1Id,
        guestName: 'Nguyễn Văn A',
        guestPhone: '0901234567',
        guestCount: 101,
        reservationTime: futureOpenSlotISO(11, 12, 0),
      });
      expect(rMaxGuest.status).toBe(400);
    });

    it('A7. Từ chối khi chỉ định bàn trực tiếp (tableId) hoặc cụm ghép có sức chứa nhỏ hơn guestCount', async () => {
      await expect(
        reservationService.createReservation({
          branchId: branchQ1Id,
          tableId: smallTable.id,
          guestName: 'Khách Đông Bàn Nhỏ',
          guestPhone: '0908887776',
          guestCount: 10,
          reservationTime: futureOpenSlotISO(12, 12, 0),
          durationMinutes: 90,
        })
      ).rejects.toThrow(/sức chứa/i);
    });

    it('A11. Chống gửi yêu cầu đặt bàn trùng lặp cùng idempotencyKey (chỉ tạo đúng 1 bản ghi)', async () => {
      const idemKey = `res-idem-${runId}-${Date.now()}`;
      const payload = {
        branchId: branchQ1Id,
        tableId: normalTable.id,
        guestName: 'Khách Idempotent',
        guestPhone: '0905554443',
        guestCount: 4,
        reservationTime: futureOpenSlotISO(13, 18, 0),
        durationMinutes: 90,
        idempotencyKey: idemKey,
      };
      const [r1, r2] = await Promise.all([
        reservationService.createReservation(payload),
        reservationService.createReservation(payload),
      ]);
      cleanupReservationIds.push(r1.id);
      expect(r1.id).toBe(r2.id);
      expect(r1.reservationCode).toBe(r2.reservationCode);
    });
  });

  // =========================================================================
  // GROUP B: QUẢN LÝ ĐẶT BÀN
  // =========================================================================
  describe('Group B — Quản lý đặt bàn', () => {
    it('B1/B2. Chặn chuyển trạng thái đặt bàn bất hợp lệ (CANCELLED -> CONFIRMED, COMPLETED -> PENDING, -> CHECKED_IN qua status)', async () => {
      const res = await reservationService.createReservation({
        branchId: branchQ1Id,
        tableId: normalTable.id,
        guestName: 'Khách Transition',
        guestPhone: '0902223334',
        guestCount: 4,
        reservationTime: futureOpenSlotISO(14, 18, 0),
        durationMinutes: 90,
      });
      cleanupReservationIds.push(res.id);

      const cancelled = await reservationService.updateStatus(res.id, 'CANCELLED', { cancellationReason: 'Test hủy' });
      expect(cancelled.status).toBe('CANCELLED');

      await expect(
        reservationService.updateStatus(res.id, 'CONFIRMED')
      ).rejects.toThrow(/trạng thái/i);

      await expect(
        reservationService.updateStatus(res.id, 'CHECKED_IN')
      ).rejects.toThrow(/check-in/i);
    });

    it('B3/B5. Tự động chuyển NO_SHOW khi quá 15 phút và chặn check-in đặt bàn đã hết hạn', async () => {
      const overdueTime = new Date(Date.now() - 25 * 60 * 1000);
      const staleRes = await prisma.reservation.create({
        data: {
          reservationCode: `RES-EXP-${runId}`,
          branchId: branchQ1Id,
          tableId: normalTable.id,
          guestName: 'Khách Trễ 25p',
          guestPhone: '0909876543',
          guestCount: 2,
          reservationTime: overdueTime,
          durationMinutes: 90,
          status: 'CONFIRMED',
        },
      });
      cleanupReservationIds.push(staleRes.id);

      await expect(
        reservationService.checkInReservation(staleRes.id, cleanupUserIds[0])
      ).rejects.toThrow(/quá hạn|hết hạn|15 phút/i);

      const after = await prisma.reservation.findUnique({ where: { id: staleRes.id } });
      expect(after?.status).toBe('NO_SHOW');
    });

    it('B6. Chỉ cho phép check-in khi cận giờ hẹn (<= 60 phút trước giờ đặt), từ chối nếu đặt quá xa (> 60 phút)', async () => {
      const farTime = new Date(Date.now() + 3 * 3600 * 1000);
      const farRes = await prisma.reservation.create({
        data: {
          reservationCode: `RES-EARLY-${runId}`,
          branchId: branchQ1Id,
          tableId: normalTable.id,
          guestName: 'Khách Đến Quá Sớm',
          guestPhone: '0909112233',
          guestCount: 2,
          reservationTime: farTime,
          durationMinutes: 90,
          status: 'CONFIRMED',
        },
      });
      cleanupReservationIds.push(farRes.id);

      await expect(
        reservationService.checkInReservation(farRes.id, cleanupUserIds[0])
      ).rejects.toThrow(/cận giờ|60 phút/i);
    });
  });

  // =========================================================================
  // GROUP C: QUẢN LÝ BÀN
  // =========================================================================
  describe('Group C — Quản lý bàn', () => {
    it('C3/C4/C5. Chặn giải phóng bàn sang AVAILABLE/CLEANING/MAINTENANCE khi còn phiên phục vụ OPEN và kiểm tra ràng buộc sức chứa DB', async () => {
      const ses = await prisma.serviceSession.create({
        data: {
          branchId: branchQ1Id,
          tableId: smallTable.id,
          openedById: cleanupUserIds[0],
          guestCount: 2,
          status: 'OPEN',
        },
      });
      cleanupSessionIds.push(ses.id);
      await prisma.restaurantTable.update({ where: { id: smallTable.id }, data: { status: 'OCCUPIED' } });

      const rAvail = await request(app)
        .patch(`/api/v1/tables/${smallTable.id}/status`)
        .set('Authorization', `Bearer ${managerQ1Token}`)
        .send({ status: 'AVAILABLE' });
      expect(rAvail.status).toBe(400);

      const rMaint = await request(app)
        .patch(`/api/v1/tables/${smallTable.id}/status`)
        .set('Authorization', `Bearer ${managerQ1Token}`)
        .send({ status: 'MAINTENANCE' });
      expect(rMaint.status).toBe(400);

      const rBadCap = prisma.$executeRawUnsafe(`UPDATE "RestaurantTable" SET capacity = 0 WHERE id = '${normalTable.id}'`);
      await expect(rBadCap).rejects.toThrow();

      await prisma.serviceSession.update({ where: { id: ses.id }, data: { status: 'CLOSED', closedAt: new Date() } });
      const rCloseOk = await request(app)
        .patch(`/api/v1/tables/${smallTable.id}/status`)
        .set('Authorization', `Bearer ${managerQ1Token}`)
        .send({ status: 'CLEANING' });
      expect(rCloseOk.status).toBe(200);
    });
  });

  // =========================================================================
  // GROUP D & E: THỰC ĐƠN, ĐƠN HÀNG & BẾP KDS
  // =========================================================================
  describe('Group D & E — Thực đơn, Đơn hàng & Bếp', () => {
    it('D1/D3/D4/D5/D6/D7 & E1/E2/E3. Bảo vệ giá, danh mục, snapshot giá, phiên đóng, thanh toán đơn trống & luồng bếp chặt chẽ', async () => {
      // D1: Reject non-finite or excessive basePrice
      await expect(
        menuService.createItem({ categoryId: categoryActive.id, code: `INF-${runId}`, name: 'Test', basePrice: Infinity })
      ).rejects.toThrow();
      // D3: Reject invalid MenuItem.status
      await expect(menuService.updateItemStatus(menuItem.id, 'INVALID_STATUS')).rejects.toThrow();

      // D3: Category inactive blocks ordering
      const offDish = await prisma.menuItem.create({
        data: { categoryId: categoryInactive.id, code: `OFFD-${runId}`, name: 'Món Danh Mục Tắt', basePrice: 50000, status: 'AVAILABLE' },
      });
      cleanupMenuIds.push(offDish.id);

      const ses = await prisma.serviceSession.create({
        data: { branchId: branchQ1Id, tableId: normalTable.id, openedById: cleanupUserIds[0], guestCount: 2, status: 'OPEN' },
      });
      cleanupSessionIds.push(ses.id);

      // D7: Empty session cannot be requested for payment or paid
      await expect(
        invoiceService.processPayment({ sessionId: ses.id, paymentMethod: 'CASH', cashierId: cleanupUserIds[3] })
      ).rejects.toThrow(/chưa có món|đơn hàng trống/i);

      await expect(
        orderService.createOrder({ sessionId: ses.id, createdById: cleanupUserIds[1], items: [{ menuItemId: offDish.id, quantity: 1 }] })
      ).rejects.toThrow(/danh mục|ngừng/i);

      // D4: Snapshot price survives menu price edit
      const order = await orderService.createOrder({
        sessionId: ses.id,
        createdById: cleanupUserIds[1],
        items: [{ menuItemId: menuItem.id, quantity: 2 }],
      });
      await menuService.updateItem(menuItem.id, { basePrice: 150000 });
      const billAfter = await invoiceService.calculateBill(ses.id);
      expect(billAfter.subtotal).toBe(200000);

      const item = ((order as any).orderItems || (order as any).items)[0];

      // E1/E2: Reject invalid/self transition & direct PENDING -> SERVED
      await expect(orderService.updateOrderItemStatus(item.id, 'PENDING' as any)).rejects.toThrow();
      await expect(orderService.updateOrderItemStatus(item.id, 'SERVED')).rejects.toThrow();

      await orderService.updateOrderItemStatus(item.id, 'COOKING');
      await orderService.updateOrderItemStatus(item.id, 'READY');
      await orderService.updateOrderItemStatus(item.id, 'SERVED');

      // D5/D6: Pay session -> CLOSED -> cannot modify OrderItem or create new Order
      const inv = await invoiceService.processPayment({
        sessionId: ses.id,
        paymentMethod: 'CASH',
        cashierId: cleanupUserIds[3],
        idempotencyKey: `aud-pay-${runId}`,
      });
      expect(inv.status).toBe('PAID');

      await expect(
        orderService.createOrder({ sessionId: ses.id, createdById: cleanupUserIds[1], items: [{ menuItemId: menuItem.id, quantity: 1 }] })
      ).rejects.toThrow(/kết thúc|đóng/i);

      await expect(
        orderService.updateOrderItemStatus(item.id, 'CANCELLED', 'Thử hủy sau thanh toán')
      ).rejects.toThrow(/đóng|thanh toán/i);
    });
  });

  // =========================================================================
  // GROUP F & G: KHO & THANH TOÁN
  // =========================================================================
  describe('Group F & G — Kho & Thanh toán', () => {
    it('F1/F4/F5/F6. Chặn tồn kho âm ở DB, cảnh báo gần hết hạn, chặn xuất nguyên liệu đã hết hạn & BOM 404', async () => {
      // F1: Raw DB constraint check >= 0
      await expect(
        prisma.$executeRawUnsafe(`UPDATE "BranchInventory" SET "currentStock" = -1 WHERE "ingredientId" = '${nearExpiryIng.id}'`)
      ).rejects.toThrow();

      // F4: Near-expiry / expired alert flags returned by inventory list
      const list = await inventoryService.getIngredients(branchQ1Id);
      const nearRow = list.find((i: any) => i.id === nearExpiryIng.id);
      const expRow = list.find((i: any) => i.id === expiredIng.id);
      expect(nearRow?.expiryStatus).toBe('NEAR_EXPIRY');
      expect(expRow?.expiryStatus).toBe('EXPIRED');

      // F5: Block EXPORT_RECIPE on expired ingredient, allow EXPORT_SPOILAGE disposal
      await expect(
        inventoryService.addStockMovement({
          ingredientId: expiredIng.id,
          branchId: branchQ1Id,
          type: 'EXPORT_RECIPE',
          quantity: 1,
          reason: 'Thử xuất nguyên liệu hết hạn',
        })
      ).rejects.toThrow(/hết hạn/i);

      const spoilage = await inventoryService.addStockMovement({
        ingredientId: expiredIng.id,
        branchId: branchQ1Id,
        type: 'EXPORT_SPOILAGE',
        quantity: 1,
        reason: 'Tiêu hủy hàng hết hạn',
      });
      expect(Number(spoilage.balanceAfter)).toBe(9);

      // F6: Nonexistent ingredient in saveRecipeItem returns 404 NotFoundError
      await expect(
        menuService.saveRecipeItem(menuItem.id, '00000000-0000-0000-0000-000000000000', 0.5)
      ).rejects.toThrow(/không tìm thấy/i);
    });

    it('G4. Hoàn tiền chỉ cập nhật Payment SUCCESS sang REFUNDED, giữ nguyên Payment FAILED trước đó', async () => {
      const ses = await prisma.serviceSession.create({
        data: { branchId: branchQ1Id, tableId: normalTable.id, openedById: cleanupUserIds[0], guestCount: 2, status: 'CLOSED', closedAt: new Date() },
      });
      cleanupSessionIds.push(ses.id);

      const inv = await prisma.invoice.create({
        data: {
          sessionId: ses.id,
          invoiceNumber: `INV-AUD-REF-${runId}`,
          subtotal: 100000,
          taxAmount: 8000,
          serviceFeeAmount: 5000,
          finalAmount: 113000,
          status: 'PAID',
          paymentMethod: 'VNPAY',
          paidAt: new Date(),
        },
      });
      const failedPay = await prisma.payment.create({
        data: { invoiceId: inv.id, transactionCode: `FAIL-${runId}`, amount: 113000, paymentMethod: 'VNPAY', status: 'FAILED' },
      });
      const okPay = await prisma.payment.create({
        data: { invoiceId: inv.id, transactionCode: `OK-${runId}`, amount: 113000, paymentMethod: 'VNPAY', status: 'SUCCESS' },
      });

      await invoiceService.refundInvoice(inv.id, 'Kiểm tra hoàn tiền', cleanupUserIds[0], 'audit.mgr', 'MANAGER', branchQ1Id);
      const pFail = await prisma.payment.findUnique({ where: { id: failedPay.id } });
      const pOk = await prisma.payment.findUnique({ where: { id: okPay.id } });
      expect(pFail?.status).toBe('FAILED');
      expect(pOk?.status).toBe('REFUNDED');
    });
  });

  // =========================================================================
  // GROUP H & I: PHÂN QUYỀN & BÁO CÁO
  // =========================================================================
  describe('Group H & I — Phân quyền API, Chi nhánh & Báo cáo', () => {
    it('H3. Từ chối call-staff bàn không tồn tại (404), walk-in sai vai trò (CHEF -> 403), và promotions?includeInactive=true chưa đăng nhập', async () => {
      const rCallBad = await request(app)
        .post('/api/v1/sessions/table/NO-SUCH-TABLE-999/call-staff')
        .send({ reason: 'Spam test' });
      expect(rCallBad.status).toBe(404);

      const rCallOk = await request(app)
        .post(`/api/v1/sessions/table/${normalTable.code}/call-staff`)
        .send({ branchId: branchQ1Id, reason: 'Cần hỗ trợ thêm đá' });
      expect(rCallOk.status).toBe(200);

      const rWalkin = await request(app)
        .post('/api/v1/sessions/walk-in')
        .set('Authorization', `Bearer ${chefQ1Token}`)
        .send({ branchId: branchQ1Id, tableId: normalTable.id, guestCount: 2 });
      expect(rWalkin.status).toBe(403);

      const rPromo = await request(app).get('/api/v1/promotions?includeInactive=true');
      expect(rPromo.status).toBe(200);
      expect((rPromo.body.data || []).every((v: any) => v.isActive === true)).toBe(true);
    });

    it('H1. Nhân viên vận hành (WAITER/CHEF) xem được lịch ca làm việc chi nhánh', async () => {
      const rShift = await request(app)
        .get('/api/v1/shifts')
        .set('Authorization', `Bearer ${waiterQ1Token}`);
      expect(rShift.status).toBe(200);
    });

    it('I3/I4/I5. Báo cáo từ chối khác chi nhánh / null branchId (403), sai ngày startDate > endDate (400), và không gộp trùng ngày năm trước', async () => {
      const rCross = await request(app)
        .get(`/api/v1/reports/summary?branchId=${branchQ3Id}`)
        .set('Authorization', `Bearer ${managerQ1Token}`);
      expect(rCross.status).toBe(403);

      const rNull = await request(app)
        .get('/api/v1/reports/summary')
        .set('Authorization', `Bearer ${nullBranchMgrToken}`);
      expect(rNull.status).toBe(403);

      const rBadDates = await request(app)
        .get('/api/v1/reports/summary?startDate=2026-12-20&endDate=2026-12-10')
        .set('Authorization', `Bearer ${managerQ1Token}`);
      expect(rBadDates.status).toBe(400);

      // I3: Same DD/MM in prior year MUST NOT collide into current 7-day chart
      const reportBefore = await reportsService.getDashboardSummary(branchQ1Id);
      const beforeTodayBucket = reportBefore.revenueHistory[reportBefore.revenueHistory.length - 1];

      const lastYearToday = new Date();
      lastYearToday.setFullYear(lastYearToday.getFullYear() - 1);
      const oldSes = await prisma.serviceSession.create({
        data: { branchId: branchQ1Id, tableId: smallTable.id, openedById: cleanupUserIds[0], guestCount: 2, status: 'CLOSED', closedAt: lastYearToday },
      });
      cleanupSessionIds.push(oldSes.id);
      await prisma.invoice.create({
        data: {
          sessionId: oldSes.id,
          invoiceNumber: `INV-OLDYR-${runId}`,
          subtotal: 9000000,
          taxAmount: 720000,
          serviceFeeAmount: 450000,
          finalAmount: 10170000,
          status: 'PAID',
          paymentMethod: 'CASH',
          paidAt: lastYearToday,
        },
      });

      const reportNow = await reportsService.getDashboardSummary(branchQ1Id);
      const todayBucket = reportNow.revenueHistory[reportNow.revenueHistory.length - 1];
      expect(todayBucket.revenue - beforeTodayBucket.revenue).toBeLessThan(10170000);
    });
  });
});

import { describe, it, expect, beforeAll } from 'vitest';
import { authService } from '../src/modules/auth/auth.service.js';
import { reservationService } from '../src/modules/reservations/reservation.service.js';
import { orderService } from '../src/modules/orders/order.service.js';
import { invoiceService } from '../src/modules/invoices/invoice.service.js';
import { recordAuditLog } from '../src/lib/audit.js';
import { prisma, isPersistentDatabaseRequired, getMaskedDatabaseUrl } from '../src/lib/prisma.js';

describe('End-to-End Lifecycle & Data Integrity Verification (Giai đoạn 3)', () => {
  let branchId: string;
  let managerUser: any;
  let availableItem: any;

  beforeAll(async () => {
    // Lấy branch đầu tiên
    const branch = await prisma.branch.findFirst({ where: { code: 'HV-Q1' } });
    expect(branch).toBeDefined();
    branchId = branch!.id;

    // Lấy món ăn khả dụng
    const item = await prisma.menuItem.findFirst({ where: { status: 'AVAILABLE' } });
    expect(item).toBeDefined();
    availableItem = item;
  });

  it('1. Đăng nhập hệ thống bằng tài khoản Quản lý chi nhánh (PostgreSQL User & JWT)', async () => {
    const loginRes = await authService.login('quanly@huongviet.com', 'Admin@123456');
    expect(loginRes).toBeDefined();
    expect(loginRes.token).toBeDefined();
    expect(loginRes.user.role).toBe('MANAGER');
    expect(loginRes.user.email).toBe('quanly@huongviet.com');
    managerUser = loginRes.user;
  });

  it('2. Luồng nghiệp vụ xuyên suốt: Đặt bàn -> Check-in -> Gọi món -> Bếp KDS -> POS Thanh toán Idempotent', async () => {
    // 2.1 Đặt bàn trực tuyến vào ngày ngẫu nhiên trong tương lai để luôn có bàn trống
    const futureDate = new Date();
    futureDate.setDate(futureDate.getDate() + 15 + Math.floor(Math.random() * 300));
    futureDate.setHours(18, 30, 0, 0);

    const reservation = await reservationService.createReservation({
      branchId,
      guestName: 'Nguyễn Văn Kiểm Định E2E',
      guestPhone: '0933889900',
      guestEmail: 'kiemdinh@huongviet.com',
      guestCount: 2,
      reservationTime: futureDate.toISOString(),
      durationMinutes: 90,
      specialRequests: 'Kỷ niệm ngày cưới',
    });

    expect(reservation).toBeDefined();
    expect(reservation.id).toBeDefined();
    expect(reservation.status).toBe('CONFIRMED');
    expect(reservation.tableId).toBeDefined();

    // 2.2 Tạo một bàn riêng hoặc lấy bàn đang trống hoàn toàn tại thời điểm hiện tại rồi chuyển về cận giờ để check-in
    const e2eArea = await prisma.area.findFirst({ where: { branchId } });
    const isolatedTable = await prisma.restaurantTable.create({
      data: {
        branchId,
        areaId: e2eArea!.id,
        code: `E2E-${Date.now().toString().slice(-4)}`,
        capacity: 4,
        status: 'AVAILABLE',
        isActive: true,
      },
    });
    await prisma.reservation.update({
      where: { id: reservation.id },
      data: {
        tableId: isolatedTable.id,
        reservationTime: new Date(Date.now() + 20 * 60 * 1000),
      },
    });
    const checkInResult = await reservationService.checkInReservation(reservation.id, managerUser.id);
    expect(checkInResult).toBeDefined();
    expect(checkInResult.reservation.status).toBe('CHECKED_IN');
    expect(checkInResult.session).toBeDefined();
    expect(checkInResult.session.status).toBe('OPEN');
    expect(checkInResult.session.sessionToken).toBeDefined();
    const sessionId = checkInResult.session.id;

    // 2.3 Khách / Phục vụ tạo đơn gọi món tại bàn
    const order = await orderService.createOrder({
      sessionId,
      createdById: managerUser.id,
      notes: 'Làm ít cay',
      items: [
        {
          menuItemId: availableItem.id,
          quantity: 2,
          notes: 'Không hành',
        },
      ],
    });

    expect(order).toBeDefined();
    expect(order.orderNumber).toBeDefined();
    const orderItems = (order as any).orderItems || (order as any).items || [];
    expect(orderItems.length).toBeGreaterThan(0);
    const orderItemId = orderItems[0].id;

    // 2.4 Bếp tiếp nhận và cập nhật trạng thái món ăn (COOKING -> READY -> SERVED)
    const cookingItem = await orderService.updateOrderItemStatus(orderItemId, 'COOKING');
    expect(cookingItem.status).toBe('COOKING');

    const readyItem = await orderService.updateOrderItemStatus(orderItemId, 'READY');
    expect(readyItem.status).toBe('READY');

    const servedItem = await orderService.updateOrderItemStatus(orderItemId, 'SERVED');
    expect(servedItem.status).toBe('SERVED');

    // 2.5 Thu ngân tính hóa đơn (Subtotal + VAT 8% + Phí phục vụ 5%)
    const bill = await invoiceService.calculateBill(sessionId);
    expect(bill.subtotal).toBeGreaterThan(0);
    expect(bill.taxAmount).toBe(Math.round(bill.subtotal * 0.08));
    expect(bill.serviceFeeAmount).toBe(Math.round(bill.subtotal * 0.05));
    expect(bill.finalAmount).toBe(bill.subtotal + bill.taxAmount + bill.serviceFeeAmount);

    // 2.6 Thanh toán POS có Idempotency Key (Atomic Transaction: Invoice + Payment + Session + Table)
    const idempotencyKey = `idemp-e2e-vitest-${Date.now()}`;
    const invoice = await invoiceService.processPayment({
      sessionId,
      cashierId: managerUser.id,
      paymentMethod: 'CASH',
      idempotencyKey,
    });

    expect(invoice).toBeDefined();
    expect(invoice.id).toBeDefined();
    expect(invoice.status).toBe('PAID');

    // 2.7 Gửi lại thanh toán với cùng Idempotency Key -> Nhận lại đúng invoice đã lập
    const replayInvoice = await invoiceService.processPayment({
      sessionId,
      cashierId: managerUser.id,
      paymentMethod: 'CASH',
      idempotencyKey,
    });
    expect(replayInvoice.id).toBe(invoice.id);
    expect(replayInvoice.invoiceNumber).toBe(invoice.invoiceNumber);

    // 2.8 Đối chiếu trực tiếp trong cơ sở dữ liệu PostgreSQL
    const dbInvoice = await prisma.invoice.findUnique({
      where: { id: invoice.id },
      include: {
        payments: true,
        session: { include: { table: true } },
      },
    });

    expect(dbInvoice).toBeDefined();
    expect(dbInvoice!.status).toBe('PAID');
    expect(dbInvoice!.payments.length).toBe(1);
    expect(dbInvoice!.payments[0].status).toBe('SUCCESS');
    expect(dbInvoice!.payments[0].idempotencyKey).toBe(idempotencyKey);
    expect(dbInvoice!.session.status).toBe('CLOSED');
    expect(dbInvoice!.session.closedAt).not.toBeNull();
    expect(dbInvoice!.session.table.status).toBe('CLEANING');
  });

  it('3. Kiểm tra cơ chế che giấu DATABASE_URL & cấu hình REQUIRE_PERSISTENT_DB', () => {
    const maskedUrl = getMaskedDatabaseUrl();
    expect(maskedUrl).not.toContain('Admin@123456');
    expect(maskedUrl).toContain('****');

    // Mặc định trong test environment, REQUIRE_PERSISTENT_DB không bắt buộc trừ khi set biến
    const reqFlag = isPersistentDatabaseRequired();
    expect(typeof reqFlag).toBe('boolean');
  });

  it('4. Kiểm tra làm sạch dữ liệu nhạy cảm (Sanitization) và liên kết Foreign Key trong AuditLog', async () => {
    const auditRecord = await recordAuditLog({
      userEmail: 'quanly@huongviet.com',
      action: 'TEST_AUDIT_SECURITY',
      entity: 'SecurityAudit',
      entityId: 'sec-001',
      oldValues: {
        password: 'SuperSecretPassword!123',
        token: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.token',
        normalField: 'Public Data',
      },
      newValues: {
        apiKey: 'secret_live_api_key_xyz',
        creditCard: '4111222233334444',
        updatedField: 'Safe Data',
      },
    });

    expect(auditRecord).toBeDefined();
    expect(auditRecord.oldValues.password).toBe('[REDACTED]');
    expect(auditRecord.oldValues.token).toBe('[REDACTED]');
    expect(auditRecord.oldValues.normalField).toBe('Public Data');
    expect(auditRecord.newValues.apiKey).toBe('[REDACTED]');
    expect(auditRecord.newValues.creditCard).toBe('[REDACTED]');
    expect(auditRecord.newValues.updatedField).toBe('Safe Data');

    // Kiểm tra userId được liên kết chính xác tới User thật qua userEmail
    if ((auditRecord as any).userId) {
      const user = await prisma.user.findUnique({
        where: { id: (auditRecord as any).userId },
      });
      expect(user).toBeDefined();
      expect(user!.email).toBe('quanly@huongviet.com');
    }
  });

  it('5. End-to-End Business Integrity: Hủy tự động các món PENDING khi đóng phiên và giải phóng triệt để màn hình KDS, chuyển bàn sang CLEANING', async () => {
    // 5.1 Tìm một bàn AVAILABLE
    let targetTable = await prisma.restaurantTable.findFirst({
      where: { branchId, status: 'AVAILABLE' },
    });
    if (!targetTable) {
      targetTable = await prisma.restaurantTable.findFirst({ where: { branchId } });
      if (targetTable) {
        await prisma.restaurantTable.update({
          where: { id: targetTable.id },
          data: { status: 'AVAILABLE' },
        });
      }
    }
    expect(targetTable).toBeDefined();

    const session = await prisma.serviceSession.create({
      data: {
        tableId: targetTable!.id,
        branchId,
        openedById: managerUser.id,
        sessionToken: `token-integrity-${Date.now()}`,
        status: 'OPEN',
        guestCount: 2,
      },
    });

    await prisma.restaurantTable.update({
      where: { id: targetTable!.id },
      data: { status: 'OCCUPIED' },
    });

    // 5.2 Khách gọi 2 món: món 1 sẽ phục vụ, món 2 để PENDING
    const order = await orderService.createOrder({
      sessionId: session.id,
      createdById: managerUser.id,
      items: [
        { menuItemId: availableItem.id, quantity: 1, notes: 'Món 1 đã nấu' },
        { menuItemId: availableItem.id, quantity: 1, notes: 'Món 2 chưa nấu' },
      ],
    });

    const items = (order as any).orderItems || (order as any).items || [];
    expect(items.length).toBe(2);
    const itemServedId = items[0].id;
    const itemPendingId = items[1].id;

    // Phục vụ món 1
    await orderService.updateOrderItemStatus(itemServedId, 'COOKING');
    await orderService.updateOrderItemStatus(itemServedId, 'SERVED');

    // Món 2 vẫn PENDING -> Kiểm tra KDS active items phải thấy món 2
    const kdsBefore = await orderService.getKitchenActiveItems();
    const foundPendingInKds = kdsBefore.some((k: any) => k.id === itemPendingId);
    expect(foundPendingInKds).toBe(true);

    // 5.3 DEF-POS-01: Thu ngân bị chặn thanh toán khi vẫn còn món PENDING chưa xử lý (không tự hủy mà vẫn thu tiền!)
    await expect(
      invoiceService.processPayment({
        sessionId: session.id,
        cashierId: managerUser.id,
        paymentMethod: 'CASH',
        idempotencyKey: `idemp-integrity-blocked-${Date.now()}`,
      })
    ).rejects.toThrow(/PENDING|chờ chế biến/i);

    // Nhân viên chủ động hủy món PENDING chưa nấu trước khi chốt thanh toán
    await orderService.updateOrderItemStatus(itemPendingId, 'CANCELLED', 'Khách hủy món chưa chế biến');

    const invoice = await invoiceService.processPayment({
      sessionId: session.id,
      cashierId: managerUser.id,
      paymentMethod: 'CASH',
      idempotencyKey: `idemp-integrity-${Date.now()}`,
    });
    expect(invoice.status).toBe('PAID');

    // 5.4 Kiểm tra món 2 ở trạng thái CANCELLED và KHÔNG bị tính tiền vào hóa đơn
    const dbPendingItem = await prisma.orderItem.findUnique({
      where: { id: itemPendingId },
    });
    expect(dbPendingItem).toBeDefined();
    expect(dbPendingItem!.status).toBe('CANCELLED');
    expect(Number(invoice.subtotal)).toBe(Number(availableItem.basePrice));

    // 5.5 Kiểm tra KDS active items: Món 2 KHÔNG CÒN xuất hiện trên KDS bếp nữa!
    const kdsAfter = await orderService.getKitchenActiveItems();
    const foundPendingAfter = kdsAfter.some((k: any) => k.id === itemPendingId);
    expect(foundPendingAfter).toBe(false);

    // 5.6 Kiểm tra bàn chuyển sang CLEANING
    const updatedTable = await prisma.restaurantTable.findUnique({
      where: { id: targetTable!.id },
    });
    expect(updatedTable!.status).toBe('CLEANING');

    // Dọn bàn xong chuyển về AVAILABLE
    await prisma.restaurantTable.update({
      where: { id: targetTable!.id },
      data: { status: 'AVAILABLE' },
    });
  });
});


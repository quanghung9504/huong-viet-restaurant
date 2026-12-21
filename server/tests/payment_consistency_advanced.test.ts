import { describe, it, expect, beforeAll } from 'vitest';
import { prisma } from '../src/lib/prisma.js';
import { invoiceService } from '../src/modules/invoices/invoice.service.js';
import { signMockSandboxWebhook } from '../src/modules/invoices/paymentGateway.js';
import { orderService } from '../src/modules/orders/order.service.js';
import { authService } from '../src/modules/auth/auth.service.js';

describe('V1.9.6 — Comprehensive Payment, Invoice, Webhook & BOM Consistency Suite', () => {
  let branchId: string;
  let cashierUser: any;
  let sampleTable: any;
  let testMenuItem: any;
  let testIngredient: any;

  beforeAll(async () => {
    // 1. Lấy branch
    const branch = await prisma.branch.findFirst({ where: { code: 'HV-Q1' } });
    expect(branch).toBeDefined();
    branchId = branch!.id;

    // 2. Lấy cashier user
    const loginRes = await authService.login('thungan@huongviet.com', 'Admin@123456');
    cashierUser = loginRes.user;

    // 3. Lấy bàn ăn
    sampleTable = await prisma.restaurantTable.findFirst({ where: { branchId } });

    // 4. Tạo nguyên liệu kiểm thử BOM
    testIngredient = await prisma.ingredient.upsert({
      where: { code: 'ING-V196-PAY-BOM' },
      update: { currentStock: 100 },
      create: {
        code: 'ING-V196-PAY-BOM',
        name: 'Nguyên Liệu Test BOM v1.9.6',
        unit: 'kg',
        currentStock: 100,
        minStockAlert: 10,
        costPrice: 50000,
      },
    });

    await prisma.branchInventory.upsert({
      where: {
        branchId_ingredientId: {
          branchId,
          ingredientId: testIngredient.id,
        },
      },
      update: { currentStock: 100, averageCost: 50000 },
      create: {
        branchId,
        ingredientId: testIngredient.id,
        currentStock: 100,
        averageCost: 50000,
        minStockAlert: 10,
      },
    });

    // 5. Tạo món ăn kiểm thử có giá chuẩn
    testMenuItem = await prisma.menuItem.upsert({
      where: { code: 'ITEM-V196-PAY' },
      update: { basePrice: 200000 },
      create: {
        code: 'ITEM-V196-PAY',
        name: 'Món Bò Lúc Lắc Test v1.9.6',
        basePrice: 200000,
        categoryId: (await prisma.menuCategory.findFirst())!.id,
      },
    });

    // 6. Gán định lượng: 1 suất món cần 0.5kg nguyên liệu
    await prisma.recipeItem.upsert({
      where: {
        menuItemId_ingredientId: {
          menuItemId: testMenuItem.id,
          ingredientId: testIngredient.id,
        },
      },
      update: { quantityNeeded: 0.5 },
      create: {
        menuItemId: testMenuItem.id,
        ingredientId: testIngredient.id,
        quantityNeeded: 0.5,
      },
    });

    // 7. Tạo Voucher kiểm thử hợp lệ trong DB
    const now = new Date();
    const future = new Date();
    future.setDate(future.getDate() + 30);
    const past = new Date();
    past.setDate(past.getDate() - 5);

    await prisma.voucher.upsert({
      where: { code: 'V196TEST10' },
      update: { isActive: true, startDate: past, endDate: future },
      create: {
        code: 'V196TEST10',
        description: 'Voucher 10% tối đa 100k cho đơn từ 200k',
        discountPercent: 10,
        maxDiscount: 100000,
        minOrderValue: 200000,
        startDate: past,
        endDate: future,
        isActive: true,
      },
    });
  });

  describe('1. Kiểm thử Thuế VAT 8%, Phí Dịch Vụ 5%, Voucher, Tiền Đặt Cọc & Làm Tròn Tiền', () => {
    it('Tính toán chính xác: Subtotal + VAT 8% + Phí phục vụ 5% - Voucher - Tiền cọc', async () => {
      // 1. Tạo đặt bàn có đặt cọc 200,000 VND
      const reservation = await prisma.reservation.create({
        data: {
          branchId,
          tableId: sampleTable.id,
          reservationCode: `RES-BILL-${Date.now()}`,
          guestName: 'Lê Minh Test Billing',
          guestPhone: '0988776655',
          guestCount: 4,
          reservationTime: new Date(Date.now() + 86400000),
          depositAmount: 200000,
          depositPaid: true,
          status: 'CHECKED_IN',
        },
      });

      // 2. Tạo phiên phục vụ gắn liền với reservation
      const session = await prisma.serviceSession.create({
        data: {
          branchId,
          tableId: sampleTable.id,
          reservationId: reservation.id,
          openedById: cashierUser.id,
          sessionToken: `token-billing-${Date.now()}`,
          status: 'OPEN',
          guestCount: 4,
        },
      });

      // 3. Tạo đơn hàng: 5 suất món x 200,000 = 1,000,000 VND
      await orderService.createOrder({
        sessionId: session.id,
        createdById: cashierUser.id,
        items: [{ menuItemId: testMenuItem.id, quantity: 5 }],
      });

      // 4. Tính toán hóa đơn có áp dụng voucher V196TEST10 (10% tối đa 100k)
      const bill = await invoiceService.calculateBill(session.id, 'V196TEST10');

      expect(bill.subtotal).toBe(1000000);
      expect(bill.taxAmount).toBe(80000); // 8% của 1,000,000
      expect(bill.serviceFeeAmount).toBe(50000); // 5% của 1,000,000
      expect(bill.discountAmount).toBe(100000); // 10% của 1,000,000 = 100,000 (chạm trần maxDiscount)
      expect(bill.depositDeducted).toBe(200000); // Đã trừ 200,000 tiền cọc

      // finalAmount = 1,000,000 + 80,000 + 50,000 - 100,000 - 200,000 = 830,000 VND
      const expectedFinal = 1000000 + 80000 + 50000 - 100000 - 200000;
      expect(bill.finalAmount).toBe(expectedFinal);
      expect(bill.finalAmount).toBe(830000);

      // Kiểm tra làm tròn tiền: Tiền VND luôn là số nguyên (không có số thập phân)
      expect(Number.isInteger(bill.finalAmount)).toBe(true);
      expect(Number.isInteger(bill.taxAmount)).toBe(true);
      expect(Number.isInteger(bill.serviceFeeAmount)).toBe(true);
    });

    it('Làm tròn tiền lẻ (Odd amount): Đảm bảo không phát sinh phần thập phân', async () => {
      const oddSession = await prisma.serviceSession.create({
        data: {
          branchId,
          tableId: sampleTable.id,
          openedById: cashierUser.id,
          sessionToken: `token-odd-${Date.now()}`,
          status: 'OPEN',
          guestCount: 1,
        },
      });

      // Tạo món có giá lẻ 333,333 VND
      const oddItem = await prisma.menuItem.create({
        data: {
          code: `ITEM-ODD-${Date.now()}`,
          name: 'Món Giá Lẻ Test Làm Tròn',
          basePrice: 333333,
          categoryId: (await prisma.menuCategory.findFirst())!.id,
        },
      });

      await orderService.createOrder({
        sessionId: oddSession.id,
        createdById: cashierUser.id,
        items: [{ menuItemId: oddItem.id, quantity: 1 }],
      });

      const bill = await invoiceService.calculateBill(oddSession.id);
      expect(bill.subtotal).toBe(333333);
      // 333,333 * 0.08 = 26666.64 -> round to 26667
      expect(bill.taxAmount).toBe(Math.round(333333 * 0.08));
      expect(bill.taxAmount).toBe(26667);
      // 333,333 * 0.05 = 16666.65 -> round to 16667
      expect(bill.serviceFeeAmount).toBe(Math.round(333333 * 0.05));
      expect(bill.serviceFeeAmount).toBe(16667);

      expect(Number.isInteger(bill.finalAmount)).toBe(true);
    });
  });

  describe('2. Thanh Toán Thành Công, Thất Bại & Hoàn Tiền (Refund)', () => {
    it('Thanh toán thành công: Cập nhật đồng bộ Invoice PAID, Payment SUCCESS, Session CLOSED, Table CLEANING', async () => {
      const session = await prisma.serviceSession.create({
        data: {
          branchId,
          tableId: sampleTable.id,
          openedById: cashierUser.id,
          sessionToken: `token-pay-success-${Date.now()}`,
          status: 'OPEN',
          guestCount: 2,
        },
      });

      await orderService.createOrder({
        sessionId: session.id,
        createdById: cashierUser.id,
        items: [{ menuItemId: testMenuItem.id, quantity: 1 }],
      });
      await prisma.orderItem.updateMany({ where: { order: { sessionId: session.id } }, data: { status: 'SERVED' } });

      const idempKey = `idemp-pos-success-${Date.now()}`;
      const invoice = await invoiceService.processPayment({
        sessionId: session.id,
        cashierId: cashierUser.id,
        paymentMethod: 'CASH',
        idempotencyKey: idempKey,
      });

      expect(invoice.status).toBe('PAID');

      // Đối chiếu thực tế trong database PostgreSQL
      const dbInvoice = await prisma.invoice.findUnique({
        where: { id: invoice.id },
        include: { payments: true, session: { include: { table: true } } },
      });

      expect(dbInvoice).toBeDefined();
      expect(dbInvoice!.status).toBe('PAID');
      expect(dbInvoice!.payments.length).toBe(1);
      expect(dbInvoice!.payments[0].status).toBe('SUCCESS');
      expect(dbInvoice!.payments[0].idempotencyKey).toBe(idempKey);
      expect(dbInvoice!.session.status).toBe('CLOSED');
      expect(dbInvoice!.session.closedAt).not.toBeNull();
      expect(dbInvoice!.session.table.status).toBe('CLEANING');
    });

    it('Thanh toán thất bại: Từ chối thanh toán trên phiên bàn đã CLOSED', async () => {
      const closedSession = await prisma.serviceSession.create({
        data: {
          branchId,
          tableId: sampleTable.id,
          openedById: cashierUser.id,
          sessionToken: `token-pay-closed-${Date.now()}`,
          status: 'CLOSED',
          closedAt: new Date(),
          guestCount: 2,
        },
      });

      await expect(
        invoiceService.processPayment({
          sessionId: closedSession.id,
          paymentMethod: 'CASH',
        })
      ).rejects.toThrow(/đã được thanh toán và đóng/i);
    });

    it('Hoàn tiền (Refund): Chuyển trạng thái Invoice và Payment sang REFUNDED, ghi nhận AuditLog', async () => {
      const session = await prisma.serviceSession.create({
        data: {
          branchId,
          tableId: sampleTable.id,
          openedById: cashierUser.id,
          sessionToken: `token-refund-${Date.now()}`,
          status: 'OPEN',
          guestCount: 2,
        },
      });

      await orderService.createOrder({
        sessionId: session.id,
        createdById: cashierUser.id,
        items: [{ menuItemId: testMenuItem.id, quantity: 1 }],
      });
      await prisma.orderItem.updateMany({ where: { order: { sessionId: session.id } }, data: { status: 'SERVED' } });

      const inv = await invoiceService.processPayment({
        sessionId: session.id,
        cashierId: cashierUser.id,
        paymentMethod: 'CASH',
      });

      // Thực hiện hoàn tiền
      const refunded = await invoiceService.refundInvoice(
        inv.id,
        'Khách đổi ý do bận việc đột xuất',
        cashierUser.id,
        cashierUser.email
      );

      expect(refunded.status).toBe('REFUNDED');

      // Đối chiếu database
      const dbInv = await prisma.invoice.findUnique({
        where: { id: inv.id },
        include: { payments: true },
      });
      expect(dbInv!.status).toBe('REFUNDED');
      expect(dbInv!.payments[0].status).toBe('REFUNDED');

      // Từ chối hoàn tiền lần 2 (Anti-double refund guard)
      await expect(
        invoiceService.refundInvoice(inv.id, 'Cố tình hoàn lần hai', cashierUser.id)
      ).rejects.toThrow(/không thể hoàn tiền lần hai/i);
    });
  });

  describe('3. Xử Lý Webhook Cổng Thanh Toán (Idempotency, Out-of-Order & Amount Guard)', () => {
    it('Webhook trùng lặp: Trả về kết quả xác nhận idempotent (200 OK code 00) không tạo giao dịch kép', async () => {
      const session = await prisma.serviceSession.create({
        data: {
          branchId,
          tableId: sampleTable.id,
          openedById: cashierUser.id,
          sessionToken: `token-webhook-dup-${Date.now()}`,
          status: 'OPEN',
          guestCount: 2,
        },
      });

      await orderService.createOrder({
        sessionId: session.id,
        createdById: cashierUser.id,
        items: [{ menuItemId: testMenuItem.id, quantity: 1 }],
      });
      await prisma.orderItem.updateMany({ where: { order: { sessionId: session.id } }, data: { status: 'SERVED' } });

      const inv = await invoiceService.processPayment({
        sessionId: session.id,
        cashierId: cashierUser.id,
        paymentMethod: 'BANK_TRANSFER',
      });

      // Giả lập webhook trùng lặp đến khi hóa đơn đã PAID (cùng transactionCode & chữ ký HMAC hợp lệ)
      const existingPay = await prisma.payment.findFirst({ where: { invoiceId: inv.id } });
      expect(existingPay).toBeTruthy();
      const dupPayload = {
        invoiceNumber: inv.invoiceNumber,
        transactionCode: existingPay!.transactionCode,
        amount: Number(inv.finalAmount),
        status: 'SUCCESS',
      };
      const webhookRes = await invoiceService.processGatewayWebhook(
        'sandbox',
        dupPayload,
        signMockSandboxWebhook(dupPayload)
      );

      expect(webhookRes.success).toBe(true);
      expect(webhookRes.code).toBe('00');
      expect(webhookRes.message).toContain('Idempotent confirmed');

      // Đảm bảo không tạo thêm payment
      const paymentCount = await prisma.payment.count({ where: { invoiceId: inv.id } });
      expect(paymentCount).toBe(1);
    });

    it('Webhook đến sai thứ tự (Out-of-order): Từ chối cập nhật nếu hóa đơn đã REFUNDED', async () => {
      const session = await prisma.serviceSession.create({
        data: {
          branchId,
          tableId: sampleTable.id,
          openedById: cashierUser.id,
          sessionToken: `token-webhook-ooo-${Date.now()}`,
          status: 'OPEN',
          guestCount: 2,
        },
      });

      await orderService.createOrder({
        sessionId: session.id,
        createdById: cashierUser.id,
        items: [{ menuItemId: testMenuItem.id, quantity: 1 }],
      });
      await prisma.orderItem.updateMany({ where: { order: { sessionId: session.id } }, data: { status: 'SERVED' } });

      const inv = await invoiceService.processPayment({
        sessionId: session.id,
        paymentMethod: 'BANK_TRANSFER',
      });

      // Hoàn tiền hóa đơn
      await invoiceService.refundInvoice(inv.id, 'Hủy đơn', cashierUser.id);

      // Giả lập webhook đến muộn sau khi hóa đơn đã REFUNDED (có chữ ký HMAC hợp lệ)
      const latePayload = {
        invoiceNumber: inv.invoiceNumber,
        transactionCode: `TXN-LATE-${Date.now()}`,
        amount: Number(inv.finalAmount),
        status: 'SUCCESS',
      };
      const res = await invoiceService.processGatewayWebhook(
        'sandbox',
        latePayload,
        signMockSandboxWebhook(latePayload)
      );

      expect(res.success).toBe(false);
      expect(res.code).toBe('02');
      expect(res.message).toContain('từ chối cập nhật trạng thái từ webhook');
    });

    it('Webhook lệch số tiền (Amount Mismatch Guard): Từ chối nếu số tiền trong webhook không khớp hóa đơn', async () => {
      const session = await prisma.serviceSession.create({
        data: {
          branchId,
          tableId: sampleTable.id,
          openedById: cashierUser.id,
          sessionToken: `token-webhook-amt-${Date.now()}`,
          status: 'OPEN',
          guestCount: 2,
        },
      });

      await orderService.createOrder({
        sessionId: session.id,
        createdById: cashierUser.id,
        items: [{ menuItemId: testMenuItem.id, quantity: 1 }],
      });

      const bill = await invoiceService.calculateBill(session.id);

      // Tạo hóa đơn PENDING
      const pendingInv = await prisma.invoice.create({
        data: {
          sessionId: session.id,
          invoiceNumber: `INV-AMT-${Date.now()}`,
          subtotal: bill.subtotal,
          taxAmount: bill.taxAmount,
          serviceFeeAmount: bill.serviceFeeAmount,
          finalAmount: bill.finalAmount,
          status: 'PENDING',
          paymentMethod: 'BANK_TRANSFER',
        },
      });

      // Giả lập webhook sửa số tiền nhỏ hơn (1,000 VND thay vì 226,000 VND) với chữ ký HMAC hợp lệ
      const amtPayload = {
        invoiceNumber: pendingInv.invoiceNumber,
        transactionCode: `TXN-HACK-${Date.now()}`,
        amount: 1000,
        status: 'SUCCESS',
      };
      const res = await invoiceService.processGatewayWebhook(
        'sandbox',
        amtPayload,
        signMockSandboxWebhook(amtPayload)
      );

      expect(res.success).toBe(false);
      expect(res.code).toBe('04');
      expect(res.message).toContain('không khớp với hóa đơn');

      // Hóa đơn vẫn giữ nguyên PENDING
      const dbCheck = await prisma.invoice.findUnique({ where: { id: pendingInv.id } });
      expect(dbCheck!.status).toBe('PENDING');
    });
  });

  describe('4. Hủy Món & Hoàn Kho Theo BOM (Inventory Spoilage vs Stock Return)', () => {
    it('Hủy món khi PENDING: Tồn kho nguyên liệu hoàn toàn không bị ảnh hưởng (Zero Deduction)', async () => {
      const session = await prisma.serviceSession.create({
        data: {
          branchId,
          tableId: sampleTable.id,
          openedById: cashierUser.id,
          sessionToken: `token-cancel-pending-${Date.now()}`,
          status: 'OPEN',
          guestCount: 2,
        },
      });

      const initialIng = await prisma.ingredient.findUnique({ where: { id: testIngredient.id } });
      const initialStock = Number(initialIng!.currentStock);

      const order = await orderService.createOrder({
        sessionId: session.id,
        createdById: cashierUser.id,
        items: [{ menuItemId: testMenuItem.id, quantity: 2 }],
      });
      const orderItem = ((order as any).orderItems || (order as any).items)[0];

      // Hủy món ngay khi còn PENDING
      await orderService.updateOrderItemStatus(orderItem.id, 'CANCELLED', 'Khách đổi ý trước khi nấu');

      // Tồn kho không đổi
      const afterIng = await prisma.ingredient.findUnique({ where: { id: testIngredient.id } });
      expect(Number(afterIng!.currentStock)).toBe(initialStock);

      // Không sinh bản ghi InventoryMovement nào
      const movement = await prisma.inventoryMovement.findFirst({
        where: { referenceId: `order-item:${orderItem.id}:${testIngredient.id}` },
      });
      expect(movement).toBeNull();
    });

    it('Hủy món khi đang COOKING: Nguyên liệu đã nấu không hoàn kho sống, ghi nhận phế phẩm EXPORT_SPOILAGE', async () => {
      const session = await prisma.serviceSession.create({
        data: {
          branchId,
          tableId: sampleTable.id,
          openedById: cashierUser.id,
          sessionToken: `token-cancel-cooking-${Date.now()}`,
          status: 'OPEN',
          guestCount: 2,
        },
      });

      const initialBI = await prisma.branchInventory.findUnique({
        where: { branchId_ingredientId: { branchId, ingredientId: testIngredient.id } },
      });
      const initialStock = Number(initialBI!.currentStock);

      const order = await orderService.createOrder({
        sessionId: session.id,
        createdById: cashierUser.id,
        items: [{ menuItemId: testMenuItem.id, quantity: 2 }], // 2 suất x 0.5kg = 1.0kg
      });
      const orderItem = ((order as any).orderItems || (order as any).items)[0];

      // Chuyển sang COOKING (bếp bắt đầu nấu -> trừ 1.0kg)
      await orderService.updateOrderItemStatus(orderItem.id, 'COOKING');

      const cookingBI = await prisma.branchInventory.findUnique({
        where: { branchId_ingredientId: { branchId, ingredientId: testIngredient.id } },
      });
      expect(Number(cookingBI!.currentStock)).toBeCloseTo(initialStock - 1.0, 4);

      // Hủy món khi đang nấu
      await orderService.updateOrderItemStatus(orderItem.id, 'CANCELLED', 'Món bị cháy khét');

      // Tồn kho KHÔNG được hoàn về (vẫn là initialStock - 1.0)
      const finalBI = await prisma.branchInventory.findUnique({
        where: { branchId_ingredientId: { branchId, ingredientId: testIngredient.id } },
      });
      expect(Number(finalBI!.currentStock)).toBeCloseTo(initialStock - 1.0, 4);

      // Bản ghi movement được phân loại thành EXPORT_SPOILAGE
      const movement = await prisma.inventoryMovement.findFirst({
        where: { referenceId: `order-item:${orderItem.id}:${testIngredient.id}` },
      });
      expect(movement).toBeDefined();
      expect(movement!.type).toBe('EXPORT_SPOILAGE');
      expect(movement!.reason).toContain('Phế phẩm');
    });
  });
});

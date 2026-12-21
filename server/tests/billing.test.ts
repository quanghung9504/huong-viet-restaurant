import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { Prisma } from '@prisma/client';
import { prisma } from '../src/lib/prisma.js';
import { invoiceService } from '../src/modules/invoices/invoice.service.js';

describe('Billing & POS Calculation (Nghiệp vụ Tính tiền & Hóa đơn — PostgreSQL 16 Real DB)', () => {
  let branchQ1: any;
  let areaQ1: any;
  let menuItem: any;
  let cashier: any;
  let voucher: any;

  const createdTableIds: string[] = [];
  const createdSessionIds: string[] = [];
  const createdVoucherIds: string[] = [];

  const createOpenServedSession = async (label: string) => {
    const suffix = `${Date.now()}-${Math.floor(Math.random() * 10000)}`;
    const tbl = await prisma.restaurantTable.create({
      data: {
        branchId: branchQ1.id,
        areaId: areaQ1.id,
        code: `BL-${label}-${suffix.slice(-4)}`,
        capacity: 4,
        status: 'OCCUPIED',
      },
    });
    createdTableIds.push(tbl.id);

    const ses = await prisma.serviceSession.create({
      data: {
        branchId: branchQ1.id,
        tableId: tbl.id,
        openedById: cashier.id,
        sessionToken: `tok-bill-${label}-${suffix}`,
        status: 'OPEN',
        guestCount: 2,
      },
    });
    createdSessionIds.push(ses.id);

    await prisma.order.create({
      data: {
        sessionId: ses.id,
        orderNumber: `ORD-BL-${label}-${suffix.slice(-5)}`,
        status: 'SERVED',
        createdById: cashier.id,
        totalEstimatedAmount: new Prisma.Decimal('200000'),
        orderItems: {
          create: {
            menuItemId: menuItem.id,
            itemName: menuItem.name,
            itemPrice: new Prisma.Decimal('100000'),
            quantity: 2,
            status: 'SERVED',
          },
        },
      },
    });

    return ses;
  };

  beforeAll(async () => {
    const rows = await prisma.$queryRawUnsafe<
      Array<{ current_database: string; inet_server_port: number }>
    >('SELECT current_database(), inet_server_port()');
    expect(rows[0]?.current_database).toBe('restaurant_test_db');
    expect(rows[0]?.inet_server_port).toBe(5432);

    branchQ1 = await prisma.branch.findFirst({ where: { code: 'HV-Q1' } });
    areaQ1 = await prisma.area.findFirst({ where: { branchId: branchQ1.id } });
    menuItem = await prisma.menuItem.findFirst({ where: { status: 'AVAILABLE' } });
    cashier = await prisma.user.findFirst({ where: { role: { in: ['CASHIER', 'MANAGER', 'SUPER_ADMIN'] }, isActive: true } });

    expect(branchQ1 && areaQ1 && menuItem && cashier).toBeTruthy();

    const suffix = `${Date.now()}-${Math.floor(Math.random() * 10000)}`;
    voucher = await prisma.voucher.create({
      data: {
        code: `BILL10_${suffix.slice(-6)}`,
        description: 'Voucher kiểm thử Billing 10%',
        discountPercent: 10,
        maxDiscount: new Prisma.Decimal('50000'),
        minOrderValue: new Prisma.Decimal('100000'),
        maxUsage: 10,
        usedCount: 0,
        startDate: new Date(Date.now() - 3600 * 1000),
        endDate: new Date(Date.now() + 24 * 3600 * 1000),
        isActive: true,
      },
    });
    createdVoucherIds.push(voucher.id);
  });

  afterAll(async () => {
    if (createdSessionIds.length > 0) {
      await prisma.voucherUsage.deleteMany({ where: { invoice: { sessionId: { in: createdSessionIds } } } });
      await prisma.serviceSession.deleteMany({ where: { id: { in: createdSessionIds } } });
    }
    if (createdVoucherIds.length > 0) {
      await prisma.voucher.deleteMany({ where: { id: { in: createdVoucherIds } } });
    }
    if (createdTableIds.length > 0) {
      await prisma.restaurantTable.deleteMany({ where: { id: { in: createdTableIds } } });
    }
  });

  it('Tính chính xác thuế VAT 8%, phí dịch vụ 5% và trừ voucher hợp lệ trên PostgreSQL', async () => {
    const ses = await createOpenServedSession('CALC');
    const bill = await invoiceService.calculateBill(ses.id, voucher.code);

    expect(bill).toBeDefined();
    expect(bill.subtotal).toBe(200000);
    // VAT 8%
    expect(bill.taxAmount).toBe(Math.round(bill.subtotal * 0.08));
    // Service fee 5%
    expect(bill.serviceFeeAmount).toBe(Math.round(bill.subtotal * 0.05));
    // Discount 10% = 20,000
    expect(bill.discountAmount).toBe(20000);
    // Final amount formula
    const expectedFinal = Math.max(
      0,
      bill.subtotal + bill.taxAmount + bill.serviceFeeAmount - bill.discountAmount - bill.depositDeducted
    );
    expect(bill.finalAmount).toBe(expectedFinal);
  });

  it('Thanh toán với Idempotency Key không tạo lặp hóa đơn khi gọi lại trên PostgreSQL', async () => {
    const ses = await createOpenServedSession('IDEM');
    const testIdempotencyKey = `idemp-pg-test-${Date.now()}-${Math.floor(Math.random() * 1000)}`;

    // Lần 1: Thanh toán thành công, sinh hóa đơn mới trên PostgreSQL
    const invoice1 = await invoiceService.processPayment({
      sessionId: ses.id,
      paymentMethod: 'CASH',
      cashierId: cashier.id,
      idempotencyKey: testIdempotencyKey,
    });

    expect(invoice1).toBeDefined();
    expect(invoice1.id).toBeDefined();
    expect(invoice1.status).toBe('PAID');

    // Lần 2: Thanh toán lại với cùng idempotencyKey -> Phải trả về chính invoice1, không sinh hóa đơn mới
    const invoice2 = await invoiceService.processPayment({
      sessionId: ses.id,
      paymentMethod: 'CASH',
      cashierId: cashier.id,
      idempotencyKey: testIdempotencyKey,
    });

    expect(invoice2.id).toBe(invoice1.id);
    expect(invoice2.invoiceNumber).toBe(invoice1.invoiceNumber);
  });

  it('Từ chối khi dùng idempotency key của session này cho session khác', async () => {
    const ses1 = await createOpenServedSession('M1');
    const ses2 = await createOpenServedSession('M2');
    const key = `idemp-pg-mismatch-${Date.now()}-${Math.floor(Math.random() * 1000)}`;

    await invoiceService.processPayment({
      sessionId: ses1.id,
      paymentMethod: 'CASH',
      cashierId: cashier.id,
      idempotencyKey: key,
    });

    // Cố ý gửi key này cho session khác
    await expect(
      invoiceService.processPayment({
        sessionId: ses2.id,
        paymentMethod: 'CASH',
        cashierId: cashier.id,
        idempotencyKey: key,
      })
    ).rejects.toThrow('Idempotency key không hợp lệ hoặc đã được sử dụng cho một phiên thanh toán khác');
  });

  it('Từ chối thanh toán một phiên ăn đã đóng (CLOSED) nếu không phải là idempotent retry', async () => {
    const ses = await createOpenServedSession('CLOSED');
    await invoiceService.processPayment({
      sessionId: ses.id,
      paymentMethod: 'CASH',
      cashierId: cashier.id,
    });

    await expect(
      invoiceService.processPayment({
        sessionId: ses.id,
        paymentMethod: 'CASH',
        cashierId: cashier.id,
      })
    ).rejects.toThrow('Phiên phục vụ tại bàn này đã được thanh toán và đóng');
  });

  it('Ném lỗi NotFoundError khi tính hóa đơn cho ServiceSession không tồn tại (không fallback 565.000 đ)', async () => {
    await expect(
      invoiceService.calculateBill('non-existent-session-id-9999')
    ).rejects.toThrow('Không tìm thấy phiên phục vụ tại bàn');
  });
});

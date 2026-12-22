import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import bcrypt from 'bcryptjs';
import { Prisma } from '@prisma/client';
import { prisma } from '../src/lib/prisma.js';
import { invoiceService } from '../src/modules/invoices/invoice.service.js';
import { reservationService } from '../src/modules/reservations/reservation.service.js';
import { sessionService } from '../src/modules/sessions/session.service.js';
import { forecastService } from '../src/modules/forecasts/forecast.service.js';
import { searchService } from '../src/modules/search/search.service.js';

describe('WAVE 2C — POS Checkout, Voucher Race, Reservation Overlap, Walk-in Isolation, Refund Atomicity & DB Fail-Fast', () => {
  let branchQ1: any;
  let branchQ3: any;
  let areaQ1: any;
  let areaQ3: any;
  let menuItem: any;
  let cashierQ1: any;
  let customerA: any;

  const createdUserIds: string[] = [];
  const createdTableIds: string[] = [];
  const createdSessionIds: string[] = [];
  const createdReservationIds: string[] = [];
  const createdVoucherIds: string[] = [];
  const createdAuditIds: string[] = [];

  beforeAll(async () => {
    const rows = await prisma.$queryRawUnsafe<
      Array<{ current_database: string; current_user: string; inet_server_port: number }>
    >('SELECT current_database(), current_user, inet_server_port()');
    expect(rows[0]?.current_database).toBe('restaurant_test_db');
    expect(rows[0]?.inet_server_port).toBe(5432);

    branchQ1 = await prisma.branch.findFirst({ where: { code: 'HV-Q1' } });
    branchQ3 = await prisma.branch.findFirst({ where: { code: 'HV-Q3' } });
    areaQ1 = await prisma.area.findFirst({ where: { branchId: branchQ1.id } });
    areaQ3 = await prisma.area.findFirst({ where: { branchId: branchQ3.id } });
    menuItem = await prisma.menuItem.findFirst({ where: { status: 'AVAILABLE' } });
    expect(branchQ1 && branchQ3 && areaQ1 && areaQ3 && menuItem).toBeTruthy();

    const suffix = `${Date.now()}-${Math.floor(Math.random() * 10000)}`;
    const pwdHash = await bcrypt.hash('TestPass@123', 6);

    cashierQ1 = await prisma.user.create({
      data: {
        email: `w2c_cashier_${suffix}@huongviet.com`,
        phone: `09${Math.floor(10000000 + Math.random() * 89999999)}`,
        passwordHash: pwdHash,
        fullName: 'Wave2C Cashier Q1',
        role: 'CASHIER',
        branchId: branchQ1.id,
        isActive: true,
      },
    });
    createdUserIds.push(cashierQ1.id);

    customerA = await prisma.user.create({
      data: {
        email: `w2c_cust_${suffix}@huongviet.com`,
        phone: `09${Math.floor(10000000 + Math.random() * 89999999)}`,
        passwordHash: pwdHash,
        fullName: 'Wave2C Customer',
        role: 'CUSTOMER',
        branchId: null,
        isActive: true,
      },
    });
    createdUserIds.push(customerA.id);
  });

  afterAll(async () => {
    if (createdAuditIds.length > 0) {
      await prisma.auditLog.deleteMany({ where: { id: { in: createdAuditIds } } });
    }
    if (createdSessionIds.length > 0) {
      await prisma.voucherUsage.deleteMany({ where: { invoice: { sessionId: { in: createdSessionIds } } } });
      await prisma.serviceSession.deleteMany({ where: { id: { in: createdSessionIds } } });
    }
    if (createdReservationIds.length > 0) {
      await prisma.reservation.deleteMany({ where: { id: { in: createdReservationIds } } });
    }
    if (createdVoucherIds.length > 0) {
      await prisma.voucher.deleteMany({ where: { id: { in: createdVoucherIds } } });
    }
    if (createdTableIds.length > 0) {
      await prisma.restaurantTable.deleteMany({ where: { id: { in: createdTableIds } } });
    }
    if (createdUserIds.length > 0) {
      await prisma.user.deleteMany({ where: { id: { in: createdUserIds } } });
    }
  });

  // =========================================================================
  // 1. DEF-POS-01: BLOCK CHECKOUT WITH UNSERVED PENDING ITEMS (NO SILENT CANCEL & BILL)
  // =========================================================================
  describe('DEF-POS-01 — POS Checkout Pending Item Guard & Locked Bill Calculation', () => {
    it('POS01-1. Chặn thanh toán khi phiên vẫn còn món PENDING chưa chế biến (không tự hủy mà vẫn thu tiền)', async () => {
      const suffix = `${Date.now()}-${Math.floor(Math.random() * 1000)}`;
      const tbl = await prisma.restaurantTable.create({
        data: {
          branchId: branchQ1.id,
          areaId: areaQ1.id,
          code: `W2C-P1-${suffix.slice(-5)}`,
          capacity: 4,
          status: 'OCCUPIED',
        },
      });
      createdTableIds.push(tbl.id);

      const ses = await prisma.serviceSession.create({
        data: {
          branchId: branchQ1.id,
          tableId: tbl.id,
          openedById: cashierQ1.id,
          sessionToken: `tok-pos01-${suffix}`,
          status: 'OPEN',
          guestCount: 2,
        },
      });
      createdSessionIds.push(ses.id);

      await prisma.order.create({
        data: {
          sessionId: ses.id,
          orderNumber: `ORD-POS01-${suffix.slice(-6)}`,
          status: 'PENDING',
          createdById: cashierQ1.id,
          totalEstimatedAmount: new Prisma.Decimal('100000'),
          orderItems: {
            create: {
              menuItemId: menuItem.id,
              itemName: menuItem.name,
              itemPrice: new Prisma.Decimal('100000'),
              quantity: 1,
              status: 'PENDING',
            },
          },
        },
      });

      // Phải chặn checkout khi còn món PENDING
      await expect(
        invoiceService.processPayment(
          {
            sessionId: ses.id,
            paymentMethod: 'CASH',
            cashierId: cashierQ1.id,
          },
          { role: 'CASHIER', branchId: branchQ1.id }
        )
      ).rejects.toThrow(/PENDING|chờ chế biến|xác nhận hoặc hủy/i);

      // Xác minh phiên vẫn OPEN và món PENDING vẫn nguyên (không bị tự hủy)
      const sesAfter = await prisma.serviceSession.findUnique({ where: { id: ses.id } });
      expect(sesAfter!.status).toBe('OPEN');
    });
  });

  // =========================================================================
  // 2. DEF-POS-02: ATOMIC VOUCHER REDEMPTION UNDER CONCURRENCY
  // =========================================================================
  describe('DEF-POS-02 — Atomic Voucher maxUsage Concurrency Guard', () => {
    it('POS02-1. 2 giao dịch thanh toán đồng thời dùng chung voucher maxUsage=1 -> Đúng 1 giao dịch thành công, usedCount=1', async () => {
      const suffix = `${Date.now()}-${Math.floor(Math.random() * 1000)}`;
      const voucher = await prisma.voucher.create({
        data: {
          code: `W2C1USE${suffix.slice(-6)}`,
          description: 'Voucher dùng đúng 1 lần',
          discountAmount: new Prisma.Decimal('20000'),
          minOrderValue: new Prisma.Decimal('50000'),
          maxUsage: 1,
          usedCount: 0,
          startDate: new Date(Date.now() - 3600 * 1000),
          endDate: new Date(Date.now() + 24 * 3600 * 1000),
          isActive: true,
        },
      });
      createdVoucherIds.push(voucher.id);

      const makeReadySession = async (tag: string) => {
        const tbl = await prisma.restaurantTable.create({
          data: {
            branchId: branchQ1.id,
            areaId: areaQ1.id,
            code: `W2C-V${tag}-${suffix.slice(-4)}`,
            capacity: 4,
            status: 'OCCUPIED',
          },
        });
        createdTableIds.push(tbl.id);

        const ses = await prisma.serviceSession.create({
          data: {
            branchId: branchQ1.id,
            tableId: tbl.id,
            openedById: cashierQ1.id,
            sessionToken: `tok-v-${tag}-${suffix}`,
            status: 'OPEN',
            guestCount: 2,
          },
        });
        createdSessionIds.push(ses.id);

        await prisma.order.create({
          data: {
            sessionId: ses.id,
            orderNumber: `ORD-V-${tag}-${suffix.slice(-5)}`,
            status: 'SERVED',
            createdById: cashierQ1.id,
            totalEstimatedAmount: new Prisma.Decimal('100000'),
            orderItems: {
              create: {
                menuItemId: menuItem.id,
                itemName: menuItem.name,
                itemPrice: new Prisma.Decimal('100000'),
                quantity: 1,
                status: 'SERVED',
              },
            },
          },
        });
        return ses;
      };

      const ses1 = await makeReadySession('1');
      const ses2 = await makeReadySession('2');

      const results = await Promise.allSettled([
        invoiceService.processPayment(
          {
            sessionId: ses1.id,
            paymentMethod: 'CASH',
            cashierId: cashierQ1.id,
            voucherCode: voucher.code,
          },
          { role: 'CASHIER', branchId: branchQ1.id }
        ),
        invoiceService.processPayment(
          {
            sessionId: ses2.id,
            paymentMethod: 'CASH',
            cashierId: cashierQ1.id,
            voucherCode: voucher.code,
          },
          { role: 'CASHIER', branchId: branchQ1.id }
        ),
      ]);

      const succeeded = results.filter((r) => r.status === 'fulfilled');
      const rejected = results.filter((r) => r.status === 'rejected');

      expect(succeeded.length).toBe(1);
      expect(rejected.length).toBe(1);

      const freshVoucher = await prisma.voucher.findUnique({ where: { id: voucher.id } });
      expect(freshVoucher!.usedCount).toBe(1);

      const usages = await prisma.voucherUsage.findMany({ where: { voucherId: voucher.id } });
      expect(usages.length).toBe(1);
    });
  });

  // =========================================================================
  // 3. DEF-OPS-01: RESERVATION CONCURRENCY, 15-MIN BUFFER & CANCELLED CHECK-IN BLOCK
  // =========================================================================
  describe('DEF-OPS-01 — Reservation Concurrency, Buffer & Cancelled Check-in Block', () => {
    it('OPS01-1. Đặt bàn đồng thời cùng 1 bàn/khung giờ -> Đúng 1 thành công; kiểm tra 15 phút buffer; chặn check-in đơn CANCELLED', async () => {
      const suffix = `${Date.now()}-${Math.floor(Math.random() * 1000)}`;
      const tbl = await prisma.restaurantTable.create({
        data: {
          branchId: branchQ1.id,
          areaId: areaQ1.id,
          code: `W2C-R1-${suffix.slice(-5)}`,
          capacity: 4,
          status: 'AVAILABLE',
        },
      });
      createdTableIds.push(tbl.id);

      const futureDateIct = new Intl.DateTimeFormat('en-CA', {
        timeZone: 'Asia/Ho_Chi_Minh',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
      }).format(new Date(Date.now() + 2 * 86400 * 1000));
      const slotTime = new Date(`${futureDateIct}T12:00:00+07:00`);

      // 2 yêu cầu đặt cùng 1 bàn cùng thời điểm -> chỉ 1 thành công
      const [r1, r2] = await Promise.allSettled([
        reservationService.createReservation({
          branchId: branchQ1.id,
          tableId: tbl.id,
          guestName: 'Khách Race 1',
          guestPhone: '0901111111',
          guestCount: 2,
          reservationTime: slotTime.toISOString(),
          durationMinutes: 90,
        }),
        reservationService.createReservation({
          branchId: branchQ1.id,
          tableId: tbl.id,
          guestName: 'Khách Race 2',
          guestPhone: '0902222222',
          guestCount: 2,
          reservationTime: slotTime.toISOString(),
          durationMinutes: 90,
        }),
      ]);

      const okList = [r1, r2].filter((r) => r.status === 'fulfilled') as PromiseFulfilledResult<any>[];
      const errList = [r1, r2].filter((r) => r.status === 'rejected');
      expect(okList.length).toBe(1);
      expect(errList.length).toBe(1);
      const winner = okList[0].value;
      createdReservationIds.push(winner.id);

      // Đặt tiếp sau đúng 100 phút (90 phút ăn + chỉ 10 phút < 15 phút buffer dọn dẹp) -> PHẢI bị từ chối!
      const tooCloseSlot = new Date(slotTime.getTime() + 100 * 60 * 1000);
      await expect(
        reservationService.createReservation({
          branchId: branchQ1.id,
          tableId: tbl.id,
          guestName: 'Khách Vi Phạm Buffer',
          guestPhone: '0903333333',
          guestCount: 2,
          reservationTime: tooCloseSlot.toISOString(),
          durationMinutes: 60,
        })
      ).rejects.toThrow(/đã có khách đặt trước|khung giờ/i);

      // Hủy đơn winner -> Cố check-in đơn CANCELLED -> PHẢI bị từ chối!
      await prisma.reservation.update({
        where: { id: winner.id },
        data: { status: 'CANCELLED' },
      });

      await expect(
        reservationService.checkInReservation(winner.id, cashierQ1.id, {
          userId: cashierQ1.id,
          email: cashierQ1.email,
          role: 'RECEPTIONIST',
          fullName: cashierQ1.fullName,
          branchId: branchQ1.id,
        })
      ).rejects.toThrow(/CANCELLED|hủy|không thể check-in/i);
    });
  });

  // =========================================================================
  // 4. DEF-OPS-02: WALK-IN SESSION BRANCH ISOLATION
  // =========================================================================
  describe('DEF-OPS-02 — Walk-in Session Branch Isolation', () => {
    it('OPS02-1. requestWalkInSession với cùng mã bàn ở Q1 và Q3 phải mở đúng bàn của branchId được chỉ định', async () => {
      const suffix = `${Date.now()}-${Math.floor(Math.random() * 1000)}`;
      const sharedCode = `WK-${suffix.slice(-5)}`;

      const tblQ1 = await prisma.restaurantTable.create({
        data: {
          branchId: branchQ1.id,
          areaId: areaQ1.id,
          code: sharedCode,
          capacity: 4,
          status: 'AVAILABLE',
        },
      });
      const tblQ3 = await prisma.restaurantTable.create({
        data: {
          branchId: branchQ3.id,
          areaId: areaQ3.id,
          code: sharedCode,
          capacity: 4,
          status: 'AVAILABLE',
        },
      });
      createdTableIds.push(tblQ1.id, tblQ3.id);

      const ses = await sessionService.requestWalkInSession({
        branchId: branchQ3.id,
        tableCode: sharedCode,
        guestCount: 2,
        userId: customerA.id,
      });
      createdSessionIds.push(ses.id);

      expect(ses.branchId).toBe(branchQ3.id);
      expect(ses.tableId).toBe(tblQ3.id);
    });
  });

  // =========================================================================
  // 5. REFUND INVOICE AUDITLOG ATOMICITY
  // =========================================================================
  describe('Refund Invoice Atomic AuditLog Rollback', () => {
    it('REFUND-1. Nếu ghi AuditLog thất bại trong refundInvoice -> ROLLBACK toàn bộ Invoice/Payment về PAID/SUCCESS', async () => {
      const suffix = `${Date.now()}-${Math.floor(Math.random() * 1000)}`;
      const tbl = await prisma.restaurantTable.create({
        data: {
          branchId: branchQ1.id,
          areaId: areaQ1.id,
          code: `W2C-RF-${suffix.slice(-5)}`,
          capacity: 4,
          status: 'CLEANING',
        },
      });
      createdTableIds.push(tbl.id);

      const ses = await prisma.serviceSession.create({
        data: {
          branchId: branchQ1.id,
          tableId: tbl.id,
          openedById: cashierQ1.id,
          sessionToken: `tok-rf-${suffix}`,
          status: 'CLOSED',
          guestCount: 2,
        },
      });
      createdSessionIds.push(ses.id);

      const inv = await prisma.invoice.create({
        data: {
          sessionId: ses.id,
          invoiceNumber: `INV-RF-${suffix}`,
          subtotal: new Prisma.Decimal('100000'),
          taxAmount: new Prisma.Decimal('8000'),
          serviceFeeAmount: new Prisma.Decimal('5000'),
          finalAmount: new Prisma.Decimal('113000'),
          status: 'PAID',
          paymentMethod: 'CASH',
          paidAt: new Date(),
          payments: {
            create: {
              transactionCode: `TXN-RF-${suffix}`,
              amount: new Prisma.Decimal('113000'),
              paymentMethod: 'CASH',
              status: 'SUCCESS',
            },
          },
        },
        include: { payments: true },
      });

      // Giả lập lỗi ghi AuditLog bên trong transaction
      const origTx = prisma.$transaction.bind(prisma);
      const txSpy = (prisma as any).$transaction;
      (prisma as any).$transaction = async (fn: any, opts?: any) =>
        origTx(async (tx: any) => {
          const proxyTx = new Proxy(tx, {
            get(target, prop) {
              if (prop === 'auditLog') {
                return {
                  create: async () => {
                    throw new Error('Simulated Refund AuditLog Failure');
                  },
                };
              }
              return (target as any)[prop];
            },
          });
          return fn(proxyTx);
        }, opts);

      try {
        await expect(
          invoiceService.refundInvoice(
            inv.id,
            'Test rollback',
            cashierQ1.id,
            cashierQ1.email,
            'MANAGER',
            branchQ1.id
          )
        ).rejects.toThrow(/Simulated Refund AuditLog Failure/);
      } finally {
        (prisma as any).$transaction = txSpy;
      }

      // Invoice & Payment PHẢI vẫn là PAID & SUCCESS (đã rollback hoàn toàn)
      const freshInv = await prisma.invoice.findUnique({
        where: { id: inv.id },
        include: { payments: true },
      });
      expect(freshInv!.status).toBe('PAID');
      expect(freshInv!.payments[0].status).toBe('SUCCESS');
    });
  });

  // =========================================================================
  // 6. DEF-DB-01: FAIL-FAST IN PERSISTENT DB MODE (FORECAST & SEARCH)
  // =========================================================================
  describe('DEF-DB-01 — Fail-Fast on DB Error in Persistent Mode (Forecast & Search)', () => {
    it('DB01-1. forecastService và searchService PHẢI ném lỗi DB khi REQUIRE_PERSISTENT_DB=true thay vì trả rỗng/DATABASE_ERROR 200', async () => {
      const prevPersistent = process.env.REQUIRE_PERSISTENT_DB;
      process.env.REQUIRE_PERSISTENT_DB = 'true';
      const origFindInv = prisma.invoice.findMany;
      const origFindTbl = prisma.restaurantTable.findMany;

      (prisma.invoice as any).findMany = async () => {
        throw new Error('Simulated DB Outage Forecast');
      };
      (prisma.restaurantTable as any).findMany = async () => {
        throw new Error('Simulated DB Outage Search');
      };

      try {
        await expect(forecastService.getRevenueForecast(branchQ1.id)).rejects.toThrow(
          /Simulated DB Outage Forecast/
        );
        await expect(searchService.search('B01')).rejects.toThrow(
          /Simulated DB Outage Search/
        );
      } finally {
        (prisma.invoice as any).findMany = origFindInv;
        (prisma.restaurantTable as any).findMany = origFindTbl;
        if (prevPersistent === undefined) {
          delete process.env.REQUIRE_PERSISTENT_DB;
        } else {
          process.env.REQUIRE_PERSISTENT_DB = prevPersistent;
        }
      }
    });
  });
});

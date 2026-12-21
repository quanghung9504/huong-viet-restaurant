import { describe, it, expect, beforeAll } from 'vitest';
import request from 'supertest';
import bcrypt from 'bcryptjs';
import { app } from '../src/app.js';
import { prisma } from '../src/lib/prisma.js';
import { authService } from '../src/modules/auth/auth.service.js';
import { orderService } from '../src/modules/orders/order.service.js';

describe('PHASE 5: Security Hardening, Business Consistency & Production Readiness', () => {
  let testUser: any;
  let testBranch: any;
  let testTable: any;

  beforeAll(async () => {
    const branch = await prisma.branch.findFirst({ where: { code: 'HV-Q1' } });
    testBranch = branch;

    testTable = await prisma.restaurantTable.findFirst({ where: { branchId: testBranch.id } });

    // Tạo user riêng biệt để kiểm thử brute-force lockout
    const passwordHash = await bcrypt.hash('CorrectPass@123', 10);
    testUser = await prisma.user.upsert({
      where: { email: 'lockout_test@huongviet.com' },
      update: {
        passwordHash,
        failedLoginAttempts: 0,
        lockedUntil: null,
        isActive: true,
      },
      create: {
        email: 'lockout_test@huongviet.com',
        fullName: 'Nguyễn Văn Kiểm Thử Lockout',
        passwordHash,
        role: 'CUSTOMER',
        failedLoginAttempts: 0,
        lockedUntil: null,
      },
    });
  });

  describe('1. Security Headers & Information Leakage Audit', () => {
    it('Response phải chứa đầy đủ các Security Headers tiêu chuẩn', async () => {
      const res = await request(app).get('/api/v1/health');

      expect(res.headers['x-content-type-options']).toBe('nosniff');
      expect(res.headers['x-frame-options']).toBe('SAMEORIGIN');
      expect(res.headers['x-xss-protection']).toBe('1; mode=block');
      expect(res.headers['referrer-policy']).toBe('strict-origin-when-cross-origin');
      expect(res.headers['permissions-policy']).toBeDefined();
    });

    it('Health check endpoint không làm lộ bí mật hoặc thông tin database nội bộ', async () => {
      const res = await request(app).get('/api/v1/health');

      expect(res.status).toBe(200);
      expect(res.body.status).toBe('UP');
      expect(res.body.database).toBe('CONNECTED');

      // Không để lộ password hoặc url
      const bodyStr = JSON.stringify(res.body);
      expect(bodyStr).not.toContain('postgrespassword');
      expect(bodyStr).not.toContain('postgresql://');
      expect(bodyStr).not.toContain('Admin@123456');
    });
  });

  describe('2. Rate Limiting (Phòng thủ chống Brute-force & DoS)', () => {
    it('Chặn yêu cầu với mã 429 Too Many Requests khi gửi vượt ngưỡng rate limit', async () => {
      // Gửi header x-test-rate-limit để kích hoạt kiểm tra rate limit trong Vitest
      const testIp = '192.168.100.55';

      let lastRes: any;
      for (let i = 0; i < 12; i++) {
        lastRes = await request(app)
          .post('/api/v1/auth/login')
          .set('x-test-rate-limit', 'true')
          .set('X-Forwarded-For', testIp)
          .send({
            email: 'nonexistent@gmail.com',
            password: 'wrongpassword',
          });
      }

      // Vượt quá 10 requests/phút -> phải trả về 429
      expect(lastRes.status).toBe(429);
      expect(lastRes.body.success).toBe(false);
      expect(lastRes.body.message).toContain('quá nhiều lần');
      expect(lastRes.headers['retry-after']).toBeDefined();
    });
  });

  describe('3. Account Lockout Protection (Khóa tài khoản khi nhập sai 5 lần)', () => {
    it('Tài khoản bị tạm khóa sau 5 lần nhập sai mật khẩu liên tiếp và từ chối cả khi nhập đúng mật khẩu', async () => {
      // 4 lần đầu nhập sai
      for (let i = 0; i < 4; i++) {
        await expect(
          authService.login('lockout_test@huongviet.com', 'WrongPassword123!')
        ).rejects.toThrow(/Email hoặc mật khẩu không chính xác/);
      }

      // Lần thứ 5 nhập sai -> ném thông báo tạm khóa 15 phút
      await expect(
        authService.login('lockout_test@huongviet.com', 'WrongPassword123!')
      ).rejects.toThrow(/tạm khóa 15 phút/);

      // Kiểm tra trong PostgreSQL: user đã có lockedUntil
      const dbUser = await prisma.user.findUnique({
        where: { email: 'lockout_test@huongviet.com' },
      });
      expect(dbUser!.failedLoginAttempts).toBe(5);
      expect(dbUser!.lockedUntil).not.toBeNull();
      expect(new Date(dbUser!.lockedUntil!).getTime()).toBeGreaterThan(Date.now());

      // Lần thứ 6: Dù nhập ĐÚNG mật khẩu 'CorrectPass@123' nhưng vẫn bị chặn vì tài khoản đang bị khóa
      await expect(
        authService.login('lockout_test@huongviet.com', 'CorrectPass@123')
      ).rejects.toThrow(/Tài khoản tạm thời bị khóa/);

      // Dọn dẹp: Mở khóa lại cho user
      await prisma.user.update({
        where: { id: testUser.id },
        data: { failedLoginAttempts: 0, lockedUntil: null },
      });
    });
  });

  describe('4. Business Consistency Verification (Tính nhất quán nghiệp vụ)', () => {
    it('Chặn gọi món khi phiên bàn đã CLOSED', async () => {
      // 1. Tạo session đã đóng
      const closedSession = await prisma.serviceSession.create({
        data: {
          branchId: testBranch.id,
          tableId: testTable.id,
          openedById: testUser.id,
          sessionToken: `token-closed-test-${Date.now()}`,
          status: 'CLOSED',
          guestCount: 2,
          closedAt: new Date(),
        },
      });

      const menuItem = await prisma.menuItem.findFirst();

      // Cố tình tạo đơn gọi món vào session đã đóng
      await expect(
        orderService.createOrder({
          sessionId: closedSession.id,
          createdById: testUser.id,
          items: [{ menuItemId: menuItem!.id, quantity: 1 }],
        })
      ).rejects.toThrow(/Phiên phục vụ không tồn tại hoặc đã kết thúc/);
    });

    it('Đơn hàng có cả món SERVED và món CANCELLED phải tự động đồng bộ trạng thái Order thành SERVED', async () => {
      // 1. Tạo session mở
      const openSession = await prisma.serviceSession.create({
        data: {
          branchId: testBranch.id,
          tableId: testTable.id,
          openedById: testUser.id,
          sessionToken: `token-mixed-order-${Date.now()}`,
          status: 'OPEN',
          guestCount: 2,
        },
      });

      const menuItem = await prisma.menuItem.create({
        data: {
          code: `ITEM-SYNC-${Date.now()}`,
          name: 'Món Test Đồng Bộ Trạng Thái',
          basePrice: 50000,
          categoryId: (await prisma.menuCategory.findFirst())!.id,
        },
      });

      // 2. Tạo đơn 2 món
      const order = await orderService.createOrder({
        sessionId: openSession.id,
        createdById: testUser.id,
        items: [
          { menuItemId: menuItem.id, quantity: 1 },
          { menuItemId: menuItem.id, quantity: 1 },
        ],
      });

      const items = (order as any).orderItems || (order as any).items;
      expect(items.length).toBe(2);

      // Món 1: PENDING -> COOKING -> SERVED
      await orderService.updateOrderItemStatus(items[0].id, 'COOKING');
      await orderService.updateOrderItemStatus(items[0].id, 'SERVED');

      // Món 2: PENDING -> CANCELLED (Khách đổi ý hủy món)
      await orderService.updateOrderItemStatus(items[1].id, 'CANCELLED', 'Khách đổi ý');

      // 3. Kiểm tra Order cha: Vì tất cả các món không bị hủy đều đã SERVED, Order phải là SERVED
      const parentOrder = await prisma.order.findUnique({
        where: { id: order.id },
      });
      expect(parentOrder!.status).toBe('SERVED');
    });

    it('Món bị hủy sau khi COOKING không tự động hoàn kho nguyên liệu (Ghi nhận phế phẩm)', async () => {
      // Tạo nguyên liệu test
      const ing = await prisma.ingredient.create({
        data: {
          code: `ING-SPOIL-${Date.now()}`,
          name: 'Rau Tươi Chế Biến Nhiệt',
          unit: 'kg',
          currentStock: 10.0,
          minStockAlert: 2.0,
        },
      });

      // Tạo món ăn có BOM
      const menu = await prisma.menuItem.create({
        data: {
          code: `ITEM-SPOIL-${Date.now()}`,
          name: 'Món Rau Xào Test Phế Phẩm',
          basePrice: 60000,
          categoryId: (await prisma.menuCategory.findFirst())!.id,
          recipeItems: {
            create: {
              ingredientId: ing.id,
              quantityNeeded: 1.0, // Cần 1.0 kg
            },
          },
        },
      });

      const session = await prisma.serviceSession.create({
        data: {
          branchId: testBranch.id,
          tableId: testTable.id,
          openedById: testUser.id,
          sessionToken: `token-spoil-${Date.now()}`,
          status: 'OPEN',
          guestCount: 1,
        },
      });

      const order = await orderService.createOrder({
        sessionId: session.id,
        createdById: testUser.id,
        items: [{ menuItemId: menu.id, quantity: 1 }],
      });
      const orderItem = ((order as any).orderItems || (order as any).items)[0];

      // Bếp bắt đầu nấu (COOKING) -> Tồn kho giảm từ 10.0 xuống 9.0
      await orderService.updateOrderItemStatus(orderItem.id, 'COOKING');
      const stockAfterCooking = await prisma.branchInventory.findUnique({
        where: { branchId_ingredientId: { branchId: testBranch.id, ingredientId: ing.id } },
      });
      expect(Number(stockAfterCooking!.currentStock)).toBeCloseTo(9.0, 4);

      // Đang nấu thì khách báo hủy hoặc món bị cháy khét (CANCELLED)
      await orderService.updateOrderItemStatus(orderItem.id, 'CANCELLED', 'Món bị cháy khét');

      // Tồn kho KHÔNG được hoàn lại (vẫn phải là 9.0 kg vì đã hao hụt phế phẩm trong bếp)
      const stockAfterCancel = await prisma.branchInventory.findUnique({
        where: { branchId_ingredientId: { branchId: testBranch.id, ingredientId: ing.id } },
      });
      expect(Number(stockAfterCancel!.currentStock)).toBeCloseTo(9.0, 4);

      // Bản ghi InventoryMovement phải được chuyển phân loại chính xác sang EXPORT_SPOILAGE
      const movement = await prisma.inventoryMovement.findFirst({
        where: { referenceId: `order-item:${orderItem.id}:${ing.id}` },
      });
      expect(movement).toBeDefined();
      expect(movement!.type).toBe('EXPORT_SPOILAGE');
      expect(movement!.reason).toContain('Phế phẩm');
    });

    it('Hai request đồng thời cùng thanh toán một phiên bàn không sinh lặp hóa đơn và giao dịch', async () => {
      const { invoiceService } = await import('../src/modules/invoices/invoice.service.js');

      // 1. Tạo session
      const paySession = await prisma.serviceSession.create({
        data: {
          branchId: testBranch.id,
          tableId: testTable.id,
          openedById: testUser.id,
          sessionToken: `token-concurrent-pay-${Date.now()}`,
          status: 'OPEN',
          guestCount: 2,
        },
      });

      const menuItem = await prisma.menuItem.findFirst({ where: { status: 'AVAILABLE' } });
      await orderService.createOrder({
        sessionId: paySession.id,
        createdById: testUser.id,
        items: [{ menuItemId: menuItem!.id, quantity: 1 }],
      });
      await prisma.orderItem.updateMany({ where: { order: { sessionId: paySession.id } }, data: { status: 'SERVED' } });

      // 2. Gửi đồng thời 2 request thanh toán cùng session và idempotencyKey
      const idempKey = `idemp-concurrent-${Date.now()}`;
      const [res1, res2] = await Promise.allSettled([
        invoiceService.processPayment({
          sessionId: paySession.id,
          paymentMethod: 'CASH',
          idempotencyKey: idempKey,
        }),
        invoiceService.processPayment({
          sessionId: paySession.id,
          paymentMethod: 'CASH',
          idempotencyKey: idempKey,
        }),
      ]);

      // Ít nhất 1 fulfilled hoặc cả hai trả về cùng hóa đơn
      expect(res1.status === 'fulfilled' || res2.status === 'fulfilled').toBe(true);

      // Đối chiếu trong PostgreSQL: Bắt buộc chỉ có DUY NHẤT 1 Invoice cho session này
      const invoices = await prisma.invoice.findMany({
        where: { sessionId: paySession.id },
      });
      expect(invoices.length).toBe(1);

      // Bắt buộc chỉ có DUY NHẤT 1 Payment cho invoice đó
      const payments = await prisma.payment.findMany({
        where: { invoiceId: invoices[0].id },
      });
      expect(payments.length).toBe(1);
      expect(payments[0].status).toBe('SUCCESS');
    });
  });
});


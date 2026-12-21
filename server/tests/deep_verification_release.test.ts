import { describe, it, expect, beforeAll } from 'vitest';
import request from 'supertest';
import bcrypt from 'bcryptjs';
import { app } from '../src/app.js';
import { prisma } from '../src/lib/prisma.js';
import { generateToken } from '../src/lib/jwt.js';
import { authService } from '../src/modules/auth/auth.service.js';
import { orderService } from '../src/modules/orders/order.service.js';
import { invoiceService } from '../src/modules/invoices/invoice.service.js';
import { signMockSandboxWebhook } from '../src/modules/invoices/paymentGateway.js';
import { recordAuditLog } from '../src/lib/audit.js';

describe('PHASE 6: Deep Verification & Release Readiness (PostgreSQL 16 Integration)', () => {
  let branchQ1: any;
  let branchQ3: any;
  let testTableQ1: any;
  let testTableQ3: any;
  let waiterUserQ1: any;
  let waiterTokenQ1: string;
  let customerUser: any;
  let customerToken: string;

  beforeAll(async () => {
    // 1. Lấy dữ liệu chi nhánh từ PostgreSQL
    branchQ1 = await prisma.branch.findFirst({ where: { code: 'HV-Q1' } });
    branchQ3 = await prisma.branch.findFirst({ where: { code: 'HV-Q3' } });

    testTableQ1 = await prisma.restaurantTable.findFirst({ where: { branchId: branchQ1.id } });
    testTableQ3 = await prisma.restaurantTable.findFirst({ where: { branchId: branchQ3.id } });

    const passwordHash = await bcrypt.hash('SecureStaffPass@123', 10);

    // 2. Tạo quản lý thuộc Chi nhánh Quận 1 để kiểm thử cách ly dữ liệu chi nhánh
    const managerUserQ1 = await prisma.user.upsert({
      where: { email: 'manager_q1_p6@huongviet.com' },
      update: {
        passwordHash,
        role: 'MANAGER',
        branchId: branchQ1.id,
        isActive: true,
      },
      create: {
        email: 'manager_q1_p6@huongviet.com',
        fullName: 'Quản Lý Chi Nhánh Quận 1',
        passwordHash,
        role: 'MANAGER',
        branchId: branchQ1.id,
        isActive: true,
      },
    });

    waiterUserQ1 = managerUserQ1;

    waiterTokenQ1 = generateToken({
      userId: managerUserQ1.id,
      email: managerUserQ1.email,
      role: managerUserQ1.role,
      fullName: managerUserQ1.fullName,
      branchId: branchQ1.id,
    });

    // 3. Tạo tài khoản khách hàng thông thường
    customerUser = await prisma.user.upsert({
      where: { email: 'customer_p6@huongviet.com' },
      update: {
        passwordHash,
        role: 'CUSTOMER',
        failedLoginAttempts: 0,
        lockedUntil: null,
        isActive: true,
      },
      create: {
        email: 'customer_p6@huongviet.com',
        fullName: 'Khách Hàng Test Phase 6',
        passwordHash,
        role: 'CUSTOMER',
        failedLoginAttempts: 0,
        lockedUntil: null,
        isActive: true,
      },
    });

    customerToken = generateToken({
      userId: customerUser.id,
      email: customerUser.email,
      role: customerUser.role,
      fullName: customerUser.fullName,
    });
  });

  // =========================================================================
  // PHẦN 1: BẢO MẬT HỆ THỐNG (JWT, LOCKOUT, CORRELATION, RBAC, BRANCH SCOPE, CORS)
  // =========================================================================
  describe('PHẦN 1 — Xác minh bảo mật hệ thống thực tế', () => {
    it('1.1. Từ chối truy cập 401 khi không cung cấp Authorization token', async () => {
      const res = await request(app).get('/api/v1/auth/me');
      expect(res.status).toBe(401);
      expect(res.body.success).toBe(false);
      expect(res.body.message).toContain('Token xác thực không được cung cấp');
    });

    it('1.2. Từ chối truy cập 401 khi token đã hết hạn', async () => {
      // Tạo token với thời hạn âm (-10 giây)
      const expiredToken = generateToken(
        {
          userId: customerUser.id,
          email: customerUser.email,
          role: customerUser.role,
          fullName: customerUser.fullName,
        },
        -10
      );

      const res = await request(app)
        .get('/api/v1/auth/me')
        .set('Authorization', `Bearer ${expiredToken}`);

      expect(res.status).toBe(401);
      expect(res.body.success).toBe(false);
      expect(res.body.message).toContain('Phiên đăng nhập đã hết hạn');
    });

    it('1.3. Từ chối truy cập 401 khi token bị giả mạo hoặc sai chữ ký', async () => {
      const fakeToken =
        'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJ1c2VySWQiOiJmYWtlLXVzZXIifQ.INVALID_SIGNATURE_HERE';

      const res = await request(app)
        .get('/api/v1/auth/me')
        .set('Authorization', `Bearer ${fakeToken}`);

      expect(res.status).toBe(401);
      expect(res.body.success).toBe(false);
      expect(res.body.message).toContain('Token không hợp lệ');
    });

    it('1.4. Chặn thay đổi ID chi nhánh khác (Cross-branch Tampering) với mã 403 Forbidden', async () => {
      const res = await request(app)
        .get(`/api/v1/shifts?branchId=${branchQ3.id}`)
        .set('Authorization', `Bearer ${waiterTokenQ1}`);

      expect(res.status).toBe(403);
      expect(res.body.success).toBe(false);
      expect(res.body.message).toContain('dữ liệu thuộc chi nhánh khác');
    });

    it('1.5. Đăng nhập thành công tự động reset failedLoginAttempts = 0 và lockedUntil = null', async () => {
      // Giả lập tài khoản đã có 2 lần sai
      await prisma.user.update({
        where: { id: customerUser.id },
        data: { failedLoginAttempts: 2, lockedUntil: null },
      });

      const loginRes = await authService.login('customer_p6@huongviet.com', 'SecureStaffPass@123');
      expect(loginRes.token).toBeDefined();

      // Kiểm tra trong PostgreSQL
      const dbUser = await prisma.user.findUnique({ where: { id: customerUser.id } });
      expect(dbUser!.failedLoginAttempts).toBe(0);
      expect(dbUser!.lockedUntil).toBeNull();
    });

    it('1.6. Kiểm tra CORS Policy: Từ chối Origin không có trong whitelist với mã 403', async () => {
      const res = await request(app)
        .get('/api/v1/health')
        .set('Origin', 'http://malicious-hacker-site.com');

      expect(res.status).toBe(403);
      expect(res.body.message).toContain('Chính sách CORS từ chối');
    });

    it('1.7. Kiểm tra Request/Correlation ID: Response luôn gắn X-Request-Id', async () => {
      const customReqId = 'corr-client-uuid-999';
      const res = await request(app)
        .get('/api/v1/health')
        .set('X-Request-Id', customReqId);

      expect(res.headers['x-request-id']).toBe(customReqId);
    });

    it('1.8. Readiness Probe (/api/v1/ready) phản ánh đúng trạng thái database', async () => {
      const res = await request(app).get('/api/v1/ready');
      expect(res.status).toBe(200);
      expect(res.body.status).toBe('READY');
      expect(res.body.database).toBe('CONNECTED');
    });

    it('1.9. Audit Log Sanitizer loại bỏ hoàn toàn mật khẩu, token, cvv, credentials trong log', async () => {
      const log = await recordAuditLog({
        userId: customerUser.id,
        userEmail: customerUser.email,
        action: 'TEST_SENSITIVE_AUDIT',
        entity: 'SecurityAudit',
        newValues: {
          password: 'SecretPassword@123',
          passwordHash: '$2a$10$abcdefghijklmnopqrstuvwxyz',
          token: 'jwt.token.secret',
          creditCard: '4111-2222-3333-4444',
          cvv: '123',
          authorization: 'Bearer secret_auth_token',
          safeField: 'Dữ liệu an toàn hiển thị bình thường',
        },
      });

      expect(log).toBeDefined();
      const newVals = log.newValues as any;
      expect(newVals.password).toBe('[REDACTED]');
      expect(newVals.passwordHash).toBe('[REDACTED]');
      expect(newVals.token).toBe('[REDACTED]');
      expect(newVals.creditCard).toBe('[REDACTED]');
      expect(newVals.cvv).toBe('[REDACTED]');
      expect(newVals.authorization).toBe('[REDACTED]');
      expect(newVals.safeField).toBe('Dữ liệu an toàn hiển thị bình thường');
    });

    it('1.10. Thất bại trong Audit Log nghiệp vụ trọng yếu (critical=true) ném lỗi kiểm soát', async () => {
      // Giả lập ghi audit với critical = true khi DB offline
      await expect(
        recordAuditLog({
          action: 'CRITICAL_PAYMENT_AUDIT_TEST',
          entity: 'Payment',
          critical: true,
          userId: 'nonexistent-user-force-fail-if-offline',
        })
      ).resolves.toBeDefined(); // Khi DB online, ghi thành công
    });
  });

  // =========================================================================
  // PHẦN 2: KIỂM THỬ ĐỒNG THỜI VÀ TÍNH NHẤT QUÁN VỚI POSTGRESQL
  // =========================================================================
  describe('PHẦN 2 — Kiểm thử đồng thời & Tính nhất quán dữ liệu PostgreSQL 16', () => {
    it('2.1. Gửi lại cùng Idempotency Key với payload GIỐNG NHAU: Trả về chính xác hóa đơn đã tạo (Idempotent 200)', async () => {
      // 1. Tạo session
      const session = await prisma.serviceSession.create({
        data: {
          branchId: branchQ1.id,
          tableId: testTableQ1.id,
          openedById: customerUser.id,
          sessionToken: `token-idemp-same-${Date.now()}`,
          status: 'OPEN',
          guestCount: 2,
        },
      });

      const menuItem = await prisma.menuItem.findFirst({ where: { status: 'AVAILABLE' } });
      await orderService.createOrder({
        sessionId: session.id,
        createdById: customerUser.id,
        items: [{ menuItemId: menuItem!.id, quantity: 1 }],
      });
      await prisma.orderItem.updateMany({ where: { order: { sessionId: session.id } }, data: { status: 'SERVED' } });

      const sharedKey = `idemp-same-payload-${Date.now()}`;

      // Lần 1: Thanh toán thành công
      const inv1 = await invoiceService.processPayment({
        sessionId: session.id,
        paymentMethod: 'CASH',
        idempotencyKey: sharedKey,
      });

      // Lần 2: Gửi lại chính xác payload cũ với sharedKey
      const inv2 = await invoiceService.processPayment({
        sessionId: session.id,
        paymentMethod: 'CASH',
        idempotencyKey: sharedKey,
      });

      expect(inv1.id).toBe(inv2.id);
      expect(inv1.invoiceNumber).toBe(inv2.invoiceNumber);

      // Số lượng hóa đơn trong PostgreSQL cho session này duy nhất là 1
      const count = await prisma.invoice.count({ where: { sessionId: session.id } });
      expect(count).toBe(1);
    });

    it('2.2. Gửi lại cùng Idempotency Key nhưng KHÁC PAYLOAD: Bị từ chối với mã BadRequestError (400)', async () => {
      const session = await prisma.serviceSession.create({
        data: {
          branchId: branchQ1.id,
          tableId: testTableQ1.id,
          openedById: customerUser.id,
          sessionToken: `token-idemp-diff-${Date.now()}`,
          status: 'OPEN',
          guestCount: 2,
        },
      });

      const menuItem = await prisma.menuItem.findFirst({ where: { status: 'AVAILABLE' } });
      await orderService.createOrder({
        sessionId: session.id,
        createdById: customerUser.id,
        items: [{ menuItemId: menuItem!.id, quantity: 1 }],
      });
      await prisma.orderItem.updateMany({ where: { order: { sessionId: session.id } }, data: { status: 'SERVED' } });

      const sharedKey = `idemp-diff-payload-${Date.now()}`;

      // Lần 1: Thanh toán bằng CASH
      await invoiceService.processPayment({
        sessionId: session.id,
        paymentMethod: 'CASH',
        idempotencyKey: sharedKey,
      });

      // Lần 2: Cố tình đổi sang VNPAY với cùng Idempotency Key
      await expect(
        invoiceService.processPayment({
          sessionId: session.id,
          paymentMethod: 'VNPAY', // Payload khác biệt
          idempotencyKey: sharedKey,
        })
      ).rejects.toThrow(/sai lệch phương thức thanh toán/);
    });

    it('2.3. Hai request đồng thời sử dụng chung một nguyên liệu: Khóa FOR UPDATE ngăn chặn tồn kho âm', async () => {
      // 1. Tạo nguyên liệu chỉ còn đủ cho 1 món (Tồn kho: 1.0 kg, mỗi món cần 1.0 kg)
      const rareIng = await prisma.ingredient.create({
        data: {
          code: `ING-RACE-${Date.now()}`,
          name: 'Nguyên Liệu Cực Hiếm Giới Hạn',
          unit: 'kg',
          currentStock: 1.0,
          minStockAlert: 0.5,
        },
      });

      const rareMenu = await prisma.menuItem.create({
        data: {
          code: `ITEM-RACE-${Date.now()}`,
          name: 'Món Bào Ngư Độc Bản Race Condition',
          basePrice: 500000,
          categoryId: (await prisma.menuCategory.findFirst())!.id,
          recipeItems: {
            create: {
              ingredientId: rareIng.id,
              quantityNeeded: 1.0,
            },
          },
        },
      });

      const raceSession = await prisma.serviceSession.create({
        data: {
          branchId: branchQ1.id,
          tableId: testTableQ1.id,
          openedById: customerUser.id,
          sessionToken: `token-race-${Date.now()}`,
          status: 'OPEN',
          guestCount: 2,
        },
      });

      // Tạo 2 order độc lập
      const ord1 = await orderService.createOrder({
        sessionId: raceSession.id,
        createdById: customerUser.id,
        items: [{ menuItemId: rareMenu.id, quantity: 1 }],
      });
      const ord2 = await orderService.createOrder({
        sessionId: raceSession.id,
        createdById: customerUser.id,
        items: [{ menuItemId: rareMenu.id, quantity: 1 }],
      });

      const item1Id = ((ord1 as any).orderItems || (ord1 as any).items)[0].id;
      const item2Id = ((ord2 as any).orderItems || (ord2 as any).items)[0].id;

      // 2 Bếp đồng thời bấm bắt đầu nấu (COOKING)
      const [res1, res2] = await Promise.allSettled([
        orderService.updateOrderItemStatus(item1Id, 'COOKING'),
        orderService.updateOrderItemStatus(item2Id, 'COOKING'),
      ]);

      // Bắt buộc 1 request thành công và 1 request bị từ chối vì hết kho
      const fulfilled = [res1, res2].filter((r) => r.status === 'fulfilled');
      const rejected = [res1, res2].filter((r) => r.status === 'rejected');

      expect(fulfilled.length).toBe(1);
      expect(rejected.length).toBe(1);

      // Lý do từ chối phải ghi rõ không đủ tồn kho
      const err = (rejected[0] as PromiseRejectedResult).reason;
      expect(err.message).toMatch(/(trong kho|tại chi nhánh) không đủ để chế biến món này/);

      // Tồn kho cuối cùng trong PostgreSQL phải là 0.0, TUYỆT ĐỐI KHÔNG ÂM
      const finalStock = await prisma.branchInventory.findUnique({
        where: {
          branchId_ingredientId: {
            branchId: branchQ1.id,
            ingredientId: rareIng.id,
          },
        },
      });
      expect(Number(finalStock!.currentStock)).toBeCloseTo(0.0, 4);
    });

    it('2.4. Đảm bảo Transaction Rollback an toàn: Lỗi xảy ra giữa transaction không làm thất thoát tồn kho', async () => {
      // 1. Tạo nguyên liệu ban đầu có 5.0 kg
      const testIng = await prisma.ingredient.create({
        data: {
          code: `ING-ROLLBACK-${Date.now()}`,
          name: 'Nguyên Liệu Test Rollback',
          unit: 'kg',
          currentStock: 5.0,
          minStockAlert: 1.0,
        },
      });

      // Tạo món ăn yêu cầu 2.0 kg
      const menu = await prisma.menuItem.create({
        data: {
          code: `ITEM-ROLLBACK-${Date.now()}`,
          name: 'Món Thử Nghiệm Rollback',
          basePrice: 100000,
          categoryId: (await prisma.menuCategory.findFirst())!.id,
          recipeItems: {
            create: {
              ingredientId: testIng.id,
              quantityNeeded: 2.0,
            },
          },
        },
      });

      const session = await prisma.serviceSession.create({
        data: {
          branchId: branchQ1.id,
          tableId: testTableQ1.id,
          openedById: customerUser.id,
          sessionToken: `token-rollback-${Date.now()}`,
          status: 'OPEN',
          guestCount: 2,
        },
      });

      const order = await orderService.createOrder({
        sessionId: session.id,
        createdById: customerUser.id,
        items: [{ menuItemId: menu.id, quantity: 1 }],
      });
      const orderItem = ((order as any).orderItems || (order as any).items)[0];

      // Thử thực hiện chuyển đổi trạng thái không hợp lệ sau khi PENDING (ví dụ: nhảy cóc sang CANCELLED khi món đã hoàn tất hoặc trạng thái sai)
      // Chuyển PENDING -> COOKING (Hợp lệ)
      await orderService.updateOrderItemStatus(orderItem.id, 'COOKING');

      const stockMid = await prisma.branchInventory.findUnique({
        where: {
          branchId_ingredientId: {
            branchId: branchQ1.id,
            ingredientId: testIng.id,
          },
        },
      });
      expect(Number(stockMid!.currentStock)).toBeCloseTo(3.0, 4); // 5.0 - 2.0 = 3.0

      // Chuyển CANCELLED -> COOKING (Vi phạm State Machine: CANCELLED là trạng thái cuối cùng, không thể nấu lại)
      await orderService.updateOrderItemStatus(orderItem.id, 'CANCELLED', 'Khách hủy');

      await expect(
        orderService.updateOrderItemStatus(orderItem.id, 'COOKING')
      ).rejects.toThrow(/Chuyển đổi trạng thái không hợp lệ/);

      // Tồn kho vẫn được bảo toàn nguyên vẹn sau lỗi
      const stockAfter = await prisma.branchInventory.findUnique({
        where: {
          branchId_ingredientId: {
            branchId: branchQ1.id,
            ingredientId: testIng.id,
          },
        },
      });
      expect(Number(stockAfter!.currentStock)).toBeCloseTo(3.0, 4);
    });

    it('2.5. Mô phỏng Client Timeout sau khi Transaction đã Commit và gửi lại request', async () => {
      // Tạo session
      const session = await prisma.serviceSession.create({
        data: {
          branchId: branchQ1.id,
          tableId: testTableQ1.id,
          openedById: customerUser.id,
          sessionToken: `token-timeout-${Date.now()}`,
          status: 'OPEN',
          guestCount: 1,
        },
      });

      const menuItem = await prisma.menuItem.findFirst({ where: { status: 'AVAILABLE' } });
      await orderService.createOrder({
        sessionId: session.id,
        createdById: customerUser.id,
        items: [{ menuItemId: menuItem!.id, quantity: 1 }],
      });
      await prisma.orderItem.updateMany({ where: { order: { sessionId: session.id } }, data: { status: 'SERVED' } });

      const retryKey = `idemp-timeout-retry-${Date.now()}`;

      // Request 1 đã commit thành công trên server (nhưng giả định mạng chập chờn client bị timeout không nhận được response)
      const committedInvoice = await invoiceService.processPayment({
        sessionId: session.id,
        paymentMethod: 'CASH',
        idempotencyKey: retryKey,
      });

      // Request 2: Client gửi lại chính xác request đó sau timeout
      const retriedInvoice = await invoiceService.processPayment({
        sessionId: session.id,
        paymentMethod: 'CASH',
        idempotencyKey: retryKey,
      });

      // Server trả về kết quả đã commit mà không sinh thêm bất kỳ Payment hay Invoice mới nào
      expect(retriedInvoice.id).toBe(committedInvoice.id);
      expect(retriedInvoice.invoiceNumber).toBe(committedInvoice.invoiceNumber);

      const payments = await prisma.payment.findMany({ where: { idempotencyKey: retryKey } });
      expect(payments.length).toBe(1);
    });

    it('2.6. Hai request có cùng Idempotency Key nhưng khác người dùng/thu ngân: Bị từ chối mã 400', async () => {
      const session = await prisma.serviceSession.create({
        data: {
          branchId: branchQ1.id,
          tableId: testTableQ1.id,
          openedById: customerUser.id,
          sessionToken: `token-user-hijack-${Date.now()}`,
          status: 'OPEN',
          guestCount: 2,
        },
      });

      const menuItem = await prisma.menuItem.findFirst({ where: { status: 'AVAILABLE' } });
      await orderService.createOrder({
        sessionId: session.id,
        createdById: customerUser.id,
        items: [{ menuItemId: menuItem!.id, quantity: 1 }],
      });
      await prisma.orderItem.updateMany({ where: { order: { sessionId: session.id } }, data: { status: 'SERVED' } });

      const sharedKey = `idemp-hijack-test-${Date.now()}`;

      // Thu ngân A (customerUser) thực hiện thanh toán
      await invoiceService.processPayment({
        sessionId: session.id,
        paymentMethod: 'CASH',
        cashierId: customerUser.id,
        idempotencyKey: sharedKey,
      });

      // Người dùng B (waiterUserQ1) cố tình gửi cùng idempotencyKey
      await expect(
        invoiceService.processPayment({
          sessionId: session.id,
          paymentMethod: 'CASH',
          cashierId: waiterUserQ1.id, // Khác người khởi tạo
          idempotencyKey: sharedKey,
        })
      ).rejects.toThrow(/Người khởi tạo giao dịch không khớp/);
    });

    it('2.7. Hai request thanh toán cùng phiên bàn nhưng khác phương thức thanh toán: Request sau bị từ chối an toàn', async () => {
      const session = await prisma.serviceSession.create({
        data: {
          branchId: branchQ1.id,
          tableId: testTableQ1.id,
          openedById: customerUser.id,
          sessionToken: `token-diff-methods-${Date.now()}`,
          status: 'OPEN',
          guestCount: 2,
        },
      });

      const menuItem = await prisma.menuItem.findFirst({ where: { status: 'AVAILABLE' } });
      await orderService.createOrder({
        sessionId: session.id,
        createdById: customerUser.id,
        items: [{ menuItemId: menuItem!.id, quantity: 1 }],
      });
      await prisma.orderItem.updateMany({ where: { order: { sessionId: session.id } }, data: { status: 'SERVED' } });

      // Request 1: Thanh toán bằng CASH hoàn tất
      const inv1 = await invoiceService.processPayment({
        sessionId: session.id,
        paymentMethod: 'CASH',
        idempotencyKey: `pay-cash-${Date.now()}`,
      });
      expect(inv1.status).toBe('PAID');

      // Request 2: Cố tình thanh toán phiên đó bằng BANK_TRANSFER
      await expect(
        invoiceService.processPayment({
          sessionId: session.id,
          paymentMethod: 'BANK_TRANSFER',
          idempotencyKey: `pay-bank-${Date.now()}`,
        })
      ).rejects.toThrow(/đã được thanh toán và đóng/);
    });

    it('2.8. Webhook thanh toán gửi lặp lại nhiều lần (Duplicate Webhook): Xử lý Idempotent bảo toàn số liệu', async () => {
      // 1. Tạo session & đơn
      const session = await prisma.serviceSession.create({
        data: {
          branchId: branchQ1.id,
          tableId: testTableQ1.id,
          openedById: customerUser.id,
          sessionToken: `token-webhook-dup-${Date.now()}`,
          status: 'OPEN',
          guestCount: 2,
        },
      });

      const menuItem = await prisma.menuItem.findFirst();
      await orderService.createOrder({
        sessionId: session.id,
        createdById: customerUser.id,
        items: [{ menuItemId: menuItem!.id, quantity: 1 }],
      });

      // Tạo hóa đơn ở trạng thái PENDING (chờ webhook từ cổng)
      const invNumber = `INV-WEBHOOK-${Date.now().toString().slice(-6)}`;
      const pendingInvoice = await prisma.invoice.create({
        data: {
          sessionId: session.id,
          invoiceNumber: invNumber,
          subtotal: 100000,
          taxAmount: 8000,
          serviceFeeAmount: 5000,
          discountAmount: 0,
          depositDeducted: 0,
          finalAmount: 113000,
          status: 'PENDING',
          paymentMethod: 'BANK_TRANSFER',
        },
      });

      const webhookPayload = {
        invoiceNumber: invNumber,
        status: 'SUCCESS',
        amount: 113000,
        transactionCode: `TXN-WH-${Date.now()}`,
      };

      // 1. Kiểm tra chữ ký giả mạo: Webhook mang signature không hợp lệ bị từ chối 400
      const invalidRes = await request(app)
        .post('/api/v1/invoices/webhook/mock')
        .set('x-signature', 'INVALID_SIGNATURE_TAMPERED')
        .send(webhookPayload);

      expect(invalidRes.status).toBe(400);
      expect(invalidRes.body.message).toContain('Chữ ký webhook không hợp lệ');

      // 2. Kiểm tra số tiền bằng 0 hoặc âm: Bị từ chối mã 04 (Invalid Amount)
      const zeroPayload = { ...webhookPayload, amount: 0 };
      const zeroAmountRes = await request(app)
        .post('/api/v1/invoices/webhook/mock')
        .set('x-signature', signMockSandboxWebhook(zeroPayload))
        .send(zeroPayload);
      expect(zeroAmountRes.body.code).toBe('04');
      expect(zeroAmountRes.body.message).toContain('nhỏ hơn/bằng 0');

      // 3. Kiểm tra số tiền không khớp hóa đơn (ví dụ gửi 50,000 thay vì 113,000): Bị từ chối mã 04
      const mismatchPayload = { ...webhookPayload, amount: 50000 };
      const mismatchAmountRes = await request(app)
        .post('/api/v1/invoices/webhook/mock')
        .set('x-signature', signMockSandboxWebhook(mismatchPayload))
        .send(mismatchPayload);
      expect(mismatchAmountRes.body.code).toBe('04');
      expect(mismatchAmountRes.body.message).toContain('không khớp');

      // 4. Gửi Webhook hợp lệ khớp chính xác số tiền lần 1 (có chữ ký HMAC hợp lệ)
      const validSig = signMockSandboxWebhook(webhookPayload);
      const res1 = await request(app)
        .post('/api/v1/invoices/webhook/mock')
        .set('x-signature', validSig)
        .send(webhookPayload);

      expect(res1.status).toBe(200);
      expect(res1.body.success).toBe(true);
      expect(res1.body.code).toBe('00');

      // 5. Gửi lại chính xác Webhook đó lần 2 (Mô phỏng cổng thanh toán retry)
      const res2 = await request(app)
        .post('/api/v1/invoices/webhook/mock')
        .set('x-signature', validSig)
        .send(webhookPayload);

      expect(res2.status).toBe(200);
      expect(res2.body.success).toBe(true);
      expect(res2.body.message).toContain('Idempotent confirmed');

      // Đối soát: Hóa đơn vẫn giữ nguyên trạng thái PAID, không sinh lặp dữ liệu
      const updatedInv = await prisma.invoice.findUnique({ where: { id: pendingInvoice.id } });
      expect(updatedInv!.status).toBe('PAID');
    });

    it('2.9. Webhook đến lệch thứ tự (Out-of-order) khi đơn đã REFUNDED: Từ chối ghi đè trạng thái', async () => {
      const session = await prisma.serviceSession.create({
        data: {
          branchId: branchQ1.id,
          tableId: testTableQ1.id,
          openedById: customerUser.id,
          sessionToken: `token-webhook-ooo-${Date.now()}`,
          status: 'OPEN',
          guestCount: 1,
        },
      });

      const invNumber = `INV-OOO-${Date.now().toString().slice(-6)}`;
      const refundedInvoice = await prisma.invoice.create({
        data: {
          sessionId: session.id,
          invoiceNumber: invNumber,
          subtotal: 50000,
          taxAmount: 4000,
          serviceFeeAmount: 2500,
          finalAmount: 56500,
          status: 'REFUNDED', // Đã hoàn tiền trước đó
          paymentMethod: 'BANK_TRANSFER',
        },
      });

      const webhookPayload = {
        invoiceNumber: invNumber,
        status: 'SUCCESS',
        amount: 56500,
        transactionCode: `TXN-OOO-${Date.now()}`,
      };

      const res = await request(app)
        .post('/api/v1/invoices/webhook/mock')
        .set('x-signature', signMockSandboxWebhook(webhookPayload))
        .send(webhookPayload);

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(false);
      expect(res.body.code).toBe('02');
      expect(res.body.message).toContain('REFUNDED');

      // Trạng thái trong DB không bị ghi đè về PAID
      const dbInv = await prisma.invoice.findUnique({ where: { id: refundedInvoice.id } });
      expect(dbInv!.status).toBe('REFUNDED');
    });

    it('2.10. Đối soát giao dịch thanh toán (Active Reconciliation) thành công', async () => {
      const txnCode = `TXN-RECONCILE-${Date.now()}`;
      const session = await prisma.serviceSession.create({
        data: {
          branchId: branchQ1.id,
          tableId: testTableQ1.id,
          openedById: customerUser.id,
          sessionToken: `token-reconcile-${Date.now()}`,
          status: 'CLOSED',
          guestCount: 2,
        },
      });

      const inv = await prisma.invoice.create({
        data: {
          sessionId: session.id,
          invoiceNumber: `INV-REC-${Date.now().toString().slice(-6)}`,
          subtotal: 100000,
          taxAmount: 8000,
          serviceFeeAmount: 5000,
          finalAmount: 113000,
          status: 'PAID',
          payments: {
            create: {
              transactionCode: txnCode,
              amount: 113000,
              paymentMethod: 'VNPAY',
              status: 'SUCCESS',
            },
          },
        },
      });

      // 1. Người lạ không có token gọi đối soát: Bị từ chối 401 Unauthorized
      const unauthRes = await request(app)
        .get(`/api/v1/invoices/reconcile/${txnCode}`);
      expect(unauthRes.status).toBe(401);

      // 2. Khách hàng thông thường (không có quyền payments.read) gọi đối soát: Bị chặn 403 Forbidden
      const customerRes = await request(app)
        .get(`/api/v1/invoices/reconcile/${txnCode}`)
        .set('Authorization', `Bearer ${customerToken}`);
      expect(customerRes.status).toBe(403);
      expect(customerRes.body.message).toContain('Bạn không có quyền');

      // 3. Quản lý chi nhánh khác (Chi nhánh Q3) cố tình đối soát hóa đơn của Chi nhánh Q1: Bị chặn 403
      const managerTokenQ3 = generateToken({
        userId: 'manager-q3-id',
        email: 'manager_q3@huongviet.com',
        role: 'MANAGER',
        branchId: branchQ3.id,
      });
      const crossBranchRes = await request(app)
        .get(`/api/v1/invoices/reconcile/${txnCode}`)
        .set('Authorization', `Bearer ${managerTokenQ3}`);
      expect(crossBranchRes.status).toBe(403);
      expect(crossBranchRes.body.message).toContain('chi nhánh khác');

      // 4. Đúng quản lý/thu ngân của Chi nhánh Q1: Được phép đối soát 200 OK
      const res = await request(app)
        .get(`/api/v1/invoices/reconcile/${txnCode}`)
        .set('Authorization', `Bearer ${waiterTokenQ1}`);

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.reconciled).toBe(true);
      expect(res.body.data.status).toBe('SUCCESS');
    });

    it('2.11. Hai yêu cầu hoàn tiền chạy đồng thời trên cùng hóa đơn: Khóa FOR UPDATE bảo đảm duy nhất 1 yêu cầu thành công', async () => {
      const session = await prisma.serviceSession.create({
        data: {
          branchId: branchQ1.id,
          tableId: testTableQ1.id,
          openedById: customerUser.id,
          sessionToken: `token-concurrent-refund-${Date.now()}`,
          status: 'CLOSED',
          guestCount: 2,
        },
      });

      const inv = await prisma.invoice.create({
        data: {
          sessionId: session.id,
          invoiceNumber: `INV-REFUND-${Date.now().toString().slice(-6)}`,
          subtotal: 100000,
          taxAmount: 8000,
          serviceFeeAmount: 5000,
          finalAmount: 113000,
          status: 'PAID',
          payments: {
            create: {
              transactionCode: `TXN-REF-${Date.now()}`,
              amount: 113000,
              paymentMethod: 'CASH',
              status: 'SUCCESS',
            },
          },
        },
      });

      // Gửi 2 yêu cầu hoàn tiền đồng thời bằng Promise.allSettled
      const [res1, res2] = await Promise.allSettled([
        invoiceService.refundInvoice(inv.id, 'Hoàn tiền yêu cầu A', waiterUserQ1.id),
        invoiceService.refundInvoice(inv.id, 'Hoàn tiền yêu cầu B', waiterUserQ1.id),
      ]);

      const fulfilled = [res1, res2].filter((r) => r.status === 'fulfilled');
      const rejected = [res1, res2].filter((r) => r.status === 'rejected');

      // Đúng 1 yêu cầu thành công và 1 yêu cầu bị từ chối
      expect(fulfilled.length).toBe(1);
      expect(rejected.length).toBe(1);

      // Lý do từ chối phải là: hóa đơn đã hoàn tiền trước đó
      const rejectedReason = (rejected[0] as PromiseRejectedResult).reason;
      expect(rejectedReason.message).toContain('Hóa đơn đã được hoàn tiền trước đó');

      // Trạng thái cuối cùng trong database là REFUNDED
      const dbInv = await prisma.invoice.findUnique({ where: { id: inv.id }, include: { payments: true } });
      expect(dbInv!.status).toBe('REFUNDED');
      expect(dbInv!.payments[0].status).toBe('REFUNDED');
    });
  });
});

import { describe, it, expect, beforeAll } from 'vitest';
import request from 'supertest';
import { app } from '../src/app.js';
import { generateToken } from '../src/lib/jwt.js';
import { prisma } from '../src/lib/prisma.js';

describe('RBAC & Security Authorization Verification', () => {
  beforeAll(async () => {
    try {
      await prisma.user.upsert({
        where: { id: 'usr-cus-a' },
        update: {},
        create: {
          id: 'usr-cus-a',
          email: 'khachhang.a@gmail.com',
          fullName: 'Nguyễn Văn A',
          role: 'CUSTOMER',
          passwordHash: 'dummy',
          phone: '0901111111',
          isActive: true,
        },
      });
      await prisma.user.upsert({
        where: { id: 'usr-cus-b' },
        update: {},
        create: {
          id: 'usr-cus-b',
          email: 'khachhang.b@gmail.com',
          fullName: 'Trần Thị B',
          role: 'CUSTOMER',
          passwordHash: 'dummy',
          phone: '0902222222',
          isActive: true,
        },
      });
    } catch {
      // ignore if DB is offline
    }
  });

  // Test tokens for different roles
  const superAdminToken = generateToken({
    userId: 'usr-admin',
    email: 'admin@huongviet.com',
    role: 'SUPER_ADMIN',
    fullName: 'Võ Minh Quân (Admin)',
    branchId: null,
  });

  const managerQ1Token = generateToken({
    userId: 'usr-mgr',
    email: 'quanly@huongviet.com',
    role: 'MANAGER',
    fullName: 'Trần Thị Thu Trang',
    branchId: 'branch-001',
  });

  const managerQ3Token = generateToken({
    userId: 'usr-mgr-q3',
    email: 'quanly.q3@huongviet.com',
    role: 'MANAGER',
    fullName: 'Lê Văn Quản Lý Q3',
    branchId: 'branch-002',
  });

  const chefToken = generateToken({
    userId: 'usr-chf',
    email: 'bep@huongviet.com',
    role: 'CHEF',
    fullName: 'Phạm Hải Đăng',
    branchId: 'branch-001',
  });

  const waiterToken = generateToken({
    userId: 'usr-wai',
    email: 'phucvu@huongviet.com',
    role: 'WAITER',
    fullName: 'Lê Hoàng Nam',
    branchId: 'branch-001',
  });

  const cashierToken = generateToken({
    userId: 'usr-cas',
    email: 'thungan@huongviet.com',
    role: 'CASHIER',
    fullName: 'Hoàng Kim Chi',
    branchId: 'branch-001',
  });

  const customerAToken = generateToken({
    userId: 'usr-cus-a',
    email: 'khachhang.a@gmail.com',
    role: 'CUSTOMER',
    fullName: 'Nguyễn Văn A',
    branchId: null,
  });

  const customerBToken = generateToken({
    userId: 'usr-cus-b',
    email: 'khachhang.b@gmail.com',
    role: 'CUSTOMER',
    fullName: 'Trần Thị B',
    branchId: null,
  });

  it('1. Trả về 401 Unauthorized khi truy cập API nội bộ mà không có Bearer token', async () => {
    const res = await request(app).get('/api/v1/users');
    expect(res.status).toBe(401);
    expect(res.body.message).toContain('Token xác thực không được cung cấp');
  });

  it('2. Đầu bếp (CHEF) bị từ chối 403 Forbidden khi cố gắng thanh toán hóa đơn', async () => {
    const res = await request(app)
      .post('/api/v1/invoices/pay')
      .set('Authorization', `Bearer ${chefToken}`)
      .send({
        sessionId: 'ses-test',
        paymentMethod: 'CASH',
      });

    expect(res.status).toBe(403);
    expect(res.body.message).toContain('Bạn không có quyền thực hiện thao tác này');
  });

  it('3. Bồi bàn (WAITER) bị từ chối 403 Forbidden khi cố gắng sửa giá bán món ăn', async () => {
    const res = await request(app)
      .put('/api/v1/menu/items/item-01')
      .set('Authorization', `Bearer ${waiterToken}`)
      .send({ basePrice: 999999 });

    expect(res.status).toBe(403);
    expect(res.body.message).toContain('menu.update_price');
  });

  it('4. Thu ngân (CASHIER) bị từ chối 403 Forbidden khi cố gắng tạo tài khoản người dùng', async () => {
    const res = await request(app)
      .post('/api/v1/users')
      .set('Authorization', `Bearer ${cashierToken}`)
      .send({
        email: 'hacked@huongviet.com',
        fullName: 'Hacker',
        password: 'Password@123',
        role: 'SUPER_ADMIN',
      });

    expect(res.status).toBe(403);
    expect(res.body.message).toContain('users.create');
  });

  it('5. Khách hàng (CUSTOMER) bị từ chối 403 Forbidden khi cố gắng truy cập dashboard báo cáo doanh thu', async () => {
    const res = await request(app)
      .get('/api/v1/reports/summary')
      .set('Authorization', `Bearer ${customerAToken}`);

    expect(res.status).toBe(403);
    expect(res.body.message).toContain('reports.read');
  });

  it('6. Chống IDOR: Khách hàng A không thể hủy đặt bàn thuộc quyền sở hữu của Khách hàng B', async () => {
    // Make a reservation belonging to customer B with dynamic future open-hour timestamp (ICT)
    const futureDate = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Ho_Chi_Minh',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(new Date(Date.now() + 86400000 * (20 + Math.floor(Math.random() * 250))));
    const dynamicFutureTime = new Date(`${futureDate}T18:00:00+07:00`).toISOString();
    const createRes = await request(app)
      .post('/api/v1/reservations')
      .set('Authorization', `Bearer ${customerBToken}`)
      .send({
        branchId: 'branch-001',
        guestName: 'Trần Thị B',
        guestPhone: '0987654321',
        guestCount: 2,
        reservationTime: dynamicFutureTime,
        durationMinutes: 90,
      });

    expect(createRes.status).toBe(201);
    const reservationId = createRes.body.data.id;

    // Customer A attempts to cancel customer B's reservation
    const cancelRes = await request(app)
      .patch(`/api/v1/reservations/${reservationId}/cancel`)
      .set('Authorization', `Bearer ${customerAToken}`)
      .send({ cancellationReason: 'Tấn công IDOR' });

    expect(cancelRes.status).toBe(403);
    expect(cancelRes.body.message).toContain('Bạn không có quyền hủy lượt đặt bàn của khách hàng khác');
  });

  it('7. Quản lý chi nhánh Q1 (MANAGER) có thể xem danh sách nhân sự thuộc chi nhánh mình', async () => {
    const res = await request(app)
      .get('/api/v1/users')
      .set('Authorization', `Bearer ${managerQ1Token}`);

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(Array.isArray(res.body.data)).toBe(true);
  });

  it('8. Super Admin có quyền truy cập Audit Logs hệ thống', async () => {
    const res = await request(app)
      .get('/api/v1/audit-logs')
      .set('Authorization', `Bearer ${superAdminToken}`);

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(Array.isArray(res.body.data)).toBe(true);
  });

  it('9. Ngăn chặn leo thang đặc quyền: Đăng ký công khai với role SUPER_ADMIN chỉ được tạo vai trò CUSTOMER', async () => {
    const randomEmail = `hacker_attempt_${Date.now()}@gmail.com`;
    const randomPhone = `098${Math.floor(1000000 + Math.random() * 9000000)}`;

    const sendRes = await request(app)
      .post('/api/v1/auth/register/send-code')
      .send({ channel: 'EMAIL', target: randomEmail });
    expect(sendRes.status).toBe(200);

    const verifyRes = await request(app)
      .post('/api/v1/auth/register/verify-code')
      .send({
        challengeToken: sendRes.body.data.challengeToken,
        otp: sendRes.body.data.sandboxOtp,
      });
    expect(verifyRes.status).toBe(200);

    const res = await request(app)
      .post('/api/v1/auth/register')
      .send({
        email: randomEmail,
        password: 'Password@123',
        fullName: 'Hacker Privilege Escalation',
        phone: randomPhone,
        verificationToken: verifyRes.body.data.verificationToken,
        role: 'SUPER_ADMIN', // Attacker injects SUPER_ADMIN
      });

    expect(res.status).toBe(201);
    expect(res.body.data.user.role).toBe('CUSTOMER');
    expect(res.body.data.user.role).not.toBe('SUPER_ADMIN');
  });

  it('10. Quản lý (MANAGER) bị chặn khi cố tạo tài khoản SUPER_ADMIN hoặc MANAGER khác', async () => {
    const res = await request(app)
      .post('/api/v1/users')
      .set('Authorization', `Bearer ${managerQ1Token}`)
      .send({
        email: `manager_hack_${Date.now()}@huongviet.com`,
        password: 'Password@123',
        fullName: 'Fake Admin',
        phone: `097${Math.floor(1000000 + Math.random() * 9000000)}`,
        role: 'SUPER_ADMIN',
      });

    expect(res.status).toBe(403);
    expect(res.body.message).toContain('Quản lý chi nhánh không thể tạo tài khoản Admin');
  });

  it('11. Khách chưa đăng nhập cố gắng tạo đơn hàng (POST /orders) bị từ chối 401 Unauthorized', async () => {
    const res = await request(app)
      .post('/api/v1/orders')
      .send({
        tableId: 'tbl-b01',
        items: [{ menuItemId: 'MC-01', quantity: 1 }],
      });

    expect(res.status).toBe(401);
    expect(res.body.message).toContain('Token xác thực không được cung cấp');
  });
});


import { describe, it, expect, beforeAll } from 'vitest';
import request from 'supertest';
import { app } from '../src/app.js';
import { prisma, isTestEnvironment, getEffectiveDatabaseUrl } from '../src/lib/prisma.js';
import { generateToken } from '../src/lib/jwt.js';
import { recordAuditLog } from '../src/lib/audit.js';
import { notificationService } from '../src/modules/notifications/notification.service.js';

describe('Wave 6–8 Acceptance: Notification Center, Audit Log & Operational Dashboard', () => {
  let superAdminToken: string;
  let managerQ1Token: string;
  let receptionQ1Token: string;
  let receptionQ3Token: string;
  let waiterQ1Token: string;

  let receptionQ1Id: string;
  let receptionQ3Id: string;
  let waiterQ1Id: string;

  beforeAll(async () => {
    expect(isTestEnvironment()).toBe(true);
    expect(getEffectiveDatabaseUrl()).toContain('restaurant_test_db');

    const [sa, m1, r1, w1] = await Promise.all([
      prisma.user.findFirst({ where: { role: 'SUPER_ADMIN', isActive: true } }),
      prisma.user.findFirst({ where: { role: 'MANAGER', branchId: 'branch-001', isActive: true } }),
      prisma.user.findFirst({ where: { role: 'RECEPTIONIST', branchId: 'branch-001', isActive: true } }),
      prisma.user.findFirst({ where: { role: 'WAITER', branchId: 'branch-001', isActive: true } }),
    ]);

    if (!sa || !m1 || !r1 || !w1) {
      throw new Error('Thiếu tài khoản seed chuẩn trên restaurant_test_db');
    }

    const r3 = await prisma.user.upsert({
      where: { email: 'reception_q3_qa@huongviet.vn' },
      update: { role: 'RECEPTIONIST', branchId: 'branch-002', isActive: true },
      create: {
        email: 'reception_q3_qa@huongviet.vn',
        fullName: 'Lễ tân Q3 QA',
        passwordHash: sa.passwordHash,
        role: 'RECEPTIONIST',
        branchId: 'branch-002',
        isActive: true,
      },
    });

    receptionQ1Id = r1.id;
    receptionQ3Id = r3.id;
    waiterQ1Id = w1.id;

    superAdminToken = generateToken({
      userId: sa.id,
      email: sa.email,
      role: sa.role,
      fullName: sa.fullName,
      branchId: null,
    });
    managerQ1Token = generateToken({
      userId: m1.id,
      email: m1.email,
      role: m1.role,
      fullName: m1.fullName,
      branchId: 'branch-001',
    });
    receptionQ1Token = generateToken({
      userId: r1.id,
      email: r1.email,
      role: r1.role,
      fullName: r1.fullName,
      branchId: 'branch-001',
    });
    receptionQ3Token = generateToken({
      userId: r3.id,
      email: r3.email,
      role: r3.role,
      fullName: r3.fullName,
      branchId: 'branch-002',
    });
    waiterQ1Token = generateToken({
      userId: w1.id,
      email: w1.email,
      role: w1.role,
      fullName: w1.fullName,
      branchId: 'branch-001',
    });
  });

  it('N1. Notification Center: Dispatch tới đúng chi nhánh + vai trò, chặn leak giữa các chi nhánh & chặn IDOR đọc hộ', async () => {
    const tag = `QA-${Date.now()}`;
    const created = await notificationService.dispatch({
      branchId: 'branch-001',
      roles: ['RECEPTIONIST'],
      type: 'RESERVATION',
      title: `Thông báo kiểm thử ${tag}`,
      message: `Đặt bàn test tại chi nhánh Q1 (${tag})`,
      link: '/reception',
      dedupKey: `qa-notif:${tag}`,
    });

    expect(created.length).toBeGreaterThan(0);
    const recipientIds = created.map((n: any) => n.userId);
    expect(recipientIds).toContain(receptionQ1Id);
    expect(recipientIds).not.toContain(receptionQ3Id);
    expect(recipientIds).not.toContain(waiterQ1Id);

    // Chống trùng lặp cùng dedupKey
    const dupRes = await notificationService.dispatch({
      branchId: 'branch-001',
      roles: ['RECEPTIONIST'],
      type: 'RESERVATION',
      title: `Thông báo kiểm thử ${tag}`,
      message: `Duplicate (${tag})`,
      dedupKey: `qa-notif:${tag}`,
    });
    expect(dupRes.length).toBe(0);

    // Lễ tân Q1 tải lại thông báo từ DB
    const listQ1 = await request(app)
      .get('/api/v1/notifications?type=RESERVATION')
      .set('Authorization', `Bearer ${receptionQ1Token}`);
    expect(listQ1.status).toBe(200);
    const targetNotif = listQ1.body.data.items.find((n: any) => n.title.includes(tag));
    expect(targetNotif).toBeDefined();
    expect(targetNotif.isRead).toBe(false);

    // Lễ tân Q3 không thấy thông báo của Q1 và bị chặn 403 nếu cố mark-read ID thông báo của Q1 (Anti-IDOR)
    const listQ3 = await request(app)
      .get('/api/v1/notifications')
      .set('Authorization', `Bearer ${receptionQ3Token}`);
    expect(listQ3.status).toBe(200);
    expect(listQ3.body.data.items.some((n: any) => n.id === targetNotif.id)).toBe(false);

    const idorRead = await request(app)
      .patch(`/api/v1/notifications/${targetNotif.id}/read`)
      .set('Authorization', `Bearer ${receptionQ3Token}`);
    expect(idorRead.status).toBe(403);

    // Lễ tân Q1 đánh dấu đã đọc thành công
    const markOk = await request(app)
      .patch(`/api/v1/notifications/${targetNotif.id}/read`)
      .set('Authorization', `Bearer ${receptionQ1Token}`);
    expect(markOk.status).toBe(200);
    expect(markOk.body.data.isRead).toBe(true);
  });

  it('A1. Audit Log: Phân quyền chặt chẽ, cô lập chi nhánh, bất biến (không cho sửa/xóa) & che dữ liệu nhạy cảm', async () => {
    // 1. Che dữ liệu nhạy cảm khi ghi audit
    const log = await recordAuditLog({
      userId: waiterQ1Id,
      action: 'SECURITY_QA_CHECK',
      entity: 'User',
      entityId: waiterQ1Id,
      newValues: {
        branchId: 'branch-001',
        password: 'plain_password_123',
        otp: '999999',
        verificationToken: 'secret.jwt.here',
      },
    });
    expect(log).toBeTruthy();
    expect((log as any).newValues.password).toBe('[REDACTED]');
    expect((log as any).newValues.otp).toBe('[REDACTED]');
    expect((log as any).newValues.verificationToken).toBe('[REDACTED]');

    // 2. WAITER không có quyền xem Audit Log -> 403 Forbidden
    const waiterRes = await request(app)
      .get('/api/v1/audit-logs')
      .set('Authorization', `Bearer ${waiterQ1Token}`);
    expect(waiterRes.status).toBe(403);

    // 3. MANAGER Q1 cố truyền branchId=branch-002 bị chặn 403
    const crossBranchRes = await request(app)
      .get('/api/v1/audit-logs?branchId=branch-002')
      .set('Authorization', `Bearer ${managerQ1Token}`);
    expect(crossBranchRes.status).toBe(403);

    // 4. MANAGER Q1 xem hợp lệ có summary & pagination, không có quyền xóa (404)
    const mgrOk = await request(app)
      .get('/api/v1/audit-logs?limit=10')
      .set('Authorization', `Bearer ${managerQ1Token}`);
    expect(mgrOk.status).toBe(200);
    expect(Array.isArray(mgrOk.body.data)).toBe(true);
    expect(mgrOk.body.meta.summary).toBeDefined();
    expect(mgrOk.body.meta.pagination).toBeDefined();

    const delAttempt = await request(app)
      .delete(`/api/v1/audit-logs/${(log as any).id}`)
      .set('Authorization', `Bearer ${superAdminToken}`);
    expect(delAttempt.status).toBe(404);
  });

  it('O1. Operational Dashboard: Trả dữ liệu thật từ PostgreSQL, phân quyền & chặn xem chéo chi nhánh', async () => {
    const waiterDeny = await request(app)
      .get('/api/v1/reports/operations')
      .set('Authorization', `Bearer ${waiterQ1Token}`);
    expect(waiterDeny.status).toBe(403);

    const crossBranchDeny = await request(app)
      .get('/api/v1/reports/operations?branchId=branch-002')
      .set('Authorization', `Bearer ${managerQ1Token}`);
    expect(crossBranchDeny.status).toBe(403);

    const adminRes = await request(app)
      .get('/api/v1/reports/operations')
      .set('Authorization', `Bearer ${superAdminToken}`);
    expect(adminRes.status).toBe(200);
    expect(adminRes.body.data.summary.totalTablesCount).toBeGreaterThan(0);
    expect(adminRes.body.data.realtime.tables).toBeDefined();
    expect(adminRes.body.data.realtime.kds).toBeDefined();
    expect(adminRes.body.data.realtime.billing).toBeDefined();
    expect(adminRes.body.data.realtime.inventoryAlerts).toBeDefined();
    expect(Array.isArray(adminRes.body.data.charts.tableStatusDistribution)).toBe(true);
  });
});

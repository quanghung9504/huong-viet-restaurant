import { describe, it, expect, beforeAll } from 'vitest';
import request from 'supertest';
import { app } from '../src/app.js';
import jwt from 'jsonwebtoken';

describe('RBAC Authorization Matrix — Backend Enforcement (v1.9.6)', () => {
  const secret = process.env.JWT_SECRET || 'fallback-secret-for-dev-only-change-in-production';

  let superAdminToken: string;
  let managerToken: string;
  let receptionistToken: string;
  let waiterToken: string;
  let chefToken: string;
  let cashierToken: string;
  let inventoryToken: string;
  let customerToken: string;

  beforeAll(() => {
    const makeToken = (role: string, id: string) =>
      jwt.sign(
        {
          userId: id,
          email: `${role.toLowerCase()}@huongviet.com`,
          role,
          branchId: 'branch-001',
        },
        secret,
        { expiresIn: '2h' }
      );

    superAdminToken = makeToken('SUPER_ADMIN', 'usr-superadmin');
    managerToken = makeToken('MANAGER', 'usr-manager');
    receptionistToken = makeToken('RECEPTIONIST', 'usr-receptionist');
    waiterToken = makeToken('WAITER', 'usr-waiter');
    chefToken = makeToken('CHEF', 'usr-chef');
    cashierToken = makeToken('CASHIER', 'usr-cashier');
    inventoryToken = makeToken('INVENTORY_MANAGER', 'usr-inventory');
    customerToken = makeToken('CUSTOMER', 'usr-customer');
  });

  // 1. UN趋THENTICATED / GUEST CHECKS
  describe('1. Khách chưa xác thực (Unauthenticated)', () => {
    it('Chặn truy cập API hóa đơn (401)', async () => {
      const res = await request(app).get('/api/v1/invoices');
      expect(res.status).toBe(401);
    });

    it('Chặn truy cập API bếp KDS (401)', async () => {
      const res = await request(app).get('/api/v1/orders/kitchen/active');
      expect(res.status).toBe(401);
    });

    it('Chặn truy cập API kho nguyên liệu (401)', async () => {
      const res = await request(app).get('/api/v1/inventory/ingredients');
      expect(res.status).toBe(401);
    });

    it('Chặn truy cập API báo cáo doanh thu (401)', async () => {
      const res = await request(app).get('/api/v1/reports/summary');
      expect(res.status).toBe(401);
    });

    it('Chặn thay đổi tọa độ mặt bằng (401)', async () => {
      const res = await request(app)
        .patch('/api/v1/tables/layout/positions')
        .send({ positions: [] });
      expect(res.status).toBe(401);
    });
  });

  // 2. CASHIER (THU NGÂN)
  describe('2. Vai trò Thu Ngân (CASHIER)', () => {
    it('Được phép xem danh sách hóa đơn (200)', async () => {
      const res = await request(app)
        .get('/api/v1/invoices')
        .set('Authorization', `Bearer ${cashierToken}`);
      expect(res.status).toBe(200);
    });

    it('Bị chặn truy cập quản lý kho nguyên liệu (403)', async () => {
      const res = await request(app)
        .get('/api/v1/inventory/ingredients')
        .set('Authorization', `Bearer ${cashierToken}`);
      expect(res.status).toBe(403);
    });

    it('Bị chặn truy cập màn hình bếp KDS (403)', async () => {
      const res = await request(app)
        .get('/api/v1/orders/kitchen/active')
        .set('Authorization', `Bearer ${cashierToken}`);
      expect(res.status).toBe(403);
    });

    it('Bị chặn truy cập báo cáo tổng kết doanh thu quản lý (403)', async () => {
      const res = await request(app)
        .get('/api/v1/reports/summary')
        .set('Authorization', `Bearer ${cashierToken}`);
      expect(res.status).toBe(403);
    });

    it('Bị chặn chỉnh sửa tọa độ mặt bằng kiến trúc (403)', async () => {
      const res = await request(app)
        .patch('/api/v1/tables/layout/positions')
        .set('Authorization', `Bearer ${cashierToken}`)
        .send({ positions: [] });
      expect(res.status).toBe(403);
    });
  });

  // 3. CHEF (BẾP TRƯỞNG / ĐẦU BẾP)
  describe('3. Vai trò Bếp Trưởng (CHEF)', () => {
    it('Được phép truy cập vé order bếp KDS (200)', async () => {
      const res = await request(app)
        .get('/api/v1/orders/kitchen/active')
        .set('Authorization', `Bearer ${chefToken}`);
      expect(res.status).toBe(200);
    });

    it('Được phép xem tồn kho nguyên liệu phục vụ nấu nướng (200)', async () => {
      const res = await request(app)
        .get('/api/v1/inventory/ingredients')
        .set('Authorization', `Bearer ${chefToken}`);
      expect(res.status).toBe(200);
    });

    it('Bị chặn tạo giao dịch thanh toán hóa đơn (403)', async () => {
      const res = await request(app)
        .post('/api/v1/invoices/pay')
        .set('Authorization', `Bearer ${chefToken}`)
        .send({ sessionId: 'dummy-session', paymentMethod: 'CASH' });
      expect(res.status).toBe(403);
    });

    it('Bị chặn xem danh sách hóa đơn tài chính (403)', async () => {
      const res = await request(app)
        .get('/api/v1/invoices')
        .set('Authorization', `Bearer ${chefToken}`);
      expect(res.status).toBe(403);
    });

    it('Bị chặn xem báo cáo tổng kết doanh thu (403)', async () => {
      const res = await request(app)
        .get('/api/v1/reports/summary')
        .set('Authorization', `Bearer ${chefToken}`);
      expect(res.status).toBe(403);
    });
  });

  // 4. INVENTORY MANAGER (THỦ KHO)
  describe('4. Vai trò Thủ Kho (INVENTORY_MANAGER)', () => {
    it('Được phép xem tồn kho và thẻ kho (200)', async () => {
      const res = await request(app)
        .get('/api/v1/inventory/ingredients')
        .set('Authorization', `Bearer ${inventoryToken}`);
      expect(res.status).toBe(200);
    });

    it('Được phép xem dự báo nhu cầu nguyên liệu (200)', async () => {
      const res = await request(app)
        .get('/api/v1/forecasts/ingredients')
        .set('Authorization', `Bearer ${inventoryToken}`);
      expect(res.status).toBe(200);
    });

    it('Bị chặn tạo thanh toán POS (403)', async () => {
      const res = await request(app)
        .post('/api/v1/invoices/pay')
        .set('Authorization', `Bearer ${inventoryToken}`)
        .send({ sessionId: 'dummy', paymentMethod: 'CASH' });
      expect(res.status).toBe(403);
    });

    it('Bị chặn truy cập bếp KDS (403)', async () => {
      const res = await request(app)
        .get('/api/v1/orders/kitchen/active')
        .set('Authorization', `Bearer ${inventoryToken}`);
      expect(res.status).toBe(403);
    });

    it('Bị chặn chỉnh sửa tọa độ mặt bằng (403)', async () => {
      const res = await request(app)
        .patch('/api/v1/tables/layout/positions')
        .set('Authorization', `Bearer ${inventoryToken}`)
        .send({ positions: [] });
      expect(res.status).toBe(403);
    });
  });

  // 5. WAITER (BỒI BÀN PHỤC VỤ)
  describe('5. Vai trò Bồi Bàn (WAITER)', () => {
    it('Được phép đọc danh sách món bếp để biết món nào đã READY (200)', async () => {
      const res = await request(app)
        .get('/api/v1/orders/kitchen/active')
        .set('Authorization', `Bearer ${waiterToken}`);
      expect(res.status).toBe(200);
    });

    it('Bị chặn tạo thanh toán thu tiền POS (403)', async () => {
      const res = await request(app)
        .post('/api/v1/invoices/pay')
        .set('Authorization', `Bearer ${waiterToken}`)
        .send({ sessionId: 'dummy', paymentMethod: 'CASH' });
      expect(res.status).toBe(403);
    });

    it('Bị chặn truy cập quản lý kho nguyên liệu (403)', async () => {
      const res = await request(app)
        .get('/api/v1/inventory/ingredients')
        .set('Authorization', `Bearer ${waiterToken}`);
      expect(res.status).toBe(403);
    });

    it('Bị chặn chỉnh sửa tọa độ mặt bằng kiến trúc (403)', async () => {
      const res = await request(app)
        .patch('/api/v1/tables/layout/positions')
        .set('Authorization', `Bearer ${waiterToken}`)
        .send({ positions: [] });
      expect(res.status).toBe(403);
    });
  });

  // 6. RECEPTIONIST (LỄ TÂN)
  describe('6. Vai trò Lễ Tân (RECEPTIONIST)', () => {
    it('Được phép xem danh sách đặt bàn đón khách (200)', async () => {
      const res = await request(app)
        .get('/api/v1/reservations')
        .set('Authorization', `Bearer ${receptionistToken}`);
      expect(res.status).toBe(200);
    });

    it('Bị chặn chỉnh sửa tọa độ bản vẽ kiến trúc (403)', async () => {
      const res = await request(app)
        .patch('/api/v1/tables/layout/positions')
        .set('Authorization', `Bearer ${receptionistToken}`)
        .send({ positions: [] });
      expect(res.status).toBe(403);
    });

    it('Bị chặn truy cập hóa đơn tài chính (403)', async () => {
      const res = await request(app)
        .get('/api/v1/invoices')
        .set('Authorization', `Bearer ${receptionistToken}`);
      expect(res.status).toBe(403);
    });

    it('Bị chặn truy cập kho nguyên liệu (403)', async () => {
      const res = await request(app)
        .get('/api/v1/inventory/ingredients')
        .set('Authorization', `Bearer ${receptionistToken}`);
      expect(res.status).toBe(403);
    });
  });

  // 7. CUSTOMER (KHÁCH HÀNG)
  describe('7. Vai trò Khách Hàng (CUSTOMER)', () => {
    it('Được phép xem lịch sử đơn hàng của chính mình (200)', async () => {
      const res = await request(app)
        .get('/api/v1/orders/my')
        .set('Authorization', `Bearer ${customerToken}`);
      expect(res.status).toBe(200);
    });

    it('Được phép xem lịch sử đặt bàn của chính mình (200)', async () => {
      const res = await request(app)
        .get('/api/v1/reservations/my')
        .set('Authorization', `Bearer ${customerToken}`);
      expect(res.status).toBe(200);
    });

    it('Bị chặn xem toàn bộ danh sách đặt bàn nội bộ (403)', async () => {
      const res = await request(app)
        .get('/api/v1/reservations')
        .set('Authorization', `Bearer ${customerToken}`);
      expect(res.status).toBe(403);
    });

    it('Bị chặn truy cập danh sách nhân viên & người dùng (403)', async () => {
      const res = await request(app)
        .get('/api/v1/users')
        .set('Authorization', `Bearer ${customerToken}`);
      expect(res.status).toBe(403);
    });

    it('Bị chặn truy cập KDS bếp (403)', async () => {
      const res = await request(app)
        .get('/api/v1/orders/kitchen/active')
        .set('Authorization', `Bearer ${customerToken}`);
      expect(res.status).toBe(403);
    });
  });

  // 8. MANAGER (QUẢN LÝ CHI NHÁNH)
  describe('8. Vai trò Quản Lý (MANAGER)', () => {
    it('Được phép xem báo cáo tổng kết doanh thu chi nhánh (200)', async () => {
      const res = await request(app)
        .get('/api/v1/reports/summary')
        .set('Authorization', `Bearer ${managerToken}`);
      expect(res.status).toBe(200);
    });

    it('Được phép xem dự báo doanh thu AI (200)', async () => {
      const res = await request(app)
        .get('/api/v1/forecasts/revenue')
        .set('Authorization', `Bearer ${managerToken}`);
      expect(res.status).toBe(200);
    });

    it('Được phép cập nhật vị trí tọa độ mặt bằng bàn (200)', async () => {
      const listRes = await request(app).get('/api/v1/tables');
      const firstTable = listRes.body.data[0];

      const res = await request(app)
        .patch('/api/v1/tables/layout/positions')
        .set('Authorization', `Bearer ${managerToken}`)
        .send({
          positions: [{ id: firstTable.id, positionX: 410, positionY: 400 }],
        });
      expect(res.status).toBe(200);
    });

    it('Được phép giám sát hóa đơn, bếp và kho (200)', async () => {
      const [invRes, kdsRes, stkRes] = await Promise.all([
        request(app).get('/api/v1/invoices').set('Authorization', `Bearer ${managerToken}`),
        request(app).get('/api/v1/orders/kitchen/active').set('Authorization', `Bearer ${managerToken}`),
        request(app).get('/api/v1/inventory/ingredients').set('Authorization', `Bearer ${managerToken}`),
      ]);
      expect(invRes.status).toBe(200);
      expect(kdsRes.status).toBe(200);
      expect(stkRes.status).toBe(200);
    });
  });

  // 9. SUPER ADMIN (QUẢN TRỊ HỆ THỐNG)
  describe('9. Vai trò Super Admin (SUPER_ADMIN)', () => {
    it('Toàn quyền truy cập mọi API hệ thống', async () => {
      const [usrRes, rptRes, kdsRes, invRes] = await Promise.all([
        request(app).get('/api/v1/users').set('Authorization', `Bearer ${superAdminToken}`),
        request(app).get('/api/v1/reports/summary').set('Authorization', `Bearer ${superAdminToken}`),
        request(app).get('/api/v1/orders/kitchen/active').set('Authorization', `Bearer ${superAdminToken}`),
        request(app).get('/api/v1/invoices').set('Authorization', `Bearer ${superAdminToken}`),
      ]);
      expect(usrRes.status).toBe(200);
      expect(rptRes.status).toBe(200);
      expect(kdsRes.status).toBe(200);
      expect(invRes.status).toBe(200);
    });
  });
});

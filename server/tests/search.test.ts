import { describe, it, expect } from 'vitest';
import request from 'supertest';
import { app } from '../src/app.js';
import { generateToken } from '../src/lib/jwt.js';

describe('Global Search API & RBAC Security Verification', () => {
  const managerToken = generateToken({
    userId: 'usr-mgr',
    email: 'quanly@huongviet.com',
    role: 'MANAGER',
    branchId: 'branch-001',
  });

  const customerToken = generateToken({
    userId: 'usr-cus-a',
    email: 'khachhang.a@gmail.com',
    role: 'CUSTOMER',
    branchId: undefined,
  });

  it('1. Khách vãng lai (Guest): Tìm kiếm chức năng chỉ thấy trang công khai, không lộ trang nội bộ', async () => {
    const res = await request(app)
      .get('/api/v1/search?q=Thực đơn')
      .expect(200);

    expect(res.body.success).toBe(true);
    expect(res.body.data.query).toBe('Thực đơn');

    // Chức năng công khai xuất hiện
    const features = res.body.data.groups.features;
    expect(features.some((f: any) => f.path === '/menu')).toBe(true);

    // Không lộ trang quản trị nội bộ
    expect(features.some((f: any) => f.path === '/admin/menu')).toBe(false);
  });

  it('2. Khách vãng lai: Tìm "Kho" không trả về trang Quản lý kho nội bộ', async () => {
    const res = await request(app)
      .get('/api/v1/search?q=Kho')
      .expect(200);

    const features = res.body.data.groups.features;
    expect(features.some((f: any) => f.path === '/inventory')).toBe(false);

    // Không lộ danh sách người dùng hay hóa đơn
    expect(res.body.data.groups.users).toHaveLength(0);
    expect(res.body.data.groups.invoices).toHaveLength(0);
  });

  it('3. Quản lý (Manager): Tìm "Kho" trả về đúng module Quản lý kho và nhân sự tương ứng', async () => {
    const res = await request(app)
      .get('/api/v1/search?q=Kho')
      .set('Authorization', `Bearer ${managerToken}`)
      .expect(200);

    const features = res.body.data.groups.features;
    expect(features.some((f: any) => f.path === '/inventory')).toBe(true);
  });

  it('4. Tìm bàn ăn: Trả về thông tin bàn thực tế từ database', async () => {
    const res = await request(app)
      .get('/api/v1/search?q=B0')
      .expect(200);

    expect(res.body.success).toBe(true);
    const tables = res.body.data.groups.tables;
    expect(tables.length).toBeGreaterThan(0);
    expect(tables[0]).toHaveProperty('title');
    expect(tables[0]).toHaveProperty('badge');
    expect(tables[0]).toHaveProperty('path');
  });

  it('5. Tìm thực đơn: Lọc bỏ toàn bộ test fixture ITEM-* không để lọt vào kết quả nghiệp vụ', async () => {
    const res = await request(app)
      .get('/api/v1/search?q=ITEM')
      .expect(200);

    const menuItems = res.body.data.groups.menuItems;
    expect(menuItems.some((item: any) => item.badge.startsWith('ITEM-'))).toBe(false);
  });

  it('6. Khách hàng (Customer) không có quyền xem danh sách hóa đơn tài chính của nhà hàng', async () => {
    const res = await request(app)
      .get('/api/v1/search?q=INV')
      .set('Authorization', `Bearer ${customerToken}`)
      .expect(200);

    expect(res.body.data.groups.invoices).toHaveLength(0);
  });

  it('7. Query rỗng trả về cấu trúc kết quả chuẩn với total = 0', async () => {
    const res = await request(app)
      .get('/api/v1/search?q=   ')
      .expect(200);

    expect(res.body.data.total).toBe(0);
    expect(res.body.data.groups.features).toHaveLength(0);
    expect(res.body.data.groups.tables).toHaveLength(0);
  });
});

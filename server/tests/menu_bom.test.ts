import { describe, it, expect } from 'vitest';
import request from 'supertest';
import { app } from '../src/app.js';
import { generateToken } from '../src/lib/jwt.js';

describe('Menu Management & BOM Recipe Items (Quản lý Thực Đơn & Định lượng nguyên liệu)', () => {
  const managerToken = generateToken({
    userId: 'usr-mgr',
    email: 'quanly@huongviet.com',
    role: 'MANAGER',
    fullName: 'Trần Thị Thu Trang',
    branchId: 'branch-001',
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

  const customerToken = generateToken({
    userId: 'usr-cus-a',
    email: 'khachhang.a@gmail.com',
    role: 'CUSTOMER',
    fullName: 'Nguyễn Văn A',
    branchId: null,
  });

  it('Bất kỳ ai cũng có thể xem danh mục và thực đơn công khai', async () => {
    const res = await request(app).get('/api/v1/menu/items');
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(Array.isArray(res.body.data)).toBe(true);
    expect(res.body.data.length).toBeGreaterThan(0);
  });

  it('Lấy công thức định lượng (BOM) của món ăn', async () => {
    const res = await request(app)
      .get('/api/v1/menu/items/item-01/recipes')
      .set('Authorization', `Bearer ${chefToken}`);

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(Array.isArray(res.body.data)).toBe(true);
  });

  it('Bếp trưởng hoặc Quản lý có thể thêm và cập nhật định lượng nguyên liệu cho món', async () => {
    // 1. Thêm định lượng nguyên liệu ing-01 vào item-02
    const addRes = await request(app)
      .post('/api/v1/menu/items/item-02/recipes')
      .set('Authorization', `Bearer ${chefToken}`)
      .send({
        ingredientId: 'ing-01',
        quantityNeeded: 0.25,
      });

    expect(addRes.status).toBe(200);
    expect(addRes.body.success).toBe(true);
    expect(addRes.body.data.quantityNeeded).toBe(0.25);

    // 2. Cập nhật lại số lượng
    const updateRes = await request(app)
      .post('/api/v1/menu/items/item-02/recipes')
      .set('Authorization', `Bearer ${managerToken}`)
      .send({
        ingredientId: 'ing-01',
        quantityNeeded: 0.35,
      });

    expect(updateRes.status).toBe(200);
    expect(updateRes.body.data.quantityNeeded).toBe(0.35);

    // 3. Xóa định lượng
    const delRes = await request(app)
      .delete('/api/v1/menu/items/item-02/recipes/ing-01')
      .set('Authorization', `Bearer ${chefToken}`);

    expect(delRes.status).toBe(200);
    expect(delRes.body.success).toBe(true);
  });

  it('Validation từ chối định lượng nguyên liệu có số lượng âm hoặc bằng 0', async () => {
    const badRes = await request(app)
      .post('/api/v1/menu/items/item-01/recipes')
      .set('Authorization', `Bearer ${chefToken}`)
      .send({
        ingredientId: 'ing-02',
        quantityNeeded: -1.5,
      });

    expect(badRes.status).toBe(400);
  });

  it('Nhân viên phục vụ (WAITER) hoặc Khách hàng (CUSTOMER) bị từ chối sửa công thức (RBAC 403)', async () => {
    const waiterRes = await request(app)
      .post('/api/v1/menu/items/item-01/recipes')
      .set('Authorization', `Bearer ${waiterToken}`)
      .send({
        ingredientId: 'ing-02',
        quantityNeeded: 0.5,
      });

    expect(waiterRes.status).toBe(403);

    const cusRes = await request(app)
      .post('/api/v1/menu/items/item-01/recipes')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({
        ingredientId: 'ing-02',
        quantityNeeded: 0.5,
      });

    expect(cusRes.status).toBe(403);
  });

  it('Từ chối tạo món mới hoặc sửa món có giá bán <= 0 hoặc không hợp lệ', async () => {
    // 1. Tạo món với giá âm
    const badPriceRes = await request(app)
      .post('/api/v1/menu/items')
      .set('Authorization', `Bearer ${managerToken}`)
      .send({
        categoryId: 'cat-01',
        code: 'TEST-BAD',
        name: 'Món Giá Âm',
        basePrice: -25000,
      });

    expect(badPriceRes.status).toBe(400);
    expect(badPriceRes.body.message).toContain('Giá món ăn phải là số dương lớn hơn 0');

    // 2. Sửa giá thành 0
    const zeroPriceRes = await request(app)
      .put('/api/v1/menu/items/item-01')
      .set('Authorization', `Bearer ${managerToken}`)
      .send({
        basePrice: 0,
      });

    expect(zeroPriceRes.status).toBe(400);
    expect(zeroPriceRes.body.message).toContain('phải là số dương lớn hơn 0');
  });
});

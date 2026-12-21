import { describe, it, expect, beforeAll } from 'vitest';
import request from 'supertest';
import { app } from '../src/app.js';
import { prisma } from '../src/lib/prisma.js';
import { generateToken } from '../src/lib/jwt.js';

describe('DEF-01: Order Item Status Transitions & RBAC Permissions', () => {
  let waiterTokenQ1: string;
  let waiterTokenQ3: string;
  let chefTokenQ1: string;
  let cashierTokenQ1: string;
  let customerToken: string;
  let managerTokenQ1: string;

  let branchQ1Id: string;
  let branchQ3Id: string;
  let testSessionQ1Id: string;
  let testSessionQ3Id: string;
  let testOrderIdQ1: string;
  let testOrderIdQ3: string;
  let testItemQ1Id: string;
  let testItemQ3Id: string;
  let menuItemAvailable: any;

  beforeAll(async () => {
    // 1. Lấy 2 chi nhánh mẫu
    const bQ1 = await prisma.branch.findFirst({ where: { code: 'HV-Q1' } });
    const bQ3 = await prisma.branch.findFirst({ where: { code: 'HV-Q3' } });
    expect(bQ1).toBeDefined();
    expect(bQ3).toBeDefined();
    branchQ1Id = bQ1!.id;
    branchQ3Id = bQ3!.id;

    // 2. Tạo tokens cho từng vai trò
    waiterTokenQ1 = generateToken({
      userId: 'test-waiter-q1-id',
      email: 'waiter.q1@huongviet.com',
      fullName: 'Waiter Q1',
      role: 'WAITER',
      branchId: branchQ1Id,
    });

    waiterTokenQ3 = generateToken({
      userId: 'test-waiter-q3-id',
      email: 'waiter.q3@huongviet.com',
      fullName: 'Waiter Q3',
      role: 'WAITER',
      branchId: branchQ3Id,
    });

    chefTokenQ1 = generateToken({
      userId: 'test-chef-q1-id',
      email: 'chef.q1@huongviet.com',
      fullName: 'Chef Q1',
      role: 'CHEF',
      branchId: branchQ1Id,
    });

    cashierTokenQ1 = generateToken({
      userId: 'test-cashier-q1-id',
      email: 'cashier.q1@huongviet.com',
      fullName: 'Cashier Q1',
      role: 'CASHIER',
      branchId: branchQ1Id,
    });

    customerToken = generateToken({
      userId: 'test-customer-id',
      email: 'customer@gmail.com',
      fullName: 'Customer Test',
      role: 'CUSTOMER',
      branchId: null,
    });

    managerTokenQ1 = generateToken({
      userId: 'test-manager-q1-id',
      email: 'manager.q1@huongviet.com',
      fullName: 'Manager Q1',
      role: 'MANAGER',
      branchId: branchQ1Id,
    });

    // 3. Lấy menuItem khả dụng và nạp tồn kho cho công thức
    const mi = await prisma.menuItem.findFirst({
      where: { status: 'AVAILABLE' },
      include: { recipeItems: true },
    });
    expect(mi).toBeDefined();
    menuItemAvailable = mi!;

    // Nạp tồn kho branchInventory tại Q1 cho các nguyên liệu của món
    for (const rec of mi!.recipeItems) {
      await prisma.branchInventory.upsert({
        where: {
          branchId_ingredientId: {
            branchId: branchQ1Id,
            ingredientId: rec.ingredientId,
          },
        },
        update: { currentStock: 100 },
        create: {
          branchId: branchQ1Id,
          ingredientId: rec.ingredientId,
          currentStock: 100,
          averageCost: 50000,
          lastPurchasePrice: 50000,
        },
      });
    }

    // 4. Lấy bàn tại Q1 và Q3
    const tblQ1 = await prisma.restaurantTable.findFirst({ where: { branchId: branchQ1Id } });
    const tblQ3 = await prisma.restaurantTable.findFirst({ where: { branchId: branchQ3Id } });
    expect(tblQ1).toBeDefined();
    expect(tblQ3).toBeDefined();

    // 5. Tạo ServiceSession tại Q1
    const staffQ1 = await prisma.user.findFirst({ where: { role: 'MANAGER', branchId: branchQ1Id } });
    const sessQ1 = await prisma.serviceSession.create({
      data: {
        branch: { connect: { id: branchQ1Id } },
        table: { connect: { id: tblQ1!.id } },
        status: 'OPEN',
        openedBy: { connect: { id: staffQ1!.id } },
        guestCount: 2,
      },
    });
    testSessionQ1Id = sessQ1.id;

    // 6. Tạo ServiceSession tại Q3
    const staffQ3 = await prisma.user.findFirst({ where: { role: 'MANAGER', branchId: branchQ3Id } });
    const sessQ3 = await prisma.serviceSession.create({
      data: {
        branch: { connect: { id: branchQ3Id } },
        table: { connect: { id: tblQ3!.id } },
        status: 'OPEN',
        openedBy: { connect: { id: staffQ3!.id } },
        guestCount: 2,
      },
    });
    testSessionQ3Id = sessQ3.id;

    // 7. Tạo Order tại Q1
    const ordQ1 = await prisma.order.create({
      data: {
        sessionId: testSessionQ1Id,
        orderNumber: `ORD-DEF01-Q1-${Date.now().toString().slice(-4)}`,
        status: 'IN_PROGRESS',
        totalEstimatedAmount: 150000,
        orderItems: {
          create: [
            {
              menuItemId: menuItemAvailable.id,
              itemName: menuItemAvailable.name,
              itemPrice: menuItemAvailable.basePrice,
              quantity: 1,
              status: 'PENDING',
            },
          ],
        },
      },
      include: { orderItems: true },
    });
    testOrderIdQ1 = ordQ1.id;
    testItemQ1Id = ordQ1.orderItems[0].id;

    // 8. Tạo Order tại Q3
    const ordQ3 = await prisma.order.create({
      data: {
        sessionId: testSessionQ3Id,
        orderNumber: `ORD-DEF01-Q3-${Date.now().toString().slice(-4)}`,
        status: 'IN_PROGRESS',
        totalEstimatedAmount: 150000,
        orderItems: {
          create: [
            {
              menuItemId: menuItemAvailable.id,
              itemName: menuItemAvailable.name,
              itemPrice: menuItemAvailable.basePrice,
              quantity: 1,
              status: 'READY',
            },
          ],
        },
      },
      include: { orderItems: true },
    });
    testOrderIdQ3 = ordQ3.id;
    testItemQ3Id = ordQ3.orderItems[0].id;
  });

  it('1. User không đăng nhập (Anonymous) gửi request -> HTTP 401 Unauthorized', async () => {
    const res = await request(app)
      .patch(`/api/v1/orders/items/${testItemQ1Id}/status`)
      .send({ status: 'SERVED' });

    expect(res.status).toBe(401);
  });

  it('2. Gửi itemId không tồn tại -> HTTP 404 Not Found', async () => {
    const res = await request(app)
      .patch('/api/v1/orders/items/non-existent-uuid-000000000000/status')
      .set('Authorization', `Bearer ${waiterTokenQ1}`)
      .send({ status: 'SERVED' });

    expect(res.status).toBe(404);
  });

  it('3. Cashier cập nhật trạng thái món -> HTTP 403 Forbidden', async () => {
    const res = await request(app)
      .patch(`/api/v1/orders/items/${testItemQ1Id}/status`)
      .set('Authorization', `Bearer ${cashierTokenQ1}`)
      .send({ status: 'SERVED' });

    expect(res.status).toBe(403);
  });

  it('4. Customer cập nhật trạng thái món -> HTTP 403 Forbidden', async () => {
    const res = await request(app)
      .patch(`/api/v1/orders/items/${testItemQ1Id}/status`)
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ status: 'SERVED' });

    expect(res.status).toBe(403);
  });

  it('5. Waiter Q1 cập nhật món thuộc chi nhánh Q3 -> HTTP 403 Forbidden (Branch Isolation)', async () => {
    const res = await request(app)
      .patch(`/api/v1/orders/items/${testItemQ3Id}/status`)
      .set('Authorization', `Bearer ${waiterTokenQ1}`)
      .send({ status: 'SERVED' });

    expect(res.status).toBe(403);
    expect(res.body.message).toContain('chi nhánh khác');
  });

  it('6. Waiter cập nhật món từ PENDING sang SERVED -> HTTP 400 Bad Request (chưa READY)', async () => {
    const res = await request(app)
      .patch(`/api/v1/orders/items/${testItemQ1Id}/status`)
      .set('Authorization', `Bearer ${waiterTokenQ1}`)
      .send({ status: 'SERVED' });

    expect(res.status).toBe(400);
    expect(res.body.message).toContain('chưa được bếp chế biến xong ở trạng thái READY');
  });

  it('7. Waiter cố tình tự chuyển COOKING hoặc READY (vượt quyền Bếp) -> HTTP 403 Forbidden', async () => {
    const resCooking = await request(app)
      .patch(`/api/v1/orders/items/${testItemQ1Id}/status`)
      .set('Authorization', `Bearer ${waiterTokenQ1}`)
      .send({ status: 'COOKING' });

    expect(resCooking.status).toBe(403);
    expect(resCooking.body.message).toContain('quyền cập nhật trạng thái chế biến của bếp');

    const resReady = await request(app)
      .patch(`/api/v1/orders/items/${testItemQ1Id}/status`)
      .set('Authorization', `Bearer ${waiterTokenQ1}`)
      .send({ status: 'READY' });

    expect(resReady.status).toBe(403);
    expect(resReady.body.message).toContain('quyền cập nhật trạng thái chế biến của bếp');
  });

  it('8. Chef tiếp nhận và nấu món: PENDING -> COOKING -> HTTP 200 OK', async () => {
    const res = await request(app)
      .patch(`/api/v1/orders/items/${testItemQ1Id}/status`)
      .set('Authorization', `Bearer ${chefTokenQ1}`)
      .send({ status: 'COOKING' });

    if (res.status !== 200) {
      console.log('Test 8 response error:', res.status, res.body);
    }

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.status).toBe('COOKING');
  });

  it('9. Waiter cập nhật COOKING sang SERVED -> HTTP 400 Bad Request (chưa READY)', async () => {
    const res = await request(app)
      .patch(`/api/v1/orders/items/${testItemQ1Id}/status`)
      .set('Authorization', `Bearer ${waiterTokenQ1}`)
      .send({ status: 'SERVED' });

    expect(res.status).toBe(400);
    expect(res.body.message).toContain('chưa được bếp chế biến xong ở trạng thái READY');
  });

  it('10. Chef hoàn thành nấu món: COOKING -> READY -> HTTP 200 OK', async () => {
    const res = await request(app)
      .patch(`/api/v1/orders/items/${testItemQ1Id}/status`)
      .set('Authorization', `Bearer ${chefTokenQ1}`)
      .send({ status: 'READY' });

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.status).toBe('READY');
  });

  it('11. Chef cố tình chuyển READY sang SERVED -> HTTP 403 Forbidden (Chef không phục vụ bàn)', async () => {
    const res = await request(app)
      .patch(`/api/v1/orders/items/${testItemQ1Id}/status`)
      .set('Authorization', `Bearer ${chefTokenQ1}`)
      .send({ status: 'SERVED' });

    expect(res.status).toBe(403);
    expect(res.body.message).toContain('không có quyền xác nhận phục vụ món tại bàn');
  });

  it('12. [DEF-01 RESOLUTION] Waiter cập nhật READY -> SERVED hợp lệ -> HTTP 200 OK', async () => {
    const res = await request(app)
      .patch(`/api/v1/orders/items/${testItemQ1Id}/status`)
      .set('Authorization', `Bearer ${waiterTokenQ1}`)
      .send({ status: 'SERVED' });

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.status).toBe('SERVED');

    // Kiểm tra trực tiếp trong DB
    const inDb = await prisma.orderItem.findUnique({ where: { id: testItemQ1Id } });
    expect(inDb).toBeDefined();
    expect(inDb!.status).toBe('SERVED');
    expect(inDb!.servedAt).not.toBeNull();
  });

  it('13. Manager có quyền điều hành trọn vẹn cả Bếp lẫn Phục vụ (READY -> SERVED)', async () => {
    // Reset testItemQ3 sang READY
    await prisma.orderItem.update({
      where: { id: testItemQ3Id },
      data: { status: 'READY' },
    });

    const managerTokenQ3 = generateToken({
      userId: 'test-manager-q3-id',
      email: 'manager.q3@huongviet.com',
      fullName: 'Manager Q3',
      role: 'MANAGER',
      branchId: branchQ3Id,
    });

    const res = await request(app)
      .patch(`/api/v1/orders/items/${testItemQ3Id}/status`)
      .set('Authorization', `Bearer ${managerTokenQ3}`)
      .send({ status: 'SERVED' });

    expect(res.status).toBe(200);
    expect(res.body.data.status).toBe('SERVED');
  });
});

import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import { app } from '../src/app.js';
import { prisma } from '../src/lib/prisma.js';
import { generateToken } from '../src/lib/jwt.js';
import { Prisma } from '@prisma/client';

describe('CHECKPOINT 3.1B: Branch Inventory & Stocktake Foundation Verification', () => {
  let branchQ1: any;
  let branchQ3: any;
  let testIngredientA: any;
  let testIngredientB: any;

  let superAdminUser: any;
  let managerQ1User: any;
  let staffQ1User: any;
  let managerQ3User: any;
  let staffQ3User: any;
  let waiterQ1User: any;

  let superAdminToken: string;
  let managerQ1Token: string;
  let staffQ1Token: string;
  let managerQ3Token: string;
  let staffQ3Token: string;
  let waiterQ1Token: string;

  let initialStockIngA: number;
  let initialStockIngB: number;

  beforeAll(async () => {
    // 1. NGHIÊM NGẶT: Xác minh cơ sở dữ liệu đang kết nối bắt buộc phải là restaurant_test_db
    const dbCheck: any = await prisma.$queryRaw`SELECT current_database();`;
    expect(dbCheck).toBeDefined();
    expect(dbCheck[0].current_database).toBe('restaurant_test_db');

    // 2. Lấy 2 chi nhánh thực tế
    branchQ1 = await prisma.branch.findFirst({ where: { code: 'HV-Q1' } });
    branchQ3 = await prisma.branch.findFirst({ where: { code: 'HV-Q3' } });
    expect(branchQ1).toBeDefined();
    expect(branchQ3).toBeDefined();

    // 3. Chuẩn bị nguyên liệu kiểm thử
    testIngredientA = await prisma.ingredient.upsert({
      where: { code: 'ING-TEST-31B-A' },
      update: {
        name: 'Thịt Bò Wagyu A5 (Test 3.1B)',
        unit: 'kg',
        costPrice: 1200000,
        currentStock: 50.0,
      },
      create: {
        code: 'ING-TEST-31B-A',
        name: 'Thịt Bò Wagyu A5 (Test 3.1B)',
        unit: 'kg',
        costPrice: 1200000,
        currentStock: 50.0,
      },
    });

    testIngredientB = await prisma.ingredient.upsert({
      where: { code: 'ING-TEST-31B-B' },
      update: {
        name: 'Nấm Truffle Đen (Test 3.1B)',
        unit: 'hộp',
        costPrice: 850000,
        currentStock: 20.0,
      },
      create: {
        code: 'ING-TEST-31B-B',
        name: 'Nấm Truffle Đen (Test 3.1B)',
        unit: 'hộp',
        costPrice: 850000,
        currentStock: 20.0,
      },
    });

    initialStockIngA = Number(testIngredientA.currentStock);
    initialStockIngB = Number(testIngredientB.currentStock);

    // 4. Upsert người dùng kiểm thử
    superAdminUser = await prisma.user.upsert({
      where: { email: 'test_stk_admin@huongviet.com' },
      update: { role: 'SUPER_ADMIN', branchId: null },
      create: {
        email: 'test_stk_admin@huongviet.com',
        fullName: 'Test Stock Admin',
        passwordHash: 'dummyhash',
        role: 'SUPER_ADMIN',
        branchId: null,
      },
    });

    managerQ1User = await prisma.user.upsert({
      where: { email: 'test_stk_mgr_q1@huongviet.com' },
      update: { role: 'MANAGER', branchId: branchQ1.id },
      create: {
        email: 'test_stk_mgr_q1@huongviet.com',
        fullName: 'Test Manager Q1',
        passwordHash: 'dummyhash',
        role: 'MANAGER',
        branchId: branchQ1.id,
      },
    });

    staffQ1User = await prisma.user.upsert({
      where: { email: 'test_stk_staff_q1@huongviet.com' },
      update: { role: 'INVENTORY_MANAGER', branchId: branchQ1.id },
      create: {
        email: 'test_stk_staff_q1@huongviet.com',
        fullName: 'Test Staff Q1',
        passwordHash: 'dummyhash',
        role: 'INVENTORY_MANAGER',
        branchId: branchQ1.id,
      },
    });

    managerQ3User = await prisma.user.upsert({
      where: { email: 'test_stk_mgr_q3@huongviet.com' },
      update: { role: 'MANAGER', branchId: branchQ3.id },
      create: {
        email: 'test_stk_mgr_q3@huongviet.com',
        fullName: 'Test Manager Q3',
        passwordHash: 'dummyhash',
        role: 'MANAGER',
        branchId: branchQ3.id,
      },
    });

    staffQ3User = await prisma.user.upsert({
      where: { email: 'test_stk_staff_q3@huongviet.com' },
      update: { role: 'INVENTORY_MANAGER', branchId: branchQ3.id },
      create: {
        email: 'test_stk_staff_q3@huongviet.com',
        fullName: 'Test Staff Q3',
        passwordHash: 'dummyhash',
        role: 'INVENTORY_MANAGER',
        branchId: branchQ3.id,
      },
    });

    waiterQ1User = await prisma.user.upsert({
      where: { email: 'test_stk_waiter_q1@huongviet.com' },
      update: { role: 'WAITER', branchId: branchQ1.id },
      create: {
        email: 'test_stk_waiter_q1@huongviet.com',
        fullName: 'Test Waiter Q1',
        passwordHash: 'dummyhash',
        role: 'WAITER',
        branchId: branchQ1.id,
      },
    });

    // 5. Chuẩn bị token
    superAdminToken = generateToken({
      userId: superAdminUser.id,
      email: superAdminUser.email,
      role: superAdminUser.role,
      fullName: superAdminUser.fullName,
      branchId: superAdminUser.branchId,
    });

    managerQ1Token = generateToken({
      userId: managerQ1User.id,
      email: managerQ1User.email,
      role: managerQ1User.role,
      fullName: managerQ1User.fullName,
      branchId: managerQ1User.branchId,
    });

    staffQ1Token = generateToken({
      userId: staffQ1User.id,
      email: staffQ1User.email,
      role: staffQ1User.role,
      fullName: staffQ1User.fullName,
      branchId: staffQ1User.branchId,
    });

    managerQ3Token = generateToken({
      userId: managerQ3User.id,
      email: managerQ3User.email,
      role: managerQ3User.role,
      fullName: managerQ3User.fullName,
      branchId: managerQ3User.branchId,
    });

    staffQ3Token = generateToken({
      userId: staffQ3User.id,
      email: staffQ3User.email,
      role: staffQ3User.role,
      fullName: staffQ3User.fullName,
      branchId: staffQ3User.branchId,
    });

    waiterQ1Token = generateToken({
      userId: waiterQ1User.id,
      email: waiterQ1User.email,
      role: waiterQ1User.role,
      fullName: waiterQ1User.fullName,
      branchId: waiterQ1User.branchId,
    });

    // 6. Dọn dẹp dữ liệu kiểm thử cũ nếu có
    await prisma.stocktakeItem.deleteMany({
      where: {
        ingredientId: { in: [testIngredientA.id, testIngredientB.id] },
      },
    });
    await prisma.stocktakeSession.deleteMany({
      where: {
        createdById: {
          in: [
            superAdminUser.id,
            managerQ1User.id,
            staffQ1User.id,
            managerQ3User.id,
            staffQ3User.id,
            waiterQ1User.id,
          ],
        },
      },
    });
    await prisma.branchInventory.deleteMany({
      where: {
        ingredientId: { in: [testIngredientA.id, testIngredientB.id] },
      },
    });
  });

  afterAll(async () => {
    // Dọn dẹp an toàn các bản ghi test
    await prisma.stocktakeItem.deleteMany({
      where: { ingredientId: { in: [testIngredientA.id, testIngredientB.id] } },
    });
    await prisma.stocktakeSession.deleteMany({
      where: {
        createdById: {
          in: [
            superAdminUser.id,
            managerQ1User.id,
            staffQ1User.id,
            managerQ3User.id,
            staffQ3User.id,
            waiterQ1User.id,
          ],
        },
      },
    });
    await prisma.branchInventory.deleteMany({
      where: { ingredientId: { in: [testIngredientA.id, testIngredientB.id] } },
    });
  });

  // =========================================================================
  // PHẦN 1: SCHEMA & DATABASE CONSTRAINTS VERIFICATION
  // =========================================================================
  describe('1. Kiểm thử Schema & Ràng buộc toàn vẹn Database (Constraints)', () => {
    it('1.1. Cho phép cùng một nguyên liệu tồn tại độc lập tại 2 chi nhánh khác nhau', async () => {
      const q1Stock = await prisma.branchInventory.create({
        data: {
          branchId: branchQ1.id,
          ingredientId: testIngredientA.id,
          currentStock: new Prisma.Decimal('15.500'),
          minStockAlert: new Prisma.Decimal('5.000'),
          averageCost: new Prisma.Decimal('1200000.00'),
          lastPurchasePrice: new Prisma.Decimal('1180000.00'),
        },
      });

      const q3Stock = await prisma.branchInventory.create({
        data: {
          branchId: branchQ3.id,
          ingredientId: testIngredientA.id,
          currentStock: new Prisma.Decimal('28.750'),
          minStockAlert: new Prisma.Decimal('8.000'),
          averageCost: new Prisma.Decimal('1250000.00'),
          lastPurchasePrice: new Prisma.Decimal('1250000.00'),
        },
      });

      expect(q1Stock.id).toBeDefined();
      expect(q3Stock.id).toBeDefined();
      expect(q1Stock.id).not.toBe(q3Stock.id);
      expect(Number(q1Stock.currentStock)).toBe(15.5);
      expect(Number(q3Stock.currentStock)).toBe(28.75);
    });

    it('1.2. Chặn tạo trùng BranchInventory cho cùng một cặp (branchId, ingredientId) - Unique Constraint P2002', async () => {
      await expect(
        prisma.branchInventory.create({
          data: {
            branchId: branchQ1.id,
            ingredientId: testIngredientA.id, // Đã tồn tại tại Q1
            currentStock: new Prisma.Decimal('10.000'),
          },
        })
      ).rejects.toThrow();
    });

    it('1.3. Chặn tạo BranchInventory với branchId hoặc ingredientId không tồn tại - Foreign Key P2003', async () => {
      await expect(
        prisma.branchInventory.create({
          data: {
            branchId: '00000000-0000-0000-0000-000000000000',
            ingredientId: testIngredientA.id,
            currentStock: new Prisma.Decimal('10.000'),
          },
        })
      ).rejects.toThrow();

      await expect(
        prisma.branchInventory.create({
          data: {
            branchId: branchQ1.id,
            ingredientId: '00000000-0000-0000-0000-000000000000',
            currentStock: new Prisma.Decimal('10.000'),
          },
        })
      ).rejects.toThrow();
    });

    it('1.4. Bảo toàn tính tương thích lịch sử của InventoryMovement (branchId nullable, balanceBefore, unitCost)', async () => {
      // Bản ghi lịch sử kiểu cũ không có branchId
      const legacyMovement = await prisma.inventoryMovement.create({
        data: {
          ingredientId: testIngredientA.id,
          type: 'ADJUSTMENT',
          quantity: new Prisma.Decimal('0.000'),
          balanceAfter: new Prisma.Decimal('50.000'),
          reason: 'Legacy Central Movement Baseline',
        },
      });
      expect(legacyMovement.branchId).toBeNull();
      expect(legacyMovement.balanceBefore).toBeNull();
      expect(legacyMovement.unitCost).toBeNull();

      // Bản ghi mới nâng cấp có đầy đủ trường chi nhánh và giá vốn
      const modernMovement = await prisma.inventoryMovement.create({
        data: {
          ingredientId: testIngredientA.id,
          branchId: branchQ1.id,
          type: 'OPENING_BALANCE',
          quantity: new Prisma.Decimal('15.500'),
          balanceBefore: new Prisma.Decimal('0.000'),
          balanceAfter: new Prisma.Decimal('15.500'),
          unitCost: new Prisma.Decimal('1200000.00'),
          referenceType: 'STOCKTAKE',
          reason: 'Opening Balance for HV-Q1',
        },
      });
      expect(modernMovement.branchId).toBe(branchQ1.id);
      expect(Number(modernMovement.balanceBefore)).toBe(0);
      expect(Number(modernMovement.unitCost)).toBe(1200000);
      expect(modernMovement.referenceType).toBe('STOCKTAKE');
    });
  });

  // =========================================================================
  // PHẦN 2: BRANCH SCOPE & PERMISSIONS ISOLATION
  // =========================================================================
  describe('2. Kiểm thử Cô lập Chi Nhánh & Phân Quyền API (Branch Scope & RBAC)', () => {
    it('2.1. Nhân viên Q1 xem được tồn kho Q1 nhưng bị từ chối 403 khi xem kho Q3', async () => {
      // Xem kho Q1 -> 200 OK
      const resQ1 = await request(app)
        .get(`/api/v1/inventory/branches/${branchQ1.id}/stock`)
        .set('Authorization', `Bearer ${staffQ1Token}`);
      expect(resQ1.status).toBe(200);
      expect(resQ1.body.success).toBe(true);
      expect(resQ1.body.data.branch.id).toBe(branchQ1.id);

      // Cố tình xem kho Q3 -> 403 Forbidden
      const resQ3 = await request(app)
        .get(`/api/v1/inventory/branches/${branchQ3.id}/stock`)
        .set('Authorization', `Bearer ${staffQ1Token}`);
      expect(resQ3.status).toBe(403);
      expect(resQ3.body.message).toContain('Bạn không có quyền truy cập dữ liệu tồn kho của chi nhánh khác');
    });

    it('2.2. Super Admin xem được tồn kho của cả hai chi nhánh Q1 và Q3', async () => {
      const resQ1 = await request(app)
        .get(`/api/v1/inventory/branches/${branchQ1.id}/stock`)
        .set('Authorization', `Bearer ${superAdminToken}`);
      expect(resQ1.status).toBe(200);

      const resQ3 = await request(app)
        .get(`/api/v1/inventory/branches/${branchQ3.id}/stock`)
        .set('Authorization', `Bearer ${superAdminToken}`);
      expect(resQ3.status).toBe(200);
    });

    it('2.3. Nhân viên Phục vụ (WAITER) không có quyền inventory.read bị từ chối truy cập kho (403)', async () => {
      const res = await request(app)
        .get(`/api/v1/inventory/branches/${branchQ1.id}/stock`)
        .set('Authorization', `Bearer ${waiterQ1Token}`);
      expect(res.status).toBe(403);
      expect(res.body.message).toContain('inventory.read');
    });

    it('2.4. Nhân viên Q1 không thể tạo phiên kiểm kê giả mạo gửi branchId của Q3 (Backend branchId override)', async () => {
      const res = await request(app)
        .post('/api/v1/inventory/stocktakes')
        .set('Authorization', `Bearer ${staffQ1Token}`)
        .send({
          branchId: branchQ3.id, // Giả mạo branchId của Q3
          notes: 'Thử nghiệm vượt quyền chi nhánh',
          ingredientIds: [testIngredientA.id],
        });

      expect(res.status).toBe(403);
      expect(res.body.message).toContain('Bạn chỉ có quyền tạo phiên kiểm kê cho chi nhánh của mình');
    });
  });

  // =========================================================================
  // PHẦN 3: STOCKTAKE STATE MACHINE & FOUR-EYES PRINCIPLE
  // =========================================================================
  describe('3. Kiểm thử Vòng đời Phiên Kiểm Kê & Nguyên tắc Kiểm soát 4 mắt (Stocktake Lifecycle & 4-Eyes)', () => {
    let createdSessionId: string;
    let itemIdIngA: string;

    it('3.1. Khởi tạo phiên kiểm kê (DRAFT) thành công kèm snapshot tồn hệ thống và giá vốn', async () => {
      const res = await request(app)
        .post('/api/v1/inventory/stocktakes')
        .set('Authorization', `Bearer ${staffQ1Token}`)
        .send({
          notes: 'Kiểm kê ca tối HV-Q1',
          ingredientIds: [testIngredientA.id, testIngredientB.id],
        });

      expect(res.status).toBe(201);
      expect(res.body.success).toBe(true);
      expect(res.body.data.status).toBe('DRAFT');
      expect(res.body.data.sessionNumber).toMatch(/^STK-\d{6}-\d{4}$/);
      expect(res.body.data.branchId).toBe(branchQ1.id);
      expect(res.body.data.items.length).toBe(2);

      createdSessionId = res.body.data.id;

      // Tìm item của testIngredientA
      const itemA = res.body.data.items.find((it: any) => it.ingredientId === testIngredientA.id);
      expect(itemA).toBeDefined();
      itemIdIngA = itemA.id;
      // Do test 1.1 đã tạo BranchInventory cho A tại Q1 là 15.5 kg
      expect(Number(itemA.systemQtySnapshot)).toBe(15.5);
      expect(Number(itemA.unitCostSnapshot)).toBe(1200000);
      expect(itemA.unit).toBe('kg');
    });

    it('3.2. Cập nhật số liệu kiểm đếm thực tế (COUNTING) và tính chênh lệch Decimal chuẩn xác', async () => {
      // Đếm thực tế: Bò Wagyu thực tế là 14.2 kg (lệch -1.3 kg), Nấm Truffle thực tế 20 hộp (lệch +20 vì snapshot = 0)
      const res = await request(app)
        .put(`/api/v1/inventory/stocktakes/${createdSessionId}/items`)
        .set('Authorization', `Bearer ${staffQ1Token}`)
        .send({
          items: [
            {
              ingredientId: testIngredientA.id,
              actualQty: 14.2,
              notes: 'Hao hụt rã đông',
            },
            {
              ingredientId: testIngredientB.id,
              actualQty: 20.0,
              notes: 'Đủ nguyên tem niêm phong',
            },
          ],
        });

      expect(res.status).toBe(200);
      expect(res.body.data.status).toBe('COUNTING');

      const updatedA = res.body.data.items.find((it: any) => it.ingredientId === testIngredientA.id);
      expect(Number(updatedA.actualQty)).toBe(14.2);
      expect(Number(updatedA.varianceQty)).toBe(-1.3);
      // Variance amount: -1.3 * 1,200,000 = -1,560,000
      expect(Number(updatedA.varianceAmount)).toBe(-1560000);
    });

    it('3.3. Nhân viên Q3 không thể sửa số liệu phiên kiểm kê của Q1 (403)', async () => {
      const res = await request(app)
        .put(`/api/v1/inventory/stocktakes/${createdSessionId}/items`)
        .set('Authorization', `Bearer ${staffQ3Token}`)
        .send({
          items: [{ ingredientId: testIngredientA.id, actualQty: 99.0 }],
        });

      expect(res.status).toBe(403);
    });

    it('3.4. Nộp duyệt phiên kiểm kê (SUBMIT)', async () => {
      const res = await request(app)
        .patch(`/api/v1/inventory/stocktakes/${createdSessionId}/status`)
        .set('Authorization', `Bearer ${staffQ1Token}`)
        .send({ action: 'SUBMIT' });

      expect(res.status).toBe(200);
      expect(res.body.data.status).toBe('SUBMITTED');
      expect(res.body.data.submittedById).toBe(staffQ1User.id);
      expect(res.body.data.submittedAt).toBeDefined();
    });

    it('3.5. CHỐNG TỰ PHÊ DUYỆT (Four-Eyes Principle): Người tạo (Staff Q1) bị CHẶN khi cố tự duyệt phiếu', async () => {
      const res = await request(app)
        .patch(`/api/v1/inventory/stocktakes/${createdSessionId}/status`)
        .set('Authorization', `Bearer ${staffQ1Token}`)
        .send({ action: 'APPROVE' });

      // Bị chặn vì vai trò Staff hoặc vi phạm người tạo tự duyệt
      expect(res.status).toBe(400);
      expect(res.body.message).toContain('nguyên tắc kiểm soát 4 mắt');
    });

    it('3.6. Quản lý Q3 không thể duyệt phiên kiểm kê của Q1 (403)', async () => {
      const res = await request(app)
        .patch(`/api/v1/inventory/stocktakes/${createdSessionId}/status`)
        .set('Authorization', `Bearer ${managerQ3Token}`)
        .send({ action: 'APPROVE' });

      expect(res.status).toBe(403);
      expect(res.body.message).toContain('Bạn không có quyền thao tác trên phiên kiểm kê của chi nhánh khác');
    });

    it('3.7. Quản lý Q1 (người khác với người tạo) phê duyệt phiên thành công (APPROVE)', async () => {
      const res = await request(app)
        .patch(`/api/v1/inventory/stocktakes/${createdSessionId}/status`)
        .set('Authorization', `Bearer ${managerQ1Token}`)
        .send({ action: 'APPROVE' });

      expect(res.status).toBe(200);
      expect(res.body.data.status).toBe('APPROVED');
      expect(res.body.data.approvedById).toBe(managerQ1User.id);
      expect(res.body.data.approvedAt).toBeDefined();
    });

    it('3.8. Không thể sửa số liệu mặt hàng trên phiên đã APPROVED (Chống gian lận)', async () => {
      const res = await request(app)
        .put(`/api/v1/inventory/stocktakes/${createdSessionId}/items`)
        .set('Authorization', `Bearer ${staffQ1Token}`)
        .send({
          items: [{ ingredientId: testIngredientA.id, actualQty: 100.0 }],
        });

      expect(res.status).toBe(400);
      expect(res.body.message).toContain('Không thể chỉnh sửa số liệu kiểm kê khi phiên đang ở trạng thái APPROVED');
    });

    it('3.9. Không thể ghi sổ (POST) một phiên chưa APPROVED', async () => {
      // Tạo một phiên draft mới trên Q3 (để không xung đột partial unique index với Q1 đang có phiên APPROVED)
      const draftRes = await request(app)
        .post('/api/v1/inventory/stocktakes')
        .set('Authorization', `Bearer ${staffQ3Token}`)
        .send({
          notes: 'Phiên nháp thử nghiệm POST trái phép',
          ingredientIds: [testIngredientA.id],
        });
      const draftId = draftRes.body.data.id;

      const postRes = await request(app)
        .patch(`/api/v1/inventory/stocktakes/${draftId}/status`)
        .set('Authorization', `Bearer ${managerQ3Token}`)
        .send({ action: 'POST' });

      expect(postRes.status).toBe(400);
      expect(postRes.body.message).toContain('Chỉ có thể ghi sổ (POST) phiên kiểm kê đã được phê duyệt');
    });

    let testIdempKey = `IDEMP-STK-${Date.now()}`;

    it('3.10. Quản lý cấp cao / Quản trị viên ghi sổ phiên thành công (POSTED) kèm Idempotency Key (Tuân thủ Four-Eyes Level 2)', async () => {
      const res = await request(app)
        .patch(`/api/v1/inventory/stocktakes/${createdSessionId}/status`)
        .set('Authorization', `Bearer ${superAdminToken}`)
        .send({
          action: 'POST',
          idempotencyKey: testIdempKey,
        });

      expect(res.status).toBe(200);
      expect(res.body.data.status).toBe('POSTED');
      expect(res.body.data.postedById).toBe(superAdminUser.id);
      expect(res.body.data.postedAt).toBeDefined();
      expect(res.body.data.idempotencyKey).toBe(testIdempKey);
    });

    it('3.11. Chặn ghi sổ lần 2 (Double-POST prevention)', async () => {
      const res = await request(app)
        .patch(`/api/v1/inventory/stocktakes/${createdSessionId}/status`)
        .set('Authorization', `Bearer ${superAdminToken}`)
        .send({
          action: 'POST',
          idempotencyKey: `${testIdempKey}-attempt-2`,
        });

      expect(res.status).toBe(400);
      expect(res.body.message).toContain('đã được ghi sổ (POSTED) trước đó');
    });

    it('3.12. Không thể hủy hoặc chỉnh sửa phiên đã POSTED', async () => {
      const cancelRes = await request(app)
        .patch(`/api/v1/inventory/stocktakes/${createdSessionId}/status`)
        .set('Authorization', `Bearer ${managerQ1Token}`)
        .send({ action: 'CANCEL' });

      expect(cancelRes.status).toBe(400);
      expect(cancelRes.body.message).toContain('Không thể hủy phiên kiểm kê đã ở trạng thái POSTED');
    });
  });

  // =========================================================================
  // PHẦN 4: DATA INTEGRITY & STOCK INVARIANT VERIFICATION
  // =========================================================================
  describe('4. BẰNG CHỨNG XÁC MINH CỐT TỬ: Ingredient.currentStock KHÔNG BỊ THAY ĐỔI', () => {
    it('Xác minh số dư tồn kho danh mục toàn chuỗi (Ingredient.currentStock) được giữ nguyên 100%', async () => {
      const ingA = await prisma.ingredient.findUnique({
        where: { id: testIngredientA.id },
      });
      const ingB = await prisma.ingredient.findUnique({
        where: { id: testIngredientB.id },
      });

      expect(Number(ingA!.currentStock)).toBe(initialStockIngA);
      expect(Number(ingB!.currentStock)).toBe(initialStockIngB);
    });

    it('Xác minh không có bất kỳ đợt Receipt nào tự động kích hoạt cộng kho trong Checkpoint 3.1B', async () => {
      // Đếm số lượng movement loại IMPORT phát sinh trong test run
      const testMovements = await prisma.inventoryMovement.findMany({
        where: {
          ingredientId: { in: [testIngredientA.id, testIngredientB.id] },
          type: 'IMPORT',
        },
      });
      expect(testMovements.length).toBe(0);
    });
  });
});

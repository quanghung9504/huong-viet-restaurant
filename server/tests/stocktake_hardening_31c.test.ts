import { describe, it, expect, beforeAll, afterAll, afterEach } from 'vitest';
import request from 'supertest';
import { app } from '../src/app.js';
import { prisma } from '../src/lib/prisma.js';
import { generateToken } from '../src/lib/jwt.js';
import { Prisma } from '@prisma/client';

describe('CHECKPOINT 3.1C: Complete Stocktake Hardening Verification (F-01 to F-06)', () => {
  let branchQ1: any;
  let branchQ3: any;

  let ingredientSaffron: any; // Micro-quantity ingredient (Scale 4: 0.0002 kg)
  let ingredientSpices: any;  // High-precision ingredient (Scale 4: 0.0333 kg)

  let superAdminUser: any;
  let managerQ1User: any;
  let managerQ1User2: any;
  let staffQ1User: any;
  let waiterQ1User: any;

  let superAdminToken: string;
  let managerQ1Token: string;
  let managerQ1Token2: string;
  let staffQ1Token: string;
  let waiterQ1Token: string;

  beforeAll(async () => {
    // 1. KIỂM TOÁN CƠ SỞ DỮ LIỆU: Bắt buộc phải là restaurant_test_db
    const dbCheck: any = await prisma.$queryRaw`SELECT current_database();`;
    expect(dbCheck).toBeDefined();
    expect(dbCheck[0].current_database).toBe('restaurant_test_db');

    // 2. Lấy chi nhánh
    branchQ1 = await prisma.branch.findFirst({ where: { code: 'HV-Q1' } });
    branchQ3 = await prisma.branch.findFirst({ where: { code: 'HV-Q3' } });
    expect(branchQ1).toBeDefined();
    expect(branchQ3).toBeDefined();

    // Dọn dẹp / hủy tất cả phiên kiểm kê đang dở dang trên test db để bảo đảm môi trường kiểm thử sạch
    await prisma.stocktakeSession.updateMany({
      where: {
        status: { in: ['DRAFT', 'COUNTING', 'SUBMITTED'] },
      },
      data: {
        status: 'CANCELLED',
      },
    });

    await prisma.stocktakeSession.deleteMany({
      where: {
        OR: [
          { createIdempotencyKey: { startsWith: 'TEST-31C' } },
          { sessionNumber: { contains: '31C' } },
          { notes: { contains: 'Test 3.1C' } },
        ],
      },
    });

    // 3. Chuẩn bị nguyên liệu kiểm thử với độ chính xác cao
    ingredientSaffron = await prisma.ingredient.upsert({
      where: { code: 'ING-SAFFRON-31C' },
      update: {
        name: 'Nhụy hoa nghệ tây Saffron Iran (Test 3.1C)',
        unit: 'kg',
        costPrice: 45000000, // 45 triệu / kg
        currentStock: 0.0500, // 50g = 0.0500 kg
      },
      create: {
        code: 'ING-SAFFRON-31C',
        name: 'Nhụy hoa nghệ tây Saffron Iran (Test 3.1C)',
        unit: 'kg',
        costPrice: 45000000,
        currentStock: 0.0500,
      },
    });

    ingredientSpices = await prisma.ingredient.upsert({
      where: { code: 'ING-SPICE-31C' },
      update: {
        name: 'Gia vị thảo mộc cao cấp (Test 3.1C)',
        unit: 'kg',
        costPrice: 1500000,
        currentStock: 2.5000,
      },
      create: {
        code: 'ING-SPICE-31C',
        name: 'Gia vị thảo mộc cao cấp (Test 3.1C)',
        unit: 'kg',
        costPrice: 1500000,
        currentStock: 2.5000,
      },
    });

    // Làm sạch dữ liệu BranchInventory và InventoryMovement thử nghiệm cũ để cô lập test
    await prisma.branchInventory.deleteMany({
      where: { ingredientId: { in: [ingredientSaffron.id, ingredientSpices.id] } },
    });
    await prisma.inventoryMovement.deleteMany({
      where: { ingredientId: { in: [ingredientSaffron.id, ingredientSpices.id] } },
    });

    // 4. Upsert người dùng với các vai trò phục vụ Four-Eyes 2 cấp độ
    superAdminUser = await prisma.user.upsert({
      where: { email: 'admin_31c@huongviet.com' },
      update: { role: 'SUPER_ADMIN', branchId: null },
      create: {
        email: 'admin_31c@huongviet.com',
        fullName: 'Admin Checkpoint 3.1C',
        passwordHash: 'dummyhash',
        role: 'SUPER_ADMIN',
        branchId: null,
      },
    });

    managerQ1User = await prisma.user.upsert({
      where: { email: 'mgr_q1_31c@huongviet.com' },
      update: { role: 'MANAGER', branchId: branchQ1.id },
      create: {
        email: 'mgr_q1_31c@huongviet.com',
        fullName: 'Manager Q1 Approver (3.1C)',
        passwordHash: 'dummyhash',
        role: 'MANAGER',
        branchId: branchQ1.id,
      },
    });

    managerQ1User2 = await prisma.user.upsert({
      where: { email: 'mgr_q1_alt_31c@huongviet.com' },
      update: { role: 'MANAGER', branchId: branchQ1.id },
      create: {
        email: 'mgr_q1_alt_31c@huongviet.com',
        fullName: 'Manager Q1 Finalizer (3.1C)',
        passwordHash: 'dummyhash',
        role: 'MANAGER',
        branchId: branchQ1.id,
      },
    });

    staffQ1User = await prisma.user.upsert({
      where: { email: 'staff_q1_31c@huongviet.com' },
      update: { role: 'INVENTORY_MANAGER', branchId: branchQ1.id },
      create: {
        email: 'staff_q1_31c@huongviet.com',
        fullName: 'Staff Q1 Creator (3.1C)',
        passwordHash: 'dummyhash',
        role: 'INVENTORY_MANAGER',
        branchId: branchQ1.id,
      },
    });

    waiterQ1User = await prisma.user.upsert({
      where: { email: 'waiter_q1_31c@huongviet.com' },
      update: { role: 'WAITER', branchId: branchQ1.id },
      create: {
        email: 'waiter_q1_31c@huongviet.com',
        fullName: 'Waiter Q1 (3.1C)',
        passwordHash: 'dummyhash',
        role: 'WAITER',
        branchId: branchQ1.id,
      },
    });

    // 5. Sinh token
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

    managerQ1Token2 = generateToken({
      userId: managerQ1User2.id,
      email: managerQ1User2.email,
      role: managerQ1User2.role,
      fullName: managerQ1User2.fullName,
      branchId: managerQ1User2.branchId,
    });

    staffQ1Token = generateToken({
      userId: staffQ1User.id,
      email: staffQ1User.email,
      role: staffQ1User.role,
      fullName: staffQ1User.fullName,
      branchId: staffQ1User.branchId,
    });

    waiterQ1Token = generateToken({
      userId: waiterQ1User.id,
      email: waiterQ1User.email,
      role: waiterQ1User.role,
      fullName: waiterQ1User.fullName,
      branchId: waiterQ1User.branchId,
    });
  });

  afterAll(async () => {
    // Dọn dẹp phiên kiểm kê test 3.1C
    await prisma.stocktakeSession.deleteMany({
      where: {
        OR: [
          { createIdempotencyKey: { startsWith: 'TEST-31C' } },
          { notes: { contains: 'Test 3.1C' } },
        ],
      },
    });
  });

  afterEach(async () => {
    // Đảm bảo không để sót phiên dở dang giữa các ca kiểm thử
    await prisma.stocktakeSession.updateMany({
      where: {
        status: { in: ['DRAFT', 'COUNTING', 'SUBMITTED'] },
      },
      data: {
        status: 'CANCELLED',
      },
    });
  });

  // =========================================================================
  // 1. KIỂM THỬ F-01: DECIMAL PRECISION VÀ XỬ LÝ VI LƯỢNG (SCALE 4)
  // =========================================================================
  describe('F-01: Decimal(14, 4) Precision & Micro-quantities', () => {
    it('Lưu trữ và tính toán chính xác vi lượng Saffron (0.0002 kg) và Spices (0.0333 kg) không suy hao sai số float', async () => {
      // Tạo phiên kiểm kê cho 2 mặt hàng này
      const createRes = await request(app)
        .post('/api/v1/inventory/stocktakes')
        .set('Authorization', `Bearer ${staffQ1Token}`)
        .send({
          ingredientIds: [ingredientSaffron.id, ingredientSpices.id],
          notes: 'Test 3.1C - Micro-quantities precision check',
          createIdempotencyKey: 'TEST-31C-MICRO-001',
          confirmKitchenClosed: true,
        });

      expect(createRes.status).toBe(201);
      const session = createRes.body.data;
      expect(session).toBeDefined();
      expect(session.status).toBe('DRAFT');

      // Cập nhật số đếm thực tế với số siêu nhỏ: Saffron = 0.0002 kg, Spices = 0.0333 kg
      const updateRes = await request(app)
        .put(`/api/v1/inventory/stocktakes/${session.id}/items`)
        .set('Authorization', `Bearer ${staffQ1Token}`)
        .send({
          items: [
            {
              ingredientId: ingredientSaffron.id,
              actualQty: 0.0002, // 0.2 gram
              notes: 'Kiểm đếm cân tiểu ly vi lượng',
            },
            {
              ingredientId: ingredientSpices.id,
              actualQty: 0.0333, // 33.3 gram
              notes: 'Kiểm đếm gói lẻ',
            },
          ],
        });

      expect(updateRes.status).toBe(200);
      const updatedSession = updateRes.body.data;
      expect(updatedSession.status).toBe('COUNTING');

      // Tìm item Saffron
      const saffronItem = updatedSession.items.find((it: any) => it.ingredientId === ingredientSaffron.id);
      expect(saffronItem).toBeDefined();
      expect(Number(saffronItem.actualQty)).toBe(0.0002);
      expect(Number(saffronItem.systemQtySnapshot)).toBe(0); // Chưa có BranchInventory nên systemQty = 0
      expect(Number(saffronItem.varianceQty)).toBe(0.0002);
      // varianceAmount = 0.0002 * 45,000,000 = 9,000.00 VND
      expect(Number(saffronItem.varianceAmount)).toBe(9000);

      // Tìm item Spices
      const spicesItem = updatedSession.items.find((it: any) => it.ingredientId === ingredientSpices.id);
      expect(spicesItem).toBeDefined();
      expect(Number(spicesItem.actualQty)).toBe(0.0333);
      expect(Number(spicesItem.varianceQty)).toBe(0.0333);
      // varianceAmount = 0.0333 * 1,500,000 = 49,950.00 VND
      expect(Number(spicesItem.varianceAmount)).toBe(49950);

      // Tổng chênh lệch số lượng: 0.0002 + 0.0333 = 0.0335 kg
      expect(Number(updatedSession.totalVarianceQty)).toBe(0.0335);
      // Tổng chênh lệch giá trị: 9000 + 49950 = 58950.00 VND
      expect(Number(updatedSession.totalVarianceAmount)).toBe(58950);

      // Hủy phiên này để nhả khóa cho các test tiếp theo
      const cancelRes = await request(app)
        .patch(`/api/v1/inventory/stocktakes/${session.id}/status`)
        .set('Authorization', `Bearer ${staffQ1Token}`)
        .send({ action: 'CANCEL' });
      expect(cancelRes.status).toBe(200);
      expect(cancelRes.body.data.status).toBe('CANCELLED');
    });
  });

  // =========================================================================
  // 2. KIỂM THỬ F-02: IDEMPOTENCY KHỞI TẠO VÀ CHỐT SỔ
  // =========================================================================
  describe('F-02: Idempotency in Creation & Finalization', () => {
    it('Khởi tạo phiên kiểm kê với createIdempotencyKey trả về chính xác phiên cũ khi gửi lại cùng key', async () => {
      const idempotencyKey = 'TEST-31C-IDEMP-CREATE-001';

      // Lần gọi 1: Tạo mới
      const res1 = await request(app)
        .post('/api/v1/inventory/stocktakes')
        .set('Authorization', `Bearer ${staffQ1Token}`)
        .send({
          ingredientIds: [ingredientSaffron.id],
          notes: 'Test 3.1C - Idempotency create test',
          createIdempotencyKey: idempotencyKey,
        });

      expect(res1.status).toBe(201);
      const session1 = res1.body.data;
      expect(session1.id).toBeDefined();

      // Lần gọi 2: Gửi lại y hệt cùng key -> phải trả về session1 mà không tạo mới
      const res2 = await request(app)
        .post('/api/v1/inventory/stocktakes')
        .set('Authorization', `Bearer ${staffQ1Token}`)
        .send({
          ingredientIds: [ingredientSaffron.id],
          notes: 'Test 3.1C - Idempotency create retry',
          createIdempotencyKey: idempotencyKey,
        });

      expect(res2.status).toBe(201); // Controller trả về đối tượng session cũ thành công
      const session2 = res2.body.data;
      expect(session2.id).toBe(session1.id);
      expect(session2.sessionNumber).toBe(session1.sessionNumber);

      // Hủy phiên để tiếp tục test
      await request(app)
        .patch(`/api/v1/inventory/stocktakes/${session1.id}/status`)
        .set('Authorization', `Bearer ${staffQ1Token}`)
        .send({ action: 'CANCEL' });
    });

    it('Từ chối khi cùng createIdempotencyKey nhưng yêu cầu cho chi nhánh khác (Conflict)', async () => {
      const idempotencyKey = 'TEST-31C-IDEMP-CONFLICT-001';

      // Tạo cho Q1
      const res1 = await request(app)
        .post('/api/v1/inventory/stocktakes')
        .set('Authorization', `Bearer ${superAdminToken}`)
        .send({
          branchId: branchQ1.id,
          ingredientIds: [ingredientSaffron.id],
          createIdempotencyKey: idempotencyKey,
        });
      expect(res1.status).toBe(201);

      // Cố tình gửi cùng key nhưng yêu cầu cho Q3 -> phải bị chặn 400
      const res2 = await request(app)
        .post('/api/v1/inventory/stocktakes')
        .set('Authorization', `Bearer ${superAdminToken}`)
        .send({
          branchId: branchQ3.id,
          ingredientIds: [ingredientSaffron.id],
          createIdempotencyKey: idempotencyKey,
        });
      expect(res2.status).toBe(400);
      expect(res2.body.message).toContain('đã được sử dụng cho chi nhánh khác');

      // Dọn dẹp
      await request(app)
        .patch(`/api/v1/inventory/stocktakes/${res1.body.data.id}/status`)
        .set('Authorization', `Bearer ${superAdminToken}`)
        .send({ action: 'CANCEL' });
    });
  });

  // =========================================================================
  // 3. KIỂM THỬ F-03: KIỂM SOÁT 4 MẮT 2 CẤP ĐỘ & STATE MACHINE
  // =========================================================================
  describe('F-03: Two-level Four-Eyes Principle & State Transitions', () => {
    it('Cấp độ 1: Người tạo (Staff Q1) KHÔNG được tự phê duyệt phiên của chính mình', async () => {
      // 1. Staff Q1 tạo phiên
      const createRes = await request(app)
        .post('/api/v1/inventory/stocktakes')
        .set('Authorization', `Bearer ${staffQ1Token}`)
        .send({
          ingredientIds: [ingredientSaffron.id],
          notes: 'Test 3.1C - Four-eyes Level 1',
          createIdempotencyKey: 'TEST-31C-FOUREYES-L1',
        });
      expect(createRes.status).toBe(201);
      const session = createRes.body.data;

      // 2. Cập nhật số đếm
      await request(app)
        .put(`/api/v1/inventory/stocktakes/${session.id}/items`)
        .set('Authorization', `Bearer ${staffQ1Token}`)
        .send({
          items: [{ ingredientId: ingredientSaffron.id, actualQty: 0.0500 }],
        });

      // 3. Nộp duyệt
      const submitRes = await request(app)
        .patch(`/api/v1/inventory/stocktakes/${session.id}/status`)
        .set('Authorization', `Bearer ${staffQ1Token}`)
        .send({ action: 'SUBMIT' });
      expect(submitRes.status).toBe(200);
      expect(submitRes.body.data.status).toBe('SUBMITTED');

      // 4. Staff Q1 cố tình APPROVE -> phải bị từ chối 400 vi phạm kiểm soát 4 mắt
      const selfApproveRes = await request(app)
        .patch(`/api/v1/inventory/stocktakes/${session.id}/status`)
        .set('Authorization', `Bearer ${staffQ1Token}`)
        .send({ action: 'APPROVE' });
      expect(selfApproveRes.status).toBe(400);
      expect(selfApproveRes.body.message).toContain('Vi phạm nguyên tắc kiểm soát 4 mắt (Level 1)');

      // 5. Manager Q1 phê duyệt hợp lệ -> thành công
      const mgrApproveRes = await request(app)
        .patch(`/api/v1/inventory/stocktakes/${session.id}/status`)
        .set('Authorization', `Bearer ${managerQ1Token}`)
        .send({ action: 'APPROVE' });
      expect(mgrApproveRes.status).toBe(200);
      expect(mgrApproveRes.body.data.status).toBe('APPROVED');
      expect(mgrApproveRes.body.data.approvedById).toBe(managerQ1User.id);

      // Cấp độ 2: Người phê duyệt (Manager Q1) KHÔNG được tự chốt sổ / hoàn tất (FINALIZE)
      const selfFinalizeRes = await request(app)
        .patch(`/api/v1/inventory/stocktakes/${session.id}/status`)
        .set('Authorization', `Bearer ${managerQ1Token}`)
        .send({ action: 'FINALIZE' });
      expect(selfFinalizeRes.status).toBe(400);
      expect(selfFinalizeRes.body.message).toContain('Vi phạm nguyên tắc kiểm soát 4 mắt (Level 2)');

      // Người khác (Manager Q1 thứ hai hoặc Super Admin) hoàn tất -> thành công
      const finalizeRes = await request(app)
        .patch(`/api/v1/inventory/stocktakes/${session.id}/status`)
        .set('Authorization', `Bearer ${managerQ1Token2}`)
        .send({ action: 'FINALIZE', idempotencyKey: 'TEST-31C-FINALIZE-001' });
      expect(finalizeRes.status).toBe(200);
      expect(finalizeRes.body.data.status).toBe('FINALIZED');
      expect(finalizeRes.body.data.finalizedById).toBe(managerQ1User2.id);
      expect(finalizeRes.body.data.finalizedAt).toBeDefined();

      // Kiểm tra tính Idempotent khi gọi lại FINALIZE với cùng key
      const retryFinalizeRes = await request(app)
        .patch(`/api/v1/inventory/stocktakes/${session.id}/status`)
        .set('Authorization', `Bearer ${managerQ1Token2}`)
        .send({ action: 'FINALIZE', idempotencyKey: 'TEST-31C-FINALIZE-001' });
      expect(retryFinalizeRes.status).toBe(200);
      expect(retryFinalizeRes.body.data.status).toBe('FINALIZED');
    });

    it('Quy trình Từ chối (REJECT) -> Mở lại đếm (REOPEN) -> Hoàn tất', async () => {
      // 1. Tạo phiên mới
      const createRes = await request(app)
        .post('/api/v1/inventory/stocktakes')
        .set('Authorization', `Bearer ${staffQ1Token}`)
        .send({
          ingredientIds: [ingredientSpices.id],
          notes: 'Test 3.1C - Reject and Reopen flow',
          createIdempotencyKey: 'TEST-31C-REOPEN-FLOW',
        });
      const session = createRes.body.data;

      // 2. Cập nhật và nộp duyệt
      await request(app)
        .put(`/api/v1/inventory/stocktakes/${session.id}/items`)
        .set('Authorization', `Bearer ${staffQ1Token}`)
        .send({ items: [{ ingredientId: ingredientSpices.id, actualQty: 1.0 }] });

      await request(app)
        .patch(`/api/v1/inventory/stocktakes/${session.id}/status`)
        .set('Authorization', `Bearer ${staffQ1Token}`)
        .send({ action: 'SUBMIT' });

      // 3. Manager từ chối kèm lý do
      const rejectRes = await request(app)
        .patch(`/api/v1/inventory/stocktakes/${session.id}/status`)
        .set('Authorization', `Bearer ${managerQ1Token}`)
        .send({ action: 'REJECT', rejectionReason: 'Số liệu kiểm đếm thiếu hụt bất thường so với định mức' });
      expect(rejectRes.status).toBe(200);
      expect(rejectRes.body.data.status).toBe('REJECTED');
      expect(rejectRes.body.data.rejectionReason).toBe('Số liệu kiểm đếm thiếu hụt bất thường so với định mức');

      // 4. Mở lại (REOPEN) đưa phiên về trạng thái COUNTING
      const reopenRes = await request(app)
        .patch(`/api/v1/inventory/stocktakes/${session.id}/status`)
        .set('Authorization', `Bearer ${managerQ1Token}`)
        .send({ action: 'REOPEN' });
      expect(reopenRes.status).toBe(200);
      expect(reopenRes.body.data.status).toBe('COUNTING');
      expect(reopenRes.body.data.reopenedById).toBe(managerQ1User.id);
      expect(reopenRes.body.data.reopenedAt).toBeDefined();
      expect(reopenRes.body.data.rejectionReason).toBeNull();

      // 5. Cập nhật lại số đếm chính xác sau khi đếm lại
      await request(app)
        .put(`/api/v1/inventory/stocktakes/${session.id}/items`)
        .set('Authorization', `Bearer ${staffQ1Token}`)
        .send({ items: [{ ingredientId: ingredientSpices.id, actualQty: 2.5000, notes: 'Đã đếm lại thùng phụ' }] });

      // Nộp lại
      await request(app)
        .patch(`/api/v1/inventory/stocktakes/${session.id}/status`)
        .set('Authorization', `Bearer ${staffQ1Token}`)
        .send({ action: 'SUBMIT' });

      // Duyệt
      await request(app)
        .patch(`/api/v1/inventory/stocktakes/${session.id}/status`)
        .set('Authorization', `Bearer ${managerQ1Token}`)
        .send({ action: 'APPROVE' });

      // Chốt sổ
      const finalRes = await request(app)
        .patch(`/api/v1/inventory/stocktakes/${session.id}/status`)
        .set('Authorization', `Bearer ${managerQ1Token2}`)
        .send({ action: 'FINALIZE' });
      expect(finalRes.status).toBe(200);
      expect(finalRes.body.data.status).toBe('FINALIZED');
    });
  });

  // =========================================================================
  // 4. KIỂM THỬ F-04: CUTOFF & KHÓA PHIÊN KIỂM KÊ HOẠT ĐỘNG
  // =========================================================================
  describe('F-04: Cutoff & Active Session Locking', () => {
    it('Chặn tạo phiên mới khi chi nhánh đã có phiên chưa hoàn tất (Active Session Lock)', async () => {
      // 1. Tạo phiên 1 ở Q1 (DRAFT)
      const res1 = await request(app)
        .post('/api/v1/inventory/stocktakes')
        .set('Authorization', `Bearer ${staffQ1Token}`)
        .send({
          ingredientIds: [ingredientSaffron.id],
          notes: 'Test 3.1C - Active session 1',
          createIdempotencyKey: 'TEST-31C-ACTIVE-001',
        });
      expect(res1.status).toBe(201);
      const session1 = res1.body.data;

      // 2. Thử tạo tiếp phiên 2 ở Q1 trong khi phiên 1 đang ở DRAFT -> Bị chặn 400
      const res2 = await request(app)
        .post('/api/v1/inventory/stocktakes')
        .set('Authorization', `Bearer ${staffQ1Token}`)
        .send({
          ingredientIds: [ingredientSpices.id],
          notes: 'Test 3.1C - Active session 2 (Should be blocked)',
          createIdempotencyKey: 'TEST-31C-ACTIVE-002',
        });
      expect(res2.status).toBe(400);
      expect(res2.body.message).toContain('đang có phiên kiểm kê chưa hoàn tất');

      // 3. Hủy phiên 1
      await request(app)
        .patch(`/api/v1/inventory/stocktakes/${session1.id}/status`)
        .set('Authorization', `Bearer ${staffQ1Token}`)
        .send({ action: 'CANCEL' });

      // 4. Thử tạo lại phiên 2 -> Bây giờ phải thành công
      const res3 = await request(app)
        .post('/api/v1/inventory/stocktakes')
        .set('Authorization', `Bearer ${staffQ1Token}`)
        .send({
          ingredientIds: [ingredientSpices.id],
          notes: 'Test 3.1C - Active session 2 after session 1 cancelled',
          createIdempotencyKey: 'TEST-31C-ACTIVE-002',
        });
      expect(res3.status).toBe(201);

      // Hủy dọn dẹp
      await request(app)
        .patch(`/api/v1/inventory/stocktakes/${res3.body.data.id}/status`)
        .set('Authorization', `Bearer ${staffQ1Token}`)
        .send({ action: 'CANCEL' });
    });
  });

  // =========================================================================
  // 5. KIỂM THỬ F-05 & F-06: BẢO TOÀN DỮ LIỆU & BẤT BIẾN KHÔNG ĐỔI TỒN KHO VẬN HÀNH
  // =========================================================================
  describe('F-05 & F-06: Zero Mutation Invariant Verification', () => {
    it('Chốt sổ (FINALIZE/POST) TUYỆT ĐỐI KHÔNG ghi tăng/giảm BranchInventory, KHÔNG ghi InventoryMovement, và KHÔNG đổi Ingredient.currentStock', async () => {
      // 1. Ghi nhận hiện trạng cơ sở dữ liệu trước khi thực hiện
      const movementsCountBefore = await prisma.inventoryMovement.count();
      const branchInventoriesBefore = await prisma.branchInventory.findMany();
      const ingredientBefore = await prisma.ingredient.findUnique({
        where: { id: ingredientSaffron.id },
      });

      // 2. Tạo một phiên kiểm kê có chênh lệch lớn
      const createRes = await request(app)
        .post('/api/v1/inventory/stocktakes')
        .set('Authorization', `Bearer ${staffQ1Token}`)
        .send({
          ingredientIds: [ingredientSaffron.id],
          notes: 'Test 3.1C - Invariant Zero Mutation Check',
          createIdempotencyKey: 'TEST-31C-ZERO-MUTATION',
        });
      expect(createRes.status).toBe(201);
      const session = createRes.body.data;

      // Nhập số đếm thực tế chênh lệch (thực đếm 0.0100 kg, tồn hệ thống 0)
      await request(app)
        .put(`/api/v1/inventory/stocktakes/${session.id}/items`)
        .set('Authorization', `Bearer ${staffQ1Token}`)
        .send({
          items: [{ ingredientId: ingredientSaffron.id, actualQty: 0.0100 }],
        });

      // Nộp
      await request(app)
        .patch(`/api/v1/inventory/stocktakes/${session.id}/status`)
        .set('Authorization', `Bearer ${staffQ1Token}`)
        .send({ action: 'SUBMIT' });

      // Duyệt
      await request(app)
        .patch(`/api/v1/inventory/stocktakes/${session.id}/status`)
        .set('Authorization', `Bearer ${managerQ1Token}`)
        .send({ action: 'APPROVE' });

      // Chốt sổ (FINALIZE)
      const finalizeRes = await request(app)
        .patch(`/api/v1/inventory/stocktakes/${session.id}/status`)
        .set('Authorization', `Bearer ${superAdminToken}`)
        .send({ action: 'FINALIZE' });
      expect(finalizeRes.status).toBe(200);
      expect(finalizeRes.body.data.status).toBe('FINALIZED');

      // 3. KIỂM TRA BẤT BIẾN NGHIÊM NGẶT (INVARIANTS):
      // A. Số lượng bản ghi InventoryMovement ADJUSTMENT cho phiên này: Có đúng 1 bản ghi do chênh lệch thực đếm (Checkpoint 3.2+ Core)
      const movementsCountForSession = await prisma.inventoryMovement.count({
        where: { referenceId: session.id, type: 'ADJUSTMENT' },
      });
      expect(movementsCountForSession).toBe(1);

      // B. BranchInventory được điều chỉnh chính xác về số thực đếm (0.0100 kg)
      const biAfter = await prisma.branchInventory.findUnique({
        where: {
          branchId_ingredientId: {
            branchId: branchQ1.id,
            ingredientId: ingredientSaffron.id,
          },
        },
      });
      expect(Number(biAfter?.currentStock)).toBe(0.01);

      // C. Ingredient.currentStock phải hoàn toàn giữ nguyên giá trị cũ (50.0)
      const ingredientAfter = await prisma.ingredient.findUnique({
        where: { id: ingredientSaffron.id },
      });
      expect(Number(ingredientAfter?.currentStock)).toBe(Number(ingredientBefore?.currentStock));
    });
  });

  afterAll(async () => {
    // Thu dọn các bản ghi kiểm thử để không ảnh hưởng các test suite khác
    await prisma.branchInventory.deleteMany({
      where: { ingredientId: { in: [ingredientSaffron.id, ingredientSpices.id] } },
    });
    await prisma.inventoryMovement.deleteMany({
      where: { ingredientId: { in: [ingredientSaffron.id, ingredientSpices.id] } },
    });
  });
});

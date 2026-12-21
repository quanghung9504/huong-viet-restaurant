import { describe, it, expect, beforeAll } from 'vitest';
import request from 'supertest';
import { app } from '../src/app.js';
import { prisma } from '../src/lib/prisma.js';
import { generateToken } from '../src/lib/jwt.js';

describe('CHECKPOINT 2.1A: Purchase Order Foundation & Security Verification', () => {
  let branchQ1: any;
  let branchQ3: any;

  let superAdminUser: any;
  let managerQ1User: any;
  let staffQ1User: any;
  let managerQ3User: any;
  let waiterQ1User: any;

  let superAdminToken: string;
  let managerQ1Token: string;
  let staffQ1Token: string;
  let managerQ3Token: string;
  let waiterQ1Token: string;

  let testIngredient1: any;
  let testIngredient2: any;
  let initialStockIng1: number;
  let initialStockIng2: number;

  beforeAll(async () => {
    // 1. NGHIÊM NGẶT: Xác minh cơ sở dữ liệu đang kết nối bắt buộc phải là restaurant_test_db
    const dbCheck: any = await prisma.$queryRaw`SELECT current_database();`;
    expect(dbCheck).toBeDefined();
    expect(dbCheck[0].current_database).toBe('restaurant_test_db');

    // Dọn dẹp receipt kiểm thử cũ nếu còn sót lại từ lần chạy trước
    await prisma.purchaseOrderReceiptItem.deleteMany({
      where: { receipt: { receiptNumber: 'REC-PO-TEST-0001-01' } },
    });
    await prisma.purchaseOrderReceipt.deleteMany({
      where: { receiptNumber: 'REC-PO-TEST-0001-01' },
    });

    // 2. Lấy 2 chi nhánh thực tế
    branchQ1 = await prisma.branch.findFirst({ where: { code: 'HV-Q1' } });
    branchQ3 = await prisma.branch.findFirst({ where: { code: 'HV-Q3' } });
    expect(branchQ1).toBeDefined();
    expect(branchQ3).toBeDefined();

    // 3. Upsert các người dùng kiểm thử vào bảng User để thỏa mãn ràng buộc khóa ngoại
    superAdminUser = await prisma.user.upsert({
      where: { email: 'test_po_admin@huongviet.com' },
      update: { role: 'SUPER_ADMIN', branchId: null },
      create: {
        email: 'test_po_admin@huongviet.com',
        fullName: 'Test Super Admin',
        passwordHash: 'dummyhash',
        role: 'SUPER_ADMIN',
        branchId: null,
      },
    });

    managerQ1User = await prisma.user.upsert({
      where: { email: 'test_po_mgr_q1@huongviet.com' },
      update: { role: 'MANAGER', branchId: branchQ1.id },
      create: {
        email: 'test_po_mgr_q1@huongviet.com',
        fullName: 'Test Manager Q1',
        passwordHash: 'dummyhash',
        role: 'MANAGER',
        branchId: branchQ1.id,
      },
    });

    staffQ1User = await prisma.user.upsert({
      where: { email: 'test_po_staff_q1@huongviet.com' },
      update: { role: 'INVENTORY_MANAGER', branchId: branchQ1.id },
      create: {
        email: 'test_po_staff_q1@huongviet.com',
        fullName: 'Test Staff Q1',
        passwordHash: 'dummyhash',
        role: 'INVENTORY_MANAGER',
        branchId: branchQ1.id,
      },
    });

    managerQ3User = await prisma.user.upsert({
      where: { email: 'test_po_mgr_q3@huongviet.com' },
      update: { role: 'MANAGER', branchId: branchQ3.id },
      create: {
        email: 'test_po_mgr_q3@huongviet.com',
        fullName: 'Test Manager Q3',
        passwordHash: 'dummyhash',
        role: 'MANAGER',
        branchId: branchQ3.id,
      },
    });

    waiterQ1User = await prisma.user.upsert({
      where: { email: 'test_po_waiter_q1@huongviet.com' },
      update: { role: 'WAITER', branchId: branchQ1.id },
      create: {
        email: 'test_po_waiter_q1@huongviet.com',
        fullName: 'Test Waiter Q1',
        passwordHash: 'dummyhash',
        role: 'WAITER',
        branchId: branchQ1.id,
      },
    });

    // 4. Chuẩn bị token xác thực cho các vai trò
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

    waiterQ1Token = generateToken({
      userId: waiterQ1User.id,
      email: waiterQ1User.email,
      role: waiterQ1User.role,
      fullName: waiterQ1User.fullName,
      branchId: waiterQ1User.branchId,
    });

    // 5. Chuẩn bị nguyên liệu kiểm thử
    testIngredient1 = await prisma.ingredient.upsert({
      where: { code: 'ING-PO-TEST-01' },
      update: { currentStock: 100 },
      create: {
        code: 'ING-PO-TEST-01',
        name: 'Thịt Bò Thăn Test PO Checkpoint 2.1A',
        unit: 'kg',
        currentStock: 100,
        minStockAlert: 10,
        costPrice: 280000,
      },
    });

    testIngredient2 = await prisma.ingredient.upsert({
      where: { code: 'ING-PO-TEST-02' },
      update: { currentStock: 50 },
      create: {
        code: 'ING-PO-TEST-02',
        name: 'Nấm Đùi Gà Test PO Checkpoint 2.1A',
        unit: 'hộp',
        currentStock: 50,
        minStockAlert: 5,
        costPrice: 45000,
      },
    });

    initialStockIng1 = Number(testIngredient1.currentStock);
    initialStockIng2 = Number(testIngredient2.currentStock);
  });

  describe('1. Kiểm thử tạo Phiếu Mua Hàng & Ràng buộc toàn vẹn dữ liệu (Create & Validation)', () => {
    it('Thủ kho Chi nhánh Q1 có thể tạo phiếu mua hàng ở trạng thái DRAFT', async () => {
      const res = await request(app)
        .post('/api/v1/inventory/purchase-orders')
        .set('Authorization', `Bearer ${staffQ1Token}`)
        .send({
          supplierName: 'Công ty Thực phẩm Sạch Đà Lạt Farm',
          expectedDate: '2026-12-01',
          notes: 'Đặt hàng định kỳ đầu tháng cho Chi nhánh 1',
          status: 'DRAFT',
          items: [
            {
              ingredientId: testIngredient1.id,
              expectedQty: 25.5,
              unitPrice: 275000,
            },
            {
              ingredientId: testIngredient2.id,
              expectedQty: 40,
              unitPrice: 42000,
            },
          ],
        });

      expect(res.status).toBe(201);
      expect(res.body.success).toBe(true);
      const po = res.body.data;
      expect(po.id).toBeDefined();
      expect(po.poNumber).toMatch(/^PO-\d{6}-\d{4}$/);
      expect(po.branchId).toBe(branchQ1.id);
      expect(po.status).toBe('DRAFT');
      // Tổng tiền dự kiến = 25.5 * 275000 + 40 * 42000 = 7012500 + 1680000 = 8692500
      expect(Number(po.totalEstimatedAmount)).toBe(8692500);
      expect(Number(po.totalActualAmount)).toBe(0);
      expect(po.items.length).toBe(2);
      expect(po.items[0].status).toBe('PENDING');
      expect(Number(po.items[0].receivedQty)).toBe(0);
    });

    it('Từ chối tạo phiếu nếu danh sách mặt hàng trống', async () => {
      const res = await request(app)
        .post('/api/v1/inventory/purchase-orders')
        .set('Authorization', `Bearer ${staffQ1Token}`)
        .send({
          supplierName: 'Nhà cung cấp ABC',
          items: [],
        });

      expect(res.status).toBe(400);
      expect(res.body.success).toBe(false);
      expect(res.body.message).toMatch(/chứa ít nhất 1 mặt hàng/i);
    });

    it('Từ chối tạo phiếu nếu số lượng đặt mua <= 0 hoặc đơn giá < 0', async () => {
      const res = await request(app)
        .post('/api/v1/inventory/purchase-orders')
        .set('Authorization', `Bearer ${staffQ1Token}`)
        .send({
          supplierName: 'Nhà cung cấp ABC',
          items: [
            {
              ingredientId: testIngredient1.id,
              expectedQty: 0,
              unitPrice: 100000,
            },
          ],
        });

      expect(res.status).toBe(400);
      expect(res.body.message).toMatch(/phải lớn hơn 0/i);
    });

    it('Từ chối nếu nhân viên cố tình tạo phiếu cho chi nhánh khác (Branch Scope Violation)', async () => {
      const res = await request(app)
        .post('/api/v1/inventory/purchase-orders')
        .set('Authorization', `Bearer ${staffQ1Token}`)
        .send({
          branchId: branchQ3.id, // Nhân viên Q1 truyền branch Q3
          supplierName: 'Nhà cung cấp XYZ',
          items: [
            {
              ingredientId: testIngredient1.id,
              expectedQty: 10,
              unitPrice: 50000,
            },
          ],
        });

      expect(res.status).toBe(403);
      expect(res.body.success).toBe(false);
      expect(res.body.message).toMatch(/quyền tạo phiếu mua hàng cho chi nhánh của mình/i);
    });
  });

  describe('2. Kiểm thử Vòng đời & Phê duyệt Trạng thái (PO Lifecycle & State Transitions)', () => {
    let createdPoId: string;

    it('Lập phiếu nháp DRAFT thành công', async () => {
      const res = await request(app)
        .post('/api/v1/inventory/purchase-orders')
        .set('Authorization', `Bearer ${staffQ1Token}`)
        .send({
          supplierName: 'Hải Sản Tươi Sống Nha Trang',
          status: 'DRAFT',
          items: [
            {
              ingredientId: testIngredient1.id,
              expectedQty: 15,
              unitPrice: 300000,
            },
          ],
        });

      expect(res.status).toBe(201);
      createdPoId = res.body.data.id;
      expect(res.body.data.status).toBe('DRAFT');
    });

    it('Thủ kho gửi duyệt phiếu DRAFT -> SUBMITTED', async () => {
      const res = await request(app)
        .patch(`/api/v1/inventory/purchase-orders/${createdPoId}/status`)
        .set('Authorization', `Bearer ${staffQ1Token}`)
        .send({ action: 'SUBMIT' });

      expect(res.status).toBe(200);
      expect(res.body.data.status).toBe('SUBMITTED');
    });

    it('Thủ kho KHÔNG ĐƯỢC tự phê duyệt phiếu mua hàng (Separation of Duties)', async () => {
      const res = await request(app)
        .patch(`/api/v1/inventory/purchase-orders/${createdPoId}/status`)
        .set('Authorization', `Bearer ${staffQ1Token}`)
        .send({ action: 'APPROVE' });

      expect(res.status).toBe(403);
      expect(res.body.success).toBe(false);
      expect(res.body.message).toMatch(/Chỉ Quản lý hoặc Super Admin mới có quyền phê duyệt/i);
    });

    it('Quản lý Chi nhánh Q1 phê duyệt phiếu SUBMITTED -> APPROVED', async () => {
      const res = await request(app)
        .patch(`/api/v1/inventory/purchase-orders/${createdPoId}/status`)
        .set('Authorization', `Bearer ${managerQ1Token}`)
        .send({ action: 'APPROVE' });

      expect(res.status).toBe(200);
      expect(res.body.data.status).toBe('APPROVED');
      expect(res.body.data.approvedById).toBe(managerQ1User.id);
      expect(res.body.data.approvedAt).toBeDefined();
    });

    it('Quản lý có thể hủy phiếu APPROVED -> CANCELLED kèm lý do', async () => {
      const res = await request(app)
        .patch(`/api/v1/inventory/purchase-orders/${createdPoId}/status`)
        .set('Authorization', `Bearer ${managerQ1Token}`)
        .send({
          action: 'CANCEL',
          cancelReason: 'Nhà cung cấp hết hàng, hủy theo thỏa thuận',
        });

      expect(res.status).toBe(200);
      expect(res.body.data.status).toBe('CANCELLED');
      expect(res.body.data.cancelledById).toBe(managerQ1User.id);
      expect(res.body.data.cancelReason).toBe('Nhà cung cấp hết hàng, hủy theo thỏa thuận');
    });

    it('Không thể duyệt lại phiếu đã CANCELLED', async () => {
      const res = await request(app)
        .patch(`/api/v1/inventory/purchase-orders/${createdPoId}/status`)
        .set('Authorization', `Bearer ${managerQ1Token}`)
        .send({ action: 'APPROVE' });

      expect(res.status).toBe(400);
      expect(res.body.message).toMatch(/Không thể phê duyệt phiếu ở trạng thái CANCELLED/i);
    });
  });

  describe('3. Kiểm thử Cô lập Chi Nhánh & Phân Quyền RBAC (Branch Scope & RBAC Enforcement)', () => {
    let poQ1Id: string;
    let poQ3Id: string;

    beforeAll(async () => {
      // Tạo 1 PO ở Q1
      const resQ1 = await request(app)
        .post('/api/v1/inventory/purchase-orders')
        .set('Authorization', `Bearer ${staffQ1Token}`)
        .send({
          supplierName: 'NCC Chi nhánh 1',
          items: [{ ingredientId: testIngredient1.id, expectedQty: 5, unitPrice: 100000 }],
        });
      poQ1Id = resQ1.body.data.id;

      // Tạo 1 PO ở Q3 qua Super Admin
      const resQ3 = await request(app)
        .post('/api/v1/inventory/purchase-orders')
        .set('Authorization', `Bearer ${superAdminToken}`)
        .send({
          branchId: branchQ3.id,
          supplierName: 'NCC Chi nhánh 3',
          items: [{ ingredientId: testIngredient2.id, expectedQty: 8, unitPrice: 40000 }],
        });
      poQ3Id = resQ3.body.data.id;
    });

    it('Nhân viên Q1 chỉ thấy danh sách phiếu của Q1, không thấy phiếu Q3', async () => {
      const res = await request(app)
        .get('/api/v1/inventory/purchase-orders')
        .set('Authorization', `Bearer ${staffQ1Token}`);

      expect(res.status).toBe(200);
      expect(res.body.data.length).toBeGreaterThan(0);
      expect(res.body.data.every((po: any) => po.branchId === branchQ1.id)).toBe(true);
      expect(res.body.data.some((po: any) => po.id === poQ3Id)).toBe(false);
    });

    it('Nhân viên Q1 cố tình đọc chi tiết phiếu của Q3 bị từ chối 403', async () => {
      const res = await request(app)
        .get(`/api/v1/inventory/purchase-orders/${poQ3Id}`)
        .set('Authorization', `Bearer ${staffQ1Token}`);

      expect(res.status).toBe(403);
      expect(res.body.message).toMatch(/truy cập phiếu mua hàng của chi nhánh khác/i);
    });

    it('Quản lý Q3 không thể duyệt hoặc sửa phiếu của Q1', async () => {
      const res = await request(app)
        .patch(`/api/v1/inventory/purchase-orders/${poQ1Id}/status`)
        .set('Authorization', `Bearer ${managerQ3Token}`)
        .send({ action: 'CANCEL' });

      expect(res.status).toBe(403);
      expect(res.body.message).toMatch(/thao tác trên phiếu của chi nhánh khác/i);
    });

    it('Nhân viên Phục vụ (WAITER) không có quyền kho bị từ chối truy cập (403)', async () => {
      const res = await request(app)
        .get('/api/v1/inventory/purchase-orders')
        .set('Authorization', `Bearer ${waiterQ1Token}`);

      expect(res.status).toBe(403);
    });

    it('Super Admin có thể xem toàn bộ các chi nhánh và lọc theo chi nhánh', async () => {
      const resAll = await request(app)
        .get('/api/v1/inventory/purchase-orders')
        .set('Authorization', `Bearer ${superAdminToken}`);

      expect(resAll.status).toBe(200);
      expect(resAll.body.data.some((p: any) => p.branchId === branchQ1.id)).toBe(true);
      expect(resAll.body.data.some((p: any) => p.branchId === branchQ3.id)).toBe(true);

      const resFilterQ3 = await request(app)
        .get(`/api/v1/inventory/purchase-orders?branchId=${branchQ3.id}`)
        .set('Authorization', `Bearer ${superAdminToken}`);

      expect(resFilterQ3.status).toBe(200);
      expect(resFilterQ3.body.data.every((p: any) => p.branchId === branchQ3.id)).toBe(true);
    });
  });

  describe('4. Kiểm thử Lịch sử Đợt nhận hàng (Receipt History API)', () => {
    let approvedPoId: string;
    let poItemId: string;

    beforeAll(async () => {
      // 1. Tạo 1 PO APPROVED
      const createRes = await request(app)
        .post('/api/v1/inventory/purchase-orders')
        .set('Authorization', `Bearer ${managerQ1Token}`)
        .send({
          supplierName: 'Nhà Cung Cấp Nông Sản Sạch',
          status: 'DRAFT',
          items: [
            {
              ingredientId: testIngredient1.id,
              expectedQty: 50,
              unitPrice: 280000,
            },
          ],
        });
      approvedPoId = createRes.body.data.id;
      poItemId = createRes.body.data.items[0].id;

      await request(app)
        .patch(`/api/v1/inventory/purchase-orders/${approvedPoId}/status`)
        .set('Authorization', `Bearer ${managerQ1Token}`)
        .send({ action: 'APPROVE' });

      // 2. Chèn 1 bản ghi lịch sử đợt nhận hàng mẫu vào DB
      await prisma.purchaseOrderReceipt.create({
        data: {
          receiptNumber: 'REC-PO-TEST-0001-01',
          purchaseOrderId: approvedPoId,
          branchId: branchQ1.id,
          deliveryNoteNumber: 'DN-202611-9988',
          status: 'RECEIVED',
          receivedById: staffQ1User.id,
          idempotencyKey: `test-idemp-${Date.now()}`,
          notes: 'Nhận đợt 1 xe giao sớm',
          items: {
            create: [
              {
                purchaseOrderItemId: poItemId,
                ingredientId: testIngredient1.id,
                receivedQty: 30,
                rejectedQty: 2,
                rejectionReason: '2kg bị dập mép túi hút chân không',
                actualUnitPrice: 282000,
              },
            ],
          },
        },
      });
    });

    it('Truy vấn lịch sử các đợt nhận hàng trả về đầy đủ chi tiết', async () => {
      const res = await request(app)
        .get(`/api/v1/inventory/purchase-orders/${approvedPoId}/receipts`)
        .set('Authorization', `Bearer ${staffQ1Token}`);

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(Array.isArray(res.body.data)).toBe(true);
      expect(res.body.data.length).toBe(1);

      const receipt = res.body.data[0];
      expect(receipt.receiptNumber).toBe('REC-PO-TEST-0001-01');
      expect(receipt.deliveryNoteNumber).toBe('DN-202611-9988');
      expect(receipt.items.length).toBe(1);
      expect(Number(receipt.items[0].receivedQty)).toBe(30);
      expect(Number(receipt.items[0].rejectedQty)).toBe(2);
      expect(receipt.items[0].rejectionReason).toBe('2kg bị dập mép túi hút chân không');
      expect(Number(receipt.items[0].actualUnitPrice)).toBe(282000);
    });
  });

  describe('5. BẰNG CHỨNG XÁC MINH CỐT TỬ: Ingredient.currentStock TUYỆT ĐỐI KHÔNG BỊ THAY ĐỔI', () => {
    it('Xác minh số dư tồn kho của testIngredient1 và testIngredient2 không thay đổi dù chỉ 0.0001 đơn vị', async () => {
      const currentIng1 = await prisma.ingredient.findUnique({
        where: { id: testIngredient1.id },
      });
      const currentIng2 = await prisma.ingredient.findUnique({
        where: { id: testIngredient2.id },
      });

      expect(Number(currentIng1!.currentStock)).toBe(initialStockIng1);
      expect(Number(currentIng2!.currentStock)).toBe(initialStockIng2);
    });
  });
});

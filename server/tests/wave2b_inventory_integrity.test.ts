import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import bcrypt from 'bcryptjs';
import { Prisma } from '@prisma/client';
import { app } from '../src/app.js';
import { prisma } from '../src/lib/prisma.js';
import { generateToken, TokenPayload } from '../src/lib/jwt.js';
import { orderService } from '../src/modules/orders/order.service.js';
import { inventoryService } from '../src/modules/inventory/inventory.service.js';
import { stocktakeService } from '../src/modules/inventory/stocktake.service.js';
import { purchaseOrderService } from '../src/modules/inventory/purchase-order.service.js';
import {
  acquireBranchAdvisoryLock,
  lockBranchInventoryRows,
} from '../src/modules/inventory/inventory-lock.helper.js';

describe('WAVE 2B — Inventory, BOM, Stocktake, Purchase Order & Order Validation Integrity (DEF-INV-01..06, DEF-SEC-06, DEF-OPS-03)', () => {
  let branchQ1: any;
  let tableQ1: any;
  let category: any;
  let supplier: any;

  let mgr1: any;
  let mgr2: any;
  let superAdmin: any;
  let mgr1Payload: TokenPayload;
  let mgr2Payload: TokenPayload;
  let superAdminPayload: TokenPayload;
  let tokenMgr1: string;
  let tokenNullBranchMgr: string;

  let ingBom: any;
  let ingAdj: any;
  let dishAvail: any;
  let dishOutOfStock: any;
  let sessionQ1: any;

  const createdUserIds: string[] = [];
  const createdSessionIds: string[] = [];
  const createdMenuItemIds: string[] = [];
  const createdIngredientIds: string[] = [];
  const createdStocktakeIds: string[] = [];
  const createdPoIds: string[] = [];

  beforeAll(async () => {
    // Physical DB Safety Guard — MUST be restaurant_test_db on port 5432
    const rows = await prisma.$queryRawUnsafe<
      Array<{ current_database: string; current_user: string; inet_server_port: number }>
    >('SELECT current_database(), current_user, inet_server_port()');
    expect(rows[0]?.current_database).toBe('restaurant_test_db');
    expect(rows[0]?.inet_server_port).toBe(5432);

    branchQ1 = await prisma.branch.findFirst({ where: { code: 'HV-Q1' } });
    tableQ1 = await prisma.restaurantTable.findFirst({ where: { branchId: branchQ1.id } });
    category = await prisma.menuCategory.findFirst();
    supplier = await prisma.supplier.findFirst();
    superAdmin = await prisma.user.findFirst({ where: { role: 'SUPER_ADMIN', isActive: true } });

    expect(branchQ1 && tableQ1 && category && superAdmin).toBeTruthy();

    // Clear any leftover active stocktakes on Q1 so tests run cleanly
    await prisma.stocktakeSession.updateMany({
      where: { branchId: branchQ1.id, status: { in: ['DRAFT', 'COUNTING', 'SUBMITTED', 'APPROVED'] } },
      data: { status: 'CANCELLED' },
    });

    const suffix = `${Date.now()}-${Math.floor(Math.random() * 10000)}`;
    const pwdHash = await bcrypt.hash('TestPass@123', 6);

    const makeUser = async (role: any, branchId: string | null, label: string) => {
      const u = await prisma.user.create({
        data: {
          email: `w2b_${label}_${suffix}@huongviet.com`,
          phone: `09${Math.floor(10000000 + Math.random() * 89999999)}`,
          passwordHash: pwdHash,
          fullName: `Wave2B ${label}`,
          role,
          branchId,
          isActive: true,
        },
      });
      createdUserIds.push(u.id);
      return u;
    };

    mgr1 = await makeUser('MANAGER', branchQ1.id, 'mgr1');
    mgr2 = await makeUser('MANAGER', branchQ1.id, 'mgr2');

    mgr1Payload = {
      userId: mgr1.id,
      email: mgr1.email,
      role: mgr1.role,
      fullName: mgr1.fullName,
      branchId: mgr1.branchId,
    };
    mgr2Payload = {
      userId: mgr2.id,
      email: mgr2.email,
      role: mgr2.role,
      fullName: mgr2.fullName,
      branchId: mgr2.branchId,
    };
    superAdminPayload = {
      userId: superAdmin.id,
      email: superAdmin.email,
      role: superAdmin.role,
      fullName: superAdmin.fullName,
      branchId: superAdmin.branchId,
    };

    tokenMgr1 = generateToken(mgr1Payload);
    tokenNullBranchMgr = generateToken({ ...mgr1Payload, branchId: null as any });

    ingBom = await prisma.ingredient.create({
      data: {
        code: `ING-W2B-BOM-${suffix}`,
        name: `Nguyên liệu BOM W2B ${suffix}`,
        unit: 'kg',
        costPrice: new Prisma.Decimal('100000'),
        currentStock: new Prisma.Decimal('0'),
      },
    });
    createdIngredientIds.push(ingBom.id);

    ingAdj = await prisma.ingredient.create({
      data: {
        code: `ING-W2B-ADJ-${suffix}`,
        name: `Nguyên liệu ADJ W2B ${suffix}`,
        unit: 'kg',
        costPrice: new Prisma.Decimal('50000'),
        currentStock: new Prisma.Decimal('0'),
      },
    });
    createdIngredientIds.push(ingAdj.id);

    await prisma.branchInventory.createMany({
      data: [
        {
          branchId: branchQ1.id,
          ingredientId: ingBom.id,
          currentStock: new Prisma.Decimal('10.0000'),
          averageCost: new Prisma.Decimal('100000'),
          lastPurchasePrice: new Prisma.Decimal('100000'),
        },
        {
          branchId: branchQ1.id,
          ingredientId: ingAdj.id,
          currentStock: new Prisma.Decimal('5.0000'),
          averageCost: new Prisma.Decimal('50000'),
          lastPurchasePrice: new Prisma.Decimal('50000'),
        },
      ],
    });

    dishAvail = await prisma.menuItem.create({
      data: {
        code: `DISH-W2B-OK-${suffix}`,
        name: `Phở W2B ${suffix}`,
        basePrice: new Prisma.Decimal('85000'),
        categoryId: category.id,
        status: 'AVAILABLE',
        recipeItems: {
          create: {
            ingredientId: ingBom.id,
            quantityNeeded: new Prisma.Decimal('0.3333'),
          },
        },
      },
    });
    createdMenuItemIds.push(dishAvail.id);

    dishOutOfStock = await prisma.menuItem.create({
      data: {
        code: `DISH-W2B-OOS-${suffix}`,
        name: `Món Hết Hàng W2B ${suffix}`,
        basePrice: new Prisma.Decimal('120000'),
        categoryId: category.id,
        status: 'OUT_OF_STOCK',
      },
    });
    createdMenuItemIds.push(dishOutOfStock.id);

    sessionQ1 = await prisma.serviceSession.create({
      data: {
        branchId: branchQ1.id,
        tableId: tableQ1.id,
        openedById: mgr1.id,
        sessionToken: `tok-w2b-${suffix}`,
        status: 'OPEN',
        guestCount: 2,
      },
    });
    createdSessionIds.push(sessionQ1.id);
  });

  afterAll(async () => {
    if (createdStocktakeIds.length > 0) {
      await prisma.stocktakeSession.deleteMany({ where: { id: { in: createdStocktakeIds } } });
    }
    if (createdPoIds.length > 0) {
      await prisma.purchaseOrder.deleteMany({ where: { id: { in: createdPoIds } } });
    }
    if (createdSessionIds.length > 0) {
      await prisma.serviceSession.deleteMany({ where: { id: { in: createdSessionIds } } });
    }
    if (createdMenuItemIds.length > 0) {
      await prisma.recipeItem.deleteMany({ where: { menuItemId: { in: createdMenuItemIds } } });
      await prisma.menuItem.deleteMany({ where: { id: { in: createdMenuItemIds } } });
    }
    if (createdIngredientIds.length > 0) {
      await prisma.inventoryMovement.deleteMany({ where: { ingredientId: { in: createdIngredientIds } } });
      await prisma.branchInventory.deleteMany({ where: { ingredientId: { in: createdIngredientIds } } });
      await prisma.ingredient.deleteMany({ where: { id: { in: createdIngredientIds } } });
    }
    if (createdUserIds.length > 0) {
      await prisma.user.deleteMany({ where: { id: { in: createdUserIds } } });
    }
  });

  // =========================================================================
  // 1. DEF-INV-01: BOM DEDUCTION ON PENDING -> READY -> SERVED & DECIMAL
  // =========================================================================
  describe('DEF-INV-01 — BOM Deduction Across All Kitchen Paths & Decimal Precision', () => {
    it('INV01-1. Chuyển trực tiếp PENDING -> READY -> SERVED (bỏ qua COOKING) vẫn PHẢI trừ kho BOM đúng 1 lần theo Prisma.Decimal', async () => {
      await prisma.branchInventory.update({
        where: { branchId_ingredientId: { branchId: branchQ1.id, ingredientId: ingBom.id } },
        data: { currentStock: new Prisma.Decimal('10.0000') },
      });

      const order = await orderService.createOrder(
        {
          sessionId: sessionQ1.id,
          createdById: mgr1.id,
          items: [{ menuItemId: dishAvail.id, quantity: 3 }], // 3 * 0.3333 = 0.9999
        },
        mgr1Payload
      );
      const item = ((order as any).orderItems || (order as any).items)[0];

      // Chuyển thẳng PENDING -> READY (không qua COOKING)
      await orderService.updateOrderItemStatus(item.id, 'READY', undefined, mgr1Payload);
      // Rồi chuyển READY -> SERVED
      await orderService.updateOrderItemStatus(item.id, 'SERVED', undefined, mgr1Payload);

      const bi = await prisma.branchInventory.findUnique({
        where: { branchId_ingredientId: { branchId: branchQ1.id, ingredientId: ingBom.id } },
      });
      // 10.0000 - 0.9999 = 9.0001 chính xác tuyệt đối 4 chữ số thập phân
      expect(bi!.currentStock.toString()).toBe('9.0001');

      const movs = await prisma.inventoryMovement.findMany({
        where: { referenceId: `order-item:${item.id}:${ingBom.id}` },
      });
      expect(movs.length).toBe(1);
      expect(movs[0].quantity.toString()).toBe('-0.9999');
    });

    it('INV01-2. Đồng thời chuyển trạng thái cùng 1 OrderItem không gây trừ kho lặp', async () => {
      await prisma.branchInventory.update({
        where: { branchId_ingredientId: { branchId: branchQ1.id, ingredientId: ingBom.id } },
        data: { currentStock: new Prisma.Decimal('10.0000') },
      });

      const order = await orderService.createOrder(
        {
          sessionId: sessionQ1.id,
          createdById: mgr1.id,
          items: [{ menuItemId: dishAvail.id, quantity: 2 }], // 2 * 0.3333 = 0.6666
        },
        mgr1Payload
      );
      const item = ((order as any).orderItems || (order as any).items)[0];

      await Promise.allSettled([
        orderService.updateOrderItemStatus(item.id, 'COOKING', undefined, mgr1Payload),
        orderService.updateOrderItemStatus(item.id, 'READY', undefined, mgr1Payload),
      ]);

      const bi = await prisma.branchInventory.findUnique({
        where: { branchId_ingredientId: { branchId: branchQ1.id, ingredientId: ingBom.id } },
      });
      expect(bi!.currentStock.toString()).toBe('9.3334');

      const movs = await prisma.inventoryMovement.findMany({
        where: { referenceId: `order-item:${item.id}:${ingBom.id}` },
      });
      expect(movs.length).toBe(1);
    });
  });

  // =========================================================================
  // 2. DEF-INV-02: NEGATIVE ADJUSTMENT GUARD, DECIMAL & CONTROLLER FAIL-CLOSED
  // =========================================================================
  describe('DEF-INV-02 — Negative ADJUSTMENT Guard & Decimal Precision', () => {
    it('INV02-1. Từ chối ADJUSTMENT làm âm tồn kho, giữ chính xác Decimal, và chặn Manager branchId=null', async () => {
      await prisma.branchInventory.update({
        where: { branchId_ingredientId: { branchId: branchQ1.id, ingredientId: ingAdj.id } },
        data: { currentStock: new Prisma.Decimal('2.5000') },
      });

      // ADJUSTMENT -3.0 trên tồn 2.5 -> PHẢI bị từ chối!
      await expect(
        inventoryService.addStockMovement({
          ingredientId: ingAdj.id,
          branchId: branchQ1.id,
          type: 'ADJUSTMENT',
          quantity: '-3.0000',
          reason: 'Kiểm thử âm kho',
          createdById: mgr1.id,
        })
      ).rejects.toThrow(/âm|vượt quá|không đủ/i);

      // Tồn kho vẫn 2.5000
      const biBefore = await prisma.branchInventory.findUnique({
        where: { branchId_ingredientId: { branchId: branchQ1.id, ingredientId: ingAdj.id } },
      });
      expect(biBefore!.currentStock.toString()).toBe('2.5');

      // Decimal precision: 2.5000 - 0.3001 = 2.1999 (không bị float drift)
      await inventoryService.addStockMovement({
        ingredientId: ingAdj.id,
        branchId: branchQ1.id,
        type: 'ADJUSTMENT',
        quantity: '-0.3001',
        reason: 'Điều chỉnh thập phân chính xác',
        createdById: mgr1.id,
      });

      const biAfter = await prisma.branchInventory.findUnique({
        where: { branchId_ingredientId: { branchId: branchQ1.id, ingredientId: ingAdj.id } },
      });
      expect(biAfter!.currentStock.toString()).toBe('2.1999');

      // Controller fail-closed khi Manager có branchId=null
      const resNullBranch = await request(app)
        .post('/api/v1/inventory/movements')
        .set('Authorization', `Bearer ${tokenNullBranchMgr}`)
        .send({
          ingredientId: ingAdj.id,
          branchId: branchQ1.id,
          type: 'IMPORT',
          quantity: 1,
        });
      expect(resNullBranch.status).toBe(403);
    });
  });

  // =========================================================================
  // 3. DEF-INV-03: STOCKTAKE INTEGRITY (APPROVED CONFLICT, FRESH SNAPSHOT, TOTALS)
  // =========================================================================
  describe('DEF-INV-03 — Stocktake Session Integrity & Snapshot Freshness', () => {
    it('INV03-1. Chặn tạo phiên mới khi có phiên APPROVED; startCounting & updateItems cập nhật snapshot + tổng variance chính xác', async () => {
      await prisma.branchInventory.update({
        where: { branchId_ingredientId: { branchId: branchQ1.id, ingredientId: ingAdj.id } },
        data: { currentStock: new Prisma.Decimal('10.0000') },
      });

      const stk1 = await stocktakeService.createStocktakeSession(
        {
          branchId: branchQ1.id,
          ingredientIds: [ingAdj.id],
          notes: 'Wave 2B Stocktake Test',
          createIdempotencyKey: `W2B-STK1-${Date.now()}`,
        },
        mgr1Payload
      );
      createdStocktakeIds.push(stk1.id);

      // Kho thay đổi sau khi tạo DRAFT nhưng TRƯỚC khi bấm startCounting (10 -> 15)
      await prisma.branchInventory.update({
        where: { branchId_ingredientId: { branchId: branchQ1.id, ingredientId: ingAdj.id } },
        data: { currentStock: new Prisma.Decimal('15.0000') },
      });

      // startCounting phải refresh snapshot = 15 và cập nhật totalVarianceQty = 0 - 15 = -15
      const started = await stocktakeService.startCounting(stk1.id, mgr1Payload);
      expect(started.items[0].systemQtySnapshot.toString()).toBe('15');
      expect(started.totalVarianceQty.toString()).toBe('-15');

      // Nhập actualQty = 12 -> variance = -3
      await stocktakeService.updateStocktakeItems(
        stk1.id,
        { items: [{ ingredientId: ingAdj.id, actualQty: '12.0000' }] },
        mgr1Payload
      );

      // Submit & Approve (Four-Eyes: mgr2 duyệt)
      await stocktakeService.updateStatus(stk1.id, 'SUBMIT', {}, mgr1Payload);
      await stocktakeService.updateStatus(stk1.id, 'APPROVE', {}, mgr2Payload);

      // Khi stk1 đang ở APPROVED, KHÔNG được phép tạo phiên mới trên cùng chi nhánh!
      await expect(
        stocktakeService.createStocktakeSession(
          {
            branchId: branchQ1.id,
            ingredientIds: [ingAdj.id],
            createIdempotencyKey: `W2B-STK2-${Date.now()}`,
          },
          mgr1Payload
        )
      ).rejects.toThrow(/chưa hoàn tất|đang có một phiên kiểm kê|APPROVED/i);

      // Post bởi người thứ 3 (superAdmin) -> kiểm tra balanceBefore + diff === balanceAfter
      const posted = await stocktakeService.updateStatus(
        stk1.id,
        'POST',
        { idempotencyKey: `W2B-POST-${Date.now()}` },
        superAdminPayload
      );
      expect(posted.status).toBe('POSTED');

      const mov = await prisma.inventoryMovement.findFirst({
        where: { referenceType: 'STOCKTAKE', referenceId: stk1.id, ingredientId: ingAdj.id },
      });
      expect(mov).toBeTruthy();
      expect(mov!.balanceBefore!.toString()).toBe('15');
      expect(mov!.quantity.toString()).toBe('-3');
      expect(mov!.balanceAfter.toString()).toBe('12');
    });
  });

  // =========================================================================
  // 4. DEF-INV-04 & DEF-SEC-06: PO DUPLICATE ITEM, OVER-RECEIVE & FOUR-EYES
  // =========================================================================
  describe('DEF-INV-04 & DEF-SEC-06 — Purchase Order Duplicate Guard, Over-Receive & Four-Eyes', () => {
    it('INV04-1 & SEC06-1. Chặn trùng ingredientId khi tạo PO, chặn tự phê duyệt (kể cả SUPER_ADMIN), chặn trùng purchaseOrderItemId để over-receive', async () => {
      // 1. Chặn duplicate ingredientId khi tạo PO
      await expect(
        purchaseOrderService.createPurchaseOrder(
          {
            branchId: branchQ1.id,
            supplierId: supplier?.id,
            supplierName: supplier?.name || 'NCC Test',
            items: [
              { ingredientId: ingAdj.id, expectedQty: 5, unitPrice: 50000 },
              { ingredientId: ingAdj.id, expectedQty: 5, unitPrice: 50000 },
            ],
          },
          superAdminPayload
        )
      ).rejects.toThrow(/trùng lặp|duplicate/i);

      // 2. Tạo PO hợp lệ bởi SUPER_ADMIN -> SUPER_ADMIN KHÔNG được tự duyệt (DEF-SEC-06)!
      const po = await purchaseOrderService.createPurchaseOrder(
        {
          branchId: branchQ1.id,
          supplierId: supplier?.id,
          supplierName: supplier?.name || 'NCC Test',
          items: [{ ingredientId: ingAdj.id, expectedQty: 10, unitPrice: 50000 }],
        },
        superAdminPayload
      );
      createdPoIds.push(po.id);

      await expect(
        purchaseOrderService.updatePurchaseOrderStatus(po.id, 'APPROVE', superAdminPayload)
      ).rejects.toThrow(/4 mắt|tự phê duyệt/i);

      // 3. Manager khác (mgr1) phê duyệt -> thành công
      const approved = await purchaseOrderService.updatePurchaseOrderStatus(po.id, 'APPROVE', mgr1Payload);
      expect(approved.status).toBe('APPROVED');

      // 4. Chặn duplicate purchaseOrderItemId trong cùng 1 batch nhận hàng (chống over-receive 6+6 > 10!)
      const poItemId = po.items[0].id;
      await expect(
        purchaseOrderService.receivePurchaseOrderItems(
          po.id,
          {
            items: [
              { purchaseOrderItemId: poItemId, receivedQty: 6 },
              { purchaseOrderItemId: poItemId, receivedQty: 6 },
            ],
          },
          mgr2Payload
        )
      ).rejects.toThrow(/trùng lặp|duplicate/i);

      // 5. Chặn đơn giá thực nhận âm (chống làm hỏng Moving Average Cost)
      await expect(
        purchaseOrderService.receivePurchaseOrderItems(
          po.id,
          {
            items: [{ purchaseOrderItemId: poItemId, receivedQty: 5, actualUnitPrice: -1000 }],
          },
          mgr2Payload
        )
      ).rejects.toThrow(/đơn giá|âm/i);
    });
  });

  // =========================================================================
  // 5. DEF-INV-05: INVENTORY LOCK HELPER FAIL-FAST IN PERSISTENT DB MODE
  // =========================================================================
  describe('DEF-INV-05 — Inventory Lock Helper Fail-Fast (No Silent Fallback)', () => {
    it('INV05-1. acquireBranchAdvisoryLock và lockBranchInventoryRows PHẢI throw lỗi (fail-fast) khi raw lock thất bại trong Persistent DB mode', async () => {
      const brokenTx: any = {
        $executeRaw: async () => {
          throw new Error('Simulated pg_advisory_xact_lock failure');
        },
        $queryRaw: async () => {
          throw new Error('Simulated SELECT FOR UPDATE failure');
        },
        branchInventory: {
          findMany: async () => [],
        },
      };

      await expect(acquireBranchAdvisoryLock(brokenTx, branchQ1.id)).rejects.toThrow(
        /advisory_xact_lock|Simulated/i
      );
      await expect(lockBranchInventoryRows(brokenTx, branchQ1.id, [ingBom.id])).rejects.toThrow(
        /FOR UPDATE|Simulated/i
      );
    });
  });

  // =========================================================================
  // 6. DEF-INV-06 & DEF-OPS-03: POST /ORDERS QUANTITY & AVAILABILITY GUARD
  // =========================================================================
  describe('DEF-INV-06 & DEF-OPS-03 — Order Creation Input & Availability Validation', () => {
    it('INV06-1. Từ chối quantity <= 0, số thập phân, vượt ngưỡng và từ chối gọi món OUT_OF_STOCK', async () => {
      const resNeg = await request(app)
        .post('/api/v1/orders')
        .set('Authorization', `Bearer ${tokenMgr1}`)
        .send({ sessionId: sessionQ1.id, items: [{ menuItemId: dishAvail.id, quantity: -2 }] });
      expect(resNeg.status).toBe(400);

      const resZero = await request(app)
        .post('/api/v1/orders')
        .set('Authorization', `Bearer ${tokenMgr1}`)
        .send({ sessionId: sessionQ1.id, items: [{ menuItemId: dishAvail.id, quantity: 0 }] });
      expect(resZero.status).toBe(400);

      const resFloat = await request(app)
        .post('/api/v1/orders')
        .set('Authorization', `Bearer ${tokenMgr1}`)
        .send({ sessionId: sessionQ1.id, items: [{ menuItemId: dishAvail.id, quantity: 1.5 }] });
      expect(resFloat.status).toBe(400);

      const resOos = await request(app)
        .post('/api/v1/orders')
        .set('Authorization', `Bearer ${tokenMgr1}`)
        .send({ sessionId: sessionQ1.id, items: [{ menuItemId: dishOutOfStock.id, quantity: 1 }] });
      expect(resOos.status).toBe(400);
    });
  });
});

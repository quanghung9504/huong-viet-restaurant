import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { prisma } from '../src/lib/prisma.js';
import { TokenPayload } from '../src/lib/jwt.js';
import { Prisma } from '@prisma/client';
import { orderService } from '../src/modules/orders/order.service.js';
import { purchaseOrderService } from '../src/modules/inventory/purchase-order.service.js';
import { stocktakeService } from '../src/modules/inventory/stocktake.service.js';

describe('FINAL INVENTORY ACCEPTANCE: Branch Inventory E2E Test Suite', () => {
  let branchQ1: any;
  let branchQ3: any;

  let ingredientA: any;
  let ingredientB: any;
  let ingredientBOM: any;

  let menuItemBOM: any;
  let supplier: any;

  let superAdminUser: any;
  let managerQ1User: any;
  let managerQ1User2: any;
  let inventoryMgrUser: any;
  let staffQ1User: any;
  let managerQ3User: any;

  let superAdminPayload: TokenPayload;
  let managerQ1Payload: TokenPayload;
  let managerQ1Payload2: TokenPayload;
  let inventoryMgrPayload: TokenPayload;
  let managerQ3Payload: TokenPayload;

  beforeAll(async () => {
    // 1. NGHIÊM NGẶT: Xác minh cơ sở dữ liệu kết nối bắt buộc là restaurant_test_db
    const dbCheck: any = await prisma.$queryRaw`SELECT current_database();`;
    expect(dbCheck).toBeDefined();
    expect(dbCheck[0].current_database).toBe('restaurant_test_db');

    // 2. Chi nhánh thực tế
    branchQ1 = await prisma.branch.findFirst({ where: { code: 'HV-Q1' } });
    branchQ3 = await prisma.branch.findFirst({ where: { code: 'HV-Q3' } });
    expect(branchQ1).toBeDefined();
    expect(branchQ3).toBeDefined();

    // 3. Dọn dẹp phiên kiểm kê dở dang trên branchQ1 và branchQ3 để tránh freeze còn sót
    await prisma.stocktakeSession.updateMany({
      where: {
        branchId: { in: [branchQ1.id, branchQ3.id] },
        status: { in: ['DRAFT', 'COUNTING', 'SUBMITTED', 'APPROVED'] },
      },
      data: { status: 'CANCELLED' },
    });

    // 4. Chuẩn bị người dùng kiểm thử
    superAdminUser = await prisma.user.upsert({
      where: { email: 'e2e_superadmin@huongviet.com' },
      update: { role: 'SUPER_ADMIN', branchId: null },
      create: {
        email: 'e2e_superadmin@huongviet.com',
        fullName: 'Super Admin E2E',
        passwordHash: 'dummyhash',
        role: 'SUPER_ADMIN',
        branchId: null,
      },
    });

    managerQ1User = await prisma.user.upsert({
      where: { email: 'e2e_mgr_q1_1@huongviet.com' },
      update: { role: 'MANAGER', branchId: branchQ1.id },
      create: {
        email: 'e2e_mgr_q1_1@huongviet.com',
        fullName: 'Manager Q1 #1',
        passwordHash: 'dummyhash',
        role: 'MANAGER',
        branchId: branchQ1.id,
      },
    });

    managerQ1User2 = await prisma.user.upsert({
      where: { email: 'e2e_mgr_q1_2@huongviet.com' },
      update: { role: 'MANAGER', branchId: branchQ1.id },
      create: {
        email: 'e2e_mgr_q1_2@huongviet.com',
        fullName: 'Manager Q1 #2',
        passwordHash: 'dummyhash',
        role: 'MANAGER',
        branchId: branchQ1.id,
      },
    });

    inventoryMgrUser = await prisma.user.upsert({
      where: { email: 'e2e_inv_mgr@huongviet.com' },
      update: { role: 'INVENTORY_MANAGER', branchId: null },
      create: {
        email: 'e2e_inv_mgr@huongviet.com',
        fullName: 'Inventory Manager E2E',
        passwordHash: 'dummyhash',
        role: 'INVENTORY_MANAGER',
        branchId: null,
      },
    });

    staffQ1User = await prisma.user.upsert({
      where: { email: 'e2e_staff_q1@huongviet.com' },
      update: { role: 'WAITER', branchId: branchQ1.id },
      create: {
        email: 'e2e_staff_q1@huongviet.com',
        fullName: 'Staff Q1 E2E',
        passwordHash: 'dummyhash',
        role: 'WAITER',
        branchId: branchQ1.id,
      },
    });

    managerQ3User = await prisma.user.upsert({
      where: { email: 'e2e_mgr_q3@huongviet.com' },
      update: { role: 'MANAGER', branchId: branchQ3.id },
      create: {
        email: 'e2e_mgr_q3@huongviet.com',
        fullName: 'Manager Q3 E2E',
        passwordHash: 'dummyhash',
        role: 'MANAGER',
        branchId: branchQ3.id,
      },
    });

    superAdminPayload = {
      userId: superAdminUser.id,
      email: superAdminUser.email,
      role: superAdminUser.role,
      fullName: superAdminUser.fullName,
      branchId: superAdminUser.branchId,
    };

    managerQ1Payload = {
      userId: managerQ1User.id,
      email: managerQ1User.email,
      role: managerQ1User.role,
      fullName: managerQ1User.fullName,
      branchId: managerQ1User.branchId,
    };

    managerQ1Payload2 = {
      userId: managerQ1User2.id,
      email: managerQ1User2.email,
      role: managerQ1User2.role,
      fullName: managerQ1User2.fullName,
      branchId: managerQ1User2.branchId,
    };

    inventoryMgrPayload = {
      userId: inventoryMgrUser.id,
      email: inventoryMgrUser.email,
      role: inventoryMgrUser.role,
      fullName: inventoryMgrUser.fullName,
      branchId: inventoryMgrUser.branchId,
    };

    managerQ3Payload = {
      userId: managerQ3User.id,
      email: managerQ3User.email,
      role: managerQ3User.role,
      fullName: managerQ3User.fullName,
      branchId: managerQ3User.branchId,
    };

    // 5. Chuẩn bị nhà cung cấp
    supplier = await prisma.supplier.findFirst();
    if (!supplier) {
      supplier = await prisma.supplier.create({
        data: {
          name: 'NCC Nguyên Liệu E2E',
          contactPerson: 'Trần Văn Cung',
          phone: '0909888999',
          isActive: true,
        },
      });
    }

    // 6. Chuẩn bị nguyên liệu kiểm thử
    ingredientA = await prisma.ingredient.upsert({
      where: { code: 'ING-E2E-A' },
      update: {
        name: 'Bò Mỹ E2E',
        unit: 'kg',
        costPrice: 200000,
        currentStock: 100.0,
      },
      create: {
        code: 'ING-E2E-A',
        name: 'Bò Mỹ E2E',
        unit: 'kg',
        costPrice: 200000,
        currentStock: 100.0,
      },
    });

    ingredientB = await prisma.ingredient.upsert({
      where: { code: 'ING-E2E-B' },
      update: {
        name: 'Hải Sản E2E',
        unit: 'kg',
        costPrice: 300000,
        currentStock: 50.0,
      },
      create: {
        code: 'ING-E2E-B',
        name: 'Hải Sản E2E',
        unit: 'kg',
        costPrice: 300000,
        currentStock: 50.0,
      },
    });

    ingredientBOM = await prisma.ingredient.upsert({
      where: { code: 'ING-E2E-BOM' },
      update: {
        name: 'Gà Đồi Tiên Yên E2E',
        unit: 'kg',
        costPrice: 150000,
        currentStock: 50.0,
      },
      create: {
        code: 'ING-E2E-BOM',
        name: 'Gà Đồi Tiên Yên E2E',
        unit: 'kg',
        costPrice: 150000,
        currentStock: 50.0,
      },
    });

    // 7. Tạo danh mục và MenuItem kèm Recipe
    let category = await prisma.menuCategory.findFirst();
    if (!category) {
      category = await prisma.menuCategory.create({
        data: { name: 'Món E2E', slug: 'mon-e2e' },
      });
    }

    menuItemBOM = await prisma.menuItem.upsert({
      where: { code: 'DISH-E2E-BOM' },
      update: {
        name: 'Gà Đồi Hấp Lá Chanh E2E',
        basePrice: 280000,
        categoryId: category.id,
      },
      create: {
        code: 'DISH-E2E-BOM',
        name: 'Gà Đồi Hấp Lá Chanh E2E',
        basePrice: 280000,
        categoryId: category.id,
      },
    });

    await prisma.recipeItem.deleteMany({
      where: { menuItemId: menuItemBOM.id },
    });

    await prisma.recipeItem.create({
      data: {
        menuItemId: menuItemBOM.id,
        ingredientId: ingredientBOM.id,
        quantityNeeded: 1.5, // 1 đĩa món cần 1.5 kg gà
      },
    });
  });

  // =========================================================================
  // TEST SCENARIO 1: BranchInventory Data Integrity & Decimal Precision (14, 4)
  // =========================================================================
  describe('Scenario 1: BranchInventory Data Integrity & Decimal Precision (14, 4)', () => {
    it('should store and preserve scale 4 precision without floating-point drift', async () => {
      const bInv = await prisma.branchInventory.upsert({
        where: {
          branchId_ingredientId: {
            branchId: branchQ1.id,
            ingredientId: ingredientA.id,
          },
        },
        update: {
          currentStock: new Prisma.Decimal('12.3456'),
          minStockAlert: new Prisma.Decimal('5.0000'),
          averageCost: new Prisma.Decimal('195000.50'),
          lastPurchasePrice: new Prisma.Decimal('200000.00'),
        },
        create: {
          branchId: branchQ1.id,
          ingredientId: ingredientA.id,
          currentStock: new Prisma.Decimal('12.3456'),
          minStockAlert: new Prisma.Decimal('5.0000'),
          averageCost: new Prisma.Decimal('195000.50'),
          lastPurchasePrice: new Prisma.Decimal('200000.00'),
        },
      });

      expect(bInv.currentStock.toString()).toBe('12.3456');
      expect(bInv.averageCost.toString()).toBe('195000.5');

      const rawRows: any = await prisma.$queryRaw`
        SELECT "currentStock"::text as stock_text, "averageCost"::text as cost_text
        FROM "BranchInventory"
        WHERE "branchId" = ${branchQ1.id} AND "ingredientId" = ${ingredientA.id};
      `;
      expect(rawRows[0].stock_text).toBe('12.3456');
    });

    it('should enforce unique constraint (branchId, ingredientId)', async () => {
      // Vì row đã tồn tại sau upsert ở test trên, create cùng cặp (branchId, ingredientId) phải thất bại (P2002)
      await expect(
        prisma.branchInventory.create({
          data: {
            branchId: branchQ1.id,
            ingredientId: ingredientA.id,
            currentStock: new Prisma.Decimal('10.0000'),
          },
        })
      ).rejects.toThrow();
    });
  });

  // =========================================================================
  // TEST SCENARIO 2: Multi-Branch KDS BOM Deduction Isolation
  // =========================================================================
  describe('Scenario 2: Multi-Branch KDS BOM Deduction Isolation', () => {
    it('should deduct BOM ingredients strictly from the active branch and leave other branches untouched', async () => {
      // 1. Thiết lập tồn kho chi nhánh:
      // HV-Q1: 10.0000 kg gà
      // HV-Q3: 2.0000 kg gà
      await prisma.branchInventory.upsert({
        where: {
          branchId_ingredientId: {
            branchId: branchQ1.id,
            ingredientId: ingredientBOM.id,
          },
        },
        update: { currentStock: new Prisma.Decimal('10.0000'), averageCost: 150000 },
        create: {
          branchId: branchQ1.id,
          ingredientId: ingredientBOM.id,
          currentStock: new Prisma.Decimal('10.0000'),
          averageCost: 150000,
        },
      });

      await prisma.branchInventory.upsert({
        where: {
          branchId_ingredientId: {
            branchId: branchQ3.id,
            ingredientId: ingredientBOM.id,
          },
        },
        update: { currentStock: new Prisma.Decimal('2.0000'), averageCost: 150000 },
        create: {
          branchId: branchQ3.id,
          ingredientId: ingredientBOM.id,
          currentStock: new Prisma.Decimal('2.0000'),
          averageCost: 150000,
        },
      });

      // Tồn kho di sản Ingredient.currentStock = 50.0000 kg
      await prisma.ingredient.update({
        where: { id: ingredientBOM.id },
        data: { currentStock: new Prisma.Decimal('50.0000') },
      });

      // 2. Lấy hoặc tạo Bàn tại chi nhánh HV-Q1
      let tableQ1 = await prisma.restaurantTable.findFirst({ where: { branchId: branchQ1.id } });
      if (!tableQ1) {
        let areaQ1 = await prisma.area.findFirst({ where: { branchId: branchQ1.id } });
        if (!areaQ1) {
          areaQ1 = await prisma.area.create({ data: { branchId: branchQ1.id, name: 'Khu A Q1' } });
        }
        tableQ1 = await prisma.restaurantTable.create({
          data: { branchId: branchQ1.id, areaId: areaQ1.id, code: 'E2E-T1', capacity: 4 },
        });
      }

      const sessionQ1 = await prisma.serviceSession.create({
        data: {
          branchId: branchQ1.id,
          tableId: tableQ1.id,
          openedById: managerQ1User.id,
          status: 'OPEN',
          sessionToken: `token-e2e-q1-${Date.now()}`,
          guestCount: 2,
        },
      });

      // Tạo Order qua orderService
      const orderQ1 = await orderService.createOrder({
        sessionId: sessionQ1.id,
        createdById: managerQ1User.id,
        items: [
          {
            menuItemId: menuItemBOM.id,
            quantity: 2, // 2 món * 1.5kg = 3.0000 kg
          },
        ],
      });

      const orderItems = (orderQ1 as any).orderItems || (orderQ1 as any).items || [];
      expect(orderItems.length).toBeGreaterThan(0);
      const testOrderItem = orderItems[0];

      // 3. KDS chuyển trạng thái món sang COOKING (kích hoạt trừ kho BOM)
      const updatedItem = await orderService.updateOrderItemStatus(testOrderItem.id, 'COOKING');
      expect(updatedItem.status).toBe('COOKING');

      // 4. Kiểm tra tồn kho sau khi chế biến:
      // - HV-Q1 phải bị trừ chính xác 3.0000 kg: 10.0000 - 3.0000 = 7.0000 kg
      const stockQ1After = await prisma.branchInventory.findUnique({
        where: {
          branchId_ingredientId: {
            branchId: branchQ1.id,
            ingredientId: ingredientBOM.id,
          },
        },
      });
      expect(Number(stockQ1After?.currentStock)).toBe(7.0000);

      // - HV-Q3 KHÔNG HỀ BỊ ẢNH HƯỞNG: Vẫn còn nguyên vẹn 2.0000 kg!
      const stockQ3After = await prisma.branchInventory.findUnique({
        where: {
          branchId_ingredientId: {
            branchId: branchQ3.id,
            ingredientId: ingredientBOM.id,
          },
        },
      });
      expect(Number(stockQ3After?.currentStock)).toBe(2.0000);

      // - Tồn kho di sản Ingredient.currentStock KHÔNG BỊ TRỪ: Vẫn còn nguyên 50.0000 kg
      const legacyIng = await prisma.ingredient.findUnique({
        where: { id: ingredientBOM.id },
      });
      expect(Number(legacyIng?.currentStock)).toBe(50.0000);

      // 5. Kiểm tra sổ nhật ký tồn kho InventoryMovement
      const movement = await prisma.inventoryMovement.findFirst({
        where: {
          referenceId: `order-item:${testOrderItem.id}:${ingredientBOM.id}`,
        },
      });
      expect(movement).toBeDefined();
      expect(movement?.branchId).toBe(branchQ1.id);
      expect(movement?.type).toBe('EXPORT_RECIPE');
      expect(Number(movement?.quantity)).toBe(-3.0000);
      expect(Number(movement?.balanceBefore)).toBe(10.0000);
      expect(Number(movement?.balanceAfter)).toBe(7.0000);
    });
  });

  // =========================================================================
  // TEST SCENARIO 3: Insufficient Stock & Zero Cross-Branch Borrowing
  // =========================================================================
  describe('Scenario 3: Insufficient Stock & Cross-Branch Borrowing Prevention', () => {
    it('should reject cooking on branch with insufficient stock without borrowing from another branch', async () => {
      // HV-Q3 hiện chỉ có 2.0000 kg.
      // Tạo đơn hàng tại HV-Q3 đặt 2 đĩa món (cần 2 * 1.5kg = 3.0000 kg gà).
      let tableQ3 = await prisma.restaurantTable.findFirst({ where: { branchId: branchQ3.id } });
      if (!tableQ3) {
        let areaQ3 = await prisma.area.findFirst({ where: { branchId: branchQ3.id } });
        if (!areaQ3) {
          areaQ3 = await prisma.area.create({ data: { branchId: branchQ3.id, name: 'Khu A Q3' } });
        }
        tableQ3 = await prisma.restaurantTable.create({
          data: { branchId: branchQ3.id, areaId: areaQ3.id, code: 'E2E-T3', capacity: 4 },
        });
      }

      const sessionQ3 = await prisma.serviceSession.create({
        data: {
          branchId: branchQ3.id,
          tableId: tableQ3.id,
          openedById: managerQ3User.id,
          status: 'OPEN',
          sessionToken: `token-e2e-q3-${Date.now()}`,
          guestCount: 2,
        },
      });

      const orderQ3 = await orderService.createOrder({
        sessionId: sessionQ3.id,
        createdById: managerQ3User.id,
        items: [{ menuItemId: menuItemBOM.id, quantity: 2 }],
      });

      const orderItemsQ3 = (orderQ3 as any).orderItems || (orderQ3 as any).items || [];
      const testOrderItemQ3 = orderItemsQ3[0];

      // Cố gắng kích hoạt nấu món trên HV-Q3 -> Phải bị từ chối vì thiếu nguyên liệu!
      await expect(
        orderService.updateOrderItemStatus(testOrderItemQ3.id, 'COOKING')
      ).rejects.toThrow(/không đủ để chế biến/i);

      // Xác minh số lượng kho không bị trừ âm và không bị vay mượn từ HV-Q1:
      const stockQ3 = await prisma.branchInventory.findUnique({
        where: {
          branchId_ingredientId: {
            branchId: branchQ3.id,
            ingredientId: ingredientBOM.id,
          },
        },
      });
      expect(Number(stockQ3?.currentStock)).toBe(2.0000); // Vẫn giữ nguyên 2.0000 kg

      const stockQ1 = await prisma.branchInventory.findUnique({
        where: {
          branchId_ingredientId: {
            branchId: branchQ1.id,
            ingredientId: ingredientBOM.id,
          },
        },
      });
      expect(Number(stockQ1?.currentStock)).toBe(7.0000); // HV-Q1 vẫn còn nguyên 7.0000 kg
    });
  });

  // =========================================================================
  // TEST SCENARIO 4: Purchase Order Multi-Batch Atomic Receiving & Moving Average Cost (MAC)
  // =========================================================================
  describe('Scenario 4: Purchase Order Multi-Batch Atomic Receiving & Moving Average Cost', () => {
    let createdPO: any;

    beforeAll(async () => {
      // Khởi tạo tồn kho ban đầu của HV-Q1:
      // ING-E2E-A: 10 kg @ 180,000 VND
      // ING-E2E-B: 5 kg @ 250,000 VND
      await prisma.branchInventory.upsert({
        where: {
          branchId_ingredientId: {
            branchId: branchQ1.id,
            ingredientId: ingredientA.id,
          },
        },
        update: {
          currentStock: new Prisma.Decimal('10.0000'),
          averageCost: new Prisma.Decimal('180000.00'),
          lastPurchasePrice: new Prisma.Decimal('180000.00'),
        },
        create: {
          branchId: branchQ1.id,
          ingredientId: ingredientA.id,
          currentStock: new Prisma.Decimal('10.0000'),
          averageCost: new Prisma.Decimal('180000.00'),
          lastPurchasePrice: new Prisma.Decimal('180000.00'),
        },
      });

      await prisma.branchInventory.upsert({
        where: {
          branchId_ingredientId: {
            branchId: branchQ1.id,
            ingredientId: ingredientB.id,
          },
        },
        update: {
          currentStock: new Prisma.Decimal('5.0000'),
          averageCost: new Prisma.Decimal('250000.00'),
          lastPurchasePrice: new Prisma.Decimal('250000.00'),
        },
        create: {
          branchId: branchQ1.id,
          ingredientId: ingredientB.id,
          currentStock: new Prisma.Decimal('5.0000'),
          averageCost: new Prisma.Decimal('250000.00'),
          lastPurchasePrice: new Prisma.Decimal('250000.00'),
        },
      });

      // Tạo đơn mua hàng PO với 2 mục:
      // - Item A: 100 kg @ 200,000 VND
      // - Item B: 50 kg @ 300,000 VND
      createdPO = await purchaseOrderService.createPurchaseOrder(
        {
          branchId: branchQ1.id,
          supplierId: supplier.id,
          supplierName: supplier.name,
          expectedDate: new Date().toISOString(),
          notes: 'PO Test E2E Nhập hàng đa đợt',
          items: [
            {
              ingredientId: ingredientA.id,
              expectedQty: 100.0,
              unitPrice: 200000,
            },
            {
              ingredientId: ingredientB.id,
              expectedQty: 50.0,
              unitPrice: 300000,
            },
          ],
        },
        superAdminPayload
      );

      // Phê duyệt PO sang APPROVED bởi người duyệt khác (tuân thủ nguyên tắc 4 mắt DEF-SEC-06)
      await purchaseOrderService.updatePurchaseOrderStatus(createdPO.id, 'APPROVE', managerQ1Payload);
    });

    it('Batch 1: should receive partial quantities, reject defective items without stock increase, and recalculate MAC', async () => {
      const itemA = createdPO.items.find((i: any) => i.ingredientId === ingredientA.id);
      const itemB = createdPO.items.find((i: any) => i.ingredientId === ingredientB.id);

      // Đợt 1:
      // - Item A: giao 60 kg, lỗi 5 kg -> nhận vào kho 55 kg
      // - Item B: giao 20 kg, lỗi 0 kg -> nhận vào kho 20 kg
      const receipt1 = await purchaseOrderService.receivePurchaseOrderItems(
        createdPO.id,
        {
          deliveryNoteNumber: 'PNK-001',
          idempotencyKey: `IDEMP-E2E-BATCH-1-${Date.now()}`,
          items: [
            {
              purchaseOrderItemId: itemA.id,
              receivedQty: 55.0,
              rejectedQty: 5.0,
              rejectionReason: 'Bao bì rách, không đạt vệ sinh',
            },
            {
              purchaseOrderItemId: itemB.id,
              receivedQty: 20.0,
              rejectedQty: 0.0,
            },
          ],
        },
        superAdminPayload
      );

      expect(receipt1).toBeDefined();

      // Kiểm tra trạng thái PO chuyển sang PARTIALLY_RECEIVED
      const poAfterBatch1 = await purchaseOrderService.getPurchaseOrderById(createdPO.id, superAdminPayload);
      expect(poAfterBatch1.status).toBe('PARTIALLY_RECEIVED');

      // Tồn kho Item A: 10 ban đầu + 55 nhận = 65 kg (5 kg lỗi không được vào kho)
      const stockA1 = await prisma.branchInventory.findUnique({
        where: {
          branchId_ingredientId: {
            branchId: branchQ1.id,
            ingredientId: ingredientA.id,
          },
        },
      });
      expect(Number(stockA1?.currentStock)).toBe(65.0);

      // Tính MAC kiểm chứng:
      // (10 * 180000 + 55 * 200000) / (10 + 55) = (1,800,000 + 11,000,000) / 65 = 12,800,000 / 65 = 196923.0769
      expect(Number(stockA1?.averageCost)).toBeCloseTo(196923.0769, 2);

      // Tồn kho Item B: 5 ban đầu + 20 nhận = 25 kg
      const stockB1 = await prisma.branchInventory.findUnique({
        where: {
          branchId_ingredientId: {
            branchId: branchQ1.id,
            ingredientId: ingredientB.id,
          },
        },
      });
      expect(Number(stockB1?.currentStock)).toBe(25.0);
    });

    it('Idempotency: re-sending the same idempotencyKey should return existing receipt without duplicate stock addition', async () => {
      const itemA = createdPO.items.find((i: any) => i.ingredientId === ingredientA.id);
      const testKey = `IDEMP-TEST-REPEAT-${Date.now()}`;

      // Gửi lần 1
      const rec1 = await purchaseOrderService.receivePurchaseOrderItems(
        createdPO.id,
        {
          idempotencyKey: testKey,
          items: [
            {
              purchaseOrderItemId: itemA.id,
              receivedQty: 10.0,
              rejectedQty: 0.0,
            },
          ],
        },
        superAdminPayload
      );

      const stockAfterFirst = await prisma.branchInventory.findUnique({
        where: {
          branchId_ingredientId: {
            branchId: branchQ1.id,
            ingredientId: ingredientA.id,
          },
        },
      });
      const stockFirstVal = Number(stockAfterFirst?.currentStock);

      // Gửi lại lần 2 với cùng idempotencyKey
      const rec2 = await purchaseOrderService.receivePurchaseOrderItems(
        createdPO.id,
        {
          idempotencyKey: testKey,
          items: [
            {
              purchaseOrderItemId: itemA.id,
              receivedQty: 10.0,
              rejectedQty: 0.0,
            },
          ],
        },
        superAdminPayload
      );

      expect(rec2.id).toBe(rec1.id);

      // Tồn kho không được tăng thêm
      const stockAfterSecond = await prisma.branchInventory.findUnique({
        where: {
          branchId_ingredientId: {
            branchId: branchQ1.id,
            ingredientId: ingredientA.id,
          },
        },
      });
      expect(Number(stockAfterSecond?.currentStock)).toBe(stockFirstVal);
    });

    it('Batch 2: should receive remaining items and transition PO status to COMPLETED', async () => {
      const poCurrent = await purchaseOrderService.getPurchaseOrderById(createdPO.id, superAdminPayload);
      const itemA = poCurrent.items.find((i: any) => i.ingredientId === ingredientA.id);
      const itemB = poCurrent.items.find((i: any) => i.ingredientId === ingredientB.id);

      const remainingA = Number(itemA.expectedQty) - Number(itemA.receivedQty);
      const remainingB = Number(itemB.expectedQty) - Number(itemB.receivedQty);

      // Nhận hết số lượng còn lại
      await purchaseOrderService.receivePurchaseOrderItems(
        createdPO.id,
        {
          deliveryNoteNumber: 'PNK-002-FINAL',
          idempotencyKey: `IDEMP-E2E-FINAL-${Date.now()}`,
          items: [
            {
              purchaseOrderItemId: itemA.id,
              receivedQty: remainingA,
              rejectedQty: 0,
            },
            {
              purchaseOrderItemId: itemB.id,
              receivedQty: remainingB,
              rejectedQty: 0,
            },
          ],
        },
        superAdminPayload
      );

      // PO phải hoàn tất COMPLETED
      const finalPO = await purchaseOrderService.getPurchaseOrderById(createdPO.id, superAdminPayload);
      expect(finalPO.status).toBe('COMPLETED');
    });
  });

  // =========================================================================
  // TEST SCENARIO 5: Operational Freeze Enforcement
  // =========================================================================
  describe('Scenario 5: Operational Freeze Enforcement', () => {
    let activeStocktake: any;

    beforeEach(async () => {
      // Dọn dẹp các session active trước mỗi test
      await prisma.stocktakeSession.updateMany({
        where: {
          branchId: { in: [branchQ1.id, branchQ3.id] },
          status: { in: ['DRAFT', 'COUNTING', 'SUBMITTED', 'APPROVED'] },
        },
        data: { status: 'CANCELLED' },
      });
    });

    it('should freeze write-operations on branch while in COUNTING and permit operations on other branches', async () => {
      // 1. Tạo phiên kiểm kê trên HV-Q1
      activeStocktake = await stocktakeService.createStocktakeSession(
        {
          branchId: branchQ1.id,
          notes: 'Phiên kiểm kê E2E Operational Freeze Test',
          createIdempotencyKey: `STK-FRZ-${Date.now()}`,
        },
        superAdminPayload
      );

      // Nhập số đếm để chuyển sang trạng thái COUNTING (kích hoạt Freeze)
      await stocktakeService.updateStocktakeItems(
        activeStocktake.id,
        {
          items: [{ ingredientId: ingredientA.id, actualQty: 50.0 }],
        },
        superAdminPayload
      );

      // 2. Cố gắng nhập kho PO trên chi nhánh HV-Q1 đang bị Freeze -> Phải bị từ chối
      const poOnQ1 = await purchaseOrderService.createPurchaseOrder(
        {
          branchId: branchQ1.id,
          supplierId: supplier.id,
          supplierName: supplier.name,
          items: [{ ingredientId: ingredientA.id, expectedQty: 10, unitPrice: 200000 }],
        },
        superAdminPayload
      );
      await purchaseOrderService.updatePurchaseOrderStatus(poOnQ1.id, 'APPROVE', managerQ1Payload);

      await expect(
        purchaseOrderService.receivePurchaseOrderItems(
          poOnQ1.id,
          {
            items: [{ purchaseOrderItemId: poOnQ1.items[0].id, receivedQty: 10, rejectedQty: 0 }],
          },
          superAdminPayload
        )
      ).rejects.toThrow(/đóng băng|kiểm kê/i);

      // 3. Cố gắng xuất kho nấu món trên HV-Q1 -> Phải bị từ chối do Operational Freeze
      const tableQ1 = await prisma.restaurantTable.findFirst({ where: { branchId: branchQ1.id } });
      const sessionQ1 = await prisma.serviceSession.create({
        data: {
          branchId: branchQ1.id,
          tableId: tableQ1.id,
          openedById: managerQ1User.id,
          status: 'OPEN',
          sessionToken: `token-frz-q1-${Date.now()}`,
          guestCount: 2,
        },
      });

      const orderQ1 = await orderService.createOrder({
        sessionId: sessionQ1.id,
        createdById: managerQ1User.id,
        items: [{ menuItemId: menuItemBOM.id, quantity: 1 }],
      });
      const orderItemIdQ1 = ((orderQ1 as any).orderItems || (orderQ1 as any).items)[0].id;

      await expect(
        orderService.updateOrderItemStatus(orderItemIdQ1, 'COOKING')
      ).rejects.toThrow(/đóng băng|kiểm kê/i);

      // 4. Chi nhánh HV-Q3 KHÔNG bị freeze -> Các thao tác trên HV-Q3 phải diễn ra bình thường!
      const poOnQ3 = await purchaseOrderService.createPurchaseOrder(
        {
          branchId: branchQ3.id,
          supplierId: supplier.id,
          supplierName: supplier.name,
          items: [{ ingredientId: ingredientA.id, expectedQty: 5, unitPrice: 200000 }],
        },
        superAdminPayload
      );
      await purchaseOrderService.updatePurchaseOrderStatus(poOnQ3.id, 'APPROVE', managerQ3Payload);

      const recQ3 = await purchaseOrderService.receivePurchaseOrderItems(
        poOnQ3.id,
        {
          items: [{ purchaseOrderItemId: poOnQ3.items[0].id, receivedQty: 5, rejectedQty: 0 }],
        },
        superAdminPayload
      );
      expect(recQ3).toBeDefined();

      // 5. Giải phóng freeze trên HV-Q1: Hủy bỏ phiên kiểm kê
      await stocktakeService.updateStatus(
        activeStocktake.id,
        'CANCEL',
        {},
        superAdminPayload
      );

      // 6. Sau khi giải phóng freeze, HV-Q1 thực hiện nhập kho thành công
      const recAfterUnfreeze = await purchaseOrderService.receivePurchaseOrderItems(
        poOnQ1.id,
        {
          items: [{ purchaseOrderItemId: poOnQ1.items[0].id, receivedQty: 10, rejectedQty: 0 }],
        },
        superAdminPayload
      );
      expect(recAfterUnfreeze).toBeDefined();
    });
  });

  // =========================================================================
  // TEST SCENARIO 6: Four-Eyes Dual-Level Separation of Duties
  // =========================================================================
  describe('Scenario 6: Four-Eyes Dual-Level Separation of Duties', () => {
    let stkSession: any;

    beforeEach(async () => {
      // Dọn dẹp sạch trước mỗi test
      await prisma.stocktakeSession.updateMany({
        where: {
          branchId: { in: [branchQ1.id, branchQ3.id] },
          status: { in: ['DRAFT', 'COUNTING', 'SUBMITTED', 'APPROVED'] },
        },
        data: { status: 'CANCELLED' },
      });
    });

    it('Level 1: creator/submitter cannot approve their own stocktake', async () => {
      // Manager Q1 #1 tạo và nộp phiên kiểm kê
      stkSession = await stocktakeService.createStocktakeSession(
        {
          branchId: branchQ1.id,
          notes: 'Test Four-Eyes L1',
          createIdempotencyKey: `FOUR-EYES-${Date.now()}`,
        },
        managerQ1Payload
      );

      // Ghi nhận số liệu kiểm kê thực tế (chuyển sang COUNTING)
      await stocktakeService.updateStocktakeItems(
        stkSession.id,
        {
          items: [
            {
              ingredientId: ingredientA.id,
              actualQty: 75.0,
              notes: 'Khớp kiểm đếm',
            },
          ],
        },
        managerQ1Payload
      );

      // Submitter là managerQ1User
      await stocktakeService.updateStatus(stkSession.id, 'SUBMIT', {}, managerQ1Payload);

      // Manager Q1 #1 tự duyệt -> PHẢI BỊ CHẶN (Four-Eyes Level 1)
      await expect(
        stocktakeService.updateStatus(stkSession.id, 'APPROVE', {}, managerQ1Payload)
      ).rejects.toThrow(/tự phê duyệt|Four-Eyes|người nộp/i);
    });

    it('Level 2: approver cannot post/finalize the stocktake to general ledger', async () => {
      stkSession = await stocktakeService.createStocktakeSession(
        {
          branchId: branchQ1.id,
          notes: 'Test Four-Eyes L2',
          createIdempotencyKey: `FOUR-EYES-L2-${Date.now()}`,
        },
        managerQ1Payload
      );

      await stocktakeService.updateStocktakeItems(
        stkSession.id,
        {
          items: [{ ingredientId: ingredientA.id, actualQty: 75.0 }],
        },
        managerQ1Payload
      );

      await stocktakeService.updateStatus(stkSession.id, 'SUBMIT', {}, managerQ1Payload);

      // Manager Q1 #2 (người khác) thực hiện phê duyệt -> THÀNH CÔNG
      const approvedSession = await stocktakeService.updateStatus(
        stkSession.id,
        'APPROVE',
        {},
        managerQ1Payload2
      );
      expect(approvedSession.status).toBe('APPROVED');

      // Manager Q1 #2 (người vừa phê duyệt) cố gắng tự ghi sổ POSTED -> PHẢI BỊ CHẶN!
      await expect(
        stocktakeService.updateStatus(
          stkSession.id,
          'POST',
          { idempotencyKey: `IDEMP-POST-${Date.now()}` },
          managerQ1Payload2
        )
      ).rejects.toThrow(/tự chốt sổ|người đã phê duyệt/i);

      // SuperAdmin hoặc Quản lý khác (người thứ 3 độc lập) thực hiện ghi sổ -> THÀNH CÔNG
      const postedSession = await stocktakeService.updateStatus(
        stkSession.id,
        'POST',
        { idempotencyKey: `IDEMP-POST-SUCCESS-${Date.now()}` },
        superAdminPayload
      );
      expect(postedSession.status).toBe('POSTED');
    });
  });

  // =========================================================================
  // TEST SCENARIO 7: Concurrency & Race Condition Prevention
  // =========================================================================
  describe('Scenario 7: Concurrency & Partial Unique Index Guard', () => {
    beforeEach(async () => {
      await prisma.stocktakeSession.updateMany({
        where: {
          branchId: { in: [branchQ1.id, branchQ3.id] },
          status: { in: ['DRAFT', 'COUNTING', 'SUBMITTED', 'APPROVED'] },
        },
        data: { status: 'CANCELLED' },
      });
    });

    it('should prevent two simultaneous active stocktake sessions on the same branch via partial unique index', async () => {
      const activeStk = await stocktakeService.createStocktakeSession(
        {
          branchId: branchQ1.id,
          notes: 'Active session on Q1',
          createIdempotencyKey: `ACTIVE-Q1-${Date.now()}`,
        },
        superAdminPayload
      );

      // Cố gắng tạo phiên thứ 2 trên cùng chi nhánh khi phiên 1 vẫn đang DRAFT/COUNTING -> Conflict / BadRequest
      await expect(
        stocktakeService.createStocktakeSession(
          {
            branchId: branchQ1.id,
            notes: 'Conflicting session on Q1',
            createIdempotencyKey: `CONFLICT-Q1-${Date.now()}`,
          },
          superAdminPayload
        )
      ).rejects.toThrow(/chưa hoàn tất|đang có một phiên kiểm kê|Conflict/i);

      // Hủy phiên để giải phóng
      await stocktakeService.updateStatus(
        activeStk.id,
        'CANCEL',
        {},
        superAdminPayload
      );
    });
  });
});

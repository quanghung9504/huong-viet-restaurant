import { describe, it, expect, beforeAll } from 'vitest';
import { prisma } from '../src/lib/prisma.js';
import { orderService } from '../src/modules/orders/order.service.js';
import { inventoryService } from '../src/modules/inventory/inventory.service.js';
import { reservationService } from '../src/modules/reservations/reservation.service.js';
import { authService } from '../src/modules/auth/auth.service.js';

describe('PHASE 4: BOM Recipe Inventory Deduction, Order Lifecycle & Concurrency Verification', () => {
  let branchId: string;
  let managerUser: any;
  let testTable: any;
  let testSession: any;
  let testIngredient: any;
  let testMenuItem: any;

  beforeAll(async () => {
    // 1. Lấy hoặc tạo user quản lý
    const loginRes = await authService.login('quanly@huongviet.com', 'Admin@123456');
    managerUser = loginRes.user;

    // 2. Lấy branch
    const branch = await prisma.branch.findFirst({ where: { code: 'HV-Q1' } });
    expect(branch).toBeDefined();
    branchId = branch!.id;

    // 3. Lấy bàn ăn
    testTable = await prisma.restaurantTable.findFirst({
      where: { branchId },
      include: { area: true },
    });
    expect(testTable).toBeDefined();

    // 4. Tạo hoặc lấy nguyên liệu phục vụ test BOM
    testIngredient = await prisma.ingredient.upsert({
      where: { code: 'ING-TEST-BOM-01' },
      update: { currentStock: 50.0 },
      create: {
        code: 'ING-TEST-BOM-01',
        name: 'Nguyên Liệu Test BOM Giai Đoạn 4',
        unit: 'kg',
        currentStock: 50.0,
        minStockAlert: 5.0,
        costPrice: 100000,
      },
    });

    await prisma.branchInventory.upsert({
      where: {
        branchId_ingredientId: {
          branchId,
          ingredientId: testIngredient.id,
        },
      },
      update: { currentStock: 50.0, averageCost: 100000 },
      create: {
        branchId,
        ingredientId: testIngredient.id,
        currentStock: 50.0,
        averageCost: 100000,
        minStockAlert: 5.0,
      },
    });

    // 5. Tạo món ăn kiểm thử có định lượng BOM
    testMenuItem = await prisma.menuItem.upsert({
      where: { code: 'ITEM-TEST-BOM' },
      update: {},
      create: {
        code: 'ITEM-TEST-BOM',
        name: 'Món Bò Kho Tiêu Test BOM',
        basePrice: 150000,
        preparationMinutes: 15,
        categoryId: (await prisma.menuCategory.findFirst())!.id,
      },
    });

    // 6. Gán RecipeItem: 1 suất món cần 0.5 kg nguyên liệu
    await prisma.recipeItem.upsert({
      where: {
        menuItemId_ingredientId: {
          menuItemId: testMenuItem.id,
          ingredientId: testIngredient.id,
        },
      },
      update: { quantityNeeded: 0.5 },
      create: {
        menuItemId: testMenuItem.id,
        ingredientId: testIngredient.id,
        quantityNeeded: 0.5,
      },
    });

    // 7. Tạo ServiceSession để đặt món
    testSession = await prisma.serviceSession.create({
      data: {
        branchId,
        tableId: testTable.id,
        openedById: managerUser.id,
        sessionToken: `token-test-bom-${Date.now()}`,
        status: 'OPEN',
        guestCount: 2,
      },
    });
  });

  describe('1. Trừ kho tự động theo BOM (RecipeItem) khi vào bếp (COOKING)', () => {
    it('Món ăn có BOM khi chuyển sang COOKING phải trừ tồn kho chính xác và sinh InventoryMovement', async () => {
      // Tồn kho ban đầu tại chi nhánh
      const beforeBI = await prisma.branchInventory.findUnique({
        where: { branchId_ingredientId: { branchId, ingredientId: testIngredient.id } },
      });
      const initialStock = Number(beforeBI!.currentStock);

      // Tạo đơn hàng gồm 2 suất món testMenuItem (cần 2 * 0.5 = 1.0 kg nguyên liệu)
      const order = await orderService.createOrder({
        sessionId: testSession.id,
        createdById: managerUser.id,
        notes: 'Đơn test trừ kho BOM',
        items: [
          {
            menuItemId: testMenuItem.id,
            quantity: 2,
            notes: 'Test BOM Item',
          },
        ],
      });

      expect(order).toBeDefined();
      const items = (order as any).orderItems || (order as any).items || [];
      expect(items.length).toBeGreaterThan(0);
      const testOrderItem = items[0];

      // Chuyển món sang COOKING (Bếp bắt đầu chế biến)
      const cookingItem = await orderService.updateOrderItemStatus(testOrderItem.id, 'COOKING');
      expect(cookingItem.status).toBe('COOKING');

      // Kiểm tra tồn kho sau khi trừ: phải giảm đúng 1.0 kg (2 * 0.5)
      const afterBI = await prisma.branchInventory.findUnique({
        where: { branchId_ingredientId: { branchId, ingredientId: testIngredient.id } },
      });
      expect(Number(afterBI!.currentStock)).toBeCloseTo(initialStock - 1.0, 4);

      // Kiểm tra InventoryMovement được sinh ra
      const expectedRefKey = `order-item:${testOrderItem.id}:${testIngredient.id}`;
      const movement = await prisma.inventoryMovement.findFirst({
        where: { referenceId: expectedRefKey },
      });
      expect(movement).toBeDefined();
      expect(movement!.type).toBe('EXPORT_RECIPE');
      expect(Number(movement!.quantity)).toBeCloseTo(-1.0, 4);
      expect(Number(movement!.balanceAfter)).toBeCloseTo(Number(afterBI!.currentStock), 4);
    });

    it('Chống trừ lặp (Idempotency Deduplication): Gọi lại COOKING hoặc READY không bị trừ lần 2', async () => {
      // Tạo một order mới
      const order = await orderService.createOrder({
        sessionId: testSession.id,
        createdById: managerUser.id,
        items: [{ menuItemId: testMenuItem.id, quantity: 1 }],
      });
      const orderItem = ((order as any).orderItems || (order as any).items)[0];

      // Lần 1: Chuyển COOKING -> trừ 0.5 kg
      await orderService.updateOrderItemStatus(orderItem.id, 'COOKING');

      const stockAfterFirst = await prisma.branchInventory.findUnique({
        where: { branchId_ingredientId: { branchId, ingredientId: testIngredient.id } },
      });

      // Lần 2: Gọi lại COOKING (hoặc sự kiện Socket.IO re-deliver)
      await orderService.updateOrderItemStatus(orderItem.id, 'COOKING');

      const stockAfterSecond = await prisma.branchInventory.findUnique({
        where: { branchId_ingredientId: { branchId, ingredientId: testIngredient.id } },
      });

      // Lần 3: Chuyển sang READY -> không được trừ thêm
      await orderService.updateOrderItemStatus(orderItem.id, 'READY');

      const stockAfterThird = await prisma.branchInventory.findUnique({
        where: { branchId_ingredientId: { branchId, ingredientId: testIngredient.id } },
      });

      // Tồn kho không bị thay đổi ở lần 2 và 3
      expect(Number(stockAfterSecond!.currentStock)).toBe(Number(stockAfterFirst!.currentStock));
      expect(Number(stockAfterThird!.currentStock)).toBe(Number(stockAfterFirst!.currentStock));

      // Chỉ có duy nhất 1 movement cho orderItem này
      const movements = await prisma.inventoryMovement.findMany({
        where: { referenceId: `order-item:${orderItem.id}:${testIngredient.id}` },
      });
      expect(movements.length).toBe(1);
    });

    it('Ngăn chặn tồn kho âm: Không cho chuyển COOKING nếu nguyên liệu trong kho không đủ', async () => {
      // Tạo nguyên liệu thiếu hụt tồn kho
      const scarceIng = await prisma.ingredient.create({
        data: {
          code: `ING-SCARCE-${Date.now()}`,
          name: 'Nguyên Liệu Cực Hiếm',
          unit: 'g',
          currentStock: 10, // Chỉ còn 10g
          minStockAlert: 20,
          costPrice: 500000,
        },
      });

      // Tạo món ăn cần 100g
      const scarceMenuItem = await prisma.menuItem.create({
        data: {
          code: `ITEM-SCARCE-${Date.now()}`,
          name: 'Món Yến Sào Hiếm',
          basePrice: 900000,
          categoryId: (await prisma.menuCategory.findFirst())!.id,
          recipeItems: {
            create: {
              ingredientId: scarceIng.id,
              quantityNeeded: 100, // Cần 100g
            },
          },
        },
      });

      const order = await orderService.createOrder({
        sessionId: testSession.id,
        createdById: managerUser.id,
        items: [{ menuItemId: scarceMenuItem.id, quantity: 1 }],
      });
      const orderItem = ((order as any).orderItems || (order as any).items)[0];

      // Khi chuyển sang COOKING, hệ thống phải từ chối vì thiếu nguyên liệu
      await expect(
        orderService.updateOrderItemStatus(orderItem.id, 'COOKING')
      ).rejects.toThrow(/không đủ để chế biến/i);

      // Trạng thái món ăn vẫn phải giữ nguyên là PENDING
      const currentItemInDb = await prisma.orderItem.findUnique({
        where: { id: orderItem.id },
      });
      expect(currentItemInDb!.status).toBe('PENDING');

      // Tồn kho của nguyên liệu không bị trừ âm
      const ingCheck = await prisma.ingredient.findUnique({
        where: { id: scarceIng.id },
      });
      expect(Number(ingCheck!.currentStock)).toBe(10);
    });
  });

  describe('2. State Machine Vòng đời Đơn hàng & Món ăn (Order & OrderItem Lifecycle)', () => {
    it('Từ chối chuyển trạng thái bất hợp lệ (CANCELLED -> SERVED)', async () => {
      const order = await orderService.createOrder({
        sessionId: testSession.id,
        createdById: managerUser.id,
        items: [{ menuItemId: testMenuItem.id, quantity: 1 }],
      });
      const orderItem = ((order as any).orderItems || (order as any).items)[0];

      // Hủy món
      await orderService.updateOrderItemStatus(orderItem.id, 'CANCELLED', 'Khách đổi ý');

      // Cố tình chuyển từ CANCELLED -> SERVED
      await expect(
        orderService.updateOrderItemStatus(orderItem.id, 'SERVED')
      ).rejects.toThrow(/Chuyển đổi trạng thái không hợp lệ/i);
    });

    it('Từ chối chuyển trạng thái bất hợp lệ (SERVED -> COOKING)', async () => {
      const order = await orderService.createOrder({
        sessionId: testSession.id,
        createdById: managerUser.id,
        items: [{ menuItemId: testMenuItem.id, quantity: 1 }],
      });
      const orderItem = ((order as any).orderItems || (order as any).items)[0];

      // PENDING -> COOKING -> READY -> SERVED
      await orderService.updateOrderItemStatus(orderItem.id, 'COOKING');
      await orderService.updateOrderItemStatus(orderItem.id, 'READY');
      await orderService.updateOrderItemStatus(orderItem.id, 'SERVED');

      // Cố tình chuyển từ SERVED -> COOKING
      await expect(
        orderService.updateOrderItemStatus(orderItem.id, 'COOKING')
      ).rejects.toThrow(/Chuyển đổi trạng thái không hợp lệ/i);
    });

    it('Đồng bộ trạng thái đơn hàng cha: Khi tất cả các món được SERVED, đơn hàng chuyển SERVED', async () => {
      const order = await orderService.createOrder({
        sessionId: testSession.id,
        createdById: managerUser.id,
        items: [
          { menuItemId: testMenuItem.id, quantity: 1 },
          { menuItemId: testMenuItem.id, quantity: 1 },
        ],
      });
      const items = (order as any).orderItems || (order as any).items;
      expect(items.length).toBe(2);

      // Phục vụ món thứ nhất
      await orderService.updateOrderItemStatus(items[0].id, 'COOKING');
      await orderService.updateOrderItemStatus(items[0].id, 'SERVED');

      // Đơn hàng lúc này vẫn là IN_PROGRESS
      let parentOrder = await prisma.order.findUnique({ where: { id: order.id } });
      expect(parentOrder!.status).toBe('IN_PROGRESS');

      // Phục vụ món thứ hai
      await orderService.updateOrderItemStatus(items[1].id, 'COOKING');
      await orderService.updateOrderItemStatus(items[1].id, 'SERVED');

      // Giờ cả 2 món đã SERVED -> đơn hàng cha phải chuyển thành SERVED
      parentOrder = await prisma.order.findUnique({ where: { id: order.id } });
      expect(parentOrder!.status).toBe('SERVED');
    });
  });

  describe('3. Nghiệp vụ Quản lý Kho (Inventory Management & Stock Conservation)', () => {
    it('Nhập kho làm tăng tồn kho và lưu InventoryMovement đúng công thức', async () => {
      const ing = await prisma.ingredient.create({
        data: {
          code: `ING-STOCK-${Date.now()}`,
          name: 'Gạo ST25 Test Kho',
          unit: 'kg',
          currentStock: 100,
          minStockAlert: 20,
          costPrice: 30000,
        },
      });

      // Nhập thêm 50kg
      const movement = await inventoryService.addStockMovement({
        ingredientId: ing.id,
        type: 'IMPORT',
        quantity: 50,
        unitPrice: 30000,
        reason: 'Nhập hàng định kỳ từ nhà cung cấp',
      });

      expect(Number(movement.balanceAfter)).toBe(150);

      // Đối chiếu trong PostgreSQL
      const dbIng = await prisma.ingredient.findUnique({ where: { id: ing.id } });
      expect(Number(dbIng!.currentStock)).toBe(150);
    });

    it('Xuất kho vượt quá số lượng tồn bị từ chối và bảo toàn số dư kho', async () => {
      const ing = await prisma.ingredient.create({
        data: {
          code: `ING-OVER-${Date.now()}`,
          name: 'Nấm Thượng Hạng',
          unit: 'kg',
          currentStock: 5,
          minStockAlert: 2,
        },
      });

      // Cố tình xuất 10kg khi chỉ có 5kg
      await expect(
        inventoryService.addStockMovement({
          ingredientId: ing.id,
          type: 'EXPORT_RECIPE',
          quantity: 10,
          reason: 'Xuất vượt quá tồn',
        })
      ).rejects.toThrow(/vượt quá số lượng tồn/i);

      // Tồn kho không bị thay đổi
      const dbIng = await prisma.ingredient.findUnique({ where: { id: ing.id } });
      expect(Number(dbIng!.currentStock)).toBe(5);
    });

    it('Công thức bảo toàn: Tồn mới = Tồn cũ + Delta (IMPORT, EXPORT, ADJUSTMENT)', async () => {
      const ing = await prisma.ingredient.create({
        data: {
          code: `ING-FORMULA-${Date.now()}`,
          name: 'Gia vị tổng hợp',
          unit: 'gói',
          currentStock: 20,
          minStockAlert: 5,
        },
      });

      // 1. Nhập 10 gói -> Tồn = 30
      await inventoryService.addStockMovement({
        ingredientId: ing.id,
        type: 'IMPORT',
        quantity: 10,
      });

      // 2. Xuất 5 gói -> Tồn = 25
      await inventoryService.addStockMovement({
        ingredientId: ing.id,
        type: 'EXPORT_RECIPE',
        quantity: 5,
      });

      // 3. Điều chỉnh kho thực tế kiểm kê còn 22 gói (giảm 3 gói)
      await inventoryService.addStockMovement({
        ingredientId: ing.id,
        type: 'ADJUSTMENT',
        quantity: -3,
        reason: 'Hao hụt kiểm kê cuối tháng',
      });

      const finalIng = await prisma.ingredient.findUnique({ where: { id: ing.id } });
      expect(Number(finalIng!.currentStock)).toBe(22);
    });
  });

  describe('4. Kiểm thử Đồng thời & An toàn dữ liệu (Concurrency & Row Safety)', () => {
    it('Hai request đồng thời chuyển trạng thái cùng một OrderItem được xử lý nhất quán', async () => {
      const order = await orderService.createOrder({
        sessionId: testSession.id,
        createdById: managerUser.id,
        items: [{ menuItemId: testMenuItem.id, quantity: 1 }],
      });
      const orderItem = ((order as any).orderItems || (order as any).items)[0];

      // Gửi đồng thời 2 request COOKING
      const [res1, res2] = await Promise.allSettled([
        orderService.updateOrderItemStatus(orderItem.id, 'COOKING'),
        orderService.updateOrderItemStatus(orderItem.id, 'COOKING'),
      ]);

      // Ít nhất 1 request thành công, cả 2 không được làm âm kho hoặc trừ kho 2 lần
      expect(res1.status === 'fulfilled' || res2.status === 'fulfilled').toBe(true);

      const movements = await prisma.inventoryMovement.findMany({
        where: { referenceId: `order-item:${orderItem.id}:${testIngredient.id}` },
      });
      expect(movements.length).toBe(1);
    });

    it('Hai nhân viên đồng thời thêm đơn món vào cùng phiên bàn được tạo độc lập và không xung đột', async () => {
      const [orderA, orderB] = await Promise.all([
        orderService.createOrder({
          sessionId: testSession.id,
          createdById: managerUser.id,
          items: [{ menuItemId: testMenuItem.id, quantity: 1 }],
          notes: 'Nhân viên 1 gửi',
        }),
        orderService.createOrder({
          sessionId: testSession.id,
          createdById: managerUser.id,
          items: [{ menuItemId: testMenuItem.id, quantity: 2 }],
          notes: 'Nhân viên 2 gửi',
        }),
      ]);

      expect(orderA).toBeDefined();
      expect(orderB).toBeDefined();
      expect(orderA.id).not.toBe(orderB.id);
      expect(orderA.orderNumber).not.toBe(orderB.orderNumber);

      // Cả 2 đơn đều thuộc phiên bàn testSession
      expect(orderA.sessionId).toBe(testSession.id);
      expect(orderB.sessionId).toBe(testSession.id);
    });

    it('Hai đơn đồng thời cùng tiêu thụ một mặt hàng nguyên liệu bảo toàn chính xác tổng lượng trừ kho', async () => {
      const sharedIng = await prisma.ingredient.create({
        data: {
          code: `ING-SHARED-${Date.now()}`,
          name: 'Hải Sản Tươi Sống Tiêu Thụ Đồng Thời',
          unit: 'kg',
          currentStock: 20.0,
          minStockAlert: 2.0,
        },
      });

      const sharedMenu = await prisma.menuItem.create({
        data: {
          code: `ITEM-SHARED-${Date.now()}`,
          name: 'Món Hải Sản Rang Muối Test Concurrency',
          basePrice: 200000,
          categoryId: (await prisma.menuCategory.findFirst())!.id,
          recipeItems: {
            create: {
              ingredientId: sharedIng.id,
              quantityNeeded: 1.5, // 1 suất cần 1.5kg
            },
          },
        },
      });

      // Tạo 2 đơn riêng biệt, mỗi đơn gọi 2 suất (mỗi đơn cần 3.0kg, tổng 6.0kg)
      const [order1, order2] = await Promise.all([
        orderService.createOrder({
          sessionId: testSession.id,
          createdById: managerUser.id,
          items: [{ menuItemId: sharedMenu.id, quantity: 2 }],
        }),
        orderService.createOrder({
          sessionId: testSession.id,
          createdById: managerUser.id,
          items: [{ menuItemId: sharedMenu.id, quantity: 2 }],
        }),
      ]);

      const item1Id = ((order1 as any).orderItems || (order1 as any).items)[0].id;
      const item2Id = ((order2 as any).orderItems || (order2 as any).items)[0].id;

      // Đồng thời chuyển cả 2 món sang COOKING (bếp nấu song song)
      const results = await Promise.allSettled([
        orderService.updateOrderItemStatus(item1Id, 'COOKING'),
        orderService.updateOrderItemStatus(item2Id, 'COOKING'),
      ]);

      expect(results[0].status).toBe('fulfilled');
      expect(results[1].status).toBe('fulfilled');

      // Tồn kho cuối cùng tại chi nhánh phải là 20.0 - 6.0 = 14.0 kg
      const finalBI = await prisma.branchInventory.findUnique({
        where: { branchId_ingredientId: { branchId, ingredientId: sharedIng.id } },
      });
      expect(Number(finalBI!.currentStock)).toBeCloseTo(14.0, 4);

      // Có đúng 2 bản ghi movement EXPORT_RECIPE
      const movements = await prisma.inventoryMovement.findMany({
        where: { ingredientId: sharedIng.id, type: 'EXPORT_RECIPE' },
      });
      expect(movements.length).toBe(2);
    });
  });
});


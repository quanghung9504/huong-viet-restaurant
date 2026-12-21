import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import { Prisma } from '@prisma/client';
import { app } from '../src/app.js';
import { prisma } from '../src/lib/prisma.js';
import { generateToken } from '../src/lib/jwt.js';
import {
  forecastService,
  clearForecastCache,
  DEFAULT_LEAD_TIME_DAYS,
} from '../src/modules/forecasts/forecast.service.js';

describe('WAVE 7 — Forecast Inventory Replenishment, Cache Invalidation & RBAC (PostgreSQL 16)', () => {
  const suffix = Date.now().toString().slice(-6);
  const testIngId = `ing-w7-${suffix}`;
  const testIngNoPriceId = `ing-w7-noprice-${suffix}`;
  let branchAId = '';
  let branchBId = '';
  let creatorUserId = '';
  const createdPoIds: string[] = [];

  beforeAll(async () => {
    // Physical DB Safety Guard: MUST be restaurant_test_db
    const dbCheck = await prisma.$queryRawUnsafe<Array<{ current_database: string }>>(
      'SELECT current_database()'
    );
    expect(dbCheck[0]?.current_database).toBe('restaurant_test_db');

    const branches = await prisma.branch.findMany({ take: 2, orderBy: { code: 'asc' } });
    expect(branches.length).toBeGreaterThanOrEqual(2);
    branchAId = branches[0].id;
    branchBId = branches[1].id;

    const anyUser = await prisma.user.findFirst({ select: { id: true } });
    expect(anyUser).toBeTruthy();
    creatorUserId = anyUser!.id;

    // Create 2 isolated test ingredients: one with price, one with missing price (0)
    await prisma.ingredient.create({
      data: {
        id: testIngId,
        code: `W7-ING-${suffix}`,
        name: `Wave7 Test Beef ${suffix}`,
        unit: 'kg',
        currentStock: new Prisma.Decimal('10'),
        minStockAlert: new Prisma.Decimal('5'),
        costPrice: new Prisma.Decimal('200000'),
      },
    });

    await prisma.ingredient.create({
      data: {
        id: testIngNoPriceId,
        code: `W7-NOPRICE-${suffix}`,
        name: `Wave7 Missing Price Spice ${suffix}`,
        unit: 'kg',
        currentStock: new Prisma.Decimal('1'),
        minStockAlert: new Prisma.Decimal('5'),
        costPrice: new Prisma.Decimal('0'),
      },
    });

    // Branch A & Branch B inventory rows
    await prisma.branchInventory.createMany({
      data: [
        {
          branchId: branchAId,
          ingredientId: testIngId,
          currentStock: new Prisma.Decimal('4.0000'),
          minStockAlert: new Prisma.Decimal('5.0000'),
          averageCost: new Prisma.Decimal('210000'),
          lastPurchasePrice: new Prisma.Decimal('220000'),
        },
        {
          branchId: branchBId,
          ingredientId: testIngId,
          currentStock: new Prisma.Decimal('20.0000'),
          minStockAlert: new Prisma.Decimal('5.0000'),
          averageCost: new Prisma.Decimal('210000'),
        },
        {
          branchId: branchAId,
          ingredientId: testIngNoPriceId,
          currentStock: new Prisma.Decimal('1.0000'),
          minStockAlert: new Prisma.Decimal('5.0000'),
          averageCost: new Prisma.Decimal('0'),
          lastPurchasePrice: null,
        },
      ],
    });

    // 14-day EXPORT_RECIPE movement on Branch A: -28kg / 14 days = 2.0 kg/day
    await prisma.inventoryMovement.create({
      data: {
        ingredientId: testIngId,
        branchId: branchAId,
        type: 'EXPORT_RECIPE',
        quantity: new Prisma.Decimal('-28.0000'),
        balanceAfter: new Prisma.Decimal('4.0000'),
        referenceType: 'ORDER_BOM',
        referenceId: `W7-BOM-${suffix}`,
        createdById: creatorUserId,
      },
    });

    // Create POs covering ALL statuses + unit normalization + cross-branch isolation:
    // 1) APPROVED on Branch A: 5 kg (eligible: +5.0)
    const poApp = await prisma.purchaseOrder.create({
      data: {
        poNumber: `PO-W7-APP-${suffix}`,
        branchId: branchAId,
        supplierName: 'W7 Supplier',
        status: 'APPROVED',
        createdById: creatorUserId,
        items: {
          create: {
            ingredientId: testIngId,
            expectedQty: new Prisma.Decimal('5.0000'),
            receivedQty: new Prisma.Decimal('0'),
            unitPrice: new Prisma.Decimal('220000'),
            unit: 'kg',
            status: 'PENDING',
          },
        },
      },
    });
    createdPoIds.push(poApp.id);

    // 2) PARTIALLY_RECEIVED on Branch A: expected 10kg, received 4kg (eligible remaining: +6.0)
    const poPart = await prisma.purchaseOrder.create({
      data: {
        poNumber: `PO-W7-PART-${suffix}`,
        branchId: branchAId,
        supplierName: 'W7 Supplier',
        status: 'PARTIALLY_RECEIVED',
        createdById: creatorUserId,
        items: {
          create: {
            ingredientId: testIngId,
            expectedQty: new Prisma.Decimal('10.0000'),
            receivedQty: new Prisma.Decimal('4.0000'),
            unitPrice: new Prisma.Decimal('220000'),
            unit: 'kg',
            status: 'PARTIALLY_RECEIVED',
          },
        },
      },
    });
    createdPoIds.push(poPart.id);

    // 3) APPROVED on Branch A in GRAMS: 500 g -> normalized to +0.5 kg!
    const poGrams = await prisma.purchaseOrder.create({
      data: {
        poNumber: `PO-W7-GRAM-${suffix}`,
        branchId: branchAId,
        supplierName: 'W7 Supplier',
        status: 'APPROVED',
        createdById: creatorUserId,
        items: {
          create: {
            ingredientId: testIngId,
            expectedQty: new Prisma.Decimal('500.0000'),
            receivedQty: new Prisma.Decimal('0'),
            unitPrice: new Prisma.Decimal('220'),
            unit: 'g',
            status: 'PENDING',
          },
        },
      },
    });
    createdPoIds.push(poGrams.id);

    // 4) COMPLETED on Branch A (MUST NOT be counted: 0)
    const poComp = await prisma.purchaseOrder.create({
      data: {
        poNumber: `PO-W7-COMP-${suffix}`,
        branchId: branchAId,
        supplierName: 'W7 Supplier',
        status: 'COMPLETED',
        createdById: creatorUserId,
        items: {
          create: {
            ingredientId: testIngId,
            expectedQty: new Prisma.Decimal('20.0000'),
            receivedQty: new Prisma.Decimal('20.0000'),
            unitPrice: new Prisma.Decimal('220000'),
            unit: 'kg',
            status: 'COMPLETED',
          },
        },
      },
    });
    createdPoIds.push(poComp.id);

    // 5) CANCELLED on Branch A (MUST NOT be counted: 0)
    const poCancel = await prisma.purchaseOrder.create({
      data: {
        poNumber: `PO-W7-CANC-${suffix}`,
        branchId: branchAId,
        supplierName: 'W7 Supplier',
        status: 'CANCELLED',
        createdById: creatorUserId,
        items: {
          create: {
            ingredientId: testIngId,
            expectedQty: new Prisma.Decimal('50.0000'),
            receivedQty: new Prisma.Decimal('0'),
            unitPrice: new Prisma.Decimal('220000'),
            unit: 'kg',
            status: 'CANCELLED',
          },
        },
      },
    });
    createdPoIds.push(poCancel.id);

    // 6) APPROVED on Branch B (MUST NOT leak into Branch A!)
    const poBranchB = await prisma.purchaseOrder.create({
      data: {
        poNumber: `PO-W7-BRB-${suffix}`,
        branchId: branchBId,
        supplierName: 'W7 Supplier B',
        status: 'APPROVED',
        createdById: creatorUserId,
        items: {
          create: {
            ingredientId: testIngId,
            expectedQty: new Prisma.Decimal('99.0000'),
            receivedQty: new Prisma.Decimal('0'),
            unitPrice: new Prisma.Decimal('220000'),
            unit: 'kg',
            status: 'PENDING',
          },
        },
      },
    });
    createdPoIds.push(poBranchB.id);
  });

  afterAll(async () => {
    await prisma.purchaseOrderItem.deleteMany({ where: { purchaseOrderId: { in: createdPoIds } } });
    await prisma.purchaseOrder.deleteMany({ where: { id: { in: createdPoIds } } });
    await prisma.inventoryMovement.deleteMany({ where: { ingredientId: { in: [testIngId, testIngNoPriceId] } } });
    await prisma.branchInventory.deleteMany({ where: { ingredientId: { in: [testIngId, testIngNoPriceId] } } });
    await prisma.ingredient.deleteMany({ where: { id: { in: [testIngId, testIngNoPriceId] } } });
  });

  it('D1: Tính chính xác incomingPoQty (APPROVED + PARTIALLY_RECEIVED + chuẩn hóa g->kg), loại trừ COMPLETED/CANCELLED/chi nhánh khác', async () => {
    const listA = await forecastService.getIngredientDemandForecast(branchAId, 7);
    const itemA = listA.find((i) => i.ingredientCode === `W7-ING-${suffix}`);
    expect(itemA).toBeDefined();

    // Expected incomingPoQty = 5.0 (APPROVED) + 6.0 (PARTIALLY_RECEIVED rem) + 0.5 (500g->kg) = 11.5 kg
    expect(itemA!.incomingPoQty).toBeCloseTo(11.5, 2);
    expect(itemA!.currentStock).toBeCloseTo(4.0, 2);
    expect(itemA!.avgDailyDemand).toBeCloseTo(2.0, 2);
    expect(itemA!.forecastedConsumption).toBeCloseTo(14.0, 1); // 2.0 * 7
    expect(itemA!.leadTimeDays).toBe(DEFAULT_LEAD_TIME_DAYS);
    expect(itemA!.safetyStock).toBeCloseTo(5.0, 1); // max(5, 2.0 * 1.5)
    expect(itemA!.reorderPoint).toBeCloseTo(9.0, 1); // 2.0 * 2 + 5.0
    // projectedStock = 4.0 + 11.5 - 14.0 = 1.5
    expect(itemA!.projectedStock).toBeCloseTo(1.5, 1);
    // recommendedOrderQty = max(0, (14.0 + 5.0) - (4.0 + 11.5)) = 3.5
    expect(itemA!.recommendedOrderQty).toBeCloseTo(3.5, 1);
    expect(itemA!.unitPrice).toBe(220000);
    expect(itemA!.estimatedPurchaseCost).toBe(Math.round(3.5 * 220000));

    // Branch B must see its own 99kg PO and NOT Branch A's 11.5kg
    const listB = await forecastService.getIngredientDemandForecast(branchBId, 7);
    const itemB = listB.find((i) => i.ingredientCode === `W7-ING-${suffix}`);
    expect(itemB).toBeDefined();
    expect(itemB!.incomingPoQty).toBeCloseTo(99.0, 2);
    expect(itemB!.currentStock).toBeCloseTo(20.0, 2);
  });

  it('D2: Nguyên liệu thiếu giá mua phải trả unitPrice=null và estimatedPurchaseCost=null (không bịa giá)', async () => {
    const listA = await forecastService.getIngredientDemandForecast(branchAId, 7);
    const noPrice = listA.find((i) => i.ingredientCode === `W7-NOPRICE-${suffix}`);
    expect(noPrice).toBeDefined();
    expect(noPrice!.unitPrice).toBeNull();
    expect(noPrice!.estimatedPurchaseCost).toBeNull();
    expect(noPrice!.recommendedOrderQty).toBeGreaterThan(0);
  });

  it('E1: Ingredient Forecast cập nhật tức thì (zero stale cache) khi tồn kho hoặc giá mua thay đổi', async () => {
    const before = (await forecastService.getIngredientDemandForecast(branchAId, 7)).find(
      (i) => i.ingredientCode === `W7-ING-${suffix}`
    );
    expect(before!.unitPrice).toBe(220000);

    // Update stock & lastPurchasePrice directly in PostgreSQL
    await prisma.branchInventory.update({
      where: { branchId_ingredientId: { branchId: branchAId, ingredientId: testIngId } },
      data: { currentStock: new Prisma.Decimal('14.0000'), lastPurchasePrice: new Prisma.Decimal('250000') },
    });

    const after = (await forecastService.getIngredientDemandForecast(branchAId, 7)).find(
      (i) => i.ingredientCode === `W7-ING-${suffix}`
    );
    expect(after!.currentStock).toBeCloseTo(14.0, 2);
    expect(after!.unitPrice).toBe(250000);
    expect(after!.recommendedOrderQty).toBe(0); // 14 + 11.5 = 25.5 > 19.0 target

    // Restore original value
    await prisma.branchInventory.update({
      where: { branchId_ingredientId: { branchId: branchAId, ingredientId: testIngId } },
      data: { currentStock: new Prisma.Decimal('4.0000'), lastPurchasePrice: new Prisma.Decimal('220000') },
    });
  });

  it('F1: Ma trận RBAC đầy đủ — Chặn toàn bộ vai trò không được phép (CASHIER, WAITER, CHEF, RECEPTIONIST, CUSTOMER)', async () => {
    clearForecastCache();
    for (const role of ['CASHIER', 'WAITER', 'CHEF', 'RECEPTIONIST', 'CUSTOMER'] as const) {
      const tok = generateToken({
        userId: `usr-w7-${role.toLowerCase()}`,
        email: `${role.toLowerCase()}@test.vn`,
        role,
        fullName: `W7 ${role}`,
        branchId: role === 'CUSTOMER' ? null : branchAId,
      });
      const rRev = await request(app).get('/api/v1/forecasts/revenue').set('Authorization', `Bearer ${tok}`);
      const rIng = await request(app).get('/api/v1/forecasts/ingredients').set('Authorization', `Bearer ${tok}`);
      expect(rRev.status).toBe(403);
      expect(rIng.status).toBe(403);
    }

    // SUPER_ADMIN with non-existent branchId -> 400
    const saTok = generateToken({
      userId: 'usr-w7-sa',
      email: 'sa@test.vn',
      role: 'SUPER_ADMIN',
      fullName: 'W7 SA',
      branchId: null,
    });
    const badBranch = await request(app)
      .get('/api/v1/forecasts/revenue?branchId=non-existent-branch-xyz')
      .set('Authorization', `Bearer ${saTok}`);
    expect(badBranch.status).toBe(400);
  });
});

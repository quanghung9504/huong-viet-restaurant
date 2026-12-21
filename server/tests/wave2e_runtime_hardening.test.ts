import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import fs from 'fs';
import path from 'path';
import { prisma } from '../src/lib/prisma.js';
import { TokenPayload } from '../src/lib/jwt.js';
import { purchaseOrderService } from '../src/modules/inventory/purchase-order.service.js';
import { stocktakeService } from '../src/modules/inventory/stocktake.service.js';

describe('WAVE 2E — Runtime Hardening & Atomic Code Generation (DEF-OPS-04)', () => {
  let branchQ1: any;
  let branchQ3: any;
  let ingredient: any;
  let supplier: any;
  let superAdminPayload: TokenPayload;

  const createdPoIds: string[] = [];
  const createdStocktakeIds: string[] = [];

  beforeAll(async () => {
    const rows = await prisma.$queryRawUnsafe<
      Array<{ current_database: string; inet_server_port: number }>
    >('SELECT current_database(), inet_server_port()');
    expect(rows[0]?.current_database).toBe('restaurant_test_db');
    expect(rows[0]?.inet_server_port).toBe(5432);

    branchQ1 = await prisma.branch.findFirst({ where: { code: 'HV-Q1' } });
    branchQ3 = await prisma.branch.findFirst({ where: { code: 'HV-Q3' } });
    ingredient = await prisma.ingredient.findFirst();
    supplier = await prisma.supplier.findFirst();
    const superAdmin = await prisma.user.findFirst({ where: { role: 'SUPER_ADMIN', isActive: true } });

    expect(branchQ1 && branchQ3 && ingredient && superAdmin).toBeTruthy();

    superAdminPayload = {
      userId: superAdmin!.id,
      email: superAdmin!.email,
      role: superAdmin!.role,
      fullName: superAdmin!.fullName,
      branchId: superAdmin!.branchId,
    };

    // Clear active stocktakes on Q1 & Q3 so concurrent creation can run cleanly
    await prisma.stocktakeSession.updateMany({
      where: {
        branchId: { in: [branchQ1.id, branchQ3.id] },
        status: { in: ['DRAFT', 'COUNTING', 'SUBMITTED', 'APPROVED'] },
      },
      data: { status: 'CANCELLED' },
    });
  });

  afterAll(async () => {
    if (createdPoIds.length > 0) {
      await prisma.purchaseOrder.deleteMany({ where: { id: { in: createdPoIds } } });
    }
    if (createdStocktakeIds.length > 0) {
      await prisma.stocktakeSession.deleteMany({ where: { id: { in: createdStocktakeIds } } });
    }
  });

  it('OPS04-1. Tạo đồng thời 3 Purchase Orders -> Cả 3 thành công với 3 poNumber duy nhất (không P2002)', async () => {
    const results = await Promise.all([
      purchaseOrderService.createPurchaseOrder(
        {
          branchId: branchQ1.id,
          supplierId: supplier?.id,
          supplierName: supplier?.name || 'NCC W2E 1',
          items: [{ ingredientId: ingredient.id, expectedQty: 5, unitPrice: 10000 }],
        },
        superAdminPayload
      ),
      purchaseOrderService.createPurchaseOrder(
        {
          branchId: branchQ1.id,
          supplierId: supplier?.id,
          supplierName: supplier?.name || 'NCC W2E 2',
          items: [{ ingredientId: ingredient.id, expectedQty: 6, unitPrice: 10000 }],
        },
        superAdminPayload
      ),
      purchaseOrderService.createPurchaseOrder(
        {
          branchId: branchQ1.id,
          supplierId: supplier?.id,
          supplierName: supplier?.name || 'NCC W2E 3',
          items: [{ ingredientId: ingredient.id, expectedQty: 7, unitPrice: 10000 }],
        },
        superAdminPayload
      ),
    ]);

    results.forEach((po) => createdPoIds.push(po.id));
    const uniqueNumbers = new Set(results.map((r) => r.poNumber));
    expect(uniqueNumbers.size).toBe(3);
  });

  it('OPS04-2. Tạo đồng thời 2 Stocktake Sessions trên 2 chi nhánh Q1 và Q3 -> Cả 2 thành công với 2 sessionNumber duy nhất', async () => {
    const suffix = `${Date.now()}-${Math.floor(Math.random() * 1000)}`;
    const [stkQ1, stkQ3] = await Promise.all([
      stocktakeService.createStocktakeSession(
        {
          branchId: branchQ1.id,
          ingredientIds: [ingredient.id],
          notes: 'Concurrent Q1 W2E',
          createIdempotencyKey: `W2E-Q1-${suffix}`,
        },
        superAdminPayload
      ),
      stocktakeService.createStocktakeSession(
        {
          branchId: branchQ3.id,
          ingredientIds: [ingredient.id],
          notes: 'Concurrent Q3 W2E',
          createIdempotencyKey: `W2E-Q3-${suffix}`,
        },
        superAdminPayload
      ),
    ]);

    createdStocktakeIds.push(stkQ1.id, stkQ3.id);
    expect(stkQ1.sessionNumber).toBeTruthy();
    expect(stkQ3.sessionNumber).toBeTruthy();
    expect(stkQ1.sessionNumber).not.toBe(stkQ3.sessionNumber);
  });

  it('OPS04-3. server.ts xử lý uncaughtException bằng tắt tiến trình an toàn (không nuốt lỗi để tiếp tục chạy hỏng)', () => {
    const serverPath = path.resolve(process.cwd(), 'src/server.ts');
    const content = fs.readFileSync(serverPath, 'utf-8');
    const uncaughtIdx = content.indexOf("process.on('uncaughtException'");
    expect(uncaughtIdx).toBeGreaterThan(-1);
    const snippet = content.slice(uncaughtIdx, uncaughtIdx + 240);
    expect(snippet).toMatch(/shutdown\('uncaughtException'\)|process\.exit\(1\)/);
  });
});

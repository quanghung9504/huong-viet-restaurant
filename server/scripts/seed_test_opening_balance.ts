import { prisma, getEffectiveDatabaseUrl } from '../src/lib/prisma.js';
import { acquireBranchAdvisoryLock, lockBranchInventoryRows } from '../src/modules/inventory/inventory-lock.helper.js';
import { Prisma } from '@prisma/client';

/**
 * CHECKPOINT 5.2B — SAFE TEST OPENING BALANCE FIXTURE SEEDER
 * 
 * CHỈ CHẠY TRÊN restaurant_test_db.
 * TUYỆT ĐỐI KHÔNG CHẠY TRÊN restaurant_db (Production).
 * Bảo vệ:
 * 1. Physical DB Guard kiểm tra SELECT current_database() === 'restaurant_test_db'.
 * 2. Khóa Transaction Advisory Lock cấp chi nhánh chống ghi đồng thời.
 * 3. Chống ghi trùng (Idempotency Uniqueness) qua referenceId: OPB-TEST-{branchCode}-YYYYMMDD.
 * 4. Loại biến động: OPENING_BALANCE (Không dùng PURCHASE_RECEIPT).
 * 5. Độ chính xác số học: Prisma.Decimal(14, 4).
 */

async function main() {
  console.log('🛡️ [OPENING BALANCE SAFETY]: Đang thẩm định môi trường an toàn...');

  // 1. Physical Database Verification
  const rows = await prisma.$queryRawUnsafe<any[]>('SELECT current_database() as db');
  const physicalDb = rows?.[0]?.db;

  if (physicalDb !== 'restaurant_test_db') {
    console.error(`❌ [CRITICAL ABORT]: Database vật lý là "${physicalDb}", KHÔNG PHẢI "restaurant_test_db"!`);
    console.error('Lệnh bị hủy bỏ ngay lập tức để bảo vệ dữ liệu sản xuất.');
    process.exit(1);
  }

  console.log(`✅ [PHYSICAL_DB_GUARD VERIFIED]: Database vật lý: "${physicalDb}" (Test DB an toàn).`);

  const branches = await prisma.branch.findMany({
    where: { code: { in: ['HV-Q1', 'HV-Q3'] } },
  });

  if (branches.length === 0) {
    console.error('❌ Không tìm thấy chi nhánh mẫu HV-Q1 / HV-Q3');
    process.exit(1);
  }

  const sampleIngredients = await prisma.ingredient.findMany({
    take: 10,
    orderBy: { id: 'asc' },
  });

  if (sampleIngredients.length === 0) {
    console.error('❌ Không tìm thấy danh mục nguyên liệu nào để nạp opening balance test fixture');
    process.exit(1);
  }

  const dateStr = new Date().toISOString().slice(0, 10).replace(/-/g, '');

  for (const branch of branches) {
    const branchCode = branch.code;
    const refKey = `OPB-TEST-${branchCode}-${dateStr}`;

    console.log(`\n--- Bắt đầu nạp số dư đầu kỳ Test Fixture cho chi nhánh ${branch.name} (${branchCode}) ---`);

    await prisma.$transaction(async (tx) => {
      // 1. Thu giữ Advisory Lock chi nhánh
      await acquireBranchAdvisoryLock(tx, branch.id);

      // 2. Kiểm tra Idempotency chống nạp lặp
      const alreadySeeded = await tx.inventoryMovement.findFirst({
        where: {
          branchId: branch.id,
          referenceType: 'OPENING_BALANCE',
          referenceId: refKey,
        },
      });

      if (alreadySeeded) {
        console.log(`⚠️ Số dư đầu kỳ cho reference "${refKey}" đã tồn tại trên chi nhánh ${branchCode}. Bỏ qua nạp lặp (Idempotent).`);
        return;
      }

      // 3. Khóa các hàng BranchInventory theo thứ tự ASC
      const ingIds = sampleIngredients.map((i) => i.id).sort();
      await lockBranchInventoryRows(tx, branch.id, ingIds);

      for (const ing of sampleIngredients) {
        const testOpeningQty = new Prisma.Decimal('50.0000'); // 50 đơn vị cho môi trường test
        const unitCost = new Prisma.Decimal(ing.costPrice.toString());

        const existingBI = await tx.branchInventory.findUnique({
          where: {
            branchId_ingredientId: {
              branchId: branch.id,
              ingredientId: ing.id,
            },
          },
        });

        const balanceBefore = existingBI ? existingBI.currentStock : new Prisma.Decimal('0.0000');
        const balanceAfter = balanceBefore.plus(testOpeningQty);

        await tx.branchInventory.upsert({
          where: {
            branchId_ingredientId: {
              branchId: branch.id,
              ingredientId: ing.id,
            },
          },
          update: {
            currentStock: balanceAfter,
            averageCost: unitCost,
            lastPurchasePrice: unitCost,
          },
          create: {
            branchId: branch.id,
            ingredientId: ing.id,
            currentStock: balanceAfter,
            minStockAlert: new Prisma.Decimal('10.0000'),
            averageCost: unitCost,
            lastPurchasePrice: unitCost,
          },
        });

        await tx.inventoryMovement.create({
          data: {
            ingredientId: ing.id,
            branchId: branch.id,
            type: 'OPENING_BALANCE',
            quantity: testOpeningQty,
            balanceBefore,
            balanceAfter,
            unitCost,
            unitPrice: unitCost,
            referenceType: 'OPENING_BALANCE',
            referenceId: refKey,
            reason: `[TEST FIXTURE ONLY] Số dư tồn kho đầu kỳ kiểm thử Checkpoint 5.2B (${branchCode})`,
          },
        });
      }

      console.log(`✅ Nạp thành công Opening Balance Test Fixture cho ${sampleIngredients.length} nguyên liệu tại ${branchCode}.`);
    });
  }

  console.log('\n🎉 [HOÀN TẤT]: Quy trình Opening Balance Safety Seeder kết thúc an toàn 100%.');
}

main()
  .catch((err) => {
    console.error('❌ Lỗi Seeder:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });

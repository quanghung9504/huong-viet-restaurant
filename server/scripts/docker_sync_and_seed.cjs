'use strict';

const path = require('path');
const { execFileSync } = require('child_process');
const { PrismaClient } = require('@prisma/client');

const prisma = new PrismaClient();

async function main() {
  // Đồng bộ các cột & index bổ sung (an toàn chạy lại nhiều lần / idempotent)
  const syncStatements = [
    'ALTER TABLE "Reservation" ADD COLUMN IF NOT EXISTS "mergedTableIds" TEXT',
    'ALTER TABLE "Reservation" ADD COLUMN IF NOT EXISTS "idempotencyKey" TEXT',
    'CREATE UNIQUE INDEX IF NOT EXISTS "Reservation_idempotencyKey_key" ON "Reservation"("idempotencyKey")',
    'ALTER TABLE "Ingredient" ADD COLUMN IF NOT EXISTS "expiryDate" TIMESTAMP(3)',
    'ALTER TABLE "BranchInventory" ADD COLUMN IF NOT EXISTS "expiryDate" TIMESTAMP(3)',
    'CREATE UNIQUE INDEX IF NOT EXISTS "InventoryMovement_referenceType_referenceId_ingredientId_key" ON "InventoryMovement"("referenceType", "referenceId", "ingredientId")',
    'CREATE INDEX IF NOT EXISTS "PurchaseOrderReceipt_idempotencyKey_idx" ON "PurchaseOrderReceipt"("idempotencyKey")',
    'CREATE UNIQUE INDEX IF NOT EXISTS "StocktakeSession_createIdempotencyKey_key" ON "StocktakeSession"("createIdempotencyKey")',
    'CREATE UNIQUE INDEX IF NOT EXISTS "StocktakeSession_idempotencyKey_key" ON "StocktakeSession"("idempotencyKey")',
    'CREATE INDEX IF NOT EXISTS "StocktakeSession_createIdempotencyKey_idx" ON "StocktakeSession"("createIdempotencyKey")',
    'CREATE INDEX IF NOT EXISTS "StocktakeSession_idempotencyKey_idx" ON "StocktakeSession"("idempotencyKey")',
  ];

  for (const sql of syncStatements) {
    await prisma.$executeRawUnsafe(sql);
  }
  console.log('✅ [Docker Init] Đã đồng bộ schema bổ sung thành công.');

  if (process.env.AUTO_SEED_EMPTY_DB === 'true') {
    const rows = await prisma.$queryRawUnsafe('SELECT COUNT(*)::int AS cnt FROM "User"');
    const userCount = Number(rows?.[0]?.cnt ?? 0);
    if (userCount === 0) {
      console.log('🌱 [Docker Init] Database trống -> Tự động nạp dữ liệu khởi tạo (prisma/seed.js)...');
      execFileSync(process.execPath, [path.resolve(__dirname, '../prisma/seed.js')], {
        stdio: 'inherit',
      });
      console.log('✅ [Docker Init] Nạp dữ liệu khởi tạo hoàn tất.');
    } else {
      console.log(`ℹ️ [Docker Init] Database đã có ${userCount} tài khoản -> Bỏ qua seed tự động.`);
    }
  }
}

main()
  .catch((err) => {
    console.error('❌ [Docker Init Error]:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });

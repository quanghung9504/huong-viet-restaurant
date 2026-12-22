import dotenv from 'dotenv';
import path from 'path';
import fs from 'fs';
import { execSync } from 'child_process';
import { PrismaClient } from '@prisma/client';

const candidatePaths = [
  path.resolve(process.cwd(), '.env.local'),
  path.resolve(process.cwd(), 'server/.env.local'),
];

let loadedPath: string | null = null;
for (const p of candidatePaths) {
  if (fs.existsSync(p)) {
    dotenv.config({ path: p, override: true });
    loadedPath = p;
    break;
  }
}

if (!loadedPath) {
  console.error('❌ FATAL [MIGRATE_LOCAL]: Không tìm thấy server/.env.local!');
  process.exit(1);
}

const localUrl = process.env.DATABASE_URL_LOCAL || process.env.DATABASE_URL || '';
let dbName = '';
try {
  dbName = new URL(localUrl).pathname.replace(/^\//, '');
} catch {
  console.error('❌ FATAL [MIGRATE_LOCAL]: DATABASE_URL_LOCAL không hợp lệ.');
  process.exit(1);
}

if (dbName !== 'restaurant_local_db') {
  console.error(`❌ FATAL [MIGRATE_LOCAL]: Chỉ cho phép migrate trên restaurant_local_db (hiện tại: "${dbName}").`);
  process.exit(1);
}

async function main() {
  // Physical SQL guard before migrating
  const prisma = new PrismaClient({ datasources: { db: { url: localUrl } } });
  try {
    const rows = await prisma.$queryRawUnsafe<Array<{ current_database: string; current_user: string; inet_server_port: number }>>(
      'SELECT current_database(), current_user, inet_server_port()'
    );
    const physicalDb = rows[0]?.current_database;
    if (physicalDb !== 'restaurant_local_db') {
      throw new Error(`Physical DB guard mismatch: expected "restaurant_local_db", got "${physicalDb}"`);
    }
    console.log(`🛡️ [MIGRATE_LOCAL]: Xác minh vật lý thành công -> ${JSON.stringify(rows[0])}`);
  } finally {
    await prisma.$disconnect();
  }

  const serverDir = fs.existsSync(path.resolve(process.cwd(), 'prisma/schema.prisma'))
    ? process.cwd()
    : path.resolve(process.cwd(), 'server');

  console.log('🚀 [MIGRATE_LOCAL]: Chạy prisma migrate deploy trên restaurant_local_db...');
  execSync('npx prisma migrate deploy', {
    cwd: serverDir,
    stdio: 'inherit',
    env: { ...process.env, DATABASE_URL: localUrl },
  });

  // Apply additive schema.prisma syncs (idempotent, preserves all partial indexes)
  console.log('🚀 [MIGRATE_LOCAL]: Đồng bộ các cột & unique index mới nhất của schema.prisma trên restaurant_local_db...');
  const syncPrisma = new PrismaClient({ datasources: { db: { url: localUrl } } });
  try {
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
      await syncPrisma.$executeRawUnsafe(sql);
    }
  } finally {
    await syncPrisma.$disconnect();
  }
  console.log('✅ [MIGRATE_LOCAL]: Hoàn tất migrate + schema sync trên restaurant_local_db.');
}

main().catch((err) => {
  console.error('❌ [MIGRATE_LOCAL ERROR]:', err.message);
  process.exit(1);
});

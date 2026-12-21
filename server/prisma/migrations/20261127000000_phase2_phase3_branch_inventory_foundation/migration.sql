-- =========================================================================
-- HƯƠNG VIỆT RMS — INCREMENTAL MIGRATION FOR PHASE 2 & PHASE 3
-- MIGRATION NAME: 20261127000000_phase2_phase3_branch_inventory_foundation
-- TARGETS: BranchInventory, Stocktake, PurchaseOrder, InventoryMovement
-- =========================================================================

-- 1. NÂNG CẤP VÀ TẠO CÁC ENUM MỚI
ALTER TYPE "InventoryMovementType" ADD VALUE IF NOT EXISTS 'OPENING_BALANCE';

DO $$ BEGIN
    CREATE TYPE "PurchaseOrderStatus" AS ENUM ('DRAFT', 'SUBMITTED', 'APPROVED', 'PARTIALLY_RECEIVED', 'COMPLETED', 'CANCELLED');
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
    CREATE TYPE "PurchaseOrderItemStatus" AS ENUM ('PENDING', 'PARTIALLY_RECEIVED', 'COMPLETED', 'CANCELLED');
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
    CREATE TYPE "ReceiptStatus" AS ENUM ('RECEIVED', 'CANCELLED');
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
    CREATE TYPE "StocktakeStatus" AS ENUM ('DRAFT', 'COUNTING', 'SUBMITTED', 'APPROVED', 'POSTED', 'REJECTED', 'CANCELLED', 'FINALIZED');
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;

-- 2. BỔ SUNG CỘT MỚI CHO BẢNG INVENTORYMOVEMENT HIỆN HỮU
ALTER TABLE "InventoryMovement" ADD COLUMN IF NOT EXISTS "balanceBefore" DECIMAL(14, 4);
ALTER TABLE "InventoryMovement" ADD COLUMN IF NOT EXISTS "unitCost" DECIMAL(14, 2);
ALTER TABLE "InventoryMovement" ADD COLUMN IF NOT EXISTS "branchId" TEXT;
ALTER TABLE "InventoryMovement" ADD COLUMN IF NOT EXISTS "stocktakeSessionId" TEXT;
ALTER TABLE "InventoryMovement" ADD COLUMN IF NOT EXISTS "referenceType" TEXT;

-- Chuẩn hóa kiểu Decimal cho InventoryMovement
ALTER TABLE "InventoryMovement" ALTER COLUMN "quantity" TYPE DECIMAL(14, 4);
ALTER TABLE "InventoryMovement" ALTER COLUMN "balanceAfter" TYPE DECIMAL(14, 4);
ALTER TABLE "InventoryMovement" ALTER COLUMN "unitPrice" TYPE DECIMAL(14, 2);

-- Chuẩn hóa kiểu Decimal cho Ingredient và RecipeItem
ALTER TABLE "Ingredient" ALTER COLUMN "currentStock" TYPE DECIMAL(14, 4);
ALTER TABLE "Ingredient" ALTER COLUMN "minStockAlert" TYPE DECIMAL(14, 4);
ALTER TABLE "Ingredient" ALTER COLUMN "costPrice" TYPE DECIMAL(14, 2);
ALTER TABLE "RecipeItem" ALTER COLUMN "quantityNeeded" TYPE DECIMAL(14, 4);

-- 3. TẠO BẢNG PURCHASE ORDER VÀ CÁC MẶT HÀNG
CREATE TABLE IF NOT EXISTS "PurchaseOrder" (
    "id" TEXT NOT NULL,
    "poNumber" TEXT NOT NULL,
    "branchId" TEXT NOT NULL,
    "supplierId" TEXT,
    "supplierName" TEXT NOT NULL,
    "status" "PurchaseOrderStatus" NOT NULL DEFAULT 'DRAFT',
    "totalEstimatedAmount" DECIMAL(14, 2) NOT NULL DEFAULT 0,
    "totalActualAmount" DECIMAL(14, 2) NOT NULL DEFAULT 0,
    "expectedDate" TIMESTAMP(3),
    "notes" TEXT,
    "createdById" TEXT NOT NULL,
    "approvedById" TEXT,
    "approvedAt" TIMESTAMP(3),
    "completedById" TEXT,
    "completedAt" TIMESTAMP(3),
    "cancelledById" TEXT,
    "cancelledAt" TIMESTAMP(3),
    "cancelReason" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PurchaseOrder_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "PurchaseOrderItem" (
    "id" TEXT NOT NULL,
    "purchaseOrderId" TEXT NOT NULL,
    "ingredientId" TEXT NOT NULL,
    "expectedQty" DECIMAL(14, 4) NOT NULL,
    "receivedQty" DECIMAL(14, 4) NOT NULL DEFAULT 0,
    "unitPrice" DECIMAL(14, 2) NOT NULL,
    "unit" TEXT NOT NULL,
    "status" "PurchaseOrderItemStatus" NOT NULL DEFAULT 'PENDING',
    "notes" TEXT,

    CONSTRAINT "PurchaseOrderItem_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "PurchaseOrderReceipt" (
    "id" TEXT NOT NULL,
    "receiptNumber" TEXT NOT NULL,
    "purchaseOrderId" TEXT NOT NULL,
    "branchId" TEXT NOT NULL,
    "deliveryNoteNumber" TEXT,
    "status" "ReceiptStatus" NOT NULL DEFAULT 'RECEIVED',
    "receivedById" TEXT NOT NULL,
    "receivedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "notes" TEXT,
    "idempotencyKey" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PurchaseOrderReceipt_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "PurchaseOrderReceiptItem" (
    "id" TEXT NOT NULL,
    "receiptId" TEXT NOT NULL,
    "purchaseOrderItemId" TEXT NOT NULL,
    "ingredientId" TEXT NOT NULL,
    "receivedQty" DECIMAL(14, 4) NOT NULL,
    "rejectedQty" DECIMAL(14, 4) NOT NULL DEFAULT 0,
    "rejectionReason" TEXT,
    "actualUnitPrice" DECIMAL(14, 2) NOT NULL,
    "notes" TEXT,

    CONSTRAINT "PurchaseOrderReceiptItem_pkey" PRIMARY KEY ("id")
);

-- Chuẩn hóa kiểu Decimal cho PurchaseOrder, PurchaseOrderItem và PurchaseOrderReceiptItem
ALTER TABLE "PurchaseOrder" ALTER COLUMN "totalEstimatedAmount" TYPE DECIMAL(14, 2);
ALTER TABLE "PurchaseOrder" ALTER COLUMN "totalActualAmount" TYPE DECIMAL(14, 2);
ALTER TABLE "PurchaseOrderItem" ALTER COLUMN "expectedQty" TYPE DECIMAL(14, 4);
ALTER TABLE "PurchaseOrderItem" ALTER COLUMN "receivedQty" TYPE DECIMAL(14, 4);
ALTER TABLE "PurchaseOrderItem" ALTER COLUMN "unitPrice" TYPE DECIMAL(14, 2);
ALTER TABLE "PurchaseOrderReceiptItem" ALTER COLUMN "receivedQty" TYPE DECIMAL(14, 4);
ALTER TABLE "PurchaseOrderReceiptItem" ALTER COLUMN "rejectedQty" TYPE DECIMAL(14, 4);
ALTER TABLE "PurchaseOrderReceiptItem" ALTER COLUMN "actualUnitPrice" TYPE DECIMAL(14, 2);

-- 4. TẠO BẢNG TỒN KHO CHI NHÁNH (BRANCH INVENTORY)
CREATE TABLE IF NOT EXISTS "BranchInventory" (
    "id" TEXT NOT NULL,
    "branchId" TEXT NOT NULL,
    "ingredientId" TEXT NOT NULL,
    "currentStock" DECIMAL(14, 4) NOT NULL DEFAULT 0,
    "minStockAlert" DECIMAL(14, 4) NOT NULL DEFAULT 5,
    "averageCost" DECIMAL(14, 2) NOT NULL DEFAULT 0,
    "lastPurchasePrice" DECIMAL(14, 2),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "BranchInventory_pkey" PRIMARY KEY ("id")
);

-- 5. TẠO BẢNG PHIÊN KIỂM KÊ VÀ DÒNG KIỂM ĐẾM (STOCKTAKE)
CREATE TABLE IF NOT EXISTS "StocktakeSession" (
    "id" TEXT NOT NULL,
    "sessionNumber" TEXT NOT NULL,
    "branchId" TEXT NOT NULL,
    "status" "StocktakeStatus" NOT NULL DEFAULT 'DRAFT',
    "cutoffAt" TIMESTAMP(3),
    "startedAt" TIMESTAMP(3),
    "submittedAt" TIMESTAMP(3),
    "approvedAt" TIMESTAMP(3),
    "reopenedAt" TIMESTAMP(3),
    "postedAt" TIMESTAMP(3),
    "finalizedAt" TIMESTAMP(3),
    "createdById" TEXT NOT NULL,
    "submittedById" TEXT,
    "approvedById" TEXT,
    "reopenedById" TEXT,
    "postedById" TEXT,
    "finalizedById" TEXT,
    "totalItems" INTEGER NOT NULL DEFAULT 0,
    "totalVarianceQty" DECIMAL(14, 4) NOT NULL DEFAULT 0,
    "totalVarianceAmount" DECIMAL(14, 2) NOT NULL DEFAULT 0,
    "notes" TEXT,
    "rejectionReason" TEXT,
    "createIdempotencyKey" TEXT,
    "idempotencyKey" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "StocktakeSession_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "StocktakeItem" (
    "id" TEXT NOT NULL,
    "stocktakeSessionId" TEXT NOT NULL,
    "ingredientId" TEXT NOT NULL,
    "systemQtySnapshot" DECIMAL(14, 4) NOT NULL DEFAULT 0,
    "actualQty" DECIMAL(14, 4) NOT NULL DEFAULT 0,
    "varianceQty" DECIMAL(14, 4) NOT NULL DEFAULT 0,
    "unit" TEXT NOT NULL,
    "unitCostSnapshot" DECIMAL(14, 2) NOT NULL DEFAULT 0,
    "varianceAmount" DECIMAL(14, 2) NOT NULL DEFAULT 0,
    "notes" TEXT,

    CONSTRAINT "StocktakeItem_pkey" PRIMARY KEY ("id")
);

-- 6. TẠO INDEX VÀ UNIQUE CONSTRAINTS
CREATE UNIQUE INDEX IF NOT EXISTS "PurchaseOrder_poNumber_key" ON "PurchaseOrder"("poNumber");
CREATE INDEX IF NOT EXISTS "PurchaseOrder_branchId_status_idx" ON "PurchaseOrder"("branchId", "status");
CREATE INDEX IF NOT EXISTS "PurchaseOrder_poNumber_idx" ON "PurchaseOrder"("poNumber");
CREATE INDEX IF NOT EXISTS "PurchaseOrder_createdAt_idx" ON "PurchaseOrder"("createdAt");

CREATE UNIQUE INDEX IF NOT EXISTS "PurchaseOrderItem_purchaseOrderId_ingredientId_key" ON "PurchaseOrderItem"("purchaseOrderId", "ingredientId");
CREATE INDEX IF NOT EXISTS "PurchaseOrderItem_purchaseOrderId_idx" ON "PurchaseOrderItem"("purchaseOrderId");

CREATE UNIQUE INDEX IF NOT EXISTS "PurchaseOrderReceipt_receiptNumber_key" ON "PurchaseOrderReceipt"("receiptNumber");
CREATE UNIQUE INDEX IF NOT EXISTS "PurchaseOrderReceipt_idempotencyKey_key" ON "PurchaseOrderReceipt"("idempotencyKey");
CREATE INDEX IF NOT EXISTS "PurchaseOrderReceipt_purchaseOrderId_idx" ON "PurchaseOrderReceipt"("purchaseOrderId");
CREATE INDEX IF NOT EXISTS "PurchaseOrderReceipt_branchId_receivedAt_idx" ON "PurchaseOrderReceipt"("branchId", "receivedAt");

CREATE INDEX IF NOT EXISTS "PurchaseOrderReceiptItem_receiptId_idx" ON "PurchaseOrderReceiptItem"("receiptId");
CREATE INDEX IF NOT EXISTS "PurchaseOrderReceiptItem_purchaseOrderItemId_idx" ON "PurchaseOrderReceiptItem"("purchaseOrderItemId");

CREATE UNIQUE INDEX IF NOT EXISTS "BranchInventory_branchId_ingredientId_key" ON "BranchInventory"("branchId", "ingredientId");
CREATE INDEX IF NOT EXISTS "BranchInventory_branchId_idx" ON "BranchInventory"("branchId");
CREATE INDEX IF NOT EXISTS "BranchInventory_ingredientId_idx" ON "BranchInventory"("ingredientId");

CREATE UNIQUE INDEX IF NOT EXISTS "StocktakeSession_sessionNumber_key" ON "StocktakeSession"("sessionNumber");
CREATE UNIQUE INDEX IF NOT EXISTS "StocktakeSession_createIdempotencyKey_key" ON "StocktakeSession"("createIdempotencyKey") WHERE "createIdempotencyKey" IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS "StocktakeSession_idempotencyKey_key" ON "StocktakeSession"("idempotencyKey") WHERE "idempotencyKey" IS NOT NULL;
CREATE INDEX IF NOT EXISTS "StocktakeSession_branchId_status_idx" ON "StocktakeSession"("branchId", "status");
CREATE INDEX IF NOT EXISTS "StocktakeSession_sessionNumber_idx" ON "StocktakeSession"("sessionNumber");
CREATE INDEX IF NOT EXISTS "StocktakeSession_createdAt_idx" ON "StocktakeSession"("createdAt");

-- PARTIAL UNIQUE INDEX: Bắt buộc chỉ 1 phiên kiểm kê active mỗi chi nhánh
CREATE UNIQUE INDEX IF NOT EXISTS unique_active_stocktake_per_branch 
ON "StocktakeSession" ("branchId") 
WHERE "status" IN ('DRAFT', 'COUNTING', 'SUBMITTED', 'APPROVED');

CREATE UNIQUE INDEX IF NOT EXISTS "StocktakeItem_stocktakeSessionId_ingredientId_key" ON "StocktakeItem"("stocktakeSessionId", "ingredientId");
CREATE INDEX IF NOT EXISTS "StocktakeItem_stocktakeSessionId_idx" ON "StocktakeItem"("stocktakeSessionId");
CREATE INDEX IF NOT EXISTS "StocktakeItem_ingredientId_idx" ON "StocktakeItem"("ingredientId");

-- Index cho InventoryMovement
CREATE INDEX IF NOT EXISTS "InventoryMovement_branchId_createdAt_idx" ON "InventoryMovement"("branchId", "createdAt");
CREATE INDEX IF NOT EXISTS "InventoryMovement_referenceType_referenceId_idx" ON "InventoryMovement"("referenceType", "referenceId");

-- 7. THIẾT LẬP CÁC KHÓA NGOẠI (FOREIGN KEYS)
DO $$ BEGIN
    ALTER TABLE "InventoryMovement" ADD CONSTRAINT "InventoryMovement_branchId_fkey" FOREIGN KEY ("branchId") REFERENCES "Branch"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
    ALTER TABLE "PurchaseOrder" ADD CONSTRAINT "PurchaseOrder_branchId_fkey" FOREIGN KEY ("branchId") REFERENCES "Branch"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
    ALTER TABLE "PurchaseOrder" ADD CONSTRAINT "PurchaseOrder_supplierId_fkey" FOREIGN KEY ("supplierId") REFERENCES "Supplier"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
    ALTER TABLE "PurchaseOrder" ADD CONSTRAINT "PurchaseOrder_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
    ALTER TABLE "PurchaseOrder" ADD CONSTRAINT "PurchaseOrder_approvedById_fkey" FOREIGN KEY ("approvedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
    ALTER TABLE "PurchaseOrder" ADD CONSTRAINT "PurchaseOrder_completedById_fkey" FOREIGN KEY ("completedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
    ALTER TABLE "PurchaseOrder" ADD CONSTRAINT "PurchaseOrder_cancelledById_fkey" FOREIGN KEY ("cancelledById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
    ALTER TABLE "PurchaseOrderItem" ADD CONSTRAINT "PurchaseOrderItem_purchaseOrderId_fkey" FOREIGN KEY ("purchaseOrderId") REFERENCES "PurchaseOrder"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
    ALTER TABLE "PurchaseOrderItem" ADD CONSTRAINT "PurchaseOrderItem_ingredientId_fkey" FOREIGN KEY ("ingredientId") REFERENCES "Ingredient"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
    ALTER TABLE "PurchaseOrderReceipt" ADD CONSTRAINT "PurchaseOrderReceipt_purchaseOrderId_fkey" FOREIGN KEY ("purchaseOrderId") REFERENCES "PurchaseOrder"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
    ALTER TABLE "PurchaseOrderReceipt" ADD CONSTRAINT "PurchaseOrderReceipt_branchId_fkey" FOREIGN KEY ("branchId") REFERENCES "Branch"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
    ALTER TABLE "PurchaseOrderReceipt" ADD CONSTRAINT "PurchaseOrderReceipt_receivedById_fkey" FOREIGN KEY ("receivedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
    ALTER TABLE "PurchaseOrderReceiptItem" ADD CONSTRAINT "PurchaseOrderReceiptItem_receiptId_fkey" FOREIGN KEY ("receiptId") REFERENCES "PurchaseOrderReceipt"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
    ALTER TABLE "PurchaseOrderReceiptItem" ADD CONSTRAINT "PurchaseOrderReceiptItem_purchaseOrderItemId_fkey" FOREIGN KEY ("purchaseOrderItemId") REFERENCES "PurchaseOrderItem"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
    ALTER TABLE "PurchaseOrderReceiptItem" ADD CONSTRAINT "PurchaseOrderReceiptItem_ingredientId_fkey" FOREIGN KEY ("ingredientId") REFERENCES "Ingredient"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
    ALTER TABLE "BranchInventory" ADD CONSTRAINT "BranchInventory_branchId_fkey" FOREIGN KEY ("branchId") REFERENCES "Branch"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
    ALTER TABLE "BranchInventory" ADD CONSTRAINT "BranchInventory_ingredientId_fkey" FOREIGN KEY ("ingredientId") REFERENCES "Ingredient"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
    ALTER TABLE "StocktakeSession" ADD CONSTRAINT "StocktakeSession_branchId_fkey" FOREIGN KEY ("branchId") REFERENCES "Branch"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
    ALTER TABLE "StocktakeSession" ADD CONSTRAINT "StocktakeSession_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
    ALTER TABLE "StocktakeSession" ADD CONSTRAINT "StocktakeSession_submittedById_fkey" FOREIGN KEY ("submittedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
    ALTER TABLE "StocktakeSession" ADD CONSTRAINT "StocktakeSession_approvedById_fkey" FOREIGN KEY ("approvedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
    ALTER TABLE "StocktakeSession" ADD CONSTRAINT "StocktakeSession_reopenedById_fkey" FOREIGN KEY ("reopenedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
    ALTER TABLE "StocktakeSession" ADD CONSTRAINT "StocktakeSession_postedById_fkey" FOREIGN KEY ("postedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
    ALTER TABLE "StocktakeSession" ADD CONSTRAINT "StocktakeSession_finalizedById_fkey" FOREIGN KEY ("finalizedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
    ALTER TABLE "StocktakeItem" ADD CONSTRAINT "StocktakeItem_stocktakeSessionId_fkey" FOREIGN KEY ("stocktakeSessionId") REFERENCES "StocktakeSession"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
    ALTER TABLE "StocktakeItem" ADD CONSTRAINT "StocktakeItem_ingredientId_fkey" FOREIGN KEY ("ingredientId") REFERENCES "Ingredient"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN null; END $$;

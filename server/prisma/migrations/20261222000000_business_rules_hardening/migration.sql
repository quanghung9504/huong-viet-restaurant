-- =========================================================================
-- HƯƠNG VIỆT — BUSINESS RULES HARDENING MIGRATION
-- 1. Reservation idempotencyKey (@unique)
-- 2. Ingredient & BranchInventory expiryDate
-- 3. PostgreSQL CHECK constraints for stock, capacity, price, quantity
-- =========================================================================

ALTER TABLE "Reservation" ADD COLUMN IF NOT EXISTS "idempotencyKey" TEXT;
CREATE UNIQUE INDEX IF NOT EXISTS "Reservation_idempotencyKey_key" ON "Reservation"("idempotencyKey");

ALTER TABLE "Ingredient" ADD COLUMN IF NOT EXISTS "expiryDate" TIMESTAMP(3);
ALTER TABLE "BranchInventory" ADD COLUMN IF NOT EXISTS "expiryDate" TIMESTAMP(3);

-- Sanitize any legacy negative test rows before enforcing non-negative stock constraint
UPDATE "Ingredient" SET "currentStock" = 0 WHERE "currentStock" < 0;
UPDATE "BranchInventory" SET "currentStock" = 0 WHERE "currentStock" < 0;

DO $$ BEGIN
  ALTER TABLE "BranchInventory" ADD CONSTRAINT "chk_branch_inventory_nonnegative" CHECK ("currentStock" >= 0);
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  ALTER TABLE "Ingredient" ADD CONSTRAINT "chk_ingredient_nonnegative" CHECK ("currentStock" >= 0);
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  ALTER TABLE "RestaurantTable" ADD CONSTRAINT "chk_table_capacity_positive" CHECK ("capacity" > 0);
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  ALTER TABLE "MenuItem" ADD CONSTRAINT "chk_menuitem_price_positive" CHECK ("basePrice" > 0);
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  ALTER TABLE "OrderItem" ADD CONSTRAINT "chk_orderitem_qty_positive" CHECK ("quantity" >= 1);
EXCEPTION WHEN duplicate_object THEN null; END $$;

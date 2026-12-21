# CHECKPOINT 3.1H — MIGRATION REHEARSAL REPORT
## HƯƠNG VIỆT RMS — CONTROLLED MIGRATION REHEARSAL ON TEST/STAGING DATABASE
### Chế độ thực thi: STRICT DATABASE ISOLATION — ZERO PRODUCTION DATA LOSS

**Dự án:** Hệ thống Quản lý Nhà hàng & Đặt bàn Trực tuyến Hương Việt RMS  
**Mục tiêu:** Diễn tập và xác minh tập lệnh migration tăng trưởng trên môi trường `restaurant_test_db`.  
**Database Test:** `restaurant_test_db` (PostgreSQL 5432, 100% độc lập, được xác minh qua `SELECT current_database()`)  
**Database Production:** `restaurant_db` (TUYỆT ĐỐI KHÔNG CHẠM VÀO, ZERO DDL/DML)  
**Tập lệnh Migration:** `server/prisma/migrations/20261127000000_phase2_phase3_branch_inventory_foundation/migration.sql`  
**Kích thước & Cấu trúc:** 85 câu lệnh SQL nguyên tử, 100% Idempotent.

---

## 1. PHẠM VI MIGRATION (MIGRATION SCOPE)

Tập lệnh migration tăng trưởng bao gồm đầy đủ 10 nhóm thay đổi cấu trúc dữ liệu:
1. **ENUM mới & Mở rộng:**
   - Mở rộng `InventoryMovementType` thêm giá trị `'OPENING_BALANCE'`.
   - Tạo mới `PurchaseOrderStatus` (`DRAFT`, `SUBMITTED`, `APPROVED`, `PARTIALLY_RECEIVED`, `COMPLETED`, `CANCELLED`).
   - Tạo mới `PurchaseOrderItemStatus` (`PENDING`, `PARTIALLY_RECEIVED`, `COMPLETED`, `CANCELLED`).
   - Tạo mới `ReceiptStatus` (`RECEIVED`, `CANCELLED`).
   - Tạo mới `StocktakeStatus` (`DRAFT`, `COUNTING`, `SUBMITTED`, `APPROVED`, `POSTED`, `REJECTED`, `CANCELLED`, `FINALIZED`).
2. **Nâng cấp bảng hiện hữu `InventoryMovement`:**
   - Thêm cột `balanceBefore` (`Decimal(14,4)`).
   - Thêm cột `unitCost` (`Decimal(14,2)`).
   - Thêm cột `branchId` (`TEXT`, FK -> `Branch.id`).
   - Thêm cột `stocktakeSessionId` (`TEXT`).
   - Thêm cột `referenceType` (`TEXT`).
   - Ép kiểu chuẩn: `quantity` (14,4), `balanceAfter` (14,4), `unitPrice` (14,2).
3. **Nâng cấp chuẩn Decimal bảng `Ingredient` & `RecipeItem`:**
   - `Ingredient.currentStock` -> `Decimal(14,4)`.
   - `Ingredient.minStockAlert` -> `Decimal(14,4)`.
   - `Ingredient.costPrice` -> `Decimal(14,2)`.
   - `RecipeItem.quantityNeeded` -> `Decimal(14,4)`.
4. **Tạo bảng Mua hàng `PurchaseOrder` & `PurchaseOrderItem`:**
   - Đầy đủ thông tin chi nhánh, nhà cung cấp, trạng thái, người tạo, người duyệt, người đóng, người hủy.
   - Các trường tiền và số lượng: `totalEstimatedAmount` (14,2), `totalActualAmount` (14,2), `expectedQty` (14,4), `receivedQty` (14,4), `unitPrice` (14,2).
5. **Tạo bảng Biên bản nhận hàng `PurchaseOrderReceipt` & `PurchaseOrderReceiptItem`:**
   - `receiptNumber`, `purchaseOrderId`, `branchId`, `deliveryNoteNumber`, `receivedById`, `idempotencyKey`.
   - `receivedQty` (14,4), `rejectedQty` (14,4), `actualUnitPrice` (14,2).
6. **Tạo bảng Tồn kho chi nhánh `BranchInventory`:**
   - `branchId`, `ingredientId`, `currentStock` (14,4), `minStockAlert` (14,4), `averageCost` (14,2), `lastPurchasePrice` (14,2).
   - Ràng buộc duy nhất `UNIQUE(branchId, ingredientId)`.
7. **Tạo bảng Phiên kiểm kê `StocktakeSession` & `StocktakeItem`:**
   - Chuỗi trạng thái đầy đủ, `totalVarianceQty` (14,4), `totalVarianceAmount` (14,2).
   - `createIdempotencyKey`, `idempotencyKey`.
   - Dòng kiểm đếm `StocktakeItem` với `systemQtySnapshot` (14,4), `actualQty` (14,4), `varianceQty` (14,4), `unitCostSnapshot` (14,2), `varianceAmount` (14,2).
8. **Partial Unique Index chống Race Condition:**
   - `CREATE UNIQUE INDEX unique_active_stocktake_per_branch ON "StocktakeSession" ("branchId") WHERE "status" IN ('DRAFT', 'COUNTING', 'SUBMITTED', 'APPROVED');`
9. **Khóa ngoại toàn diện (Foreign Keys):**
   - 17 ràng buộc Foreign Key với quy tắc `ON DELETE RESTRICT` và `CASCADE` tương ứng.
10. **Chỉ mục hiệu năng (Performance Indexes):**
    - Đầy đủ các chỉ mục tìm kiếm theo `branchId`, `createdAt`, `status`, `idempotencyKey`.

---

## 2. KẾT QUẢ THỰC THI DIỄN TẬP (REHEARSAL EXECUTION LOG)

```text
=== STEP 1: VERIFY CURRENT DATABASE ===
Current DB: restaurant_test_db (Xác minh an toàn 100%)

=== STEP 2: LOAD MIGRATION SQL ===
Loaded migration SQL: 85 individual statements

=== STEP 3: APPLY STATEMENTS ON TEST DB ===
Successfully applied all 85 statements!

=== STEP 4: VERIFY TABLES AFTER MIGRATION ===
Total Tables in restaurant_test_db: 34
Table BranchInventory exists: true
Table StocktakeSession exists: true
Table StocktakeItem exists: true
Table PurchaseOrder exists: true
Table PurchaseOrderItem exists: true
Table PurchaseOrderReceipt exists: true
Table PurchaseOrderReceiptItem exists: true

=== STEP 5: VERIFY PARTIAL UNIQUE INDEX ===
Partial Unique Index found: true
Index definition: CREATE UNIQUE INDEX unique_active_stocktake_per_branch ON public."StocktakeSession" USING btree ("branchId") WHERE (status = ANY (ARRAY['DRAFT'::"StocktakeStatus", 'COUNTING'::"StocktakeStatus", 'SUBMITTED'::"StocktakeStatus", 'APPROVED'::"StocktakeStatus"]))

=== STEP 6: VERIFY DECIMAL PRECISION & SCALE ===
- BranchInventory: averageCost (14,2), currentStock (14,4), lastPurchasePrice (14,2), minStockAlert (14,4)
- PurchaseOrderItem: expectedQty (14,4), receivedQty (14,4), unitPrice (14,2)
- PurchaseOrderReceiptItem: actualUnitPrice (14,2), receivedQty (14,4), rejectedQty (14,4)
- StocktakeItem: actualQty (14,4), systemQtySnapshot (14,4), unitCostSnapshot (14,2), varianceAmount (14,2), varianceQty (14,4)

=== STEP 7: TEST RE-RUNNING MIGRATION (IDEMPOTENCY) ===
Re-running 85 statements...
SUCCESS: Migration is 100% idempotent and re-runnable!
```

---

## 3. KẾT LUẬN & ĐÁNH GIÁ MỨC ĐỘ SẴN SÀNG

1. **Khả năng thực thi:** Tập lệnh migration 85 câu lệnh SQL chạy hoàn hảo trên PostgreSQL, không gặp bất kỳ xung đột kiểu dữ liệu, index hay foreign key.
2. **Tính lũy tiến & Bền vững (Idempotency):** Chạy lại tập lệnh lần thứ hai trên database đã có bảng thành công 100% nhờ cấu trúc `IF NOT EXISTS` và khối ngoại lệ `DO $$ BEGIN ... EXCEPTION WHEN duplicate_object THEN null; END $$;`.
3. **Bảo toàn dữ liệu Production:** Chưa áp dụng lên `restaurant_db`. Mọi kiểm thử diễn tập đều được cô lập tuyệt đối trên `restaurant_test_db`.
4. **Nghiệm thu Checkpoint 3.1H:** **PASS — SẴN SÀNG CHO GIAI ĐOẠN TRIỂN KHAI CHECKPOINT 3.2.**

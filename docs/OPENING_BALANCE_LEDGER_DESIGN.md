# THIẾT KẾ SỔ CÁI SỐ DƯ ĐẦU KỲ (OPENING BALANCE LEDGER DESIGN)
## HỆ THỐNG QUẢN LÝ NHÀ HÀNG & ĐẶT BÀN TRỰC TUYẾN HƯƠNG VIỆT RMS
### CHECKPOINT 3.3 — DATA CUTOVER & LEDGER ARCHITECTURE SPECIFICATION v1.0

**Tác giả:** Tổ Kiến trúc Hệ thống & DBA Hương Việt RMS  
**Chế độ:** SPECIFICATION & AUDIT DESIGN — ZERO MUTATION IN CHECKPOINT 3.3  
**Trạng thái phê duyệt:** DRAFT FOR STAKEHOLDER REVIEW  

---

## 1. TỔNG QUAN VÀ MỤC ĐÍCH

Khi chuyển đổi từ mô hình quản lý tồn kho tập trung (`Ingredient.currentStock` đơn nhất) sang mô hình quản lý kho độc lập theo chi nhánh (`BranchInventory`), hệ thống đòi hỏi một cơ chế khởi tạo số dư đầu kỳ (Opening Balance) đảm bảo:

1. **Tuân thủ chuẩn mực kế toán (VAS 02 / IAS 2 - Hàng tồn kho):** Không được tạo tài sản ảo, không nhân đôi số lượng tồn kho giữa các chi nhánh, phản ánh đúng thực tế kiểm kê vật lý.
2. **Bất biến và Kiểm toán được (Audit Trail & Immutability):** Mọi số dư đầu kỳ đều phải xuất phát từ một giao dịch biến động kho (`InventoryMovement`) có căn cứ pháp lý, người phê duyệt, và thời điểm chốt số liệu.
3. **Chống ghi trùng tuyệt đối (Transaction Idempotency):** Đảm bảo việc chạy lại script hoặc lỗi mạng không thể làm nhân đôi hoặc cộng dồn số dư đầu kỳ.
4. **Cô lập theo chi nhánh (Branch Isolation):** Mỗi chi nhánh (`HV-Q1`, `HV-Q3`) có một sổ cái số dư đầu kỳ riêng biệt, không can thiệp chéo.

---

## 2. PHÂN TÍCH SCHEMA VÀ ENUM DATABASE

### 2.1. Enum `InventoryMovementType`
Trong Prisma Schema (`server/prisma/schema.prisma`) và Migration DDL `20261127000000_phase2_phase3_branch_inventory_foundation`:

```prisma
enum InventoryMovementType {
  OPENING_BALANCE  // Số dư đầu kỳ chốt từ kiểm kê
  IMPORT           // Nhập hàng từ nhà cung cấp
  EXPORT_RECIPE    // Xuất kho theo định lượng món bán ra
  EXPORT_SPOILAGE  // Xuất hủy hàng hỏng / hết hạn
  ADJUSTMENT       // Cân chỉnh sau khi kiểm kê
}
```

* **Câu lệnh DDL trong Migration (Statement 8):**
  ```sql
  ALTER TYPE "InventoryMovementType" ADD VALUE IF NOT EXISTS 'OPENING_BALANCE';
  ```
* **Kết luận Schema:** Hệ thống đã định nghĩa chính thức giá trị enum `OPENING_BALANCE`. Không cần sử dụng các giá trị đại diện như `IMPORT` hay `ADJUSTMENT` cho số dư đầu kỳ.

### 2.2. Các bảng dữ liệu mục tiêu (Target Tables)

#### Bảng 1: `BranchInventory` (Tồn kho tức thời theo chi nhánh)
| Tên cột | Kiểu dữ liệu | Quy tắc giá trị số dư đầu kỳ |
| :--- | :--- | :--- |
| `id` | `UUID / TEXT` | Tự sinh (Gen UUID v4) |
| `branchId` | `TEXT` | `branch-001` (`HV-Q1`) hoặc `branch-002` (`HV-Q3`) |
| `ingredientId` | `TEXT` | Mã định danh của 376 nguyên liệu trong `Ingredient` |
| `currentStock` | `DECIMAL(14,4)` | Gán bằng `acceptedOpeningQuantity` từ biên bản kiểm kê |
| `minStockAlert`| `DECIMAL(14,4)` | Kế thừa từ `Ingredient.minStockAlert` (mặc định 5.0000) |
| `averageCost` | `DECIMAL(14,2)` | Gán bằng `actualUnitCost` từ biên bản kiểm kê |
| `lastPurchasePrice` | `DECIMAL(14,2)` | Gán bằng `actualUnitCost` |
| `updatedAt` | `TIMESTAMP` | Thời điểm chốt Cutover |

#### Bảng 2: `InventoryMovement` (Sổ cái lịch sử biến động kho)
| Tên cột | Kiểu dữ liệu | Quy tắc giá trị số dư đầu kỳ |
| :--- | :--- | :--- |
| `id` | `UUID / TEXT` | Tự sinh (Gen UUID v4) |
| `ingredientId` | `TEXT` | ID nguyên liệu kiểm kê |
| `branchId` | `TEXT` | ID chi nhánh tương ứng |
| `type` | `InventoryMovementType` | Hằng số `'OPENING_BALANCE'` |
| `quantity` | `DECIMAL(14,4)` | Bằng `acceptedOpeningQuantity` ($\ge 0$) |
| `balanceBefore` | `DECIMAL(14,4)` | Luôn là `0.0000` (kho mới thành lập trên hệ thống) |
| `balanceAfter` | `DECIMAL(14,4)` | Bằng `acceptedOpeningQuantity` |
| `unitCost` | `DECIMAL(14,2)` | Đơn giá vốn thực tế tại thời điểm kiểm kê |
| `unitPrice` | `DECIMAL(14,2)` | Đơn giá vốn thực tế tại thời điểm kiểm kê |
| `reason` | `TEXT` | `'Chốt số dư đầu kỳ kiểm kê vật lý Cutover Checkpoint 3.3'` |
| `referenceType`| `TEXT` | `'OPENING_BALANCE'` |
| `referenceId` | `TEXT` | `'OPB-' || branchCode || '-' || cutoverDate` |
| `createdById` | `TEXT` | ID tài khoản Kế toán trưởng hoặc Super Admin duyệt |
| `createdAt` | `TIMESTAMP` | Thời điểm ghi sổ số dư đầu kỳ |

---

## 3. CƠ CHẾ CHỐNG GHI TRÙNG (IDEMPOTENCY & UNIQUENESS)

Hệ thống tận dụng chỉ mục duy nhất kết hợp trên `InventoryMovement` được tạo bởi migration:

```sql
CREATE UNIQUE INDEX "InventoryMovement_referenceType_referenceId_ingredientId_key" 
ON "InventoryMovement"("referenceType", "referenceId", "ingredientId");
```

### Quy tắc đặt mã `referenceId`:
$$\text{referenceId} = \text{"OPB-"} + \text{branchCode} + \text{"-"} + \text{YYYYMMDD}$$

* **Ví dụ cho HV-Q1:** `OPB-HV-Q1-20261128`
* **Ví dụ cho HV-Q3:** `OPB-HV-Q3-20261128`

### Hệ quả bảo vệ:
1. Trong cùng một đợt cutover ngày `2026-11-28`, mỗi nguyên liệu (`ingredientId`) tại một chi nhánh chỉ có duy nhất **MỘT** bản ghi `InventoryMovement` với `referenceType = 'OPENING_BALANCE'`.
2. Nếu DBA chạy lại script lần 2 do timeout hoặc sự cố mạng, PostgreSQL sẽ lập tức bắn lỗi vi phạm ràng buộc khoá duy nhất (`unique_violation - 23505`).
3. Mệnh đề `ON CONFLICT ("branchId", "ingredientId") DO UPDATE` hoặc `DO NOTHING` trên bảng `BranchInventory` đảm bảo không sinh dòng trùng lặp.

---

## 4. MẪU SCRIPT SQL GHI SỔ NGUYÊN TỬ (ATOMIC CUTOVER SQL PATTERN)

Khi đã có file dữ liệu kiểm kê vật lý được ký duyệt, script nạp số dư đầu kỳ sẽ chạy theo mô hình Transaction nguyên tử có Advisory Lock:

```sql
-- =========================================================================
-- HƯƠNG VIỆT RMS — ATOMIC OPENING BALANCE LEDGER INSERTION TEMPLATE
-- EXECUTION WINDOW: MAINTENANCE WINDOW (02:00 - 04:00 AM)
-- =========================================================================

BEGIN;

-- 1. Thiết lập lock timeout nghiêm ngặt
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '60s';

-- 2. Chiếm Advisory Lock trên phân hệ kho của từng chi nhánh
-- Hash 301 cho HV-Q1, Hash 302 cho HV-Q3
SELECT pg_advisory_xact_lock(hashtext('OPENING_BALANCE_BRANCH_HV_Q1'));

-- 3. Tạo bảng tạm chứa dữ liệu đã kiểm kê và đối soát phê duyệt
CREATE TEMP TABLE temp_opening_balance (
    ingredient_id TEXT NOT NULL,
    ingredient_code TEXT NOT NULL,
    accepted_qty DECIMAL(14,4) NOT NULL CHECK (accepted_qty >= 0),
    unit_cost DECIMAL(14,2) NOT NULL CHECK (unit_cost >= 0),
    branch_id TEXT NOT NULL,
    branch_code TEXT NOT NULL
) ON COMMIT DROP;

-- (Dữ liệu 376 dòng được nạp từ file Excel đã kiểm kê và ký duyệt)
-- INSERT INTO temp_opening_balance VALUES (...);

-- 4. Cập nhật hoặc Khởi tạo tồn kho chi nhánh (BranchInventory)
INSERT INTO "BranchInventory" (
    "id",
    "branchId",
    "ingredientId",
    "currentStock",
    "minStockAlert",
    "averageCost",
    "lastPurchasePrice",
    "createdAt",
    "updatedAt"
)
SELECT 
    gen_random_uuid(),
    t.branch_id,
    t.ingredient_id,
    t.accepted_qty,
    COALESCE(i."minStockAlert", 5.0000),
    t.unit_cost,
    t.unit_cost,
    NOW(),
    NOW()
FROM temp_opening_balance t
JOIN "Ingredient" i ON t.ingredient_id = i."id"
ON CONFLICT ("branchId", "ingredientId") 
DO UPDATE SET
    "currentStock" = EXCLUDED."currentStock",
    "averageCost" = EXCLUDED."averageCost",
    "lastPurchasePrice" = EXCLUDED."lastPurchasePrice",
    "updatedAt" = NOW();

-- 5. Ghi sổ cái biến động kho (InventoryMovement)
INSERT INTO "InventoryMovement" (
    "id",
    "ingredientId",
    "branchId",
    "type",
    "quantity",
    "balanceBefore",
    "balanceAfter",
    "unitPrice",
    "unitCost",
    "reason",
    "referenceType",
    "referenceId",
    "createdById",
    "createdAt"
)
SELECT 
    gen_random_uuid(),
    t.ingredient_id,
    t.branch_id,
    'OPENING_BALANCE'::"InventoryMovementType",
    t.accepted_qty,
    0.0000,
    t.accepted_qty,
    t.unit_cost,
    t.unit_cost,
    'Chốt số dư đầu kỳ kiểm kê vật lý Cutover Checkpoint 3.3',
    'OPENING_BALANCE',
    'OPB-' || t.branch_code || '-' || TO_CHAR(NOW(), 'YYYYMMDD'),
    'user-chief-accountant-001',
    NOW()
FROM temp_opening_balance t;

-- 6. Kiểm tra đối soát tức thời trước khi COMMIT
DO $$
DECLARE
    v_inserted_items INT;
    v_total_stock DECIMAL(14,4);
BEGIN
    SELECT COUNT(*), SUM("currentStock") 
    INTO v_inserted_items, v_total_stock
    FROM "BranchInventory"
    WHERE "branchId" = (SELECT branch_id FROM temp_opening_balance LIMIT 1);

    IF v_inserted_items != 376 THEN
        RAISE EXCEPTION 'ĐỐI SOÁT THẤT BẠI: Chi nhánh chưa đủ 376 nguyên liệu (Thực tế: %)', v_inserted_items;
    END IF;

    RAISE NOTICE 'ĐỐI SOÁT THÀNH CÔNG: Đã ghi nhận % nguyên liệu, tổng tồn: %', v_inserted_items, v_total_stock;
END $$;

COMMIT;
```

---

## 5. NGUYÊN TẮC KIỂM TOÁN VÀ ĐIỀU CHỈNH SAU CUTOVER (POST-CUTOVER GOVERNANCE)

1. **Tính bất biến của Opening Balance:**
   * Sau khi giao dịch Cutover `COMMIT`, tuyệt đối không được phép chạy lệnh `UPDATE` hoặc `DELETE` trực tiếp trên các dòng `InventoryMovement` có `referenceType = 'OPENING_BALANCE'`.
2. **Xử lý sai sót phát hiện sau Cutover:**
   * Nếu phát hiện kiểm đếm sai hoặc bỏ sót sau khi đã mở lại hệ thống kinh doanh, nhân viên kho không được sửa số dư đầu kỳ.
   * Phải lập biên bản kiểm kê bổ sung, tạo một phiên kiểm kê mới (`StocktakeSession`) với loại cân chỉnh `ADJUSTMENT` theo đúng quy trình phân quyền cấp quản lý (Four-Eyes Principle).
3. **Báo cáo đối soát độc lập:**
   * Kế toán kho có thể trích xuất toàn bộ số dư đầu kỳ bất kỳ lúc nào bằng truy vấn:
     ```sql
     SELECT 
         b.code AS branch_code,
         i.code AS ingredient_code,
         i.name AS ingredient_name,
         m.quantity AS opening_qty,
         m."unitCost" AS unit_cost,
         (m.quantity * m."unitCost") AS opening_value,
         m."createdAt" AS recorded_at
     FROM "InventoryMovement" m
     JOIN "Branch" b ON m."branchId" = b.id
     JOIN "Ingredient" i ON m."ingredientId" = i.id
     WHERE m."referenceType" = 'OPENING_BALANCE'
     ORDER BY b.code, i.code;
     ```

---

## 6. KẾT LUẬN THIẾT KẾ

Thiết kế Sổ cái Số dư Đầu kỳ trên đây đáp ứng 100% tiêu chí an toàn:
* Hoàn toàn đồng nhất với migration `20261127000000_phase2_phase3_branch_inventory_foundation`.
* Tận dụng tối đa ràng buộc duy nhất và Advisory Lock để ngăn ngừa race condition.
* Cách ly tuyệt đối dữ liệu giữa `HV-Q1` và `HV-Q3`.
* Sẵn sàng áp dụng ngay khi nhận được file kiểm kê thực tế có chữ ký phê duyệt.

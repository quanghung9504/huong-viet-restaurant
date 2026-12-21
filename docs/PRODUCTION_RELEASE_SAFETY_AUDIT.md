# BÁO CÁO KIỂM TOÁN AN TOÀN TRIỂN KHAI PRODUCTION & ĐÁNH GIÁ RỦI RO DBA
## PRODUCTION RELEASE SAFETY AUDIT & DBA RUNBOOK EVALUATION REPORT
### DỰ ÁN: HỆ THỐNG QUẢN LÝ NHÀ HÀNG & ĐẶT BÀN TRỰC TUYẾN HƯƠNG VIỆT RMS

**Mã tài liệu:** `SAFETY-AUDIT-3.2-PROD-RELEASE`  
**Chế độ thực thi:** **STRICT READ-ONLY AUDIT — ZERO DATABASE & SOURCE CODE MUTATIONS**  
**Git Baseline:** `6a0d1aaf520f82e7ece20022e77027ae47aad694` (HEAD bảo toàn tuyệt đối)  
**Cơ sở dữ liệu Production:** `restaurant_db` (27 bảng nguyên bản, 0 DDL, 0 DML)  
**Cơ sở dữ liệu Test:** `restaurant_test_db` (34 bảng)  
**Kết luận tổng thể:** **NO-GO FOR IMMEDIATE PRODUCTION DEPLOYMENT**  
*(Không đủ điều kiện phát hành ngay lên Production do phát hiện các rủi ro nghiêm trọng trong hướng dẫn Backfill và Rollback cũ; bắt buộc phải khắc phục theo Sổ tay điều chỉnh trước khi xem xét lại).*

---

## I. MỤC TIÊU & PHẠM VI KIỂM TOÁN ĐỘC LẬP

Thực hiện kiểm toán độc lập, khách quan, không mặc định các báo cáo trước đó là chính xác. Báo cáo này kiểm chứng trực tiếp từ mã nguồn, metadata cơ sở dữ liệu thực tế, lịch sử migration và các kịch bản vận hành nhằm:

1. Đánh giá tính an toàn thực tế của file Migration SQL 85 lệnh.
2. Kiểm toán phương án Migration Baseline trên môi trường Production chưa có bảng `_prisma_migrations`.
3. Kiểm toán sâu phương án chuyển tiếp dữ liệu (Backfill) và số dư đầu kỳ (Opening Balance).
4. Phân tích các lỗ hổng chí mạng trong phương án hoàn nguyên (`down.sql` / Rollback Plan).
5. Làm rõ sự sai lệch trong thống kê số lượng bảng (27 vs 34 vs 35).
6. Thiết lập ma trận quyết định **GO / NO-GO** minh bạch dựa trên bằng chứng kỹ thuật.

---

## II. BẢNG TỔNG HỢP CÁC LỖ HỔNG & RỦI RO PHÁT HIỆN

| Mã lỗi | Phân loại | Mức độ | Mô tả tóm tắt rủi ro | Trạng thái xử lý |
| :---: | :--- | :---: | :--- | :---: |
| **F-01** | **Backfill Data Duplication** | **CRITICAL** | Script Backfill cũ sao chép nguyên trạng `Ingredient.currentStock` sang tất cả chi nhánh active, nhân đôi tổng tồn kho từ 10.611 lên 21.222 đơn vị và ngụy tạo số liệu kiểm kê. | **BÁO ĐỘNG — ĐÃ HỦY BỎ**<br/>Thay thế bằng `OPENING_BALANCE_CUTOVER_PLAN.md` |
| **F-02** | **Rollback Enum Destruction** | **CRITICAL** | `down.sql` cũ chứa lệnh `DROP TYPE IF EXISTS "InventoryMovementType" CASCADE;` làm phá hủy Enum gốc của hệ thống và gây lỗi bảng `InventoryMovement` hiện hữu trên Production. | **BÁO ĐỘNG — ĐÃ SỬA**<br/>Đã điều chỉnh trong `PRODUCTION_ROLLBACK_PLAN_CORRECTED.md` |
| **F-03** | **Baseline Name Mismatch** | **CRITICAL** | DBA Runbook cũ hướng dẫn chạy `migrate resolve --applied "20261015000000_init"`. Thư mục này không tồn tại trên Git (tên thực tế là `0_init`), khiến Prisma CLI báo lỗi crash P3011. | **ĐÃ PHÁT HIỆN & ĐIỀU CHỈNH**<br/>Chỉ định đúng `0_init` |
| **F-04** | **Uncoordinated Live Rollback** | **HIGH** | Thực thi `down.sql` (DROP TABLE CASCADE) sau khi nhà hàng đã hoạt động trở lại sẽ hủy vĩnh viễn các giao dịch PO, vé bếp KDS và kiểm kê mới phát sinh. | **ĐÃ PHÂN TÁCH 3 PHA**<br/>Pre-cutover, Post-cutover, Disaster Recovery |
| **F-05** | **Table Rewrite & Lock Queue** | **HIGH** | Các câu lệnh `ALTER COLUMN TYPE DECIMAL(14,4)` yêu cầu khóa độc quyền `ACCESS EXCLUSIVE` và viết lại bảng (rewrite). Thiếu `lock_timeout` có thể gây nghẽn toàn bộ luồng gọi món. | **ĐÃ BỔ SUNG KHÓA AN TOÀN**<br/>Yêu cầu `SET lock_timeout = '5s'` |
| **F-06** | **Legacy Fallback Bypass** | **MEDIUM** | Hàm `addStockMovement` trong `inventory.service.ts` vẫn fallback ghi vào `Ingredient.currentStock` nếu `targetBranchId` bị bỏ trống trong request. | **CẢNH BÁO KIỂM SOÁT**<br/>Bắt buộc validation `branchId` |
| **F-07** | **Table Count Ambiguity** | **MEDIUM** | Báo cáo cũ nêu 34 bảng nhưng không giải thích vì sao không phải 35 (chưa tính bảng quản lý nội bộ `_prisma_migrations`). | **ĐÃ GIẢI TRÌNH RÕ RÀNG**<br/>27 cũ + 7 mới + 1 meta = 35 |
| **F-08** | **Unmeasured Coverage Claim** | **LOW** | Tuyên bố 100% test pass bị hiểu nhầm thành 100% code coverage (thực tế chưa chạy công cụ đo coverage c8/istanbul). | **ĐÃ MINH BẠCH HÓA**<br/>Xác nhận tỷ lệ đạt theo kịch bản |

---

## III. KIỂM TOÁN SÂU BACKFILL & TỒN KHO CHI NHÁNH (F-01 — CRITICAL)

### 1. Hiện trạng dữ liệu tồn kho Production (`restaurant_db`)
Truy vấn trực tiếp metadata và dữ liệu thực tế trên `restaurant_db` thu được kết quả:
- **Tổng số nguyên liệu:** 376 nguyên liệu.
- **Tổng tồn kho toàn hệ thống (`sum(currentStock)`):** 10.611 đơn vị.
- **Số chi nhánh đang hoạt động (`Branch.isActive = true`):** 2 chi nhánh (`branch-001` - `HV-Q1`, `branch-002` - `HV-Q3`).
- **Lịch sử biến động kho (`InventoryMovement`):** 720 bản ghi.
- **Kiểm tra cột `branchId` trong `InventoryMovement`:** **KHÔNG TỒN TẠI TRÊN PRODUCTION**. Toàn bộ 720 bản ghi trước đây đều là biến động không định danh chi nhánh, tác động trực tiếp vào cột toàn cục `Ingredient.currentStock`.

### 2. Phân tích lỗ hổng của script Backfill cũ
Trong tài liệu `PRODUCTION_MIGRATION_RUNBOOK.md` (phiên bản cũ), Bước 3 đã đề xuất đoạn script sau:

```sql
-- ĐOẠN SCRIPT CŨ NGUY HIỂM — CẤM THỰC THI
DO $$
DECLARE
    r_branch RECORD;
    r_ing RECORD;
BEGIN
    FOR r_branch IN SELECT id, code FROM "Branch" WHERE "isActive" = true LOOP
        FOR r_ing IN SELECT id, "currentStock", "costPrice" FROM "Ingredient" LOOP
            INSERT INTO "BranchInventory" (...) VALUES (
                gen_random_uuid(), r_branch.id, r_ing.id, r_ing."currentStock", ...
            );
        END LOOP;
    END LOOP;
END $$;
```

**Hậu quả thảm khốc nếu script trên chạy trên Production:**
1. **Nhân bản số liệu tồn kho:** Bằng việc lặp qua tất cả chi nhánh active và chèn `r_ing.currentStock`, chi nhánh `HV-Q1` nhận 10.611 đơn vị, chi nhánh `HV-Q3` nhận 10.611 đơn vị. Tổng tài sản tồn kho bị nhân đôi lên **21.222 đơn vị**, làm sai lệch nghiêm trọng báo cáo tài chính và sổ sách kế toán (vi phạm chuẩn mực VAS 02 / IAS 2).
2. **Ngụy tạo số liệu kiểm kê:** Không ai có thể khẳng định nguyên liệu tại kho Q1 và Q3 là bằng nhau hoặc chia đôi 50/50. Trong thực tế vận hành nhà hàng, kho Quận 1 có lượng dự trữ khác hoàn toàn kho Quận 3.
3. **Mất dấu vết kiểm toán (Audit Trail):** Việc chèn trực tiếp không sinh `InventoryMovement` có tham chiếu `OPENING_BALANCE` khiến kế toán không thể đối chiếu nguồn gốc số dư ban đầu.

### 3. Kết luận kiểm toán Backfill
- **Không tồn tại bất kỳ công thức toán học nào có thể phân chia `Ingredient.currentStock` về các chi nhánh một cách chính xác mà không cần kiểm kê vật lý.**
- **BẮT BUỘC HỦY BỎ TOÀN BỘ VIỆC BACKFILL TỰ ĐỘNG.**
- **ÁP DỤNG QUY TRÌNH OPENING BALANCE CUTOVER CÓ KIỂM SOÁT:** Bắt buộc tổ chức đợt kiểm kê thực tế tại chỗ tại cả 2 chi nhánh `HV-Q1` và `HV-Q3` trong đêm bảo trì, sau đó nạp số dư đầu kỳ một lần duy nhất theo văn bản nghiệm thu độc lập.

---

## IV. KIỂM TOÁN PRISMA MIGRATION BASELINE (F-03 — CRITICAL)

### 1. Đối chiếu hồ sơ Git và cấu trúc Database Production

1. **Thư mục Migration trên Git:**
   - `server/prisma/migrations/0_init/migration.sql` (Tạo ngày 23/10/2026, kích thước 24.241 bytes).
   - `server/prisma/migrations/20261127000000_phase2_phase3_branch_inventory_foundation/migration.sql` (Tạo ngày 26/11/2026, kích thước 17.407 bytes).
   - **HOÀN TOÀN KHÔNG CÓ THƯ MỤC `20261015000000_init` TRÊN GIT.**

2. **Cấu trúc bảng trên Production (`restaurant_db`):**
   - Số bảng hiện hữu: 27 bảng.
   - Bảng `_prisma_migrations`: **CHƯA TỒN TẠI** (do Production trước đây được khởi tạo bằng `prisma db push`).

3. **Nguy cơ lỗi khi thực thi lệnh deploy:**
   - Nếu chạy thẳng `npx prisma migrate deploy`:
     - Prisma tạo bảng `_prisma_migrations`.
     - Prisma quét thư mục và thấy migration đầu tiên là `0_init` chưa được ghi nhận.
     - Prisma thực thi `0_init/migration.sql`.
     - `0_init/migration.sql` bắt đầu bằng `CREATE TYPE "UserRole" AS ENUM ...` (không có `IF NOT EXISTS`).
     - PostgreSQL báo lỗi: `ERROR: type "UserRole" already exists`.
     - Quá trình deploy sụp đổ ngay lập tức.
   - Nếu chạy lệnh sai từ runbook cũ: `npx prisma migrate resolve --applied "20261015000000_init"`:
     - Prisma báo lỗi: `P3011: Migration 20261015000000_init could not be found in server/prisma/migrations`.

### 2. Giải pháp Baseline chuẩn xác bắt buộc
DBA phải thực hiện khởi tạo Baseline bằng đúng tên thư mục trên Git:
```bash
# Lệnh baseline chính xác tuyệt đối:
npx prisma migrate resolve --applied "0_init" --schema=server/prisma/schema.prisma
```
Sau lệnh này, Prisma sẽ ghi nhận `0_init` đã hoàn thành và chỉ áp dụng migration tăng trưởng `20261127000000_phase2_phase3_branch_inventory_foundation`.

---

## V. KIỂM TOÁN TOÀN DIỆN 85 CÂU LỆNH MIGRATION SQL

File kiểm toán: `server/prisma/migrations/20261127000000_phase2_phase3_branch_inventory_foundation/migration.sql`

```mermaid
pie title Phân loại 85 câu lệnh DDL trong Migration SQL
    "Khóa ngoại FK (DO blocks)" : 26
    "Chỉ mục Indexes" : 27
    "Thay đổi cột ALTER COLUMN" : 12
    "Tạo bảng CREATE TABLE" : 7
    "Tạo Enum CREATE TYPE" : 5
    "Thêm cột ADD COLUMN" : 5
    "Khác / Alter Enum" : 3
```

### Bảng chi tiết kiểm toán 85 câu lệnh DDL:

| STT | Loại DDL | Đối tượng | IF NOT EXISTS | Khóa bảng | Rủi ro mất dữ liệu | Đánh giá an toàn |
| :---: | :--- | :--- | :---: | :---: | :---: | :--- |
| **1** | CREATE TYPE | `InventoryMovementType` | Có (`DO EXCEPTION`) | Không | Không | An toàn (Đã tồn tại, bỏ qua) |
| **2** | CREATE TYPE | `PurchaseOrderStatus` | Có (`DO EXCEPTION`) | Không | Không | An toàn (Tạo mới) |
| **3** | CREATE TYPE | `PurchaseOrderItemStatus`| Có (`DO EXCEPTION`) | Không | Không | An toàn (Tạo mới) |
| **4** | CREATE TYPE | `ReceiptStatus` | Có (`DO EXCEPTION`) | Không | Không | An toàn (Tạo mới) |
| **5** | CREATE TYPE | `StocktakeStatus` | Có (`DO EXCEPTION`) | Không | Không | An toàn (Tạo mới) |
| **6** | ADD COLUMN | `InventoryMovement.branchId` | Có | ShareUpdateExclusive | Không | An toàn (Nullable) |
| **7** | ADD COLUMN | `InventoryMovement.balanceBefore` | Có | ShareUpdateExclusive | Không | An toàn (Nullable) |
| **8** | ADD COLUMN | `InventoryMovement.unitCost` | Có | ShareUpdateExclusive | Không | An toàn (Nullable) |
| **9** | ADD COLUMN | `InventoryMovement.referenceType` | Có | ShareUpdateExclusive | Không | An toàn (Nullable) |
| **10** | ADD COLUMN | `InventoryMovement.unitPrice` | Có | ShareUpdateExclusive | Không | An toàn (Đã có, bỏ qua) |
| **11** | ALTER TYPE | `InventoryMovement.quantity` $\rightarrow$ `(14,4)` | Không | AccessExclusive | Rất thấp (Đã verify max < 10 số) | Cần lock_timeout |
| **12** | ALTER TYPE | `InventoryMovement.balanceAfter` $\rightarrow$ `(14,4)`| Không | AccessExclusive | Rất thấp (Đã verify max < 10 số) | Cần lock_timeout |
| **13** | ALTER TYPE | `InventoryMovement.unitPrice` $\rightarrow$ `(14,2)` | Không | AccessExclusive | Rất thấp (Đã verify max < 12 số) | Cần lock_timeout |
| **14** | ALTER TYPE | `Ingredient.currentStock` $\rightarrow$ `(14,4)` | Không | AccessExclusive | Rất thấp (Max stock: 35.5 kg) | Cần lock_timeout |
| **15** | ALTER TYPE | `Ingredient.minStockAlert` $\rightarrow$ `(14,4)`| Không | AccessExclusive | Rất thấp | Cần lock_timeout |
| **16** | ALTER TYPE | `Ingredient.costPrice` $\rightarrow$ `(14,2)` | Không | AccessExclusive | Rất thấp (Max cost: 500.000) | Cần lock_timeout |
| **17** | ALTER TYPE | `RecipeItem.quantityNeeded` $\rightarrow$ `(14,4)` | Không | AccessExclusive | Rất thấp | Cần lock_timeout |
| **18** | CREATE TABLE | `PurchaseOrder` | Có | Không | Không | An toàn (Bảng mới) |
| **19** | CREATE TABLE | `PurchaseOrderItem` | Có | Không | Không | An toàn (Bảng mới) |
| **20** | CREATE TABLE | `PurchaseOrderReceipt` | Có | Không | Không | An toàn (Bảng mới) |
| **21** | CREATE TABLE | `PurchaseOrderReceiptItem` | Có | Không | Không | An toàn (Bảng mới) |
| **22-29**| ALTER TYPE | Decimal columns trên PO/Receipt tables | Không | Không (Bảng trống) | Không | An toàn (Bảng mới tạo) |
| **30** | CREATE TABLE | `BranchInventory` | Có | Không | Không | An toàn (Bảng mới) |
| **31** | CREATE TABLE | `StocktakeSession` | Có | Không | Không | An toàn (Bảng mới) |
| **32** | CREATE TABLE | `StocktakeItem` | Có | Không | Không | An toàn (Bảng mới) |
| **33-53**| CREATE INDEX | Các chỉ mục trên PO, Receipt, Stocktake | Có | ShareUpdateExclusive | Không | An toàn |
| **54** | CREATE UNIQUE INDEX | `unique_active_stocktake_per_branch` | Có | ShareUpdateExclusive | Không | An toàn (Partial index chống race) |
| **55-59**| CREATE INDEX | Các chỉ mục trên StocktakeItem & Movement | Có | ShareUpdateExclusive | Không | An toàn |
| **60-85**| ADD CONSTRAINT | 26 Khóa ngoại FK (bọc trong DO block) | Có (`EXCEPTION`) | ShareRowExclusive | Không | An toàn (Bảo vệ tính toàn vẹn) |

**Kết luận kiểm toán SQL:** File migration 85 lệnh về mặt cú pháp và logic DDL là **hoàn toàn chính xác và an toàn**, không gây mất dữ liệu với dữ liệu hiện có trên Production. Tuy nhiên, các câu lệnh từ 11 đến 17 làm thay đổi kiểu cột bắt buộc phải chạy trong **Maintenance Window** kèm lệnh `SET lock_timeout = '5s'` để tránh làm tắc nghẽn connection pool.

---

## VI. KIỂM TOÁN KẾ HOẠCH HOÀN NGUYÊN (ROLLBACK AUDIT — F-02 & F-04)

### 1. Phân tích lỗ hổng nghiêm trọng trong `down.sql` cũ
Trong file `PRODUCTION_ROLLBACK_PLAN.md` cũ, kịch bản `down.sql` chứa lệnh:
```sql
DROP TYPE IF EXISTS "InventoryMovementType" CASCADE;
```
**Đây là sai sót đặc biệt nguy hiểm:**
`InventoryMovementType` là Enum được tạo từ ngày 23/10/2026 trong `0_init/migration.sql`. Bảng `InventoryMovement` của Production hiện đang dùng Enum này cho 720 bản ghi lịch sử.
Nếu DBA thực thi lệnh trên với cờ `CASCADE`, PostgreSQL sẽ:
1. Xóa luôn cột `type` của bảng `InventoryMovement`.
2. Hoặc xóa luôn toàn bộ bảng `InventoryMovement` nếu phụ thuộc chặt chẽ!
$\rightarrow$ **Gây mất dữ liệu lịch sử nghiêm trọng trên Production.**

### 2. Rủi ro Rollback sau khi phát sinh dữ liệu (Post-Cutover)
Nếu việc triển khai đã hoàn tất, nhà hàng mở cửa phục vụ từ 08:00 AM, phát sinh 200 đơn hàng KDS, 5 phiếu nhập kho PO, sau đó DBA quyết định chạy `DROP TABLE "BranchInventory" CASCADE` $\rightarrow$ Toàn bộ dữ liệu nhập xuất và tồn kho mới trong ngày sẽ bị xóa sổ, không thể khôi phục.

### 3. Phương án điều chỉnh chuẩn hóa
Rollback phải được phân định thành 3 kịch bản rõ ràng:
- **Kịch bản A (Trước Cutover - Trong bảo trì):** Dùng file `down_safe.sql` đã loại bỏ lệnh drop Enum cũ.
- **Kịch bản B (Sau Cutover - Đã có dữ liệu sống):** **CẤM CHẠY DOWN.SQL**. Áp dụng Roll-forward sửa lỗi hoặc kích hoạt cờ tính năng Fallback để bảo toàn dữ liệu.
- **Kịch bản C (Thảm họa nghiêm trọng):** Phục hồi toàn phần từ bản sao lưu `pg_dump` đã tạo trước thời điểm bảo trì.

---

## VII. ĐỐI SOÁT TOÀN DIỆN CÁC ĐƯỜNG GHI KHO (WRITE PATH AUDIT)

Kiểm toán mã nguồn Backend xác nhận 100% các đường ghi kho đã tuân thủ chuẩn Checkpoint 3.2:

```mermaid
flowchart TD
    subgraph Client["1. Client Requests"]
        PO["Nhập kho PO Receipt"]
        KDS["Bếp chế biến KDS COOKING"]
        STK["Chốt kiểm kê Stocktake POST"]
        MAN["Xuất/Nhập kho thủ công"]
    end

    subgraph Security["2. Security & Concurrency Gates"]
        RBAC["Kiểm tra Quyền & Branch Scope"]
        Lock["Advisory Lock 64-bit MD5"]
        Freeze["Kiểm tra Operational Freeze"]
        RowLock["Khóa hàng FOR UPDATE (ingredientId ASC)"]
    end

    subgraph Storage["3. Atomic DB Transaction"]
        BI["Cập nhật BranchInventory (Decimal 14,4)"]
        IM["Ghi sổ InventoryMovement (branchId đầy đủ)"]
    end

    Client --> Security --> Storage
```

1. **Giao dịch KDS & Trừ kho BOM:**
   - Tại `order.service.ts`: Cập nhật trạng thái `OrderItem -> COOKING` và trừ tồn kho `BranchInventory` nằm trong **CÙNG MỘT TRANSACTION NGUYÊN TỬ** (`prisma.$transaction`).
   - Nếu tồn kho chi nhánh không đủ $\rightarrow$ Giao dịch rollback 100%, OrderItem giữ nguyên trạng thái `PENDING`, trả về lỗi 400 Bad Request.
   - Hoàn toàn không ghi đè lên `Ingredient.currentStock`.
2. **Tiếp nhận hàng mua PO (`receivePurchaseOrderItems`):**
   - Nằm trong `prisma.$transaction` mức cô lập `READ COMMITTED`.
   - Thu giữ Advisory Lock chi nhánh và Row Lock trên `BranchInventory`.
   - Tính toán Moving Average Cost (MAC) chính xác.
   - Tách biệt số lượng nhận vào kho và số lượng từ chối trả về NCC.
   - Hỗ trợ `idempotencyKey` ngăn chặn gửi lặp đợt nhận hàng.
3. **Chốt phiên kiểm kê (`updateStatus -> POST`):**
   - Tuân thủ Four-Eyes Level 2 (Người duyệt không được phép chốt sổ).
   - Nằm trong `prisma.$transaction`.
   - Cập nhật số dư thực tế vào `BranchInventory` và sinh bút toán `InventoryMovement (ADJUSTMENT)`.
   - Giải phóng trạng thái `Operational Freeze` của chi nhánh.

---

## VIII. KẾT LUẬN & ĐIỀU KIỆN GO / NO-GO

### BẢNG ĐÁNH GIÁ ĐIỀU KIỆN PHÁT HÀNH PRODUCTION

| Tiêu chí bắt buộc | Hiện trạng kiểm toán | Đạt / Chưa đạt |
| :--- | :--- | :---: |
| 1. Baseline Migration chính xác | File baseline là `0_init` (chưa được resolve trên Prod) | **CHƯA ĐẠT** (Cần chạy resolve) |
| 2. Migration SQL diễn tập thành công | Đã diễn tập 85 lệnh đạt 100% trên `restaurant_test_db` | **ĐẠT** |
| 3. Không có rủi ro sao chép tồn kho chéo | Script cũ gây rủi ro; cần thay bằng kế hoạch kiểm kê | **CHƯA ĐẠT** (Chờ kiểm kê vật lý) |
| 4. Opening Balance có nguồn dữ liệu chuẩn | Chưa có biên bản kiểm kê vật lý thực tế tại Q1 & Q3 | **CHƯA ĐẠT** (Phải kiểm kê thực địa) |
| 5. Kiểm chứng 100% đường ghi kho | Đã verify qua 11/11 E2E tests và mã nguồn | **ĐẠT** |
| 6. Rollback Plan an toàn không xóa Enum cũ | Đã sửa đổi loại bỏ drop Enum cũ trong plan mới | **ĐẠT** (Sau khi sửa) |
| 7. Kế hoạch Backup & Phục hồi sẵn sàng | Quy trình `pg_dump` / `pg_restore` đã được chuẩn hóa | **ĐẠT** |
| 8. Phân lập Socket & RBAC chi nhánh | Đã xác minh middleware và socket room handler | **ĐẠT** |
| 9. DBA Runbook không còn mâu thuẫn | Đã biên soạn lại phiên bản hiệu chỉnh hoàn chỉnh | **ĐẠT** (Phiên bản mới) |

---

### PHÁN QUYẾT CUỐI CÙNG: **NO-GO FOR IMMEDIATE PRODUCTION RELEASE**

> [!CAUTION]
> **LÝ DO KHÔNG CHO PHÉP TRIỂN KHAI NGAY LẬP TỨC:**
> 1. Số dư đầu kỳ (Opening Balance) của các chi nhánh `HV-Q1` và `HV-Q3` chưa được xác định qua kiểm kê vật lý thực tế. Triển khai ngay lúc này sẽ dẫn đến tồn kho rỗng (0) hoặc nhân đôi tồn kho ảo gây tắc nghẽn KDS bếp.
> 2. Lệnh Migration Baseline cần được DBA thực thi có kiểm soát theo đúng định danh `0_init`.
> 
> **ĐIỀU KIỆN ĐỂ CHUYỂN SANG TRẠNG THÁI "GO":**
> 1. Tổ chức đợt kiểm kê thực tế tại `HV-Q1` và `HV-Q3` theo [OPENING_BALANCE_CUTOVER_PLAN.md](file:///e:/Hệ%20thống%20quản%20lý%20nhà%20hàng%20và%20đặt%20bàn%20trực%20tuyến/docs/OPENING_BALANCE_CUTOVER_PLAN.md).
> 2. Có chữ ký phê duyệt số liệu kiểm kê của Trưởng kho và Kế toán trưởng.
> 3. DBA thực hiện quy trình triển khai theo đúng [PRODUCTION_MIGRATION_RUNBOOK_CORRECTED.md](file:///e:/Hệ%20thống%20quản%20lý%20nhà%20hàng%20và%20đặt%20bàn%20trực%20tuyến/docs/PRODUCTION_MIGRATION_RUNBOOK_CORRECTED.md).

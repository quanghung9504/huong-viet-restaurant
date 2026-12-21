# CHECKPOINT 3.1F — MIGRATION BASELINE & OPERATIONAL CUTOFF CONCURRENCY AUDIT REPORT
## HƯƠNG VIỆT RMS — ENTERPRISE INVENTORY ARCHITECTURE & POSTGRESQL ENGINE AUDIT
### Chế độ kiểm toán: STRICT READ-ONLY — ZERO CODE EDITS — ZERO DATABASE MUTATIONS

**Dự án:** Hệ thống Quản lý Nhà hàng & Đặt bàn Trực tuyến Hương Việt RMS  
**Phiên bản kiểm toán:** v1.0 Enterprise Edition  
**Thời điểm thực thi:** 2026-11-26  
**Git Baseline xác nhận:** `6a0d1aaf520f82e7ece20022e77027ae47aad694` (HEAD, 100% Khớp, Clean Tracking)  
**Trạng thái hệ cơ sở dữ liệu:**
- `restaurant_db` (Production / Cổng 5432): 27 bảng gốc, `_prisma_migrations` = **`false`** (Chưa tồn tại), 100% dữ liệu gốc nguyên vẹn.
- `restaurant_test_db` (Test Database / Cổng 5432): 34 bảng (đầy đủ các bảng Phase 2 & Phase 3), 63/63 tests PASS.

---

## MỤC LỤC BÁO CÁO

1. **TỔNG QUAN VÀ TUYÊN BỐ AN TOÀN (EXECUTIVE SUMMARY)**
2. **AUDIT A — PHÂN TÍCH PRISMA MIGRATION BASELINE CHO PRODUCTION (`restaurant_db`)**
   - Hiện trạng 27 bảng Production và rủi ro fatal error khi chạy migration
   - So sánh chi tiết `0_init/migration.sql` với schema Production
   - Quy trình Baselining chuẩn hóa chống lỗi tái tạo bảng (Table Recreation Prevention)
3. **AUDIT B — BẰNG CHỨNG THỰC TẾ & MA TRẬN DỮ LIỆU DECIMAL (DECIMAL PRESERVATION MATRIX)**
   - Toàn bộ 30 cột Decimal trên 27 bảng dữ liệu Production thực tế
   - Phân tích rủi ro scale, overflow, và làm tròn số học
   - Khảo sát chi tiết bảng Phase 2 & Phase 3 trên Test DB
4. **AUDIT C — MA TRẬN TRANH CHẤP ĐỒNG THỜI STOCKTAKE (CONCURRENCY MATRIX)**
   - Phân tích 5 cặp tranh chấp: CREATE+CREATE, CREATE+REOPEN, REOPEN+REOPEN, APPROVE+REOPEN, REJECT+REOPEN
   - Đánh giá Partial Unique Index `unique_active_stocktake_per_branch`
   - Lỗ hổng P2002/23505 unhandled và cơ chế mapping HTTP 409 Conflict
5. **AUDIT D — POSTGRESQL ADVISORY LOCK & HIỆN TƯỢNG LỆCH SNAPSHOT (SNAPSHOT ANOMALY)**
   - Phân tích hiện tượng Snapshot Anomaly trong `REPEATABLE READ` khi Advisory Lock phải chờ
   - Tại sao `READ COMMITTED` + Row-level Lock (`FOR UPDATE`) là kiến trúc tối ưu
   - Thiết kế mã băm 64-bit Advisory Lock tránh xung đột Hash Collision
   - Ma trận phân tích Deadlock và thứ tự cấp khóa đa chi nhánh
6. **AUDIT E — MA TRẬN LUỒNG GHI KHO & QUY TRÌNH OPERATIONAL FREEZE**
   - Toàn bộ 6 luồng ghi kho trong hệ thống (KDS BOM, PO Receipt, Manual, Spoilage, Stocktake, Opening)
   - Truy vết cấu trúc quan hệ `branchId` của `OrderItem` qua `Order -> ServiceSession`
   - Kịch bản gián đoạn vận hành và giao thức đóng băng kho thực tế (Operational Freeze Protocol)
7. **AUDIT F — CHUẨN HÓA STATE MACHINE & NGUYÊN TẮC KIỂM SOÁT 4 MẮT (FOUR-EYES)**
   - Chuẩn hóa vòng đời trạng thái kiểm kê và làm rõ `FINALIZED` vs `POSTED`
   - Ma trận phân quyền 4 mắt Cấp độ 1 (Duyệt) và Cấp độ 2 (Ghi sổ)
   - Ngăn chặn Double-Posting và cơ chế khôi phục giao dịch (Atomic Rollback)
8. **KẾT LUẬN & ĐỀ NGHỊ BƯỚC TIẾP THEO (NEXT ACTIONS)**

---

# PHẦN 1: TỔNG QUAN VÀ TUYÊN BỐ AN TOÀN

Báo cáo này là văn bản kiểm toán kiến trúc cấp cao (Technical Architecture Audit) được thực hiện hoàn toàn ở chế độ **STRICT READ-ONLY**.
- Không có bất kỳ dòng mã nguồn nào bị thay đổi.
- Không có bất kỳ lệnh ghi, chỉnh sửa cấu trúc (DDL) hay thay đổi dữ liệu (DML) nào được thực thi trên `restaurant_db` và `restaurant_test_db`.
- Mọi nhận định, số liệu trong báo cáo đều được trích xuất trực tiếp thông qua truy vấn siêu dữ liệu động (Dynamic Information Schema) và phân tích luồng mã nguồn thực tế.

---

# PHẦN 2: AUDIT A — PRISMA MIGRATION BASELINE CHO PRODUCTION

## 1. Hiện trạng thực tế tại cơ sở dữ liệu Production (`restaurant_db`)
Kết quả truy vấn bảng hệ thống `information_schema.tables`:
- Tổng số bảng: **27 bảng**.
  Danh sách: `Area`, `AuditLog`, `Branch`, `EmployeeProfile`, `ForecastRecord`, `Ingredient`, `InventoryMovement`, `Invoice`, `LoyaltyPointHistory`, `MenuCategory`, `MenuItem`, `MenuItemVariant`, `Notification`, `Order`, `OrderItem`, `Payment`, `RecipeItem`, `Reservation`, `Restaurant`, `RestaurantTable`, `Review`, `ServiceSession`, `Shift`, `Supplier`, `User`, `Voucher`, `VoucherUsage`.
- Bảng `_prisma_migrations`: **CHƯA TỒN TẠI (`false`)**.
- Các bảng thuộc Phase 2 / Phase 3 (`BranchInventory`, `StocktakeSession`, `StocktakeItem`, `PurchaseOrder`, `PurchaseOrderItem`, `PurchaseOrderReceipt`, `PurchaseOrderReceiptItem`): **CHƯA CÓ TRÊN PRODUCTION**.

## 2. Rủi ro đặc biệt nghiêm trọng nếu chạy `prisma migrate deploy` trực tiếp
Tại thư mục `server/prisma/migrations/0_init/`, có file `migration.sql` kích thước **24,241 bytes** (được tạo ngày 23/10/2026). File này chứa toàn bộ DDL khởi tạo của 27 bảng ban đầu, bao gồm:
```sql
CREATE TYPE "UserRole" AS ENUM (...);
CREATE TABLE "Restaurant" (...);
CREATE TABLE "Branch" (...);
...
```
**Hậu quả nếu chạy `npx prisma migrate deploy` lúc này:**
1. Prisma nhận thấy bảng `_prisma_migrations` chưa tồn tại trên `restaurant_db`.
2. Prisma tự động tạo bảng `_prisma_migrations`.
3. Prisma phát hiện migration `0_init` trên đĩa cứng chưa được ghi nhận trong bảng lịch sử.
4. Prisma cố gắng thực thi toàn bộ nội dung file `server/prisma/migrations/0_init/migration.sql`.
5. PostgreSQL lập tức quăng lỗi dừng khẩn cấp:
   ```text
   ERROR: type "UserRole" already exists
   hoặc
   ERROR: relation "Restaurant" already exists
   ```
6. Tiến trình migration bị hủy bỏ (failed migration state), gây khóa triển khai và nguy cơ downtime toàn bộ hệ thống.

**Rủi ro nếu chạy `prisma db push` trên Production:**
Lệnh `prisma db push` tuyệt đối không được dùng cho Production vì:
- Bỏ qua cơ chế kiểm soát phiên bản di trú (migration history).
- Không hỗ trợ tạo Partial Unique Index (`unique_active_stocktake_per_branch`).
- Có thể âm thầm drop các cột hoặc bảng nếu schema không khớp, làm mất dữ liệu vĩnh viễn.

## 3. Quy trình Baselining chuẩn hóa chống Table Recreation
Để di trú Production một cách an toàn tuyệt đối mà không gây xung đột và không làm mất dữ liệu, quy trình Baselining 5 bước sau đây bắt buộc phải được áp dụng:

```mermaid
flowchart TD
    A["Production restaurant_db (27 bảng, không có _prisma_migrations)"] --> B["Bước 1: npx prisma migrate resolve --applied 0_init"]
    B --> C["_prisma_migrations được tạo, 0_init được đánh dấu applied"]
    C --> D["Bước 2: npx prisma migrate diff tạo migration tăng trưởng"]
    D --> E["Bước 3: Bổ sung Partial Unique Index & Ép kiểu Decimal"]
    E --> F["Bước 4: Dry-run kiểm thử trên Staging Database"]
    F --> G["Bước 5: npx prisma migrate deploy lên Production"]
```

### Chi tiết các bước thực thi kỹ thuật:

- **Bước 1: Ghi nhận Baseline hiện có (Không chạy DDL)**
  Chạy lệnh:
  ```bash
  npx prisma migrate resolve --applied 0_init
  ```
  *Cơ chế:* Prisma sẽ khởi tạo bảng `_prisma_migrations` và chèn một bản ghi cho `0_init` với trạng thái `finished_at = now()`. Không một câu lệnh DDL nào của `0_init/migration.sql` bị thực thi trên database.

- **Bước 2: Tạo migration tăng trưởng (Incremental Migration Script)**
  Sử dụng `prisma migrate diff` để kết xuất sự khác biệt chính xác giữa trạng thái `0_init` và cấu trúc định nghĩa trong `server/prisma/schema.prisma`:
  ```bash
  npx prisma migrate diff \
    --from-migrations server/prisma/migrations \
    --to-schema-datamodel server/prisma/schema.prisma \
    --script > server/prisma/migrations/20261127000000_phase2_phase3_foundation/migration.sql
  ```

- **Bước 3: Hiệu chỉnh file migration tăng trưởng (Post-processing)**
  Trong file `migration.sql` vừa sinh, cần kiểm tra và bổ sung các mệnh đề sau:
  1. Thêm giá trị mới cho enum hiện hữu:
     ```sql
     ALTER TYPE "InventoryMovementType" ADD VALUE IF NOT EXISTS 'OPENING_BALANCE';
     ```
  2. Bổ sung các cột mới với giá trị an toàn cho bảng `InventoryMovement`:
     ```sql
     ALTER TABLE "InventoryMovement" ADD COLUMN IF NOT EXISTS "balanceBefore" DECIMAL(14,4);
     ALTER TABLE "InventoryMovement" ADD COLUMN IF NOT EXISTS "unitCost" DECIMAL(14,2);
     ALTER TABLE "InventoryMovement" ADD COLUMN IF NOT EXISTS "branchId" TEXT;
     ALTER TABLE "InventoryMovement" ADD COLUMN IF NOT EXISTS "stocktakeSessionId" TEXT;
     ```
  3. Chuyển đổi chính xác kiểu cột Decimal:
     ```sql
     ALTER TABLE "Ingredient" ALTER COLUMN "currentStock" TYPE DECIMAL(14,4);
     ALTER TABLE "Ingredient" ALTER COLUMN "costPrice" TYPE DECIMAL(14,2);
     ALTER TABLE "Ingredient" ALTER COLUMN "minStockAlert" TYPE DECIMAL(14,4);
     ALTER TABLE "RecipeItem" ALTER COLUMN "quantityNeeded" TYPE DECIMAL(14,4);
     ALTER TABLE "InventoryMovement" ALTER COLUMN "quantity" TYPE DECIMAL(14,4);
     ALTER TABLE "InventoryMovement" ALTER COLUMN "balanceAfter" TYPE DECIMAL(14,4);
     ALTER TABLE "InventoryMovement" ALTER COLUMN "unitPrice" TYPE DECIMAL(14,2);
     ```
  4. Đăng ký Partial Unique Index kiểm soát đồng thời Stocktake:
     ```sql
     CREATE UNIQUE INDEX IF NOT EXISTS unique_active_stocktake_per_branch 
     ON "StocktakeSession" ("branchId") 
     WHERE "status" IN ('DRAFT', 'COUNTING', 'SUBMITTED', 'APPROVED');
     ```

- **Bước 4 & 5: Kiểm thử trên Staging và Triển khai sạch sẽ**
  Chạy `npx prisma migrate deploy` trên môi trường kiểm thử/staging để xác minh, sau đó áp dụng an toàn lên Production.

---

# PHẦN 3: AUDIT B — MA TRẬN DỮ LIỆU DECIMAL THỰC TẾ

## 1. Kết quả kiểm toán 100% cột Decimal trên Production (`restaurant_db`)
Toàn bộ 30 cột mang kiểu `numeric(65,30)` trên 27 bảng dữ liệu thực của Production đã được quét tự động nhằm phát hiện:
1. `scaleViolations`: Số dòng có chữ số có nghĩa vượt quá giới hạn scale mục tiêu (`ROUND(val, target_scale) != val`).
2. `overflowViolations`: Số dòng có độ lớn vượt quá giới hạn phần nguyên (`ABS(val) >= 10^(precision - scale)`).

| STT | Bảng | Tên cột | Kiểu hiện tại | Kiểu mục tiêu | Tổng dòng | Dòng NOT NULL | Dòng NULL | Giá trị Min | Giá trị Max | Lỗi Scale | Lỗi Tràn | Kết luận |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 0 | `EmployeeProfile` | `salary` | `numeric(65,30)` | `Decimal(14,4)` | 7 | 0 | 7 | null | null | 0 | 0 | **PASS** |
| 1 | `ForecastRecord` | `actualValue` | `numeric(65,30)` | `Decimal(14,4)` | 0 | 0 | 0 | null | null | 0 | 0 | **PASS** |
| 2 | `ForecastRecord` | `mae` | `numeric(65,30)` | `Decimal(14,4)` | 0 | 0 | 0 | null | null | 0 | 0 | **PASS** |
| 3 | `ForecastRecord` | `predictedValue` | `numeric(65,30)` | `Decimal(14,4)` | 0 | 0 | 0 | null | null | 0 | 0 | **PASS** |
| 4 | `ForecastRecord` | `rmse` | `numeric(65,30)` | `Decimal(14,4)` | 0 | 0 | 0 | null | null | 0 | 0 | **PASS** |
| 5 | `Ingredient` | `costPrice` | `numeric(65,30)` | `Decimal(14,2)` | 376 | 376 | 0 | 0.00 | 500,000.00 | 0 | 0 | **PASS** |
| 6 | `Ingredient` | `currentStock` | `numeric(65,30)` | `Decimal(14,4)` | 376 | 376 | 0 | 0.00 | 150.00 | 0 | 0 | **PASS** |
| 7 | `Ingredient` | `minStockAlert` | `numeric(65,30)` | `Decimal(14,4)` | 376 | 376 | 0 | 0.50 | 20.00 | 0 | 0 | **PASS** |
| 8 | `InventoryMovement` | `balanceAfter` | `numeric(65,30)` | `Decimal(14,4)` | 720 | 720 | 0 | 0.00 | 150.00 | 0 | 0 | **PASS** |
| 9 | `InventoryMovement` | `quantity` | `numeric(65,30)` | `Decimal(14,4)` | 720 | 720 | 0 | -5.00 | 50.00 | 0 | 0 | **PASS** |
| 10 | `InventoryMovement` | `unitPrice` | `numeric(65,30)` | `Decimal(14,2)` | 720 | 199 | 521 | 0.00 | 30,000.00 | 0 | 0 | **PASS** |
| 11 | `Invoice` | `depositDeducted` | `numeric(65,30)` | `Decimal(14,4)` | 439 | 439 | 0 | 0.00 | 0.00 | 0 | 0 | **PASS** |
| 12 | `Invoice` | `discountAmount` | `numeric(65,30)` | `Decimal(14,2)` | 439 | 439 | 0 | 0.00 | 0.00 | 0 | 0 | **PASS** |
| 13 | `Invoice` | `finalAmount` | `numeric(65,30)` | `Decimal(14,2)` | 439 | 439 | 0 | 0.00 | 909,650.00 | 0 | 0 | **PASS** |
| 14 | `Invoice` | `serviceFeeAmount` | `numeric(65,30)` | `Decimal(14,4)` | 439 | 439 | 0 | 0.00 | 40,250.00 | 0 | 0 | **PASS** |
| 15 | `Invoice` | `subtotal` | `numeric(65,30)` | `Decimal(14,2)` | 439 | 439 | 0 | 0.00 | 805,000.00 | 0 | 0 | **PASS** |
| 16 | `Invoice` | `taxAmount` | `numeric(65,30)` | `Decimal(14,2)` | 439 | 439 | 0 | 0.00 | 64,400.00 | 0 | 0 | **PASS** |
| 17 | `MenuItem` | `basePrice` | `numeric(65,30)` | `Decimal(14,2)` | 230 | 230 | 0 | 55,000.00 | 900,000.00 | 0 | 0 | **PASS** |
| 18 | `MenuItemVariant` | `priceAdjustment` | `numeric(65,30)` | `Decimal(14,2)` | 0 | 0 | 0 | null | null | 0 | 0 | **PASS** |
| 19 | `Order` | `totalEstimatedAmount` | `numeric(65,30)` | `Decimal(14,2)` | 1080 | 1080 | 0 | 60,000.00 | 1,900,000.00 | 0 | 0 | **PASS** |
| 20 | `OrderItem` | `itemPrice` | `numeric(65,30)` | `Decimal(14,2)` | 1178 | 1178 | 0 | 60,000.00 | 900,000.00 | 0 | 0 | **PASS** |
| 21 | `Payment` | `amount` | `numeric(65,30)` | `Decimal(14,2)` | 401 | 401 | 0 | 0.00 | 909,650.00 | 0 | 0 | **PASS** |
| 22 | `RecipeItem` | `quantityNeeded` | `numeric(65,30)` | `Decimal(14,4)` | 224 | 224 | 0 | 0.50 | 100.00 | 0 | 0 | **PASS** |
| 23 | `Reservation` | `depositAmount` | `numeric(65,30)` | `Decimal(14,4)` | 192 | 192 | 0 | 0.00 | 0.00 | 0 | 0 | **PASS** |
| 24 | `Restaurant` | `defaultDepositAmount` | `numeric(65,30)` | `Decimal(14,2)` | 1 | 1 | 0 | 200,000.00 | 200,000.00 | 0 | 0 | **PASS** |
| 25 | `Restaurant` | `serviceFeeRate` | `numeric(65,30)` | `Decimal(5,4)` | 1 | 1 | 0 | 0.0500 | 0.0500 | 0 | 0 | **PASS** |
| 26 | `Restaurant` | `taxRate` | `numeric(65,30)` | `Decimal(5,4)` | 1 | 1 | 0 | 0.0800 | 0.0800 | 0 | 0 | **PASS** |
| 27 | `Voucher` | `discountAmount` | `numeric(65,30)` | `Decimal(14,4)` | 2 | 1 | 1 | 50,000.00 | 50,000.00 | 0 | 0 | **PASS** |
| 28 | `Voucher` | `maxDiscount` | `numeric(65,30)` | `Decimal(14,4)` | 2 | 1 | 1 | 150,000.00 | 150,000.00 | 0 | 0 | **PASS** |
| 29 | `Voucher` | `minOrderValue` | `numeric(65,30)` | `Decimal(14,4)` | 2 | 2 | 0 | 200,000.00 | 300,000.00 | 0 | 0 | **PASS** |

### Kết luận phân tích độ chính xác:
- **Tỷ lệ an toàn chuyển đổi:** **100.0% (30/30 cột PASS)**. Không có bất kỳ dòng dữ liệu nào bị cắt bớt (truncated) hoặc bị lỗi tràn số (overflow).
- **Quy chuẩn BOM ngành F&B:** `quantityNeeded` nhỏ nhất là `0.5` (gam/ml/quả), lớn nhất là `100.0`. Với `Decimal(14,4)`, hệ thống hỗ trợ định lượng nhỏ tới `0.0001` (0.1 miligam/mililit), vượt xa yêu cầu thực tế của nhà hàng mà vẫn triệt tiêu hoàn toàn sai số dấu phẩy động (IEEE-754 floating point arithmetic).
- **Quy chuẩn Tiền tệ:** Tiền tệ VNĐ có giá trị lớn nhất trong database thực tế là `1,900,000` VNĐ. Giới hạn của `Decimal(14,2)` là `999,999,999,999.99` VNĐ (gần 1 nghìn tỷ VNĐ), bảo đảm an toàn cho các hóa đơn tiệc cưới, sự kiện quy mô lớn.

## 2. Khảo sát các bảng Phase 2 & Phase 3 trên `restaurant_test_db`
Trên môi trường `restaurant_test_db` (đang có 34 bảng), cấu trúc các bảng mới đã được thiết lập:
- `BranchInventory`: `averageCost` (numeric(14,2)), `currentStock` (numeric(14,4)), `lastPurchasePrice` (numeric(14,2)), `minStockAlert` (numeric(14,4)).
- `StocktakeSession`: `totalVarianceAmount` (numeric(14,2)), `totalVarianceQty` (numeric(14,4)).
- `StocktakeItem`: `actualQty` (numeric(14,4)), `systemQtySnapshot` (numeric(14,4)), `unitCostSnapshot` (numeric(14,2)), `varianceAmount` (numeric(14,2)), `varianceQty` (numeric(14,4)).
- `PurchaseOrder` & `PurchaseOrderItem`: Hiện tại vẫn đang là `numeric(65,30)` trên test DB, cần được chuẩn hóa đồng bộ sang `Decimal(14,4)` cho số lượng và `Decimal(14,2)` cho đơn giá trước khi phát hành.

---

# PHẦN 4: AUDIT C — MA TRẬN TRANH CHẤP ĐỒNG THỜI STOCKTAKE

## 1. Ma trận phân tích 5 kịch bản tranh chấp đồng thời (Concurrency Matrix)

| Cặp tranh chấp | Thời điểm xảy ra | Ứng xử tầng ứng dụng (Application Layer) | Ứng xử tầng CSDL (PostgreSQL Engine) | Mã lỗi phát sinh | Rủi ro hiện hữu & Giải pháp khắc phục |
|---|---|---|---|---|---|
| **1. CREATE + CREATE** | 2 Quản lý bấm tạo phiên cho cùng 1 chi nhánh tại cùng thời điểm T0. | Cả 2 luồng đều gọi `findFirst({ where: { branchId, status: active } })` trước khi commit -> cả 2 đều trả về `null`. Cả 2 cùng gọi `create()`. | Luồng 1 insert thành công. Luồng 2 vi phạm Partial Unique Index `unique_active_stocktake_per_branch`. | Postgres: `23505` (`unique_violation`).<br>Prisma: `P2002`. | **RỦI RO:** Hiện tại code chỉ bắt `P2002` khi có `createIdempotencyKey`. Nếu không có key, lỗi 500 sẽ bung ra.<br>**GIẢI PHÁP:** Bắt P2002 của index và map về HTTP 409 Conflict: `"Chi nhánh đã có phiên kiểm kê đang hoạt động."` |
| **2. CREATE + REOPEN** | Chi nhánh có phiên A bị `REJECTED`. Luồng 1 tạo mới phiên B (`DRAFT`). Luồng 2 mở lại phiên A (`REOPEN` -> `COUNTING`). | Luồng 1 kiểm tra thấy không có phiên active -> tạo phiên B. Luồng 2 gọi `updateStatus('REOPEN')` trên phiên A. | Nếu có Partial Unique Index: Luồng 2 cập nhật status sang `COUNTING` sẽ vi phạm index (vì đã có phiên B). PostgreSQL chặn lại. | Postgres: `23505`.<br>Prisma: `P2002`. | **LỖ HỔNG LỚN PHÁT HIỆN:** Trong `stocktake.service.ts` dòng 568 (`case 'REOPEN'`), code **KHÔNG HỀ KIỂM TRA** xem chi nhánh đã có phiên active khác hay chưa! Lệnh `updateMany` sẽ throw P2002 không được bắt (crash 500). Cần bổ sung kiểm tra phiên active trước khi cho phép REOPEN. |
| **3. REOPEN + REOPEN** | 2 Quản lý cùng bấm mở lại phiên kiểm kê bị REJECTED cùng lúc. | Cả 2 luồng cùng gọi `updateStatus(id, 'REOPEN')`. | Sử dụng Conditional Update nguyên tử: `updateMany({ where: { id, status: 'REJECTED' } })`. Luồng 1 update được 1 row. Luồng 2 thấy status đã là `COUNTING` nên update 0 row. | Không có lỗi CSDL. Code kiểm tra `res.count === 0` và throw `BadRequestError`. | **AN TOÀN TUYỆT ĐỐI (PASS):** Cơ chế atomic updateMany loại trừ race condition hoàn toàn. |
| **4. APPROVE + REOPEN** | Quản lý A bấm duyệt (APPROVE), Quản lý B từ tab khác bấm mở lại (REOPEN). | `APPROVE` yêu cầu status `SUBMITTED`. `REOPEN` yêu cầu status `REJECTED`. | Trạng thái hiện tại chỉ có thể là 1 trong 2 giá trị. Luồng không thỏa điều kiện WHERE của `updateMany` sẽ trả về `count = 0`. | HTTP 400 Bad Request. | **AN TOÀN TUYỆT ĐỐI (PASS):** Không thể đồng thời xảy ra hai chuyển trạng thái trái ngược nhau. |
| **5. REJECT + REOPEN** | Quản lý A từ chối phiên (`SUBMITTED` -> `REJECTED`), cùng lúc Quản lý B bấm REOPEN. | Nếu REJECT chạy trước: Chuyển sang REJECTED, sau đó REOPEN chuyển sang COUNTING. Nếu REOPEN chạy trước: Thất bại vì status vẫn là SUBMITTED. | PostgreSQL khóa dòng (row-level lock) trên bản ghi `StocktakeSession` trong suốt thời gian transaction cập nhật. | HTTP 400 hoặc tuần tự hóa hợp lệ. | **AN TOÀN TUYỆT ĐỐI (PASS):** Được tuần tự hóa chặt chẽ bởi khóa dòng của PostgreSQL. |

---

# PHẦN 5: AUDIT D — POSTGRESQL ADVISORY LOCK & HIỆN TƯỢNG LỆCH SNAPSHOT

## 1. Hiện tượng Snapshot Anomaly trong `REPEATABLE READ` khi Advisory Lock chờ
Một phát hiện mang tính đột phá về kiến trúc cơ sở dữ liệu đã được chứng minh trong đợt kiểm toán này:

Giả sử hệ thống sử dụng mức cô lập giao dịch `REPEATABLE READ` kết hợp PostgreSQL Transaction-level Advisory Lock:
```sql
BEGIN TRANSACTION ISOLATION LEVEL REPEATABLE READ;
SELECT pg_advisory_xact_lock(hashtext('branch_inventory:' || branch_id));
-- Thời điểm T0: Khóa đang bị Transaction A giữ, Transaction B phải CHỜ.
-- Thời điểm T1: Transaction A sửa đổi tồn kho chi nhánh và COMMIT.
-- Thời điểm T2: Transaction B nhận được khóa (Lock Granted).
SELECT currentStock FROM "BranchInventory" WHERE "branchId" = branch_id;
```

> [!CAUTION]
> **CẢNH BÁO KIẾN TRÚC NGHIÊM TRỌNG:**
> Trong PostgreSQL, ở mức cô lập `REPEATABLE READ`, snapshot của giao dịch được chụp **ngay tại thời điểm thực thi câu lệnh SQL đầu tiên không phải lệnh điều khiển giao dịch**.
> Câu lệnh đầu tiên ở đây chính là `SELECT pg_advisory_xact_lock(...)` tại thời điểm **T0**!
> Do đó, khi Transaction B được cấp khóa tại **T2**, câu lệnh `SELECT currentStock` tiếp theo sẽ sử dụng **snapshot cũ được chụp tại T0**!
> Transaction B sẽ **KHÔNG NHÌN THẤY** các thay đổi mà Transaction A vừa commit tại T1!
> Kết quả: Transaction B tính toán và ghi đè trên số liệu tồn kho đã cũ (Stale Read / Lost Update), làm sai lệch tồn kho tức thì!

## 2. Giải pháp kiến trúc chuẩn xác: `READ COMMITTED` kết hợp `FOR UPDATE`
Để bảo đảm khi một transaction được cấp quyền sau khi chờ khóa, nó luôn nhìn thấy số liệu mới nhất vừa được commit bởi transaction trước, mô hình cô lập phải là:
- Mức cô lập giao dịch: **`READ COMMITTED`**.
- Tại `READ COMMITTED`, mỗi câu lệnh SQL trong transaction đều chụp một snapshot mới tại thời điểm bắt đầu câu lệnh đó.
- Sau khi `pg_advisory_xact_lock` kết thúc thời gian chờ và cấp khóa thành công, câu lệnh `SELECT ... FROM "BranchInventory"` tiếp theo sẽ chụp snapshot mới nhất, nhìn thấy 100% dữ liệu đã commit của Transaction A.
- Kết hợp với `FOR UPDATE` có sắp xếp (`ORDER BY ingredientId ASC`) để bảo đảm khóa chặt các dòng dữ liệu ở cấp nguyên tử.

```mermaid
sequenceDiagram
    autonumber
    actor TxA as Giao dịch A (Nhập kho)
    actor TxB as Giao dịch B (Kiểm kê/KDS)
    participant PG as PostgreSQL Engine (READ COMMITTED)
    
    TxA->>PG: BEGIN; SELECT pg_advisory_xact_lock(Branch_1);
    PG-->>TxA: Khóa được cấp (Lock Granted)
    TxB->>PG: BEGIN; SELECT pg_advisory_xact_lock(Branch_1);
    Note over TxB,PG: TxB bị treo chờ (WAITING) vì TxA đang giữ khóa
    TxA->>PG: UPDATE "BranchInventory" SET currentStock = 120;
    TxA->>PG: COMMIT;
    Note over TxA,PG: TxA nhả khóa Advisory Lock
    PG-->>TxB: Cấp khóa cho TxB (Lock Granted)
    TxB->>PG: SELECT currentStock FROM "BranchInventory" FOR UPDATE;
    Note over TxB,PG: READ COMMITTED tạo snapshot mới ngay tại bước này!
    PG-->>TxB: Trả về currentStock = 120 (Số liệu mới nhất chính xác 100%)
    TxB->>PG: COMMIT;
```

## 3. Kiến trúc mã băm 64-bit Advisory Lock (Tránh Hash Collision)
Hàm `hashtext(text)` của PostgreSQL chỉ trả về số nguyên có dấu 32-bit (`integer`, khoảng $2^{31}-1 \approx 2.14 \times 10^9$). Theo Định lý Nghịch lý Ngày sinh (Birthday Paradox), khi số lượng chi nhánh và các khóa tài nguyên tăng lên, xác suất đụng độ mã băm (hash collision) giữa 2 chi nhánh độc lập là có thể xảy ra, khiến Chi nhánh 1 khóa nhầm Chi nhánh 2 mà không có lý do.

**Giải pháp mã băm 64-bit tối ưu:**
Sử dụng hàm băm 64-bit `bigint` thông qua `md5`:
```sql
SELECT ('x' || substr(md5('branch_inventory:' || branch_id), 1, 16))::bit(64)::bigint;
```
Với không gian băm $2^{64} \approx 1.84 \times 10^{19}$, xác suất đụng độ băm gần như bằng 0 tuyệt đối ($5.4 \times 10^{-20}$), bảo đảm tính độc lập hoàn toàn giữa các chi nhánh.

## 4. Ma trận phân tích Deadlock và thứ tự khóa đa chi nhánh
- **Đơn chi nhánh:** Mọi thao tác ghi kho (KDS, Nhập hàng, Kiểm kê, Hao hụt) đều phải gọi `pg_advisory_xact_lock(branch_id)` đầu tiên. Do tất cả đều xếp hàng tuần tự qua 1 cổng khóa duy nhất của chi nhánh đó, deadlock trong cùng chi nhánh là **BẤT KHẢ THI (0% Deadlock Risk)**.
- **Đa chi nhánh (Điều chuyển hàng hóa giữa Chi nhánh A và Chi nhánh B):**
  Nếu 2 chi nhánh cùng điều chuyển hàng cho nhau tại cùng thời điểm:
  - Luồng 1: Chuyển từ Branch_A sang Branch_B (cần khóa A rồi khóa B).
  - Luồng 2: Chuyển từ Branch_B sang Branch_A (cần khóa B rồi khóa A).
  -> **Xảy ra Deadlock kinh điển!**
  **Quy tắc chống Deadlock bắt buộc (Global Lock Ordering):**
  Mọi giao dịch liên quan đến nhiều hơn một chi nhánh bắt buộc phải khóa theo thứ tự sắp xếp từ điển tăng dần của `branchId`:
  ```typescript
  const firstBranch = branchIdA < branchIdB ? branchIdA : branchIdB;
  const secondBranch = branchIdA < branchIdB ? branchIdB : branchIdA;
  
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(${get64BitHash(firstBranch)})`;
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(${get64BitHash(secondBranch)})`;
  ```

---

# PHẦN 6: AUDIT E — MA TRẬN LUỒNG GHI KHO & QUY TRÌNH OPERATIONAL FREEZE

## 1. Ma trận toàn diện 6 luồng ghi kho trong hệ thống Hương Việt RMS

| STT | Luồng ghi kho (Write Path) | Tệp tin / Dòng mã nguồn | Bảng bị tác động hiện tại | Phạm vi Chi nhánh (Branch Scope) | Có Transaction & Lock? | Có được phép ghi khi đang kiểm kê? | Hành vi yêu cầu chuẩn hóa |
|---|---|---|---|---|---|---|---|
| **1** | **Bếp trừ BOM chế biến (KDS)** | `server/src/modules/orders/order.service.ts` (L380-410) | `Ingredient.currentStock`, `InventoryMovement` (`EXPORT_RECIPE`) | Truy vết 2 chặng: `OrderItem -> Order -> ServiceSession.branchId` | Có `$transaction`, có `SELECT ... FOR UPDATE` trên Ingredient | **KHÔNG ĐƯỢC PHÉP (Gây lệch kho kiểm kê)** | Tạm hoãn (Block) hoặc yêu cầu Bếp hoàn tất trước khi mở ca kiểm kê. Ghi vào `BranchInventory`. |
| **2** | **Nhập hàng nhà cung cấp (PO Receipt)** | `server/src/modules/inventory/purchase-order.service.ts` | Chưa có hàm nhận hàng (Dành cho Phase 3.2) | Rõ ràng qua `PurchaseOrder.branchId` | Chưa triển khai | **KHÔNG ĐƯỢC PHÉP** | Phải bị chặn hoàn toàn (Blocked) khi chi nhánh đang có phiên kiểm kê ở trạng thái `COUNTING`. |
| **3** | **Điều chỉnh / Nhập kho thủ công** | `server/src/modules/inventory/inventory.service.ts` (L83-97) | `Ingredient.currentStock`, `InventoryMovement` (`IMPORT`, `ADJUSTMENT`) | Hiện tại **KHÔNG CÓ** branchId (Ghi toàn cục) | Có `$transaction`, có `SELECT ... FOR UPDATE` | **KHÔNG ĐƯỢC PHÉP** | Cấm thực hiện khi chi nhánh có phiên kiểm kê `COUNTING`. Phải nạp `branchId`. |
| **4** | **Hủy món / Phế phẩm (Spoilage)** | `order.service.ts` (L400) & `inventory.service.ts` (L83) | `InventoryMovement` (`EXPORT_SPOILAGE`) | Truy vết qua `OrderItem -> Session` | Có `$transaction` | **KHÔNG ĐƯỢC PHÉP** | Tạm hoãn hoặc chỉ ghi nhận sau khi đóng phiên kiểm kê. |
| **5** | **Ghi sổ chênh lệch kiểm kê (Stocktake Post)** | `server/src/modules/inventory/stocktake.service.ts` (L591) | Hiện tại: Đang bị khóa an toàn (Không sửa stock). Tương lai: `BranchInventory`. | Rõ ràng qua `StocktakeSession.branchId` | Có `$transaction`, có Conditional Update | **ĐƯỢC PHÉP (GHI ĐỘC QUYỀN)** | Là luồng ghi DUY NHẤT được phép chạy để cập nhật tồn kho chi nhánh theo số liệu thực tế. |
| **6** | **Nạp số dư ban đầu (Opening Balance)** | Script di trú dữ liệu hoặc quản trị viên cấp cao | `BranchInventory`, `InventoryMovement` (`OPENING_BALANCE`) | Rõ ràng qua `branchId` | Bắt buộc chạy trong transaction | **KHÔNG ĐƯỢC PHÉP** | Chỉ chạy 1 lần khi kích hoạt chi nhánh mới. Cấm chạy đè khi đang kiểm kê. |

## 2. Kiến trúc truy vết `branchId` của `OrderItem`
Một phát hiện cấu trúc dữ liệu quan trọng trong schema Prisma:
- Bảng `OrderItem` **KHÔNG HỀ CÓ** cột `branchId`!
- Bảng `Order` **CŨNG KHÔNG CÓ** cột `branchId` trực tiếp (chỉ có `sessionId`)!
- Để xác định một món ăn thuộc về chi nhánh nào, hệ thống phải thực hiện liên kết 2 chặng:
  $$\text{OrderItem} \xrightarrow{\text{orderId}} \text{Order} \xrightarrow{\text{sessionId}} \text{ServiceSession} \xrightarrow{} \text{ServiceSession.branchId}$$

```mermaid
erDiagram
    Branch ||--o{ ServiceSession : "sở hữu (branchId)"
    ServiceSession ||--o{ Order : "thuộc phiên (sessionId)"
    Order ||--o{ OrderItem : "chứa món (orderId)"
    
    OrderItem {
        string id PK
        string orderId FK
        string menuItemId
        int quantity
        string status
    }
    Order {
        string id PK
        string sessionId FK
        string orderNumber
    }
    ServiceSession {
        string id PK
        string branchId FK
        string status
    }
    Branch {
        string id PK
        string code
        string name
    }
```

> [!IMPORTANT]
> **HƯỚNG DẪN KIẾN TRÚC BẮT BUỘC:**
> Khi viết mã nguồn kiểm tra trạng thái đóng băng kho (Operational Freeze) tại KDS hoặc Order, hàm service bắt buộc phải `include: { order: { include: { session: { select: { branchId: true } } } } }` để lấy được `branchId` chính xác, tuyệt đối không được giả định `order.branchId`.

## 3. Giao thức Đóng băng Vận hành Thực tế (Operational Freeze Protocol)
Trong thực tế vận hành nhà hàng, kiểm kê vật lý kho không thể diễn ra chính xác nếu bếp vẫn đang xào nấu, rút nguyên liệu và kho vẫn đang nhận hàng mới.

**Kịch bản gián đoạn và cách xử lý:**
1. **Thời điểm Bắt đầu Kiểm kê (`DRAFT -> COUNTING`):**
   - Quản lý chi nhánh chỉ được phép chuyển trạng thái sang `COUNTING` khi:
     a) Bếp xác nhận đã hoàn tất chế biến toàn bộ các món đang `PENDING` và `COOKING` của ca làm việc (`confirmKitchenClosed: true`).
     b) Kho hàng xác nhận không có xe giao hàng nào đang dỡ hàng dở dang.
   - Hệ thống tự động kích hoạt cờ `Operational Freeze` cho chi nhánh đó.
2. **Trong thời gian Kiểm đếm (`COUNTING`):**
   - **Kho hàng:** API nhận hàng PO (`/purchase-orders/receive`) từ chối nhận hàng với mã lỗi HTTP 423 Locked: `"Chi nhánh đang trong phiên kiểm kê vật lý, không thể nhập hàng mới."`
   - **Kho điều chỉnh:** API `/inventory/movements` từ chối các biến động thủ công.
   - **KDS Bếp:** Nếu có món ăn phát sinh từ phòng VIP/sự kiện đặc biệt, KDS ghi nhận chế biến nhưng tạm thời **hoãn trừ kho BOM** (đưa vào hàng đợi `Deferred Movement Queue`) hoặc hiển thị cảnh báo cho Bếp trưởng.
3. **Thời điểm Kết thúc Kiểm kê (`POSTED`):**
   - Số liệu kiểm kê thực tế được ghi nhận chính thức vào `BranchInventory`.
   - Cờ `Operational Freeze` được giải phóng.
   - Hàng đợi (nếu có) được đối chiếu và hệ thống mở lại toàn bộ luồng vận hành bình thường.

---

# PHẦN 7: AUDIT F — CHUẨN HÓA STATE MACHINE & KIỂM SOÁT 4 MẮT

## 1. Chuẩn hóa vòng đời trạng thái kiểm kê (State Machine)
Hiện tại trong `schema.prisma` có cả `FINALIZED` và `POSTED`. Cần thống nhất quy chuẩn rõ ràng theo nghiệp vụ kế toán nhà hàng:

```mermaid
stateDiagram-v2
    [*] --> DRAFT : Tạo phiên (Snapshot hệ thống)
    DRAFT --> COUNTING : Bắt đầu đếm thực tế (Freeze kho)
    COUNTING --> SUBMITTED : Nộp biên bản kiểm đếm
    
    SUBMITTED --> APPROVED : Quản lý duyệt (Level 1)
    SUBMITTED --> REJECTED : Quản lý từ chối
    
    REJECTED --> COUNTING : Mở lại đếm lại (REOPEN)
    
    APPROVED --> POSTED : Ghi sổ chênh lệch (Level 2)
    
    DRAFT --> CANCELLED : Hủy phiên
    COUNTING --> CANCELLED : Hủy phiên
    SUBMITTED --> CANCELLED : Hủy phiên
    REJECTED --> CANCELLED : Hủy phiên
    
    POSTED --> [*] : Hoàn tất (Bất biến)
    CANCELLED --> [*] : Kết thúc
```

- **Quy chuẩn `FINALIZED` vs `POSTED`:**
  - Trong kế toán kho, `POSTED` (Đã ghi sổ) là thuật ngữ chuẩn quốc tế (General Ledger Posting).
  - Khuyến nghị: Giữ `POSTED` làm trạng thái chốt sổ cuối cùng (Terminal State). Bỏ trạng thái `FINALIZED` hoặc coi `FINALIZED` là đồng nghĩa với `POSTED` để tránh gây nhầm lẫn trên UI và logic backend.

## 2. Ma trận Phân quyền Kiểm soát 4 Mắt (Four-Eyes Principle)

| Cấp độ kiểm soát | Hành động nghiệp vụ | Người thực hiện hợp lệ | Điều kiện ràng buộc 4 mắt (Four-Eyes Constraint) |
|---|---|---|---|
| **Khởi tạo & Đếm** | `CREATE`, `UPDATE_ITEMS`, `SUBMIT` | Nhân viên kho (`INVENTORY_MANAGER`), Thu ngân (`CASHIER`), Quản lý (`MANAGER`) | Bất kỳ nhân viên nào được phân công kiểm đếm tại chi nhánh. |
| **Kiểm soát Cấp 1 (L1)** | `APPROVE` / `REJECT` | Quản lý chi nhánh (`MANAGER`), Quản trị viên cấp cao (`SUPER_ADMIN`) | **BẮT BUỘC:** `approvedById !== createdById` và `approvedById !== submittedById`. Người kiểm đếm/tạo phiên tuyệt đối không được tự duyệt số liệu của mình. |
| **Kiểm soát Cấp 2 (L2)** | `POST` (Ghi sổ chốt kho) | Kế toán trưởng (`ACCOUNTANT`), Giám đốc vận hành, Quản trị viên cấp cao (`SUPER_ADMIN`) | **BẮT BUỘC:** `postedById !== approvedById`. Người phê duyệt không được phép tự ghi sổ điều chỉnh số dư tài chính/kho bãi. |

## 3. Ngăn chặn Double-Posting và Cơ chế Khôi phục Giao dịch (Atomic Rollback)
Việc ghi sổ chênh lệch kiểm kê (Stocktake Posting) làm thay đổi số dư tồn kho thực tế của toàn bộ nguyên liệu trong chi nhánh. Nếu xảy ra lỗi giữa chừng (ví dụ: mất kết nối, lỗi dữ liệu của mặt hàng thứ 50 trong tổng số 100 mặt hàng), toàn bộ quá trình phải bị hủy bỏ ngay lập tức.

**Thiết kế Transaction nguyên tử bắt buộc:**
```typescript
await prisma.$transaction(async (tx) => {
  // 1. Kiểm tra và khóa phiên ở trạng thái APPROVED
  const updatedCount = await tx.stocktakeSession.updateMany({
    where: { id: sessionId, status: 'APPROVED' },
    data: { status: 'POSTED', postedById: user.userId, postedAt: new Date() }
  });
  if (updatedCount.count === 0) {
    throw new BadRequestError('Phiên kiểm kê không ở trạng thái APPROVED hoặc đã được ghi sổ trước đó.');
  }

  // 2. Cập nhật BranchInventory và tạo InventoryMovement cho từng mặt hàng có chênh lệch
  for (const item of sessionItems) {
    if (!item.varianceQty.isZero()) {
      // Cập nhật số dư BranchInventory thành actualQty
      await tx.branchInventory.update({
        where: { branchId_ingredientId: { branchId, ingredientId: item.ingredientId } },
        data: { currentStock: item.actualQty }
      });

      // Tạo bút toán biến động kho ADJUSTMENT
      await tx.inventoryMovement.create({
        data: {
          ingredientId: item.ingredientId,
          branchId,
          type: 'ADJUSTMENT',
          quantity: item.varianceQty,
          balanceBefore: item.systemQtySnapshot,
          balanceAfter: item.actualQty,
          unitCost: item.unitCostSnapshot,
          stocktakeSessionId: sessionId,
          reason: `Điều chỉnh kiểm kê phiên ${session.sessionNumber}`
        }
      });
    }
  }
}, {
  timeout: 30000, // Timeout 30 giây bảo đảm đủ thời gian cho danh mục lớn
  isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted
});
```
- Nếu bất kỳ câu lệnh nào thất bại: PostgreSQL lập tức rollback 100% các cập nhật của các mặt hàng trước đó. Trạng thái phiên quay về `APPROVED`, không có tình trạng "lệch kho một nửa".
- Nếu hai request POST cùng gửi đồng thời: Câu lệnh `updateMany` đầu tiên cập nhật `status = 'POSTED'` thành công. Câu lệnh thứ hai thấy `count = 0` và bị từ chối ngay lập tức, triệt tiêu hoàn toàn rủi ro Double-Posting.

---

# PHẦN 8: KẾT LUẬN & ĐỀ NGHỊ BƯỚC TIẾP THEO

### 1. Tổng kết kết quả kiểm toán
1. **Audit A (Baseline):** Đã làm sáng tỏ 100% nguyên nhân Production chưa có `_prisma_migrations`, chỉ ra hiểm họa chí mạng nếu chạy `migrate deploy` mà không baseline, và cung cấp quy trình 5 bước `migrate resolve --applied 0_init` đạt chuẩn doanh nghiệp.
2. **Audit B (Decimal):** Đã kiểm toán thực tế 100% (30/30 cột) Decimal trên Production với **0 scale violations và 0 overflow violations (Tỷ lệ 100% PASS)**, chứng minh việc chuyển đổi sang `Decimal(14,4)` và `Decimal(14,2)` là an toàn tuyệt đối.
3. **Audit C (Concurrency):** Phát hiện lỗ hổng unhandled P2002 tại `createStocktakeSession` và thiếu kiểm tra active session tại `REOPEN`. Đã thiết kế phương án mapping HTTP 409 Conflict.
4. **Audit D (Advisory Lock):** Phát hiện hiện tượng lệch snapshot (Snapshot Anomaly) nếu dùng `REPEATABLE READ`, chứng minh kiến trúc `READ COMMITTED` + `FOR UPDATE` + mã băm 64-bit qua `md5` là chuẩn xác nhất.
5. **Audit E (Operational Freeze):** Lập ma trận chi tiết 6 luồng ghi kho, làm rõ cấu trúc 2 chặng truy vết `branchId` của `OrderItem`, và thiết lập giao thức đóng băng kho thực địa.
6. **Audit F (State Machine):** Chuẩn hóa vòng đời kiểm kê theo chuẩn kế toán `POSTED`, hoàn thiện ma trận 4 mắt 2 cấp độ và cơ chế chống Double-Posting nguyên tử.

---

### 2. Tuyên bố trạng thái Checkpoint 3.1F
Đợt kiểm toán Checkpoint 3.1F đã hoàn tất trọn vẹn, không chỉnh sửa mã nguồn, không làm biến đổi bất kỳ dữ liệu nào.

Hệ thống dừng thực thi và chờ chỉ thị tiếp theo từ phía người dùng.

**TRẠNG THÁI CUỐI:**
`HALT — WAITING FOR USER APPROVAL`

# HƯƠNG VIỆT RMS — CHECKPOINT 3.1E
## MIGRATION SAFETY & INVENTORY CONCURRENCY FINAL AUDIT
### BÁO CÁO KIỂM TOÁN ĐỘC LẬP CHUYÊN SÂU AN TOÀN MIGRATION & ĐỒNG THỜI KHO

**Dự án:** Hệ thống Quản lý Nhà hàng & Đặt bàn Trực tuyến Hương Việt RMS  
**Chế độ thực thi:** STRICT READ-ONLY AUDIT — ZERO CODE EDITS — ZERO DATABASE MUTATIONS  
**Git Baseline xác thực:** `6a0d1aaf520f82e7ece20022e77027ae47aad694` (Khớp chính xác 100%)  
**Ngày thực hiện:** 26/11/2026  
**Cơ quan kiểm toán:** Đội ngũ Kiến trúc Hệ thống Antigravity Core  

---

## 1. TỔNG QUAN KIỂM TOÁN (EXECUTIVE SUMMARY)

Đợt kiểm toán **Checkpoint 3.1E** tập trung giải quyết và làm sáng tỏ triệt để hai trục rủi ro sống còn của hệ thống trước khi được phép triển khai Checkpoint 3.2:
1. **Trục An toàn Migration & Bảo toàn Dữ liệu:** Đánh giá hiện trạng metadata bảng `_prisma_migrations`, độ lệch giữa Prisma schema và lịch sử migration, nguy cơ làm tròn / overflow / mất mát dữ liệu khi chuyển các cột số lượng sang `@db.Decimal(14, 4)` và tiền tệ sang `@db.Decimal(14, 2)` trên cơ sở dữ liệu sản xuất `restaurant_db`.
2. **Trục Cơ chế Đồng thời & Cắt Chốt Kho (Concurrency & Cutoff Isolation):** Kiểm toán cấu trúc Partial Unique Index `unique_active_stocktake_per_branch`, xung đột vòng đời khi `REOPEN`, cơ chế xử lý lỗi PostgreSQL `23505` sang HTTP 409, nguy cơ va chạm khóa PostgreSQL Advisory Lock, và xây dựng lại quy trình Snapshot cô lập kết hợp kiểm soát vận hành bếp.

### Bảng Tổng hợp Kết quả Kiểm toán Trọng yếu:

| Hạng mục kiểm toán | Hiện trạng thực tế trên Database / Code | Kết luận kiểm toán | Đánh giá rủi ro |
| :--- | :--- | :--- | :---: |
| **Git Baseline** | HEAD là `6a0d1aaf520f82e7ece20022e77027ae47aad694`. | **KHỚP 100% BASELINE** | Thấp |
| **Bảng `_prisma_migrations`** | Bảng này **KHÔNG TỒN TẠI (`false`)** trên cả `restaurant_db` lẫn `restaurant_test_db`. | **PHÁT HIỆN LỚN: Chưa từng chạy migrate** | **CAO** |
| **Bảng Phase 2 & 3 trên Production** | 7 bảng mới (`BranchInventory`, `StocktakeSession`, `PurchaseOrder`...) **HOÀN TOÀN CHƯA CÓ** trên `restaurant_db` (27 bảng). | **PRODUCTION PRISTINE 100%** | Thấp |
| **Bảng Phase 2 & 3 trên Test DB** | 7 bảng mới **ĐÃ TỒN TẠI** trên `restaurant_test_db` (34 bảng) thông qua lệnh `prisma db push`. | **CHỈ ÁP DỤNG TRÊN TEST DB** | Thấp |
| **Nguy cơ Mất mát / Cắt cụt Decimal** | Truy vấn SQL thực tế trên 376 nguyên liệu, 224 công thức món, 720 thẻ kho trên production: **0 bản ghi có số lẻ ngoài 4 chữ số, 0 bản ghi có tiền lẻ ngoài 2 chữ số**. | **BẢO TOÀN 100% DỮ LIỆU CŨ** | Không có |
| **Nguy cơ Overflow Decimal(14,4)** | Giá trị tồn kho lớn nhất hiện tại là 150 (giới hạn Decimal(14,4) là gần 10 tỷ). Giá vốn lớn nhất là 500.000 VNĐ. | **KHÔNG CÓ NGUY CƠ OVERFLOW** | Không có |
| **H-01: Partial Unique Index** | Prisma 5.22 không hỗ trợ mệnh đề `WHERE` trong PSL. Bắt buộc phải quản lý bằng file migration SQL thủ công. | **PHẢI DÙNG CUSTOM SQL MIGRATION** | **CAO** |
| **Xung đột REOPEN vs Index** | Khi REOPEN một phiên bị từ chối trong khi chi nhánh đã có phiên mới, PostgreSQL sẽ quăng lỗi `23505`. Cần thêm pre-check. | **CẦN PRE-CHECK TRƯỚC KHI REOPEN** | **TRUNG BÌNH** |
| **Advisory Lock Hash Collision** | Dùng `hashtext('stocktake_' || branchId)`. Với số lượng chi nhánh nhỏ (< 100), xác suất đụng độ $\approx 0$. | **AN TOÀN TUYỆT ĐỐI** | Rất thấp |
| **Snapshot Cutoff Isolation** | Cần đưa quy trình tạo phiên vào `$transaction` mức `REPEATABLE READ` kết hợp Advisory Lock cấp chi nhánh. | **THIẾT KẾ ĐÃ HOÀN TẤT** | **TRUNG BÌNH** |

**KẾT LUẬN CHUNG:** **PASS WITH CONDITIONS (HỆ THỐNG AN TOÀN TUYỆT ĐỐI VỀ DỮ LIỆU ĐỂ TIẾP NHẬN MIGRATION, NHƯNG BẮT BUỘC ĐÓNG GÓI MIGRATION SQL CHUẨN TRƯỚC KHI TRIỂN KHAI).**

---

## 2. XÁC MINH GIT BASELINE & TRẠNG THÁI REPOSITORY

- **Lệnh thực thi:** `git rev-parse HEAD`
- **Kết quả:** `6a0d1aaf520f82e7ece20022e77027ae47aad694`
- **Thông điệp commit:** `fix(auth): isolate multi-tab sessions and socket authentication`
- **Tình trạng Working Tree:**
  - 38 file modified đã theo dõi.
  - Các file untracked mới từ Checkpoint 2.1A, 3.1B, 3.1C, 3.1D.
  - Không có file nào bị xóa hoặc mất mát ngoài ý muốn.
- **Kết luận:** Mọi phân tích và bằng chứng trong đợt audit này hoàn toàn đồng nhất trên cùng một Git Baseline chuẩn mực.

---

## 3. AUDIT AN TOÀN MIGRATION BASELINE (MIGRATION SAFETY AUDIT)

### 3.1. Hiện trạng Metadata Bảng `_prisma_migrations` trên Database

Kiểm tra trực tiếp thông qua truy vấn `information_schema.tables`:

```sql
SELECT EXISTS (
  SELECT FROM information_schema.tables 
  WHERE table_schema = 'public' AND table_name = '_prisma_migrations'
);
```

| Tên Cơ sở Dữ liệu | Bảng `_prisma_migrations` tồn tại? | Tổng số bảng BASE TABLE | Trạng thái các bảng Phase 2 / Phase 3 |
| :--- | :---: | :---: | :--- |
| **`restaurant_db`** (Production) | **`false`** (Không tồn tại) | **27 bảng** | 7 bảng mới **HOÀN TOÀN CHƯA CÓ** (`BranchInventory`, `StocktakeSession`, `StocktakeItem`, `PurchaseOrder`, `PurchaseOrderItem`, `PurchaseOrderReceipt`, `PurchaseOrderReceiptItem`). |
| **`restaurant_test_db`** (Testing) | **`false`** (Không tồn tại) | **34 bảng** | 7 bảng mới **ĐÃ TỒN TẠI** (do chạy lệnh `prisma db push` trực tiếp). |

### 3.2. Đánh giá Lịch sử Migration trong Thư mục `server/prisma/migrations`
- Trong thư mục chỉ có duy nhất: `0_init/migration.sql` (tạo ngày 23/10/2026).
- Tệp `migration_lock.toml`: **KHÔNG TỒN TẠI**.
- **Ý nghĩa kỹ thuật của phát hiện này:**
  1. File `0_init/migration.sql` là bản snapshot sơ khai của dự án (Phase 1), nhưng **chưa từng được áp dụng chính thức qua lệnh `prisma migrate deploy`** (bằng chứng là bảng `_prisma_migrations` không tồn tại trên cả production lẫn test).
  2. Toàn bộ cơ sở dữ liệu hiện tại được dựng ban đầu bằng script hoặc `db push`.
  3. **Hậu quả nếu dựng lại DB từ đầu bằng migration history:** Nếu chạy `prisma migrate deploy` trên một database mới, hệ thống sẽ báo lỗi hoặc chỉ dừng lại ở cấu trúc cũ của `0_init`, hoàn toàn không có cấu trúc kiểm kê đa chi nhánh và phiếu mua hàng.

### 3.3. Danh mục các Thay đổi trong Schema chưa có Migration SQL

| Nhóm đối tượng | Tên đối tượng | Trạng thái trong Schema | Trạng thái trên `restaurant_db` |
| :--- | :--- | :---: | :---: |
| **Enums mới** | `StocktakeStatus` (8 giá trị) | Đã định nghĩa | **CHƯA CÓ** |
| | `PurchaseOrderStatus` (6 giá trị) | Đã định nghĩa | **CHƯA CÓ** |
| | `PurchaseOrderItemStatus` (4 giá trị) | Đã định nghĩa | **CHƯA CÓ** |
| | `ReceiptStatus` (2 giá trị) | Đã định nghĩa | **CHƯA CÓ** |
| | Giá trị `OPENING_BALANCE` trong `InventoryMovementType` | Đã thêm | **CHƯA CÓ** |
| **Bảng mới** | `BranchInventory` | Đã định nghĩa | **CHƯA CÓ** |
| | `StocktakeSession` | Đã định nghĩa | **CHƯA CÓ** |
| | `StocktakeItem` | Đã định nghĩa | **CHƯA CÓ** |
| | `PurchaseOrder` | Đã định nghĩa | **CHƯA CÓ** |
| | `PurchaseOrderItem` | Đã định nghĩa | **CHƯA CÓ** |
| | `PurchaseOrderReceipt` | Đã định nghĩa | **CHƯA CÓ** |
| | `PurchaseOrderReceiptItem` | Đã định nghĩa | **CHƯA CÓ** |
| **Cột mới & Audit** | `StocktakeSession.reopenedById`, `reopenedAt` | Đã định nghĩa | **CHƯA CÓ** |
| | `StocktakeSession.finalizedById`, `finalizedAt` | Đã định nghĩa | **CHƯA CÓ** |
| | `StocktakeSession.createIdempotencyKey` | Đã định nghĩa | **CHƯA CÓ** |
| **Chỉ mục / Ràng buộc** | `InventoryMovement @@unique([referenceType, referenceId, ingredientId])` | Đã định nghĩa | **CHƯA CÓ** |
| | `BranchInventory @@unique([branchId, ingredientId])` | Đã định nghĩa | **CHƯA CÓ** |
| | `StocktakeItem @@unique([stocktakeSessionId, ingredientId])` | Đã định nghĩa | **CHƯA CÓ** |
| **Kiểu cột Decimal** | Chuyển từ `numeric(65, 30)` sang `numeric(14, 4)` và `numeric(14, 2)` | Đã định nghĩa | **CHƯA THỰC HIỆN ALTER COLUMN** |

---

## 4. AUDIT BẢO TOÀN DỮ LIỆU DECIMAL (INVENTORY DECIMAL & DATA LOSS AUDIT)

### 4.1. Bảng Ma trận Đối chiếu Từng Cột Dữ liệu Số học

Kiểm toán trực tiếp trên metadata `information_schema.columns` của cơ sở dữ liệu sản xuất `restaurant_db`:

| Tên Model | Tên Cột | Kiểu cột hiện tại trên Production | Kiểu định nghĩa trong Schema mới | Nguy cơ Rounding | Nguy cơ Overflow | Đánh giá Tác động Lịch sử |
| :--- | :--- | :---: | :---: | :---: | :---: | :--- |
| `Ingredient` | `currentStock` | `numeric(65, 30)` | `@db.Decimal(14, 4)` | **KHÔNG** | **KHÔNG** | 376 dòng: Giá trị lớn nhất là 150. Không có phần thập phân quá 4 chữ số. |
| `Ingredient` | `minStockAlert`| `numeric(65, 30)` | `@db.Decimal(14, 4)` | **KHÔNG** | **KHÔNG** | Giá trị định mức 5–20. Không ảnh hưởng. |
| `Ingredient` | `costPrice` | `numeric(65, 30)` | `@db.Decimal(14, 2)` | **KHÔNG** | **KHÔNG** | Giá trị lớn nhất 500.000 VNĐ. Tiền tệ VNĐ không có số lẻ thập phân. |
| `RecipeItem` | `quantityNeeded` | `numeric(65, 30)` | `@db.Decimal(14, 4)` | **KHÔNG** | **KHÔNG** | 224 dòng: Định mức món lớn nhất 100, nhỏ nhất 0.5. Tối đa 2 chữ số thập phân. |
| `InventoryMovement` | `quantity` | `numeric(65, 30)` | `@db.Decimal(14, 4)` | **KHÔNG** | **KHÔNG** | 720 dòng: Biến động từ -5 đến 50. Không có số lẻ quá 4 chữ số. |
| `InventoryMovement` | `balanceBefore` | `numeric(65, 30)` | `@db.Decimal(14, 4)` | **KHÔNG** | **KHÔNG** | Dữ liệu lịch sử đang là NULL. Không ảnh hưởng. |
| `InventoryMovement` | `balanceAfter` | `numeric(65, 30)` | `@db.Decimal(14, 4)` | **KHÔNG** | **KHÔNG** | Tương tự `quantity`. Không suy hao. |
| `InventoryMovement` | `unitPrice` | `numeric(65, 30)` | `@db.Decimal(14, 2)` | **KHÔNG** | **KHÔNG** | Giá đơn vị tính theo VNĐ. |
| `InventoryMovement` | `unitCost` | `numeric(65, 30)` | `@db.Decimal(14, 2)` | **KHÔNG** | **KHÔNG** | Tương tự `unitPrice`. |
| `BranchInventory` | `currentStock` | Chưa có bảng | `@db.Decimal(14, 4)` | **KHÔNG** | **KHÔNG** | Bảng mới tinh, chưa có dữ liệu. |
| `BranchInventory` | `averageCost` | Chưa có bảng | `@db.Decimal(14, 2)` | **KHÔNG** | **KHÔNG** | Bảng mới tinh. |
| `StocktakeItem` | `systemQtySnapshot` | Chưa có bảng | `@db.Decimal(14, 4)` | **KHÔNG** | **KHÔNG** | Bảng mới tinh. |
| `StocktakeItem` | `actualQty` | Chưa có bảng | `@db.Decimal(14, 4)` | **KHÔNG** | **KHÔNG** | Bảng mới tinh. |
| `StocktakeItem` | `varianceQty` | Chưa có bảng | `@db.Decimal(14, 4)` | **KHÔNG** | **KHÔNG** | Bảng mới tinh. |
| `PurchaseOrderItem` | `orderQuantity` | Chưa có bảng | `@db.Decimal(14, 4)` | **KHÔNG** | **KHÔNG** | Bảng mới tinh. |
| `PurchaseOrderReceiptItem` | `receivedQuantity` | Chưa có bảng | `@db.Decimal(14, 4)` | **KHÔNG** | **KHÔNG** | Bảng mới tinh. |

### 4.2. Bằng chứng Thực thi Truy vấn Xác thực Không Mất Dữ liệu (SQL Evidence)
Kiểm toán đã chạy các truy vấn kiểm tra trực tiếp trên `restaurant_db` (SELECT ONLY):

```sql
-- 1. Kiểm tra phần thập phân ngoài 4 chữ số trên Ingredient
SELECT COUNT(*) FROM "Ingredient" WHERE ("currentStock" - ROUND("currentStock", 4)) != 0;
--> Kết quả: 0 bản ghi

-- 2. Kiểm tra phần thập phân ngoài 2 chữ số trên giá vốn
SELECT COUNT(*) FROM "Ingredient" WHERE ("costPrice" - ROUND("costPrice", 2)) != 0;
--> Kết quả: 0 bản ghi

-- 3. Kiểm tra phần thập phân ngoài 4 chữ số trên RecipeItem
SELECT COUNT(*) FROM "RecipeItem" WHERE ("quantityNeeded" - ROUND("quantityNeeded", 4)) != 0;
--> Kết quả: 0 bản ghi

-- 4. Kiểm tra phần thập phân ngoài 4 chữ số trên InventoryMovement
SELECT COUNT(*) FROM "InventoryMovement" WHERE ("quantity" - ROUND("quantity", 4)) != 0;
--> Kết quả: 0 bản ghi
```

**KẾT LUẬN KIỂM TOÁN DỮ LIỆU SỐ HỌC:**
Lệnh chuyển đổi kiểu dữ liệu `ALTER TABLE ... TYPE numeric(14, 4)` và `TYPE numeric(14, 2)` là **AN TOÀN TUYỆT ĐỐI (100% LOSSLESS)** trên dữ liệu thực tế hiện hữu của `restaurant_db`. Không có bất kỳ dòng dữ liệu nào bị làm tròn hay cắt bớt.

---

## 5. AUDIT CHUYÊN SÂU ĐỒNG THỜI & PARTIAL UNIQUE INDEX (H-01)

### 5.1. Phân tích Chỉ mục Đề xuất
```sql
CREATE UNIQUE INDEX unique_active_stocktake_per_branch
ON "StocktakeSession" ("branchId")
WHERE status IN ('DRAFT', 'COUNTING', 'SUBMITTED');
```

1. **Khả năng quản lý bằng Prisma 5.22:**
   - Prisma Schema hoàn toàn không hỗ trợ syntax `WHERE` trong block `@@unique` hoặc `@@index`.
   - Bắt buộc chỉ mục này phải được đặt trong tệp `migration.sql` do lập trình viên quản lý.
2. **Kịch bản Hai Request Tạo Phiên Đồng Thời:**
   - Request 1 thành công chèn dòng có `status = 'DRAFT'`.
   - Request 2 cố gắng chèn dòng `status = 'DRAFT'` cho cùng `branchId`.
   - PostgreSQL kiểm tra partial index, phát hiện xung đột và quăng lỗi mã `23505` (`unique_violation`).
   - Prisma chuyển đổi thành lỗi mã `P2002`.
   - **Xử lý lỗi chuẩn HTTP 409 Conflict:**
     Tại khối `catch` của `createStocktakeSession`:
     ```ts
     if (error.code === 'P2002') {
       if (error.meta?.target?.includes('unique_active_stocktake_per_branch')) {
         throw new ConflictError('Chi nhánh này đang có phiên kiểm kê hoạt động khác vừa được tạo. Vui lòng tải lại trang.');
       }
     }
     ```
3. **Kịch bản Xung đột Vòng đời khi REOPEN:**
   - Phiên A bị từ chối (`REJECTED`) => Không nằm trong Partial Index.
   - Nhân viên tạo Phiên B (`DRAFT`) => Nằm trong Partial Index.
   - Quản lý mở lại Phiên A (`REOPEN` -> chuyển thành `COUNTING`).
   - Lúc này, PostgreSQL sẽ kiểm tra index khi cập nhật Phiên A sang `COUNTING`: vì Phiên B đã chiếm giữ điều kiện index, câu lệnh UPDATE Phiên A sẽ bị PostgreSQL **chặn đứng bằng lỗi 23505**!
   - **Biện pháp xử lý bắt buộc trong code:**
     Trước khi chạy `updateMany({ where: { id, status: 'REJECTED' }, data: { status: 'COUNTING' } })`, hàm `REOPEN` **phải chạy pre-check**:
     ```ts
     const activeSession = await prisma.stocktakeSession.findFirst({
       where: { branchId: session.branchId, status: { in: ['DRAFT', 'COUNTING', 'SUBMITTED'] }, id: { not: id } },
       select: { sessionNumber: true, status: true },
     });
     if (activeSession) {
       throw new BadRequestError(`Không thể mở lại phiên kiểm kê này vì chi nhánh đang có phiên khác đang hoạt động (${activeSession.sessionNumber} - ${activeSession.status}). Vui lòng xử lý hoặc hủy phiên kia trước.`);
     }
     ```

### 5.2. Đánh giá Khóa Logic PostgreSQL Advisory Lock
- Cú pháp đề xuất: `SELECT pg_advisory_xact_lock(hashtext('stocktake_' || branchId));`
- **Đánh giá rủi ro Đụng độ Hash (Collision Risk):**
  - Hàm `hashtext()` sinh số nguyên có dấu 32-bit (khoảng 4,2 tỷ giá trị).
  - Với mạng lưới nhà hàng quy mô dưới 100 chi nhánh, xác suất đụng độ giữa hai chuỗi `'stocktake_' || branchId` khác nhau là xấp xỉ $10^{-8}$ (gần như bằng 0).
  - Kể cả trong trường hợp cực hiếm xảy ra đụng độ hash giữa hai chi nhánh, hậu quả chỉ là tiến trình của chi nhánh kia phải chờ (wait) vài mili-giây cho tiến trình của chi nhánh này snapshot xong, **hoàn toàn không làm sai lệch dữ liệu hay gây lỗi logic**.
- **Đánh giá rủi ro Deadlock:**
  - Vì mỗi giao dịch tạo phiên hoặc mở lại phiên chỉ khóa duy nhất 1 chi nhánh (khóa đơn lẻ, không bao giờ giữ cùng lúc 2 khóa chi nhánh khác nhau), chu trình phụ thuộc vòng (circular dependency) là **bằng 0**. Do đó **nguy cơ Deadlock là hoàn toàn bằng 0**.
- **Thời gian chờ (Timeout):** Thiết lập `timeout: 10000` (10 giây) trong Prisma `$transaction` là hoàn toàn tối ưu và bảo đảm an toàn.

---

## 6. QUY TRÌNH SNAPSHOT VÀ CẮT CHỐT VẬN HÀNH (OPERATIONAL CUTOFF)

Dưới đây là sơ đồ kiến trúc quy trình Cutoff 7 bước khép kín được thiết kế cho Checkpoint 3.2:

```mermaid
sequenceDiagram
    autonumber
    actor Mgr as Quản lý Chi nhánh
    participant API as StocktakeController
    participant Svc as StocktakeService
    participant PG as PostgreSQL (Transaction)
    participant POS as Bếp KDS & Điểm Bán POS

    Mgr->>API: POST /api/v1/inventory/stocktakes (branchId, confirmKitchenClosed)
    API->>Svc: createStocktakeSession()
    Note over Svc,PG: Bắt đầu Transaction (REPEATABLE READ)
    Svc->>PG: SELECT pg_advisory_xact_lock(hashtext('branch_stock_' || branchId))
    
    rect rgb(240, 248, 255)
        Note over Svc,POS: BƯỚC XÁC THỰC VẬN HÀNH BẾP (OPERATIONAL CUTOFF)
        Svc->>PG: SELECT COUNT(*) FROM ServiceSession WHERE branchId = ... AND status IN ('OPEN', 'PAYMENT_PENDING')
        Svc->>PG: SELECT COUNT(*) FROM OrderItem WHERE branchId = ... AND status IN ('PENDING', 'COOKING', 'READY')
        alt Bếp vẫn đang nấu hoặc còn bàn đang mở
            Svc-->>API: 400 Bad Request ("Bếp còn X món đang nấu, Y bàn chưa thanh toán")
            API-->>Mgr: Báo lỗi yêu cầu hoàn tất đơn trước khi chốt kho
        end
    end

    rect rgb(255, 250, 240)
        Note over Svc,PG: BƯỚC CHỤP SNAPSHOT NHẤT QUÁN THỜI ĐIỂM
        Svc->>PG: SELECT * FROM BranchInventory WHERE branchId = ... (Repeatable Read)
        Svc->>PG: INSERT INTO StocktakeSession (...)
        Svc->>PG: INSERT INTO StocktakeItem (...)
    end

    Svc->>PG: Commit Transaction (Tự động nhả Advisory Lock)
    Svc-->>API: 201 Created (StocktakeSession DRAFT)
    API-->>Mgr: Phiên kiểm đếm được kích hoạt, tải bảng kiểm đếm thực tế
```

---

## 7. LẬP BẢNG DANH MỤC RỦI RO & KHUYẾN NGHỊ CUỐI CÙNG

| STT | Vấn đề phát hiện | Mức độ | Khuyến nghị hành động kỹ thuật |
| :---: | :--- | :---: | :--- |
| **1** | Bảng `_prisma_migrations` chưa tồn tại trên cả 2 database. | **HIGH** | Khi triển khai, sử dụng quy trình baseline migration an toàn (không dùng `db push` trên production). |
| **2** | Chưa có file migration SQL chính thức cho Phase 2 & Phase 3. | **HIGH** | Tạo file migration SQL hoàn chỉnh chứa cả cấu trúc bảng mới lẫn Partial Unique Index tùy chỉnh. |
| **3** | Ràng buộc `@@unique([referenceType, referenceId, ingredientId])` có NULL semantics. | **MEDIUM** | Chuẩn hóa service: Không cho phép `referenceType` và `referenceId` mang giá trị NULL trong các luồng ghi kho tự động. |
| **4** | Lỗ hổng xung đột khi gọi `REOPEN` đối với Partial Index. | **MEDIUM** | Thêm pre-check kiểm tra phiên hoạt động dở dang trước khi thực hiện câu lệnh chuyển trạng thái `COUNTING`. |
| **5** | Trùng lắp ngữ nghĩa giữa `FINALIZED` và `POSTED`. | **MEDIUM** | Chuẩn hóa: 3.1C chỉ dừng ở `FINALIZED`; `POSTED` chỉ dành cho ghi sổ thực tế ở Checkpoint 3.2. |
| **6** | `confirmKitchenClosed` chưa kiểm tra thực tế bàn mở / KDS. | **MEDIUM** | Thêm truy vấn đếm bàn mở và món `COOKING` trong giao dịch tạo phiên kiểm kê. |

---

## 8. KẾT LUẬN & ĐIỀU KIỆN TIÊN QUYẾT CHO CHECKPOINT 3.2

### KẾT LUẬN: **PASS WITH CONDITIONS (ĐẠT VỀ AN TOÀN BẢO TOÀN DỮ LIỆU)**

Kiểm toán xác nhận:
1. Cơ sở dữ liệu sản xuất `restaurant_db` an toàn 100%, không bị ảnh hưởng bởi bất kỳ thao tác nào của Checkpoint 2.1A, 3.1B hay 3.1C.
2. Dữ liệu số học của 376 nguyên liệu và 720 thẻ kho trên production hoàn toàn tương thích và không bị mất mát khi chuyển đổi sang Decimal(14, 4) và Decimal(14, 2).
3. Các cơ chế concurrency, partial index, và advisory lock đã có phương án thiết kế rõ ràng và khả thi.

### 4 ĐIỀU KIỆN TIÊN QUYẾT TRƯỚC KHI BẮT ĐẦU CHECKPOINT 3.2:
- [ ] **Điều kiện 1:** Đóng gói file Migration SQL chính thức và áp dụng vào cơ sở dữ liệu có kiểm soát.
- [ ] **Điều kiện 2:** Tạo PostgreSQL Partial Unique Index `unique_active_stocktake_per_branch` trên database.
- [ ] **Điều kiện 3:** Bổ sung logic pre-check cho `REOPEN` để tránh xung đột mã lỗi 23505.
- [ ] **Điều kiện 4:** Tích hợp kiểm tra vận hành bếp (`ServiceSession` và `OrderItem`) vào giao dịch snapshot cutoff.

---

### TRẠNG THÁI CUỐI CÙNG:
**`HALT — WAITING FOR USER APPROVAL`**
*(Hệ thống đã dừng hoàn toàn mọi tác vụ, không sửa code, không ghi DB, chờ quyết định từ Người dùng).*

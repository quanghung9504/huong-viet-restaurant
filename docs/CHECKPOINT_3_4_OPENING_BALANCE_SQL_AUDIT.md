# BÁO CÁO KIỂM TOÁN CƠ CHẾ SQL VÀ RÀNG BUỘC SỔ CÁI SỐ DƯ ĐẦU KỲ
## (OPENING BALANCE SQL & LEDGER CONSTRAINTS AUDIT REPORT)
### CHECKPOINT 3.4 — OPENING BALANCE VALIDATION & CUTOVER REHEARSAL
**Mã tài liệu:** AUD-SQL-3.4-202611  
**Mục tiêu:** Xác minh tính toàn vẹn DDL, ràng buộc chống ghi trùng, atomicity và audit trail của Sổ cái Opening Balance.

---

## 1. XÁC MINH SCHEMA VÀ ENUM DATABASE

### 1.1. Enum `InventoryMovementType`
* **Trong `schema.prisma` (Dòng 85-91):**
  ```prisma
  enum InventoryMovementType {
    OPENING_BALANCE  // Số dư đầu kỳ chốt từ kiểm kê
    IMPORT           // Nhập hàng từ nhà cung cấp
    EXPORT_RECIPE    // Xuất kho theo định lượng món bán ra
    EXPORT_SPOILAGE  // Xuất hủy hàng hỏng / hết hạn
    ADJUSTMENT       // Cân chỉnh sau khi kiểm kê
  }
  ```
* **Trong Migration DDL (Statement 8):**
  ```sql
  ALTER TYPE "InventoryMovementType" ADD VALUE IF NOT EXISTS 'OPENING_BALANCE';
  ```
* **Bằng chứng trên Database (`restaurant_test_db`):**
  Truy vấn `pg_enum` xác nhận nhãn `'OPENING_BALANCE'` tồn tại tại chỉ mục thứ 4 (`enumsortorder = 5`).
* **Đánh giá:** **PASSED**. Không cần và **tuyệt đối không được** sử dụng `PURCHASE_RECEIPT` để làm số dư đầu kỳ.

### 1.2. Kiểu dữ liệu số học (Decimal Precision & Scale)
* Các cột trên `BranchInventory` và `InventoryMovement` được khai báo:
  * `BranchInventory.currentStock`: `NUMERIC(14, 4)`
  * `BranchInventory.minStockAlert`: `NUMERIC(14, 4)`
  * `BranchInventory.averageCost`: `NUMERIC(14, 2)`
  * `BranchInventory.lastPurchasePrice`: `NUMERIC(14, 2)`
  * `InventoryMovement.quantity`: `NUMERIC(14, 4)`
  * `InventoryMovement.balanceBefore`: `NUMERIC(14, 4)`
  * `InventoryMovement.balanceAfter`: `NUMERIC(14, 4)`
  * `InventoryMovement.unitCost`: `NUMERIC(14, 2)`
  * `InventoryMovement.unitPrice`: `NUMERIC(14, 2)`
* **Quy tắc tính toán:**
  Tuyệt đối không sử dụng kiểu dữ liệu số thực trôi nổi JavaScript (`Number`) vốn gây lỗi sai số dấu phẩy động IEEE 754 (ví dụ `0.1 + 0.2 = 0.30000000000000004`). Toàn bộ phép tính số lượng và tiền tệ phải thực hiện thông qua `Prisma.Decimal` hoặc phép tính trực tiếp trên PostgreSQL `NUMERIC`.

---

## 2. XÁC MINH CƠ CHẾ CHỐNG GHI TRÙNG (IDEMPOTENCY & UNIQUENESS)

### 2.1. Ràng buộc duy nhất trên `InventoryMovement`
* **Chỉ mục:** `InventoryMovement_referenceType_referenceId_ingredientId_key`
* **Định nghĩa DDL:**
  ```sql
  CREATE UNIQUE INDEX "InventoryMovement_referenceType_referenceId_ingredientId_key" 
  ON public."InventoryMovement" USING btree ("referenceType", "referenceId", "ingredientId");
  ```
* **Quy tắc phân vùng `referenceId`:**
  $$\text{referenceId} = \text{"OPB-"} + \text{branchCode} + \text{"-"} + \text{YYYYMMDD}$$
* **Bằng chứng kiểm thử thực tế (Test Case 2):**
  Khi chạy lại script nạp cùng `referenceId` cho cùng nguyên liệu, PostgreSQL kích hoạt lỗi vi phạm khoá duy nhất:
  ```
  Unique constraint failed on the fields: (`referenceType`,`referenceId`,`ingredientId`) (Prisma P2002 / Postgres 23505)
  ```
  Việc chạy lại script hoàn toàn an toàn và bị chặn 100%, không sinh biến động trùng.

### 2.2. Ràng buộc duy nhất trên `BranchInventory`
* **Chỉ mục:** `BranchInventory_branchId_ingredientId_key`
* **Định nghĩa DDL:**
  ```sql
  CREATE UNIQUE INDEX "BranchInventory_branchId_ingredientId_key" 
  ON public."BranchInventory" USING btree ("branchId", "ingredientId");
  ```
* **Bảo vệ:** Đảm bảo mỗi cặp `(branchId, ingredientId)` chỉ có duy nhất 1 dòng ghi nhận tồn kho hiện thời. Lệnh ghi sử dụng cú pháp `UPSERT` / `ON CONFLICT ("branchId", "ingredientId") DO UPDATE` ngăn ngừa việc sinh thêm dòng mới.

---

## 3. CƠ CHẾ ĐỒNG THỜI VÀ KHÓA (CONCURRENCY & ADVISORY LOCKS)

### 3.1. Advisory Lock cấp giao dịch
* Để ngăn ngừa hai tiến trình DBA hoặc hai worker chạy đồng thời gây race condition, script nạp số dư chiếm Transaction-level Advisory Lock:
  ```sql
  SELECT pg_advisory_xact_lock(hashtext('OPENING_BALANCE_' || branch_id));
  ```
* **Bằng chứng kiểm thử thực tế (Test Case 3):**
  Khởi chạy đồng thời Worker 1 và Worker 2 với cùng `concurrentRefId`.
  * **Worker 1:** Chiếm lock thành công, ghi nhận dữ liệu và commit.
  * **Worker 2:** Bị chặn chờ lock, sau đó gặp lỗi vi phạm Unique Constraint và bị reject an toàn.
  * **Kết quả:** Đúng 1 worker thành công, 0 dòng ghi trùng, bảo toàn tính toàn vẹn 100%.

---

## 4. TÍNH NGUYÊN TỬ VÀ BẢO TOÀN LỊCH SỬ (ATOMICITY & HISTORICAL INTEGRITY)

### 4.1. Atomicity giữa `BranchInventory` và `InventoryMovement`
* Cả 2 bảng được cập nhật trong cùng một Transaction duy nhất (`BEGIN ... COMMIT`).
* **Bằng chứng kiểm thử Test Case 4 (Lỗi dòng sai):** Cố tình tạo 1 dòng sai khóa ngoại trong lô: Transaction rollback 100%, không có dòng nào của lô bị lọt vào DB.
* **Bằng chứng kiểm thử Test Case 5 (Crash giữa chừng):** Mô phỏng crash ngay sau khi cập nhật `BranchInventory`: Transaction rollback lập tức, số tồn kho giữ nguyên giá trị ban đầu, không bị lệch sổ.

### 4.2. Bảo toàn 720 biến động kho lịch sử
* Script Opening Balance hoàn toàn độc lập với các bản ghi lịch sử có `branchId IS NULL`.
* Truy vấn kiểm toán trên Production xác nhận toàn bộ 720 dòng `InventoryMovement` cũ vẫn được bảo toàn nguyên trạng, không bị chỉnh sửa hay ghi đè.

---

## 5. BẢNG PHÂN LOẠI PHÁT HIỆN KIỂM TOÁN SQL

| Mã phát hiện | Mức độ | Mô tả hiện tượng | Giải pháp kỹ thuật đã áp dụng | Trạng thái |
| :---: | :---: | :--- | :--- | :---: |
| **SQL-01** | `MEDIUM` | Lệnh `pg_advisory_xact_lock` trả về kiểu `void` gây lỗi parse khi dùng Prisma `$queryRawUnsafe`. | Sử dụng `$executeRawUnsafe` thay cho `$queryRawUnsafe` khi chiếm Advisory Lock trong code Node.js/Prisma. | **RESOLVED** |
| **SQL-02** | `LOW` | Tiềm ẩn sai số làm tròn nếu tính toán giá trị tồn kho bằng JS `Number`. | Chuẩn hoá sử dụng PostgreSQL `NUMERIC` hoặc `Prisma.Decimal` với precision 4 chữ số thập phân cho số lượng và 2 chữ số cho tiền tệ. | **RESOLVED** |

---

## 6. KẾT LUẬN THẨM ĐỊNH SQL

Thiết kế SQL và cơ chế ràng buộc của Opening Balance đạt chuẩn mực kế toán và kỹ thuật DBA cao nhất:
1. Enum `OPENING_BALANCE` hoạt động chuẩn xác.
2. Chống ghi trùng đạt độ tin cậy tuyệt đối (100% Idempotent).
3. Đảm bảo tính nguyên tử (All-or-Nothing Transaction).
4. Sẵn sàng thực thi khi nhận được biên bản kiểm kê thực tế được ký duyệt.

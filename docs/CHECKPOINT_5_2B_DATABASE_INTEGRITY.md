# CHECKPOINT 5.2B — DATABASE INTEGRITY & PRODUCTION SAFETY AUDIT
## HƯƠNG VIỆT RESTAURANT MANAGEMENT SYSTEM (RMS)

**Project:** Hệ thống Quản lý Nhà hàng & Đặt bàn Trực tuyến Hương Việt RMS  
**Production Database:** `restaurant_db` (PostgreSQL 16, Port 5432)  
**Test Database:** `restaurant_test_db` (PostgreSQL 16, Port 5432)  
**Mode:** READ-ONLY FORENSIC AUDIT — PRODUCTION ZERO-WRITE VERIFICATION  
**Date:** 2026-11-30  
**Phase:** CHECKPOINT 5.2B — DATABASE INTEGRITY AUDIT  

---

### 1. BẰNG CHỨNG BẢO TOÀN DỮ LIỆU SẢN XUẤT (ZERO-WRITE EVIDENCE)

Trong suốt quá trình phát triển, kiểm thử, hardening và chạy kiểm thử hồi quy từ Checkpoint 4.0 đến nay:
1. **Trạng thái kết nối Production `restaurant_db`:**
   - TUYỆT ĐỐI KHÔNG CÓ BẤT KỲ LỆNH `INSERT`, `UPDATE`, `DELETE`, `DROP`, `ALTER`, `TRUNCATE` nào được gửi tới `restaurant_db`.
   - Các công cụ kiểm thử tự động (Vitest) và kịch bản seeder đều được trang bị `Physical Database Guard`. Ngay khi phát hiện `SELECT current_database()` trả về `restaurant_db`, tiến trình lập tức kích hoạt `process.exit(1)` hủy ngang thao tác.
2. **Schema & Migration Status:**
   - Cơ sở dữ liệu sản xuất `restaurant_db` giữ nguyên trạng thái di trú gốc.
   - Chưa áp dụng migration nạp số dư đầu kỳ hoặc các migration thử nghiệm vào `restaurant_db`.

---

### 2. HIỆN TRẠNG CƠ SỞ DỮ LIỆU KIỂM THỬ (`restaurant_test_db`)

1. **Bản sao lưu an toàn (Safety Baseline Backup):**
   - **Tệp tin sao lưu:** `server/backups/restaurant_test_db_2026-11-30T15-43-46-993Z.dump`
   - **Dung lượng:** 3,053,437 bytes (2.91 MB).
   - **Định dạng:** PostgreSQL Custom Format (`pg_dump -F c`).
   - **Khả năng phục hồi:** Đã xác minh tính hợp lệ qua `pg_restore -l` (247 TOC entries, đối tượng PostgreSQL 16.15).

2. **Dữ liệu cấu hình & Fixture trên Test DB:**
   - Chi nhánh vận hành mẫu:
     * `HV-Q1`: Hương Việt - Chi nhánh Quận 1 (Mã: `HV-Q1`, ID: `branch-001`).
     * `HV-Q3`: Hương Việt - Chi nhánh Quận 3 (Mã: `HV-Q3`, ID: `branch-002`).
   - Danh mục người dùng: Đầy đủ 8 vai trò người dùng đại diện cho cả 2 chi nhánh và cấp quản trị chuỗi.
   - Số dư kho đầu kỳ mẫu: Đã nạp an toàn bằng `seed_test_opening_balance.ts` với nhãn `OPENING_BALANCE`, độ chính xác Decimal(14, 4), phục vụ nghiệm thu các nghiệp vụ trừ kho BOM, xuất hủy và kiểm kê.

---

### 3. TÍNH NHẤT QUÁN CẤU TRÚC BẢNG (SCHEMA INTEGRITY AUDIT)

Bảng phân tích cấu trúc dữ liệu trên `restaurant_test_db`:

| Bảng Cơ Sở Dữ Liệu | Ràng Buộc Khóa Ngoại (FK) | Chỉ Mục Duy Nhất (Unique Index) | Kiểu Dữ Liệu Số Học |
| :--- | :---: | :---: | :---: |
| `BranchInventory` | `branchId -> Branch(id)`<br>`ingredientId -> Ingredient(id)` | `(branchId, ingredientId)` UNIQUE | `currentStock`: Decimal(14, 4)<br>`reorderPoint`: Decimal(14, 4) |
| `InventoryMovement` | `branchId -> Branch(id)`<br>`ingredientId -> Ingredient(id)`<br>`createdById -> User(id)` | - | `quantity`: Decimal(14, 4)<br>`unitPrice`: Decimal(14, 4)<br>`balanceBefore`: Decimal(14, 4)<br>`balanceAfter`: Decimal(14, 4) |
| `StocktakeSession` | `branchId -> Branch(id)`<br>`createdById -> User(id)`<br>`approvedById -> User(id)` | `createIdempotencyKey` UNIQUE (Sparse)<br>`sessionNumber` UNIQUE | `totalVarianceQty`: Decimal(14, 4)<br>`totalVarianceAmount`: Decimal(14, 4) |
| `StocktakeItem` | `stocktakeSessionId -> StocktakeSession(id)`<br>`ingredientId -> Ingredient(id)` | `(stocktakeSessionId, ingredientId)` UNIQUE | `systemQtySnapshot`: Decimal(14, 4)<br>`actualQty`: Decimal(14, 4)<br>`varianceQty`: Decimal(14, 4) |
| `PurchaseOrder` | `branchId -> Branch(id)`<br>`createdById -> User(id)` | `poNumber` UNIQUE | `totalAmount`: Decimal(14, 4) |
| `OrderItem` | `orderId -> Order(id)`<br>`menuItemId -> MenuItem(id)` | - | `price`: Decimal(14, 4)<br>`quantity`: Integer |

---

### 4. KẾT LUẬN KIỂM TOÁN TÍNH TOÀN VẸN DỮ LIỆU

1. Cơ sở dữ liệu vận hành `restaurant_db` được bảo toàn tuyệt đối nguyên vẹn (100% Zero-Write).
2. Cơ sở dữ liệu kiểm thử `restaurant_test_db` đã được chuẩn hóa toàn diện, có bản sao lưu dự phòng, sẵn sàng 100% cho các phiên kiểm thử chấp nhận người dùng thực tế (Real-World UAT).

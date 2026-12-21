# KẾ HOẠCH PHỤC HỒI & HOÀN NGUYÊN HỆ THỐNG PRODUCTION (ROLLBACK PLAN)
## PHIÊN BẢN: 1.0 — CHECKPOINT 3.2 RELEASE CONTINGENCY
### DỰ ÁN: HỆ THỐNG QUẢN LÝ NHÀ HÀNG & ĐẶT BÀN TRỰC TUYẾN HƯƠNG VIỆT RMS

**Mục tiêu:** Cung cấp phương án hoàn nguyên chi tiết, tức thời và an toàn 100% trong trường hợp việc triển khai Checkpoint 3.2 lên Production Database (`restaurant_db`) phát sinh sự cố không mong muốn.

---

## 1. TIÊU CHÍ KÍCH HOẠT HOÀN NGUYÊN (ROLLBACK CRITERIA)

Trưởng nhóm DBA hoặc Tech Lead có quyền quyết định kích hoạt Rollback ngay lập tức khi xảy ra một trong các điều kiện sau:

1. **Lỗi thực thi DDL (DDL Execution Failure):** Lệnh migration gặp lỗi cú pháp, vi phạm ràng buộc dữ liệu hoặc lỗi phân quyền không thể khắc phục trong vòng 10 phút.
2. **Khóa tranh chấp kéo dài (Lock Wait Timeout):** Lệnh DDL gây khóa độc quyền (`ACCESS EXCLUSIVE`) trên các bảng vận hành (`Order`, `OrderItem`, `Ingredient`) làm nghẽn các tiến trình phục vụ đang chạy quá 30 giây.
3. **Lỗi ứng dụng nghiêm trọng sau nâng cấp (High Error Rate):** Tỷ lệ lỗi API Backend vượt quá 1% sau 15 phút khởi động lại hệ thống, hoặc màn hình KDS không nhận được vé gọi món mới.
4. **Mất toàn vẹn dữ liệu (Data Integrity Anomaly):** Phát hiện số liệu doanh thu, hóa đơn hoặc công nợ khách hàng bị sai lệch.

---

## 2. PHƯƠNG ÁN 1: HOÀN NGUYÊN MỨC CƠ SỞ DỮ LIỆU BẰNG SCRIPT (DOWN.SQL)

Áp dụng khi lỗi xảy ra trong quá trình chạy migration DDL hoặc ngay sau khi migration xong mà dữ liệu nghiệp vụ của phiên bản mới chưa phát sinh nhiều.

### 2.1. File kịch bản hoàn nguyên `down.sql`

Thực thi kịch bản hủy bỏ các đối tượng mới theo thứ tự phụ thuộc ngược:

```sql
-- DOWN MIGRATION: 20261127000000_phase2_phase3_branch_inventory_foundation
BEGIN;

-- 1. Hủy bỏ các bảng phụ thuộc thuộc Phase 2 & Phase 3 (theo thứ tự khóa ngoại ngược)
DROP TABLE IF EXISTS "PurchaseOrderReceiptItem" CASCADE;
DROP TABLE IF EXISTS "PurchaseOrderReceipt" CASCADE;
DROP TABLE IF EXISTS "PurchaseOrderItem" CASCADE;
DROP TABLE IF EXISTS "PurchaseOrder" CASCADE;
DROP TABLE IF EXISTS "StocktakeItem" CASCADE;
DROP TABLE IF EXISTS "StocktakeSession" CASCADE;
DROP TABLE IF EXISTS "BranchInventory" CASCADE;

-- 2. Hủy bỏ các chỉ mục mới trên các bảng cũ (nếu có)
DROP INDEX IF EXISTS "unique_active_stocktake_per_branch";
DROP INDEX IF EXISTS "InventoryMovement_branchId_createdAt_idx";

-- 3. Hủy bỏ các ENUM mới tạo
DROP TYPE IF EXISTS "PurchaseOrderReceiptStatus" CASCADE;
DROP TYPE IF EXISTS "PurchaseOrderStatus" CASCADE;
DROP TYPE IF EXISTS "StocktakeSessionStatus" CASCADE;
DROP TYPE IF EXISTS "InventoryMovementType" CASCADE;

-- 4. Xóa bản ghi lịch sử migration khỏi bảng _prisma_migrations (nếu có)
DELETE FROM "_prisma_migrations" 
WHERE migration_name LIKE '%phase2_phase3_branch_inventory_foundation%';

COMMIT;
```

### 2.2. Câu lệnh thực thi hoàn nguyên DDL
```bash
psql -h localhost -p 5432 -U postgres -d restaurant_db -f "server/prisma/migrations/down.sql"
```

---

## 3. PHƯƠNG ÁN 2: PHỤC HỒI TOÀN PHẦN TỪ BẢN SAO LƯU (FULL SNAPSHOT RESTORE)

Áp dụng khi cơ sở dữ liệu gặp lỗi nghiêm trọng không thể khắc phục bằng câu lệnh SQL đơn lẻ.

### 3.1. Quy trình phục hồi:
1. **Ngắt kết nối ứng dụng:** Tạm thời dừng Backend để ngăn người dùng gửi thêm request.
   ```bash
   pm2 stop huongviet-backend || systemctl stop huongviet-backend
   ```
2. **Chấm dứt các session đang kết nối vào `restaurant_db`:**
   ```sql
   SELECT pg_terminate_backend(pid) 
   FROM pg_stat_activity 
   WHERE datname = 'restaurant_db' AND pid <> pg_backend_pid();
   ```
3. **Phục hồi từ file dump nén (đã tạo tại Bước 0 của Runbook):**
   ```bash
   # Xóa database lỗi và tạo lại database trắng
   dropdb -h localhost -p 5432 -U postgres restaurant_db
   createdb -h localhost -p 5432 -U postgres -O postgres restaurant_db

   # Phục hồi dữ liệu toàn phần từ bản sao lưu
   pg_restore -h localhost -p 5432 -U postgres -d restaurant_db -v "${BACKUP_FILE}"
   ```
4. **Kiểm tra tính toàn vẹn sau phục hồi:**
   ```sql
   SELECT count(*) FROM information_schema.tables WHERE table_schema = 'public' AND table_type = 'BASE TABLE';
   -- Kết quả phải đúng 27 bảng nguyên bản
   ```

---

## 4. HOÀN NGUYÊN PHẦN MỀM ỨNG DỤNG (APPLICATION ROLLBACK)

1. **Khôi phục mã nguồn Git:**
   ```bash
   # Quay về commit ổn định trước khi triển khai
   git checkout 6a0d1aaf520f82e7ece20022e77027ae47aad694
   ```
2. **Khởi động lại Backend:**
   ```bash
   npm --prefix server run start
   ```
3. **Kiểm tra trạng thái hệ thống:**
   - Đảm bảo các API đặt bàn, gọi món, thanh toán và in hóa đơn hoạt động ổn định 100%.

---

## 5. BIÊN BẢN HẬU HOÀN NGUYÊN (POST-ROLLBACK AUDIT)

Sau khi hoàn tất quá trình hoàn nguyên, đội ngũ dự án phải:
1. Họp đánh giá nguyên nhân gốc rễ (Root Cause Analysis - RCA).
2. Lưu trữ toàn bộ log lỗi tại `logs/migration_failure_${TIMESTAMP}.log`.
3. Không thực hiện lại bất kỳ đợt triển khai nào cho đến khi đã khắc phục triệt để nguyên nhân trên môi trường `restaurant_test_db`.

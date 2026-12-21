# SỔ TAY HƯỚNG DẪN TRIỂN KHAI PRODUCTION ĐÃ HIỆU CHỈNH AN TOÀN (CORRECTED DBA RUNBOOK)
## PHIÊN BẢN: 2.0 — CHUẨN HÓA AN TOÀN CHO CHECKPOINT 3.2 RELEASE
### DỰ ÁN: HỆ THỐNG QUẢN LÝ NHÀ HÀNG & ĐẶT BÀN TRỰC TUYẾN HƯƠNG VIỆT RMS

> [!WARNING]
> **CẢNH BÁO QUAN TRỌNG DÀNH CHO DBA & KỸ SƯ VẬN HÀNH:**
> Phiên bản Runbook cũ (`docs/PRODUCTION_MIGRATION_RUNBOOK.md` v1.0) chứa hướng dẫn **Backfill tự động nhân đôi tồn kho** và **sai tên migration baseline** (`20261015000000_init`).
> **TUYỆT ĐỐI KHÔNG THỰC THI THEO RUNBOOK CŨ.**
> Toàn bộ quy trình triển khai lên `restaurant_db` phải tuân thủ nghiêm ngặt từng bước theo tài liệu hiệu chỉnh v2.0 này.

---

## I. THÔNG TIN CHUNG VÀ ĐIỀU KIỆN TIÊN QUYẾT

- **Cơ sở dữ liệu đích:** `restaurant_db` (PostgreSQL 16, Port 5432).
- **Khung giờ thực hiện (Maintenance Window):** 02:00 AM – 04:00 AM (sau khi nhà hàng đóng ca, không còn phiên khách ăn và không có giao dịch online).
- **Trạng thái nhân sự bắt buộc:**
  - 01 DBA phụ trách sao lưu và chạy migration.
  - 01 Backend Tech Lead phụ trách giám sát kết nối và kiểm tra API.
  - 01 Kế toán trưởng phụ trách phê duyệt biên bản kiểm kê số dư đầu kỳ (Opening Balance).

---

## II. LƯU ĐỒ QUY TRÌNH 7 BƯỚC TRIỂN KHAI CHUẨN

```mermaid
flowchart TD
    S0["Bước 0: Sao lưu Production (pg_dump) & Kiểm tra tính toàn vẹn"] --> S1["Bước 1: Khởi tạo Baseline với tên chính xác '0_init'"]
    S1 --> S2["Bước 2: Chạy Migration DDL kèm lock_timeout 5s"]
    S2 --> S3["Bước 3: Kiểm tra Schema, 35 Bảng & Indexes"]
    S3 --> S4["Bước 4: Nạp số dư đầu kỳ Opening Balance từ Biên bản thực tế"]
    S4 --> S5["Bước 5: Khởi động Backend & Cập nhật Client"]
    S5 --> S6["Bước 6: Thực hiện Smoke Test & Nghiệm thu Production"]
```

---

## III. HƯỚNG DẪN THỰC THI CHI TIẾT TỪNG BƯỚC

### BƯỚC 0: KIỂM TRA TRẠNG THÁI & SAO LƯU NGUYÊN BẢN (PRE-FLIGHT & BACKUP)

1. **Xác minh chính xác database đang kết nối:**
   ```sql
   SELECT current_database(), current_user, inet_server_addr(), inet_server_port();
   -- Bắt buộc phải là: restaurant_db
   ```

2. **Kiểm tra không còn kết nối ghi dữ liệu đang hoạt động:**
   ```sql
   SELECT pid, usename, client_addr, state, query 
   FROM pg_stat_activity 
   WHERE datname = 'restaurant_db' AND state = 'active' AND pid <> pg_backend_pid();
   -- Nếu có tiến trình ghi sót lại, liên hệ DevOps ngắt kết nối Backend trước khi tiếp tục
   ```

3. **Thực thi sao lưu nén toàn bộ database:**
   ```bash
   TIMESTAMP=$(date +"%Y%m%d_%H%M%S")
   BACKUP_FILE="/var/backups/restaurant_db_pre_3_2_${TIMESTAMP}.dump"

   # Sao lưu toàn phần định dạng Custom nén
   pg_dump -h localhost -p 5432 -U postgres -F c -b -v -f "${BACKUP_FILE}" restaurant_db

   # Xác minh tính toàn vẹn của file dump (phải trả về mã exit 0)
   pg_restore -l "${BACKUP_FILE}" > /dev/null && echo "BẢN SAO LƯU HỢP LỆ — SẴN SÀNG TRIỂN KHAI"
   ```

---

### BƯỚC 1: KHỞI TẠO PRISMA MIGRATION BASELINE CHÍNH XÁC

> [!IMPORTANT]
> Tên migration baseline trên Git thực tế là **`0_init`**, KHÔNG PHẢI `20261015000000_init`.

Chạy lệnh resolve baseline trên thư mục server:

```bash
cd "E:\Hệ thống quản lý nhà hàng và đặt bàn trực tuyến\server"

# Khởi tạo bảng _prisma_migrations và đánh dấu 0_init là đã áp dụng
npx prisma migrate resolve --applied "0_init" --schema=prisma/schema.prisma
```

**Kiểm tra ngay trong database:**
```sql
SELECT migration_name, applied_steps_count, finished_at 
FROM "_prisma_migrations";
-- Kết quả phải có 1 dòng duy nhất: migration_name = '0_init'
```

---

### BƯỚC 2: THỰC THI MIGRATION TĂNG TRƯỞNG KÈM TIMEOUT BẢO VỆ

File thực thi: `server/prisma/migrations/20261127000000_phase2_phase3_branch_inventory_foundation/migration.sql` (85 câu lệnh).

**Khuyến nghị thực thi bằng `psql` để kiểm soát timeout:**

Tạo file bọc giao dịch an toàn `run_migration_safe.sql`:
```sql
BEGIN;

-- 1. Giới hạn thời gian chờ khóa tối đa 5 giây (tránh làm treo database)
SET lock_timeout = '5s';
-- 2. Giới hạn thời gian chạy câu lệnh tối đa 60 giây
SET statement_timeout = '60s';

-- 3. Thực thi nội dung 85 lệnh migration
\i server/prisma/migrations/20261127000000_phase2_phase3_branch_inventory_foundation/migration.sql

-- 4. Ghi nhận migration đã hoàn tất vào bảng _prisma_migrations
INSERT INTO "_prisma_migrations" (
    id,
    checksum,
    finished_at,
    migration_name,
    logs,
    rolled_back_at,
    started_at,
    applied_steps_count
) VALUES (
    gen_random_uuid()::text,
    'manual_phase2_phase3_rehearsed_checksum',
    NOW(),
    '20261127000000_phase2_phase3_branch_inventory_foundation',
    'Applied successfully via DBA Safe Runbook',
    NULL,
    NOW(),
    1
);

COMMIT;
```

Chạy lệnh triển khai:
```bash
psql -h localhost -p 5432 -U postgres -d restaurant_db -f run_migration_safe.sql
```

*(Hoặc sử dụng `npx prisma migrate deploy --schema=prisma/schema.prisma` sau khi đã hoàn tất Bước 1).*

---

### BƯỚC 3: KIỂM TOÁN METADATA & CHỈ MỤC SAU DDL

Thực thi truy vấn đối soát cấu trúc:

```sql
-- 1. Tổng số bảng trong schema public (Bắt buộc phải là đúng 35 bảng)
-- (27 bảng nghiệp vụ cũ + 7 bảng nghiệp vụ mới + 1 bảng _prisma_migrations = 35)
SELECT count(*) AS total_tables 
FROM information_schema.tables 
WHERE table_schema = 'public' AND table_type = 'BASE TABLE';

-- 2. Kiểm tra sự hiện diện của 7 bảng nghiệp vụ mới
SELECT table_name 
FROM information_schema.tables 
WHERE table_name IN (
    'BranchInventory', 'StocktakeSession', 'StocktakeItem', 
    'PurchaseOrder', 'PurchaseOrderItem', 'PurchaseOrderReceipt', 'PurchaseOrderReceiptItem'
) ORDER BY table_name;

-- 3. Kiểm tra độ chính xác kiểu dữ liệu Decimal(14, 4) trên bảng tồn kho
SELECT column_name, data_type, numeric_precision, numeric_scale
FROM information_schema.columns
WHERE table_name = 'BranchInventory' AND column_name IN ('currentStock', 'minStockAlert');

-- 4. Kiểm tra chỉ mục lọc ngăn ngừa xung đột phiên kiểm kê đồng thời
SELECT indexname, indexdef 
FROM pg_indexes 
WHERE indexname = 'unique_active_stocktake_per_branch';
```

---

### BƯỚC 4: NẠP SỐ DƯ ĐẦU KỲ (OPENING BALANCE) CÓ KIỂM SOÁT

> [!CAUTION]
> **CẤM SAO CHÉP `Ingredient.currentStock` TỰ ĐỘNG.**
> Không được chạy vòng lặp INSERT từ `Ingredient` sang tất cả chi nhánh.
> Bắt buộc thực hiện theo quy trình kiểm kê thực tế tại chỗ quy định tại:
> [OPENING_BALANCE_CUTOVER_PLAN.md](file:///e:/Hệ%20thống%20quản%20lý%20nhà%20hàng%20và%20đặt%20bàn%20trực%20tuyến/docs/OPENING_BALANCE_CUTOVER_PLAN.md).

**Nguyên tắc thực thi:**
1. Số dư đầu kỳ được nhập qua API hoặc script có gắn `idempotencyKey = 'OB-20261127-HV-Q1'`.
2. Ghi nhận số lượng kiểm đếm thực tế của từng chi nhánh.
3. Sinh tự động bản ghi `InventoryMovement`:
   - `type = 'IMPORT'`
   - `referenceType = 'OPENING_BALANCE'`
   - `referenceId = 'OB-20261127-BRANCH_CODE'`
   - `balanceBefore = 0.0000`
   - `balanceAfter = actualQty`
4. Lập biên bản chênh lệch giữa tổng thực tế và tồn sổ sách cũ để Kế toán trưởng ký duyệt.

---

### BƯỚC 5: KHỞI ĐỘNG HỆ THỐNG PHIÊN BẢN MỚI

1. **Khởi động ứng dụng Backend:**
   ```bash
   npm --prefix server run build
   pm2 restart huongviet-backend || npm --prefix server run start
   ```

2. **Cập nhật Frontend:**
   ```bash
   npm --prefix client run build
   # Đồng bộ thư mục dist/ lên Web Server (Nginx / Cloudflare CDN)
   ```

3. **Kiểm tra trạng thái Health Check:**
   ```bash
   curl -s http://localhost:5000/health | grep '"status":"ok"'
   ```

---

### BƯỚC 6: KIỂM TRA NGHIỆP VỤ SAU PHÁT HÀNH (SMOKE TESTS)

Thực hiện kiểm tra nhanh 5 chức năng thiết yếu:

1. **Đăng nhập Quản lý `HV-Q1`:** Vào trang Tồn kho, kiểm tra chỉ thấy số liệu tồn kho của `HV-Q1`.
2. **Đăng nhập Bếp `HV-Q1`:** Mở màn hình KDS, xác nhận vé bếp nhận đúng chi nhánh.
3. **Thử nghiệm gọi món tại bàn `HV-Q1`:** Món chuyển sang `COOKING`, kiểm tra tồn kho tại `HV-Q1` bị trừ đúng định lượng BOM; kiểm tra kho `HV-Q3` không đổi.
4. **Thử nghiệm nhập hàng:** Tạo đơn PO tại `HV-Q1`, phê duyệt và nhập hàng từng phần, kiểm tra số lượng cộng kho chính xác.
5. **Thử nghiệm chốt phiên:** Kế toán trưởng kiểm tra báo cáo tồn kho đầu ngày và ký biên bản hoàn tất triển khai.

---

## IV. BẢNG CHECKLIST KÝ DUYỆT HOÀN TẤT TRIỂN KHAI

| Hạng mục kiểm tra | Tiêu chuẩn đạt | Kết quả thực tế | Người ký xác nhận |
| :--- | :--- | :---: | :---: |
| Sao lưu `pg_dump` | File dump hợp lệ, restore test thành công | [ ] ĐẠT | DBA: _______________ |
| Prisma Baseline | Bảng `_prisma_migrations` có dòng `0_init` | [ ] ĐẠT | DBA: _______________ |
| Migration DDL | 85 lệnh chạy thành công, không vượt timeout | [ ] ĐẠT | DBA: _______________ |
| Số lượng bảng | Đạt đúng 35 bảng (27 + 7 + 1) | [ ] ĐẠT | DBA: _______________ |
| Số dư đầu kỳ | Có biên bản kiểm kê vật lý thực tế Q1 & Q3 | [ ] ĐẠT | Kế toán: ____________ |
| Smoke Tests | KDS trừ kho đúng chi nhánh, PO nhập đúng | [ ] ĐẠT | Tech Lead: __________ |

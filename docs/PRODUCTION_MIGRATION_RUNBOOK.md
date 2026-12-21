# SỔ TAY HƯỚNG DẪN TRIỂN KHAI MIGRATION LÊN PRODUCTION (DBA RUNBOOK)
## PHIÊN BẢN: 1.0 — DÀNH CHO CHECKPOINT 3.2 RELEASE
### DỰ ÁN: HỆ THỐNG QUẢN LÝ NHÀ HÀNG & ĐẶT BÀN TRỰC TUYẾN HƯƠNG VIỆT RMS

**Mục tiêu:** Hướng dẫn đội ngũ Vận hành / DBA thực hiện triển khai an toàn tuyệt đối các thay đổi cấu trúc bảng kho chi nhánh lên Production Database (`restaurant_db`) mà KHÔNG làm gián đoạn hệ thống và KHÔNG làm mất mát dữ liệu.

---

## 1. NGUYÊN TẮC AN TOÀN BẮT BUỘC

1. **Khung giờ bảo trì (Maintenance Window):** Thực hiện vào khung giờ thấp điểm (02:00 AM - 04:00 AM), khi nhà hàng đã đóng ca và không có khách dùng bữa.
2. **Sao lưu trước khi chạm vào dữ liệu (Backup-First):** Bắt buộc phải tạo bản sao lưu toàn phần (full physical & logical dump) và kiểm tra khả năng phục hồi trước khi chạy bất kỳ câu lệnh DDL nào.
3. **Phân tách môi trường (Strict Isolation):** Toàn bộ script đã được diễn tập thành công trên `restaurant_test_db`. Không được dùng các lệnh tự động nguy hiểm như `prisma db push` hoặc `prisma migrate dev` trên Production.
4. **Cơ chế Idempotency:** Toàn bộ câu lệnh trong file migration SQL đều sử dụng `IF NOT EXISTS` và `DO $$ BEGIN ... EXCEPTION ... END $$;` để bảo đảm có thể chạy lại an toàn nếu gặp sự cố mạng giữa chừng.

---

## 2. QUY TRÌNH 7 BƯỚC TRIỂN KHAI PRODUCTION

```mermaid
flowchart TD
    Step0["Bước 0: Sao lưu Production Database (pg_dump)"] --> Step1["Bước 1: Khởi tạo Baseline _prisma_migrations"]
    Step1 --> Step2["Bước 2: Thực thi File Migration SQL 85 Lệnh"]
    Step2 --> Step3["Bước 3: Nạp dữ liệu khởi tạo BranchInventory (Backfill)"]
    Step3 --> Step4["Bước 4: Kiểm toán Metadata & Ràng buộc toàn vẹn"]
    Step4 --> Step5["Bước 5: Khởi động Backend & Frontend phiên bản mới"]
    Step5 --> Step6["Bước 6: Chạy Smoke Test xác nhận hoạt động"]
```

---

### BƯỚC 0: SAO LƯU DỮ LIỆU PRODUCTION (BACKUP)

Chạy câu lệnh `pg_dump` để tạo file sao lưu nén toàn bộ database `restaurant_db`:

```bash
# Đặt biến môi trường timestamp
TIMESTAMP=$(date +"%Y%m%d_%H%M%S")
BACKUP_FILE="backup_restaurant_db_${TIMESTAMP}.dump"

# Thực hiện sao lưu định dạng Custom nén
pg_dump -h localhost -p 5432 -U postgres -F c -b -v -f "${BACKUP_FILE}" restaurant_db

# Kiểm tra tính toàn vẹn của file sao lưu (exit code phải là 0)
pg_restore -l "${BACKUP_FILE}" > /dev/null && echo "BẢN SAO LƯU HỢP LỆ VÀ SẴN SÀNG"
```

---

### BƯỚC 1: KHỞI TẠO BASELINE TRÊN PRODUCTION

Do cơ sở dữ liệu Production `restaurant_db` hiện tại ban đầu được tạo bằng `prisma db push` (chưa có bảng quản lý lịch sử `_prisma_migrations`), ta cần khởi tạo bảng này và đánh dấu migration ban đầu là đã áp dụng:

```bash
# 1. Chạy lệnh resolve baseline cho migration khởi tạo (nếu có migration 0_init)
npx prisma migrate resolve --applied "20261015000000_init" --schema=server/prisma/schema.prisma
```

Nếu hệ thống chưa từng có thư mục migration trước đó, bảng `_prisma_migrations` sẽ được tự động tạo trong Bước 2 thông qua migration file.

---

### BƯỚC 2: THỰC THI MIGRATION TĂNG TRƯỞNG (INCREMENTAL MIGRATION)

Chạy file migration chính thức đã diễn tập thành công tại Checkpoint 3.1H:
File: `server/prisma/migrations/20261127000000_phase2_phase3_branch_inventory_foundation/migration.sql`

Cách 1: Triển khai qua Prisma CLI:
```bash
npx prisma migrate deploy --schema=server/prisma/schema.prisma
```

Cách 2: Triển khai trực tiếp qua `psql` (Khuyến nghị cho DBA):
```bash
psql -h localhost -p 5432 -U postgres -d restaurant_db -f "server/prisma/migrations/20261127000000_phase2_phase3_branch_inventory_foundation/migration.sql"
```

*File SQL bao gồm:*
- 4 ENUM mới (`InventoryMovementType`, `StocktakeSessionStatus`, `PurchaseOrderStatus`, `PurchaseOrderReceiptStatus`).
- 7 Bảng mới (`BranchInventory`, `StocktakeSession`, `StocktakeItem`, `PurchaseOrder`, `PurchaseOrderItem`, `PurchaseOrderReceipt`, `PurchaseOrderReceiptItem`).
- Chuyển đổi an toàn các cột số lượng sang `DECIMAL(14, 4)` và giá tiền sang `DECIMAL(14, 2)`.
- Ràng buộc Partial Unique Index `unique_active_stocktake_per_branch` cho phép chống race condition kiểm kê.

---

### BƯỚC 3: NẠP DỮ LIỆU TỒN KHO CHI NHÁNH (DATA BACKFILL)

Để đảm bảo các chi nhánh đang hoạt động (`HV-Q1` và `HV-Q3`) có số liệu tồn kho ban đầu ngay sau khi nâng cấp mà không bị gián đoạn đơn bếp, thực thi script chuyển tiếp dữ liệu sau:

```sql
-- Chuyển tiếp tồn kho hiện có từ bảng Ingredient sang BranchInventory cho từng chi nhánh
DO $$
DECLARE
    r_branch RECORD;
    r_ing RECORD;
BEGIN
    FOR r_branch IN SELECT id, code FROM "Branch" WHERE "isActive" = true LOOP
        FOR r_ing IN SELECT id, "currentStock", "costPrice" FROM "Ingredient" LOOP
            INSERT INTO "BranchInventory" (
                id,
                "branchId",
                "ingredientId",
                "currentStock",
                "minStockAlert",
                "averageCost",
                "lastPurchasePrice",
                "createdAt",
                "updatedAt"
            ) VALUES (
                gen_random_uuid(),
                r_branch.id,
                r_ing.id,
                r_ing."currentStock",
                5.0000,
                r_ing."costPrice",
                r_ing."costPrice",
                NOW(),
                NOW()
            )
            ON CONFLICT ("branchId", "ingredientId") DO NOTHING;
        END LOOP;
    END LOOP;
    RAISE NOTICE 'Hoàn tất nạp dữ liệu tồn kho khởi tạo cho tất cả chi nhánh!';
END $$;
```

---

### BƯỚC 4: KIỂM TOÁN METADATA & RÀNG BUỘC TOÀN VẸN (VERIFICATION)

Chạy các truy vấn SQL sau để nghiệm thu cấu trúc:

```sql
-- 1. Kiểm tra tổng số lượng bảng (phải đạt 34 bảng)
SELECT count(*) AS total_tables 
FROM information_schema.tables 
WHERE table_schema = 'public' AND table_type = 'BASE TABLE';

-- 2. Kiểm tra các bảng mới đã hiện diện đầy đủ
SELECT table_name 
FROM information_schema.tables 
WHERE table_name IN (
    'BranchInventory', 'StocktakeSession', 'StocktakeItem', 
    'PurchaseOrder', 'PurchaseOrderItem', 'PurchaseOrderReceipt', 'PurchaseOrderReceiptItem'
);

-- 3. Kiểm tra độ chính xác Decimal(14,4)
SELECT column_name, data_type, numeric_precision, numeric_scale
FROM information_schema.columns
WHERE table_name = 'BranchInventory' AND column_name IN ('currentStock', 'minStockAlert');

-- 4. Kiểm tra Partial Unique Index
SELECT indexname, indexdef 
FROM pg_indexes 
WHERE indexname = 'unique_active_stocktake_per_branch';
```

---

### BƯỚC 5: KHỞI ĐỘNG PHIÊN BẢN MỚI & WARMUP CACHE

1. Khởi động lại ứng dụng Backend:
   ```bash
   npm --prefix server run start
   ```
2. Cập nhật bản build Frontend tĩnh lên Nginx/CDN:
   ```bash
   npm --prefix client run build
   ```

---

### BƯỚC 6: CHẠY SMOKE TEST XÁC NHẬN NGHIỆP VỤ

1. Đăng nhập tài khoản Quản lý chi nhánh `HV-Q1`:
   - Truy cập trang Quản lý kho: Kiểm tra số lượng nguyên liệu hiển thị chính xác theo `HV-Q1`.
2. Đăng nhập tài khoản Bếp `HV-Q1`:
   - Mở màn hình KDS: Đảm bảo chỉ hiển thị các order của `HV-Q1`.
3. Tạo 1 đơn hàng thử nghiệm và chuyển sang `COOKING`:
   - Xác nhận tồn kho `BranchInventory` tại `HV-Q1` bị trừ đúng định lượng.
4. Xem nhật ký biến động kho (`InventoryMovement`):
   - Bút toán `EXPORT_RECIPE` có gắn đúng `branchId`.

Nếu tất cả các bước trên đạt kết quả như mong đợi, DBA chính thức ký biên bản nghiệm thu triển khai Production.

# KẾ HOẠCH PHỤC HỒI & HOÀN NGUYÊN HIỆU CHỈNH AN TOÀN (CORRECTED ROLLBACK PLAN)
## PHIÊN BẢN: 2.0 — KỊCH BẢN PHỤC HỒI ĐA GIAI ĐOẠN CHO CHECKPOINT 3.2
### DỰ ÁN: HỆ THỐNG QUẢN LÝ NHÀ HÀNG & ĐẶT BÀN TRỰC TUYẾN HƯƠNG VIỆT RMS

> [!CAUTION]
> **CẢNH BÁO NGUY HIỂM TỪ PHIÊN BẢN ROLLBACK CŨ (v1.0):**
> Trong file `docs/PRODUCTION_ROLLBACK_PLAN.md` cũ, lệnh hoàn nguyên chứa:
> `DROP TYPE IF EXISTS "InventoryMovementType" CASCADE;`
> **LỆNH NÀY SẼ PHÁ HỦY TOÀN BỘ 720 BẢN GHI LỊCH SỬ KHO TRÊN PRODUCTION VÀ LÀM HỎNG BẢNG `InventoryMovement` GỐC CÓ TỪ NĂM 2026.**
> Tuyệt đối không sử dụng file `down.sql` cũ. Toàn bộ quy trình hoàn nguyên phải tuân theo hướng dẫn phân tầng dưới đây.

---

## I. NGUYÊN TẮC HOÀN NGUYÊN PHÂN TẦNG (THREE-PHASE ROLLBACK ARCHITECTURE)

Không có một kịch bản rollback đơn nhất nào phù hợp cho mọi thời điểm. Hoàn nguyên phải được chia thành 3 giai đoạn độc lập:

```mermaid
flowchart TD
    Trigger{"Phát sinh sự cố cần hoàn nguyên?"}
    Trigger -->|1. Sự cố trong khung giờ bảo trì<br/>Chưa mở cửa hệ thống| PhaseA["PHA A: DDL Rollback an toàn<br/>(Dùng down_safe.sql)"]
    Trigger -->|2. Sự cố khi đã mở cửa phục vụ<br/>Đã có đơn hàng & phiếu nhập sống| PhaseB["PHA B: Roll-forward / Feature-Flag<br/>CẤM XÓA BẢNG — Bảo toàn dữ liệu"]
    Trigger -->|3. Hỏng hóc cơ sở dữ liệu nghiêm trọng<br/>Không thể khắc phục bằng SQL| PhaseC["PHA C: Phục hồi toàn phần từ Snapshot<br/>(Restore từ file pg_dump)"]
```

---

## II. CHI TIẾT CÁC PHƯƠNG ÁN HOÀN NGUYÊN

### PHƯƠNG ÁN A: HOÀN NGUYÊN TRONG KHUNG GIỜ BẢO TRÌ (PRE-CUTOVER ROLLBACK)

Áp dụng khi lệnh migration DDL gặp sự cố (vượt timeout, lỗi cú pháp, lỗi ràng buộc) và hệ thống vẫn đang trong khung giờ bảo trì (chưa mở cổng cho người dùng).

#### 1. File kịch bản hoàn nguyên an toàn `down_safe.sql`

> Điểm khác biệt sống còn: **TUYỆT ĐỐI KHÔNG XÓA `InventoryMovementType`**. Chỉ xóa các bảng và enum mới tạo ở Phase 2 & Phase 3.

```sql
-- DOWN MIGRATION CHUẨN AN TOÀN: 20261127000000_phase2_phase3_down_safe.sql
BEGIN;

-- 1. Hủy bỏ các bảng nghiệp vụ Phase 2 & Phase 3 theo thứ tự khóa ngoại phụ thuộc ngược
DROP TABLE IF EXISTS "PurchaseOrderReceiptItem" CASCADE;
DROP TABLE IF EXISTS "PurchaseOrderReceipt" CASCADE;
DROP TABLE IF EXISTS "PurchaseOrderItem" CASCADE;
DROP TABLE IF EXISTS "PurchaseOrder" CASCADE;
DROP TABLE IF EXISTS "StocktakeItem" CASCADE;
DROP TABLE IF EXISTS "StocktakeSession" CASCADE;
DROP TABLE IF EXISTS "BranchInventory" CASCADE;

-- 2. Hủy bỏ các chỉ mục mới tạo trên các bảng gốc
DROP INDEX IF EXISTS "unique_active_stocktake_per_branch";
DROP INDEX IF EXISTS "InventoryMovement_branchId_createdAt_idx";
DROP INDEX IF EXISTS "InventoryMovement_referenceType_referenceId_idx";

-- 3. Hủy bỏ các cột mới bổ sung trên bảng InventoryMovement gốc
ALTER TABLE "InventoryMovement" DROP COLUMN IF EXISTS "branchId";
ALTER TABLE "InventoryMovement" DROP COLUMN IF EXISTS "balanceBefore";
ALTER TABLE "InventoryMovement" DROP COLUMN IF EXISTS "unitCost";
ALTER TABLE "InventoryMovement" DROP COLUMN IF EXISTS "referenceType";

-- 4. HỦY BỎ DUY NHẤT CÁC ENUM MỚI TẠO Ở PHASE 2/3 (BẢO TOÀN TUYỆT ĐỐI InventoryMovementType)
DROP TYPE IF EXISTS "PurchaseOrderReceiptStatus" CASCADE;
DROP TYPE IF EXISTS "PurchaseOrderItemStatus" CASCADE;
DROP TYPE IF EXISTS "PurchaseOrderStatus" CASCADE;
DROP TYPE IF EXISTS "ReceiptStatus" CASCADE;
DROP TYPE IF EXISTS "StocktakeStatus" CASCADE;

-- 5. Xóa trạng thái migration tăng trưởng trong _prisma_migrations
DELETE FROM "_prisma_migrations" 
WHERE migration_name = '20261127000000_phase2_phase3_branch_inventory_foundation';

COMMIT;
```

#### 2. Câu lệnh thực thi:
```bash
psql -h localhost -p 5432 -U postgres -d restaurant_db -f down_safe.sql
```

#### 3. Kiểm tra tính toàn vẹn sau khi chạy `down_safe.sql`:
```sql
SELECT count(*) FROM information_schema.tables WHERE table_schema = 'public' AND table_type = 'BASE TABLE';
-- Bắt buộc phải trả về: 28 bảng (27 bảng nghiệp vụ gốc + 1 bảng _prisma_migrations)
SELECT count(*) FROM "InventoryMovement";
-- Phải giữ nguyên vẹn đúng 720 bản ghi lịch sử
```

---

### PHƯƠNG ÁN B: XỬ LÝ SỰ CỐ SAU KHI ĐÃ CÓ DỮ LIỆU SỐNG (POST-CUTOVER ROLL-FORWARD)

> [!WARNING]
> Nếu nhà hàng đã mở cửa phục vụ (ví dụ: từ 08:00 AM) và khách hàng đã gọi món qua KDS, thủ kho đã lập PO tiếp nhận hàng:
> **CẤM TUYỆT ĐỐI KHÔNG CHẠY `DROP TABLE` HOẶC `DOWN_SAFE.SQL`.**
> Việc drop table lúc này sẽ xóa vĩnh viễn toàn bộ doanh thu, vé bếp và lịch sử nhập hàng trong ngày.

#### Quy trình xử lý Roll-forward:
1. **Cô lập lỗi tại tầng ứng dụng (Application Level):**
   - Nếu phát hiện lỗi tính toán hoặc lỗi giao diện, triển khai hotfix code Backend/Frontend mà không tác động schema database.
   - Nếu cần tạm thời tắt trừ kho KDS: Cấu hình biến môi trường `FEATURE_INVENTORY_DEDUCTION=false` trong `server/.env` để bếp tiếp tục nhận order phục vụ khách mà không chặn giao dịch.
2. **Bảo toàn dữ liệu tồn kho:**
   - Mọi bản ghi `BranchInventory` và `InventoryMovement` đã sinh ra trong ngày tiếp tục được giữ nguyên để đối soát cuối ngày.

---

### PHƯƠNG ÁN C: PHỤC HỒI TOÀN PHẦN TỪ BẢN SAO LƯU (DISASTER RECOVERY)

Áp dụng khi cơ sở dữ liệu gặp sự cố phần cứng, lỗi corruption dữ liệu không thể phục hồi bằng các câu lệnh SQL.

#### 1. Quy trình thực hiện:
```bash
# 1. Ngắt hoàn toàn kết nối ứng dụng Backend
pm2 stop huongviet-backend

# 2. Hủy toàn bộ kết nối đang mở vào restaurant_db
psql -h localhost -p 5432 -U postgres -c "
SELECT pg_terminate_backend(pid) 
FROM pg_stat_activity 
WHERE datname = 'restaurant_db' AND pid <> pg_backend_pid();"

# 3. Xóa database lỗi và tạo lại database trắng
dropdb -h localhost -p 5432 -U postgres restaurant_db
createdb -h localhost -p 5432 -U postgres -O postgres restaurant_db

# 4. Phục hồi toàn phần từ bản sao lưu tạo trước bảo trì (Bước 0 Runbook)
pg_restore -h localhost -p 5432 -U postgres -d restaurant_db -v "${BACKUP_FILE}"
```

#### 2. Đối soát dữ liệu sau phục hồi:
```sql
-- 1. Kiểm tra số lượng bảng (phải là 27 bảng gốc)
SELECT count(*) FROM information_schema.tables WHERE table_schema = 'public' AND table_type = 'BASE TABLE';

-- 2. Kiểm tra tính toàn vẹn của các bảng trọng yếu
SELECT count(*) FROM "User";
SELECT count(*) FROM "Order";
SELECT count(*) FROM "Invoice";
SELECT count(*) FROM "InventoryMovement"; -- Đúng 720 bản ghi
```

---

## III. BIÊN BẢN BÀN GIAO & KÝ DUYỆT HOÀN NGUYÊN

| Tiêu chí nghiệm thu hoàn nguyên | Kết quả kiểm chứng | Người ký xác nhận |
| :--- | :---: | :---: |
| Enum `InventoryMovementType` được bảo toàn nguyên vẹn | [ ] ĐÃ XÁC MINH | DBA: _______________ |
| 720 bản ghi `InventoryMovement` không bị mất mát | [ ] ĐÃ XÁC MINH | DBA: _______________ |
| Cơ sở dữ liệu trở về đúng 27 bảng nghiệp vụ gốc | [ ] ĐÃ XÁC MINH | DBA: _______________ |
| Ứng dụng Backend phiên bản cũ khởi động thành công | [ ] ĐÃ XÁC MINH | Tech Lead: __________ |
| Hoạt động bán hàng và in hóa đơn trở lại bình thường | [ ] ĐÃ XÁC MINH | Quản lý: ____________ |

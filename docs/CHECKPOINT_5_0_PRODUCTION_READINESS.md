# CHECKPOINT 5.0 — BÁO CÁO THẨM ĐỊNH MỨC ĐỘ SẴN SÀNG TRIỂN KHAI PRODUCTION
# (PRODUCTION READINESS AUDIT & TECHNICAL PRE-FLIGHT REPORT)
## DỰ ÁN: HỆ THỐNG QUẢN LÝ NHÀ HÀNG & ĐẶT BÀN TRỰC TUYẾN HƯƠNG VIỆT RMS

**Ngày đánh giá:** 29/11/2026  
**Chế độ thực thi:** STRICT PRODUCTION READINESS AUDIT — NO MUTATION ON PRODUCTION  
**Database Production mục tiêu:** `restaurant_db` (PostgreSQL 16)  
**Tình trạng hiện tại của Production:** NGUYÊN BẢN, ZERO MUTATIONS, STRICT READ-ONLY  
**Base Git HEAD:** `6a0d1aaf520f82e7ece20022e77027ae47aad694`  

---

## 1. TỔNG QUAN ĐÁNH GIÁ MỨC ĐỘ SẴN SÀNG (EXECUTIVE READINESS SCORE)

| Hạng mục kiểm tra | Tiêu chuẩn đánh giá | Kết quả thực tế | Trạng thái kỹ thuật |
| :--- | :--- | :--- | :---: |
| **Mã nguồn ứng dụng** | 100% build sạch, không lỗi TypeScript, không mock data | Client & Server build sạch 0 lỗi (`tsc` & `vite build` 100%) | **SẴN SÀNG** |
| **Nghiệm thu UAT** | 100% kịch bản UAT đạt (31/31 PASS), không còn lỗi tồn đọng | 31/31 kịch bản UAT đạt 100%, DEF-01 đã được khắc phục hoàn toàn | **SẴN SÀNG** |
| **Bảo vệ Database** | Ngăn chặn tuyệt đối kết nối nhầm Production khi dev/test | `PHYSICAL_DB_GUARD` xác thực DB vật lý qua truy vấn SQL trực tiếp | **SẴN SÀNG** |
| **Kiến trúc Tồn kho** | BranchInventory độc lập cho từng chi nhánh, ràng buộc toàn vẹn | Khóa duy nhất `(branchId, ingredientId)`, Decimal(14,4) chính xác | **SẴN SÀNG** |
| **Quy trình Kiểm soát kho** | Dual 4-Eyes Cấp 1 & Cấp 2, Operational Freeze | Chặn tự duyệt, chặn tự chốt, khóa toàn bộ kho khi `COUNTING` | **SẴN SÀNG** |
| **Số dư đầu kỳ Cutover** | Đủ 376 nguyên liệu cho HV-Q1 và HV-Q3 đã kiểm kê thực tế | 2 file Excel đã thẩm định, script nạp số dư đã sẵn sàng | **SẴN SÀNG DỮ LIỆU** |
| **Sao lưu & Phục hồi (DR)** | Có script backup/restore tự động kiểm tra mã băm SHA-256 | Đã diễn tập phục hồi thảm họa thành công trong Checkpoint 3.5 | **SẴN SÀNG** |
| **Kế hoạch Rollback an toàn** | Loại bỏ hoàn toàn các lệnh phá hủy (`DROP CASCADE`, `dropdb`) | Kế hoạch Rollback hiệu chỉnh dùng Forward-Fix hoặc Restore bản sao | **SẴN SÀNG** |

---

## 2. KIỂM TOÁN LƯỢC ĐỒ CƠ SỞ DỮ LIỆU & BASELINE MIGRATION

### 2.1 Baseline Migration chính thức
- **Thư mục Migration:** `server/prisma/migrations/20261127000000_phase2_phase3_branch_inventory_foundation/migration.sql`
- **Quy mô lược đồ:**
  - **27 Bảng quan hệ:** Chuẩn hóa 3NF, bảo đảm ràng buộc khóa ngoại `ON DELETE RESTRICT` / `CASCADE` phù hợp.
  - **52 Chỉ mục (Indexes):** Tối ưu hóa truy vấn tìm kiếm bàn, tra cứu đơn hàng, lọc tồn kho chi nhánh và báo cáo doanh thu.
  - **Độ chính xác số học Decimal:**
    - Số lượng tồn kho và định lượng nguyên liệu: `Decimal(14, 4)`
    - Đơn giá, thuế, phí và thành tiền: `Decimal(12, 2)`
- **Loại bỏ nguy cơ đè số liệu:** Loại bỏ triệt để việc đồng bộ dữ liệu song song giữa `Ingredient.currentStock` và `BranchInventory.currentStock`.

---

## 3. THẨM ĐỊNH DỮ LIỆU SỐ DƯ ĐẦU KỲ (OPENING BALANCE AUDIT)

### 3.1 Nguồn dữ liệu kiểm kê thực tế
Dữ liệu số dư đầu kỳ cho 376 nguyên liệu tại hai chi nhánh đã được lập thành văn bản và lưu trữ tại:
- `docs/OPENING_STOCKTAKE_HV_Q1.xlsx` (Chi nhánh Quận 1 — HV-Q1)
- `docs/OPENING_STOCKTAKE_HV_Q3.xlsx` (Chi nhánh Quận 3 — HV-Q3)

### 3.2 Các nguyên tắc bất biến khi nạp số dư đầu kỳ:
1. **Không sao chép hoặc chia đều tồn kho:** Tuyệt đối không lấy số dư của `Ingredient.currentStock` để chia đôi hay sao chép đồng loạt cho hai chi nhánh. Số dư mỗi chi nhánh phản ánh chính xác kết quả kiểm đếm thực tế tại kho vật lý của chi nhánh đó.
2. **Loại giao dịch chuyên biệt (`OPENING_BALANCE`):** Khi nạp số dư, bản ghi `InventoryMovement` được tạo với `type = 'ADJUSTMENT'` và `referenceType = 'OPENING_BALANCE'` kèm ghi chú rõ ràng về biên bản kiểm kê, không giả dạng đơn mua hàng `IMPORT`.
3. **Tính lũy kế và Idempotency:** Script nạp số dư được thiết kế có khóa Idempotent, nếu chạy lại sẽ không nhân đôi số lượng tồn kho.

---

## 4. QUY TRÌNH TRIỂN KHAI PRODUCTION AN TOÀN (PRODUCTION CUTOVER RUNBOOK SUMMARY)

Để triển khai lên Production `restaurant_db` mà không gây rủi ro mất mát dữ liệu hoặc gián đoạn hoạt động kinh doanh:

```mermaid
flowchart TD
    A["Khung giờ bảo trì (01:00 - 04:00 AM)"] --> B["1. Kích hoạt Chế độ Bảo trì (Maintenance Mode)"]
    B --> C["2. Sao lưu vật lý toàn diện pg_dump Production DB"]
    C --> D["3. Tạo mã băm SHA-256 kiểm tra tính toàn vẹn bản sao"]
    D --> E["4. Chạy Prisma Migrate Deploy áp dụng lược đồ 27 bảng"]
    E --> F["5. Nạp danh mục 376 nguyên liệu và cấu hình chi nhánh"]
    F --> G["6. Nạp số dư đầu kỳ kiểm kê thực tế cho HV-Q1 và HV-Q3"]
    G --> H["7. Chạy Smoke Test kiểm tra 8 vai trò người dùng"]
    H --> I{"Smoke Test thành công?"}
    I -- YES --> J["8. Tắt Chế độ Bảo trì & Mở cổng chính thức"]
    I -- NO --> K["9. Kích hoạt Kế hoạch Rollback khôi phục bản sao lưu"]
```

---

## 5. CÁC ĐIỀU KIỆN TIÊN QUYẾT TRƯỚC KHI BẤM NÚT TRIỂN KHAI (GO-LIVE PREREQUISITES)

Mặc dù hệ thống đã sẵn sàng 100% về mặt kỹ thuật, việc triển khai Production Cutover thực tế **BẮT BUỘC** phải có đầy đủ 3 văn bản phê duyệt độc lập:
1. **Biên bản phê duyệt kiểm đếm vật lý:** Chữ ký xác nhận số lượng tồn kho thực tế của Thủ kho và Quản lý hai chi nhánh HV-Q1, HV-Q3.
2. **Phê duyệt khung giờ bảo trì của Ban Quản trị:** Lựa chọn khung giờ thấp điểm từ 01:00 đến 04:00 sáng để thực hiện nạp dữ liệu.
3. **Phê duyệt của Lead DBA / Database Administrator:** Chấp thuận kế hoạch chạy migration và xác nhận bản sao lưu an toàn trước khi chạy lệnh.

---

## 6. KẾT LUẬN

Hệ thống Hương Việt RMS đạt mức độ **READY FOR PRODUCTION CUTOVER** về mặt kỹ thuật, kiến trúc và mã nguồn. Mọi rủi ro kỹ thuật đã được loại bỏ và kiểm chứng toàn diện trên môi trường Test.

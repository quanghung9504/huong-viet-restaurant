# MA TRẬN ĐÁNH GIÁ ĐIỀU KIỆN PHÁT HÀNH PRODUCTION (GO / NO-GO CHECKLIST)
## PRODUCTION RELEASE READINESS EVALUATION — CHECKPOINT 3.2
### DỰ ÁN: HỆ THỐNG QUẢN LÝ NHÀ HÀNG & ĐẶT BÀN TRỰC TUYẾN HƯƠNG VIỆT RMS

**Thời điểm đánh giá:** 2026-11-27 19:30 +07:00  
**Đối tượng đánh giá:** Toàn bộ mã nguồn, schema, migration SQL và tài liệu vận hành Checkpoint 3.2  
**Quyết định chính thức:** **NO-GO FOR IMMEDIATE PRODUCTION CUTOVER**

---

## I. MA TRẬN 10 TIÊU CHÍ ĐÁNH GIÁ QUYẾT ĐỊNH

| STT | Tiêu chuẩn kiểm soát | Trạng thái hiện tại | Đánh giá | Bằng chứng & Ghi chú kỹ thuật |
| :---: | :--- | :---: | :---: | :--- |
| **1** | **Xác định chính xác Migration Baseline** | Cần chạy lệnh | **CHƯA ĐẠT (PENDING)** | Thư mục baseline trên Git là `0_init`. Bảng `_prisma_migrations` chưa tồn tại trên Prod. Bắt buộc phải chạy `migrate resolve --applied "0_init"` trước khi deploy. |
| **2** | **Diễn tập Migration SQL trên môi trường tương đương** | Đã hoàn tất | **ĐẠT (PASS)** | 85 câu lệnh DDL đã diễn tập thành công trên `restaurant_test_db`, số lượng bảng đạt chuẩn 34, không có lỗi cú pháp. |
| **3** | **Loại trừ rủi ro sao chép tồn kho giữa các chi nhánh** | Đã xử lý | **ĐẠT (PASS)** | Đã hủy bỏ script Backfill tự động nhân đôi tồn kho trong Runbook cũ; chuyển toàn bộ sang phương án kiểm kê thực tế. |
| **4** | **Nguồn dữ liệu Số dư Đầu kỳ (Opening Balance) được phê duyệt** | Chưa có số liệu | **CHƯA ĐẠT (BLOCKER)** | Chưa tiến hành kiểm kê vật lý thực tế tại 2 chi nhánh `HV-Q1` và `HV-Q3`. Chưa có biên bản xác nhận số lượng 376 nguyên liệu có chữ ký của Kế toán trưởng. |
| **5** | **Kiểm chứng toàn bộ các đường ghi kho độc lập** | Đã hoàn tất | **ĐẠT (PASS)** | 11/11 kịch bản E2E Acceptance Test đã pass. KDS trừ kho đúng chi nhánh, PO nhận hàng đa đợt tính MAC đúng, Four-Eyes 2 cấp hoạt động chuẩn. |
| **6** | **Phương án hoàn nguyên (Rollback) an toàn khả thi** | Đã hiệu chỉnh | **ĐẠT (PASS)** | Đã loại bỏ lệnh drop Enum cũ (`InventoryMovementType`) khỏi kịch bản rollback. Phân tầng rõ ràng 3 pha (Pre-cutover, Post-cutover, Disaster Recovery). |
| **7** | **Bảo toàn 100% dữ liệu Production hiện hữu** | Đã xác minh | **ĐẠT (PASS)** | Database `restaurant_db` được bảo toàn nguyên vẹn 27 bảng, 0 DDL, 0 DML, 720 bản ghi lịch sử kho nguyên vẹn. |
| **8** | **Kiểm thử phân lập Socket.IO và bảo mật RBAC** | Đã hoàn tất | **ĐẠT (PASS)** | Middleware và Socket handler chặn 100% nỗ lực truy cập phòng hoặc dữ liệu kho của chi nhánh khác. Đúng 8 role chuẩn, không có role ảo. |
| **9** | **Biên dịch và kiểm tra kiểu dữ liệu tĩnh (Typecheck)** | Đã hoàn tất | **ĐẠT (PASS)** | `tsc` Backend và Frontend đạt 0 lỗi (clean); Vite build production thành công 2457 modules trong 8.7s. |
| **10**| **Sổ tay DBA Runbook không còn mâu thuẫn hoặc lệnh nguy hiểm** | Đã hiệu chỉnh | **ĐẠT (PASS)** | Đã ban hành `docs/PRODUCTION_MIGRATION_RUNBOOK_CORRECTED.md` v2.0 thay thế hoàn toàn tài liệu cũ. |

---

## II. LÝ DO CHI TIẾT CỦA PHÁN QUYẾT NO-GO

Hệ thống bắt buộc phải dừng ở trạng thái **NO-GO** cho việc phát hành ngay lập tức lên Production bởi vì:

1. **Rào cản dữ liệu tồn kho đầu kỳ (Tiêu chí 4 — Blocker):**
   Nếu triển khai code và migration lên Production ngay bây giờ mà chưa có số liệu kiểm kê thực tế:
   - Các bảng `BranchInventory` sẽ rỗng (0).
   - Ngay sáng hôm sau khi mở cửa, bếp KDS tại `HV-Q1` và `HV-Q3` sẽ đồng loạt báo lỗi `Nguyên liệu tại chi nhánh không đủ để chế biến món này (Tồn kho: 0 kg)` cho 100% đơn hàng, làm tê liệt toàn bộ hoạt động kinh doanh của nhà hàng.
   - Nếu chạy script cũ để nạp tồn kho thì lại nhân đôi tồn kho ảo, gây rủi ro thất thoát tài sản và sai lệch báo cáo thuế.
2. **Thao tác Baseline cần thực hiện trong Maintenance Window (Tiêu chí 1):**
   Lệnh `migrate resolve --applied "0_init"` và migration 85 lệnh cần được thực hiện đúng quy trình trong khung giờ bảo trì 02:00 AM – 04:00 AM, không được phép thực hiện vội vã khi chưa chốt lịch bảo trì toàn hệ thống.

---

## III. LỘ TRÌNH ĐỂ CHUYỂN TỪ "NO-GO" SANG "GO" (TRANSITION ROADMAP)

Để Hội đồng Kỹ thuật và Ban Giám đốc phê duyệt chuyển trạng thái sang **GO**, đội ngũ dự án cần hoàn tất 4 hành động sau:

```mermaid
flowchart LR
    Act1["1. Ban hành Lịch Bảo trì<br/>(Maintenance Window 02:00-04:00)"] --> Act2["2. Thực hiện Kiểm kê Thực địa<br/>tại kho Q1 & Q3 (376 nguyên liệu)"]
    Act2 --> Act3["3. Kế toán trưởng ký duyệt<br/>Biên bản Số dư Đầu kỳ"]
    Act3 --> Act4["4. Ký duyệt Quyết định GO<br/>& DBA bấm nút triển khai Runbook v2.0"]
```

1. **Hành động 1:** Ban Giám đốc phê duyệt thông báo bảo trì hệ thống vào khung giờ 02:00 – 04:00 sáng ngày được chọn.
2. **Hành động 2:** Tổ kiểm kê tại `HV-Q1` và `HV-Q3` thực hiện cân đếm thực tế 376 mặt hàng theo đúng [OPENING_BALANCE_CUTOVER_PLAN.md](file:///e:/Hệ%20thống%20quản%20lý%20nhà%20hàng%20và%20đặt%20bàn%20trực%20tuyến/docs/OPENING_BALANCE_CUTOVER_PLAN.md).
3. **Hành động 3:** Kế toán trưởng đối soát và ký xác nhận Bảng số liệu kiểm kê thực tế làm căn cứ nạp số dư đầu kỳ.
4. **Hành động 4:** DBA thực hiện quy trình 7 bước tại [PRODUCTION_MIGRATION_RUNBOOK_CORRECTED.md](file:///e:/Hệ%20thống%20quản%20lý%20nhà%20hàng%20và%20đặt%20bàn%20trực%20tuyến/docs/PRODUCTION_MIGRATION_RUNBOOK_CORRECTED.md).

---

## IV. BIÊN BẢN ĐÁNH GIÁ & KÝ DUYỆT

| Vai trò đánh giá | Đại diện | Ý kiến đánh giá | Chữ ký xác nhận |
| :--- | :--- | :---: | :---: |
| **Lead Auditor / Antigravity AI** | Antigravity Engine | **NO-GO** (Chờ kiểm kê thực tế) | *Verified System Signature* |
| **Backend Tech Lead** | ................................... | .................................................... | .................................... |
| **Database Administrator (DBA)** | ................................... | .................................................... | .................................... |
| **Kế toán trưởng** | ................................... | .................................................... | .................................... |
| **Trưởng ban Chuyển đổi số** | ................................... | .................................................... | .................................... |

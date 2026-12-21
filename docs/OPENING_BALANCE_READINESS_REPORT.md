# BÁO CÁO MỨC ĐỘ SẴN SÀNG CHUYỂN ĐỔI SỐ DƯ ĐẦU KỲ
## (OPENING BALANCE READINESS & PRE-CUTOVER AUDIT REPORT)
### HỆ THỐNG QUẢN LÝ NHÀ HÀNG & ĐẶT BÀN TRỰC TUYẾN HƯƠNG VIỆT RMS
**Mã tài liệu:** REP-INV-READINESS-202611  
**Checkpoint:** 3.3 — Physical Stocktake & Cutover Data Preparation  
**Thời điểm đánh giá:** 2026-11-27 19:45:00 (GMT+7)  
**Chế độ thực thi:** STRICT READ-ONLY PRODUCTION — TEST DB ONLY  
**Quyết định phê duyệt:** 🛑 **NO-GO FOR PRODUCTION DATA INJECTION** (Đạt trạng thái SẴN SÀNG BIỂU MẪU & QUY TRÌNH; ĐANG CHỜ SỐ LIỆU ĐẾM THỰC TẾ)

---

## 1. TỔNG QUAN KIỂM TOÁN DANH MỤC NGUYÊN LIỆU (INGREDIENT CATALOG AUDIT)

Hệ thống đã thực hiện kiểm toán chỉ đọc (Strict Read-Only) toàn bộ danh mục nguyên liệu từ cơ sở dữ liệu Production (`restaurant_db`). Kết quả đối soát chi tiết:

| Tiêu chí kiểm toán | Kết quả thực tế | Đánh giá an toàn |
| :--- | :--- | :--- |
| **Tổng số lượng nguyên liệu (`Ingredient`)** | **376 nguyên liệu** | Đầy đủ 100%, không mất mát dòng dữ liệu |
| **Tính duy nhất của mã nguyên liệu (`code`)** | **376 / 376 (100% Unique)** | Không có mã trùng lặp (Duplicate Codes = 0) |
| **Tính duy nhất của tên nguyên liệu (`name`)** | **368 tên duy nhất, 8 nhóm trùng tên** | 8 nhóm trùng tên do dữ liệu test cũ (có mã code phân biệt) |
| **Đơn vị tính cơ sở (`unit`)** | **3 đơn vị: `kg` (276), `gói` (50), `g` (50)** | Chuẩn hoá 100%, không có đơn vị tính lạ |
| **Nguyên liệu liên kết công thức món (`RecipeItem`)** | **224 nguyên liệu** | Chiếm 59.6% danh mục, ảnh hưởng trực tiếp đến KDS |
| **Nguyên liệu có lịch sử biến động (`InventoryMovement`)**| **272 nguyên liệu** | Chiếm 72.3% danh mục có dữ liệu phát sinh lịch sử |
| **Tổng tồn kho hệ thống cũ (`currentStock`)** | **10.611,0000 đơn vị (Tổng gộp)** | Không phân bổ theo chi nhánh (Chỉ dùng tham khảo) |
| **Tổng giá trị tồn kho cũ theo giá vốn danh mục** | **489.870.000 VNĐ** | Dùng làm mốc đối chiếu giá trị kiểm toán |
| **Số lượng nguyên liệu có giá vốn bằng 0** | **273 nguyên liệu** | Cần kế toán xác nhận lại giá vốn thực tế |
| **Số lượng nguyên liệu có tồn kho âm** | **0 nguyên liệu (0%)** | Đảm bảo không có tồn kho âm trên dữ liệu gốc |

### Chi tiết 8 nhóm trùng tên nguyên liệu (Test Mock Data):
Trong 376 nguyên liệu, có 8 nhóm tên được tạo trong các đợt kiểm thử trước đây, tuy nhiên mỗi bản ghi đều có `id` (UUID) và `code` hoàn toàn độc lập:
1. `nguyên liệu cực hiếm`: 50 items
2. `nấm thượng hạng`: 50 items
3. `gia vị tổng hợp`: 50 items
4. `gạo st25 test kho`: 50 items
5. `hải sản tươi sống tiêu thụ đồng thời`: 47 items
6. `rau tươi chế biến nhiệt`: 44 items
7. `nguyên liệu cực hiếm giới hạn`: 41 items
8. `nguyên liệu test rollback`: 41 items

> [!NOTE]
> Bảng `Ingredient` trong schema hiện tại không có cột `isActive` và `category`. Do đó, toàn bộ 376 nguyên liệu được ghi nhận là đang có hiệu lực trên hệ thống danh mục chung.

---

## 2. HIỆN TRẠNG SỐ LIỆU KIỂM KÊ VẬT LÝ THEO CHI NHÁNH

| Chỉ số kiểm kê | Chi nhánh HV-Q1 (Quận 1) | Chi nhánh HV-Q3 (Quận 3) | Toàn hệ thống |
| :--- | :---: | :---: | :---: |
| **Tổng số nguyên liệu cần kiểm kê** | 376 | 376 | 376 |
| **Số nguyên liệu đã kiểm đếm thực tế** | **0 (0.0%)** | **0 (0.0%)** | **0 (0.0%)** |
| **Số nguyên liệu chưa kiểm đếm** | **376 (100.0%)** | **376 (100.0%)** | **376 (100.0%)** |
| **Chênh lệch cần đối soát chéo** | 376 (Chờ nhập liệu) | 376 (Chờ nhập liệu) | 752 lượt |
| **Tổng giá trị tồn kho thực tế chốt** | **0 VNĐ (Pending)** | **0 VNĐ (Pending)** | **0 VNĐ (Pending)** |
| **Trạng thái biên bản kiểm kê** | Biểu mẫu trắng sẵn sàng | Biểu mẫu trắng sẵn sàng | Chờ tổ chức kiểm kê |

---

## 3. MA TRẬN ĐÁNH GIÁ SẴN SÀNG CUTOVER (READINESS MATRIX)

| STT | Tiêu chí đánh giá kỹ thuật & nghiệp vụ | Trạng thái | Chi tiết kiểm chứng |
| :---: | :--- | :---: | :--- |
| **1** | Bảng tính kiểm kê chuẩn hoá theo chi nhánh | **READY** | Đã tạo [OPENING_STOCKTAKE_HV_Q1.xlsx](file:///e:/Hệ%20thống%20quản%20lý%20nhà%20hàng%20và%20đặt%20bàn%20trực%20tuyến/docs/OPENING_STOCKTAKE_HV_Q1.xlsx) và [OPENING_STOCKTAKE_HV_Q3.xlsx](file:///e:/Hệ%20thống%20quản%20lý%20nhà%20hàng%20và%20đặt%20bàn%20trực%20tuyến/docs/OPENING_STOCKTAKE_HV_Q3.xlsx) có công thức và validation. |
| **2** | Quy trình vận hành đóng băng và cutover (SOP) | **READY** | Đã ban hành [OPENING_BALANCE_CUTOVER_PROCEDURE.md](file:///e:/Hệ%20thống%20quản%20lý%20nhà%20hàng%20và%20đặt%20bàn%20trực%20tuyến/docs/OPENING_BALANCE_CUTOVER_PROCEDURE.md). |
| **3** | Thiết kế Sổ cái Số dư Đầu kỳ & Idempotency | **READY** | Đã ban hành [OPENING_BALANCE_LEDGER_DESIGN.md](file:///e:/Hệ%20thống%20quản%20lý%20nhà%20hàng%20và%20đặt%20bàn%20trực%20tuyến/docs/OPENING_BALANCE_LEDGER_DESIGN.md) hỗ trợ enum `OPENING_BALANCE`. |
| **4** | Cơ chế chống phân bổ mù tồn kho cũ | **ENFORCED** | Cấm 100% việc copy `currentStock` sang chi nhánh. |
| **5** | Kiểm đếm vật lý thực tế tại kho 2 chi nhánh | **NOT STARTED** | Các ô kiểm đếm đang để trống, chờ huy động nhân sự kiểm đếm thực tế. |
| **6** | Đối soát chéo 2 tổ đếm độc lập | **PENDING** | Chờ dữ liệu từ tổ 1 và tổ 2. |
| **7** | Ký duyệt bốn mắt (Trưởng kho & Kế toán trưởng) | **PENDING** | Chưa có chữ ký xác nhận số dư thực tế. |
| **8** | Khung giờ bảo trì (02:00 – 04:00 AM) | **PENDING** | Cần Ban Giám đốc phê duyệt lịch bảo trì cụ thể. |
| **9** | Kiểm thử phục hồi (Rollback Rehearsal) | **READY** | Đã hoàn tất trên `restaurant_test_db` (11/11 tests pass). |
| **10**| Quyết định phát hành dữ liệu lên Production | **BLOCKED** | Không cho phép ghi dữ liệu khi chưa có số đếm thực tế. |

---

## 4. CÁC VẤN ĐỀ CẦN DBA VÀ LÃNH ĐẠO NGHIỆP VỤ PHÊ DUYỆT

Trước khi thực hiện nạp dữ liệu lên Production, các bên liên quan cần ký biên bản thống nhất các điểm sau:

1. **Xác nhận danh mục 273 nguyên liệu có `costPrice = 0`:**
   * Kế toán trưởng cần xác định đơn giá vốn cho các mặt hàng này (do nhập khuyến mãi, quà tặng hay chưa cập nhật giá mua).
2. **Xác nhận xử lý 8 nhóm nguyên liệu trùng tên:**
   * Xác nhận các mặt hàng này có thực tế tại kho hay chỉ là dữ liệu mẫu cần thanh lý / vô hiệu hoá sau cutover.
3. **Phê duyệt thời điểm dừng nhận đơn (Operational Freeze):**
   * Quản lý nhà hàng xác nhận thời điểm 01:30 AM đóng quầy thu ngân và đưa KDS về trạng thái trống.
4. **Phê duyệt nhân sự tham gia kiểm kê:**
   * Bổ nhiệm chính thức 4 thành viên thuộc 2 tổ kiểm đếm độc lập cho mỗi chi nhánh.

---

## 5. KẾT LUẬN VÀ QUYẾT ĐỊNH CUỐI CÙNG

> ### 🛑 **KẾT LUẬN CHÍNH THỨC: NO-GO CHO VIỆC NẠP DỮ LIỆU SỐ DƯ ĐẦU KỲ VÀO PRODUCTION**
> 
> * **Hiện trạng:** Giai đoạn Checkpoint 3.3 đã hoàn thành **100% công tác chuẩn bị** kỹ thuật (Biểu mẫu kiểm kê Excel chuyên nghiệp, Quy trình vận hành chuẩn SOP, Thiết kế kiến trúc sổ cái kế toán chống ghi trùng, Báo cáo kiểm toán danh mục).
> * **Điều kiện tiên quyết để chuyển sang "GO":**
>   1. Ban hành biểu mẫu cho 2 chi nhánh `HV-Q1` và `HV-Q3`.
>   2. Tổ chức kiểm đếm thực tế trong khung giờ bảo trì.
>   3. Nhận lại 2 file Excel hoàn chỉnh có chữ ký số hoặc biên bản scan chữ ký tay của Quản lý chi nhánh và Kế toán trưởng.
>   4. Chạy script đối soát dữ liệu 8 bước đạt 100% hợp lệ.
> 
> **Tuyệt đối không chạy migration hoặc ghi số dư đầu kỳ lên Production khi các điều kiện trên chưa được đáp ứng đầy đủ.**

# BÁO CÁO KIỂM TOÁN TẬP TIN BIỂU MẪU KIỂM KÊ (EXCEL VALIDATION REPORT)
## CHECKPOINT 3.4 — OPENING BALANCE VALIDATION & CUTOVER REHEARSAL
### HỆ THỐNG QUẢN LÝ NHÀ HÀNG & ĐẶT BÀN TRỰC TUYẾN HƯƠNG VIỆT RMS

**Mã tài liệu:** AUD-EXCEL-3.4-202611  
**Thời điểm kiểm toán:** 2026-11-27 19:50:00 (GMT+7)  
**Phạm vi kiểm toán:**  
- `docs/OPENING_STOCKTAKE_HV_Q1.xlsx` (Chi nhánh Quận 1)  
- `docs/OPENING_STOCKTAKE_HV_Q3.xlsx` (Chi nhánh Quận 3)  
**Công cụ kiểm toán:** ExcelJS automated parser, TypeScript audit runner, SHA-256 hash validator.  
**Kết luận thẩm định:** 🟡 **TEMPLATE INTEGRITY VALIDATED 100% — PENDING PHYSICAL STOCKTAKE DATA (NOT READY FOR CUTOVER)**

---

## 1. TỔNG QUAN VÀ MỤC ĐÍCH KIỂM TOÁN

Mục tiêu của đợt kiểm toán này là xác minh toàn diện tính toàn vẹn cấu trúc dữ liệu, công thức toán học, ràng buộc kiểu dữ liệu và chống gian lận/sửa đổi ngoài ý muốn trên 2 tập tin kiểm kê chuẩn hoá trước khi chuyển giao cho các tổ kiểm kê đếm thực tế tại chi nhánh `HV-Q1` và `HV-Q3`.

---

## 2. KẾT QUẢ ĐỐI SOÁT CHI TIẾT TỪNG TẬP TIN

### 2.1. Tập tin `OPENING_STOCKTAKE_HV_Q1.xlsx` (Chi nhánh Quận 1)

| Hạng mục kiểm tra | Tiêu chuẩn kỹ thuật | Kết quả thực tế | Mức độ lỗi / Đánh giá |
| :--- | :--- | :--- | :---: |
| **Số lượng dòng dữ liệu** | Đúng 376 dòng (tương ứng 376 nguyên liệu) | 376 dòng (Dòng 6 đến Dòng 381) | **PASS** (Zero Missing/Excess) |
| **Tính toàn vẹn UUID hệ thống** | 376 UUID khớp 100% với `restaurant_db` | 376/376 khớp tuyệt đối | **PASS** |
| **Mã nguyên liệu (`code`)** | 376 mã duy nhất, không trùng | 376/376 mã duy nhất | **PASS** |
| **Tên nguyên liệu (`name`)** | Khớp 100% với danh mục gốc | 376/376 khớp | **PASS** |
| **Đơn vị tính cơ sở (`unit`)** | Chỉ gồm 3 đơn vị: `kg`, `gói`, `g` | `kg`: 276, `gói`: 50, `g`: 50 | **PASS** |
| **Kiểm tra công thức Cột J (`acceptedOpeningQuantity`)** | `=IF(ISBLANK(F{row}), "", F{row} - IF(ISBLANK(G{row}), 0, G{row}) + IF(ISBLANK(H{row}), 0, H{row}) - IF(ISBLANK(I{row}), 0, I{row}))` | 376/376 công thức nguyên vẹn | **PASS** |
| **Kiểm tra công thức Cột L (`openingStockValue`)** | `=IF(OR(ISBLANK(J{row}), J{row}=""), "", J{row} * K{row})` | 376/376 công thức nguyên vẹn | **PASS** |
| **Kiểm tra công thức Cột M (`validationStatus`)** | `=IF(ISBLANK(F{row}), "CHƯA KIỂM ĐẾM", IF(J{row}<0, "CẢNH BÁO: ÂM", "HỢP LỆ"))` | 376/376 công thức nguyên vẹn | **PASS** |
| **Số ô đếm thực tế (Cột F)** | Phải để trống, cấm tự sao chép `currentStock` | **376/376 ô trống (100% Blank)** | **PASS (Zero Fake Data)** |
| **Số lượng âm phát hiện** | Cảnh báo khi có số âm | 0 số âm | **PASS** |
| **Dòng tổng cộng (Dòng 382)** | `SUM(J6:J381)`, `SUM(L6:L381)`, đếm tiến độ | Công thức hoạt động chính xác | **PASS** |
| **Khối chữ ký 4 bên (Dòng 385)** | Đủ 4 vị trí ký: Tổ 1, Tổ 2, Kế toán, Giám đốc | Đầy đủ 4 vị trí | **PASS** |

---

### 2.2. Tập tin `OPENING_STOCKTAKE_HV_Q3.xlsx` (Chi nhánh Quận 3)

| Hạng mục kiểm tra | Tiêu chuẩn kỹ thuật | Kết quả thực tế | Mức độ lỗi / Đánh giá |
| :--- | :--- | :--- | :---: |
| **Số lượng dòng dữ liệu** | Đúng 376 dòng (tương ứng 376 nguyên liệu) | 376 dòng (Dòng 6 đến Dòng 381) | **PASS** (Zero Missing/Excess) |
| **Tính toàn vẹn UUID hệ thống** | 376 UUID khớp 100% với `restaurant_db` | 376/376 khớp tuyệt đối | **PASS** |
| **Mã nguyên liệu (`code`)** | 376 mã duy nhất, không trùng | 376/376 mã duy nhất | **PASS** |
| **Tên nguyên liệu (`name`)** | Khớp 100% với danh mục gốc | 376/376 khớp | **PASS** |
| **Đơn vị tính cơ sở (`unit`)** | Chỉ gồm 3 đơn vị: `kg`, `gói`, `g` | `kg`: 276, `gói`: 50, `g`: 50 | **PASS** |
| **Kiểm tra công thức Cột J, L, M** | Công thức toán học và logic kiểm tra âm | 376/376 công thức nguyên vẹn | **PASS** |
| **Số ô đếm thực tế (Cột F)** | Phải để trống, cấm tự sao chép `currentStock` | **376/376 ô trống (100% Blank)** | **PASS (Zero Fake Data)** |
| **Khối chữ ký 4 bên (Dòng 385)** | Đủ 4 vị trí ký: Tổ 1, Tổ 2, Kế toán, Giám đốc | Đầy đủ 4 vị trí | **PASS** |

---

## 3. BẢNG PHÂN LOẠI CÁC PHÁT HIỆN KIỂM TOÁN (FINDINGS & VULNERABILITY LOG)

### Phát hiện F-01 (INFORMATIONAL — EXPECTED STATUS): Tập tin ở trạng thái Biểu mẫu trắng (Blank Template)
* **Mức độ:** `INFO / PENDING BUSINESS ACTION`
* **Vị trí:** Cột F (Dòng 6 đến 381) tại cả 2 file `.xlsx`.
* **Bằng chứng:** Parser ghi nhận `Physical Count Blank Cells: 376 / 376 (100%)`.
* **Phân tích nghiệp vụ:** Đây là trạng thái **đúng thiết kế** của Giai đoạn chuẩn bị Checkpoint 3.3/3.4. Hệ thống kiên quyết không tự động sinh số liệu giả để thay thế cho biên bản kiểm đếm thực tế tại kho.
* **Hướng xử lý:** Chuyển giao file cho Trưởng chi nhánh và Kế toán kho tổ chức đếm thực tế trong khung giờ Operational Freeze (02:00 – 03:30 AM).

### Phát hiện F-02 (LOW): 273 nguyên liệu có `costPrice` mặc định bằng 0
* **Mức độ:** `LOW`
* **Vị trí:** Cột K (`actualUnitCost`) dòng tương ứng các nguyên liệu phụ hoặc mẫu thử.
* **Bằng chứng:** Có 273/376 nguyên liệu có đơn giá vốn danh mục là `0 VNĐ`.
* **Phân tích:** Một số nguyên liệu khuyến mãi, đồ gia vị kèm hoặc dữ liệu mock seed chưa cập nhật đơn giá vốn. Nếu số lượng kiểm kê $> 0$, thành tiền tương ứng sẽ bằng `0 VNĐ`.
* **Hướng xử lý:** Kế toán kho rà soát và cho phép điền đè đơn giá vốn thực tế vào Cột K theo hóa đơn mua hàng gần nhất trước khi ký duyệt.

---

## 4. KẾT LUẬN KIỂM TOÁN TẬP TIN EXCEL

1. Cả hai biểu mẫu [OPENING_STOCKTAKE_HV_Q1.xlsx](file:///e:/Hệ%20thống%20quản%20lý%20nhà%20hàng%20và%20đặt%20bàn%20trực%20tuyến/docs/OPENING_STOCKTAKE_HV_Q1.xlsx) và [OPENING_STOCKTAKE_HV_Q3.xlsx](file:///e:/Hệ%20thống%20quản%20lý%20nhà%20hàng%20và%20đặt%20bàn%20trực%20tuyến/docs/OPENING_STOCKTAKE_HV_Q3.xlsx) đã vượt qua toàn bộ các kiểm thử về tính toàn vẹn cấu trúc dữ liệu, công thức, mã code và ràng buộc logic.
2. Không phát hiện bất kỳ công thức nào bị hỏng, mất liên kết hoặc chèn dữ liệu giả mạo.
3. **Trạng thái chính thức:** **TEMPLATE VALIDATED — CHƯA ĐỦ ĐIỀU KIỆN CUTOVER (PENDING PHYSICAL COUNTING SIGN-OFF)**.

# CHECKPOINT 4.2 — GROUP E: CASHIER, POS, PAYMENT, INVOICE & REPORTS
## BÁO CÁO NGHIỆM THU PHÂN HỆ THU NGÂN, THANH TOÁN, HÓA ĐƠN VÀ BÁO CÁO DOANH THU (TC-POS-01 → TC-POS-06)

- **Dự án:** Hệ thống Quản lý Nhà hàng & Đặt bàn Trực tuyến Hương Việt RMS
- **Môi trường:** `restaurant_test_db` | Backend: Port 5000 | Frontend: Port 5173
- **Thời gian nghiệm thu:** 2026-11-28 20:12:46 ICT
- **Tổng số kịch bản:** 6
- **Kết quả:** **6/6 EXECUTED — 6 PASS — 0 FAIL — 0 BLOCKED**

---

### 1. BẢNG TỔNG HỢP KẾT QUẢ KIỂM THỬ NHÓM E

| Test ID | Tên Kịch Bản | Actor / Đối tượng | Kỳ vọng | Thực tế | Trạng thái |
| :--- | :--- | :--- | :--- | :--- | :---: |
| **TC-POS-01** | Session Bill Aggregation | Thu ngân (CASHIER) | Tính toán tạm tính hóa đơn bàn B04: Tổng món, VAT 8%, Phí dịch vụ 5% chuẩn xác | Tổng tiền món = 360.000 đ, VAT 8% = 28.800 đ, Phí DV 5% = 18.000 đ | **PASS** |
| **TC-POS-02** | Promotion & Voucher Application | Thu ngân (CASHIER) | Áp dụng voucher `HVCHAOBAN`: Khấu trừ 50.000 đ vào tổng tiền thanh toán | Khấu trừ chính xác 50.000 đ, tổng tiền giảm còn 356.800 đ | **PASS** |
| **TC-POS-03** | Cash Payment & Idempotency | Thu ngân (CASHIER) | Thanh toán tiền mặt; Cơ chế Idempotency chống trừ tiền 2 lần khi mạng retry | Chỉ ghi nhận duy nhất 1 giao dịch thanh toán trong DB, không bị trùng | **PASS** |
| **TC-POS-04** | Final Invoice & VAT Calculation | Hệ thống CSDL | Lưu hóa đơn chính thức `Invoice` với trạng thái `PAID`, khớp toàn bộ số liệu thuế | Hóa đơn `INV-565888` lưu thành công, trạng thái `PAID`, tiền khớp 100% | **PASS** |
| **TC-POS-05** | Table Release & Cleaning Lifecycle | Thu ngân & Phục vụ | Sau thanh toán: Session `CLOSED`, Bàn sang `CLEANING`, dọn xong về `AVAILABLE` | Vòng đời giải phóng bàn khép kín hoàn tất: `OCCUPIED` → `CLEANING` → `AVAILABLE` | **PASS** |
| **TC-POS-06** | Shift Closure & Daily Revenue Report | Quản lý (MANAGER) | Báo cáo doanh thu tổng hợp phản ánh tức thì các hóa đơn đã thanh toán | Báo cáo `reports/summary` hiển thị doanh thu ngày 28/11 và danh sách Top món | **PASS** |

---

### 2. CHI TIẾT TỪNG KỊCH BẢN VÀ BẰNG CHỨNG THỰC NGHIỆM

#### 2.1. TC-POS-01: Session Bill Aggregation
- **Mục tiêu:** Kiểm tra khả năng tổng hợp tiền món và các loại thuế phí tự động của bàn B04 qua phiên phục vụ.
- **Tài khoản thực hiện:** `thungan@huongviet.com` (Role: `CASHIER`, Branch: `branch-001`).
- **Các bước thực hiện:**
  1. Thu ngân gửi request lấy tạm tính hóa đơn: `GET /api/v1/invoices/calculate/f36dded0-0467-4c88-a100-72e5668b268a`.
  2. Đối chiếu số tiền món từ 3 suất ăn đã phục vụ ở nhóm C.
- **Bằng chứng thu nhận:**
  - HTTP Status: **200 OK**
  - Session ID: `f36dded0-0467-4c88-a100-72e5668b268a` (Bàn B04)
  - Tiền món ăn (Subtotal): `360.000 VNĐ`
  - Thuế VAT (8%): `28.800 VNĐ` (Khớp công thức `Math.round(360000 * 0.08)`)
  - Phí dịch vụ (5%): `18.000 VNĐ` (Khớp công thức `Math.round(360000 * 0.05)`)
  - Tổng số tiền cần thanh toán ban đầu: `406.800 VNĐ`
- **Đánh giá:** **PASS**

---

#### 2.2. TC-POS-02: Promotion & Voucher Application
- **Mục tiêu:** Kiểm tra tích hợp mã giảm giá khuyến mãi (Voucher) vào hóa đơn và tính toán số tiền giảm trừ hợp lệ.
- **Tài khoản thực hiện:** `thungan@huongviet.com` (Role: `CASHIER`).
- **Các bước thực hiện:**
  1. Gửi request tạm tính kèm tham số mã khuyến mãi: `GET /api/v1/invoices/calculate/f36dded0-...?voucherCode=HVCHAOBAN`.
- **Bằng chứng thu nhận:**
  - HTTP Status: **200 OK**
  - Mã voucher áp dụng: `HVCHAOBAN` (Giảm 50.000 VNĐ cho đơn từ 150.000 VNĐ)
  - Số tiền giảm trừ (`discountAmount`): `50.000 VNĐ`
  - Số tiền sau giảm trừ (`finalAmount`): `406.800 - 50.000 = 356.800 VNĐ`
- **Đánh giá:** **PASS**

---

#### 2.3. TC-POS-03: Cash Payment & Idempotency
- **Mục tiêu:** Xác minh nghiệp vụ thu tiền mặt tại quầy và cơ chế đảm bảo tính lũy nghiệm (Idempotency), ngăn ngừa việc trừ tiền hoặc ghi nhận trùng lặp giao dịch.
- **Tài khoản thực hiện:** `thungan@huongviet.com` (Role: `CASHIER`).
- **Các bước thực hiện:**
  1. Gửi request thanh toán lần 1 với khóa `idempotencyKey: "pay-idem-1795871565875"`: `POST /api/v1/invoices/pay`.
  2. Gửi request lặp lại lần 2 với cùng nội dung và khóa `idempotencyKey` để mô phỏng sự cố mạng chập chờn / double click.
  3. Kiểm tra số lượng bản ghi thanh toán `Payment` trong database.
- **Bằng chứng thu nhận:**
  - Lần 1: HTTP **200 OK**, Invoice ID: `14caaf4e-b3f9-4785-94ce-bb7d7f6ba139`.
  - Lần 2: HTTP **200 OK**, trả về cùng Invoice ID `14caaf4e-b3f9-4785-94ce-bb7d7f6ba139`.
  - Số bản ghi `Payment` lưu trong PostgreSQL `restaurant_test_db`: Đúng duy nhất **1 bản ghi**, không phát sinh bản ghi thứ hai.
- **Đánh giá:** **PASS**

---

#### 2.4. TC-POS-04: Final Invoice & VAT Calculation
- **Mục tiêu:** Xác minh tính toàn vẹn của dữ liệu hóa đơn đã lưu trữ trong CSDL và phương thức thanh toán.
- **Các bước thực hiện:**
  1. Truy vấn trực tiếp bản ghi `Invoice` vừa tạo từ database.
- **Bằng chứng thu nhận:**
  - Invoice Number: `INV-565888`
  - Trạng thái hóa đơn: `PAID`
  - Tiền món (`subtotal`): `360.000 VNĐ`
  - Thuế VAT (`taxAmount`): `28.800 VNĐ`
  - Tiền giảm trừ (`discountAmount`): `50.000 VNĐ`
  - Tổng thanh toán cuối cùng (`finalAmount`): `356.800 VNĐ`
  - Phương thức thanh toán: `CASH`
- **Đánh giá:** **PASS**

---

#### 2.5. TC-POS-05: Table Release & Cleaning Lifecycle
- **Mục tiêu:** Kiểm tra vòng đời giải phóng bàn ăn tự động sau khi thanh toán và quy trình dọn dẹp bàn của nhân viên.
- **Các bước thực hiện:**
  1. Kiểm tra trạng thái của `ServiceSession` và bàn B04 ngay sau khi thanh toán.
  2. Nhân viên hoàn tất dọn dẹp và cập nhật trạng thái bàn sang sẵn sàng: `PATCH /api/v1/tables/4dddc2b8-.../status` với body `{"status": "AVAILABLE"}`.
- **Bằng chứng thu nhận:**
  - Trạng thái `ServiceSession`: `CLOSED`
  - Trạng thái bàn ngay sau khi thanh toán: Chuyển tự động sang `CLEANING`
  - Sau khi nhân viên dọn dẹp xong: Bàn chuyển sang `AVAILABLE` sẵn sàng tiếp nhận khách hàng mới.
- **Đánh giá:** **PASS**

---

#### 2.6. TC-POS-06: Shift Closure & Daily Revenue Report
- **Mục tiêu:** Xác minh hệ thống báo cáo tổng hợp doanh thu theo thời gian thực (Real-time Reporting) ghi nhận chính xác các giao dịch vừa phát sinh.
- **Tài khoản thực hiện:** `quanly@huongviet.com` (Role: `MANAGER`).
- **Các bước thực hiện:**
  1. Quản lý gọi API báo cáo tổng hợp: `GET /api/v1/reports/summary`.
- **Bằng chứng thu nhận:**
  - HTTP Status: **200 OK**
  - Dữ liệu doanh thu ngày hôm nay (28/11/2026) được cập nhật: `2.051.800 VNĐ` (tăng tương ứng với các hóa đơn thanh toán).
  - Danh mục món bán chạy (Top Items) hiển thị chính xác các món vừa bán trong đợt test: "Món Rau Xào Test Phế Phẩm", "Món Hải Sản Rang Muối Test Concurrency", "Món Thử Nghiệm Rollback".
- **Đánh giá:** **PASS**

---

### 3. KẾT LUẬN NHÓM E

Toàn bộ 6 kịch bản kiểm thử phân hệ Thu ngân, POS, Thanh toán, Hóa đơn và Báo cáo đều đạt chuẩn chất lượng 100% PASS:
1. Cơ chế tính toán tiền món, VAT 8%, phí phục vụ và áp dụng mã khuyến mãi hoàn toàn chính xác.
2. Cơ chế Idempotency bảo vệ an toàn tuyệt đối trước nguy cơ thanh toán lặp hoặc lỗi mạng.
3. Vòng đời bàn ăn sau thanh toán vận hành mượt mà, chuyển giao trạng thái dọn dẹp chuẩn xác trước khi mở lại cho khách mới.

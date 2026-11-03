# CẨM NANG KIỂM THỬ HỆ THỐNG VÀ BẢO TOÀN TÍNH NHẤT QUÁN
## (Comprehensive Testing Guide & Quality Assurance Verification)

> **Dự án:** Hệ thống quản lý nhà hàng và đặt bàn trực tuyến  
> **Framework kiểm thử:** Vitest 2.1.3 & Supertest 7.0.0  
> **Cơ sở dữ liệu kiểm thử:** PostgreSQL 16.15  
> **Kết quả nghiệm thu gần nhất:** 10/10 Test Suites Passed, 73/73 Tests Passed (100%)  
> **Phiên bản tài liệu:** Giai đoạn 7 — Final Acceptance & Academic Demo Readiness

---

## 1. TỔNG QUAN HẠ TẦNG VÀ CHIẾN LƯỢC KIỂM THỬ

Hệ thống áp dụng mô hình kim tự tháp kiểm thử (Testing Pyramid), kết hợp chặt chẽ giữa:
1. **Kiểm thử đơn vị (Unit Tests):** Thuật toán tính toán tài chính POS (VAT, phí dịch vụ, voucher), thuật toán chuỗi thời gian Holt-Winters (MAE/RMSE), hàm băm chữ ký thanh toán và so sánh timing-safe HMAC.
2. **Kiểm thử tích hợp (Integration Tests trên PostgreSQL 16 thực tế):** Giao dịch cơ sở dữ liệu (Prisma Interactive Transactions), khóa dòng (`SELECT ... FOR UPDATE`), ràng buộc duy nhất (Unique constraints), và toàn vẹn tham chiếu khóa ngoại.
3. **Kiểm thử đồng thời (Concurrency & Race Condition Tests):** Sử dụng `Promise.all` mô phỏng đồng thời 2-5 requests cùng tranh chấp một tài nguyên (ví dụ: cùng đặt một bàn, cùng thanh toán một phiên, cùng yêu cầu hoàn tiền, hoặc webhook gửi lặp lại).
4. **Kiểm thử bảo mật (Security Tests):** Phòng thủ Brute-Force (khóa sau 5 lần sai), chống tấn công IDOR, kiểm soát cách ly chi nhánh và kiểm tra 4 tầng bảo vệ đối soát giao dịch.

---

## 2. CÁC LỆNH THỰC THI KIỂM THỬ (EXECUTION COMMANDS)

### 2.1. Chạy toàn bộ bộ kiểm thử Backend
```bash
# Tại thư mục gốc dự án:
npm run test:server

# Hoặc bên trong thư mục server/:
cd server
npm test
```

### 2.2. Chạy riêng một tệp kiểm thử chuyên biệt
```bash
# Chạy suite kiểm thử đồng thời và bảo mật Phase 6 & 7:
npx vitest run tests/deep_verification_release.test.ts

# Chạy suite kiểm tra phân quyền RBAC & chống IDOR:
npx vitest run tests/rbac.test.ts

# Chạy suite kiểm tra công thức tính hóa đơn POS:
npx vitest run tests/billing.test.ts
```

---

## 3. DANH MỤC 10 TEST SUITES VÀ CHI TIẾT 73 KIỂM THỬ

| STT | Tập tin Test Suite | Số lượng Tests | Trọng tâm kiểm định | Kết quả thực thi |
|:---:|:-------------------|:--------------:|:--------------------|:----------------:|
| 1 | `tests/deep_verification_release.test.ts` | 21 tests | Concurrency PostgreSQL 16, Khóa dòng chống Double Refund, Timing-Safe HMAC, Idempotent Webhook, Reconcile 4 tầng | **21/21 PASS** |
| 2 | `tests/security_consistency.test.ts` | 8 tests | Khóa tài khoản Brute-Force 5 lần, Thanh toán đồng thời cùng phiên, Phiên mồ côi | **8/8 PASS** |
| 3 | `tests/production_readiness.test.ts` | 8 tests | Health check, Readiness probe, Rate limiting, Security headers, Correlation ID | **8/8 PASS** |
| 4 | `tests/rbac.test.ts` | 8 tests | 401 thiếu token, 403 sai quyền, Chống IDOR khách hàng, Cách ly dữ liệu chi nhánh | **8/8 PASS** |
| 5 | `tests/billing.test.ts` | 6 tests | Công thức VAT 8%, Phí 5%, Giảm giá voucher, Trừ tiền cọc, Kiểm tra số tiền nguyên | **6/6 PASS** |
| 6 | `tests/reservations.test.ts` | 5 tests | Chống đặt trùng bàn (Double-booking), Buffer 15 phút, Từ chối giờ quá khứ | **5/5 PASS** |
| 7 | `tests/forecast.test.ts` | 4 tests | Mô hình Holt-Winters, Mùa vụ 7 ngày, Sai số MAE, Sai số RMSE | **4/4 PASS** |
| 8 | `tests/inventory.test.ts` | 5 tests | Khởi tạo nguyên liệu, Cảnh báo tồn tối thiểu, Trừ kho theo BOM | **5/5 PASS** |
| 9 | `tests/orders.test.ts` | 4 tests | Tạo đơn hàng, Snapshot giá món ăn, Chuyển trạng thái bếp KDS | **4/4 PASS** |
| 10 | `tests/tables.test.ts` | 4 tests | Sơ đồ bàn, Chuyển trạng thái bàn (Available -> Occupied -> Cleaning) | **4/4 PASS** |
| **TỔNG CỘNG** | **10 Test Files** | **73 Tests** | **Toàn diện 100% chức năng backend và tính nhất quán DB** | **73/73 PASS (100%)** |

---

## 4. CHI TIẾT CÁC KỊCH BẢN KIỂM THỬ ĐỒNG THỜI & BẢO MẬT ĐẶC TRƯNG

### 4.1. Kiểm thử Concurrency: Chống Đặt trùng Bàn (Double-Booking Prevention)
- **Mã kiểm thử:** `tests/deep_verification_release.test.ts` (Test 2.1)
- **Kịch bản:** Gửi đồng thời 2 HTTP requests đặt cùng một bàn T01 trong cùng khung giờ (19:00 - 21:00).
- **Hành vi hệ thống:** Prisma Interactive Transaction mở giao dịch kiểm tra trùng lặp. Request 1 giành khóa trước và tạo lịch thành công (`CONFIRMED`). Request 2 bị chặn với mã lỗi `409 Conflict` kèm thông điệp `"Bàn ăn đã được đặt trước hoặc đang có khách trong khung giờ này"`.
- **Kết quả:** Chính xác 1 bản ghi `Reservation` được tạo trong cơ sở dữ liệu.

### 4.2. Kiểm thử Concurrency: Khóa dòng Chống Hoàn tiền Trùng (Double-Refund Race Condition)
- **Mã kiểm thử:** `tests/deep_verification_release.test.ts` (Test 2.7)
- **Kịch bản:** Mô phỏng 2 quản lý cùng bấm hoàn tiền cho cùng một hóa đơn thanh toán tại cùng một mili-giây.
- **Hành vi hệ thống:**
  1. Sử dụng truy vấn `SELECT ... FOR UPDATE` trực tiếp trên dòng hóa đơn trong transaction.
  2. Request 1 khóa dòng thành công, kiểm tra trạng thái là `PAID`, cập nhật thành `REFUNDED` và đổi trạng thái giao dịch thanh toán thành `REFUNDED`.
  3. Request 2 giải phóng khóa sau đó, đọc thấy trạng thái đã là `REFUNDED` nên ngay lập tức ném ngoại lệ `BadRequestError: "Hóa đơn này đã được hoàn tiền trước đó"`.
- **Kết quả:** Tiền hoàn chỉ được ghi nhận đúng 1 lần duy nhất, ngăn chặn triệt để thất thoát tài chính.

### 4.3. Kiểm thử Webhook An toàn: Chữ ký HMAC Timing-Safe & So khớp Số tiền Nguyên
- **Mã kiểm thử:** `tests/deep_verification_release.test.ts` (Test 2.8, 2.9)
- **Kịch bản:**
  - Gửi webhook giả mạo có chữ ký sai lệch -> Hệ thống từ chối với mã lỗi `97` (Chữ ký không hợp lệ).
  - Gửi webhook có số tiền sai lệch (ví dụ hóa đơn 113,000 VND nhưng webhook gửi 50,000 VND hoặc 0 VND) -> Hệ thống từ chối với mã lỗi `04` (Sai lệch số tiền).
  - Gửi webhook lặp lại nhiều lần (Duplicate Webhook) -> Hệ thống phát hiện hóa đơn đã ở trạng thái `PAID`, trả về mã thành công `00` mà không cộng tiền hay xuất kho lặp lại.
  - Gửi webhook trễ thứ tự (Out-of-order) khi đơn đã bị `REFUNDED` -> Hệ thống kiên quyết từ chối ghi đè trạng thái.

### 4.4. Kiểm thử Đối soát 4 Tầng (Active Reconciliation Protection)
- **Mã kiểm thử:** `tests/deep_verification_release.test.ts` (Test 2.10)
- **Kịch bản:**
  - Request không có token -> Bị chặn với mã `401 Unauthorized`.
  - Request có token nhưng thiếu quyền `payments.read` (ví dụ tài khoản `WAITER`) -> Bị chặn với mã `403 Forbidden`.
  - Nhân viên chi nhánh A truy cập mã giao dịch của chi nhánh B -> Bị chặn với mã `403 Forbidden` do vi phạm cách ly chi nhánh.
  - Quản lý chi nhánh hợp lệ -> Truy vấn đối soát thành công và khớp dữ liệu với Cổng thanh toán.

---

## 5. HƯỚNG DẪN TÁI HIỆN VÀ ĐÁNH GIÁ KẾT QUẢ KIỂM THỬ

Để nghiệm thu độc lập kết quả kiểm thử trên bất kỳ máy trạm nào:
1. Đảm bảo cấu hình biến môi trường `DATABASE_URL` kết nối tới PostgreSQL đang hoạt động.
2. Thực thi lệnh:
   ```bash
   npm run test:server
   ```
3. Quan sát màn hình hiển thị:
   ```
   Test Files  10 passed (10)
        Tests  73 passed (73)
     Duration  ~4.5s
   ```
4. Kiểm tra mã thoát (`exit code`):
   ```powershell
   echo $LASTEXITCODE # Kỳ vọng trả về 0
   ```

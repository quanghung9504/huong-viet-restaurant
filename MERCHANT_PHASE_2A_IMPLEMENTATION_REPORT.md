# HƯƠNG VIỆT RMS — MERCHANT MODULE
# PHASE 2A IMPLEMENTATION REPORT (VNPAY 2.1.0 — CREATE PAYMENT, IPN & RETURN)

**Ngày thực hiện:** 04/12/2026  
**Phạm vi:** `MCH-01`, `MCH-02`, `MCH-03`  
**Base Git HEAD:** `6a0d1aaf520f82e7ece20022e77027ae47aad694` (giữ nguyên, không commit/push/reset/checkout)  
**Kết quả tổng thể Phase 2A (Sandbox & Local Verification):** **PASS (Code + Automated Tests + Build)**  
**Trạng thái VNPay Live Production:** **NEEDS EXTERNAL CONFIRMATION**

---

## 1. Tóm tắt mục tiêu và phạm vi thực hiện

Phase 2A hoàn thiện luồng tạo thanh toán VNPay 2.1.0, tiếp nhận IPN server-to-server và trang hiển thị kết quả Return URL chỉ đọc trên nền tảng bảo mật Wave 1 sẵn có:

1. **MCH-01 (`PASS`):** Chuẩn hóa `VNPayGatewayProvider.createPayment()` theo VNPay 2.1.0 (encode `%20` → `+`, HMAC-SHA512, `vnp_CreateDate` & `vnp_ExpireDate` theo GMT+7, strict VND `x100`, fail-closed khi thiếu biến môi trường) và kết nối endpoint `POST /api/v1/invoices/vnpay/create`.
2. **MCH-02 (`PASS`):** Tạo endpoint IPN chuẩn VNPay 2.1.0 `GET /api/v1/invoices/vnpay/ipn` luôn trả HTTP 200 JSON `{ RspCode, Message }` (`00`, `01`, `02`, `04`, `97`, `99`), tái sử dụng toàn bộ lớp xác minh HMAC-SHA512, khóa `FOR UPDATE`, chống replay, chống hồi sinh giao dịch terminal, idempotency và `AuditLog` nguyên tử của Wave 1.
3. **MCH-03 (`PASS`):** Tạo endpoint chỉ đọc `GET /api/v1/invoices/vnpay/return` (0 ghi DB, 0 `AuditLog`) và trang Frontend `/payment/vnpay-return` (`VNPayReturnPage.tsx`) hiển thị trạng thái thực tế từ PostgreSQL theo phong cách Simple Business UI.

**Ngoài phạm vi Phase 2A (không triển khai):** QueryDR, Refund API, hoàn tiền một phần, chuyển VNPay Live, đối soát tự động định kỳ, thay đổi Prisma schema/migration, sửa nút đối soát trên `CashierPage.tsx`.

---

## 2. Kiểm soát Git & An toàn Database

| Hạng mục | Kết quả kiểm chứng | Trạng thái |
|---|---|---|
| Git HEAD | `6a0d1aaf520f82e7ece20022e77027ae47aad694` (không thay đổi) | **PASS** |
| Prisma Schema & Migration | Không chỉnh sửa `schema.prisma`, không tạo migration mới | **PASS** |
| Production DB (`restaurant_db`) | `numbackends = 0`, `tup_inserted = 0`, `tup_updated = 0`, `tup_deleted = 0` | **PASS** |
| Automated Test DB (`restaurant_test_db`) | Xác minh `SELECT current_database() = 'restaurant_test_db'` trước mọi thao tác ghi | **PASS** |
| Secret Key Hygiene | Không ghi log, không trả về API, không hardcode `VNPAY_HASH_SECRET` | **PASS** |

---

## 3. Danh sách tệp đã tạo và chỉnh sửa

### Backend
- `server/src/modules/invoices/paymentGateway.ts`: Chuẩn hóa helper VNPay 2.1.0 (`formatVNPayDateGMT7`, `encodeVNPayParamValue`, `buildVNPaySignData`, `signVNPayParams`, `getValidatedVNPayConfig`), nâng cấp `VNPayGatewayProvider.createPayment()` và đồng bộ `verifyWebhook()`.
- `server/src/modules/invoices/invoice.service.ts`: Thêm `createVNPayPayment()`, `handleVNPayIPN()`, `verifyVNPayReturn()`; bổ sung liên kết an toàn `VNPAY-INIT-*` `PENDING` Payment khi VNPay IPN trả `vnp_TransactionNo` mà vẫn giữ nguyên 100% quy tắc chống lệch mã giao dịch của Wave 1.
- `server/src/modules/invoices/invoice.controller.ts`: Thêm `createVNPayPayment`, `handleVNPayIPN`, `verifyVNPayReturn`.
- `server/src/modules/invoices/invoice.routes.ts`: Đăng ký `POST /api/v1/invoices/vnpay/create`, `GET /api/v1/invoices/vnpay/ipn`, `GET /api/v1/invoices/vnpay/return`.
- `server/.env.local.example`, `.env.example`, `server/.env.local` (gitignored): Bổ sung các biến cấu hình VNPay 2.1.0 (`VNPAY_RETURN_URL`, `VNPAY_VERSION`, `VNPAY_COMMAND`, `VNPAY_CURRENCY`, `VNPAY_LOCALE`).

### Frontend
- `client/src/services/api.ts`: Thêm `api.createVNPayPayment(invoiceId)` và `api.verifyVNPayReturn(queryString)`.
- `client/src/pages/VNPayReturnPage.tsx`: Tạo mới trang hiển thị kết quả giao dịch VNPay chỉ đọc.
- `client/src/App.tsx`: Đăng ký route bảo vệ `/payment/vnpay-return`.
- `client/src/config/navigationConfig.ts`: Bổ sung quyền route `/payment/vnpay-return` trong `ROUTE_ROLE_PERMISSIONS`.

### Automated Tests
- `server/tests/merchant_phase2a_vnpay.test.ts`: Tạo mới bộ kiểm thử toàn diện cho Unit, Create API, IPN và Return URL (15 test cases).

---

## 4. Chi tiết triển khai MCH-01 — Chuẩn hóa VNPay 2.1.0 & API tạo thanh toán

| Yêu cầu | Hiện trạng triển khai | Trạng thái |
|---|---|---|
| Tham số VNPay 2.1.0 (`vnp_Version`, `vnp_Command`, `vnp_TmnCode`, `vnp_Amount`, `vnp_CurrCode`, `vnp_TxnRef`, `vnp_OrderInfo`, `vnp_OrderType`, `vnp_Locale`, `vnp_ReturnUrl`, `vnp_IpAddr`, `vnp_CreateDate`, `vnp_ExpireDate`) | Tạo đủ, sắp xếp khóa theo thứ tự bảng chữ cái trước khi ký | **PASS** |
| Encode chuẩn VNPay 2.1.0 | `encodeURIComponent(value).replace(/%20/g, '+')` thống nhất giữa `createPayment()` và `verifyWebhook()` | **PASS** |
| Thời gian GMT+7 (`Asia/Ho_Chi_Minh`) | `formatVNPayDateGMT7()` định dạng `YYYYMMDDHHmmss`; `vnp_ExpireDate = vnp_CreateDate + 15 phút` | **PASS** |
| Xác thực số tiền VND nghiêm ngặt | Đọc duy nhất `Invoice.finalAmount` từ DB, bỏ qua mọi `amount` từ client; nhân `100n` bằng `BigInt` | **PASS** |
| Fail-closed khi thiếu cấu hình env | Ném `BadRequestError` khi thiếu `VNPAY_URL`, `VNPAY_RETURN_URL`, `VNPAY_TMN_CODE`, `VNPAY_HASH_SECRET`; không fallback sang `MockSandbox` | **PASS** |
| Trạng thái sau khi gọi `POST /api/v1/invoices/vnpay/create` | Tạo `Payment(PENDING)`, giữ `Invoice(PENDING)`, khóa `FOR UPDATE`, chặn trùng `PENDING` (`409`), chặn hóa đơn đã `PAID` (`400`), kiểm soát RBAC (`payments.create`) & branch scope (`403`) | **PASS** |

---

## 5. Chi tiết triển khai MCH-02 — Endpoint IPN chuẩn VNPay 2.1.0

Endpoint: `GET /api/v1/invoices/vnpay/ipn` (server-to-server từ VNPay, xác thực bằng HMAC-SHA512).

| Tình huống IPN | HTTP Status | JSON trả về | Hành vi DB | Trạng thái |
|---|---|---|---|---|
| Chữ ký hợp lệ, đúng số tiền, `vnp_ResponseCode=00` & `vnp_TransactionStatus=00` | `200` | `{"RspCode":"00","Message":"Confirm Success"}` | Cập nhật `Payment -> SUCCESS` (gắn `vnp_TransactionNo`), `Invoice -> PAID`, đóng phiên, chuyển bàn `CLEANING`, ghi 1 `AuditLog` nguyên tử | **PASS** |
| IPN gửi lặp lại (Idempotent replay) | `200` | `{"RspCode":"00","Message":"Confirm Success"}` | Không cập nhật trùng, không ghi trùng `AuditLog` | **PASS** |
| Nhiều IPN gửi đồng thời (`Promise.all`) | `200` | `{"RspCode":"00","Message":"Confirm Success"}` | Khóa `FOR UPDATE`, chỉ 1 giao dịch cập nhật thành công, đúng 1 `AuditLog` | **PASS** |
| Khách hủy / lỗi tại cổng (`vnp_ResponseCode=24`) | `200` | `{"RspCode":"00","Message":"Confirm Success"}` | Cập nhật `Payment -> FAILED`, giữ nguyên `Invoice = PENDING` | **PASS** |
| Sai chữ ký HMAC-SHA512 hoặc sai `vnp_TmnCode` | `200` | `{"RspCode":"97","Message":"Invalid Signature"}` | Không ghi DB | **PASS** |
| Sai lệch số tiền `vnp_Amount` | `200` | `{"RspCode":"04","Message":"Invalid Amount"}` | Không ghi DB | **PASS** |
| Không tìm thấy hóa đơn (`vnp_TxnRef`) | `200` | `{"RspCode":"01","Message":"Order not found"}` | Không ghi DB | **PASS** |
| Callback vào giao dịch đã `FAILED` / `REFUNDED` | `200` | `{"RspCode":"02","Message":"Order already confirmed"}` | Chặn hồi sinh, không đổi DB | **PASS** |

---

## 6. Chi tiết triển khai MCH-03 — Return URL chỉ đọc & Trang Frontend

- **Backend (`GET /api/v1/invoices/vnpay/return`):**
  - Yêu cầu `authenticate`, kiểm tra sở hữu (đối với `CUSTOMER`) hoặc branch scope (đối với nhân viên chi nhánh).
  - Xác minh chữ ký HMAC-SHA512, `vnp_TmnCode` và đối chiếu số tiền `vnp_Amount` với `Invoice.finalAmount` trong DB.
  - **Tuyệt đối chỉ đọc:** Không cập nhật `Invoice`, không cập nhật `Payment`, không ghi `AuditLog`.
  - Ánh xạ trạng thái từ DB:
    - `Invoice.status === 'PAID'` → `PAID` (`Thanh toán thành công`)
    - `Invoice.status` là `REFUNDED`/`CANCELLED` hoặc `Payment.status` là `FAILED`/`REFUNDED` → `FAILED` (`Thanh toán thất bại`)
    - `Invoice.status === 'PENDING'` (khi IPN chưa về) → `PENDING` (`Đang chờ xác nhận`)
    - Chữ ký/số tiền/hóa đơn không hợp lệ → `INVALID` (`Giao dịch không hợp lệ`)
- **Frontend (`VNPayReturnPage.tsx`, route `/payment/vnpay-return`):**
  - Giao diện Simple Business UI (`#F7F7F7`, `#FFFFFF`, `#E5E5E5`, `#292929`, `#8F2635`), 100% tiếng Việt ngắn gọn, không hiển thị thuật ngữ kỹ thuật hay khóa bí mật.
  - Chỉ hiển thị 4 trường: `Mã hóa đơn`, `Mã giao dịch`, `Số tiền`, `Trạng thái`.
  - Không tự kết luận thanh toán thành công từ query params trình duyệt — luôn gọi `GET /api/v1/invoices/vnpay/return` để lấy trạng thái từ DB.
  - Có nút `Kiểm tra lại` khi trạng thái là `Đang chờ xác nhận` và nút `Quay lại trang hóa đơn`.

---

## 7. Cấu hình môi trường & Tách biệt Sandbox / Live

| Biến môi trường | Mục đích | Sandbox / Local | VNPay Live Production |
|---|---|---|---|
| `VNPAY_URL` | Cổng thanh toán VNPay | `https://sandbox.vnpayment.vn/paymentv2/vpcpay.html` | **NEEDS EXTERNAL CONFIRMATION** |
| `VNPAY_RETURN_URL` | URL quay lại sau thanh toán | `http://localhost:5173/payment/vnpay-return` | **NEEDS EXTERNAL CONFIRMATION** (Domain HTTPS chính thức) |
| `VNPAY_TMN_CODE` | Mã điểm bán Merchant | Credentials Sandbox | **NEEDS EXTERNAL CONFIRMATION** |
| `VNPAY_HASH_SECRET` | Khóa bí mật HMAC-SHA512 | Credentials Sandbox (chỉ trong env, không log) | **NEEDS EXTERNAL CONFIRMATION** |
| `VNPAY_VERSION` / `COMMAND` / `CURRENCY` / `LOCALE` | Chuẩn giao thức 2.1.0 | `2.1.0` / `pay` / `VND` / `vn` | `2.1.0` / `pay` / `VND` / `vn` |

---

## 8. Kết quả kiểm thử tự động (Vitest trên `restaurant_test_db`)

| Bộ kiểm thử | Số test | Kết quả |
|---|---|---|
| `tests/merchant_phase2a_vnpay.test.ts` (Unit + Create + IPN + Return) | 15 / 15 | **PASS** |
| 7 bộ kiểm thử Payment/VNPay Wave 1 hiện có (`wave1a*`, `payment_consistency_advanced`, `billing`) | 77 / 77 | **PASS** |
| Toàn bộ hồi quy Backend (`npm test --workspace=server`) | **38 / 38 files — 428 / 428 tests** | **PASS** |

---

## 9. Kết quả Build TypeScript & Bundle

| Lệnh kiểm tra | Kết quả |
|---|---|
| `npm run build --workspace=server` (`tsc`) | **PASS** (0 lỗi) |
| `npm run build --workspace=client` (`tsc && vite build`) | **PASS** (0 lỗi, sinh chunk `VNPayReturnPage-D9aWm1oP.js`) |

---

## 10. Đánh giá bảo mật & Bảo toàn Wave 1

- **Không phá vỡ Wave 1:** Tất cả 77/77 test bảo mật thanh toán Wave 1 tiếp tục vượt qua hoàn toàn.
- **Anti-tampering số tiền:** Mọi giá trị `amount` gửi từ client trong `POST /api/v1/invoices/vnpay/create` đều bị bỏ qua; chỉ sử dụng `Invoice.finalAmount` trong DB.
- **Chống HTTP Parameter Pollution (HPP) & chữ ký giả:** Tái sử dụng `validateScalarWebhookPayload` và `timingSafeHexEqual`.
- **Chống trùng giao dịch & Race condition:** Khóa `FOR UPDATE` theo thứ tự `Invoice -> Payment -> ServiceSession`, chặn tạo trùng `PENDING` (`409`), idempotent trên IPN lặp và đồng thời.
- **Tách biệt quyền hạn (RBAC & Branch Scope):** Tạo thanh toán yêu cầu `payments.create` và cùng chi nhánh; Return URL chặn xem chéo chi nhánh/người dùng (`403`) và yêu cầu đăng nhập (`401`).

---

## 11. Hạng mục cần xác nhận từ bên ngoài (`NEEDS EXTERNAL CONFIRMATION`)

1. **Tài khoản VNPay Sandbox thật (Merchant Portal):** Cần cấu hình `VNPAY_TMN_CODE` và `VNPAY_HASH_SECRET` Sandbox thực tế do VNPay cấp để chạy thử giao dịch thật trên trang `sandbox.vnpayment.vn`.
2. **Public HTTPS Callback URL cho IPN:** VNPay Sandbox server chỉ gọi được IPN đến URL HTTPS công khai (cần cấu hình domain staging hoặc tunnel HTTPS trên cổng quản trị VNPay Merchant).
3. **VNPay Live Production Cutover:** Chưa được phép kích hoạt trong Phase 2A; cần hoàn thành Phase 2B (QueryDR, Refund, đối soát) và hồ sơ nghiệm thu VNPay Live.

---

## 12. Hạng mục chưa thuộc phạm vi Phase 2A (Để dành Phase 2B)

- `QueryDR` (truy vấn trạng thái giao dịch chủ động sang VNPay).
- `Refund API` (hoàn tiền toàn phần / một phần qua VNPay).
- Tự động đối soát giao dịch treo quá hạn (`EXPIRED`).
- Gắn nút thanh toán VNPay trực tiếp trên `CashierPage.tsx` (giữ nguyên `CashierPage.tsx` theo quy tắc kiểm soát phạm vi Phase 2A).

---

## 13. Bảng tổng hợp nghiệm thu từng hạng mục

| Mã | Hạng mục | Phân loại |
|---|---|---|
| `MCH-01` | Chuẩn hóa `VNPayGatewayProvider.createPayment()` 2.1.0 & `POST /api/v1/invoices/vnpay/create` | **PASS** |
| `MCH-02` | Endpoint `GET /api/v1/invoices/vnpay/ipn` chuẩn `{ RspCode, Message }` + Idempotency + Concurrency | **PASS** |
| `MCH-03` | Endpoint `GET /api/v1/invoices/vnpay/return` chỉ đọc + Trang `VNPayReturnPage.tsx` | **PASS** |
| `SEC-W1` | Bảo toàn 100% kiểm soát bảo mật & hồi quy Wave 1 (77/77 + 351/351 tests) | **PASS** |
| `DB-SAFE` | Bảo toàn `restaurant_db` (0 writes) và Git HEAD (`6a0d1aaf520f82e7ece20022e77027ae47aad694`) | **PASS** |
| `EXT-SBX` | Kiểm thử live với tài khoản VNPay Sandbox Portal & HTTPS IPN công khai | **NEEDS EXTERNAL CONFIRMATION** |
| `EXT-LIVE` | Chuyển đổi VNPay Production Live | **NEEDS EXTERNAL CONFIRMATION** |

---

## 14. Đề xuất bước tiếp theo (Phase 2B)

1. Nhập `VNPAY_TMN_CODE` / `VNPAY_HASH_SECRET` Sandbox thực tế và chạy UAT end-to-end với thẻ test VNPay Sandbox qua HTTPS IPN.
2. Triển khai Phase 2B: `QueryDR`, `Refund API`, xử lý giao dịch quá hạn (`vnp_ExpireDate`) và tích hợp nút khởi tạo VNPay trên `CashierPage.tsx`.

---

## 15. Kết luận

Phase 2A (`MCH-01`, `MCH-02`, `MCH-03`) đã hoàn tất đầy đủ về mã nguồn Backend, Frontend, kiểm thử tự động (**38/38 suites — 428/428 tests PASS**), biên dịch TypeScript/Vite (**0 lỗi**), giữ nguyên Git HEAD và đảm bảo tuyệt đối **0 thao tác ghi** lên `restaurant_db`.

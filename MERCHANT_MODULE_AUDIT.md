# HƯƠNG VIỆT RMS — MERCHANT MODULE
## PHASE 1: PAYMENT GATEWAY READ-ONLY AUDIT

**Ngày kiểm toán:** 2026-12-04  
**Chế độ thực hiện:** STRICT READ-ONLY AUDIT (0 dòng code bị chỉnh sửa, 0 ghi vào `restaurant_db` Production, 0 thay đổi Git HEAD)  
**Git HEAD:** `6a0d1aaf520f82e7ece20022e77027ae47aad694`  
**Database kiểm thử Payment tests:** `restaurant_test_db` (`VITEST DB ISOLATION GUARD` đã xác minh)

---

## 1. Kiến trúc hiện tại

Hệ thống thanh toán hiện đặt trong module `server/src/modules/invoices/` theo mô hình Adapter (`PaymentGatewayProvider`):

```text
Client (CashierPage.tsx / api.ts)
  ├── POST /api/v1/invoices/pay                      (Thu ngân thanh toán POS trực tiếp)
  ├── POST /api/v1/invoices/:id/refund               (Quản lý hoàn tiền nội bộ DB + AuditLog)
  ├── POST /api/v1/invoices/reconcile/:transactionCode (Đối soát chủ động — mutating, payments.reconcile)
  ├── GET  /api/v1/invoices/reconcile/:transactionCode (Tra cứu trạng thái — read-only, payments.read)
  └── POST /api/v1/invoices/webhook/:gateway         (Server-to-Server Webhook: VNPAY / SANDBOX)
        └──► invoice.controller.ts
              └──► invoice.service.ts (FOR UPDATE row lock + Prisma transaction + AuditLog)
                    └──► paymentGateway.ts
                          ├── VNPayGatewayProvider (HMAC-SHA512 verifyWebhook; createPayment; queryTransaction placeholder)
                          └── MockSandboxGatewayProvider (HMAC-SHA256 — chỉ dev/test, fail-closed ở Production/Staging)
```

---

## 2. Danh sách file liên quan

| Khu vực | Đường dẫn | Vai trò |
|---|---|---|
| Backend Gateway | [paymentGateway.ts](file:///e:/Hệ thống quản lý nhà hàng và đặt bàn trực tuyến/server/src/modules/invoices/paymentGateway.ts) | `VNPayGatewayProvider`, `MockSandboxGatewayProvider`, HMAC-SHA512/SHA256, `parseStrictVNPayAmountToVND`, fail-closed guard |
| Backend Service | [invoice.service.ts](file:///e:/Hệ thống quản lý nhà hàng và đặt bàn trực tuyến/server/src/modules/invoices/invoice.service.ts) | `calculateBill`, `processPayment`, `processGatewayWebhook`, `reconcilePayment`, `getPaymentStatus`, `refundInvoice` |
| Backend Controller | [invoice.controller.ts](file:///e:/Hệ thống quản lý nhà hàng và đặt bàn trực tuyến/server/src/modules/invoices/invoice.controller.ts) | Tách nguồn chữ ký (`vnp_SecureHash` vs `x-signature`), branch-scoped auth |
| Backend Routes | [invoice.routes.ts](file:///e:/Hệ thống quản lý nhà hàng và đặt bàn trực tuyến/server/src/modules/invoices/invoice.routes.ts) | Phân quyền `payments.create`, `payments.refund`, `payments.reconcile`, `payments.read` |
| Database Schema | [schema.prisma](file:///e:/Hệ thống quản lý nhà hàng và đặt bàn trực tuyến/server/prisma/schema.prisma) | Models `Invoice`, `Payment`, `VoucherUsage`, `AuditLog`; Enums `InvoiceStatus`, `PaymentMethod`, `PaymentStatus` |
| Frontend | [CashierPage.tsx](file:///e:/Hệ thống quản lý nhà hàng và đặt bàn trực tuyến/client/src/pages/CashierPage.tsx), [api.ts](file:///e:/Hệ thống quản lý nhà hàng và đặt bàn trực tuyến/client/src/services/api.ts) | Thanh toán POS, lịch sử hóa đơn, modal hoàn tiền (chưa có VNPay redirect / Return URL / Reconcile UI) |
| Test Suites | `billing.test.ts`, `payment_consistency_advanced.test.ts`, `wave1a_*.test.ts` (7 files) | 77 tests kiểm chứng bảo mật, concurrency, idempotency, HMAC, branch scope |

---

## 3. Các chức năng đã hoàn thành (Wave 1A–1A.2D)

| Chức năng | Phân loại | Bằng chứng |
|---|---|---|
| Xác minh chữ ký VNPay HMAC-SHA512 (`timingSafeEqual`) | **`PASS`** | `paymentGateway.ts:452-540`, `wave1a2b_payment_consistency.test.ts` |
| Chặn HPP array & nested object trong webhook (`B-1`) | **`PASS`** | `validateScalarWebhookPayload` (`paymentGateway.ts:92-111`) |
| Kiểm tra nghiêm ngặt `vnp_Amount` (nguyên dương, chia hết 100, không `Math.round`, `B-2`) | **`PASS`** | `parseStrictVNPayAmountToVND` (`paymentGateway.ts:214-258`) |
| Bắt buộc `VNPAY_TMN_CODE`, `VNPAY_HASH_SECRET`, khớp `vnp_TmnCode`, `vnp_ResponseCode === '00'` & `vnp_TransactionStatus === '00'` (`B-3`) | **`PASS`** | `paymentGateway.ts:470-530` |
| Tách nguồn chữ ký VNPay (`vnp_SecureHash`) và Sandbox (`x-signature`) (`B-4`) | **`PASS`** | `invoice.controller.ts:81-91` |
| Chặn Mock/Sandbox fail-closed trên Production/Staging/Unknown (`A-1`, `A-2`) | **`PASS`** | `isMockSandboxAllowed()`, `getValidatedSandboxWebhookSecret()` |
| Chống callback trùng lặp, cạnh tranh `P2002`, hồi sinh `FAILED`/`REFUNDED` (`C-1`..`C-4`) | **`PASS`** | `invoice.service.ts` `FOR UPDATE` + transaction |
| Tách `POST /reconcile` (mutating) vs `GET /reconcile` (read-only) + Branch Scope fail-closed (`E-1`..`E-4`) | **`PASS`** | `invoice.routes.ts:37-50`, `wave1a2a_payment_hardening.test.ts` |
| AuditLog nguyên tử trong transaction + bảo toàn Order/KDS + Realtime sau commit (`D-1`..`D-3`) | **`PASS`** | `wave1a2d_audit_realtime.test.ts` |
| Không tin tưởng số tiền từ Frontend (luôn tính lại từ `ServiceSession`/`OrderItem` trong DB) | **`PASS`** | `invoice.service.ts` `calculateBill` & `processPayment` |

---

## 4. Các chức năng chưa có hoặc mới làm một phần

| Mã | Chức năng | Phân loại | Chi tiết hiện trạng |
|---|---|---|---|
| `MCH-01` | Khởi tạo giao dịch VNPay (`createPayment` → `paymentUrl`) gắn vào API/POS | **`PARTIALLY IMPLEMENTED`** | `VNPayGatewayProvider.createPayment()` đã viết tại `paymentGateway.ts:411-450` nhưng **chưa được gọi từ `invoice.service.ts` hay bất kỳ route nào**. |
| `MCH-02` | Official VNPay IPN `GET` endpoint & chuẩn phản hồi `{ RspCode, Message }` | **`NOT IMPLEMENTED`** | Hiện chỉ có `POST /api/v1/invoices/webhook/:gateway` (đọc `req.body`); chuẩn VNPay 2.1.0 gọi `GET` kèm query string và yêu cầu trả HTTP `200` JSON `{ RspCode: "00"|"01"|"02"|"04"|"97"|"99", Message }`. |
| `MCH-03` | VNPay Browser Return URL endpoint (`GET /vnpay/return`) & trang kết quả FE | **`NOT IMPLEMENTED`** | Chưa có endpoint xác minh Return URL read-only và chưa có màn hình hiển thị kết quả giao dịch cho khách/thu ngân sau khi VNPay redirect về. |
| `MCH-04` | VNPay QueryDR API (Truy vấn giao dịch thật từ VNPay) | **`NOT IMPLEMENTED`** | `queryTransaction()` đang trả `{ status: 'UNSUPPORTED', verified: false }` (fail-closed đúng chuẩn, chưa gọi HTTP POST tới `VNPAY_API_URL` `vnp_Command: 'querydr'`). |
| `MCH-05` | VNPay Refund API (Hoàn tiền qua cổng VNPay — toàn phần & một phần) | **`NOT IMPLEMENTED`** | `refundInvoice()` hiện chỉ hoàn tiền trên DB nội bộ + ghi `AuditLog`, chưa gửi lệnh `vnp_Command: 'refund'` tới VNPay và chưa hỗ trợ hoàn tiền một phần (`PARTIALLY_REFUNDED`). |
| `MCH-06` | Quản lý trạng thái giao dịch đầy đủ (`PROCESSING`, `CANCELLED`, `EXPIRED`, `PARTIALLY_REFUNDED`) | **`PARTIALLY IMPLEMENTED`** | `PaymentStatus` hiện có 4 trạng thái (`PENDING`, `SUCCESS`, `FAILED`, `REFUNDED`); chưa có cơ chế tự động hết hạn (`vnp_ExpireDate` / `EXPIRED`) và hoàn tiền một phần. |
| `MCH-07` | Giao diện Frontend Thanh toán VNPay & Đối soát | **`NOT IMPLEMENTED`** | `CashierPage.tsx` chưa có nút mở cổng VNPay (`paymentUrl`), chưa hiển thị trạng thái chờ thanh toán VNPay và chưa có nút Đối soát (Reconcile/QueryDR). |
| `MCH-08` | Thông số Merchant Live chính thức từ VNPay | **`NEEDS EXTERNAL CONFIRMATION`** | Chưa có `VNPAY_TMN_CODE` & `VNPAY_HASH_SECRET` Live, chưa đăng ký IPN URL public HTTPS & whitelist IP với VNPay. |

---

## 5. Lỗi bảo mật

- **Bảo mật cốt lõi Wave 1A–1A.2D:** **0 lỗi nghiêm trọng còn tồn tại** (toàn bộ 17 mục A-1..E-4 đã pass 77/77 test).
- **Điểm cần lưu ý khi triển khai Phase 2 (`PARTIALLY IMPLEMENTED`):**
  1. `paymentGateway.ts:444` đang hardcode URL Sandbox `https://sandbox.vnpayment.vn/paymentv2/vpcpay.html` thay vì đọc `process.env.VNPAY_URL` và validate whitelist domain (`sandbox.vnpayment.vn` / `pay.vnpay.vn`).
  2. `paymentGateway.ts:435` đang fallback `vnp_ReturnUrl` về `http://localhost:5173/cashier` thay vì bắt buộc `process.env.VNPAY_RETURN_URL` trong Production.
  3. Không ghi log `VNPAY_HASH_SECRET` hay `SANDBOX_WEBHOOK_SECRET` ở bất kỳ file nào (`PASS` — đã xác minh).

---

## 6. Lỗi nghiệp vụ & Sai lệch đặc tả VNPay 2.1.0 (`DEF-POS-03`)

1. **Sai múi giờ `vnp_CreateDate` (`paymentGateway.ts:429`):** Hiện dùng `new Date().toISOString()` (**UTC**) trong khi đặc tả VNPay 2.1.0 bắt buộc **`GMT+7` (`Asia/Ho_Chi_Minh`)** định dạng `YYYYMMDDHHmmss` (lệch 7 tiếng có thể bị VNPay từ chối giao dịch do hết hạn/sai giờ).
2. **Thiếu `vnp_ExpireDate`:** Đặc tả VNPay 2.1.0 khuyến nghị gửi `vnp_ExpireDate` (`+15 phút` GMT+7) để kiểm soát timeout phiên thanh toán.
3. **Sai quy tắc URL-encoding cho dấu cách (`paymentGateway.ts:440` & `504`):** `encodeURIComponent()` mã hóa khoảng trắng thành `%20`, trong khi đặc tả VNPay 2.1.0 chuẩn Node.js yêu cầu thay `%20` bằng `+` (`encodeURIComponent(val).replace(/%20/g, '+')`) khi tạo `signData` cho `orderInfo` có khoảng trắng!
4. **Tính nhất quán luồng `processPayment` với `VNPAY`:** Hiện tại `POST /invoices/pay` với `paymentMethod: 'VNPAY'` đánh dấu hóa đơn `PAID` ngay lập tức mà chưa tạo `Invoice(PENDING)` + `Payment(PENDING)` chờ IPN xác nhận.

---

## 7. Tình trạng Sandbox

- **Local Mock/Sandbox (`MockSandboxGatewayProvider`):** **`PASS`** (hoạt động đầy đủ trong `dev`/`test` với `SANDBOX_WEBHOOK_SECRET`, fail-closed tuyệt đối khi ra ngoài `dev`/`test`).
- **VNPay Official Sandbox (`sandbox.vnpayment.vn`):** **`PARTIALLY IMPLEMENTED`** — Cần sửa 3 lỗi đặc tả (`GMT+7 vnp_CreateDate`, `%20 -> +`, đọc `VNPAY_URL`/`VNPAY_RETURN_URL`), nối API tạo link thanh toán, thêm `GET /vnpay/ipn` + `GET /vnpay/return`, và nạp bộ key Sandbox chính thức từ cổng developer VNPay để test end-to-end.

---

## 8. Tình trạng Live

- **Trạng thái:** **`NEEDS EXTERNAL CONFIRMATION`** (Chưa kích hoạt).
- **Các biến môi trường cần phân tách rõ Sandbox vs Live (KHÔNG hiển thị giá trị bí mật):**
  - `VNPAY_TMN_CODE` (Terminal Code do VNPay cấp)
  - `VNPAY_HASH_SECRET` (Secret Key ký HMAC-SHA512)
  - `VNPAY_URL` (Sandbox: `https://sandbox.vnpayment.vn/paymentv2/vpcpay.html` | Live: `https://pay.vnpay.vn/vpcpay.html`)
  - `VNPAY_API_URL` (Sandbox: `https://sandbox.vnpayment.vn/merchant_webapi/api/transaction` | Live: `https://merchant.vnpayment.vn/merchant_webapi/api/transaction`)
  - `VNPAY_RETURN_URL` (HTTPS domain Frontend)
  - `VNPAY_IPN_URL` (HTTPS public API cho VNPay gọi về)

---

## 9. Database & Migration

- **Prisma Schema (`server/prisma/schema.prisma`):**
  - `Invoice`: `id`, `sessionId` (`@unique`), `invoiceNumber` (`@unique`), `finalAmount (Decimal)`, `status (InvoiceStatus)`, `paymentMethod (PaymentMethod)`.
  - `Payment`: `id`, `invoiceId`, `transactionCode` (`@unique`), `amount (Decimal)`, `paymentMethod`, `status (PaymentStatus)`, `idempotencyKey` (`@unique`), `gatewayResponse (Json)`.
- **Đánh giá:** Đủ dùng ngay cho luồng **VNPay Sandbox Payment + IPN + Return + QueryDR + Full Refund** mà **KHÔNG cần sửa Prisma schema hay chạy migration** (có thể lưu `vnp_TransactionDate`, `vnp_PayDate`, `expireAt`, `refundRef` trong `Payment.gatewayResponse` Json). Chỉ cần migration nếu nghiệp vụ tương lai yêu cầu **hoàn tiền nhiều đợt một phần (`PARTIALLY_REFUNDED`)** hoặc bảng `PaymentRefund` riêng.

---

## 10. Kết quả kiểm thử hiện có (`restaurant_test_db`)

Đã chạy toàn bộ **7 bộ test Payment & VNPay** trên `restaurant_test_db` (0 ghi vào `restaurant_db`):

| Suite | Số test | Kết quả |
|---|---:|---|
| `tests/billing.test.ts` | 5 | **5/5 PASS** |
| `tests/payment_consistency_advanced.test.ts` | 10 | **10/10 PASS** |
| `tests/wave1a_payment_security.test.ts` | 14 | **14/14 PASS** |
| `tests/wave1a2a_payment_hardening.test.ts` | 21 | **21/21 PASS** |
| `tests/wave1a2b_payment_consistency.test.ts` | 15 | **15/15 PASS** |
| `tests/wave1a2c_protocol_env_hardening.test.ts` | 7 | **7/7 PASS** |
| `tests/wave1a2d_audit_realtime.test.ts` | 5 | **5/5 PASS** |
| **Tổng cộng** | **77** | **77 / 77 PASS (0 FAIL, 0 SKIP)** |

---

## 11. Danh sách công việc cần triển khai (Phase 2+)

1. **Chuẩn hóa VNPay 2.1.0 Protocol (`paymentGateway.ts`):**
   - Sửa `vnp_CreateDate` sang `GMT+7` (`Asia/Ho_Chi_Minh`) + bổ sung `vnp_ExpireDate` (`+15 phút`).
   - Sửa encoding `signData` theo đúng chuẩn VNPay (`%20` → `+`) cho cả `createPayment` lẫn `verifyWebhook` (bảo toàn tương thích test Wave 1).
   - Đọc `VNPAY_URL`, `VNPAY_API_URL`, `VNPAY_RETURN_URL` từ biến môi trường (tách Sandbox/Live).
2. **Hoàn thiện luồng thanh toán VNPay Backend:**
   - Thêm endpoint khởi tạo giao dịch VNPay (`POST /api/v1/invoices/vnpay/create`) tạo `Invoice(PENDING)` + `Payment(PENDING)` + trả `paymentUrl`.
   - Thêm endpoint **`GET /api/v1/invoices/vnpay/ipn`** (chuẩn VNPay query params, trả HTTP 200 `{ RspCode, Message }`, tái sử dụng toàn bộ lớp khóa `FOR UPDATE` + idempotency + AuditLog của Wave 1).
   - Thêm endpoint **`GET /api/v1/invoices/vnpay/return`** (read-only xác minh chữ ký trả về cho trình duyệt, KHÔNG đổi trạng thái DB).
3. **Tích hợp QueryDR & Refund API (`paymentGateway.ts` + `invoice.service.ts`):**
   - Triển khai `queryTransaction` gọi `vnp_Command: 'querydr'` tới `VNPAY_API_URL` (HMAC-SHA512 pipe-delimited theo spec VNPay 2.1.0).
   - Triển khai `refundTransaction` gọi `vnp_Command: 'refund'` khi hoàn tiền hóa đơn `VNPAY`.
4. **Hoàn thiện Frontend (`CashierPage.tsx` + trang `/payment/vnpay-return`):**
   - Nút thanh toán VNPay mở `paymentUrl`, trang kết quả Return URL hiển thị rõ trạng thái tiếng Việt, và nút **Đối soát giao dịch** cho Thu ngân/Quản lý.

---

## 12. Lộ trình nghiệm thu đề xuất

- **Phase 2A (Protocol & Core VNPay Flow):** Sửa đặc tả 2.1.0 + `create`, `GET /ipn`, `GET /return` + unit/integration test trên `restaurant_test_db`.
- **Phase 2B (QueryDR & Refund API):** Tích hợp QueryDR & Refund (mock HTTP adapter trong unit test + test thật trên VNPay Sandbox khi có key Sandbox).
- **Phase 2C (Frontend & Playwright E2E):** UI tạo giao dịch VNPay, trang Return URL, nút Đối soát, và kiểm thử E2E trên `restaurant_local_db`.
- **Phase 3 (Live Merchant Cutover — External Gate):** Sau khi nhận `VNPAY_TMN_CODE` / `VNPAY_HASH_SECRET` Live và cấu hình HTTPS public IPN URL, thực hiện UAT giao dịch thật giá trị nhỏ và chốt nghiệm thu `DEF-POS-03`.

# HƯƠNG VIỆT RMS — PHASE 3 / WAVE 1A
# PAYMENT SECURITY HARDENING REPORT (`DEF-SEC-01` & `DEF-SEC-02`)

- **Dự án:** Hệ thống Quản lý Nhà hàng & Đặt bàn Trực tuyến Hương Việt RMS
- **Đợt xử lý:** Phase 3 / Wave 1A — Payment Security Hardening (Remaining Defects Only)
- **Phạm vi khóa cứng:** Chỉ khắc phục `DEF-SEC-01` và `DEF-SEC-02` từ `FINAL_PROJECT_DEFECT_MATRIX.md`
- **Base Git HEAD:** `6a0d1aaf520f82e7ece20022e77027ae47aad694` (giữ nguyên tuyệt đối — không commit, không push, không reset)
- **Database kiểm thử:** `restaurant_test_db` (PostgreSQL 16.15, Port 5432, `REQUIRE_PERSISTENT_DB=true`)
- **Database Production:** `restaurant_db` (`STRICT READ-ONLY / ZERO WRITE`)
- **Thời điểm xác minh:** 2026-12-01

---

## 1. NGUYÊN NHÂN GỐC ĐÃ XÁC MINH (VERIFIED ROOT CAUSES)

Trước khi thực hiện Wave 1A, kiểm toán trực tiếp trên `server/src/modules/invoices/paymentGateway.ts` và `server/src/modules/invoices/invoice.service.ts` xác nhận hai lỗ hổng bảo mật thanh toán nghiêm trọng:

### 1.1. `DEF-SEC-01` — Mock Gateway & Webhook Fail-Open Vulnerability
1. **Default fallback sang `MockSandboxGatewayProvider` trên mọi môi trường (kể cả Production):**
   - Hàm `getPaymentGateway(method)` trước đây dùng `default: return new MockSandboxGatewayProvider()`, khiến mọi tên gateway lạ (`momo`, `bank_transfer`, `unknown_gw`, ...) hoặc chính `mock`/`sandbox` đều chạy vào Mock provider ngay cả khi `NODE_ENV=production` hoặc `APP_ENV=production`.
2. **Mặc định `isValid = true` khi thiếu chữ ký webhook:**
   - `MockSandboxGatewayProvider.verifyWebhook(payload, signature)` trước đây chỉ kiểm tra chữ ký nếu `signature` được truyền (`if (signature && ...)`), ngược lại mặc định `isValid = true`. Kẻ tấn công chỉ cần gửi `POST /api/v1/invoices/webhook/mock` (hoặc `/webhook/momo`) **không có header `x-signature`** là có thể tự chốt `PAID` cho bất kỳ hóa đơn `PENDING` nào.
3. **VNPay HMAC fail-open & thiếu kiểm tra `vnp_TmnCode` / `vnp_TransactionStatus`:**
   - `VNPayGatewayProvider.verifyWebhook` thiếu cơ chế fail-closed rõ ràng khi `VNPAY_HASH_SECRET` hoặc `vnp_SecureHash` vắng mặt ở mọi môi trường, chưa đối chiếu `vnp_TmnCode` khi đã cấu hình, và chưa kiểm tra `vnp_TransactionStatus === '00'` khi tham số này xuất hiện.
4. **Thiếu ràng buộc Transaction Reference & Replay Protection trong `processGatewayWebhook`:**
   - `processGatewayWebhook` chưa từ chối khi thiếu `transactionCode`/`invoiceNumber`, chưa khóa dòng hóa đơn bằng `SELECT ... FOR UPDATE` trong `prisma.$transaction`, chưa chặn replay `transactionCode` đã thuộc hóa đơn khác, và chưa chặn webhook truyền sai `transactionCode` so với giao dịch `PENDING` hiện hữu của hóa đơn.

### 1.2. `DEF-SEC-02` — Fake `SUCCESS` Reconciliation Vulnerability
1. **Stub `queryTransaction()` luôn trả về `{ status: 'SUCCESS' }`:**
   - Cả `MockSandboxGatewayProvider.queryTransaction` và `VNPayGatewayProvider.queryTransaction` trước đây đều hardcode `return { status: 'SUCCESS', rawResponse: { note: '...' } }` mà không hề gọi cổng thanh toán thật hay xác thực chữ ký/chứng từ nào.
2. **Tự động chốt `PAID` cho cả `PENDING` lẫn `FAILED` mà không có xác nhận thật từ cổng:**
   - `InvoiceService.reconcilePayment` khi thấy giao dịch `PENDING` hoặc `FAILED` đã gọi `gateway.queryTransaction(...)`, nhận `SUCCESS` giả lập, rồi tự ý chuyển trạng thái thanh toán sang `SUCCESS`, hóa đơn sang `PAID`, và đóng phiên (`CLOSED`) mà không xác minh `verified === true`, không đối chiếu `transactionCode`/`invoiceNumber`/`amount`, không chặn trạng thái `FAILED`/`CANCELLED`/`REFUNDED`, và không có khóa `SELECT ... FOR UPDATE` chống ghi đè đồng thời.

---

## 2. DANH SÁCH FILE ĐÃ SỬA / TẠO MỚI

| File | Hành động | Mục đích |
|---|---|---|
| `server/src/modules/invoices/paymentGateway.ts` | Modified | Fail-closed `getPaymentGateway`, chặn tuyệt đối Mock/Sandbox trong Production, bắt buộc HMAC-SHA256 cho Sandbox và HMAC-SHA512 cho VNPay, xóa hoàn toàn stub `SUCCESS` khỏi `queryTransaction()` (trả `UNSUPPORTED`/`BLOCKED` với `verified: false`). |
| `server/src/modules/invoices/invoice.service.ts` | Modified | Chỉ chỉnh sửa 2 hàm `processGatewayWebhook` và `reconcilePayment`: khóa `SELECT ... FOR UPDATE`, kiểm tra replay/mismatch `transactionCode`, exact integer VND amount, chặn chuyển `FAILED`/`CANCELLED`/`REFUNDED` -> `PAID`, chỉ chốt `PAID` khi `verified === true` và khớp toàn bộ chứng từ. |
| `server/tests/wave1a_payment_security.test.ts` | Created | Bộ kiểm thử bảo mật chuyên biệt Wave 1A gồm 14 test case bao phủ đủ 15 kịch bản bắt buộc cho `DEF-SEC-01` & `DEF-SEC-02` (bao gồm concurrency và DB isolation guard). |
| `server/tests/deep_verification_release.test.ts` | Modified | Cập nhật lời gọi sandbox webhook cũ để đính kèm chữ ký HMAC-SHA256 hợp lệ (`signMockSandboxWebhook`) phù hợp chính sách fail-closed mới; không làm yếu bất kỳ assertion nào. |
| `server/tests/payment_consistency_advanced.test.ts` | Modified | Cập nhật 3 lời gọi sandbox webhook cũ để đính kèm chữ ký HMAC-SHA256 hợp lệ (`signMockSandboxWebhook`); không làm yếu bất kỳ assertion nào. |

> **Xác nhận phạm vi:** Không chỉnh sửa `invoice.routes.ts`, `invoice.controller.ts` (đã đọc `x-signature` / `vnp_SecureHash` đúng chuẩn), và không chạm vào Inventory, Stocktake, Reservation, KDS, Socket.IO, Frontend hay bất kỳ module nào khác ngoài phạm vi Wave 1A.

---

## 3. MÔ TẢ CHI TIẾT CÁC THAY ĐỔI

### 3.1. `server/src/modules/invoices/paymentGateway.ts`
- Thêm interface `PaymentQueryResult` với các trạng thái tường minh: `'SUCCESS' | 'FAILED' | 'PENDING' | 'UNSUPPORTED' | 'BLOCKED'` kèm cờ bắt buộc `verified: boolean`, `transactionCode?`, `invoiceNumber?`, `amount?`, `reason?`.
- Thêm `isProductionRuntime()` kiểm tra `NODE_ENV === 'production' || APP_ENV === 'production'`.
- Thêm helper `signMockSandboxWebhook(payload, secret?)` (HMAC-SHA256 trên payload đã chuẩn hóa khóa) và `timingSafeHexEqual(a, b)` chống timing attack.
- **`MockSandboxGatewayProvider`:**
  - `createPayment()`: ném `BadRequestError` nếu `isProductionRuntime() === true`.
  - `verifyWebhook()`: trả `{ isValid: false }` trong Production hoặc khi thiếu `signature`, thiếu `invoiceNumber`/`transactionCode`, `amount <= 0` hoặc không phải số nguyên VND hợp lệ, hoặc HMAC-SHA256 không khớp. Không bao giờ mặc định `isValid = true`.
  - `queryTransaction()`: trả `{ status: 'BLOCKED', verified: false }` trong Production và `{ status: 'UNSUPPORTED', verified: false }` trong dev/test — **không bao giờ giả lập `SUCCESS`**.
- **`VNPayGatewayProvider`:**
  - `verifyWebhook()`: fail-closed khi thiếu `VNPAY_HASH_SECRET` hoặc thiếu `vnp_SecureHash`; xác thực `vnp_TmnCode` khi đã cấu hình; tính HMAC-SHA512 so sánh bằng `timingSafeHexEqual`; kiểm tra `vnp_TxnRef`, `vnp_TransactionNo`, `vnp_Amount` (chia 100 phải là số nguyên dương VND), và yêu cầu cả `vnp_ResponseCode === '00'` lẫn `vnp_TransactionStatus === '00'` (nếu có) mới coi là `SUCCESS`.
  - `queryTransaction()`: không giả lập `SUCCESS`; trả `{ status: 'BLOCKED', verified: false }` nếu thiếu cấu hình merchant (`VNPAY_TMN_CODE`/`VNPAY_HASH_SECRET`), hoặc `{ status: 'UNSUPPORTED', verified: false }` do chưa tích hợp merchant QueryDR HTTP API thực.
- **`getPaymentGateway(method)`:**
  - Whitelist chặt chẽ: `'VNPAY'` $\rightarrow$ `VNPayGatewayProvider`; `'MOCK' | 'MOCK_SANDBOX' | 'SANDBOX'` $\rightarrow$ chỉ cho phép ngoài Production (ném `BadRequestError` trong Production); mọi tên gateway khác (`MOMO`, `BANK_TRANSFER`, `UNKNOWN`, ...) $\rightarrow$ ném `BadRequestError` (fail-closed).

### 3.2. `server/src/modules/invoices/invoice.service.ts`
- **`processGatewayWebhook(gatewayName, payload, signature)`:**
  - Giải phân giải cổng qua `getPaymentGateway(gatewayName)` (fail-closed) và xác thực chữ ký qua `verifyWebhook(payload, signature)` (ném `BadRequestError` nếu `!verification.isValid`).
  - Bắt buộc tồn tại cả `invoiceNumber` và `transactionCode` (ném `BadRequestError` nếu thiếu).
  - Thực thi nguyên tử bên trong `prisma.$transaction` với khóa bi quan `SELECT id FROM invoices WHERE "invoiceNumber" = $1 FOR UPDATE`.
  - Giữ nguyên idempotency cho hóa đơn đã `PAID` (`code: '00'`, message `'Hóa đơn đã được xác nhận thanh toán trước đó (Idempotent confirmed)'`) và bảo vệ trạng thái terminal `REFUNDED`/`CANCELLED` (`code: '02'`).
  - Kiểm tra chống replay xuyên hóa đơn: nếu `transactionCode` đã tồn tại trên một `invoiceId` khác $\rightarrow$ ném `BadRequestError` (`Replay detected`).
  - Kiểm tra khớp mã giao dịch: nếu hóa đơn đang có payment `PENDING` với mã khác `transactionCode` trong webhook $\rightarrow$ ném `BadRequestError` (`Transaction reference mismatch`).
  - Kiểm tra zero-tolerance số tiền VND nguyên dương (`Math.round(Number(invoice.finalAmount))` === `Math.round(verification.amount)`) $\rightarrow$ trả `code: '04'` và giữ nguyên `PENDING` nếu lệch.
- **`reconcilePayment(transactionCode, callerBranchId?, callerRole?)`:**
  - Giữ nguyên chữ ký hàm 3 tham số và kiểm tra phân quyền chi nhánh (`403 Forbidden`).
  - Nếu payment đã `SUCCESS` và invoice đã `PAID` $\rightarrow$ trả kết quả idempotent `reconciled: true, status: 'SUCCESS'`.
  - Chặn tuyệt đối mọi trạng thái terminal hoặc thất bại: nếu invoice là `CANCELLED`/`REFUNDED` hoặc payment là `REFUNDED`/`FAILED` $\rightarrow$ trả `{ reconciled: false, blocked: true }` và không bao giờ chuyển thành `PAID`.
  - Nếu phương thức thanh toán là `CASH`/`BANK_TRANSFER` (không có QueryDR API) $\rightarrow$ trả `{ reconciled: false, status: 'UNSUPPORTED' }`.
  - Gọi `gateway.queryTransaction(transactionCode)`: chỉ được phép đối soát thành công khi `queryRes.verified === true && queryRes.status === 'SUCCESS'`. Mọi kết quả `UNSUPPORTED`, `BLOCKED`, `PENDING`, `FAILED` hoặc `!verified` đều giữ nguyên trạng thái `PENDING` (trả `reconciled: false`).
  - Khi `verified === true && status === 'SUCCESS'`: xác minh bắt buộc khớp chính xác `transactionCode`, `invoiceNumber`, và `amount` (integer VND). Sai bất kỳ trường nào $\rightarrow$ ném `BadRequestError` và không đổi trạng thái DB.
  - Thực hiện cập nhật trạng thái trong `prisma.$transaction` với khóa hàng `SELECT id FROM invoices WHERE id = $1 FOR UPDATE` và `SELECT id FROM payments WHERE id = $1 FOR UPDATE`, kiểm tra lại trạng thái sau khi giữ khóa để đảm bảo concurrent idempotency, cập nhật `Payment -> SUCCESS`, `Invoice -> PAID`, `ServiceSession -> CLOSED`, giải phóng bàn và ghi `RECONCILE_PAYMENT_SUCCESS` audit log.

---

## 4. KIỂM THỬ TRƯỚC VÀ SAU (TESTS BEFORE & AFTER)

### 4.1. Trước Wave 1A
- `deep_verification_release.test.ts` (Mục 2.8–2.9) và `payment_consistency_advanced.test.ts` (3 ca webhook) gửi payload sandbox **không kèm chữ ký `x-signature`**, dựa trên hành vi fail-open cũ (`isValid = true` mặc định).
- Không có test nào chặn: webhook thiếu chữ ký, tampered HMAC, unknown gateway (`MOMO`/`UNKNOWN`), cross-invoice replay, mock provider trong Production, reconcile `PENDING` khi thiếu QueryDR thật, reconcile `FAILED`/`CANCELLED`/`REFUNDED`, hay concurrent webhook / concurrent reconcile.

### 4.2. Sau Wave 1A
- **Tạo mới `server/tests/wave1a_payment_security.test.ts` — 14/14 PASS (bao phủ đủ 15 kịch bản bắt buộc):**
  1. Webhook thiếu chữ ký (Mock & VNPay) $\rightarrow$ HTTP 400, hóa đơn giữ `PENDING`.
  2. Chữ ký không hợp lệ / tampered HMAC (Mock SHA256 & VNPay SHA512) $\rightarrow$ HTTP 400, hóa đơn giữ `PENDING`.
  3. Sai gateway (`momo`, `bank_transfer`, `unknown_gw`) $\rightarrow$ fail-closed HTTP 400.
  4. Sai transaction reference (lệch mã `PENDING` hiện có & replay mã của hóa đơn khác) $\rightarrow$ HTTP 400.
  5. Sai invoice reference (không tồn tại) $\rightarrow$ HTTP 404.
  6. Sai amount (lệch số tiền) $\rightarrow$ trả `code: '04'`, hóa đơn giữ `PENDING`.
  7. Webhook `SUCCESS` hợp lệ (VNPay HMAC-SHA512) & gửi lặp đồng thời (Concurrent Duplicate) $\rightarrow$ chốt `PAID` đúng 1 lần, 1 bản ghi payment `SUCCESS`, có `Idempotent confirmed`.
  8. Mock provider trong Production (`NODE_ENV=production` & `APP_ENV=production`) $\rightarrow$ bị chặn tuyệt đối ở `getPaymentGateway`, `verifyWebhook`, `queryTransaction`, và HTTP `/webhook/mock`.
  9. Reconcile `PENDING` khi gateway chưa xác nhận / không hỗ trợ QueryDR $\rightarrow$ `reconciled: false`, status `UNSUPPORTED`/`BLOCKED`, hóa đơn giữ `PENDING`.
  10. Reconcile `FAILED` $\rightarrow$ `reconciled: false, blocked: true`, không bao giờ chuyển thành `PAID`.
  11. Reconcile `CANCELLED` (kể cả khi mock gateway trả `verified: true, SUCCESS`) $\rightarrow$ `reconciled: false, blocked: true`, giữ nguyên `CANCELLED`.
  12. Reconcile `REFUNDED` (kể cả khi mock gateway trả `verified: true, SUCCESS`) $\rightarrow$ `reconciled: false, blocked: true`, giữ nguyên `REFUNDED`.
  13. Reconcile từ chối HTTP 400 khi gateway trả sai `invoiceNumber`, sai `transactionCode`, hoặc sai `amount`.
  14. Reconcile `SUCCESS` hợp lệ (`verified: true` khớp đủ chứng từ) & 2 request reconcile chạy đồng thời (`Promise.all`) $\rightarrow$ `SELECT ... FOR UPDATE` bảo vệ idempotent, chốt đúng 1 lần `PAID` + `CLOSED`.
- **Cập nhật 2 file test cũ (không làm yếu assertion):**
  - `server/tests/deep_verification_release.test.ts` (đính kèm `x-signature: signMockSandboxWebhook(...)` cho webhook sandbox hợp lệ).
  - `server/tests/payment_consistency_advanced.test.ts` (truyền tham số thứ 3 `signMockSandboxWebhook(...)` cho 3 lời gọi `processGatewayWebhook('sandbox', ...)`).

---

## 5. KẾT QUẢ BIÊN DỊCH & REGRESSION SUITE

### 5.1. Backend TypeScript Build
- Lệnh: `npm run build --workspace=server` (`tsc`)
- Kết quả: **PASS — Exit Code 0** (0 lỗi biên dịch).

### 5.2. Targeted Payment & Security Suites
- Lệnh: `npm test --workspace=server -- tests/wave1a_payment_security.test.ts tests/payment_consistency_advanced.test.ts tests/deep_verification_release.test.ts tests/billing.test.ts tests/persistent_db_hardening_52c.test.ts`
- Kết quả: **5/5 Test Files PASS — 57/57 Tests PASS** (8.37s, Exit Code 0).

### 5.3. Full Backend Regression Suite
- Lệnh: `npm test --workspace=server`
- Kết quả: **28/28 Test Files PASS — 328/328 Tests PASS** (44.32s, Exit Code 0).
  - Bao gồm toàn bộ suite cũ + `wave1a_payment_security.test.ts` (14 tests mới).
  - 0 lỗi hồi quy trên toàn bộ hệ thống.

---

## 6. TÓM TẮT GIT DIFF

- **Git HEAD hiện tại:** `6a0d1aaf520f82e7ece20022e77027ae47aad694` (không thay đổi).
- **Thống kê diff của riêng nhóm file Wave 1A** (lưu ý: `git diff` so với HEAD `6a0d1aaf` bao gồm cả các thay đổi tích lũy từ các checkpoint trước trên cùng 4 file đã tồn tại):
  ```text
  server/src/modules/invoices/invoice.service.ts    | 533 ++++++++++++++++------
  server/src/modules/invoices/paymentGateway.ts     | 297 ++++++++----
  server/tests/deep_verification_release.test.ts    |  46 +-
  server/tests/payment_consistency_advanced.test.ts |  71 ++-
  4 files changed, 709 insertions(+), 238 deletions(-)
  + Untracked (new in Wave 1A): server/tests/wave1a_payment_security.test.ts
  ```
- Không có file nào ngoài phạm vi thanh toán bị chỉnh sửa trong Wave 1A.

---

## 7. BẰNG CHỨNG AN TOÀN CƠ SỞ DỮ LIỆU (DATABASE SAFETY EVIDENCE)

Kiểm chứng trực tiếp qua Prisma singleton (`NODE_ENV=test`, `REQUIRE_PERSISTENT_DB=true`) sau khi hoàn tất toàn bộ 28/28 test suite:

1. **Test Database Isolation:**
   - `getMaskedDatabaseUrl()`: `postgresql://postgres:****@localhost:5432/restaurant_test_db?schema=public`
   - `SELECT current_database(), current_user, inet_server_port()`:
     - `current_database`: **`restaurant_test_db`**
     - `current_user`: `postgres`
     - `inet_server_port`: `5432`
   - Mọi file Vitest đều vượt qua `VITEST DB ISOLATION GUARD` xác nhận `restaurant_test_db`, và `wave1a_payment_security.test.ts` thực thi `beforeAll` khẳng định `SELECT current_database() === 'restaurant_test_db'` + tự dọn sạch toàn bộ ephemeral fixture của chính nó trong `afterAll`.
2. **Production `restaurant_db` Zero-Write Verification:**
   - `pg_stat_database` cho `restaurant_db`:
     - `numbackends`: **`0`** (không có bất kỳ kết nối nào tới Production)
     - `tup_inserted`: `11829` (không đổi)
     - `tup_updated`: `7106` (không đổi)
     - `tup_deleted`: `2645` (không đổi)
   - `pg_stat_activity`: chỉ tồn tại kết nối tới `restaurant_test_db` (`0` kết nối tới `restaurant_db`).
   - Không chạy bất kỳ lệnh migration, seed, reset, hay cleanup DB nào trong Wave 1A.

---

## 8. CÁC HẠNG MỤC CÒN `BLOCKED` (MINH BẠCH KỸ THUẬT)

1. **Tích hợp Live VNPay QueryDR HTTP API (`VNPayGatewayProvider.queryTransaction`):**
   - Hiện tại phương thức này được khóa an toàn ở trạng thái `UNSUPPORTED` (hoặc `BLOCKED` nếu thiếu biến môi trường `VNPAY_TMN_CODE`/`VNPAY_HASH_SECRET`) với `verified: false` — **tuyệt đối không giả lập `SUCCESS`**.
   - Để kích hoạt đối soát chủ động thật với VNPay trên Staging/Production, cần có tài khoản VNPay Merchant thật (`VNPAY_TMN_CODE`, `VNPAY_HASH_SECRET`, endpoint `querydr`) và cấu hình IP whitelist từ nhà cung cấp VNPay.
2. **Các cổng thanh toán bổ sung chưa triển khai (`MoMo`, `ZaloPay`, `VietQR Webhook`):**
   - Hiện bị từ chối fail-closed (`BadRequestError`) bởi `getPaymentGateway()`. Nếu triển khai thực tế trong tương lai, bắt buộc xây dựng provider riêng có xác thực chữ ký mật mã của nhà cung cấp đó trước khi mở whitelist.

---

## 9. KẾT LUẬN WAVE 1A

- **Trạng thái nghiệm thu Wave 1A (`DEF-SEC-01` & `DEF-SEC-02`):** **PASS**
  - `DEF-SEC-01`: **FIXED_VERIFIED** (Fail-closed gateway routing, Production block trên Mock/Sandbox, bắt buộc HMAC-SHA256/SHA512, khóa `FOR UPDATE`, chống replay & transaction mismatch).
  - `DEF-SEC-02`: **FIXED_VERIFIED** (Loại bỏ hoàn toàn stub `SUCCESS`, bắt buộc `verified === true` khớp đủ `transactionCode`/`invoiceNumber`/`amount`, chặn tuyệt đối chuyển `FAILED`/`CANCELLED`/`REFUNDED` thành `PAID`, khóa `FOR UPDATE` chống race condition).
  - TypeScript build: **Exit Code 0**.
  - Full Regression: **28/28 files — 328/328 tests PASS**.
  - Production DB `restaurant_db`: **ZERO WRITE / ZERO CONNECTIONS**.

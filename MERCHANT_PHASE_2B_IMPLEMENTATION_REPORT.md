# HƯƠNG VIỆT RMS — MERCHANT MODULE
# PHASE 2B IMPLEMENTATION REPORT (QUERYDR, FULL REFUND & CASHIER INTEGRATION)

**Ngày thực hiện:** 04/12/2026  
**Phạm vi:** `MCH-04` (VNPay QueryDR), `MCH-05` (VNPay Full Refund), `MCH-07` (Cashier Frontend Integration)  
**Base Checkpoint:** Merchant Phase 2A Accepted  
**Base Git HEAD:** `6a0d1aaf520f82e7ece20022e77027ae47aad694`  
**Kết quả tổng thể Phase 2B (Sandbox & Local Verification):** **PASS**  
**Trạng thái VNPay Live Production:** **NEEDS EXTERNAL CONFIRMATION**

---

## 1. Tổng quan triển khai

Phase 2B hoàn thiện các chức năng vận hành trọng yếu của Merchant Module theo đúng thứ tự kiểm soát `Read-Only Audit → QueryDR (MCH-04) → Full Refund (MCH-05) → Cashier Integration (MCH-07)`, bảo toàn 100% bảo mật Wave 1 và luồng Phase 2A (`Create Payment`, `IPN`, `Return URL`):

1. **MCH-04 (`PASS`):** Triển khai truy vấn trạng thái giao dịch VNPay 2.1.0 (`vnp_Command = 'querydr'`), ký/xác minh phản hồi HMAC-SHA512 pipe-delimited, xử lý timeout/lỗi mạng an toàn (`CONNECTION_ERROR` không biến thành `FAILED`), rate-limit cooldown, đối chiếu PostgreSQL dưới khóa `FOR UPDATE` và ghi `AuditLog`.
2. **MCH-05 (`PASS`):** Triển khai hoàn tiền toàn phần VNPay 2.1.0 (`vnp_Command = 'refund'`, `vnp_TransactionType = '02'`), cơ chế khóa 2 pha (`FOR UPDATE` + `refundPending`) chống double refund đồng thời, giữ trạng thái `PENDING_VERIFICATION` khi timeout/lỗi mạng (không tự đánh dấu `FAILED`/`REFUNDED`, chặn retry mù quáng), chỉ lấy số tiền từ DB và ghi `AuditLog` nguyên tử.
3. **MCH-07 (`PASS`):** Tích hợp đầy đủ vào `CashierPage.tsx`, `PaymentCheckoutModal.tsx`, `InvoicesListTab.tsx` và `TransactionsTab.tsx` theo Simple Business UI 100% tiếng Việt: thanh toán VNPay chuyển hướng tới `paymentUrl` (không tự đánh dấu `PAID` ở Frontend), nút **Đối soát giao dịch** có modal xác nhận, nút **Hoàn tiền** chỉ hiện theo quyền `payments.refund` với số tiền cố định từ DB.

---

## 2. Danh sách file thay đổi

### Backend
- `server/src/modules/invoices/paymentGateway.ts`: Bổ sung `signVNPayQueryDRRequest`, `signVNPayQueryDRResponse`, `verifyVNPayQueryDRResponse`, `signVNPayRefundRequest`, `signVNPayRefundResponse`, `verifyVNPayRefundResponse`; hoàn thiện `VNPayGatewayProvider.queryTransaction()` và bổ sung `VNPayGatewayProvider.refundTransaction()`.
- `server/src/modules/invoices/invoice.service.ts`: Nâng cấp `reconcilePayment()`, bổ sung `reconcileVNPayPayment()`, bổ sung `refundVNPayPayment()`, mở rộng `createVNPayPayment()` hỗ trợ khởi tạo hóa đơn `PENDING` từ `sessionId` tại quầy thu ngân.
- `server/src/modules/invoices/invoice.controller.ts`: Bổ sung `reconcileVNPayPayment`, `refundVNPayPayment`, truyền `sessionId`/`voucherCode` cho `createVNPayPayment`.
- `server/src/modules/invoices/invoice.routes.ts`: Đăng ký `POST /api/v1/invoices/vnpay/reconcile` (`payments.reconcile`) và `POST /api/v1/invoices/vnpay/refund` (`payments.refund`).
- `.env.example`, `server/.env.local.example`, `server/.env.local` (gitignored): Bổ sung `VNPAY_API_URL=https://sandbox.vnpayment.vn/merchant_webapi/api/transaction`.

### Frontend
- `client/src/services/api.ts`: Cập nhật `createVNPayPayment`, bổ sung `reconcileVNPayPayment` và `refundVNPayPayment`.
- `client/src/components/cashier/PaymentCheckoutModal.tsx`: Chuyển luồng `VNPAY` sang gọi `POST /api/v1/invoices/vnpay/create` và chuyển hướng `paymentUrl` (không gọi `processPayment` tự chốt `PAID`).
- `client/src/components/cashier/InvoicesListTab.tsx`: Bổ sung nút **Thanh toán VNPay**, **Đối soát giao dịch**, **Hoàn tiền** theo quyền & trạng thái, chuẩn hóa nhãn 100% tiếng Việt.
- `client/src/components/cashier/TransactionsTab.tsx`: Bổ sung cột thao tác **Đối soát giao dịch**, **Hoàn tiền**, badge **Chờ xác minh hoàn tiền**, Việt hóa toàn bộ nhãn trạng thái/phương thức.
- `client/src/pages/CashierPage.tsx`: Tích hợp modal xác nhận **Đối soát giao dịch**, luồng **Hoàn tiền** VNPay qua `POST /api/v1/invoices/vnpay/refund`, phân quyền `canReconcile` & `canRefund`.

### Kiểm thử
- `server/tests/merchant_phase2b_querydr_refund.test.ts`: Bộ kiểm thử tự động Vitest cho QueryDR, Full Refund và ma trận RBAC 8 vai trò (10 test cases tích hợp đầy đủ các kịch bản bắt buộc).
- `server/scripts/run_merchant_e2e.ts`: Kịch bản Playwright E2E kiểm chứng giao diện Thu ngân, Return URL, IPN, Hoàn tiền, RBAC và PostgreSQL persistence trên `restaurant_local_db`.

---

## 3. MCH-04 — VNPay QueryDR (`PASS`)

| Tiêu chí | Hiện trạng triển khai | Phân loại |
|---|---|---|
| Tham số chuẩn VNPay 2.1.0 (`vnp_RequestId`, `vnp_Version`, `vnp_Command=querydr`, `vnp_TmnCode`, `vnp_TxnRef`, `vnp_OrderInfo`, `vnp_TransactionDate`, `vnp_CreateDate`, `vnp_IpAddr`, `vnp_SecureHash`) | Đầy đủ, định dạng GMT+7 (`YYYYMMDDHHmmss`), ký HMAC-SHA512 pipe-delimited | **PASS** |
| Xác minh phản hồi VNPay | Xác minh `vnp_SecureHash` (`timingSafeHexEqual`), `vnp_TmnCode`, `vnp_TxnRef`, `vnp_Amount` (strict `/100`), `vnp_ResponseCode`, `vnp_TransactionStatus` | **PASS** |
| Timeout & Lỗi mạng | `AbortController` timeout 10s → trả `CONNECTION_ERROR`, tuyệt đối không đánh dấu `FAILED` | **PASS** |
| Phân loại kết quả | Đủ 7 trạng thái: `SUCCESS`, `FAILED`, `PENDING`, `NOT_FOUND`, `CONNECTION_ERROR`, `INVALID_RESPONSE`, `BLOCKED` | **PASS** |
| Đối chiếu & Khóa DB | Khóa `FOR UPDATE` (`Invoice -> Payment -> ServiceSession`), không hồi sinh `FAILED`/`REFUNDED`, idempotent trên `PAID`, ghi `AuditLog` nguyên tử | **PASS** |
| Rate-limit & Bảo vệ API | Cooldown theo `transactionCode`, yêu cầu `authenticate` + `requirePermissions('payments.reconcile')` + `branchScope` | **PASS** |

---

## 4. MCH-05 — VNPay Full Refund (`PASS`)

| Tiêu chí | Hiện trạng triển khai | Phân loại |
|---|---|---|
| Giao thức hoàn tiền toàn phần | `vnp_Command = 'refund'`, `vnp_TransactionType = '02'` (chỉ hoàn tiền toàn phần, không cho nhập số tiền tùy ý) | **PASS** |
| Điều kiện hoàn tiền | Chỉ cho phép `Payment = SUCCESS` & `Invoice = PAID`; chặn `PENDING`, `FAILED`, `REFUNDED`, và giao dịch đang `refundPending` | **PASS** |
| Không tin tưởng Amount từ Frontend | Lấy duy nhất từ `Payment.amount` đã đối khớp `Invoice.finalAmount` trong DB | **PASS** |
| Chống double refund & đồng thời | Khóa 2 pha: `FOR UPDATE` đánh dấu `refundPending = true` + `refundRequestId` duy nhất trước khi gọi HTTP VNPay → request thứ 2 bị chặn ngay (`409`) | **PASS** |
| Xử lý Timeout / Mất kết nối | Giữ `refundPending = true`, trả `PENDING_VERIFICATION`, ghi `AuditLog` (`VNPAY_REFUND_PENDING_VERIFICATION`), chặn retry mù quáng (`409`), không tự đánh dấu `FAILED` hay `REFUNDED` | **PASS** |
| Xác minh phản hồi & AuditLog | Kiểm tra chữ ký HMAC-SHA512 phản hồi, `vnp_TmnCode`, `vnp_TxnRef`, `vnp_Amount`; ghi `AuditLog` nguyên tử (`VNPAY_REFUND_SUCCESS` / `VNPAY_REFUND_FAILED`) | **PASS** |

---

## 5. MCH-07 — Cashier Frontend Integration (`PASS`)

- **Thanh toán VNPay:** Chọn phương thức `VNPay` trong `PaymentCheckoutModal` hoặc nút **Thanh toán VNPay** trên hóa đơn `PENDING` → gọi `POST /api/v1/invoices/vnpay/create` → chuyển hướng tới `paymentUrl`. Frontend tuyệt đối không tự chốt `PAID`.
- **Đối soát giao dịch:** Nút **Đối soát giao dịch** trên danh sách hóa đơn và nhật ký giao dịch → mở modal xác nhận → gọi `POST /api/v1/invoices/vnpay/reconcile` → hiển thị thông báo kết quả & cập nhật danh sách không cần tải lại toàn trang.
- **Hoàn tiền:** Nút **Hoàn tiền** chỉ hiển thị khi người dùng có quyền `payments.refund` (`SUPER_ADMIN`, `MANAGER`) và hóa đơn ở trạng thái `PAID` (chưa `refundPending`). Modal hiển thị số tiền cố định từ DB, bắt buộc nhập lý do, khóa nút khi đang xử lý (`Đang xử lý...`).
- **Simple Business UI:** Sử dụng đúng bảng màu (`#F7F7F7`, `#FFFFFF`, `#E5E5E5`, `#292929`, `#8F2635`, `#27834A`, `#D69A24`, `#C73535`), 100% tiếng Việt ngắn gọn, không logo, không hiệu ứng trang trí.

---

## 6. API và quyền truy cập (Ma trận 8 vai trò)

| Endpoint | Quyền Backend (`permissions.ts`) | `SUPER_ADMIN` | `MANAGER` (cùng CN) | `MANAGER` (khác CN) | `CASHIER` (cùng CN) | `RECEPTIONIST` / `WAITER` / `CHEF` / `INVENTORY_MANAGER` / `CUSTOMER` | Chưa đăng nhập |
|---|---|---|---|---|---|---|---|
| `POST /api/v1/invoices/vnpay/create` | `payments.create` | Cho phép | Cho phép | `403` | Cho phép | `403` | `401` |
| `POST /api/v1/invoices/vnpay/reconcile` | `payments.reconcile` | Cho phép | Cho phép | `403` | Cho phép | `403` | `401` |
| `POST /api/v1/invoices/vnpay/refund` | `payments.refund` | Cho phép | Cho phép | `403` | **`403`** | `403` | `401` |

---

## 7. Kiểm thử bảo mật (`PASS`)

- Đã xác minh: sai chữ ký HMAC-SHA512 QueryDR/Refund, sai `vnp_TmnCode`, sai lệch `vnp_Amount`, dữ liệu phản hồi sai định dạng/HTML, spoofed `amount` từ client, truy cập không đăng nhập (`401`), truy cập trái vai trò (`403`), truy cập chéo chi nhánh (`403`), không để lộ `VNPAY_HASH_SECRET` ra API hoặc log.

---

## 8. Kiểm thử nghiệp vụ (`PASS`)

- Bộ kiểm thử `server/tests/merchant_phase2b_querydr_refund.test.ts` (**10/10 PASS** trên `restaurant_test_db`):
  - QueryDR: `SUCCESS` (cập nhật DB + AuditLog), `FAILED` (chuyển Payment `FAILED`, giữ Invoice `PENDING`), `PENDING` (`01`), `NOT_FOUND` (`91` & local `404`), `CONNECTION_ERROR` (timeout không thành `FAILED`), `INVALID_RESPONSE`, idempotency `PAID`, chặn hồi sinh terminal, cooldown rate limit.
  - Refund: hoàn tiền toàn phần thành công, chặn `PENDING`/`FAILED`/`REFUNDED`, chống double refund đồng thời (`Promise.all` — chỉ gọi VNPay đúng 1 lần, 1 `AuditLog`), timeout giữ `PENDING_VERIFICATION` & chặn retry (`409`).

---

## 9. Kết quả Frontend E2E (Playwright trên `restaurant_local_db`) (`PASS`)

Chạy `npx tsx server/scripts/run_merchant_e2e.ts` (**8/8 PASS**, Console Errors = **0**, HTTP 5xx = **0**):
1. `PASS` — Thu ngân thấy nút **Thanh toán VNPay** & **Đối soát giao dịch**, **không** thấy nút **Hoàn tiền**.
2. `PASS` — Modal xác nhận **Đối soát giao dịch** mở đúng thông tin.
3. `PASS` — Return URL trước khi có IPN hiển thị **Đang chờ xác nhận**.
4. `PASS` — IPN hợp lệ (`RspCode: '00'`) cập nhật DB `PAID` và Return URL hiển thị **Thanh toán thành công**.
5. `PASS` — Return URL sai chữ ký hiển thị **Giao dịch không hợp lệ**.
6. `PASS` — Quản lý thấy nút **Hoàn tiền** trên hóa đơn `PAID` và modal hiển thị số tiền cố định từ DB (`250.000 đ`).
7. `PASS` — Phục vụ (`WAITER`) truy cập trực tiếp `/cashier` bị chặn RBAC (`/forbidden`).
8. `PASS` — **0 Console Errors** và **0 HTTP 5xx**.

---

## 10. Backend Regression (`PASS`)

- Lệnh: `npm test --workspace=server` trên `restaurant_test_db`.
- Kết quả: **39 / 39 test files — 438 / 438 tests PASS** (bảo toàn 77/77 Payment Wave 1, 15/15 Phase 2A, bổ sung 10/10 Phase 2B, không bỏ qua hay xóa bất kỳ test nào).

---

## 11. TypeScript Build Backend (`PASS`)

- `npm run build --workspace=server` (`tsc`): **PASS (0 lỗi)**.

---

## 12. Frontend Build (`PASS`)

- `npm run build --workspace=client` (`tsc && vite build`): **PASS (0 lỗi)** — sinh đầy đủ các bundle `CashierPage-ukXo1S1w.js` và `VNPayReturnPage-C1XuJ_4G.js`.

---

## 13. PostgreSQL Persistence (`PASS`)

- Đã xác minh trực tiếp qua Prisma trên `restaurant_test_db` (Vitest) và `restaurant_local_db` (Playwright E2E):
  - `Payment`, `Invoice`, `ServiceSession`, `RestaurantTable` và `AuditLog` đồng bộ nguyên tử trong cùng transaction.
  - Dữ liệu `gatewayResponse.refundPending` lưu bền vững khi timeout để ngăn retry mù quáng qua nhiều request/restart.

---

## 14. Production Database Isolation (`PASS`)

- Xác minh trước và sau triển khai bằng `verify_wave1a_db_safety.ts`:
  - `restaurant_db`: `numbackends = 0`, `tup_inserted = 0`, `tup_updated = 0`, `tup_deleted = 0` (**0 thao tác ghi**).
  - Automated tests chạy 100% trên `restaurant_test_db`; E2E chạy 100% trên `restaurant_local_db`.

---

## 15. Git HEAD trước và sau (`PASS`)

- **Git HEAD trước triển khai:** `6a0d1aaf520f82e7ece20022e77027ae47aad694`
- **Git HEAD sau triển khai:** `6a0d1aaf520f82e7ece20022e77027ae47aad694` (không thay đổi; không commit, push, reset, checkout, clean, stash).

---

## 16. Prisma Schema & Migration (`PASS`)

- **Không thay đổi `server/prisma/schema.prisma`** và **không tạo migration mới**. Toàn bộ cơ chế khóa hoàn tiền (`refundPending`, `refundRequestId`, `refundResponse`) sử dụng trường `Payment.gatewayResponse (Json)` sẵn có dưới khóa `FOR UPDATE`.

---

## 17. Các vấn đề còn tồn tại & Hạng mục cần xác nhận bên ngoài

| Hạng mục | Phân loại | Ghi chú |
|---|---|---|
| Kiểm thử gọi HTTP thật tới VNPay Sandbox `merchant_webapi/api/transaction` bằng credentials Sandbox thật của Merchant | **NEEDS EXTERNAL CONFIRMATION** | Mã nguồn đã đúng chuẩn VNPay 2.1.0; cần bộ `VNPAY_TMN_CODE`/`VNPAY_HASH_SECRET` Sandbox thực tế để nghiệm thu trên cổng VNPay thật |
| VNPay Production Live Cutover | **NEEDS EXTERNAL CONFIRMATION** | Chưa kích hoạt trong Phase 2B; chỉ nghiệm thu sau khi có Merchant Live credentials và biên bản xác nhận giao dịch thật từ VNPay |

---

## 18. Kết luận nghiệm thu

| Hạng mục | Phân loại |
|---|---|
| `MCH-04` — VNPay 2.1.0 QueryDR | **PASS** |
| `MCH-05` — VNPay 2.1.0 Full Refund | **PASS** |
| `MCH-07` — Cashier Frontend Integration | **PASS** |
| RBAC 8 vai trò & Branch Scope | **PASS** |
| Backend Regression (39/39 files — 438/438 tests) | **PASS** |
| Playwright Merchant E2E (8/8 checks, 0 console errors, 0 HTTP 5xx) | **PASS** |
| Server & Client TypeScript / Production Builds | **PASS** |
| Production DB Isolation & Git HEAD Safety | **PASS** |
| VNPay Live Production Cutover | **NEEDS EXTERNAL CONFIRMATION** |

**Kết luận:** Merchant Module **Phase 2B ĐẠT NGHIỆM THU (PASS)** cho toàn bộ phạm vi kỹ thuật, bảo mật, nghiệp vụ và giao diện Thu ngân trên môi trường Test/Local Sandbox. VNPay Live Production giữ nguyên trạng thái **NEEDS EXTERNAL CONFIRMATION**.

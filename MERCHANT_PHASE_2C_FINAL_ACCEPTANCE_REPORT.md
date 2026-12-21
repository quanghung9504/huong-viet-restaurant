# HƯƠNG VIỆT RMS — MERCHANT MODULE
# PHASE 2C FINAL SECURITY & END-TO-END ACCEPTANCE REPORT

**Ngày nghiệm thu:** 04/12/2026  
**Phạm vi:** Toàn bộ Merchant / VNPay 2.1.0 Module (`CREATE PAYMENT → IPN → RETURN → QUERYDR → RECONCILE → REFUND`)  
**Base Checkpoint:** Phase 2A + Phase 2B Accepted  
**Base Git HEAD:** `6a0d1aaf520f82e7ece20022e77027ae47aad694`  
**Kết luận kỹ thuật nội bộ:** **`ACCEPTED — MERCHANT TECHNICAL UAT`**  
**Trạng thái VNPay Live Production:** **`VNPay LIVE = NEEDS EXTERNAL CONFIRMATION`** *(Không kết luận `PRODUCTION GO-LIVE READY` khi chưa có Merchant Live credentials & xác nhận giao dịch thật từ VNPay)*

---

## 1. Tổng quan

Phase 2C thực hiện kiểm toán độc lập toàn bộ vòng đời thanh toán VNPay 2.1.0 theo quy trình **Read-Only Audit First → Controlled Fix Only**:
- Rà soát đầy đủ mã nguồn Merchant (`paymentGateway.ts`, `invoice.service.ts`, `invoice.controller.ts`, `invoice.routes.ts`, `permissions.ts`, `CashierPage.tsx` và các component thu ngân, `VNPayReturnPage.tsx`).
- Phát hiện **1 lỗi HIGH (`AUD-2C-01`)** liên quan đến phục hồi giao dịch sau timeout hoàn tiền (`PENDING_VERIFICATION` không thể đối soát lại bằng `QueryDR`), đã lập test tái hiện và khắc phục tối thiểu.
- Ghi nhận **2 lưu ý LOW (`AUD-2C-02`, `AUD-2C-03`)** và **1 hạng mục bên ngoài (`AUD-2C-04`: VNPay Live Readiness)** mà không refactor ngoài phạm vi.
- Toàn bộ hồi quy Backend (**40/40 files — 443/443 tests**), Playwright E2E (**8/8 checks**), build Server/Client (**0 lỗi**), tính nhất quán PostgreSQL và cách ly Production DB đều đạt **PASS**.

---

## 2. Git Checkpoint (`PASS`)

- **Git HEAD trước kiểm toán:** `6a0d1aaf520f82e7ece20022e77027ae47aad694`
- **Git HEAD sau kiểm toán:** `6a0d1aaf520f82e7ece20022e77027ae47aad694`
- **Thao tác Git bị cấm (commit/push/reset/checkout/clean/stash):** Không thực hiện (0 thao tác).
- **File chỉnh sửa trong Phase 2C (Controlled Fix `AUD-2C-01` + Test + Report):**
  - `server/src/modules/invoices/paymentGateway.ts`
  - `server/src/modules/invoices/invoice.service.ts`
  - `server/tests/merchant_phase2c_lifecycle_recovery.test.ts` (mới)
  - `MERCHANT_PHASE_2C_FINAL_ACCEPTANCE_REPORT.md` (mới)

---

## 3. Database Safety (`PASS`)

| Database | Vai trò | Xác minh `SELECT current_database()` | Thao tác ghi | Trạng thái |
|---|---|---|---|---|
| `restaurant_db` | Production | Độc lập, không kết nối ghi | `tup_inserted = 0`, `tup_updated = 0`, `tup_deleted = 0`, `numbackends = 0` | **PASS** |
| `restaurant_test_db` | Automated Vitest | Xác minh trong `beforeAll` & `VITEST DB ISOLATION GUARD` | Chỉ dùng cho Vitest (40 suites) | **PASS** |
| `restaurant_local_db` | Local UAT / Playwright | Xác minh trong `run_merchant_e2e.ts` (abort nếu khác DB) | Chỉ dùng cho Playwright E2E và dọn sạch fixture trong `finally` | **PASS** |

---

## 4. Kết quả Create Payment (`PASS`)

- **API:** `POST /api/v1/invoices/vnpay/create` (`authenticate`, `requirePermissions('payments.create')`).
- **Bằng chứng:** `paymentGateway.ts`, `invoice.service.ts::createVNPayPayment`, `merchant_phase2a_vnpay.test.ts` (A1–A5, B1–B4).
- **Xác minh:** Lấy số tiền duy nhất từ `Invoice.finalAmount` trong PostgreSQL (bỏ qua `amount` giả mạo từ client); `vnp_CreateDate`/`vnp_ExpireDate` chuẩn GMT+7 (+15 phút); encode `%20` → `+`; ký HMAC-SHA512; fail-closed khi thiếu biến môi trường; khóa `FOR UPDATE` chặn trùng `PENDING` (`409`); chặn hóa đơn `PAID` (`400`); chặn chéo chi nhánh (`403`); giữ `Invoice = PENDING` sau khi tạo URL.

---

## 5. Kết quả IPN (`PASS`)

- **API:** `GET /api/v1/invoices/vnpay/ipn` (HTTP 200 JSON `{ RspCode, Message }`).
- **Bằng chứng:** `invoice.service.ts::handleVNPayIPN` + `processGatewayWebhook`, `merchant_phase2a_vnpay.test.ts` (C1–C4), `merchant_phase2c_lifecycle_recovery.test.ts` (LC1, LC4, LC5), 7 suites Wave 1 (77/77).
- **Xác minh:** Xác thực HMAC-SHA512 (`timingSafeHexEqual`), `vnp_TmnCode`, `vnp_TxnRef`, `vnp_Amount` (strict `/100`), `vnp_ResponseCode`, `vnp_TransactionStatus`; trả chuẩn `00`/`01`/`02`/`04`/`97`/`99`; khóa `FOR UPDATE`; idempotent khi lặp hoặc đến sau QueryDR; an toàn đồng thời (`Promise.all`); chặn hồi sinh giao dịch `FAILED`/`REFUNDED`; ghi `AuditLog` nguyên tử trong cùng transaction.

---

## 6. Kết quả Return URL (`PASS`)

- **API:** `GET /api/v1/invoices/vnpay/return` (`authenticate`, owner/branch scope).
- **Frontend:** `client/src/pages/VNPayReturnPage.tsx` (route `/payment/vnpay-return`).
- **Bằng chứng:** `merchant_phase2a_vnpay.test.ts` (D1–D2), `run_merchant_e2e.ts` (Check #3, #4, #5).
- **Xác minh:** **Tuyệt đối chỉ đọc** (0 ghi `Payment`, 0 ghi `Invoice`, 0 ghi `AuditLog`). Khi Return đến trước IPN hiển thị `Đang chờ xác nhận`; khi Return đến sau IPN hiển thị `Thanh toán thành công`; khi sai chữ ký/số tiền/hóa đơn hiển thị `Giao dịch không hợp lệ`; chặn xem chéo chi nhánh/người dùng (`403`) và chưa đăng nhập (`401`).

---

## 7. Kết quả QueryDR (`PASS`)

- **Triển khai:** `VNPayGatewayProvider.queryTransaction()` (`vnp_Command = 'querydr'`).
- **Bằng chứng:** `paymentGateway.ts`, `merchant_phase2b_querydr_refund.test.ts` (Q1–Q5), `merchant_phase2c_lifecycle_recovery.test.ts` (LC2–LC4).
- **Xác minh:** Ký request & xác minh response theo chuẩn VNPay 2.1.0 pipe-delimited HMAC-SHA512; kiểm tra `vnp_TmnCode`, `vnp_TxnRef`, `vnp_Amount`; timeout 10s bằng `AbortController` trả `CONNECTION_ERROR` (không đánh dấu `FAILED`); phân biệt chính xác `SUCCESS`, `FAILED`, `PENDING`, `REFUNDED`, `NOT_FOUND`, `CONNECTION_ERROR`, `INVALID_RESPONSE`, `BLOCKED`.

---

## 8. Kết quả Reconcile (`PASS`)

- **API:** `POST /api/v1/invoices/vnpay/reconcile` (`authenticate`, `requirePermissions('payments.reconcile')`) và `POST /api/v1/invoices/reconcile/:transactionCode`.
- **Bằng chứng:** `invoice.service.ts::reconcilePayment` + `reconcileVNPayPayment`, `merchant_phase2b_querydr_refund.test.ts` (Q1–Q5), `merchant_phase2c_lifecycle_recovery.test.ts` (LC1–LC4).
- **Xác minh:** Khóa `FOR UPDATE`, cooldown chống spam truy vấn, idempotent trên `PAID`, chặn hồi sinh `FAILED`/`REFUNDED`, hỗ trợ phục hồi `PENDING_VERIFICATION` sau timeout hoàn tiền (`AUD-2C-01` đã khắc phục và kiểm chứng).

---

## 9. Kết quả Refund (`PASS`)

- **API:** `POST /api/v1/invoices/vnpay/refund` (`authenticate`, `requirePermissions('payments.refund')`).
- **Bằng chứng:** `paymentGateway.ts::refundTransaction`, `invoice.service.ts::refundVNPayPayment`, `merchant_phase2b_querydr_refund.test.ts` (R1–R4), `merchant_phase2c_lifecycle_recovery.test.ts` (LC1–LC3).
- **Xác minh:** Chỉ hoàn tiền toàn phần (`vnp_TransactionType = '02'`) đúng `Payment.amount === Invoice.finalAmount` trong DB; chỉ cho phép giao dịch `SUCCESS`/`PAID`; khóa 2 pha (`FOR UPDATE` + `refundPending`) chặn double refund đồng thời (`409`); timeout giữ `PENDING_VERIFICATION` và cho phép đối soát lại bằng QueryDR; xác minh chữ ký/TMN/TxnRef/Amount phản hồi VNPay; ghi `AuditLog` nguyên tử.

---

## 10. Database Consistency (`PASS`)

Kiểm tra trực tiếp bằng truy vấn SQL chỉ đọc (`audit_merchant_db_consistency.ts`) trên `restaurant_local_db` và xác minh qua 107 test Merchant/Payment trên `restaurant_test_db`:
- `paidWithoutSuccessCount`: **0**
- `amountMismatchCount`: **0**
- `multiSuccessInvoiceCount`: **0**
- `multiRefundInvoiceCount`: **0**
- `stuckRefundPendingCount`: **0**

---

## 11. AuditLog (`PASS`)

- Mọi thao tác tài chính thay đổi trạng thái đều ghi `AuditLog` nguyên tử trong cùng `prisma.$transaction`:
  - `WEBHOOK_PAYMENT_SUCCESS` (IPN)
  - `RECONCILE_PAYMENT_SUCCESS`, `RECONCILE_PAYMENT_FAILED`, `RECONCILE_PAYMENT_CHECKED`
  - `RECONCILE_REFUND_CONFIRMED`, `RECONCILE_REFUND_NOT_APPLIED` (`AUD-2C-01`)
  - `VNPAY_REFUND_SUCCESS`, `VNPAY_REFUND_PENDING_VERIFICATION`, `VNPAY_REFUND_FAILED`
- Return URL (`GET /vnpay/return`) được kiểm chứng **0 bản ghi `AuditLog`**.
- Không ghi bất kỳ Secret Key nào vào `AuditLog`.

---

## 12. RBAC 8 vai trò (`PASS`)

Bằng chứng: `server/src/lib/permissions.ts`, `merchant_phase2b_querydr_refund.test.ts` (RBAC1), `run_merchant_e2e.ts` (Check #1, #6, #7).

| # | Vai trò | Xem hóa đơn/GD | Tạo VNPay (`payments.create`) | Đối soát (`payments.reconcile`) | Hoàn tiền (`payments.refund`) | Chi nhánh khác | Kết quả |
|---|---|---|---|---|---|---|---|
| 1 | `SUPER_ADMIN` | Cho phép (toàn hệ thống) | Cho phép | Cho phép | Cho phép | Cho phép | **PASS** |
| 2 | `MANAGER` | Cùng chi nhánh | Cùng chi nhánh | Cùng chi nhánh | Cùng chi nhánh | `403` | **PASS** |
| 3 | `CASHIER` | Cùng chi nhánh | Cùng chi nhánh | Cùng chi nhánh | **`403`** (Ẩn UI + chặn API) | `403` | **PASS** |
| 4 | `RECEPTIONIST` | `403` | `403` | `403` | `403` | `403` | **PASS** |
| 5 | `WAITER` | `403` | `403` | `403` | `403` | `403` | **PASS** |
| 6 | `CHEF` | `403` | `403` | `403` | `403` | `403` | **PASS** |
| 7 | `INVENTORY_MANAGER` | `403` | `403` | `403` | `403` | `403` | **PASS** |
| 8 | `CUSTOMER` | Chỉ Return của mình | `403` | `403` | `403` | `403` (BOLA blocked) | **PASS** |

---

## 13. Branch Scope (`PASS`)

- Mọi API (`create`, `return`, `reconcile`, `refund`) đều kiểm tra `assertStaffBranchAccess` (fail-closed khi `branchId = null` hoặc khác chi nhánh `403`), tuyệt đối không cho phép vượt qua bằng cách thay đổi `invoiceId`/`transactionCode` hay chèn `branchId` vào request body/query.

---

## 14. Frontend Cashier (`PASS`)

- Kiểm chứng trên `CashierPage.tsx`, `PaymentCheckoutModal.tsx`, `InvoicesListTab.tsx`, `TransactionsTab.tsx`, `VNPayReturnPage.tsx`:
  - Luồng VNPay gọi API Backend và chuyển hướng `paymentUrl` (không tự đánh dấu `PAID`).
  - Nút **Đối soát giao dịch** có modal xác nhận, trạng thái loading, cập nhật danh sách trực tiếp.
  - Nút **Hoàn tiền** chỉ hiển thị theo quyền, cố định số tiền từ DB, chặn bấm liên tục.
  - Giao diện Simple Business UI 100% tiếng Việt trên luồng VNPay mới, không mock data che lỗi API.

---

## 15. Failure Recovery (`PASS`)

| # | Kịch bản lỗi | Cơ chế phục hồi & Bằng chứng | Trạng thái |
|---|---|---|---|
| 1 | Tạo GD thành công nhưng mất phản hồi | Payment `PENDING` đã lưu DB, có thể đối soát bằng QueryDR hoặc tạo lại sau khi hết hạn | **PASS** |
| 2 | Khách đóng trình duyệt trước Return | IPN server-to-server vẫn chốt `PAID` độc lập; nếu mất IPN thì QueryDR chốt `PAID` (LC4) | **PASS** |
| 3 | IPN đến trễ (sau Return hoặc sau QueryDR) | Return hiển thị `Đang chờ xác nhận`; IPN đến sau chốt `PAID` hoặc idempotent `00` (D1, LC4) | **PASS** |
| 4 | IPN gửi lặp / đồng thời | Khóa `FOR UPDATE` + idempotency, đúng 1 `AuditLog` (C1, C4) | **PASS** |
| 5 | QueryDR timeout | Trả `CONNECTION_ERROR`, không đánh dấu `FAILED`, giữ `PENDING` để thử lại (Q4) | **PASS** |
| 6 | Refund timeout | Giữ `PENDING_VERIFICATION` (`refundPending=true`), chặn retry mù quáng (`409`), phục hồi qua QueryDR (`AUD-2C-01` — LC2, LC3) | **PASS** |
| 7 | Backend khởi động lại khi đang `PENDING` / `refundPending` | Toàn bộ trạng thái lưu bền vững trong PostgreSQL, không phụ thuộc RAM | **PASS** |
| 8 | VNPay trả phản hồi sai định dạng / sai chữ ký | Trả `INVALID_RESPONSE` / `400`, 0 thay đổi trạng thái DB (Q4, R4) | **PASS** |
| 9 | Hai yêu cầu đồng thời trên 1 giao dịch | Khóa `FOR UPDATE` trên `Invoice`/`Payment`, chỉ 1 thao tác thực thi (C4, R3) | **PASS** |
| 10 | Khách hủy thanh toán lần 1 rồi thanh toán lại | Payment 1 = `FAILED`, Cashier tạo Payment 2 = `PENDING`, IPN chốt `PAID` (LC5) | **PASS** |

---

## 16. Security Findings & Controlled Fix

| Mã | Mức độ | Mô tả | Xử lý | Trạng thái |
|---|---|---|---|---|
| `AUD-2C-01` | **HIGH** | `reconcilePayment()` bỏ qua `QueryDR` khi `Payment=SUCCESS/Invoice=PAID` ngay cả lúc `gatewayResponse.refundPending === true`, khiến giao dịch timeout hoàn tiền không thể phục hồi qua đối soát | Đã sửa tối thiểu trong `paymentGateway.ts` (`'05'/'06' -> REFUNDED`) và `invoice.service.ts` (nhánh `isRefundPendingVerification` + khóa `FOR UPDATE` + `AuditLog`), xác minh bằng `LC2` & `LC3` | **PASS (FIXED)** |
| `AUD-2C-02` | **LOW** | `InvoiceDetailModal.tsx` còn chuỗi tiếng Anh trong ngoặc như `Đã thanh toán (PAID)` | Ghi nhận, không sửa ngoài phạm vi CRITICAL/HIGH | **OPEN (LOW)** |
| `AUD-2C-03` | **LOW** | `reconcileLastCallByTxn` cooldown lưu trong bộ nhớ tiến trình Node.js | Ghi nhận; khuyến nghị chuyển sang Redis khi triển khai đa node Production | **OPEN (LOW)** |

---

## 17. Regression Tests (`PASS`)

- **Lệnh:** `npm test --workspace=server` trên `restaurant_test_db`.
- **Tổng kết:** **40 / 40 test files — 443 / 443 tests PASS — 0 FAIL — 0 SKIP**.
  - Wave 1 Payment/VNPay (7 files): **77 / 77 PASS**
  - Phase 2A VNPay (`merchant_phase2a_vnpay.test.ts`): **15 / 15 PASS**
  - Phase 2B QueryDR & Refund (`merchant_phase2b_querydr_refund.test.ts`): **10 / 10 PASS**
  - Phase 2C Lifecycle & Recovery (`merchant_phase2c_lifecycle_recovery.test.ts`): **5 / 5 PASS**
  - Các module khác của hệ thống (30 files): **336 / 336 PASS**

---

## 18. E2E Tests (`PASS`)

- **Lệnh:** `npx tsx server/scripts/run_merchant_e2e.ts` trên `restaurant_local_db` (`localhost:5173` & `localhost:5000`).
- **Kết quả:** **8 / 8 PASS**, **0 Console Errors**, **0 HTTP 5xx**.

---

## 19. Server Build (`PASS`)

- `npm run build --workspace=server` (`tsc`): **PASS (0 lỗi)**.

---

## 20. Client Build (`PASS`)

- `npm run build --workspace=client` (`tsc && vite build`): **PASS (0 lỗi)**.

---

## 21. Production Isolation (`PASS`)

- Bằng chứng `verify_wave1a_db_safety.ts` sau khi hoàn tất toàn bộ test & E2E:
  - `restaurant_db`: `numbackends = 0`, `tup_inserted = 0`, `tup_updated = 0`, `tup_deleted = 0`.

---

## 22. Git HEAD trước và sau (`PASS`)

- **Trước:** `6a0d1aaf520f82e7ece20022e77027ae47aad694`
- **Sau:** `6a0d1aaf520f82e7ece20022e77027ae47aad694` (không thay đổi).

---

## 23. Merchant Live Readiness (`NEEDS EXTERNAL CONFIRMATION`)

*(Chỉ kiểm toán — không gọi API Live, không tạo giao dịch Live, không in Secret Key)*

| Hạng mục Live Readiness | Trạng thái |
|---|---|
| Merchant Live Credentials (`VNPAY_TMN_CODE`, `VNPAY_HASH_SECRET`) | **NEEDS EXTERNAL CONFIRMATION** |
| Live Payment URL & Live Merchant API URL (`querydr`/`refund`) | **NEEDS EXTERNAL CONFIRMATION** |
| Domain HTTPS công khai cho `VNPAY_RETURN_URL` & IPN (`GET /api/v1/invoices/vnpay/ipn`) | **NEEDS EXTERNAL CONFIRMATION** |
| TLS/HTTPS Certificate, Firewall & Whitelist IP VNPay | **NEEDS EXTERNAL CONFIRMATION** |
| Quyền kích hoạt API `querydr` và `refund` trên tài khoản Merchant VNPay | **NEEDS EXTERNAL CONFIRMATION** |
| Biên bản đối soát thử nghiệm & đầu mối hỗ trợ kỹ thuật VNPay | **NEEDS EXTERNAL CONFIRMATION** |

---

## 24. Danh sách vấn đề còn lại

1. **External (`NEEDS EXTERNAL CONFIRMATION`):** Toàn bộ bộ điều kiện VNPay Live (mục 23) cần xác nhận thực tế với Merchant Portal & VNPay trước khi Go-Live.
2. **Low (`AUD-2C-02`):** Làm sạch chuỗi ngoặc tiếng Anh cũ `(PAID)`/`(PENDING)` trong `InvoiceDetailModal.tsx` ở đợt tinh chỉnh UI sau.
3. **Low (`AUD-2C-03`):** Chuyển `reconcileLastCallByTxn` sang Redis nếu mở rộng backend nhiều instance.

---

## 25. Kết luận nghiệm thu

- **Trạng thái kỹ thuật nội bộ:** **`ACCEPTED — MERCHANT TECHNICAL UAT`**
  - Toàn bộ vòng đời `CREATE PAYMENT → IPN → RETURN → QUERYDR → RECONCILE → REFUND` đạt **PASS**.
  - 0 lỗi `CRITICAL` / `HIGH` còn tồn đọng (`AUD-2C-01` đã khắc phục và kiểm chứng).
  - **40/40 test files (443/443 tests) PASS**, **8/8 Playwright E2E PASS**, **0 Console Errors**, **0 HTTP 5xx**, **2/2 Build PASS**, **0 ghi Production DB**, **Git HEAD bảo toàn**.
- **Trạng thái VNPay Live:** **`VNPay LIVE = NEEDS EXTERNAL CONFIRMATION`** (chưa được phép kết luận `PRODUCTION GO-LIVE READY` cho đến khi hoàn tất mục 23 với VNPay).

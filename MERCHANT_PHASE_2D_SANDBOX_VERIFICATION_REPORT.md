# HƯƠNG VIỆT RMS — MERCHANT MODULE
# PHASE 2D: VNPAY SANDBOX EXTERNAL VERIFICATION & LIVE CUTOVER READINESS REPORT

**Ngày thực hiện:** 04/12/2026  
**Chế độ:** Controlled External Verification — Strict Environment Isolation (Read-Only + Connectivity Audit; 0 thay đổi mã nguồn)  
**Baseline:** Phase 2A + 2B + 2C Accepted  
**Git Baseline & Hiện tại:** `6a0d1aaf520f82e7ece20022e77027ae47aad694`

### Tổng kết phân loại nghiệm thu (Tách biệt rõ từng mức độ bằng chứng)

| Cấp độ nghiệm thu | Trạng thái chính thức | Cơ sở bằng chứng |
|---|---|---|
| **Technical UAT** (`MERCHANT TECHNICAL UAT`) | **ACCEPTED** | Automated Vitest (40/40 files — 443/443 tests), Mock/Unit VNPay 2.1.0, Local UAT Playwright E2E (8/8), Build Server/Client (0 lỗi) |
| **VNPay Sandbox External Verification** | **NEEDS EXTERNAL CONFIRMATION** *(BLOCKED — Chưa có Sandbox Merchant Credentials thật & Public HTTPS IPN)* | DNS & TLS/HTTPS tới `sandbox.vnpayment.vn` đạt `PASS`; đã **DỪNG AN TOÀN** trước Phase D/E/F theo mục V–VI do biến môi trường mới là placeholder cục bộ |
| **VNPay Live** | **NEEDS EXTERNAL CONFIRMATION** | Chưa có Live credentials, Live URL, Public HTTPS IPN, xác nhận từ VNPay |
| **Production Go-Live** | **NOT READY** | Chưa hoàn tất Real Sandbox Verification & hồ sơ Live Cutover |

---

## 1. Configuration Audit (Phase A — Read-Only)

Kiểm tra tệp cấu hình `server/.env.local`, `server/.env`, `.env.example`, `server/src/modules/invoices/paymentGateway.ts` và `server/src/lib/envValidator.ts` (tuyệt đối không in giá trị Secret Key):

| Configuration | Status | Ghi chú kiểm chứng |
|---|---|---|
| Sandbox Terminal Code (`VNPAY_TMN_CODE`) | **CONFIGURED (PLACEHOLDER/LOCAL)** | Có giá trị mẫu nội bộ (len=12 trong `.env.local`), **chưa phải mã Terminal thật do VNPay Sandbox cấp** |
| Sandbox Hash Secret (`VNPAY_HASH_SECRET`) | **CONFIGURED (PLACEHOLDER/LOCAL)** | Có giá trị mẫu nội bộ (len=35 trong `.env.local`), **chưa phải Secret thật do VNPay Sandbox cấp** |
| Sandbox Payment URL (`VNPAY_URL`) | **PASS** | `https://sandbox.vnpayment.vn/paymentv2/vpcpay.html` (chỉ định Sandbox, không gọi Live) |
| Sandbox Merchant API URL (`VNPAY_API_URL`) | **PASS** | `https://sandbox.vnpayment.vn/merchant_webapi/api/transaction` |
| Return URL (`VNPAY_RETURN_URL`) | **PASS (Local UAT) / NOT READY (External)** | `http://localhost:5173/payment/vnpay-return` — hợp lệ cho Local UAT, cần HTTPS domain công khai cho Staging/Live |
| IPN URL (`GET /api/v1/invoices/vnpay/ipn`) | **NOT READY (External)** | Đang chạy trên `localhost:5000`, chưa có Reverse Proxy / Public HTTPS URL để server VNPay gọi vào |
| QueryDR (`vnp_Command=querydr`) | **PASS (Code/Mock)** | Fail-closed khi thiếu `VNPAY_API_URL`/`TMN`/`SECRET`, timeout 10s (`AbortController`), ký & xác minh HMAC-SHA512 |
| Refund (`vnp_Command=refund`, `02`) | **PASS (Code/Mock)** | Chỉ hoàn tiền toàn phần, khóa 2 pha `FOR UPDATE` + `refundPending`, timeout giữ `PENDING_VERIFICATION` |
| Live Credentials (`VNPAY_LIVE_*`) | **MISSING** | Không có credentials Live trong workspace; không có khả năng Sandbox gọi nhầm Live |

**Kiểm tra cô lập môi trường:**
- `MockSandboxGatewayProvider` bị chặn tuyệt đối (fail-closed) khi `NODE_ENV=production` hoặc `APP_ENV=production`.
- `VNPayGatewayProvider` đọc URL hoàn toàn từ `process.env.VNPAY_URL` và `process.env.VNPAY_API_URL`, không có fallback URL cứng hay mock response trên đường chạy thật.

---

## 2. Credentials Status

- `VNPAY_TMN_CODE` (`server/.env.local`): `CONFIGURED (PLACEHOLDER/LOCAL)` — **Không đủ điều kiện tạo giao dịch Sandbox thật trên cổng VNPay**.
- `VNPAY_HASH_SECRET` (`server/.env.local`): `CONFIGURED (PLACEHOLDER/LOCAL)` — **Không đủ điều kiện ký giao dịch thật với VNPay Sandbox**.
- Live Merchant Credentials: `MISSING` (không sử dụng, không gọi API Live).
- **Bảo mật Credentials:** 0 Secret Key bị in ra terminal, log, Frontend, Git hoặc báo cáo này.

---

## 3. Official Documentation Mapping (Phase B — VNPay 2.1.0)

Đối chiếu với tài liệu tích hợp kỹ thuật VNPay v2.1.0 (`sandbox.vnpayment.vn/apis/docs`):

| VNPay Field / Code | Official Meaning (VNPay 2.1.0) | Current Implementation | Result |
|---|---|---|---|
| `vnp_Version` / `vnp_Command` | `2.1.0` / `pay`, `querydr`, `refund` | Đúng chuẩn `2.1.0` và đúng lệnh cho cả 3 API | **PASS** |
| Create Payment Signing | Sắp xếp key A–Z, URL encode (`%20` → `+`), ký HMAC-SHA512 | `encodeVNPayParamValue`, `buildVNPaySignData`, `signVNPayParams` | **PASS** |
| `vnp_Amount` | Số nguyên VND × 100 (không thập phân) | `BigInt(amountVND) * 100n` khi tạo; `parseStrictVNPayAmountToVND` (chia hết cho 100, không `Math.round`) khi nhận | **PASS** |
| `vnp_CreateDate` / `vnp_ExpireDate` | `YYYYMMDDHHmmss` theo GMT+7 (`Asia/Ho_Chi_Minh`) | `formatVNPayDateGMT7()` (+15 phút cho `vnp_ExpireDate`) | **PASS** |
| `vnp_TxnRef` / `vnp_TmnCode` | Mã tham chiếu đơn hàng duy nhất / Mã điểm bán Merchant | `Invoice.invoiceNumber` (`@unique`) / kiểm tra khớp tuyệt đối `VNPAY_TMN_CODE` | **PASS** |
| `vnp_ResponseCode` (IPN/Return) | `00` = Thành công; các mã khác (vd `24` = khách hủy) = Không thành công | Kiểm tra `vnp_ResponseCode === '00'` VÀ `vnp_TransactionStatus === '00'` | **PASS** |
| IPN Response Mapping | HTTP 200 JSON `{ RspCode, Message }`: `00`, `01`, `02`, `04`, `97`, `99` | Trả đúng HTTP 200 & mã `00`/`01`/`02`/`04`/`97`/`99` | **PASS** |
| QueryDR Request & Response Hash | Pipe-delimited HMAC-SHA512 (9 trường request / 15 trường response) | `signVNPayQueryDRRequest` & `verifyVNPayQueryDRResponse` đúng thứ tự 9/15 trường | **PASS** |
| Refund Request & Response Hash | Pipe-delimited HMAC-SHA512 (13 trường request / 13 trường response) | `signVNPayRefundRequest` & `verifyVNPayRefundResponse` đúng thứ tự 13/13 trường | **PASS** |
| `vnp_TransactionType` | `01` = Thanh toán, `02` = Hoàn trả toàn phần, `03` = Hoàn trả một phần | Cố định `'02'` (Full Refund only) đúng phạm vi Phase 2B | **PASS** |
| `vnp_TransactionStatus` (`00`, `01`, `02`, `04`, `07`, `09`) | `00` Thành công; `01` Chưa hoàn tất; `02` Lỗi; `04` GD đảo; `07` Nghi ngờ gian lận; `09` Hoàn trả bị từ chối | Ánh xạ `00 -> SUCCESS`, `01 -> PENDING`, `02/04/07/09 -> FAILED` | **PASS** |
| **`vnp_TransactionStatus` (`05`, `06`)** | **`05` = VNPay đang xử lý GD hoàn tiền; `06` = VNPay đã gửi yêu cầu hoàn tiền sang Ngân hàng** *(đang xử lý/chờ ngân hàng quyết toán, chưa phải trạng thái hoàn tất cuối cùng của ngân hàng)* | Hiện `queryTransaction()` ánh xạ `['05', '06'] -> REFUNDED` để chốt `REFUNDED` khi phục hồi `AUD-2C-01` | **NEEDS EXTERNAL CONFIRMATION** *(Cần xác nhận với chính sách kế toán Merchant & phản hồi Sandbox thật xem `05`/`06` nên chốt `REFUNDED` ngay hay giữ trạng thái trung gian chờ đối soát ngân hàng; không tự ý sửa theo suy đoán)* |

---

## 4. Sandbox Connectivity (Phase C — Real Network Check)

Kiểm tra trực tiếp từ máy chủ cục bộ tới hạ tầng VNPay Sandbox (chỉ kiểm tra DNS & TLS/HTTPS, không gọi Live, không gửi giao dịch giả):

| Hạng mục | Endpoint / Host | Kết quả thực tế | Phân loại |
|---|---|---|---|
| DNS Resolution | `sandbox.vnpayment.vn` | `A 103.220.84.173` | **PASS (Real Network)** |
| Payment Gateway TLS/HTTPS | `https://sandbox.vnpayment.vn/paymentv2/vpcpay.html` (`HEAD`) | `HTTP 200` (TLS handshake thành công) | **PASS (Real Network)** |
| Merchant API TLS/HTTPS | `https://sandbox.vnpayment.vn/merchant_webapi/api/transaction` (`HEAD`) | `HTTP 405 Method Not Allowed` (TLS handshake thành công, endpoint tồn tại & yêu cầu `POST` JSON) | **PASS (Real Network)** |
| Authenticated Sandbox API Call | Yêu cầu `VNPAY_TMN_CODE` & `VNPAY_HASH_SECRET` thật | **DỪNG AN TOÀN** do chỉ có placeholder cục bộ | **NEEDS EXTERNAL CONFIRMATION** |

---

## 5. Create Payment Evidence (Phase D)

- **Automated / Mock / Local UAT:** **PASS** (`merchant_phase2a_vnpay.test.ts` A1–A5, B1–B4; `run_merchant_e2e.ts` Check #1).
- **Real Sandbox Transaction:** **NEEDS EXTERNAL CONFIRMATION** *(Chưa thực hiện vì thiếu Sandbox Merchant credentials thật; đã dừng theo nguyên tắc an toàn mục V–VI)*.

---

## 6. IPN Evidence (Phase D)

- **Automated / Mock / Local UAT:** **PASS** (`merchant_phase2a_vnpay.test.ts` C1–C4; `run_merchant_e2e.ts` Check #4 — `RspCode: '00'`, DB `Invoice=PAID`, `Payment=SUCCESS`, `AuditLog` nguyên tử).
- **Real Sandbox IPN Callback từ server VNPay:** **NEEDS EXTERNAL CONFIRMATION** *(Chưa có Public HTTPS IPN URL và Sandbox credentials thật; không dùng kết quả Return trình duyệt để kết luận IPN)*.

---

## 7. Return Evidence (Phase D)

- **Automated / Local UAT:** **PASS** (`merchant_phase2a_vnpay.test.ts` D1–D2; `run_merchant_e2e.ts` Check #3, #4, #5 — chỉ đọc, 0 ghi DB/AuditLog).
- **Real Sandbox Redirect Return:** **NEEDS EXTERNAL CONFIRMATION** *(Phụ thuộc giao dịch Sandbox thật tại mục 5)*.

---

## 8. QueryDR Evidence (Phase E)

- **Automated / Mock Test:** **PASS** (`merchant_phase2b_querydr_refund.test.ts` Q1–Q5; `merchant_phase2c_lifecycle_recovery.test.ts` LC2–LC4).
- **Real Sandbox QueryDR Response:** **NEEDS EXTERNAL CONFIRMATION** *(Chưa có giao dịch Sandbox thật & Sandbox credentials thật để gửi `POST querydr`)*.

---

## 9. Refund Evidence (Phase F)

- **Automated / Mock Test:** **PASS** (`merchant_phase2b_querydr_refund.test.ts` R1–R4; `merchant_phase2c_lifecycle_recovery.test.ts` LC1–LC3).
- **Real Sandbox Refund Response:** **NEEDS EXTERNAL CONFIRMATION** *(Chưa có giao dịch Sandbox thật đã `PAID` và quyền `refund` được VNPay kích hoạt trên tài khoản Sandbox)*.

---

## 10. Database Consistency

- **Local UAT DB (`restaurant_local_db`):** **PASS** (đã xác minh ở Phase 2C: `paidWithoutSuccess = 0`, `amountMismatch = 0`, `multiSuccess = 0`, `multiRefund = 0`, `stuckRefundPending = 0`; Phase 2D không ghi thêm dữ liệu).
- **Automated Test DB (`restaurant_test_db`):** **PASS** (xác minh xuyên suốt 107 test Merchant/Payment).

---

## 11. AuditLog Verification

- **Automated / Local UAT:** **PASS** — ghi nguyên tử trong cùng transaction cho `WEBHOOK_PAYMENT_SUCCESS`, `RECONCILE_PAYMENT_SUCCESS/FAILED/CHECKED`, `RECONCILE_REFUND_CONFIRMED/NOT_APPLIED`, `VNPAY_REFUND_SUCCESS/PENDING_VERIFICATION/FAILED`; 0 ghi trên Return URL; 0 rò rỉ Secret Key.

---

## 12. Security Verification (Phase G)

- **Automated / Local UAT:** **PASS** (đã kiểm chứng đầy đủ 12 hạng mục bảo mật ở Phase 2A–2C: IPN trùng, sai chữ ký, sai Amount, sai TMN, Return giả mạo, QueryDR timeout, Refund timeout, 2 Refund đồng thời, callback trễ, sai branch, sai quyền 8 vai trò, giao dịch terminal).
- **Real Sandbox / Live Attack Surface:** Không thực hiện gây lỗi trên Live; các kịch bản trên Sandbox thật chờ credentials thật.

---

## 13. Regression Results

- **Baseline Phase 2C (0 thay đổi mã nguồn trong Phase 2D):** **PASS**
  - Wave 1 Payment/VNPay: **77 / 77 PASS**
  - Phase 2A VNPay: **15 / 15 PASS**
  - Phase 2B QueryDR & Refund: **10 / 10 PASS**
  - Phase 2C Lifecycle & Failure Recovery: **5 / 5 PASS**
  - Toàn bộ Backend Vitest (`npm test --workspace=server` trên `restaurant_test_db`): **40 / 40 files — 443 / 443 tests PASS — 0 FAIL — 0 SKIP**.

---

## 14. E2E Results

- **Local UAT Playwright E2E (`run_merchant_e2e.ts` trên `restaurant_local_db`, 0 thay đổi code trong Phase 2D):** **8 / 8 PASS**, **0 Console Errors**, **0 HTTP 5xx**.

---

## 15. Build Results

- **Server TypeScript (`npm run build --workspace=server`):** **PASS (0 lỗi)**.
- **Client TypeScript & Vite Production Build (`npm run build --workspace=client`):** **PASS (0 lỗi)**.

---

## 16. Production Isolation

- Xác minh trực tiếp bằng `verify_wave1a_db_safety.ts` trong Phase 2D:
  - `restaurant_db`: `numbackends = 0`, `tup_inserted = 0`, `tup_updated = 0`, `tup_deleted = 0` (**0 thao tác ghi**).

---

## 17. Git Status

- **Git HEAD trước & sau Phase 2D:** `6a0d1aaf520f82e7ece20022e77027ae47aad694` (không thay đổi; 0 commit/push/reset/checkout/clean/stash).
- **Thay đổi trong Phase 2D:** Chỉ tạo mới báo cáo `MERCHANT_PHASE_2D_SANDBOX_VERIFICATION_REPORT.md` (0 chỉnh sửa mã nguồn).

---

## 18. Live Cutover Readiness Checklist (Phase H — Đánh giá, không triển khai)

| # | Hạng mục hạ tầng & vận hành Live | Trạng thái | Ghi chú |
|---|---|---|---|
| 1 | Live Terminal Code (`VNPAY_TMN_CODE`) | **NEEDS EXTERNAL CONFIRMATION** | Chưa được VNPay cấp / chưa cấu hình |
| 2 | Live Hash Secret (`VNPAY_HASH_SECRET`) | **NEEDS EXTERNAL CONFIRMATION** | Chưa được VNPay cấp / chỉ lưu qua secret manager khi lên Live |
| 3 | Live Payment URL (`VNPAY_URL`) & Live API URL (`VNPAY_API_URL`) | **NEEDS EXTERNAL CONFIRMATION** | Chưa xác nhận URL Live chính thức trong hợp đồng Merchant |
| 4 | Live Return URL (`VNPAY_RETURN_URL`) HTTPS | **NOT READY** | Hiện đang là `http://localhost:5173/payment/vnpay-return` |
| 5 | Live Public IPN URL (`https://<domain>/api/v1/invoices/vnpay/ipn`) | **NOT READY** | Chưa triển khai domain HTTPS công khai & Reverse Proxy |
| 6 | TLS/HTTPS Certificate & DNS Production | **NOT READY** | Phụ thuộc hạ tầng triển khai Production |
| 7 | Firewall / Outbound tới VNPay & Inbound IPN Whitelist | **NEEDS EXTERNAL CONFIRMATION** | Cần cấu hình theo dải IP chính thức từ VNPay |
| 8 | Kích hoạt tài khoản Merchant, quyền `querydr` & quyền `refund` | **NEEDS EXTERNAL CONFIRMATION** | Cần biên bản kích hoạt từ VNPay |
| 9 | Quy trình đối soát & xử lý giao dịch treo (`PENDING` / `PENDING_VERIFICATION`) | **READY (Technical)** | Đã có API `reconcile`, cơ chế phục hồi `AUD-2C-01` & giao diện Thu ngân |
| 10 | Quy trình hoàn tiền toàn phần & phân quyền `payments.refund` | **READY (Technical)** | Đã khóa 2 pha chống double refund, AuditLog nguyên tử, chặn `CASHIER` |
| 11 | Monitoring, Alerting (IPN fail/timeout, `PENDING_VERIFICATION` kéo dài) | **NOT READY** | Cần cấu hình cảnh báo tập trung (Sentry/Prometheus/Pager) trước Go-Live |
| 12 | Backup & Recovery PostgreSQL | **NEEDS EXTERNAL CONFIRMATION** | Cần xác nhận lịch backup tự động & kiểm thử restore trên hạ tầng Production |

---

## 19. Outstanding Issues

1. **BLOCKER cho Real Sandbox Verification:** Cần cung cấp `VNPAY_TMN_CODE` & `VNPAY_HASH_SECRET` Sandbox thật (từ VNPay Sandbox Merchant Portal) và một Public HTTPS Callback URL (ví dụ staging HTTPS hoặc tunnel có TLS) để chạy Phase D/E/F với giao dịch Sandbox thật.
2. **Xác nhận nghiệp vụ mã `05`/`06` (Phase B):** Xác nhận với VNPay & kế toán Merchant xem `vnp_TransactionStatus = '05'` (VNPay đang xử lý hoàn tiền) và `'06'` (VNPay đã gửi ngân hàng) có được phép chốt `REFUNDED` ngay trên RMS hay cần trạng thái trung gian chờ xác nhận ngân hàng.
3. **BLOCKER cho Live Cutover:** Hoàn tất toàn bộ mục 1–8, 11–12 trong bảng Live Cutover Checklist (mục 18).

---

## 20. Final Acceptance

- **`MERCHANT TECHNICAL UAT = ACCEPTED`** (bảo toàn 100% kết quả Phase 2A–2C: 443/443 Backend tests PASS, 8/8 E2E PASS, 2/2 Builds PASS, 0 ghi `restaurant_db`, Git HEAD không đổi).
- **`VNPAY SANDBOX EXTERNAL VERIFICATION = NEEDS EXTERNAL CONFIRMATION`** (DNS & TLS/HTTPS `sandbox.vnpayment.vn` đạt `PASS`; giao dịch Sandbox thật, IPN thật, QueryDR thật và Refund thật dừng an toàn chờ Sandbox credentials thật & Public HTTPS IPN URL).
- **`VNPAY LIVE = NEEDS EXTERNAL CONFIRMATION`**
- **`PRODUCTION GO-LIVE READY = NOT READY`**

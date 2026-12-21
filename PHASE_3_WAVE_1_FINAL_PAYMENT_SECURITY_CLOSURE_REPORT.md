# HƯƠNG VIỆT RMS — PHASE 3 / WAVE 1 FINAL CLOSURE REPORT
# PAYMENT SECURITY HARDENING (`DEF-SEC-01` & `DEF-SEC-02`)
## FINAL INDEPENDENT VERIFICATION & CLOSURE RECORD

---

## 1. THÔNG TIN DỰ ÁN (PROJECT IDENTIFICATION)

- **Dự án:** Hệ thống Quản lý Nhà hàng & Đặt bàn Trực tuyến Hương Việt RMS
- **Project Root:** `E:\Hệ thống quản lý nhà hàng và đặt bàn trực tuyến`
- **Phạm vi đóng hồ sơ:** Phase 3 / Wave 1 — Payment Security Hardening (`Wave 1A`, `1A.1`, `1A.2A`, `1A.2B`, `1A.2C`, `1A.2D`, `Wave 1 Final Audit`)
- **Database kiểm thử:** `restaurant_test_db` — PostgreSQL 16.15 (Port `5432`)
- **Database Production:** `restaurant_db` — `STRICT READ-ONLY / ZERO WRITE`
- **Thời điểm đóng hồ sơ:** 2026-12-01

---

## 2. BASE GIT HEAD

- **Base Git HEAD:** `6a0d1aaf520f82e7ece20022e77027ae47aad694` (branch `master`) — **bảo toàn nguyên vẹn 100%**.

---

## 3. TRẠNG THÁI GIT TRƯỚC / SAU WAVE 1 FINALIZATION

| Chỉ số | Trước Wave 1A.2C | Sau Wave 1A.2D & Final Audit (trước khi tạo 2 báo cáo cuối) | Kết luận |
|---|---|---|---|
| `git rev-parse HEAD` | `6a0d1aaf520f82e7ece20022e77027ae47aad694` | `6a0d1aaf520f82e7ece20022e77027ae47aad694` | Không đổi |
| `git status --porcelain` count | `256` | `259` (+3: `server/tests/setup.ts`, `wave1a2c_protocol_env_hardening.test.ts`, `wave1a2d_audit_realtime.test.ts`) | Đúng phạm vi |
| Thao tác cấm (`commit`, `push`, `reset`, `clean`, `checkout`, `stash`) | 0 | 0 | An toàn tuyệt đối |
| Prisma schema / migrations / Frontend source | Nguyên vẹn | Nguyên vẹn | Không chạm |

---

## 4. TÓM TẮT WAVE 1A.2A (CRITICAL PAYMENT STATE & BRANCH AUTH)

- **`C-2` (`FIXED_VERIFIED`):** Khóa toàn bộ `Payment` thuộc hóa đơn bằng `SELECT ... FOR UPDATE`; chặn hồi sinh `Payment` trạng thái `FAILED`/`REFUNDED` sang `SUCCESS`; cấm tạo `Payment` mới thay thế payment terminal; từ chối an toàn mọi trạng thái `Invoice`/`Payment` không đồng bộ.
- **`E-2` (`FIXED_VERIFIED`):** Triển khai `assertReconcileBranchAccess` fail-closed; xóa role `'ADMIN'` không tồn tại; chỉ `SUPER_ADMIN` truy cập xuyên chi nhánh; mọi vai trò khác bắt buộc `callerBranchId` và `targetBranchId` non-null khớp nhau, chỉ lấy danh tính từ `req.user`.
- **`E-1` (`FIXED_VERIFIED`):** Chuyển endpoint đối soát chính sang `POST /api/v1/invoices/reconcile/:transactionCode` với quyền riêng `payments.reconcile` (`SUPER_ADMIN`, `MANAGER`, `CASHIER`); tách `GET /api/v1/invoices/reconcile/:transactionCode` thành `getPaymentStatus` chỉ đọc (`payments.read`, 0 gọi gateway, 0 side effect).

---

## 5. TÓM TẮT WAVE 1A.2B (AMOUNT INTEGRITY, CONSISTENCY & CONCURRENCY)

- **`B-2` (`FIXED_VERIFIED`):** Loại bỏ `Math.round`; thêm `parseStrictVNPayAmountToVND` (BigInt, nguyên dương an toàn, bắt buộc `% 100n === 0n`) và `normalizeExactDecimalString` so sánh chuỗi Decimal chính xác.
- **`B-3` (`PARTIALLY_FIXED` / Contract `FIXED_VERIFIED` + `NEEDS_EXTERNAL_CONFIRMATION`):** Bắt buộc cấu hình cả `VNPAY_TMN_CODE` & `VNPAY_HASH_SECRET` (fail-closed, không log secret); bắt buộc `vnp_TransactionStatus === '00'` đi kèm `vnp_ResponseCode === '00'`. Giữ `NEEDS_EXTERNAL_CONFIRMATION` cho tài liệu Merchant VNPay thực tế.
- **`C-1` (`FIXED_VERIFIED`):** Giữ nguyên unique index `Payment_transactionCode_key`; ánh xạ chính xác Prisma `P2002` trên `transactionCode` $\rightarrow$ `ConflictError` (**HTTP 409** `Duplicate transactionCode conflict`) mà không nuốt lỗi nội bộ hay map nhầm lỗi DB/constraint khác; kiểm chứng bằng real PostgreSQL concurrency test (2 hóa đơn độc lập tranh chấp cùng 1 `transactionCode`).
- **`C-3` (`FIXED_VERIFIED`):** Đối chiếu `gateway.name` (từ `getPaymentGateway`, không tin body) với `Invoice.paymentMethod` (`VNPAY -> VNPAY`, `MOCK_SANDBOX -> BANK_TRANSFER` ngoài Production; `CASH`/`MOMO`/`CREDIT_CARD`/null bị chặn fail-closed).
- **`C-4` (`ALREADY_FIXED` — VERIFIED):** Đã xử lý hoàn chỉnh từ Wave 1A.2A; kiểm chứng lại toàn bộ ma trận 7 kịch bản (PASS trước và sau patch 1A.2B).
- **`E-3` (`FIXED_VERIFIED`):** Nhánh reconcile `FAILED` bắt buộc `verified === true`, khớp `transactionCode` & `invoiceNumber`, khóa cả `Invoice` và `Payment` (`FOR UPDATE`), chỉ cập nhật khi đang `PENDING`.
- **`E-4` (`FIXED_VERIFIED`):** Đọc và so sánh lại `lockedInv.finalAmount` (Decimal chính xác, không `Math.round`) **sau** khi giữ khóa `SELECT ... FOR UPDATE`.

---

## 6. TÓM TẮT WAVE 1A.2C (VNPay HPP/PAYLOAD, SIGNATURE SEPARATION, ENV & SECRET)

- **`B-1` (`PARTIALLY_FIXED` — `NEEDS_EXTERNAL_CONFIRMATION`):**
  - Đã triển khai & xác minh phần bảo vệ payload an toàn (`validateScalarWebhookPayload`): từ chối top-level array, non-object, mọi giá trị mảng (HTTP Parameter Pollution) và nested object cho cả VNPay lẫn Sandbox.
  - Do không có tài liệu chính thức VNPay Merchant 2.1.0 trong repo và tìm kiếm web chỉ cho nguồn blog bên thứ ba, **tuân thủ nghiêm quy tắc không suy đoán**: **không** tự đổi `%20` sang `+`, **không** tự đổi `POST` sang `GET`, **không** tự lọc bỏ tham số. Phần protocol live VNPay 2.1.0 được đánh dấu tường minh `NEEDS_EXTERNAL_CONFIRMATION`.
- **`B-4` (`FIXED_VERIFIED`):** Tách tuyệt đối nguồn chữ ký theo gateway ở cả `invoice.controller.ts` và `paymentGateway.ts`: VNPay chỉ dùng `payload.vnp_SecureHash` (không đọc và không bị ghi đè bởi `x-signature`); Sandbox chỉ dùng `x-signature`/`payload.signature` (không đọc `vnp_SecureHash`); từ chối header `x-signature` trùng lặp.
- **`A-1` (`FIXED_VERIFIED`):** Chuẩn hóa `isProductionRuntime()` không phân biệt hoa-thường + hỗ trợ alias `production`/`prod` (đồng bộ cả `envValidator.ts`); bổ sung `isMockSandboxAllowed()` fail-closed chặn Mock/Sandbox ở Production, Staging, môi trường rỗng và môi trường không xác định.
- **`A-2` (`FIXED_VERIFIED`):** Xóa bỏ hoàn toàn hardcoded default `SANDBOX_WEBHOOK_SECRET` trong `paymentGateway.ts`; `getValidatedSandboxWebhookSecret()` từ chối secret thiếu, rỗng, có whitespace, chuỗi mặc định cũ, hoặc trùng `VNPAY_HASH_SECRET`; bộ test Vitest tự sinh secret ngẫu nhiên 256-bit theo phiên chạy tại `server/tests/setup.ts`.

---

## 7. TÓM TẮT WAVE 1A.2D (AUDITLOG ATOMICITY, KDS PRESERVATION & REALTIME)

- **`D-1` (`FIXED_VERIFIED` với ghi chú `NEEDS_BUSINESS_DECISION` về đóng phiên khi còn món mở):**
  - `processGatewayWebhook` ghi `AuditLog` (`WEBHOOK_PAYMENT_SUCCESS`, `userId: null`, `userEmail: 'system:webhook:<gateway>'`, chứa `gateway`, `transactionCode`, `invoiceNumber`, `branchId`, `amount`, `pendingKitchenItemCount`, 0 secret); retry idempotent không tạo AuditLog trùng.
  - **Quy tắc Order/KDS:** Cả `processGatewayWebhook` và `reconcilePayment` **tuyệt đối không** sửa trạng thái `Order`/`OrderItem`/KDS (món `COOKING`/`PENDING`/`READY` giữ nguyên trạng thái bếp).
- **`D-2` (`FIXED_VERIFIED`):**
  - Cả `processGatewayWebhook` (`WEBHOOK_PAYMENT_SUCCESS`) và `reconcilePayment` (`RECONCILE_PAYMENT_SUCCESS` kèm `userId`/`userEmail` từ `req.user`, `RECONCILE_PAYMENT_FAILED`) đều ghi `tx.auditLog.create` **bên trong cùng `prisma.$transaction`**; nếu ghi `AuditLog` lỗi $\rightarrow$ rollback toàn bộ `Payment`/`Invoice`/`ServiceSession`/`RestaurantTable` và không phát realtime event (đã chứng minh bằng test `D2-2`).
  - Lỗi bảo mật bị từ chối được ghi độc lập qua `logger.warn`/`logger.error` (không ghi trong transaction bị rollback).
- **`D-3` (`FIXED_VERIFIED` — ghi chú giới hạn after-commit chưa có Outbox):**
  - Thứ tự khóa nhất quán `Invoice -> Payment -> ServiceSession` (`FOR UPDATE`) trên cả webhook và reconcile; đọc `tableId`, `branchId`, `openedById`, `table.code` từ bản ghi đã khóa bên trong `tx`.
  - `realtimeEvents.notifyPaymentCompleted` trong `socket.ts` làm sạch payload (không lộ `gatewayResponse`/secret) và chỉ phát vào phòng **branch-scoped** (`room_cashier_${branchId}`, `room_admin_${branchId}`, `room_waiter_${branchId}`, `room_reception_${branchId}`) khi có `branchId`, chỉ gọi **sau commit** và **không phát** khi rollback / idempotent / 403.

---

## 8. FINAL DEF MATRIX (17 PHÁT HIỆN WAVE 1)

| DEF | Nội dung | File / Line hiện hành | Trạng thái trước | Patch đã thực hiện | Test Evidence | Trạng thái sau | Rủi ro còn lại |
| :--- | :--- | :--- | :---: | :--- | :--- | :---: | :--- |
| **A-1** | Production environment detection | `paymentGateway.ts:47-69`, `envValidator.ts:65-69` | `PARTIALLY_VERIFIED` | Case-insensitive `production`/`prod` + fail-closed `isMockSandboxAllowed()` chặn staging/rỗng/unknown | `wave1a2c` `A1-1`, `A1-2` PASS | **`FIXED_VERIFIED`** | Thấp (phụ thuộc env deployment đúng chuẩn) |
| **A-2** | Sandbox secret hardening | `paymentGateway.ts:75-83`, `tests/setup.ts:10-13` | `PARTIALLY_VERIFIED` | Xóa hardcoded secret khỏi production code; reject missing/empty/whitespace/shared `VNPAY_HASH_SECRET` | `wave1a2c` `A2-1` PASS | **`FIXED_VERIFIED`** | Không |
| **B-1** | VNPay 2.1.0 protocol & HPP | `paymentGateway.ts:88-107, 452-463` | `NEEDS_EXTERNAL_CONFIRMATION` | Chặn HPP array & nested object (`validateScalarWebhookPayload`); không tự suy đoán `%20/+` hay `GET/POST` | `wave1a2c` `B1-1`, `B1-2` PASS | **`PARTIALLY_FIXED` (`NEEDS_EXTERNAL_CONFIRMATION`)** | Chờ tài liệu chính thức VNPay 2.1.0 & Merchant contract (`+` vs `%20`, `GET` IPN, `RspCode`) |
| **B-2** | VNPay & VND amount integrity | `paymentGateway.ts:130-241, 505-510`, `invoice.service.ts:714-750` | `PARTIALLY_VERIFIED` | `parseStrictVNPayAmountToVND` (BigInt `% 100n === 0n`) + `normalizeExactDecimalString`, bỏ `Math.round` | `wave1a2b` `B2-1`, `B2-2` PASS | **`FIXED_VERIFIED`** | Không |
| **B-3** | VNPay Merchant config & `vnp_TransactionStatus` | `paymentGateway.ts:468-520` | `PARTIALLY_VERIFIED` | Bắt buộc cả `VNPAY_TMN_CODE` & `VNPAY_HASH_SECRET` (fail-closed) + bắt buộc `vnp_TransactionStatus === '00'` | `wave1a2b` `B3-1`, `B3-2` PASS | **`PARTIALLY_FIXED` (`NEEDS_EXTERNAL_CONFIRMATION`)** | Chờ xác nhận live VNPay Merchant credentials & bảng mã chính thức |
| **B-4** | Signature source separation | `invoice.controller.ts:69-89`, `paymentGateway.ts:323, 483` | `PARTIALLY_VERIFIED` | VNPay chỉ đọc `vnp_SecureHash`; Sandbox chỉ đọc `x-signature`/`payload.signature`; chặn duplicate header | `wave1a2c` `B4-1`, `B4-2` PASS | **`FIXED_VERIFIED`** | Không |
| **C-1** | `transactionCode` concurrency & `P2002` | `invoice.service.ts:914-960` | `PARTIALLY_VERIFIED` | Map chính xác `P2002` trên `transactionCode` $\rightarrow$ `ConflictError` 409; giữ unique index & log lỗi nội bộ | `wave1a2b` `C1-1` (PG real concurrency), `C1-2` PASS | **`FIXED_VERIFIED`** | Không |
| **C-2** | Payment terminal state (`FAILED`/`REFUNDED`) | `invoice.service.ts:620-775` | `NOT_FIXED` | Khóa `Payment FOR UPDATE`; cấm hồi sinh `FAILED`/`REFUNDED`; cấm thay thế terminal; chặn desync | `wave1a2a` `C2-1..C2-7` PASS | **`FIXED_VERIFIED`** | Không |
| **C-3** | Gateway vs `Invoice.paymentMethod` | `invoice.service.ts:606-618, 932-944` | `PARTIALLY_VERIFIED` | Mapping fail-closed `VNPAY -> VNPAY`, `MOCK_SANDBOX -> BANK_TRANSFER`, từ chối `CASH`/`MOMO`/null | `wave1a2b` `C3-1..C3-3` PASS | **`FIXED_VERIFIED`** | Không |
| **C-4** | `PAID` idempotency reference | `invoice.service.ts:660-700` | `PARTIALLY_VERIFIED` | Đã xử lý đầy đủ ở Wave 1A.2A; re-verified ở 1A.2B | `wave1a2a` `C2-4,C2-5`, `wave1a2b` `C4-1,C4-2` PASS | **`ALREADY_FIXED` (VERIFIED)** | Không |
| **D-1** | Webhook audit & Order/KDS consistency | `invoice.service.ts:803-880` | `PARTIALLY_VERIFIED` | Ghi `WEBHOOK_PAYMENT_SUCCESS` (actor hệ thống); giữ nguyên `Order`/`OrderItem`/KDS; đếm `pendingKitchenItemCount` | `wave1a2d` `D1-1` PASS | **`FIXED_VERIFIED`** | `NEEDS_BUSINESS_DECISION`: có chặn đóng bàn khi còn món `COOKING` hay không |
| **D-2** | AuditLog atomicity | `invoice.service.ts:852-875, 1170-1197, 1310-1340` | `PARTIALLY_VERIFIED` | Ghi `tx.auditLog.create` trong cùng `prisma.$transaction`; lỗi audit rollback toàn bộ; tách actor webhook vs user | `wave1a2d` `D2-1`, `D2-2` PASS | **`FIXED_VERIFIED`** | Riêng `refundInvoice` nằm ngoài phạm vi Wave 1 (chuyển Wave 2) |
| **D-3** | Reconciliation lock & branch-scoped realtime | `invoice.service.ts:1270-1402`, `socket.ts:224-262` | `PARTIALLY_VERIFIED` | Lock order `Invoice -> Payment -> ServiceSession`; đọc `tableId` sau khóa; emit after-commit branch-scoped & sanitized | `wave1a2d` `D3-1`, `D3-2` PASS | **`FIXED_VERIFIED`** | Process crash giữa DB commit và Socket emit (chưa có Outbox — ghi nhận ở Wave 2) |
| **E-1** | Reconciliation HTTP method & permission | `invoice.routes.ts:36-50`, `permissions.ts:54,104,162`, `invoice.controller.ts:95-135` | `NOT_FIXED` | `POST /reconcile/:transactionCode` + `payments.reconcile`; `GET` chỉ read-only `getPaymentStatus` (0 side effect) | `wave1a2a` `E1-1..E1-6` PASS | **`FIXED_VERIFIED`** | Xác nhận nghiệp vụ quyền `CASHIER` vs `MANAGER` |
| **E-2** | Branch authorization fail-closed | `invoice.service.ts:980-993` | `NOT_FIXED` | Xóa role `'ADMIN'`; bắt buộc `callerBranchId === targetBranchId` (fail-closed khi null); chỉ lấy từ `req.user` | `wave1a2a` `E2-0..E2-7` PASS | **`FIXED_VERIFIED`** | Không |
| **E-3** | Reconcile `FAILED` reference validation | `invoice.service.ts:1132-1202` | `PARTIALLY_VERIFIED` | Bắt buộc `verified === true`, khớp `transactionCode` & `invoiceNumber`, khóa `Invoice` + `Payment FOR UPDATE` | `wave1a2b` `E3-1`, `E3-2` PASS | **`FIXED_VERIFIED`** | Không |
| **E-4** | Post-lock exact amount check | `invoice.service.ts:1260-1267` | `PARTIALLY_VERIFIED` | So sánh `normalizeExactDecimalString(lockedInv.finalAmount)` sau `SELECT ... FOR UPDATE`, không `Math.round` | `wave1a2b` `E4-1`, `E4-2` PASS | **`FIXED_VERIFIED`** | Không |

### Final Audit Toàn Bộ Payment Entry Points (Phần 4.1 — READ-ONLY)
Quét toàn bộ `server/src/` xác nhận:
- Mọi thao tác ghi vào bảng `Invoice` và `Payment` chỉ tồn tại trong `server/src/modules/invoices/invoice.service.ts` (`forecast.service.ts`, `reports.service.ts`, `search.service.ts` chỉ đọc `findMany`).
- 2 callsite duy nhất của `getPaymentGateway()` là `processGatewayWebhook` và `reconcilePayment`.
- Các luồng ngoài phạm vi `DEF-SEC-01/02` (`processPayment` & `refundInvoice` trong `invoice.service.ts`) vẫn còn các hạng mục đã ghi nhận cho Wave 2 (`DEF-SEC-03`, `DEF-SEC-04`, `DEF-POS-01`, `DEF-POS-02`, `DEF-DB-01`, `refundInvoice` AuditLog atomicity).

---

## 9. DANH SÁCH FILE ĐÃ THAY ĐỔI / TẠO MỚI TOÀN WAVE 1

| File | Hành động | Đợt | Trạng thái |
|---|---|---|---|
| `server/src/modules/invoices/paymentGateway.ts` | Modified | 1A, 1A.2B, 1A.2C | Verified |
| `server/src/modules/invoices/invoice.service.ts` | Modified | 1A, 1A.2A, 1A.2B, 1A.2D | Verified |
| `server/src/modules/invoices/invoice.routes.ts` | Modified | 1A.2A | Verified |
| `server/src/modules/invoices/invoice.controller.ts` | Modified | 1A.2A, 1A.2C, 1A.2D | Verified |
| `server/src/lib/permissions.ts` | Modified | 1A.2A | Verified |
| `server/src/lib/envValidator.ts` | Modified | 1A.2C | Verified |
| `server/src/realtime/socket.ts` | Modified | 1A.2D | Verified |
| `docs/API_DOCUMENTATION.md` | Modified | 1A.2A | Verified |
| `server/tests/setup.ts` | Modified | 1A.2C | Verified |
| `server/tests/wave1a_payment_security.test.ts` | Created | 1A, 1A.2A, 1A.2B | 14/14 PASS |
| `server/tests/wave1a2a_payment_hardening.test.ts` | Created | 1A.2A, 1A.2B | 21/21 PASS |
| `server/tests/wave1a2b_payment_consistency.test.ts` | Created | 1A.2B | 15/15 PASS |
| `server/tests/wave1a2c_protocol_env_hardening.test.ts` | Created | 1A.2C | 7/7 PASS |
| `server/tests/wave1a2d_audit_realtime.test.ts` | Created | 1A.2D | 5/5 PASS |
| `server/tests/deep_verification_release.test.ts` | Modified | 1A, 1A.2B (HMAC sig + `BANK_TRANSFER` fixture) | PASS |
| `server/tests/payment_consistency_advanced.test.ts` | Modified | 1A, 1A.2A, 1A.2B (HMAC sig + exact dup `txnCode` + `BANK_TRANSFER` fixture) | PASS |

---

## 10. BẰNG CHỨNG TEST RED $\rightarrow$ GREEN

| Wave | Suite chuyên biệt | Baseline RED (trước patch) | Sau patch (GREEN, `REQUIRE_PERSISTENT_DB=true`) |
|---|---|---|---|
| Wave 1A | `wave1a_payment_security.test.ts` | Xác nhận lỗ hổng gốc DEF-SEC-01/02 | **14/14 PASS** |
| Wave 1A.2A | `wave1a2a_payment_hardening.test.ts` | **18/20 FAIL** + `E2-0` FAIL | **21/21 PASS** |
| Wave 1A.2B | `wave1a2b_payment_consistency.test.ts` | **10/15 FAIL** (`C-4` 5 tests PASS — `ALREADY_FIXED`) | **15/15 PASS** |
| Wave 1A.2C | `wave1a2c_protocol_env_hardening.test.ts` | **6/7 FAIL** | **7/7 PASS** |
| Wave 1A.2D | `wave1a2d_audit_realtime.test.ts` | **4/5 FAIL** | **5/5 PASS** |
| **Tổng Targeted Wave 1** | **5 suites** | — | **62/62 PASS (9.66s, Exit 0)** |

---

## 11. BẰNG CHỨNG BUILD

1. **Backend Build:** `npm run build --workspace=server` (`tsc`) $\rightarrow$ **`SERVER_BUILD_EXIT=0`** (0 lỗi).
2. **Frontend Build:** `npm run build --workspace=client` (`tsc && vite build`) $\rightarrow$ **`CLIENT_BUILD_EXIT=0`** (2,457 modules, built in 11.19s, 0 lỗi).

---

## 12. BẰNG CHỨNG FULL REGRESSION

- **Lệnh:** `npm test --workspace=server`
- **Exit Code:** **`0`**
- **Test Files:** **32 passed / 32 total** (`0 failed`, `0 skipped`)
- **Tests:** **376 passed / 376 total** (`0 failed`, `0 skipped`)
- **Thời gian chạy:** **48.25s**
- **Database vật lý:** `restaurant_test_db` (PostgreSQL 16.15, Port `5432`)
- **Ghi chú minh bạch về `billing.test.ts`:** 5/5 tests trong `tests/billing.test.ts` PASS nhưng suite cũ này dùng fixture `ses-001` thuộc `inMemoryDB` (xảy ra trước Wave 1, do `REQUIRE_PERSISTENT_DB` chưa được ép mặc định trong `vitest.config.ts`). Toàn bộ 5/5 suite Wave 1 (62 tests) đã chạy riêng với `REQUIRE_PERSISTENT_DB=true` trên PostgreSQL thực tế, 0 fallback RAM.

---

## 13. BẰNG CHỨNG POSTGRESQL PHYSICAL DB GUARD

- Mọi suite Wave 1 (`beforeAll`) thực thi `SELECT current_database(), current_user, inet_server_port()` và khẳng định `current_database = 'restaurant_test_db'`, `inet_server_port = 5432`.
- Toàn bộ 32/32 file Vitest vượt qua `VITEST DB ISOLATION GUARD` (`postgresql://postgres:****@localhost:5432/restaurant_test_db?schema=public`).
- Xác minh trực tiếp qua Prisma singleton sau full regression:
  - `current_database = "restaurant_test_db"`, `current_user = "postgres"`, `inet_server_port = 5432`.

---

## 14. BẰNG CHỨNG PRODUCTION `restaurant_db` ZERO WRITE

- Không có tiến trình kiểm thử nào kết nối tới `restaurant_db`; không chạy migration, seed, reset, cleanup hoặc bất kỳ DML nào trên Production.
- Số liệu hỗ trợ từ `pg_stat_database` & `pg_stat_activity` trước/sau toàn bộ các đợt Wave 1:
  - `restaurant_db`: `numbackends = 0`, `tup_inserted = 11829`, `tup_updated = 7106`, `tup_deleted = 2645` (không đổi xuyên suốt Wave 1A $\rightarrow$ 1A.2D).
- **Giới hạn bằng chứng (minh bạch kỹ thuật):** `pg_stat_database` là số liệu hỗ trợ ở thời điểm snapshot (không thay thế audit log cấp hệ quản trị PostgreSQL / pgaudit); bằng chứng chính đến từ `VITEST DB ISOLATION GUARD`, `prisma.ts` physical guard, và kiểm soát không mở kết nối Production trong toàn bộ phiên làm việc.

---

## 15. CÁC HẠNG MỤC EXTERNAL BLOCKED

1. **VNPay Merchant Contract & Official 2.1.0 Spec (`B-1`, `B-3`):** Chưa có tài liệu chính thức từ VNPay Merchant Portal và chưa có tài khoản Merchant thật (`VNPAY_TMN_CODE`, `VNPAY_HASH_SECRET`) để xác nhận quy tắc `+` vs `%20`, phương thức `GET` IPN vs `POST`, `vnp_*` filtering và JSON `RspCode` trên `sandbox.vnpayment.vn`.
2. **Live VNPay QueryDR HTTP API:** `VNPayGatewayProvider.queryTransaction()` giữ an toàn trạng thái `UNSUPPORTED` / `BLOCKED` (`verified: false`) cho đến khi có credentials & IP whitelist từ VNPay.

---

## 16. RỦI RO CÒN TỒN TẠI

1. **Realtime crash-window (chưa có Transactional Outbox):** `notifyPaymentCompleted` chạy sau DB commit; nếu tiến trình Node crash đúng giữa commit và emit Socket.IO, client cần reload/poll để thấy trạng thái mới.
2. **Quyết định nghiệp vụ đóng phiên khi còn món đang nấu (`D-1`):** Hiện webhook/reconcile giữ nguyên trạng thái `Order`/`OrderItem` (không đụng KDS) nhưng vẫn đóng `ServiceSession` & chuyển bàn sang `CLEANING` (bảo toàn contract hiện hành) đồng thời ghi `pendingKitchenItemCount` vào `AuditLog` (`NEEDS_BUSINESS_DECISION`).
3. **Các lỗ hổng ngoài phạm vi Wave 1 (`DEF-SEC-03..09`, `DEF-INV-01..06`, `DEF-POS-01..02`, `DEF-OPS-01..03`, `DEF-FE-01..15`):** Đã được đưa vào đề xuất Wave 2.

---

## 17. ĐIỀU KIỆN ĐỂ TRIỂN KHAI LIVE PAYMENT TRÊN PRODUCTION

1. Hoàn tất ký hợp đồng VNPay Merchant, cung cấp tài liệu VNPay API 2.1.0 chính thức + `VNPAY_TMN_CODE` + `VNPAY_HASH_SECRET` + IP whitelist, sau đó đối chiếu & test trực tiếp trên `sandbox.vnpayment.vn` (đóng phần `NEEDS_EXTERNAL_CONFIRMATION` của `B-1`, `B-3` và triển khai Live QueryDR).
2. Thiết lập biến môi trường Production chuẩn: `NODE_ENV=production`, `APP_ENV=production`, `REQUIRE_PERSISTENT_DB=true`, `JWT_SECRET` mạnh $\ge$ 32 ký tự, và **không** cấu hình bật Mock/Sandbox.
3. Khắc phục các lỗ hổng P0/P1 còn lại ở Wave 2 (`DEF-SEC-03`, `DEF-SEC-04`, `DEF-SEC-07`, `DEF-INV-01`, `DEF-POS-01`, `DEF-OPS-01`, v.v.) trước Go-Live toàn hệ thống.

---

## 18. KẾT LUẬN WAVE 1 CLOSURE & GO / NO-GO

- **Trạng thái đóng Wave 1:** **`CLOSED WITH EXTERNAL BLOCKERS`**
  - Toàn bộ 17/17 hạng mục nội bộ của Wave 1 đã được xử lý và kiểm chứng thực tế (15/17 `FIXED_VERIFIED` / `ALREADY_FIXED`, 2/17 `PARTIALLY_FIXED` chỉ còn phần `NEEDS_EXTERNAL_CONFIRMATION` do phụ thuộc VNPay Merchant ngoài hệ thống).
  - Build backend + frontend **Exit Code 0**, Full Regression **32/32 files — 376/376 tests PASS**, DB isolation & Git safety **PASS**.
- **Đánh giá Go-Live thanh toán trực tuyến VNPay trên Production:** **`CONDITIONAL GO` cho nội bộ / `NO-GO` cho Live VNPay online** cho đến khi hoàn tất các điều kiện ở Mục 17.

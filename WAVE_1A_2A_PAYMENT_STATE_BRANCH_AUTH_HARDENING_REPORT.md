# HƯƠNG VIỆT RMS — PHASE 3 / WAVE 1A.2A
# CRITICAL PAYMENT STATE & BRANCH AUTHORIZATION HARDENING REPORT
## (`C-2`, `E-2`, `E-1` — CONTROLLED IMPLEMENTATION)

- **Dự án:** Hệ thống Quản lý Nhà hàng & Đặt bàn Trực tuyến Hương Việt RMS
- **Đợt xử lý:** Phase 3 / Wave 1A.2A — Minimal Patch cho 3 phát hiện mức HIGH từ Independent Audit Wave 1A.1 (`C-2`, `E-2`, `E-1`)
- **Base Git HEAD:** `6a0d1aaf520f82e7ece20022e77027ae47aad694` (giữ nguyên tuyệt đối)
- **Database kiểm thử:** `restaurant_test_db` (PostgreSQL 16.15, Port 5432)
- **Database Production:** `restaurant_db` (`STRICT READ-ONLY / ZERO WRITE`)
- **Thời điểm hoàn tất:** 2026-12-01

---

## 1. BASE HEAD & TRẠNG THÁI GIT TRƯỚC / SAU

| Chỉ số | Trước Wave 1A.2A (Step 1) | Sau Wave 1A.2A (Step 6 — trước khi tạo file báo cáo này) | Kết luận |
|---|---|---|---|
| `git rev-parse HEAD` | `6a0d1aaf520f82e7ece20022e77027ae47aad694` | `6a0d1aaf520f82e7ece20022e77027ae47aad694` | Không đổi |
| `git status --porcelain` count | `249` | `253` (+4: `invoice.routes.ts`, `invoice.controller.ts`, `docs/API_DOCUMENTATION.md`, `wave1a2a_payment_hardening.test.ts`; các file còn lại đã nằm trong danh sách modified/untracked sẵn có) | Đúng phạm vi |
| SHA-256 `paymentGateway.ts` | `B9D933097160C4B1BFC1BC8B0B1DB96A73F53A8D48794A76ED2C79439E0028B5` | `B9D933097160C4B1BFC1BC8B0B1DB96A73F53A8D48794A76ED2C79439E0028B5` | **Không chạm** |
| Prisma schema / migrations / Frontend / Inventory / KDS / Socket.IO | Nguyên vẹn | Nguyên vẹn | **Không chạm** |

- Không chạy `git commit`, `git push`, `git reset`, `git clean`, `git checkout`, `git stash` hoặc xóa bất kỳ file nào.

---

## 2. NGUYÊN NHÂN GỐC ĐÃ XÁC MINH (VERIFIED & REPRODUCED)

Cả 3 phát hiện trong `PAYMENT_SECURITY_INDEPENDENT_AUDIT_WAVE_1A_1.md` đều đã được xác minh trên mã nguồn hiện hành và **tái hiện trực tiếp (RED) trước khi sửa code**:

1. **`C-2` (`server/src/modules/invoices/invoice.service.ts:672-701`):**
   - `InvoiceService.processGatewayWebhook` tìm `matchingPayment` theo `transactionCode` rồi cập nhật `status: 'SUCCESS'` mà **không kiểm tra `matchingPayment.status === 'PENDING'`**, không chặn `FAILED`/`REFUNDED`, không chặn tạo payment mới thay thế terminal payment, và nhánh idempotent `lockedInv.status === 'PAID'` không đối chiếu `transactionCode` cũng như không phát hiện trạng thái không đồng bộ giữa `Invoice` và `Payment`.
   - **Tái hiện trước patch:** Test `C2-1`, `C2-2`, `C2-3`, `C2-5`, `C2-6` đều trả `HTTP 200` thay vì bị từ chối `HTTP 400` (giao dịch `FAILED`/`REFUNDED` thực sự bị hồi sinh thành `SUCCESS` và hóa đơn chuyển sang `PAID`).
2. **`E-2` (`server/src/modules/invoices/invoice.service.ts:786-795`):**
   - Điều kiện branch scoping kiểm tra `callerBranchId && payment.invoice?.session?.branchId && ...` (fail-open khi `callerBranchId` là `null`/`undefined`) và chứa ngoại lệ role `'ADMIN'` không tồn tại trong enum `UserRole`.
   - **Tái hiện trước patch:** Test `E2-0` gọi `invoiceService.reconcilePayment(txnCode, null, 'CASHIER')` **resolve thành công** thay vì ném `ForbiddenError`.
3. **`E-1` (`server/src/modules/invoices/invoice.routes.ts:37-42`, `invoice.controller.ts:83-95`, `permissions.ts`):**
   - Endpoint đối soát là `GET /api/v1/invoices/reconcile/:transactionCode` gắn với quyền chỉ đọc `payments.read`, trong khi hàm xử lý gọi `reconcilePayment()` làm thay đổi trực tiếp `Payment`, `Invoice`, `ServiceSession`, `RestaurantTable` và `AuditLog`.
   - **Tái hiện trước patch:** Test `E1-1` gọi `GET /api/v1/invoices/reconcile/:txnCode` đã kích hoạt `queryTransaction` và chốt DB sang `PAID`; đồng thời `POST /api/v1/invoices/reconcile/:txnCode` trả `404`.

---

## 3. DANH SÁCH FILE ĐÃ SỬA / TẠO MỚI

| File | Hành động | Phạm vi & Giải trình |
|---|---|---|
| `server/src/modules/invoices/invoice.service.ts` | Modified | Sửa `processGatewayWebhook` (`C-2`), thêm `assertReconcileBranchAccess` (`E-2`), tách `getPaymentStatus` read-only và validate `transactionCode` (`E-1`). |
| `server/src/modules/invoices/invoice.routes.ts` | Modified | Chuyển endpoint chính sang `POST /reconcile/:transactionCode` với `requirePermissions('payments.reconcile')`; tách `GET /reconcile/:transactionCode` chỉ gọi `getPaymentStatus` read-only (`payments.read`, 0 side effect). |
| `server/src/modules/invoices/invoice.controller.ts` | Modified | Validate `transactionCode`, chỉ truyền `req.user?.branchId ?? null` & `req.user?.role ?? null` (không đọc body/query), thêm handler read-only `getPaymentStatus`. |
| `server/src/lib/permissions.ts` | Modified | Bổ sung permission `'payments.reconcile'` (không đổi danh sách 8 role) và chỉ cấp cho `MANAGER`, `CASHIER` (`SUPER_ADMIN` đã có `'*'`). |
| `docs/API_DOCUMENTATION.md` | Modified | Cập nhật mục 2.7 ghi nhận `POST /invoices/reconcile/:transactionCode` (`payments.reconcile`) là endpoint đối soát chính và `GET` chỉ là read-only lookup. |
| `server/tests/wave1a2a_payment_hardening.test.ts` | Created | Bộ 21 test chuyên biệt tái hiện & xác minh dứt điểm `C-2` (7 test), `E-2` (8 test), `E-1` (6 test) kèm kiểm tra bất biến `Payment`/`Invoice`/`ServiceSession`/`RestaurantTable`. |
| `server/tests/wave1a_payment_security.test.ts` | Modified | Cập nhật lời gọi reconcile từ `.get(...)` sang `.post(...)` theo route mới (giữ nguyên 100% assertion). |
| `server/tests/payment_consistency_advanced.test.ts` | Modified *(có giải trình bắt buộc)* | Trong ca 3.1 *"Webhook trùng lặp"* (`L350-355`), fixture cũ sinh ngẫu nhiên `TXN-${Date.now()}` khác với mã giao dịch của hóa đơn đã `PAID`. Theo yêu cầu mục 3.3 (*"Payment SUCCESS + đúng transactionCode -> idempotent; Payment SUCCESS + transactionCode khác -> từ chối"*), fixture được chỉnh để dùng đúng `existingPay.transactionCode` nhằm kiểm thử đúng bản chất webhook trùng lặp (không làm yếu bất kỳ assertion nào). |

> **Xác nhận:** Không sửa `paymentGateway.ts`, `deep_verification_release.test.ts`, Prisma schema, migration, Frontend, Inventory, Stocktake, KDS, Reservation hay Socket.IO.

---

## 4. MÔ TẢ CHI TIẾT TỪNG PATCH

### 4.1. Patch `C-2` — Chặn hồi sinh Payment `FAILED`/`REFUNDED` & bảo vệ đồng bộ (`invoice.service.ts`)
- Bên trong `prisma.$transaction` của `processGatewayWebhook`, sau khi khóa `"Invoice"` bằng `SELECT ... FOR UPDATE`, bổ sung khóa đọc toàn bộ `"Payment"` thuộc hóa đơn bằng `SELECT id, "invoiceId", "transactionCode", status FROM "Payment" WHERE "invoiceId" = ${lockedInv.id} FOR UPDATE`.
- Kiểm tra `Payment.status` độc lập với `Invoice.status`:
  - Nếu `matchingPayment.status` là `'FAILED'` hoặc `'REFUNDED'` $\rightarrow$ ném `BadRequestError` (HTTP 400), rollback hoàn toàn (không cập nhật `Payment`, `Invoice`, `ServiceSession`, `RestaurantTable`).
  - Nếu `matchingPayment.status === 'SUCCESS'`: chỉ trả idempotent (`code: '00'`) khi `lockedInv.status === 'PAID'`; nếu `lockedInv.status !== 'PAID'` (desync) $\rightarrow$ ném `BadRequestError` từ chối an toàn.
  - Nếu `lockedInv.status === 'PAID'` nhưng không khớp `Payment` `SUCCESS` cùng `transactionCode` $\rightarrow$ ném `BadRequestError` (chặn `transactionCode` khác & chặn desync `PAID`/`PENDING`).
  - Nếu hóa đơn chưa có `matchingPayment` nhưng đã tồn tại `Payment` ở trạng thái terminal (`FAILED`/`REFUNDED`) $\rightarrow$ ném `BadRequestError` (không tạo `Payment` mới thay thế trực tiếp qua webhook).
  - Trước khi cập nhật `matchingPayment` sang `'SUCCESS'`, kiểm tra tường minh `matchingPayment.status === 'PENDING'`.

### 4.2. Patch `E-2` — Branch Authorization Fail-Closed (`invoice.service.ts`, `invoice.controller.ts`)
- Thêm helper riêng `InvoiceService.assertReconcileBranchAccess(targetBranchId, callerBranchId, callerRole)`:
  - Loại bỏ hoàn toàn ngoại lệ role `'ADMIN'` không tồn tại.
  - Thiếu `callerRole` $\rightarrow$ `ForbiddenError` (403).
  - Chỉ `callerRole === 'SUPER_ADMIN'` được phép truy cập xuyên chi nhánh.
  - Mọi vai trò khác bắt buộc `!callerBranchId || !targetBranchId || targetBranchId !== callerBranchId` $\rightarrow$ ném `ForbiddenError` (403).
- Controller (`reconcilePayment` & `getPaymentStatus`) chỉ lấy `req.user?.branchId ?? null` và `req.user?.role ?? null` từ JWT đã xác thực, không bao giờ đọc từ `req.body` hoặc `req.query`.

### 4.3. Patch `E-1` — Chuyển `POST /reconcile/:transactionCode` & Permission `payments.reconcile` (`permissions.ts`, `invoice.routes.ts`, `invoice.controller.ts`, `invoice.service.ts`, `docs/API_DOCUMENTATION.md`)
- Bổ sung permission `'payments.reconcile'` vào `Permission` union và cấp cho `MANAGER`, `CASHIER` (`SUPER_ADMIN` đã có `'*'`); không đổi 8 role, không cấp cho `RECEPTIONIST`, `WAITER`, `CHEF`, `INVENTORY_MANAGER`, `CUSTOMER`.
- Endpoint chính: `POST /api/v1/invoices/reconcile/:transactionCode` với `authenticate` + `requirePermissions('payments.reconcile')` + validate `transactionCode` non-empty (rỗng/whitespace trả 400; thiếu segment trả 404).
- Tách `GET /api/v1/invoices/reconcile/:transactionCode` sang `invoiceController.getPaymentStatus` $\rightarrow$ `invoiceService.getPaymentStatus` (`requirePermissions('payments.read')` + fail-closed branch check): **chỉ đọc `prisma.payment.findUnique`**, tuyệt đối không gọi `reconcilePayment`, không gọi `gateway.queryTransaction`, không sửa bất kỳ bảng nào trong DB (đồng thời giữ nguyên tương thích ngược cho `deep_verification_release.test.ts` Test 2.10 mà không cần sửa test cũ).

---

## 5. TEST TRƯỚC / SAU VÀ KẾT QUẢ THỰC TẾ

### 5.1. Trước patch (Baseline Reproduction — RED)
- `npm test --workspace=server -- tests/wave1a2a_payment_hardening.test.ts` $\rightarrow$ **FAIL (18 failed / 2 passed of 20)** — tái hiện trực tiếp `C-2` (200 thay vì 400 trên `FAILED`/`REFUNDED`/desync/different-txn) và `E-1` (`GET /reconcile` gọi `queryTransaction` và ghi DB; `POST` trả 404).
- `npm test --workspace=server -- tests/wave1a2a_payment_hardening.test.ts -t "E2-0"` $\rightarrow$ **FAIL (1 failed)** — `invoiceService.reconcilePayment(txnCode, null, 'CASHIER')` resolve thay vì ném `ForbiddenError`.

### 5.2. Sau patch (Verification & Regression — GREEN)
1. **Backend TypeScript Build:**
   - Lệnh: `npm run build --workspace=server` (`tsc`)
   - Kết quả: **PASS — Exit Code 0**.
2. **Targeted Regression với `REQUIRE_PERSISTENT_DB=true`:**
   - Lệnh: `$env:REQUIRE_PERSISTENT_DB="true"; npm test --workspace=server -- tests/wave1a2a_payment_hardening.test.ts tests/wave1a_payment_security.test.ts tests/payment_consistency_advanced.test.ts tests/deep_verification_release.test.ts tests/security_consistency.test.ts tests/navigation_matrix.test.ts`
   - Kết quả: **6/6 Test Files PASS — 105/105 Tests PASS** (10.95s, Exit Code 0; trong đó `wave1a2a_payment_hardening.test.ts` **21/21 PASS**, `wave1a_payment_security.test.ts` **14/14 PASS**).
3. **Full Backend Regression:**
   - Lệnh: `npm test --workspace=server`
   - Kết quả: **29/29 Test Files PASS — 349/349 Tests PASS** (47.10s, Exit Code 0).

---

## 6. BẰNG CHỨNG PHYSICAL DB GUARD

1. Trong `wave1a2a_payment_hardening.test.ts` (`beforeAll`), xác minh trực tiếp qua SQL:
   - `SELECT current_database(), current_user, inet_server_port()` $\rightarrow$ `current_database = 'restaurant_test_db'`, `inet_server_port = 5432`.
2. Toàn bộ 29/29 file Vitest vượt qua `VITEST DB ISOLATION GUARD`:
   - `postgresql://postgres:****@localhost:5432/restaurant_test_db?schema=public`.
3. Toàn bộ 6/6 suite mục tiêu Wave 1A.2A chạy thành công với `REQUIRE_PERSISTENT_DB=true` (0 RAM fallback).
4. Kiểm chứng trực tiếp sau toàn bộ regression qua Prisma singleton (`NODE_ENV=test`, `REQUIRE_PERSISTENT_DB=true`):
   - `current_database = "restaurant_test_db"`, `current_user = "postgres"`, `inet_server_port = 5432`.

---

## 7. XÁC NHẬN PRODUCTION `restaurant_db` ZERO WRITE

Kết quả `pg_stat_database` và `pg_stat_activity` ngay sau khi hoàn tất toàn bộ 29/29 test suite:

| Database | `numbackends` | `tup_inserted` | `tup_updated` | `tup_deleted` | Trạng thái |
|---|---|---|---|---|---|
| `restaurant_db` (Production) | **`0`** | `11829` *(không đổi)* | `7106` *(không đổi)* | `2645` *(không đổi)* | **STRICT ZERO WRITE / ZERO CONNECTIONS** |
| `restaurant_test_db` (Test) | `2` | `92032` | `39054` | `3710` | Active Test DB |

- Không chạy migration, seed, reset, cleanup hoặc bất kỳ DML nào trên Production.

---

## 8. DANH SÁCH DEF ĐÃ KHẮC PHỤC TRONG WAVE 1A.2A

| Mã phát hiện | Thuộc nhóm | Trạng thái sau Wave 1A.2A | Bằng chứng kiểm thử |
|---|---|---|---|
| **`C-2`** | DEF-SEC-01 | **`FIXED_VERIFIED`** | `C2-1`..`C2-7` (7/7 PASS, `REQUIRE_PERSISTENT_DB=true`), `wave1a_payment_security.test.ts` (14/14 PASS), `payment_consistency_advanced.test.ts` PASS. |
| **`E-2`** | DEF-SEC-02 | **`FIXED_VERIFIED`** | `E2-0`..`E2-7` (8/8 PASS, `REQUIRE_PERSISTENT_DB=true`) bao phủ đầy đủ ma trận 8 kịch bản + chống giả mạo `branchId`/`role` qua body/query. |
| **`E-1`** | DEF-SEC-02 | **`FIXED_VERIFIED`** | `E1-1`..`E1-6` (6/6 PASS, `REQUIRE_PERSISTENT_DB=true`), `deep_verification_release.test.ts` PASS, `GET` xác nhận 0 gọi `queryTransaction` và 0 thay đổi DB. |

---

## 9. DANH SÁCH DEF CHƯA XỬ LÝ (CHUYỂN CÁC WAVE TIẾP THEO)

> **Lưu ý nghiệm thu bắt buộc:** Wave 1A.2A chỉ đóng 3 phát hiện `C-2`, `E-2`, `E-1`. **Không đánh dấu toàn bộ `DEF-SEC-01` hoặc `DEF-SEC-02` là `FIXED_VERIFIED`** vì các hạng mục sau vẫn còn chờ triển khai ở Wave 1A.2B / 1A.2C / 1A.2D:

- **Wave 1A.2B (VNPay 2.1.0 & Gateway Env Hardening):** `B-1` (VNPay `+` encoding, lọc `vnp_*`, chống HPP array/object, xác nhận `GET` IPN), `B-2` (`rawVnpAmount % 100 === 0` & `Number.isInteger`), `B-3` (bắt buộc `VNPAY_TMN_CODE` & `vnp_TransactionStatus`), `B-4` (tách nguồn chữ ký theo gateway), `A-1` (`isProductionRuntime` case-insensitive), `A-2` (bỏ default hardcoded `SANDBOX_WEBHOOK_SECRET` ngoài test).
- **Wave 1A.2C (Concurrency, P2002 & Reconcile Detail Hardening):** `C-1` (ánh xạ Prisma `P2002` thành 400/409 khi 2 invoice khác nhau tranh chấp cùng `transactionCode`), `C-3` (đối chiếu `gatewayName` vs `Invoice.paymentMethod`), `E-3` (đối chiếu `transactionCode`/`invoiceNumber` ở nhánh `FAILED`), `E-4` (so sánh lại `lockedInv.finalAmount` sau khóa `FOR UPDATE`).
- **Wave 1A.2D (AuditLog Atomicity & KDS/Realtime Sync):** `D-1` (ghi `AuditLog` trên webhook & đóng `Order`/`OrderItem` trên KDS khi thanh toán qua webhook/reconcile), `D-2` (đưa `AuditLog` vào trong `prisma.$transaction` kèm `userId`/`userEmail`), `D-3` (đọc `tableId` sau khóa & phát `realtimeEvents.notifyPaymentCompleted` trong `reconcilePayment`).
- **External Blocked:** Live VNPay QueryDR HTTP API (chờ tài khoản Merchant VNPay thật và IP whitelist).

---

## 10. RỦI RO PHÁT SINH & ĐIỂM CẦN XÁC NHẬN NGHIỆP VỤ

1. **Chính sách `GET /api/v1/invoices/reconcile/:transactionCode` (Read-Only):** Hiện giữ `GET` ở chế độ read-only tuyệt đối (`getPaymentStatus`, yêu cầu `payments.read`, 0 side effect) để bảo toàn tương thích ngược cho các consumer/test chỉ đọc trạng thái. Nếu phía sản phẩm muốn gỡ hoàn toàn `GET` và chỉ giữ `POST`, cần cập nhật đồng thời `deep_verification_release.test.ts` Test 2.10 ở đợt sau.
2. **Quyền `payments.reconcile` cho `CASHIER` vs `MANAGER`:** Hiện cấp cho `SUPER_ADMIN`, `MANAGER`, `CASHIER` theo chính sách POS hiện hành. Cần chủ dự án xác nhận xem `CASHIER` có tiếp tục được đối soát chủ động hay chỉ giới hạn cho `MANAGER` + `SUPER_ADMIN`.
3. **Suite cũ `server/tests/billing.test.ts`:** Chạy PASS (5/5) trong `npm test --workspace=server` nhưng fixture `ses-001` hiện vẫn rơi vào `inMemoryDB` khi `REQUIRE_PERSISTENT_DB` chưa bật mặc định trong `vitest.config.ts` (vấn đề tồn tại từ trước Wave 1A.2A, nằm ngoài phạm vi patch này).

---

### KẾT LUẬN WAVE 1A.2A

- **Trạng thái 3 phát hiện trong phạm vi (`C-2`, `E-2`, `E-1`):** **`FIXED_VERIFIED`**
- **Trạng thái tổng thể `DEF-SEC-01` & `DEF-SEC-02`:** Tiếp tục giữ **`PARTIALLY_VERIFIED`** cho đến khi hoàn tất các wave còn lại (1A.2B, 1A.2C, 1A.2D).

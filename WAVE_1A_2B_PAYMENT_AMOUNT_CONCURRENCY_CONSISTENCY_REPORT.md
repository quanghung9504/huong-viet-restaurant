# HƯƠNG VIỆT RMS — PHASE 3 / WAVE 1A.2B
# PAYMENT AMOUNT INTEGRITY, TRANSACTION CONSISTENCY & CONCURRENCY HARDENING REPORT
## (`B-2`, `B-3`, `C-1`, `C-3`, `C-4`, `E-3`, `E-4` — CONTROLLED IMPLEMENTATION)

- **Dự án:** Hệ thống Quản lý Nhà hàng & Đặt bàn Trực tuyến Hương Việt RMS
- **Đợt xử lý:** Phase 3 / Wave 1A.2B — Minimal Patch cho 7 phát hiện (`B-2`, `B-3`, `C-1`, `C-3`, `C-4`, `E-3`, `E-4`)
- **Base Git HEAD:** `6a0d1aaf520f82e7ece20022e77027ae47aad694` (giữ nguyên tuyệt đối)
- **Database kiểm thử:** `restaurant_test_db` (PostgreSQL 16.15, Port 5432)
- **Database Production:** `restaurant_db` (`STRICT READ-ONLY / ZERO WRITE`)
- **Thời điểm hoàn tất:** 2026-12-01

---

## 1. BASE HEAD & TRẠNG THÁI GIT TRƯỚC / SAU

| Chỉ số | Trước Wave 1A.2B (Step 1) | Sau Wave 1A.2B (Step 5 — trước khi xuất báo cáo này) | Kết luận |
|---|---|---|---|
| `git rev-parse HEAD` | `6a0d1aaf520f82e7ece20022e77027ae47aad694` | `6a0d1aaf520f82e7ece20022e77027ae47aad694` | Không đổi |
| `git status --porcelain` count | `254` | `255` (+1 file test mới `server/tests/wave1a2b_payment_consistency.test.ts`; các file còn lại đã nằm sẵn trong danh sách modified/untracked) | Đúng phạm vi |
| Prisma schema / migrations / Frontend / Inventory / KDS / Socket.IO | Nguyên vẹn | Nguyên vẹn | **Không chạm** |

- Không chạy `git commit`, `git push`, `git reset`, `git clean`, `git checkout`, `git stash` hoặc xóa bất kỳ file nào.

---

## 2. KẾT QUẢ XÁC MINH 7 DEF TRƯỚC PATCH (READ-FIRST)

| Mã DEF | Trạng thái trước patch | Bằng chứng xác minh |
|---|---|---|
| **`B-2`** | **CONFIRMED VULNERABLE (RED)** | `paymentGateway.ts:296` dùng `Math.round(rawVnpAmount / 100)` chấp nhận `"1000001"` / `"1000049"` / `"1000000.5"`; `invoice.service.ts:713-714` dùng `Math.round`. |
| **`B-3`** | **CONFIRMED VULNERABLE (RED)** | `paymentGateway.ts:249, 287` chỉ kiểm tra `!hashSecret` (bỏ qua `vnp_TmnCode` khi `VNPAY_TMN_CODE` rỗng); `L292-293` cho phép `vnp_TransactionStatus === undefined` là `SUCCESS`. |
| **`C-1`** | **CONFIRMED VULNERABLE (RED)** | `invoice.service.ts:830-834` chưa map Prisma `P2002` trên `transactionCode` sang `ConflictError` (409) cụ thể theo ngữ cảnh nghiệp vụ. |
| **`C-3`** | **CONFIRMED VULNERABLE (RED)** | `invoice.service.ts:588-605` đọc `lockedInv.paymentMethod` nhưng không đối chiếu với `gateway.name`; `/webhook/mock` chốt được hóa đơn `VNPAY`/`CASH`/`MOMO` và `/webhook/vnpay` chốt được hóa đơn `BANK_TRANSFER`. |
| **`C-4`** | **`ALREADY_FIXED` (từ Wave 1A.2A)** | `invoice.service.ts:654-685` đã yêu cầu `Invoice=PAID` + `Payment=SUCCESS` + đúng `transactionCode` + từ chối `FAILED`/`REFUNDED`/không có payment/cross-invoice; cả `C4-1` và `C4-2` đều **PASS trước patch** $\rightarrow$ không viết lại. |
| **`E-3`** | **CONFIRMED VULNERABLE (RED)** | `invoice.service.ts:998-1021` cập nhật `Payment -> FAILED` khi `queryResult.status === 'FAILED'` mà không đối chiếu `queryResult.transactionCode` & `queryResult.invoiceNumber`. |
| **`E-4`** | **CONFIRMED VULNERABLE (RED)** | `invoice.service.ts:1032-1080` so sánh bằng `Math.round` với `payment.invoice.finalAmount` đọc trước lock và không kiểm tra lại `lockedInv.finalAmount` sau `SELECT ... FOR UPDATE`. |

---

## 3. ROOT CAUSE & LINE NUMBER (TRƯỚC PATCH)

| Mã DEF | File | Function | Line(s) trước patch |
|---|---|---|---|
| `B-2` | `server/src/modules/invoices/paymentGateway.ts` & `invoice.service.ts` | `VNPayGatewayProvider.verifyWebhook` / `processGatewayWebhook` | `paymentGateway.ts:295-296`; `invoice.service.ts:713-716` |
| `B-3` | `server/src/modules/invoices/paymentGateway.ts` | `VNPayGatewayProvider.verifyWebhook` | `paymentGateway.ts:249-260, 287-294` |
| `C-1` | `server/src/modules/invoices/invoice.service.ts` | `InvoiceService.processGatewayWebhook` | `invoice.service.ts:830-834` |
| `C-3` | `server/src/modules/invoices/invoice.service.ts` | `InvoiceService.processGatewayWebhook` | `invoice.service.ts:588-605` |
| `C-4` | `server/src/modules/invoices/invoice.service.ts` | `InvoiceService.processGatewayWebhook` | `invoice.service.ts:654-685` *(đã fix ở Wave 1A.2A)* |
| `E-3` | `server/src/modules/invoices/invoice.service.ts` | `InvoiceService.reconcilePayment` | `invoice.service.ts:998-1021` |
| `E-4` | `server/src/modules/invoices/invoice.service.ts` | `InvoiceService.reconcilePayment` | `invoice.service.ts:1032-1080` |

---

## 4. KẾT QUẢ TEST BASELINE RED TRƯỚC PATCH

Lệnh chạy trước khi sửa code (với `REQUIRE_PERSISTENT_DB=true` trên `restaurant_test_db`):
```powershell
$env:REQUIRE_PERSISTENT_DB="true"; npm test --workspace=server -- tests/wave1a2b_payment_consistency.test.ts
```
- **Kết quả:** **10 failed | 5 passed (15 tests)** — Exit Code 1:
  - `B2-1` **FAIL**: `vnp_Amount="1000001"` trả HTTP **200** thay vì 400 (hóa đơn chuyển thành `PAID`).
  - `B3-1` **FAIL**: thiếu `VNPAY_TMN_CODE` trả HTTP **200** thay vì 400.
  - `B3-2` **FAIL**: thiếu `vnp_TransactionStatus` trả `success: true` và chốt `PAID`.
  - `C1-2` **FAIL**: Prisma `P2002` trên `transactionCode` không được ánh xạ tại `invoice.service.ts` theo ngữ cảnh duplicate `transactionCode`.
  - `C3-1`, `C3-2`, `C3-3` **FAIL**: `Invoice VNPAY + webhook MOCK`, `Invoice BANK_TRANSFER + webhook VNPAY`, và `Invoice CASH/MOMO + webhook MOCK` đều trả HTTP **200** thay vì 400.
  - `C4-1`, `C4-2` **PASS trước patch** $\rightarrow$ xác nhận **`ALREADY_FIXED`** từ Wave 1A.2A.
  - `E3-1` **FAIL**: `FAILED` với `transactionCode` sai trả HTTP **200** và ghi đè `Payment -> FAILED`.
  - `E4-1`, `E4-2` **FAIL**: `finalAmount` thay đổi từ `200000` $\rightarrow$ `250000` trước `FOR UPDATE` vẫn chốt **200 `PAID`**, và `amount = 200000.4` trả **200** do `Math.round`.

---

## 5. DANH SÁCH FILE THAY ĐỔI & LÝ DO

| File | Hành động | Lý do |
|---|---|---|
| `server/src/modules/invoices/paymentGateway.ts` | Modified | Bổ sung `normalizeExactDecimalString`, `parseStrictExactVndAmount`, `parseStrictVNPayAmountToVND` (`B-2`), và fail-closed khi thiếu `VNPAY_TMN_CODE`/`VNPAY_HASH_SECRET` + bắt buộc `vnp_TransactionStatus === '00'` (`B-3`). |
| `server/src/modules/invoices/invoice.service.ts` | Modified | Bổ sung `isGatewayMatchingPaymentMethod` (`C-3`), đối chiếu Decimal chính xác không dùng `Math.round` (`B-2`), `isTransactionCodeUniqueViolation` -> `ConflictError` 409 (`C-1`), đối chiếu reference cho nhánh reconcile `FAILED` (`E-3`), và xác minh lại `lockedInv.finalAmount` sau `SELECT ... FOR UPDATE` (`E-4`). |
| `server/tests/wave1a2b_payment_consistency.test.ts` | Created | Bộ 15 test bao phủ đủ 7 DEF (`B-2`, `B-3`, `C-1` real PostgreSQL concurrency + P2002 mapping, `C-3`, `C-4`, `E-3`, `E-4`). |
| `server/tests/wave1a_payment_security.test.ts` | Modified | Cập nhật `paymentMethod: 'BANK_TRANSFER'` cho 2 fixture gọi `/webhook/mock` (Test #4, #6) phù hợp quy tắc `C-3` (không làm yếu assertion). |
| `server/tests/wave1a2a_payment_hardening.test.ts` | Modified | Cập nhật `paymentMethod: 'BANK_TRANSFER'` cho các fixture `C2-1..C2-7` gọi `/webhook/mock` phù hợp `C-3` (không làm yếu assertion). |
| `server/tests/deep_verification_release.test.ts` | Modified *(giải trình bắt buộc)* | 2 fixture mock webhook cũ (Test 2.8 `L628`, Test 2.9 `L713`) bỏ trống `paymentMethod` nên Prisma mặc định `CASH`. Vì `C-3` yêu cầu từ chối `CASH + webhook/mock`, bổ sung `paymentMethod: 'BANK_TRANSFER'` cho đúng 2 fixture (0 assertion bị giảm). |
| `server/tests/payment_consistency_advanced.test.ts` | Modified *(giải trình bắt buộc)* | 3 fixture cũ (Tests 3.1/3.2/3.3 `L346, 391, 445`) đặt `paymentMethod: 'VNPAY'` rồi gọi `processGatewayWebhook('sandbox', ...)`. Vì `C-3` bắt buộc từ chối `Invoice VNPAY + webhook Mock/Sandbox`, đổi `paymentMethod` của 3 fixture sandbox này sang `'BANK_TRANSFER'` (0 assertion bị giảm). |

> **Xác nhận:** Không chạm `B-1`, `B-4`, `A-1`, `A-2` (Wave 1A.2C), không chạm `D-1..D-3` (Wave 1A.2D), không chạm Prisma schema/migrations, Frontend, Inventory, Stocktake, KDS, Reservation, Socket.IO.

---

## 6. MÔ TẢ CHI TIẾT TỪNG PATCH

1. **`B-2` — Strict VNPay & VND Amount Parsing (`paymentGateway.ts`, `invoice.service.ts`):**
   - `parseStrictVNPayAmountToVND(raw)` kiểm tra runtime với `BigInt`: chỉ chấp nhận chuỗi/số nguyên dương an toàn (`/^\d+$/`, `> 0n`, `<= BigInt(Number.MAX_SAFE_INTEGER)`), bắt buộc `bigRaw % 100n === 0n` (loại bỏ hoàn toàn `Math.round`), sau đó chia chính xác `bigRaw / 100n`.
   - `normalizeExactDecimalString(val)` so sánh chuỗi Decimal chuẩn hóa giữa `lockedInv.finalAmount` và số tiền VND nguyên dương, không làm tròn và không mất độ chính xác của `Decimal`.
2. **`B-3` — VNPay Merchant Credentials & `vnp_TransactionStatus` (`paymentGateway.ts`):**
   - Fail-closed ngay đầu `VNPayGatewayProvider.verifyWebhook` nếu thiếu `VNPAY_TMN_CODE` hoặc `VNPAY_HASH_SECRET` (không log giá trị secret).
   - Bắt buộc `payload?.vnp_TmnCode === tmnCode` trong mọi trường hợp.
   - Bắt buộc `typeof payload?.vnp_TransactionStatus === 'string' && payload.vnp_TransactionStatus === '00'` đi kèm `payload?.vnp_ResponseCode === '00'`; thiếu hoặc sai `vnp_TransactionStatus` $\rightarrow$ `status: 'FAILED'`, không bao giờ chốt `PAID`.
3. **`C-1` — Prisma `P2002` `transactionCode` Mapping (`invoice.service.ts`):**
   - Giữ nguyên unique index vật lý `Payment_transactionCode_key`.
   - Trong `catch` của `processGatewayWebhook`: luôn ghi `logger.error(...)` giữ đủ log nội bộ; kiểm tra `isTransactionCodeUniqueViolation(err)` (`err.code === 'P2002'` và `meta.target` chứa `'transactionCode'` / `'Payment_transactionCode_key'`) $\rightarrow$ ném `ConflictError` (**HTTP 409**) với thông điệp nghiệp vụ `Duplicate transactionCode conflict`.
   - Các `P2002` trên constraint khác không bị map thành `Duplicate transactionCode conflict` (chuyển tiếp lên global `errorHandler.ts:45-51`), và các lỗi DB không liên quan trả HTTP 500 đúng bản chất.
4. **`C-3` — Gateway Name vs `Invoice.paymentMethod` (`invoice.service.ts`):**
   - Lập bảng mapping trực tiếp từ `schema.prisma` (`PaymentMethod`: `CASH | BANK_TRANSFER | VNPAY | MOMO | CREDIT_CARD`) và `invoice.service.ts:769` (`normalizedGateway === 'VNPAY' ? 'VNPAY' : 'BANK_TRANSFER'`):
     | `gateway.name` (từ `getPaymentGateway`, không tin body) | `Invoice.paymentMethod` hợp lệ | Production |
     |---|---|---|
     | `VNPAY` | `VNPAY` | Hợp lệ |
     | `MOCK_SANDBOX` | `BANK_TRANSFER` | **Bị chặn** ở `getPaymentGateway()` |
     | `CASH`, `MOMO`, `CREDIT_CARD`, `null`, unknown | Không cho phép (fail-closed) | Từ chối |
5. **`C-4` — `ALREADY_FIXED` (Wave 1A.2A):**
   - Không sửa lại code; kiểm chứng đầy đủ qua `C4-1` và `C4-2`.
6. **`E-3` — Reconcile `FAILED` Reference Validation (`invoice.service.ts`):**
   - Trước khi cập nhật `Payment -> FAILED`, bắt buộc kiểm tra `queryResult.verified === true`, `queryResult.transactionCode === payment.transactionCode`, và `queryResult.invoiceNumber === payment.invoice.invoiceNumber`.
   - Trong `prisma.$transaction`, khóa cả `"Invoice"` và `"Payment"` (`FOR UPDATE`), chỉ cập nhật `FAILED` khi cả hai đang ở trạng thái `'PENDING'`.
7. **`E-4` — Post-Lock Exact Amount Verification (`invoice.service.ts`):**
   - Validate `queryResult.amount` bằng `parseStrictExactVndAmount` (không `Math.round`).
   - Sau `SELECT id, status, "sessionId", "finalAmount" FROM "Invoice" WHERE id = ... FOR UPDATE`, đối chiếu `normalizeExactDecimalString(lockedInv.finalAmount)` với `verifiedExactStr`; lệch $\rightarrow$ ném `BadRequestError` và rollback transaction.

---

## 7. KẾT QUẢ TEST GREEN SAU PATCH

### 7.1. Targeted Regression (`REQUIRE_PERSISTENT_DB=true`)
```powershell
$env:REQUIRE_PERSISTENT_DB="true"; npm test --workspace=server -- tests/wave1a2b_payment_consistency.test.ts tests/wave1a2a_payment_hardening.test.ts tests/wave1a_payment_security.test.ts tests/payment_consistency_advanced.test.ts tests/deep_verification_release.test.ts tests/security_consistency.test.ts
```
- **Kết quả:** **6/6 Test Files PASS — 89/89 Tests PASS** (12.36s, Exit Code 0):
  - `tests/wave1a2b_payment_consistency.test.ts`: **15/15 PASS**
  - `tests/wave1a2a_payment_hardening.test.ts`: **21/21 PASS**
  - `tests/wave1a_payment_security.test.ts`: **14/14 PASS**
  - `tests/payment_consistency_advanced.test.ts`: **PASS**
  - `tests/deep_verification_release.test.ts`: **PASS**
  - `tests/security_consistency.test.ts`: **8/8 PASS**

---

## 8. KẾT QUẢ CONCURRENCY TEST TRÊN POSTGRESQL THỰC TẾ (`C-1`)

Test `C1-1` chạy trực tiếp trên PostgreSQL 16 (`restaurant_test_db`, `REQUIRE_PERSISTENT_DB=true`, không mock DB):
- Khởi tạo 2 hóa đơn độc lập `Invoice A` và `Invoice B`, bắn đồng thời 2 webhook (`Promise.all`) sử dụng chung 1 `transactionCode` mới (`TXN-RACE-...`).
- **Kết quả xác minh:**
  - HTTP status trả về: đúng 1 request **200**, request còn lại **400/409** (tuyệt đối không có HTTP 500).
  - Truy vấn PostgreSQL sau khi hoàn tất: đúng **1** Invoice ở trạng thái `PAID` (Invoice còn lại giữ `PENDING`), đúng **1** bản ghi `Payment` mang `transactionCode` đó, **0** Payment duplicate/orphan.
- Kết hợp `C1-2`: `P2002` trên `transactionCode` trả **409** kèm `"Duplicate transactionCode conflict"`; `P2002` trên `invoiceNumber` giữ nguyên thông điệp `invoiceNumber` (không map nhầm thành `Duplicate transactionCode`); lỗi DB không liên quan trả **500**.

---

## 9. BẰNG CHỨNG PHYSICAL DB GUARD

1. `wave1a2b_payment_consistency.test.ts` (`beforeAll`) thực thi `SELECT current_database(), current_user, inet_server_port()` và khẳng định:
   - `current_database = 'restaurant_test_db'`
   - `inet_server_port = 5432`
2. Toàn bộ 30/30 file Vitest vượt qua `VITEST DB ISOLATION GUARD` (`restaurant_test_db`).
3. Toàn bộ 6/6 suite mục tiêu Wave 1A.2B chạy với `REQUIRE_PERSISTENT_DB=true` (0 RAM fallback).
4. Xác minh trực tiếp qua Prisma singleton sau full regression:
   - `maskedUrl`: `postgresql://postgres:****@localhost:5432/restaurant_test_db?schema=public`
   - `current_database`: **`restaurant_test_db`**, `current_user`: `postgres`, `inet_server_port`: `5432`.

---

## 10. BẰNG CHỨNG PRODUCTION `restaurant_db` ZERO WRITE

Kết quả `pg_stat_database` và `pg_stat_activity` ngay sau full regression:

| Database | `numbackends` | `tup_inserted` | `tup_updated` | `tup_deleted` | Trạng thái |
|---|---|---|---|---|---|
| `restaurant_db` (Production) | **`0`** | `11829` *(không đổi)* | `7106` *(không đổi)* | `2645` *(không đổi)* | **STRICT ZERO WRITE / ZERO CONNECTIONS** |
| `restaurant_test_db` (Test) | `2` | `96697` | `40831` | `4376` | Active Test DB |

---

## 11. KẾT QUẢ BUILD & FULL REGRESSION

1. **Backend TypeScript Build:**
   - Lệnh: `npm run build --workspace=server` (`tsc`)
   - Exit Code: **`0`** (0 lỗi biên dịch).
2. **Full Backend Regression Suite:**
   - Lệnh: `npm test --workspace=server`
   - Exit Code: **`0`**
   - Test Files: **30 passed / 30 total (0 failed, 0 skipped)**
   - Tests: **364 passed / 364 total (0 failed, 0 skipped)**
   - Thời gian chạy: **46.39s**
   - Database vật lý: **`restaurant_test_db`** (Port 5432).

---

## 12. TRẠNG THÁI NGHIỆM THU 7 DEF TRONG WAVE 1A.2B

| Mã DEF | Trạng thái | Căn cứ |
|---|---|---|
| **`B-2`** | **`FIXED_VERIFIED`** | `B2-1` (10 ca raw amount lỗi đều bị từ chối 400), `B2-2` (lệch amount từ chối, khớp `/100` chấp nhận), kiểm tra bất biến DB & không dùng `Math.round`. |
| **`B-3`** | **`PARTIALLY_FIXED` / Contract-level `FIXED_VERIFIED` (`NEEDS_EXTERNAL_CONFIRMATION` cho live Merchant)** | Phần code contract đã hoàn tất & kiểm chứng (`B3-1`, `B3-2`: fail-closed khi thiếu `VNPAY_TMN_CODE`/`VNPAY_HASH_SECRET`, bắt buộc `vnp_TransactionStatus === '00'`). Tuy nhiên vẫn giữ ghi chú **`NEEDS_EXTERNAL_CONFIRMATION`** cho tài liệu Merchant VNPay thực tế & live QueryDR vì dự án chưa có hợp đồng/credentials VNPay chính thức. |
| **`C-1`** | **`FIXED_VERIFIED`** | `C1-1` (real PostgreSQL concurrency: tối đa 1 `PAID`, 0 HTTP 500, 1 `Payment`), `C1-2` (map chính xác `P2002` trên `transactionCode` $\rightarrow$ 409, phân biệt constraint khác & lỗi DB khác). |
| **`C-3`** | **`FIXED_VERIFIED`** | `C3-1`, `C3-2`, `C3-3` (đối chiếu `gateway.name` vs `Invoice.paymentMethod`, chống giả mạo body, fail-closed cho `CASH`/`MOMO`/null). |
| **`C-4`** | **`ALREADY_FIXED` (VERIFIED)** | Đã xử lý ở Wave 1A.2A; xác minh lại đầy đủ qua `C4-1`, `C4-2` (PASS cả trước và sau patch 1A.2B). |
| **`E-3`** | **`FIXED_VERIFIED`** | `E3-1`, `E3-2` (từ chối 400 nếu sai/thiếu `transactionCode` hoặc `invoiceNumber`; chỉ cập nhật `FAILED` khi `verified: true` + khớp đủ reference + khóa `FOR UPDATE`). |
| **`E-4`** | **`FIXED_VERIFIED`** | `E4-1`, `E4-2` (xác minh lại `lockedInv.finalAmount` sau `SELECT ... FOR UPDATE`, từ chối khi số tiền thay đổi trước lock hoặc số thập phân/vượt `MAX_SAFE_INTEGER`). |

---

## 13. CÁC HẠNG MỤC CHUYỂN WAVE 1A.2C & WAVE 1A.2D

- **Wave 1A.2C — VNPay Protocol & Gateway Environment (chưa xử lý trong 1A.2B):**
  - `B-1`: Chuẩn hóa VNPay 2.1.0 URL encoding (`+` thay `%20`), lọc khóa `vnp_*` rỗng, chặn tham số mảng/object (HPP), xác nhận `GET` IPN vs `POST` webhook với tài liệu VNPay chính thức.
  - `B-4`: Tách nguồn chữ ký theo gateway (`x-signature` cho Sandbox, `vnp_SecureHash` cho VNPay).
  - `A-1`: Chuẩn hóa `isProductionRuntime()` không phân biệt hoa/thường và hỗ trợ alias `prod`.
  - `A-2`: Loại bỏ default hardcoded `SANDBOX_WEBHOOK_SECRET` ngoài môi trường test.
- **Wave 1A.2D — AuditLog Atomicity & Realtime/KDS Sync (chưa xử lý trong 1A.2B):**
  - `D-1`: Ghi `AuditLog` trên webhook & xử lý đồng bộ `Order`/`OrderItem`.
  - `D-2`: Đưa `AuditLog` vào trong `prisma.$transaction` kèm `userId`/`userEmail`.
  - `D-3`: Đọc `tableId` sau khóa & phát `realtimeEvents.notifyPaymentCompleted` trong `reconcilePayment`.
- **External Blocked:** Tích hợp live VNPay QueryDR HTTP API & xác nhận tài liệu Merchant VNPay chính thức.

# HƯƠNG VIỆT RMS — PHASE 3 / WAVE 1A.1
# INDEPENDENT PAYMENT SECURITY VERIFICATION (`DEF-SEC-01` & `DEF-SEC-02`)
## READ-ONLY FORENSIC AUDIT REPORT

- **Dự án:** Hệ thống Quản lý Nhà hàng & Đặt bàn Trực tuyến Hương Việt RMS
- **Chế độ thực thi:** `STRICT READ-ONLY FORENSIC AUDIT` (Không sửa source code, không sửa test, không sửa Prisma schema, không ghi database, không thay đổi Git)
- **Phạm vi kiểm toán:** Chỉ `DEF-SEC-01` & `DEF-SEC-02` (Payment Gateway, Webhook, Reconciliation, Invoice/Payment/Session/Table/AuditLog schema & constraints)
- **Thời điểm kiểm toán:** 2026-12-01
- **Kết luận tổng quát:** **HOLD** (Chưa đóng hoàn toàn `DEF-SEC-01` và `DEF-SEC-02`; hai lỗ hổng P0 gốc đã được chặn nhưng kiểm toán độc lập phát hiện các khe hở thứ cấp ở mức **HIGH / MEDIUM** cần một patch gọn **Wave 1A.2** và xác nhận đặc tả VNPay 2.1.0 trước khi đóng dứt điểm)

---

## 1. GIT HEAD & TRẠNG THÁI WORKING TREE TRƯỚC / SAU KIỂM TOÁN

| Chỉ số | Trước kiểm toán (BEFORE) | Sau kiểm toán (AFTER — trước khi xuất báo cáo này) | Kết luận |
|---|---|---|---|
| `git rev-parse HEAD` | `6a0d1aaf520f82e7ece20022e77027ae47aad694` | `6a0d1aaf520f82e7ece20022e77027ae47aad694` | Không đổi |
| `git status --porcelain` count | `248` | `248` (`249` sau khi tạo file báo cáo này) | Không sửa file nào |
| SHA-256 `paymentGateway.ts` | `B9D933097160C4B1BFC1BC8B0B1DB96A73F53A8D48794A76ED2C79439E0028B5` | `B9D933097160C4B1BFC1BC8B0B1DB96A73F53A8D48794A76ED2C79439E0028B5` | Khớp 100% |
| SHA-256 `invoice.service.ts` | `C31E41C36E29460C563973F39E42AAA67F9FA7DD0A9DF112726E7FB2229940CF` | `C31E41C36E29460C563973F39E42AAA67F9FA7DD0A9DF112726E7FB2229940CF` | Khớp 100% |
| SHA-256 `invoice.routes.ts` | `0A02E384CBD7706BB6050431D331A66FFA3472D4E39114983026F3DFAC12C074` | `0A02E384CBD7706BB6050431D331A66FFA3472D4E39114983026F3DFAC12C074` | Khớp 100% |
| SHA-256 `invoice.controller.ts` | `F9CDDB74B8A7F41CADABC4451760DD2730CFFC4505946ABA9DC28C3E463E8110` | `F9CDDB74B8A7F41CADABC4451760DD2730CFFC4505946ABA9DC28C3E463E8110` | Khớp 100% |
| SHA-256 `wave1a_payment_security.test.ts` | `41F92637A609DEEA2C35ED9C0283C6D6645100DFF6A316AEE6D71CDE7A9FE2FB` | `41F92637A609DEEA2C35ED9C0283C6D6645100DFF6A316AEE6D71CDE7A9FE2FB` | Khớp 100% |

**Kiểm soát an toàn DB:**
- Không kết nối Production `restaurant_db` trong toàn bộ phiên 1A.1.
- Chỉ thực thi 01 truy vấn **READ-ONLY** (`SELECT current_database()`, `pg_indexes`, `pg_constraint`) trên `restaurant_test_db` qua Prisma singleton với `NODE_ENV=test`, `REQUIRE_PERSISTENT_DB=true` (xác nhận `current_database = restaurant_test_db`, 0 DML, 0 migration, 0 seed, 0 reset).

---

## 2. DANH SÁCH FILE ĐÃ ĐỌC

1. `server/src/modules/invoices/paymentGateway.ts` (Lines 1–354 — toàn văn)
2. `server/src/modules/invoices/invoice.routes.ts` (Lines 1–52 — toàn văn)
3. `server/src/modules/invoices/invoice.controller.ts` (Lines 1–98 — toàn văn)
4. `server/src/modules/invoices/invoice.service.ts` (Lines 1–1033 — toàn văn)
5. `server/src/app.ts` (Lines 1–100 — body parser & middleware pipeline)
6. `server/src/lib/envValidator.ts` (Lines 1–81 — toàn văn)
7. `server/src/lib/audit.ts` (Lines 1–112 — toàn văn)
8. `server/src/lib/permissions.ts` (Lines 1–202 — toàn văn)
9. `server/prisma/schema.prisma` (Lines 1–500 — các model `RestaurantTable`, `ServiceSession`, `Order`, `OrderItem`, `Invoice`, `Payment`, `AuditLog`)
10. `server/prisma/migrations/0_init/migration.sql` (Lines 200–560 — DDL bảng & unique indexes cho `Invoice`, `Payment`, `ServiceSession`, `AuditLog`)
11. `docs/API_DOCUMENTATION.md` (Lines 170–245 — tài liệu endpoint `/invoices`, `/webhook/vnpay`, `/reconcile`)
12. `server/tests/wave1a_payment_security.test.ts` (Lines 1–543 — toàn văn)
13. `server/tests/deep_verification_release.test.ts` (Lines 630–815 — webhook & reconcile & concurrent refund)
14. `server/tests/payment_consistency_advanced.test.ts` (Lines 310–480 — refund & webhook consistency)
15. `server/tests/billing.test.ts` (Lines 1–94 — toàn văn)
16. Truy vấn `git grep` toàn bộ `server/` và `docs/` cho `getPaymentGateway`, `MockSandboxGatewayProvider`, `VNPayGatewayProvider`, `processGatewayWebhook`, `reconcilePayment`, `SANDBOX_WEBHOOK_SECRET`, `VNPAY_HASH_SECRET`, `VNPAY_TMN_CODE`, `vnp_SecureHash`, `payments.read`.

---

## 3. BẰNG CHỨNG KIỂM TOÁN CHI TIẾT THEO TỪNG MỤC A–E

### MỤC A — GATEWAY FAIL-CLOSED

**Những điểm ĐÃ ĐẠT (`VERIFIED_FIXED`):**
- Toàn bộ `server/src/` chỉ gọi `getPaymentGateway()` tại đúng 2 vị trí:
  - `server/src/modules/invoices/invoice.service.ts:570` (`InvoiceService.processGatewayWebhook`)
  - `server/src/modules/invoices/invoice.service.ts:849` (`InvoiceService.reconcilePayment`)
- Không có bất kỳ file production/runtime nào bên ngoài `paymentGateway.ts` khởi tạo trực tiếp `new MockSandboxGatewayProvider()` hoặc `new VNPayGatewayProvider()` để vượt qua factory (chỉ có 1 nhánh nội bộ tại `paymentGateway.ts:213` trong `VNPayGatewayProvider.createPayment`, và nhánh này đã bị chặn bởi `if (isProductionRuntime()) throw BadRequestError` ở `L209-210`).
- `getPaymentGateway(method)` (`paymentGateway.ts:333, 339-354`) dùng whitelist nghiêm ngặt: chỉ `'VNPAY'` hoặc (`'MOCK' | 'MOCK_SANDBOX' | 'SANDBOX'` khi `!isProductionRuntime()`). Mọi tên cổng khác (`MOMO`, `BANK_TRANSFER`, `UNKNOWN`, rỗng) đều ném `BadRequestError`.
- Trong Production (`NODE_ENV === 'production'` hoặc `APP_ENV === 'production'`), `MockSandboxGatewayProvider` bị chặn ở cả 4 điểm: `getPaymentGateway()` (`L347-349`), `createPayment()` (`L96-98`), `verifyWebhook()` (`L112-122`), và `queryTransaction()` (`L168-176`).

**Phát hiện tồn tại ở Mục A:**
1. **[MEDIUM — `PARTIALLY_VERIFIED`] `isProductionRuntime()` nhạy hoa-thường & bỏ sót bí danh môi trường staging/prod:**
   - **Vị trí:** `server/src/modules/invoices/paymentGateway.ts:47-49`, `server/src/lib/envValidator.ts:4-6, 18-48`.
   - **Bằng chứng:** `isProductionRuntime()` kiểm tra `process.env.NODE_ENV === 'production' || process.env.APP_ENV === 'production'` (so sánh phân biệt chữ hoa/thường và không kiểm tra `'prod'`/`'staging'`). Nếu máy chủ triển khai thiết lập `NODE_ENV=PRODUCTION` hoặc `APP_ENV=prod` hoặc môi trường Staging kết nối cổng thật nhưng không đặt `production`, `MockSandboxGatewayProvider` vẫn được bật. Ngoài ra `envValidator.ts` không kiểm tra `APP_ENV`, `VNPAY_TMN_CODE`, `VNPAY_HASH_SECRET`, hay cấm `SANDBOX_WEBHOOK_SECRET` mặc định.
2. **[MEDIUM — `PARTIALLY_VERIFIED`] Hardcoded default `SANDBOX_WEBHOOK_SECRET` trong mã nguồn:**
   - **Vị trí:** `server/src/modules/invoices/paymentGateway.ts:51-53`.
   - **Bằng chứng:** `return process.env.SANDBOX_WEBHOOK_SECRET || 'huongviet-test-sandbox-hmac-secret-v1';`. Bất kỳ môi trường phi-production nào (Dev/Staging/UAT công khai) không đặt `NODE_ENV=production` và không cấu hình `SANDBOX_WEBHOOK_SECRET` riêng đều dùng chung chuỗi bí mật nằm sẵn trong source code $\rightarrow$ người đọc được mã nguồn có thể tự ký webhook sandbox hợp lệ.

---

### MỤC B — HMAC VÀ WEBHOOK VERIFICATION

**Những điểm ĐÃ ĐẠT (`VERIFIED_FIXED`):**
- Không còn bất kỳ nhánh nào mặc định `isValid = true` khi thiếu chữ ký hay thiếu secret (`paymentGateway.ts:125-135` cho Mock SHA-256; `paymentGateway.ts:249-273` cho VNPay SHA-512).
- Cả hai provider đều dùng `timingSafeHexEqual()` bọc `crypto.timingSafeEqual` (`paymentGateway.ts:75-84`).
- `MockSandboxGatewayProvider` dùng HMAC-SHA256; `VNPayGatewayProvider` dùng HMAC-SHA512, xóa `vnp_SecureHash` & `vnp_SecureHashType` trước khi ký (`L276-277`) và sắp xếp khóa theo thứ tự bảng chữ cái (`L279`).

**Phát hiện tồn tại ở Mục B:**
1. **[HIGH — `NEEDS_EXTERNAL_CONFIRMATION` / `PARTIALLY_VERIFIED`] Sai lệch so với đặc tả VNPay 2.1.0 (URL encoding, tham số rỗng/trùng lặp/mảng, phương thức HTTP GET IPN):**
   - **Vị trí:** `server/src/modules/invoices/paymentGateway.ts:231-232, 275-296`, `server/src/modules/invoices/invoice.routes.ts:31-34`, `server/src/modules/invoices/invoice.controller.ts:68-76`, `server/src/app.ts:59-60`.
   - **Bằng chứng:**
     - **Chưa có tài liệu đặc tả chính thức của VNPay trong dự án:** `docs/API_DOCUMENTATION.md:210-215` chỉ mô tả tóm tắt 4 dòng (không có đặc tả chuẩn encode/IPN GET/query encoding).
     - **Encoding khoảng trắng (`%20` vs `+`):** `paymentGateway.ts:232, 280` dùng `encodeURIComponent(String(cleanPayload[k]))` (sinh `%20`), trong khi đặc tả VNPay 2.1.0 chuẩn hóa khoảng trắng thành `+` (`encodeURIComponent(v).replace(/%20/g, '+')`). Nếu `vnp_OrderInfo` chứa dấu cách, chữ ký VNPay thật sẽ không khớp.
     - **Không lọc khóa rỗng / khóa ngoài `vnp_*` / không chặn giá trị mảng hoặc object (HTTP Parameter Pollution):** `paymentGateway.ts:275-280` ký mọi khóa có trong `payload`, kể cả `""`, `null`, `undefined`, khóa không có tiền tố `vnp_`, và mảng/object từ `express.urlencoded({ extended: true })` / `express.json()` (`app.ts:59-60`) bị ép chuỗi qua `String(...)` thay vì bị từ chối.
     - **Phương thức vận chuyển IPN:** `invoice.routes.ts:31` chỉ khai báo `router.post('/webhook/:gateway', ...)` đọc `req.body`, trong khi VNPay IPN tiêu chuẩn thường gửi qua `HTTP GET` query string (`req.query`). Cần xác nhận cấu hình tích hợp thực tế của đối tác VNPay.
2. **[MEDIUM — `PARTIALLY_VERIFIED`] Làm tròn số tiền (`Math.round`) che giấu amount không nguyên / không chia hết cho 100:**
   - **Vị trí:** `server/src/modules/invoices/paymentGateway.ts:161, 295-296` và `server/src/modules/invoices/invoice.service.ts:656-659`.
   - **Bằng chứng:** `VNPayGatewayProvider.verifyWebhook` tính `Math.round(rawVnpAmount / 100)` nên chấp nhận `vnp_Amount = "22600049"` (không chia hết cho 100) thành `226000`. Tương tự `invoice.service.ts:656` dùng `Math.round(receivedAmount)` nên chấp nhận `amount = 226000.4` thay vì kiểm tra `Number.isInteger(receivedAmount)` và `rawVnpAmount % 100 === 0`.
3. **[MEDIUM — `PARTIALLY_VERIFIED`] `vnp_TmnCode` bị bỏ qua nếu biến môi trường rỗng & `vnp_TransactionStatus` không bắt buộc:**
   - **Vị trí:** `server/src/modules/invoices/paymentGateway.ts:287-294`.
   - **Bằng chứng:** Nếu `VNPAY_TMN_CODE` chưa cấu hình nhưng `VNPAY_HASH_SECRET` có giá trị, điều kiện `if (tmnCode && ...)` (`L287`) bỏ qua việc xác minh `vnp_TmnCode`. Ngoài ra `L292-293` cho phép `vnp_TransactionStatus === undefined` vẫn được tính là `SUCCESS` khi `vnp_ResponseCode === '00'`.
4. **[LOW — `PARTIALLY_VERIFIED`] Phạm vi chữ ký Mock & thứ tự ưu tiên header `x-signature`:**
   - **Vị trí:** `server/src/modules/invoices/paymentGateway.ts:62-67`, `server/src/modules/invoices/invoice.controller.ts:71`.
   - **Bằng chứng:** `signMockSandboxWebhook` chỉ ký 4 trường chuẩn hóa (`invoiceNumber`, `transactionCode`, `amount`, `status`); các trường thừa trong `payload` không được ký nhưng vẫn được lưu vào `Payment.gatewayResponse` (`invoice.service.ts:699, 709`). Tại `invoice.controller.ts:71`, header `x-signature` ghi đè `req.body.vnp_SecureHash` ngay cả khi gateway là `VNPAY` (không thể bypass HMAC nhưng có thể làm sai lệch nguồn chữ ký nếu proxy chèn header).

---

### MỤC C — TRANSACTION REFERENCE VÀ REPLAY PROTECTION

**Những điểm ĐÃ ĐẠT (`VERIFIED_FIXED`):**
- **Ràng buộc vật lý PostgreSQL trên `restaurant_test_db` (khớp `schema.prisma` và `0_init/migration.sql`):**
  - `Payment_transactionCode_key`: `CREATE UNIQUE INDEX "Payment_transactionCode_key" ON public."Payment" USING btree ("transactionCode")`
  - `Invoice_invoiceNumber_key`: `CREATE UNIQUE INDEX "Invoice_invoiceNumber_key" ON public."Invoice" USING btree ("invoiceNumber")`
  - `Invoice_sessionId_key`: `CREATE UNIQUE INDEX "Invoice_sessionId_key" ON public."Invoice" USING btree ("sessionId")`
  - `Payment_idempotencyKey_key`: `CREATE UNIQUE INDEX "Payment_idempotencyKey_key" ON public."Payment" USING btree ("idempotencyKey")`
- `processGatewayWebhook` từ chối khi thiếu `invoiceNumber` hoặc `transactionCode` (`invoice.service.ts:578-583`), khóa dòng `Invoice` bằng `SELECT ... FOR UPDATE` (`L588-593`), chặn `transactionCode` thuộc hóa đơn khác (`L602-608`), và chặn `transactionCode` khác mã giao dịch `PENDING` hiện hữu của hóa đơn (`L675-683`).
- Hai webhook đồng thời cùng `invoiceNumber` & cùng `transactionCode` được tuần tự hóa bởi khóa `FOR UPDATE` trên `"Invoice"` (đã kiểm chứng bởi Test #7 trong `wave1a_payment_security.test.ts`).
- Hai webhook đồng thời trên **hai hóa đơn khác nhau** nhưng dùng **cùng một `transactionCode`** không thể cùng thành công vì PostgreSQL `Payment_transactionCode_key` sẽ rollback transaction thứ hai ở tầng DB.

**Phát hiện tồn tại ở Mục C:**
1. **[HIGH — `NOT_FIXED` / Regression edge case] `processGatewayWebhook` có thể ghi đè `Payment` đang ở trạng thái `FAILED` (hoặc `REFUNDED` nếu trạng thái không đồng bộ) thành `SUCCESS` và chốt hóa đơn `PAID`:**
   - **Vị trí:** `server/src/modules/invoices/invoice.service.ts:672-701`.
   - **Bằng chứng:** Khi `Invoice.status === 'PENDING'` và đã có bản ghi `Payment` với `transactionCode = TXN-X` mang `status = 'FAILED'`, mảng `pendingPayments` (`L675`) rỗng nên không bị chặn ở `L679`, đồng thời `matchingPayment` (`L676`) tìm thấy chính bản ghi `FAILED` đó. Sang `L696-700`:
     ```ts
     if (matchingPayment) {
       await tx.payment.update({
         where: { id: matchingPayment.id },
         data: { status: 'SUCCESS', gatewayResponse: verification.rawResponse || null },
       });
     }
     ```
     **Không có kiểm tra `matchingPayment.status === 'PENDING'`!** Kết quả là webhook có thể hồi sinh một giao dịch đã `FAILED` thành `SUCCESS` và chốt hóa đơn `PAID` — mâu thuẫn trực tiếp với nguyên tắc trạng thái kết thúc đã áp dụng ở `reconcilePayment`.
2. **[MEDIUM — `PARTIALLY_VERIFIED`] Không bắt lỗi Prisma `P2002` (Unique Constraint Violation) trong `processGatewayWebhook`:**
   - **Vị trí:** `server/src/modules/invoices/invoice.service.ts:702-711, 768-772`.
   - **Bằng chứng:** Khi 2 request đồng thời gửi cùng một `transactionCode` mới cho **2 `invoiceNumber` khác nhau**, mỗi transaction khóa 1 dòng `Invoice` khác nhau, đều thấy `existingByTxn === null` ở `L602`, và transaction thứ hai bị PostgreSQL ném `P2002` tại `tx.payment.create`. Transaction được rollback đúng ở DB, nhưng `catch (err)` tại `L768-772` không ánh xạ `err.code === 'P2002'` sang `BadRequestError` (400/409) mà để rò rỉ HTTP `500 Internal Server Error`. Chưa có test cho kịch bản race condition 2 invoice khác nhau cùng 1 `transactionCode`.
3. **[MEDIUM — `PARTIALLY_VERIFIED`] Không đối chiếu `gatewayName` với `lockedInv.paymentMethod`:**
   - **Vị trí:** `server/src/modules/invoices/invoice.service.ts:568-570, 589, 707`.
   - **Bằng chứng:** `lockedInv` đã đọc `"paymentMethod"` nhưng không đối chiếu với `normalizedGateway`. Ở môi trường non-prod, `/webhook/mock` có thể xác nhận hóa đơn `VNPAY` (và nếu tạo mới Payment ở `L707` sẽ ghi `paymentMethod = 'BANK_TRANSFER'` lệch với `Invoice.paymentMethod = 'VNPAY'`).
4. **[LOW — `PARTIALLY_VERIFIED`] Idempotent `PAID` return ở `L611` chạy trước khi kiểm tra `txnCode` có khớp với giao dịch của hóa đơn đã `PAID` hay không:**
   - **Vị trí:** `server/src/modules/invoices/invoice.service.ts:611-623`.
   - **Bằng chứng:** Nếu hóa đơn đã `PAID` bằng `TXN-1`, một webhook ký hợp lệ gửi `TXN-UNUSED-999` cho cùng `invoiceNumber` vẫn nhận `200 OK (Idempotent confirmed)` thay vì từ chối `Transaction reference mismatch` (không làm sai dữ liệu DB, nhưng phản hồi thiếu chính xác về đối chiếu mã giao dịch).

---

### MỤC D — ATOMICITY (PAYMENT, INVOICE, SERVICESESSION, TABLE, AUDITLOG)

**Bảng đối chiếu 5 tình huống rủi ro bắt buộc:**

| Tình huống rủi ro | `processGatewayWebhook` (`L586-756`) | `reconcilePayment` (`L924-1021`) | `processPayment` (`L267-384`) | Đánh giá |
|---|---|---|---|---|
| 1. Invoice `PAID` nhưng Payment chưa `SUCCESS` | Không thể (cùng 1 `prisma.$transaction`, `L691-712`) | Không thể (cùng 1 `prisma.$transaction`, `L956-963`) | Không thể (nested `payments.create`, `L304-328`) | `VERIFIED_FIXED` |
| 2. Invoice `PAID` nhưng ServiceSession chưa `CLOSED` | Không thể (cùng 1 `prisma.$transaction`, `L714-717`) | Không thể (cùng 1 `prisma.$transaction`, `L964-967`) | Không thể (cùng 1 `prisma.$transaction`, `L369-375`) | `VERIFIED_FIXED` |
| 3. Session `CLOSED` nhưng Invoice chưa `PAID` | Không thể trong luồng webhook (`L691-717`) | Không thể trong luồng reconcile (`L956-967`) | Không thể trên DB thật (`L304-375`) | `VERIFIED_FIXED` |
| 4. Bàn giải phóng (`CLEANING`) khi thanh toán chưa thành công | Không thể (chỉ chạy trong nhánh `verification.status === 'SUCCESS'` bên trong `tx`, `L719-724`) | Không thể (chỉ chạy trong `tx` sau khi `verified && SUCCESS`, `L968-971`) | Không thể trên DB thật (`L378-381`) | `VERIFIED_FIXED` |
| 5. AuditLog ghi thành công dù transaction rollback | Không ghi AuditLog (xem D-1 bên dưới) | Không thể (gọi `recordAuditLog` SAU khi `prisma.$transaction` commit, `L1012`) | Không ghi AuditLog | `PARTIALLY_VERIFIED` (xem D-1, D-2) |

**Phát hiện tồn tại ở Mục D:**
1. **[MEDIUM — `PARTIALLY_VERIFIED`] `processGatewayWebhook` hoàn toàn KHÔNG ghi `AuditLog`, và cả Webhook lẫn Reconcile đều KHÔNG xử lý `Order`/`OrderItem` còn mở trên KDS:**
   - **Vị trí:** `server/src/modules/invoices/invoice.service.ts:690-725` (`processGatewayWebhook`), `L956-973` (`reconcilePayment`), đối chiếu với `processPayment` (`L331-366`).
   - **Bằng chứng:**
     - `processGatewayWebhook` không gọi `recordAuditLog` cả khi chốt `PAID` thành công lẫn khi phát hiện webhook gian lận/lệch tiền.
     - Cả `processGatewayWebhook` và `reconcilePayment` đều đóng `ServiceSession -> CLOSED` và chuyển `RestaurantTable -> CLEANING` nhưng bỏ qua cập nhật `Order` / `OrderItem` (`PENDING` -> `CANCELLED`, `COOKING/READY` -> `SERVED`), dễ để lại món mồ côi trên KDS sau khi bàn đã đóng.
2. **[MEDIUM — `PARTIALLY_VERIFIED`] `AuditLog` trong `reconcilePayment` (và `refundInvoice`) nằm ngoài `prisma.$transaction`, không đặt `critical: true`, và thiếu `userId`/`userEmail`:**
   - **Vị trí:** `server/src/modules/invoices/invoice.service.ts:1012-1021` (và `L530-538`), `server/src/lib/audit.ts:69-91`.
   - **Bằng chứng:** Do gọi `recordAuditLog` sau khi `tx` đã commit và không truyền `critical: true`, nếu `prisma.auditLog.create` lỗi thì `audit.ts:88-90` chỉ ghi log lỗi và trả `null` $\rightarrow$ giao dịch tài chính đã `PAID` nhưng mất dấu vết kiểm toán (non-atomic giữa business tx và audit log). Ngoài ra `reconcilePayment` không truyền `userId`/`userEmail` của nhân viên thực hiện đối soát (controller tại `invoice.controller.ts:86-90` cũng không truyền `userId`/`email`).
3. **[LOW — `PARTIALLY_VERIFIED`] `reconcilePayment` đọc `payment.invoice.session.tableId` từ ngoài transaction & không phát `realtimeEvents.notifyPaymentCompleted`:**
   - **Vị trí:** `server/src/modules/invoices/invoice.service.ts:778, 968-971`.
   - **Bằng chứng:** `tableId` được lấy từ query đọc trước transaction (stale read, không khóa `ServiceSession`). Sau khi đối soát thành công cũng không gọi `realtimeEvents.notifyPaymentCompleted` để cập nhật realtime cho màn hình POS/Sơ đồ bàn như `processGatewayWebhook` (`L758-765`).

---

### MỤC E — RECONCILIATION

**Những điểm ĐÃ ĐẠT (`VERIFIED_FIXED`):**
- Không còn bất kỳ stub nào trả về `SUCCESS`: `MockSandboxGatewayProvider.queryTransaction` (`paymentGateway.ts:167-186`) trả `BLOCKED` (Production) / `UNSUPPORTED` (Dev/Test); `VNPayGatewayProvider.queryTransaction` (`paymentGateway.ts:308-330`) trả `BLOCKED` (thiếu credentials) / `UNSUPPORTED` (chưa tích hợp QueryDR thực); cả hai đều có `verified: false`.
- `invoice.service.ts:863-878` chặn tuyệt đối mọi kết quả có `!queryResult || !queryResult.verified` hoặc trạng thái `UNSUPPORTED` / `BLOCKED` / `PENDING`.
- Đối chiếu bắt buộc `transactionCode`, `invoiceNumber`, và `amount` (`L908-921`) trước khi chuyển `PAID`.
- Chặn `FAILED`, `CANCELLED`, `REFUNDED` ở cả trước truy vấn (`L809-834`) lẫn **sau khi giữ khóa `SELECT ... FOR UPDATE`** trên cả `"Invoice"` và `"Payment"` (`L925-954`).
- Hai request reconcile đồng thời được kiểm chứng qua `FOR UPDATE` + kiểm tra lại trạng thái sau khóa (`L939-941`, Test #14).

**Phát hiện tồn tại ở Mục E:**
1. **[HIGH — `PARTIALLY_VERIFIED`] Endpoint đối soát dùng HTTP `GET` và quyền chỉ đọc `payments.read` cho nghiệp vụ GHI/ĐỔI TRẠNG THÁI TÀI CHÍNH:**
   - **Vị trí:** `server/src/modules/invoices/invoice.routes.ts:37-42`, `server/src/lib/permissions.ts:51, 101, 158`.
   - **Bằng chứng:** `router.get('/reconcile/:transactionCode', authenticate, requirePermissions('payments.read'), invoiceController.reconcilePayment)`.
     - Về mặt bảo mật HTTP/REST: `GET` phải an toàn/không gây side-effect, nhưng route này cập nhật `Payment`, `Invoice`, `ServiceSession`, `RestaurantTable`, `AuditLog` (có thể bị kích hoạt ngoài ý muốn qua prefetch/retry/proxy).
     - Về mặt RBAC: hiện tại chỉ `SUPER_ADMIN`, `MANAGER`, `CASHIER` có `payments.read`, nên vai trò khác (`WAITER`, `CHEF`, `CUSTOMER`) vẫn bị chặn 403; nhưng việc gắn quyền đọc (`payments.read`) vào hành động chốt thanh toán vi phạm nguyên tắc đặc quyền tối thiểu (nếu thêm vai trò kế toán/kiểm toán chỉ đọc sẽ bị leo thang quyền chốt hóa đơn).
2. **[HIGH — `PARTIALLY_VERIFIED`] Branch Scoping fail-open khi `callerBranchId` là `null`/`undefined` & tham chiếu role không tồn tại `'ADMIN'`:**
   - **Vị trí:** `server/src/modules/invoices/invoice.service.ts:786-795`.
   - **Bằng chứng:**
     ```ts
     if (
       callerRole &&
       callerRole !== 'SUPER_ADMIN' &&
       callerRole !== 'ADMIN' &&
       callerBranchId &&
       payment.invoice?.session?.branchId &&
       payment.invoice.session.branchId !== callerBranchId
     )
     ```
     - Nếu một tài khoản không phải `SUPER_ADMIN` (ví dụ `CASHIER`/`MANAGER`) có `branchId = null` trong JWT/DB, điều kiện `callerBranchId` là falsy $\rightarrow$ **bỏ qua hoàn toàn kiểm tra cách ly chi nhánh** (fail-open!).
     - Ngoài ra role `'ADMIN'` không tồn tại trong enum `UserRole` (`schema.prisma:14-23`), là mã thừa tiềm ẩn rủi ro nếu có token mang role này.
3. **[MEDIUM — `PARTIALLY_VERIFIED`] Nhánh `queryResult.status === 'FAILED'` không đối chiếu `transactionCode`/`invoiceNumber` và không ghi `AuditLog`:**
   - **Vị trí:** `server/src/modules/invoices/invoice.service.ts:881-904`.
   - **Bằng chứng:** Nếu cổng trả `{ verified: true, status: 'FAILED' }`, code chuyển `Payment` từ `PENDING` sang `FAILED` (trạng thái khóa vĩnh viễn không thể reconcile lại) mà không xác minh `queryResult.transactionCode === payment.transactionCode` hay `queryResult.invoiceNumber === payment.invoice.invoiceNumber`, và không ghi `AuditLog`.
4. **[MEDIUM — `PARTIALLY_VERIFIED`] Không kiểm tra lại `lockedInv.finalAmount` sau khi giữ khóa `FOR UPDATE` & cho phép số tiền thập phân qua `Math.round`:**
   - **Vị trí:** `server/src/modules/invoices/invoice.service.ts:915-927`.
   - **Bằng chứng:** `expectedAmount` được tính từ `payment.invoice.finalAmount` đọc **trước** transaction (`L916`). Bên trong transaction (`L926`), câu lệnh SQL đã `SELECT ... "finalAmount"` vào `lockedInv` nhưng **không hề so sánh lại `lockedInv.finalAmount` với `verifiedAmount`**. Đồng thời `L917` dùng `Math.round(verifiedAmount)` thay vì yêu cầu `Number.isInteger(verifiedAmount)`.

---

## 4. BẢNG THAM CHIẾU VỊ TRÍ FILE, FUNCTION VÀ LINE NUMBER

| Mã phát hiện | Mức độ | File | Function | Line(s) |
|---|---|---|---|---|
| A-1 | MEDIUM | `server/src/modules/invoices/paymentGateway.ts` | `isProductionRuntime` | L47–49 |
| A-2 | MEDIUM | `server/src/modules/invoices/paymentGateway.ts` | `getSandboxWebhookSecret` | L51–53 |
| B-1 | HIGH | `server/src/modules/invoices/paymentGateway.ts` / `invoice.routes.ts` / `invoice.controller.ts` | `VNPayGatewayProvider.verifyWebhook` / `handleWebhook` | `paymentGateway.ts:231-232, 275-296`; `invoice.routes.ts:31-34`; `invoice.controller.ts:68-76` |
| B-2 | MEDIUM | `server/src/modules/invoices/paymentGateway.ts` / `invoice.service.ts` | `verifyWebhook` / `processGatewayWebhook` / `reconcilePayment` | `paymentGateway.ts:161, 295-296`; `invoice.service.ts:656-659, 915-921` |
| B-3 | MEDIUM | `server/src/modules/invoices/paymentGateway.ts` | `VNPayGatewayProvider.verifyWebhook` | L287–294 |
| B-4 | LOW | `server/src/modules/invoices/paymentGateway.ts` / `invoice.controller.ts` | `signMockSandboxWebhook` / `handleWebhook` | `paymentGateway.ts:62-67`; `invoice.controller.ts:71` |
| C-1 | MEDIUM | `server/src/modules/invoices/invoice.service.ts` | `InvoiceService.processGatewayWebhook` | L588–608, L702–711, L768–772 |
| C-2 | HIGH | `server/src/modules/invoices/invoice.service.ts` | `InvoiceService.processGatewayWebhook` | L672–701 |
| C-3 | MEDIUM | `server/src/modules/invoices/invoice.service.ts` | `InvoiceService.processGatewayWebhook` | L568–570, L589, L707 |
| C-4 | LOW | `server/src/modules/invoices/invoice.service.ts` | `InvoiceService.processGatewayWebhook` | L611–623 |
| D-1 | MEDIUM | `server/src/modules/invoices/invoice.service.ts` | `processGatewayWebhook` / `reconcilePayment` | L690–725, L956–973 |
| D-2 | MEDIUM | `server/src/modules/invoices/invoice.service.ts` / `audit.ts` | `reconcilePayment` / `refundInvoice` / `recordAuditLog` | `invoice.service.ts:530-538, 1012-1021`; `audit.ts:69-91` |
| D-3 | LOW | `server/src/modules/invoices/invoice.service.ts` | `InvoiceService.reconcilePayment` | L778, L968–971 |
| E-1 | HIGH | `server/src/modules/invoices/invoice.routes.ts` / `permissions.ts` | `invoiceRoutes` (`GET /reconcile/:transactionCode`) | `invoice.routes.ts:37-42`; `permissions.ts:51, 101, 158` |
| E-2 | HIGH | `server/src/modules/invoices/invoice.service.ts` | `InvoiceService.reconcilePayment` | L786–795 |
| E-3 | MEDIUM | `server/src/modules/invoices/invoice.service.ts` | `InvoiceService.reconcilePayment` | L881–904 |
| E-4 | MEDIUM | `server/src/modules/invoices/invoice.service.ts` | `InvoiceService.reconcilePayment` | L915–927 |

---

## 5. KẾT QUẢ TEST THỰC SỰ ĐÃ CHẠY VÀ CÂU LỆNH

### 5.1. Lệnh kiểm chứng thực thi TRONG phiên Wave 1A.1 (100% READ-ONLY — 0 ghi DB)
Tuân thủ nghiêm yêu cầu cuối cùng **"Không ghi database"**, trong Wave 1A.1 **không chạy lại** các bộ test Vitest có thao tác ghi DB. Các lệnh đã chạy trực tiếp trong 1A.1:
1. Kiểm tra Git & SHA-256 BEFORE & AFTER:
   ```powershell
   git rev-parse HEAD
   (git status --porcelain | Measure-Object).Count
   Get-FileHash server/src/modules/invoices/paymentGateway.ts, server/src/modules/invoices/invoice.service.ts, server/src/modules/invoices/invoice.routes.ts, server/src/modules/invoices/invoice.controller.ts, server/tests/wave1a_payment_security.test.ts
   ```
   - Kết quả: HEAD giữ nguyên `6a0d1aaf520f82e7ece20022e77027ae47aad694`, 5/5 SHA-256 khớp tuyệt đối trước/sau.
2. Quét toàn bộ đường gọi gateway/provider/secret/permission:
   ```powershell
   git grep -n -E "getPaymentGateway|MockSandboxGatewayProvider|VNPayGatewayProvider|processGatewayWebhook|reconcilePayment|SANDBOX_WEBHOOK_SECRET|VNPAY_HASH_SECRET|VNPAY_TMN_CODE|vnp_SecureHash|payments\.read" -- server/ docs/
   ```
   - Kết quả: Exit Code 0, xác định đủ 2 call sites của `getPaymentGateway()` trong `server/src/`.
3. Kiểm tra chỉ mục và ràng buộc vật lý trên PostgreSQL `restaurant_test_db` (chỉ đọc `SELECT`):
   ```powershell
   $env:NODE_PATH="$PWD\node_modules"; npx tsx "...\scratch\audit_wave1a1_db_schema.ts"
   ```
   - Kết quả: `current_database = restaurant_test_db`; xác nhận đủ 4 unique index vật lý (`Payment_transactionCode_key`, `Invoice_invoiceNumber_key`, `Invoice_sessionId_key`, `Payment_idempotencyKey_key`) và đủ các khóa ngoại (`Payment_invoiceId_fkey`, `Invoice_sessionId_fkey`).

### 5.2. Bằng chứng chạy test trên CHÍNH BỘ MÃ NGUỒN NÀY (không có bất kỳ thay đổi mã nguồn nào kể từ lúc chạy — chứng minh bằng SHA-256)
Các lệnh sau đã chạy ngay trước 1A.1 trên đúng bộ file có cùng SHA-256 (log lưu tại `.system_generated/steps/8111/output.txt` và `.system_generated/steps/8116/output.txt`):
1. `npm run build --workspace=server` (`tsc`) $\rightarrow$ **Exit Code 0** (0 lỗi TypeScript).
2. `npm test --workspace=server -- tests/wave1a_payment_security.test.ts tests/payment_consistency_advanced.test.ts tests/deep_verification_release.test.ts tests/billing.test.ts tests/persistent_db_hardening_52c.test.ts` $\rightarrow$ **5/5 files PASS, 57/57 tests PASS** (8.37s, Exit Code 0; trong đó `wave1a_payment_security.test.ts` **14/14 PASS**).
3. `npm test --workspace=server` $\rightarrow$ **28/28 files PASS, 328/328 tests PASS** (44.32s, Exit Code 0, mọi file đều xác nhận `restaurant_test_db` qua `VITEST DB ISOLATION GUARD`).

**Đánh giá độ phủ của test hiện có:**
- Bộ test hiện có **chưa phủ** các kịch bản biên phát hiện trong kiểm toán 1A.1:
  - Webhook `SUCCESS` nhắm vào `Payment` đang ở trạng thái `FAILED` (C-2).
  - Race condition 2 webhook đồng thời dùng cùng `transactionCode` cho **2 hóa đơn khác nhau** (C-1, xử lý `P2002`).
  - Payload VNPay chứa khoảng trắng (`+` vs `%20`), giá trị mảng/object (HPP), `vnp_Amount` không chia hết cho 100 (B-1, B-2).
  - Reconcile gọi bởi tài khoản non-`SUPER_ADMIN` có `branchId = null` (E-2).
  - Reconcile nhánh `queryResult.status === 'FAILED'` với sai `transactionCode`/`invoiceNumber` (E-3).
  - `billing.test.ts` hiện vẫn chạy các test idempotency trên `inMemoryDB` (`ses-001` không có trong PostgreSQL, gây log `Prisma process payment fallback` vì `REQUIRE_PERSISTENT_DB` không được bật trong lệnh `vitest run` mặc định).

---

## 6. NHỮNG ĐIỂM CHƯA THỂ XÁC MINH

1. **Tương thích thực tế với VNPay Sandbox/Production 2.1.0 (`NEEDS_EXTERNAL_CONFIRMATION`):**
   - Không có tài liệu đặc tả merchant VNPay chính thức trong repository và không có thông tin merchant thật (`VNPAY_TMN_CODE`, `VNPAY_HASH_SECRET`, IP whitelist). Chưa thể xác minh thực địa chữ ký HMAC-SHA512 cho payload chứa khoảng trắng/ký tự tiếng Việt và phương thức IPN (`GET` vs `POST`).
2. **Tích hợp Live VNPay QueryDR HTTP API (`NEEDS_EXTERNAL_CONFIRMATION`):**
   - `VNPayGatewayProvider.queryTransaction()` hiện trả `UNSUPPORTED`/`BLOCKED` (`verified: false`); luồng đối soát `SUCCESS` thật chỉ được kiểm thử qua `vi.spyOn(VNPayGatewayProvider.prototype, 'queryTransaction')`.
3. **Cấu hình biến môi trường Production thực tế (`NEEDS_EXTERNAL_CONFIRMATION`):**
   - Không truy cập hạ tầng triển khai Production để xác minh giá trị thực tế của `NODE_ENV`, `APP_ENV`, `REQUIRE_PERSISTENT_DB`, `VNPAY_TMN_CODE`, `VNPAY_HASH_SECRET` và `SANDBOX_WEBHOOK_SECRET`.
4. **Hành vi `billing.test.ts` khi ép `REQUIRE_PERSISTENT_DB=true`:**
   - Do 1A.1 không chạy test ghi DB, chưa kiểm tra xem `billing.test.ts` có phụ thuộc `inMemoryDB` khi chạy riêng với `REQUIRE_PERSISTENT_DB=true` hay không (nhưng đã thấy dấu hiệu log `In-memory idempotent payment re-hit` trong log Step 8111).

---

## 7. MA TRẬN TRẠNG THÁI `DEF-SEC-01` VÀ `DEF-SEC-02`

| Mã DEF | Hạng mục kiểm toán | Trạng thái phân loại | Căn cứ tóm tắt |
|---|---|---|---|
| **DEF-SEC-01** | **Tổng thể DEF-SEC-01** | **`PARTIALLY_VERIFIED`** | Lỗ hổng gốc (mock fail-open không chữ ký & mặc định `isValid=true` & gateway lạ fallback về mock) đã **được chặn**; nhưng còn lỗi trạng thái `FAILED -> SUCCESS` trên webhook (`C-2`), sai lệch đặc tả VNPay 2.1.0 (`B-1`), `P2002` chưa map (`C-1`), thiếu `AuditLog` (`D-1`). |
| DEF-SEC-01.1 | Fail-closed `getPaymentGateway` & chặn Mock trong Production (`NODE_ENV`/`APP_ENV`) | `PARTIALLY_VERIFIED` | Whitelist & block `production` đã có (`paymentGateway.ts:47, 96, 112, 168, 339`); còn nhạy hoa-thường & default `SANDBOX_WEBHOOK_SECRET` (A-1, A-2). |
| DEF-SEC-01.2 | Loại bỏ `isValid = true` mặc định & kiểm tra HMAC (`timingSafeEqual`) | `VERIFIED_FIXED` | Cả Mock SHA-256 và VNPay SHA-512 đều fail-closed khi thiếu secret/signature và dùng `timingSafeEqual`. |
| DEF-SEC-01.3 | Tương thích chuẩn VNPay 2.1.0 (`+` encoding, lọc `vnp_*`, chống HPP, `GET` IPN) | `NEEDS_EXTERNAL_CONFIRMATION` | Chưa có tài liệu VNPay trong repo; code hiện dùng `%20`, nhận mảng/object không lọc, chỉ mở `POST` (B-1, B-2, B-3). |
| DEF-SEC-01.4 | Chống replay `transactionCode`, khóa `FOR UPDATE`, unique index DB | `PARTIALLY_VERIFIED` | Unique index vật lý + `FOR UPDATE` đã có; nhưng còn **C-2 (`NOT_FIXED`: webhook ghi đè `Payment FAILED -> SUCCESS`)**, C-1 (`P2002` trả 500), C-3 (không check `paymentMethod`). |
| DEF-SEC-01.5 | Atomicity (Invoice/Payment/Session/Table/AuditLog) trên webhook | `PARTIALLY_VERIFIED` | 4 bảng `Invoice/Payment/Session/Table` nguyên tử trong 1 `tx`; nhưng thiếu `AuditLog` và không đóng `Order`/`OrderItem` trên KDS (D-1). |
| **DEF-SEC-02** | **Tổng thể DEF-SEC-02** | **`PARTIALLY_VERIFIED`** | Lỗ hổng gốc (stub `SUCCESS` giả lập tự chốt `PENDING`/`FAILED` thành `PAID`) đã **bị xóa bỏ hoàn toàn**; nhưng còn lỗ hổng HTTP `GET` + `payments.read` (`E-1`), branch-scoping fail-open khi `branchId=null` (`E-2`), `FAILED` branch thiếu đối chiếu mã (`E-3`), và không re-check `lockedInv.finalAmount` sau khóa (`E-4`). |
| DEF-SEC-02.1 | Xóa hoàn toàn stub `SUCCESS` & trả `UNSUPPORTED`/`BLOCKED` (`verified: false`) | `VERIFIED_FIXED` | Xác nhận tại `paymentGateway.ts:167-186, 308-330` và `invoice.service.ts:863-878`. |
| DEF-SEC-02.2 | Chặn `FAILED`/`CANCELLED`/`REFUNDED` & khóa `FOR UPDATE` chống race condition | `VERIFIED_FIXED` | Kiểm tra cả trước (`L809-834`) và sau khóa `FOR UPDATE` trên `Invoice` + `Payment` (`L925-954`). |
| DEF-SEC-02.3 | Đối chiếu `transactionCode`/`invoiceNumber`/`amount` (nhánh `SUCCESS` & `FAILED`) | `PARTIALLY_VERIFIED` | Nhánh `SUCCESS` kiểm tra trước khóa nhưng không re-check `lockedInv.finalAmount` sau khóa & dùng `Math.round` (E-4); nhánh `FAILED` không đối chiếu mã (E-3). |
| DEF-SEC-02.4 | Bảo mật endpoint & cách ly chi nhánh (`GET` + `payments.read` + `callerBranchId`) | `NOT_FIXED` | Route vẫn là `GET` + `payments.read` (E-1) và `reconcilePayment` bỏ qua branch check nếu `callerBranchId` là null/undefined (E-2). |
| DEF-SEC-02.5 | AuditLog atomicity & Live VNPay QueryDR | `NEEDS_EXTERNAL_CONFIRMATION` | AuditLog gọi ngoài `tx`, không `critical: true`, thiếu `userId`/`userEmail` (D-2); QueryDR thật chờ tài khoản Merchant VNPay. |

---

## 8. KẾT LUẬN GO / HOLD CHO VIỆC ĐÓNG `DEF-SEC-01` & `DEF-SEC-02`

- **QUYẾT ĐỊNH: `HOLD` (CHƯA ĐÓNG HOÀN TOÀN `DEF-SEC-01` & `DEF-SEC-02`)**
- **Lý do kỹ thuật:**
  1. Hai lỗ hổng P0 nguyên bản (webhook không chữ ký tự chốt `PAID` và reconcile stub `SUCCESS` giả lập) **đã được khắc phục ở tầng cốt lõi**, giảm thiểu ngay rủi ro khai thác trực diện.
  2. Tuy nhiên, kiểm toán độc lập phát hiện **4 phát hiện mức HIGH** (`C-2`, `B-1`, `E-1`, `E-2`) và **9 phát hiện mức MEDIUM** ảnh hưởng trực tiếp tới tính toàn vẹn trạng thái thanh toán (`FAILED -> SUCCESS` trên webhook), kiểm soát phân quyền/cách ly chi nhánh (`GET` + `payments.read`, `callerBranchId = null` fail-open), tính nguyên tử kiểm toán (`AuditLog`), và khả năng tương thích thực tế với VNPay 2.1.0.
  3. Theo nguyên tắc không đóng DEF chỉ dựa trên test PASS, kiến nghị giữ `DEF-SEC-01` và `DEF-SEC-02` ở trạng thái **`PARTIALLY_VERIFIED`** cho đến khi hoàn tất patch nhỏ **Wave 1A.2** dưới đây.

---

## 9. DANH SÁCH LỖI CẦN CHUYỂN SANG WAVE TIẾP THEO (ĐỀ XUẤT PATCH WAVE 1A.2 — CHỜ PHÊ DUYỆT)

Không tự ý sửa trong Wave 1A.1. Đề xuất gom toàn bộ các mục sau vào **Wave 1A.2 — Payment Security Patch Closure** (chỉ chạm 4 file trong `server/src/modules/invoices/` + `server/tests/wave1a_payment_security.test.ts`):

1. **[P1 / HIGH — C-2]** Chặn `processGatewayWebhook` ghi đè `Payment` đang ở trạng thái `FAILED` hoặc `REFUNDED` thành `SUCCESS`: chỉ cho phép cập nhật khi `matchingPayment.status === 'PENDING'`; nếu `matchingPayment.status !== 'PENDING'` thì trả về từ chối (blocked / terminal state).
2. **[P1 / HIGH — E-2]** Chuyển branch scoping trong `reconcilePayment` sang **fail-closed**: bỏ chuỗi role không tồn tại `'ADMIN'`, và bắt buộc ném `403 ForbiddenError` nếu `callerRole !== 'SUPER_ADMIN'` mà thiếu `callerBranchId` hoặc `callerBranchId !== payment.invoice.session.branchId`.
3. **[P1 / HIGH — E-1]** Đổi endpoint đối soát từ `GET /reconcile/:transactionCode` sang `POST /reconcile/:transactionCode` (hoặc giữ alias đọc riêng không mutate) và nâng quyền tối thiểu từ `payments.read` lên `payments.create` (hoặc quyền mới `payments.reconcile`); cập nhật tài liệu & test liên quan.
4. **[P1 / HIGH — B-1, B-2, B-3]** Chuẩn hóa `VNPayGatewayProvider.verifyWebhook`:
   - Xác nhận đặc tả VNPay 2.1.0 (encode `+` thay `%20`, lọc khóa `vnp_*` không rỗng, từ chối tham số dạng mảng/object HPP, xác nhận `GET` IPN vs `POST` webhook).
   - Bắt buộc `rawVnpAmount % 100 === 0` và `Number.isInteger(receivedAmount)` (không làm tròn bằng `Math.round`).
   - Bắt buộc cấu hình cả `VNPAY_TMN_CODE` lẫn `VNPAY_HASH_SECRET` và kiểm tra `vnp_TransactionStatus === '00'` khi xác thực VNPay.
   - Tách rõ nguồn chữ ký theo gateway (`x-signature` cho Sandbox, `vnp_SecureHash` cho VNPay).
5. **[P2 / MEDIUM — A-1, A-2]** Chuẩn hóa `isProductionRuntime()` không phân biệt hoa-thường (`toLowerCase()` + hỗ trợ `'prod'`, `'production'`), và bắt buộc thiết lập `SANDBOX_WEBHOOK_SECRET` tường minh (không fallback chuỗi cố định trong non-test runtime).
6. **[P2 / MEDIUM — C-1, C-3, C-4]** Bắt lỗi Prisma `P2002` trong `processGatewayWebhook` để trả `400`/`409` rõ ràng (kèm test 2 invoice khác nhau tranh chấp cùng 1 `transactionCode`); đối chiếu `gatewayName` với `lockedInv.paymentMethod`; kiểm tra khớp `txnCode` trên nhánh idempotent `PAID`.
7. **[P2 / MEDIUM — E-3, E-4]** Trong `reconcilePayment`: đối chiếu `transactionCode`/`invoiceNumber` ở cả nhánh `FAILED`; so sánh lại `lockedInv.finalAmount` **sau khi giữ khóa `FOR UPDATE`**; dùng `Number.isInteger(verifiedAmount)`.
8. **[P2 / MEDIUM — D-1, D-2, D-3]** Đưa `AuditLog` vào ngay trong cùng `prisma.$transaction` (dùng `tx.auditLog.create`) cho cả `processGatewayWebhook` (SUCCESS + REJECTED/MISMATCH), `reconcilePayment` (kèm `userId`/`userEmail`), và `refundInvoice`; xử lý đồng bộ đóng `Order`/`OrderItem` trên KDS khi chốt thanh toán qua webhook/reconcile; đọc `tableId` sau khi khóa và phát `realtimeEvents.notifyPaymentCompleted` trong `reconcilePayment`.

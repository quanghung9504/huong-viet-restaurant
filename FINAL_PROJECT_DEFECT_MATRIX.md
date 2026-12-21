# FINAL PROJECT DEFECT MATRIX — HƯƠNG VIỆT RMS
## GIAI ĐOẠN 1 & 2: FULL PROJECT READ-ONLY AUDIT & GAP ANALYSIS
### NGUYÊN TẮC: FIX REMAINING DEFECTS ONLY — DO NOT REIMPLEMENT COMPLETED FEATURES

**Dự án:** Hệ thống Quản lý Nhà hàng & Đặt bàn Trực tuyến Hương Việt RMS  
**Project Root:** `E:\Hệ thống quản lý nhà hàng và đặt bàn trực tuyến`  
**Base Git HEAD tham chiếu:** `6a0d1aaf520f82e7ece20022e77027ae47aad694` (Bảo toàn nguyên vẹn — `66` modified, `178` untracked)  
**Test DB:** `restaurant_test_db` (PostgreSQL 16.15)  
**Production DB:** `restaurant_db` (`STRICT READ-ONLY / ZERO WRITE`)  
**Chế độ thực hiện:** **STRICT READ-ONLY AUDIT** (`0` chỉnh sửa mã nguồn, `0` thao tác ghi DB, `0` cleanup, `0` seed, `0` commit/push)  
**Thời điểm hoàn tất kiểm toán:** 2026-12-01 21:24 ICT  

---

## 1. TỔNG QUAN KẾT QUẢ KIỂM TOÁN (EXECUTIVE AUDIT SUMMARY)

Cuộc kiểm toán đọc-duy-nhất đã rà soát trực tiếp toàn bộ **16 module Backend** (`server/src/`), **toàn bộ trang & component Frontend của 8 vai trò** (`client/src/`), **Prisma schema** (`npx prisma validate` PASS, 2 migrations), **27 file test**, và **toàn bộ hồ sơ Checkpoint 3.1A $\rightarrow$ 5.2C Phase 2B**.

| Trạng thái phân loại | Số lượng hạng mục | Ý nghĩa & Hành động |
| :--- | :---: | :--- |
| **`FIXED_VERIFIED`** | **14 hạng mục lớn** | Đã hoàn thiện & xác minh trực tiếp trong mã nguồn — **CẤM sửa lại / CẤM viết lại** |
| **`PARTIALLY_FIXED`** | **14 lỗi** | Đã sửa ở một số nhánh/module từ các checkpoint trước nhưng vẫn còn khe hở ở nhánh khác |
| **`OPEN`** | **21 lỗi** | Lỗi tồn tại thực tế trong mã nguồn hiện tại, chưa từng được xử lý |
| **`REGRESSION`** | **1 lỗi** | `KitchenKDSPage` vẫn hiển thị nút `SERVED` cho `CHEF` dù Backend đã khóa DEF-01 |
| **`FIXED_UNVERIFIED`** | **1 hạng mục** | VNPay Sandbox ký thật với cổng `sandbox.vnpayment.vn` (chưa có merchant credentials thật để test trực tiếp) |
| **`BLOCKED`** | **3 hạng mục** | Dọn dữ liệu `restaurant_test_db` (Phase 2B Approval), nạp Fixture UAT `F-01..F-03`, Production Cutover |
| **Tổng lỗi còn lại cần xem xét sửa (`OPEN` + `PARTIALLY_FIXED` + `REGRESSION`)** | **36 lỗi** | Gồm **11 Critical**, **14 High**, **9 Medium**, **2 Low (nhóm)** |

---

## 2. ĐỐI CHIẾU 16 HẠNG MỤC ƯU TIÊN TỪ CHECKPOINT TRƯỚC (MỤC VIII)

| STT | Hạng mục | Báo cáo lịch sử | Trạng thái thực tế (Code-Verified) | Bằng chứng / Ghi chú |
| :---: | :--- | :--- | :---: | :--- |
| 1 | **DB Fallback (`inMemoryDB`)** | Phase 2C báo cáo 56/56 methods guarded | **`PARTIALLY_FIXED`** | 56/56 methods dùng `inMemoryDB` đã có guard, **NHƯNG** còn sót 3 catch-blocks trong `invoice.service.ts:137-150,203-206,243-245`, và nuốt lỗi DB trả `200 OK` trong `forecast.service.ts` + `search.service.ts`. |
| 2 | **Test Launcher & Physical DB Guard** | Checkpoint 4.1B / 5.2B | **`FIXED_VERIFIED`** | `start_test_backend.ts` ép `NODE_ENV=test`, `REQUIRE_PERSISTENT_DB=true`; `prisma.ts` chạy `SELECT current_database()` chặn `restaurant_db`. Không sửa lại. |
| 3 | **Stocktake (`DRAFT -> COUNTING`)** | Checkpoint 5.2B | **`PARTIALLY_FIXED`** | Backend `startCounting()` có snapshot tươi + Advisory Lock, **NHƯNG** `PUT /stocktakes/:id/items` trên `DRAFT` bỏ qua `startCounting`, `createStocktakeSession` bỏ sót trạng thái `'APPROVED'`, `startCounting` chưa cập nhật `totalVariance*`, và **Frontend `StockAuditTab.tsx` hoàn toàn chưa gọi API Stocktake Session**. |
| 4 | **Operational Freeze** | Checkpoint 3.1C / 5.2B | **`PARTIALLY_FIXED`** | `order` (BOM deduct), `purchase-order` (receive), `inventory` (`addStockMovement`) có `assertBranchNotFrozen`, **NHƯNG** `order.service.ts:491` (chuyển hủy sang `EXPORT_SPOILAGE`) và `stocktake.service.ts:693` (`REOPEN`) chưa thu giữ Advisory Lock. |
| 5 | **Inventory Lock Protocol** | Checkpoint 5.2B | **`PARTIALLY_FIXED`** | 4 nhánh ghi kho đã dùng chung thứ tự `Advisory -> Freeze -> Row ASC`, **NHƯNG** `inventory-lock.helper.ts:30-35,65-85` bắt lỗi và fallback sang `findMany` không khóa; `order.service.ts` & `inventory.service.ts` vẫn dùng `Number()` float thay vì `Prisma.Decimal`. |
| 6 | **Opening Balance Safety** | Checkpoint 3.4 / 5.2B | **`FIXED_VERIFIED`** | `seed_test_opening_balance.ts` có Physical DB Guard, Advisory Lock, Idempotency, `OPENING_BALANCE`, `Decimal(14,4)`; Production Zero-Write. Không sửa lại. |
| 7 | **InventoryMovement & BranchInventory** | Checkpoint 3.2 / 5.2B | **`PARTIALLY_FIXED`** | `purchase-order.service.ts` dùng thuần `BranchInventory` + `Decimal`, **NHƯNG** `order.service.ts:439` tự khởi tạo `BranchInventory` từ `Ingredient.currentStock` cũ; `PENDING -> READY -> SERVED` bỏ qua trừ kho BOM; `stocktake POST` có thể lệch `balanceBefore + diff !== balanceAfter`; `ADJUSTMENT` âm cho phép tồn kho âm. |
| 8 | **KDS Branch Isolation & RBAC** | Checkpoint 4.2B / 5.1 | **`PARTIALLY_FIXED`** | Backend `order.controller.ts:62-73` lọc branch đúng khi `branchId` non-null; **NHƯNG** Socket.IO global room `room_kitchen` vẫn nhận event mọi chi nhánh, và `KitchenKDSPage.tsx:315-324` vẫn hiển thị nút `SERVED` cho `CHEF`. |
| 9 | **Waiter `READY -> SERVED` (DEF-01)** | Checkpoint 4.2B / 5.1 | **`REGRESSION`** (UI) / **`FIXED_VERIFIED`** (API) | Backend `order.service.ts:359-379` khóa chuẩn 13/13 tests PASS; **NHƯNG** Frontend `KitchenKDSPage.tsx:315-324` vẫn vẽ nút "Đã bưng ra bàn (Hoàn tất)" cho `CHEF` (click bị lỗi 403 + `alert()`). |
| 10 | **Multi-Tab Authentication** | Checkpoint 4.2 / 5.2C | **`FIXED_VERIFIED`** | 100% `sessionStorage`, `0` lệnh đọc `localStorage.getItem('token'/'user')`, đã kiểm chứng bằng isolated Chrome 2 tab cùng `BrowserContext` (Phase 5). Không sửa lại. *(Chỉ sửa riêng `RegisterPage.tsx` không đồng bộ `AuthContext`.)* |
| 11 | **Socket.IO Real WebSocket & Room Auth** | Checkpoint 5.2C Phase 5 | **`PARTIALLY_FIXED`** | WebSocket nâng cấp thật `polling -> websocket`, JWT auth & reconnect hoạt động, phòng có hậu tố `_branchId` đã cô lập; **NHƯNG** phòng toàn cục (`room_kitchen`, `room_waiter`, `room_cashier`, ...) vẫn cho staff 1 chi nhánh join và nhận event của chi nhánh khác. |
| 12 | **UAT Cleanup (Phase 2B)** | Phase 2B Approval Gate | **`BLOCKED`** | Đã đối soát 100% 565 sessions / 1,107 orders / 367 reservations / 11 tables; chờ chủ dự án phê duyệt Ma trận `CHECKPOINT_5_2C_APPROVAL_MATRIX.md`. |
| 13 | **UAT Fixture (`F-01..F-03`)** | Phase 3 Revised 2B | **`BLOCKED`** | Đã thiết kế mã phiên bản ổn định `UAT-FIX-52C-V1-HV-Q1/Q3`, chuẩn hóa HV-Q3 2 khu vực 6 bàn, giữ BOM thật `LAU-01/02/06`, giữ `Shift` rỗng; chờ phê duyệt thực thi. *(Cần đảm bảo phân biệt target stock vs delta movement khi viết script.)* |
| 14 | **Reservation (`CHECKED_IN` & Double-Booking)** | Phase 2B / Audit | **`PARTIALLY_FIXED`** | Kế hoạch cleanup không tự hủy `CHECKED_IN` (**đạt**); **NHƯNG** mã nguồn `reservation.service.ts:136` & `tableCapacityEngine.ts:167` sai công thức cửa sổ trùng giờ (dùng `durationMinutes` của request đến thay vì của đặt bàn hiện có) + thiếu transaction lock + lỗ hổng hủy đặt bàn bằng 3 số cuối SĐT công khai. |
| 15 | **Table Status Safety** | Phase 2B / Audit | **`PARTIALLY_FIXED`** | Kế hoạch cleanup khóa không đổi `AVAILABLE` khi còn liên kết (**đạt**); **NHƯNG** API `PATCH /tables/:id/status` thiếu kiểm tra chi nhánh & thiếu chặn đổi trạng thái thủ công khi bàn đang có phiên mở; Frontend `ReceptionPage` còn dữ liệu giả `SV-1763` / `1.245.000đ` và nút Check-in/Chuyển bàn giả. |
| 16 | **Git Preservation** | Checkpoint 4.0 $\rightarrow$ 5.2C | **`FIXED_VERIFIED`** | HEAD `6a0d1aaf520f82e7ece20022e77027ae47aad694` nguyên vẹn, 0 commit/push/reset/clean. Không sửa lại. |

---

## 3. CÁC CHỨC NĂNG ĐÃ HOÀN THIỆN (`FIXED_VERIFIED` — KHÔNG SỬA LẠI)

| STT | Chức năng đã hoàn chỉnh | Bằng chứng xác minh trực tiếp trong mã nguồn |
| :---: | :--- | :--- |
| 1 | **Physical Database Safety & Test Launcher** | `server/scripts/start_test_backend.ts`, `server/src/lib/prisma.ts`, `server/src/lib/envValidator.ts` |
| 2 | **Prisma Schema Validity & Constraints** | `npx prisma validate` PASS; unique `(branchId, ingredientId)`, `(referenceType, referenceId, ingredientId)`, `(branchId, code)` |
| 3 | **Zero `passwordHash` Leaks** | Mọi truy vấn `User` ở cả 16 module đều loại trừ `passwordHash` |
| 4 | **Auth Brute-Force Lockout & Rate Limiting** | `auth.service.ts:18-76` (5 lần sai khóa 15 phút), `securityMiddleware.ts` (`authRateLimiter` fail-safe) |
| 5 | **Multi-Tab Auth (`sessionStorage`) & `ProtectedRoute`** | `client/src/services/api.ts:35-104`, `AuthContext.tsx`, `ProtectedRoute.tsx`, Phase 5 Browser Test PASS |
| 6 | **Stocktake Four-Eyes (Level 1 & Level 2 — No `SUPER_ADMIN` Bypass)** | `stocktake.service.ts:614-616, 744-746` |
| 7 | **Purchase Order `APPROVE` vs `RECEIVE` Separation & MAC `Decimal`** | `purchase-order.service.ts:362-385` (APPROVE không cộng kho), `lines 628-698` (RECEIVE cộng `BranchInventory` theo `Prisma.Decimal`) |
| 8 | **DEF-01 Backend Role State Machine (`WAITER` vs `CHEF`)** | `order.service.ts:359-379` (13/13 `def01_waiter_served.test.ts` PASS) |
| 9 | **Invoice Refund Pessimistic Lock (`SELECT ... FOR UPDATE`)** | `invoice.service.ts:494-528` |
| 10 | **VNPay Production Secret Fail-Closed & Exact VND Amount Match** | `paymentGateway.ts:132-185` (`timingSafeEqual`), `invoice.service.ts:618-644` |
| 11 | **Opening Balance Safety Seeder (Test Fixture Only)** | `server/scripts/seed_test_opening_balance.ts` (Physical Guard + Idempotent) |
| 12 | **Frontend `MenuPage` Real DB Rendering & `LookupPage`** | `MenuPage.tsx:618-663`, `LookupPage.tsx` |
| 13 | **Frontend Cashier Checkout Core Modals & Core App Shell** | `PaymentCheckoutModal.tsx`, `InvoicePrintModal.tsx`, `ShiftReportTab.tsx`, `AppLayout.tsx`, `LoginPage.tsx`, `ForbiddenPage.tsx` |
| 14 | **Real WebSocket Upgrade & Reconnect Infrastructure** | `socket.ts` + Phase 5 verification (`polling -> websocket`, reconnect PASS) |

---

## 4. MA TRẬN LỖI CÒN TỒN TẠI (`FINAL_PROJECT_DEFECT_MATRIX`)

### A. NHÓM BẢO MẬT, PHÂN QUYỀN & CÔ LẬP CHI NHÁNH (SECURITY / RBAC / BOLA)

| ID | Module | Mô tả lỗi | Lịch sử Checkpoint | Trạng thái | Mức độ | Nguyên nhân gốc & File:Line | File cần sửa |
| :--- | :--- | :--- | :--- | :---: | :---: | :--- | :--- |
| **DEF-SEC-01** | Invoices / Gateway | **Giả mạo thanh toán không cần xác thực qua Webhook ngoài VNPay** (`MockSandboxGatewayProvider` vẫn bật ở Production) | Chưa từng phát hiện | **`OPEN`** | **CRITICAL** | `POST /invoices/webhook/:gateway` public; `paymentGateway.ts:214-219` trả `MockSandboxGatewayProvider` cho mọi gateway khác `VNPAY` kể cả `NODE_ENV=production`; `verifyWebhook` (`L57-77`) trả `isValid: true` nếu không có chữ ký `INVALID*`. | `server/src/modules/invoices/paymentGateway.ts`, `server/src/modules/invoices/invoice.service.ts` |
| **DEF-SEC-02** | Invoices / Reconcile | **`GET /invoices/reconcile/:transactionCode` tự động chuyển mọi thanh toán `PENDING`/`FAILED` sang `PAID`** | Chưa từng phát hiện | **`OPEN`** | **CRITICAL** | Cả `MockSandboxGatewayProvider.queryTransaction` (`L79-84`) và `VNPayGatewayProvider.queryTransaction` (`L206-211`) là stub luôn trả `{ status: 'SUCCESS' }`; `invoice.service.ts:740-767` lập tức chốt `PAID`/`CLOSED` mà không kiểm tra `CANCELLED`/`REFUNDED` hay gateway thật. | `server/src/modules/invoices/paymentGateway.ts`, `server/src/modules/invoices/invoice.service.ts` |
| **DEF-SEC-03** | Orders & Invoices | **Truy cập không cần đăng nhập vào đơn món & hóa đơn của bàn bất kỳ** | Chưa từng phát hiện | **`OPEN`** | **CRITICAL** | `GET /orders/session/:sessionId` (`order.routes.ts:29`) và `GET /invoices/calculate/:sessionId` (`invoice.routes.ts:20`) dùng `optionalAuthenticate`, nhưng service (`order.service.ts:235-258`, `invoice.service.ts:34-46`) chỉ kiểm tra quyền khi `user?.role === 'CUSTOMER'` — bỏ header `Authorization` sẽ vượt qua hoàn toàn! | `server/src/modules/orders/order.routes.ts`, `server/src/modules/orders/order.service.ts`, `server/src/modules/invoices/invoice.routes.ts`, `server/src/modules/invoices/invoice.service.ts` |
| **DEF-SEC-04** | Multi-Module Backend | **Lỗ hổng BOLA/IDOR xuyên chi nhánh (HV-Q3 xem/sửa dữ liệu HV-Q1)** trên 10 module Backend | Báo cáo PASS ở 4.0/4.2 nhưng thiếu kiểm tra resource-level | **`PARTIALLY_FIXED`** | **CRITICAL** | Thiếu đối chiếu `resource.branchId === req.user.branchId` (hoặc ép `branchId` theo `req.user.branchId`) tại: `tables` (`GET /tables`, `PATCH /status`, `PATCH /layout/positions`), `reservations` (`check-in`, `PATCH /status`, `lookup`), `sessions` (`GET /table/:code`, `request-payment`), `orders` (`POST /orders`, `GET /session/:id`), `invoices` (`calculate`, `pay`, `refund`), `shifts` (`POST/PATCH/DELETE`), `audit-logs` (`GET /` lộ log toàn chuỗi cho `MANAGER`), `forecasts` (`GET /revenue` bỏ qua `branchId`), `users` (`PUT /:id` bỏ qua check khi `existing.branchId === null`), `purchase-orders` (`receive` tra `idempotencyKey` toàn cục). | `tables.controller.ts`, `tables.service.ts`, `reservation.controller.ts`, `reservation.service.ts`, `session.service.ts`, `order.service.ts`, `invoice.controller.ts`, `invoice.service.ts`, `shifts.controller.ts`, `shifts.service.ts`, `audit.routes.ts`, `forecast.controller.ts`, `users.service.ts`, `purchase-order.service.ts` |
| **DEF-SEC-05** | Reservations | **Hủy đặt bàn của người khác không cần đăng nhập bằng 3 số cuối SĐT đã hiển thị công khai** | Chưa từng phát hiện | **`OPEN`** | **HIGH** | `GET /lookup/:code` (`reservation.service.ts:34-39`) lộ 3 số cuối SĐT (`090****123`); `POST /lookup/:code/cancel` (`L437-447`) duyệt bằng `guestClean.endsWith(phoneClean)` không có độ dài tối thiểu (1–3 ký tự là khớp). | `server/src/modules/reservations/reservation.service.ts` |
| **DEF-SEC-06** | Purchase Orders | **Thiếu nguyên tắc Four-Eyes khi `APPROVE` đơn mua hàng PO & cho phép duyệt thẳng từ `DRAFT`** | Checkpoint 3.1B/4.0 | **`PARTIALLY_FIXED`** | **HIGH** | `purchase-order.service.ts:362-385` không chặn `po.createdById === user.userId` (kể cả `MANAGER`/`SUPER_ADMIN`) và cho phép duyệt từ `DRAFT` bỏ qua `SUBMIT`. | `server/src/modules/inventory/purchase-order.service.ts` |
| **DEF-SEC-07** | Socket.IO | **Phòng toàn cục (`room_kitchen`, `room_waiter`, ...) làm rò rỉ event realtime xuyên chi nhánh** | Phase 5 mới kiểm tra phòng có `_branchId` | **`PARTIALLY_FIXED`** | **HIGH** | `socket.ts:57-90, 186-206` chỉ chặn chi nhánh khi tên phòng có hậu tố `_branchId`, còn phòng không hậu tố thì mọi staff cùng role ở chi nhánh khác đều join được và nhận broadcast của mọi chi nhánh. | `server/src/realtime/socket.ts` |
| **DEF-SEC-08** | Menu / BOM | **Lộ công thức định lượng BOM nội bộ ra công khai không cần đăng nhập** | Chưa từng phát hiện | **`OPEN`** | **MEDIUM** | `menu.routes.ts:46-49` (`GET /api/v1/menu/items/:id/recipes`) thiếu `authenticate` & `requirePermissions`. | `server/src/modules/menu/menu.routes.ts` |
| **DEF-SEC-09** | Auth Middleware | **Tài khoản bị vô hiệu hóa (`isActive: false`) vẫn gọi được API trong suốt 24h hạn JWT** | Chưa từng phát hiện | **`OPEN`** | **MEDIUM** | `authMiddleware.ts:10-34` chỉ giải mã JWT stateless, không kiểm tra `user.isActive` (hoặc cache trạng thái thu hồi ngắn hạn). | `server/src/middleware/authMiddleware.ts` |

---

### B. NHÓM TỒN KHO, BOM, STOCKTAKE & DATABASE SAFETY (INVENTORY / LEDGER / DB)

| ID | Module | Mô tả lỗi | Lịch sử Checkpoint | Trạng thái | Mức độ | Nguyên nhân gốc & File:Line | File cần sửa |
| :--- | :--- | :--- | :--- | :---: | :---: | :--- | :--- |
| **DEF-INV-01** | Orders / BOM | **Bỏ sót 100% trừ kho BOM khi món chuyển `PENDING -> READY -> SERVED`** | Chưa từng phát hiện | **`OPEN`** | **CRITICAL** | `order.service.ts:313, 392-393`: `VALID_TRANSITIONS.PENDING` cho nhảy sang `READY`, nhưng `shouldDeductBOM` chỉ chạy khi `status === 'COOKING'` hoặc `(SERVED && from === PENDING)` $\rightarrow$ đi qua `READY` sẽ không bao giờ trừ kho! | `server/src/modules/orders/order.service.ts` |
| **DEF-INV-02** | Orders / Inventory | **`order.service.ts` tự khởi tạo `BranchInventory` từ `Ingredient.currentStock` toàn cục & dùng toán tử `Number()` float** | Checkpoint 3.2/5.2B | **`PARTIALLY_FIXED`** | **HIGH** | `order.service.ts:420, 439-461`: Khi thiếu dòng `BranchInventory`, tự tạo mới lấy tồn kho từ bảng danh mục cũ `Ingredient.currentStock` (vi phạm nguyên tắc tồn kho theo chi nhánh!) và trừ kho bằng JS `Number()` thay vì `Prisma.Decimal`. | `server/src/modules/orders/order.service.ts` |
| **DEF-INV-03** | Inventory Manual | **`addStockMovement` dùng float `Number()`, cho phép `ADJUSTMENT` âm kéo tồn kho dưới 0, và không cập nhật `averageCost` khi `IMPORT`** | Checkpoint 5.2B | **`PARTIALLY_FIXED`** | **MEDIUM** | `inventory.service.ts:98-105, 135-143`: Dùng `Number()`, không kiểm tra `NaN`/`<= 0`, chỉ chặn tồn âm cho `EXPORT_*` (cho phép `ADJUSTMENT` âm tạo số dư âm); `inventory.controller.ts:45` hở khi `authUser.branchId === null`. | `server/src/modules/inventory/inventory.service.ts`, `server/src/modules/inventory/inventory.controller.ts` |
| **DEF-INV-04** | Stocktake | **5 lỗi toàn vẹn vòng đời Stocktake trên Backend** | Checkpoint 5.2B | **`PARTIALLY_FIXED`** | **HIGH** | `stocktake.service.ts`: (1) `createStocktakeSession` (`L208`) thiếu `'APPROVED'` trong check phiên đang mở; (2) `updateStocktakeItems` (`L397-455`) trên `DRAFT` nhảy sang `COUNTING` bỏ qua snapshot tươi của `startCounting` + TOCTOU trước lock; (3) `POST` (`L798,819-831`) có thể ghi `balanceBefore + quantity !== balanceAfter`; (4) `startCounting` (`L521-547`) chưa cập nhật lại `totalVarianceQty`/`totalVarianceAmount`; (5) `REOPEN` (`L693`) bật freeze không qua Advisory Lock. | `server/src/modules/inventory/stocktake.service.ts` |
| **DEF-INV-05** | Purchase Orders | **Nhận hàng PO cho phép trùng `purchaseOrderItemId` trong cùng request vượt số lượng đặt & nhận rỗng (0) vẫn đổi trạng thái PO** | Checkpoint 3.1B | **`PARTIALLY_FIXED`** | **MEDIUM** | `purchase-order.service.ts:550-578` kiểm tra `remainingQty` từng phần tử mà không gom tổng theo `purchaseOrderItemId`, và không chặn phiếu nhận có `receivedQty=0, rejectedQty=0`. | `server/src/modules/inventory/purchase-order.service.ts` |
| **DEF-INV-06** | Inventory Lock | **`inventory-lock.helper.ts` bắt lỗi khóa và fallback sang `findMany` không khóa** | Checkpoint 5.2B | **`PARTIALLY_FIXED`** | **MEDIUM** | `inventory-lock.helper.ts:30-35, 65-85`: Catch block nuốt lỗi khóa thay vì fail-fast khi khóa hàng thất bại. | `server/src/modules/inventory/inventory-lock.helper.ts` |
| **DEF-DB-01** | Forecasts / Search / Invoices | **Còn nhánh nuốt lỗi DB trả `200 OK` hoặc fallback `inMemoryDB` chưa gắn `isPersistentDatabaseRequired()`** | Phase 2C đã xử lý 56 methods chính | **`PARTIALLY_FIXED`** | **MEDIUM** | `forecast.service.ts:146-170, 259-299` (nuốt lỗi DB trả `[]`/`200 OK` + đọc `Ingredient.currentStock` cũ); `search.service.ts:253-517` (6 catch blocks nuốt lỗi DB); `invoice.service.ts:137-150, 203-206, 243-245` (3 catch fallback RAM còn sót). | `server/src/modules/forecasts/forecast.service.ts`, `server/src/modules/search/search.service.ts`, `server/src/modules/invoices/invoice.service.ts` |

---

### C. NHÓM NGHIỆP VỤ NHÀ HÀNG, POS, HÓA ĐƠN & ĐẶT BÀN (POS / RESERVATION / ORDER)

| ID | Module | Mô tả lỗi | Lịch sử Checkpoint | Trạng thái | Mức độ | Nguyên nhân gốc & File:Line | File cần sửa |
| :--- | :--- | :--- | :--- | :---: | :---: | :--- | :--- |
| **DEF-POS-01** | Invoices / Checkout | **Tính tiền khách cho món `PENDING` rồi tự động hủy (`CANCELLED`) món đó trong giao dịch thanh toán + tính bill ngoài lock** | Chưa từng phát hiện | **`OPEN`** | **HIGH** | `invoice.service.ts:27, 252, 336-347`: `calculateBill` chạy trước `$transaction` và tính cả món `PENDING`, sau đó `processPayment` tự chuyển các món `PENDING` thành `CANCELLED` bên trong transaction. | `server/src/modules/invoices/invoice.service.ts` |
| **DEF-POS-02** | Invoices / Concurrency / Voucher | **Trả `200 OK` + phát event thanh toán lặp khi thiếu `idempotencyKey`, race condition webhook VNPay, và bỏ sót kiểm tra/cập nhật `VoucherUsage`/`usedCount`/`startDate`/`endDate`** | Checkpoint 4.0 | **`PARTIALLY_FIXED`** | **HIGH** | `invoice.service.ts:116-136, 293-302, 584-681`; `promotions.service.ts:9-50`: `processPayment` trả `existingInv` kể cả khi không có `idempotencyKey`; `processGatewayWebhook` đọc `invoice` ngoài `FOR UPDATE`; `voucher.usedCount` không tăng và không chặn hết hạn/hết lượt. | `server/src/modules/invoices/invoice.service.ts`, `server/src/modules/promotions/promotions.service.ts` |
| **DEF-POS-03** | VNPay Gateway | **Chi tiết ký VNPay v2.1.0 (`%20` vs `+`, bỏ qua `vnp_TmnCode` khi vắng, thiếu `vnp_TransactionStatus === '00'`)** | Checkpoint 4.0 | **`FIXED_UNVERIFIED`** / **`PARTIALLY_FIXED`** | **LOW** | `paymentGateway.ts:119, 170, 188, 193`: Spec VNPay dùng `+` thay `%20`; cần kiểm tra `vnp_TransactionStatus` và bắt buộc khớp `vnp_TmnCode` khi đã cấu hình. *(Chưa verify thực tế với sandbox VNPay thật do chưa có merchant credentials.)* | `server/src/modules/invoices/paymentGateway.ts` |
| **DEF-OPS-01** | Reservations | **Lỗi công thức kiểm tra trùng lịch & đệm vệ sinh 15 phút (gây đặt trùng bàn) + thiếu lock transaction + không kiểm tra bàn thuộc chi nhánh + `checkInReservation` không chặn trạng thái đã hủy** | Chưa từng phát hiện | **`OPEN`** | **HIGH** | `reservation.service.ts:136-139, 148-155, 212-220, 478-515`, `tableCapacityEngine.ts:167-170`: Cửa sổ tìm trùng dùng `durationMinutes` của request mới thay vì duration của đặt bàn đã tồn tại; không có transaction/lock chống race; `checkInReservation` cho check-in cả đơn `CANCELLED`/`NO_SHOW`. | `server/src/modules/reservations/reservation.service.ts`, `server/src/modules/reservations/tableCapacityEngine.ts` |
| **DEF-OPS-02** | Sessions (Walk-In) | **Walk-in bỏ qua `branchId` — khách Q3 mở bàn `B01` có thể mở nhầm `B01` của Q1** | Chưa từng phát hiện | **`OPEN`** | **HIGH** | `session.service.ts:212-225`: Nhận `params.branchId` nhưng `findFirst({ where: { code: tableCode } })` không lọc `branchId`. | `server/src/modules/sessions/session.service.ts` |
| **DEF-OPS-03** | Orders | **`POST /orders` thiếu validation số lượng nguyên dương (`quantity <= 0` tạo hóa đơn âm & cộng ngược kho!) và cho đặt món `OUT_OF_STOCK`/`DISCONTINUED`** | Chưa từng phát hiện | **`OPEN`** | **HIGH** | `order.service.ts:81-96`: Không kiểm tra `Number.isInteger(quantity) && quantity > 0`, không kiểm tra `found.status === 'AVAILABLE'`. | `server/src/modules/orders/order.service.ts` |
| **DEF-OPS-04** | Server Runtime | **`uncaughtException` không thoát tiến trình & sinh mã `poNumber`/`sessionNumber` không nguyên tử** | Chưa từng phát hiện | **`OPEN`** | **LOW** | `server.ts:78-80`, `purchase-order.service.ts:49-63`, `stocktake.service.ts:28-42`. | `server/src/server.ts`, `purchase-order.service.ts`, `stocktake.service.ts` |

---

### D. NHÓM GIAO DIỆN FRONTEND, PHÂN QUYỀN UI & TÍCH HỢP API (FRONTEND)

| ID | Module / Page | Mô tả lỗi | Lịch sử Checkpoint | Trạng thái | Mức độ | Nguyên nhân gốc & File:Line | File cần sửa |
| :--- | :--- | :--- | :--- | :---: | :---: | :--- | :--- |
| **DEF-FE-01** | Waiter & Cashier UI | **Rò rỉ bàn/đơn/hóa đơn xuyên chi nhánh do không truyền `branchId` vào `api.getTables()`** | Chưa từng phát hiện | **`OPEN`** | **CRITICAL** | `WaiterPage.tsx:37` & `CashierPage.tsx:73,102` gọi `api.getTables()` không truyền `user?.branchId` (kết hợp `DEF-SEC-04` trên backend). | `client/src/pages/WaiterPage.tsx`, `client/src/pages/CashierPage.tsx` |
| **DEF-FE-02** | Kitchen KDS UI | **Hiển thị nút "Đã bưng ra bàn (Hoàn tất)" (`SERVED`) cho `CHEF` $\rightarrow$ click bị lỗi 403** | Checkpoint 4.2B chỉ sửa Backend | **`REGRESSION`** | **CRITICAL** | `KitchenKDSPage.tsx:315-324` không kiểm tra `user?.role !== 'CHEF'` trước khi render nút `SERVED`. | `client/src/pages/KitchenKDSPage.tsx` |
| **DEF-FE-03** | Inventory / Stocktake UI | **Chưa tích hợp giao diện phiên kiểm kê Stocktake Session (`DRAFT -> START_COUNTING -> COUNTING -> SUBMIT -> APPROVE -> POST`)** | Checkpoint 5.2B mới làm Backend | **`OPEN`** | **CRITICAL** | `StockAuditTab.tsx:1-272` & `InventoryPage.tsx:248-257,456-464` hoàn toàn không gọi `api.*Stocktake*` (chỉ điều chỉnh đơn lẻ 1 nguyên liệu qua `POST /inventory/movements`). | `client/src/components/inventory/StockAuditTab.tsx`, `client/src/pages/InventoryPage.tsx` |
| **DEF-FE-04** | Inventory API Client | **Sai đường dẫn API `getBranchInventory` (`/inventory/branch/:id` $\rightarrow$ 404 thay vì `/inventory/branches/:id/stock`)** | Chưa từng phát hiện | **`OPEN`** | **CRITICAL** | `client/src/services/api.ts:249` khác `server/src/modules/inventory/inventory.routes.ts:140`. | `client/src/services/api.ts` |
| **DEF-FE-05** | Cashier Refund UI | **Hoàn tiền hóa đơn không thể thực hiện được trên UI (kể cả `MANAGER`/`SUPER_ADMIN`), đồng thời lộ nút hoàn tiền cho `CASHIER`** | Checkpoint 4.0 | **`OPEN`** | **CRITICAL** | `InvoicesListTab.tsx:271-280` hiện nút refund cho cả `CASHIER`; `CashierPage.tsx:316,383-393` không truyền `onOpenRefund` vào `InvoiceDetailModal`; `RefundsTab.tsx:27-41` tính `refundableInvoices` nhưng không render hay gọi `setSelectedInvoice`. | `client/src/pages/CashierPage.tsx`, `client/src/components/cashier/InvoicesListTab.tsx`, `client/src/components/cashier/RefundsTab.tsx` |
| **DEF-FE-06** | Customer Portal | **Nút "Đặt bàn mới" / "Đặt bàn ngay" điều hướng sang `/booking` (404 Not Found)** | Chưa từng phát hiện | **`OPEN`** | **CRITICAL** | `CustomerPortalPage.tsx:199, 306` gọi `navigate('/booking')` trong khi `App.tsx:82` là `/reservation`. | `client/src/pages/CustomerPortalPage.tsx` |
| **DEF-FE-07** | Register Page | **Đăng ký tài khoản xong không cập nhật `AuthContext` & Socket.IO $\rightarrow$ giao diện vẫn báo chưa đăng nhập cho đến khi F5** | Chưa từng phát hiện | **`OPEN`** | **CRITICAL** | `RegisterPage.tsx:27-30` gọi trực tiếp `setToken`/`setCurrentUser` thay vì hàm đồng bộ của `AuthContext`. | `client/src/pages/RegisterPage.tsx`, `client/src/context/AuthContext.tsx` |
| **DEF-FE-08** | Admin Reports Export | **Nút "Xuất CSV" luôn lỗi `401 Unauthorized`** | Chưa từng phát hiện | **`OPEN`** | **CRITICAL** | `AdminDashboardPage.tsx:42-44` dùng `window.open('/api/v1/reports/export-csv', '_blank')` không gửi được header `Authorization: Bearer` từ `sessionStorage`. | `client/src/pages/AdminDashboardPage.tsx`, `client/src/services/api.ts` |
| **DEF-FE-09** | Reception Page | **Hiển thị dữ liệu giả (`SV-1763`, `18:45 - Hiện tại`, `1.245.000đ`) trên mọi bàn + nút Check-in / Chuyển bàn là no-op toast + nút đóng `X` reset về `B05`** | Báo cáo PASS ở 4.0 nhưng code vẫn còn mock | **`OPEN`** | **HIGH** | `ReceptionPage.tsx:595-602, 1379, 1442-1470, 1617-1639`. | `client/src/pages/ReceptionPage.tsx` |
| **DEF-FE-10** | Admin Dashboard & AI Forecast | **Màn hình kẹt loading vô hạn khi API trả lỗi 4xx/5xx** | Chưa từng phát hiện | **`OPEN`** | **HIGH** | `AdminDashboardPage.tsx:35-52` & `AIForecastPage.tsx:36-65`: `if (loading || !data)` không có state `error` và nút thử lại. | `client/src/pages/AdminDashboardPage.tsx`, `client/src/pages/AIForecastPage.tsx` |
| **DEF-FE-11** | Multi-Branch Frontend | **Hardcode `'branch-001'` & ID khu vực Q1 (`area-001..003`) làm hỏng chọn bàn Q3 và khóa `SUPER_ADMIN` ở Q1** | Chưa từng phát hiện | **`OPEN`** | **HIGH** | `InventoryPage.tsx:60-61`, `CreatePurchaseOrderModal.tsx:64`, `CashierPage.tsx:58-59`, `KitchenKDSPage.tsx:24`, `ReservationPage.tsx:37,105-110,394-398`, `HomePage.tsx:427`. | `InventoryPage.tsx`, `CreatePurchaseOrderModal.tsx`, `CashierPage.tsx`, `KitchenKDSPage.tsx`, `ReservationPage.tsx`, `HomePage.tsx` |
| **DEF-FE-12** | Reservation Timezone | **Gắn hậu tố `Z` (UTC) vào giờ Việt Nam địa phương làm lệch +7 giờ trên màn hình xác nhận & danh sách đặt bàn** | Chưa từng phát hiện | **`OPEN`** | **HIGH** | `ReservationPage.tsx:116, 178`: `` `${date}T${time}:00.000Z` `` thay vì múi giờ `+07:00` hoặc local ISO. | `client/src/pages/ReservationPage.tsx` |
| **DEF-FE-13** | Purchase Orders UI | **PO ở trạng thái `DRAFT` không có nút `SUBMIT` gửi duyệt & PO `PARTIALLY_RECEIVED` bị khóa không cho nhận đợt hàng tiếp theo** | Chưa từng phát hiện | **`OPEN`** | **HIGH** | `PurchaseOrdersTab.tsx:537-572`, `InventoryPage.tsx:110-111` (map `PARTIALLY_RECEIVED` thành `RECEIVED`). | `client/src/components/inventory/PurchaseOrdersTab.tsx`, `client/src/pages/InventoryPage.tsx` |
| **DEF-FE-14** | SuperAdmin Audit Log & RBAC Route | **Cột "Chi tiết thay đổi" AuditLog luôn hiển thị `—` (đọc sai field `log.details` thay vì `oldValues`/`newValues`) & `INVENTORY_STAFF` bị chặn `/admin/forecast` dù sidebar có link** | Chưa từng phát hiện | **`OPEN`** | **HIGH** | `SuperAdminDashboardPage.tsx:497,544,643`; `App.tsx:175` thiếu `'INVENTORY_STAFF'` so với `navigationConfig.ts:445`. | `client/src/pages/SuperAdminDashboardPage.tsx`, `client/src/App.tsx` |
| **DEF-FE-15** | Error States, Mock Snippets & `alert()` | **Nuốt lỗi API ở 7 trang (`ShiftScheduler`, `QROrder`, `KitchenKDS`, `Waiter`, `Reception`, `Cashier`, `MenuManagement`), chuỗi LaTeX thô ở `CreatePurchaseOrderModal:207`, dữ liệu mẫu tĩnh ở `AdminDashboard:125`/`AppLayout:271-300`, modal xếp chồng ở `InventoryPage:489`, lỗi active tab `/reception?tab=reservations`, và 22 lệnh `alert()` trình duyệt** | Checkpoint 4.0 | **`PARTIALLY_FIXED`** | **MEDIUM** | Chi tiết từng dòng đã xác minh ở Audit Frontend M1–M5. | Các file tương ứng (chỉ sửa những mục cần thiết cho UAT) |
| **DEF-UI-01** | Simple Business UI | **Còn gradient (`bg-gradient-to-*`), glassmorphism (`backdrop-blur`), `font-serif` ở một số trang công khai/cũ (`HomePage`, `HomeHeroSlideshow`, `QROrderPage`, `ReceptionPage`, `MenuPage`, `index.css`) & component thừa (`Navbar.tsx`, `Footer.tsx`)** | Checkpoint 4.0 | **`PARTIALLY_FIXED`** | **LOW** | Audit Frontend L1–L2 *(chỉ dọn tối thiểu, không thiết kế lại giao diện đã nghiệm thu)*. | `client/src/index.css` & các dòng liên quan nếu được duyệt |

---

### E. NHÓM BỊ CHẶN CHỜ PHÊ DUYỆT (`BLOCKED`)

| ID | Hạng mục | Trạng thái | Nguyên nhân chặn | Điều kiện mở khóa |
| :--- | :--- | :---: | :--- | :--- |
| **BLK-01** | **Phase 2B Test DB Cleanup** (`S-01..S-04`, `R-01..R-10`) | **`BLOCKED`** | Dữ liệu `restaurant_test_db` còn 565 `ServiceSession OPEN`, 1,107 `Order`, 109 `CHECKED_IN` + 171 `CONFIRMED` reservations, 9/10 bàn Q1 ở trạng thái `CLEANING` | Phê duyệt rõ từng mã mục trong `docs/CHECKPOINT_5_2C_APPROVAL_MATRIX.md` |
| **BLK-02** | **Phase 3 UAT Fixture Rebuild** (`F-01..F-03`) | **`BLOCKED`** | Thiếu tồn kho `BranchInventory` cho 6 nguyên liệu BOM thật (`LAU-01/02/06`) tại Q1 và thiếu khu vực/bàn Q3 (2 khu vực, 6 bàn) | Phê duyệt riêng `F-01`, `F-02` (tính delta so với tồn hiện tại, không cộng mù), `F-03` |
| **BLK-03** | **Production Cutover (`restaurant_db`)** | **`BLOCKED`** | Production đang `STRICT READ-ONLY` | Kiểm kê vật lý 2 chi nhánh + phê duyệt Opening Balance + DBA duyệt migration & Maintenance Window |

---

## 5. ĐỀ XUẤT THỨ TỰ SỬA LỖI CÓ KIỂM SOÁT (CONTROLLED FIX WAVES)

Chỉ thực hiện sau khi bạn xác nhận kết thúc Giai đoạn 1–2 (READ-ONLY AUDIT) và cấp phép bước sang **Giai đoạn 3 (CONTROLLED FIX)**:

1. **Wave 1 — Bảo mật Nghiêm trọng & Cô lập Chi nhánh (CRITICAL):**
   - `DEF-SEC-01` (chặn `MockSandboxGatewayProvider` webhook ở Production / khóa gateway không hợp lệ), `DEF-SEC-02` (ngăn `reconcilePayment` tự chốt `PAID` bằng stub), `DEF-SEC-03` (bắt buộc xác thực & sở hữu trên `/orders/session/:id` và `/invoices/calculate/:id`), `DEF-SEC-04` + `DEF-FE-01` (khép toàn bộ lỗ hổng BOLA/IDOR xuyên chi nhánh Backend + `WaiterPage`/`CashierPage`), `DEF-SEC-05` (bắt buộc xác thực đủ SĐT khi hủy đặt bàn), `DEF-SEC-06` (Four-Eyes cho PO `APPROVE`), `DEF-SEC-07` (khóa phòng Socket.IO toàn cục theo `branchId`), `DEF-SEC-08` (bảo vệ API BOM), `DEF-SEC-09` (kiểm tra `isActive` cho token).
2. **Wave 2 — Toàn vẹn Kho, BOM, Stocktake, POS & Đặt bàn (CRITICAL / HIGH):**
   - `DEF-INV-01` (sửa `shouldDeductBOM` & state machine không bỏ sót `PENDING -> READY -> SERVED`), `DEF-INV-02` (bỏ auto-bootstrap từ `Ingredient.currentStock` + chuyển sang `Prisma.Decimal`), `DEF-INV-03` (`Prisma.Decimal` & chặn tồn âm cho `ADJUSTMENT`), `DEF-INV-04` (sửa 5 lỗi Stocktake Backend), `DEF-INV-05` (gom tổng `purchaseOrderItemId` & chặn phiếu nhận rỗng), `DEF-INV-06` (fail-fast lock helper), `DEF-DB-01` (xử lý 3 nhánh fallback còn sót ở `invoice` + `forecast` + `search`), `DEF-POS-01` & `DEF-POS-02` (tính bill trong lock, không thu tiền món `PENDING` bị tự hủy, khóa webhook `FOR UPDATE`, theo dõi `VoucherUsage`/`usedCount`/`startDate`/`endDate`), `DEF-OPS-01`, `DEF-OPS-02`, `DEF-OPS-03` (sửa công thức trùng lịch 15 phút + lock, walk-in lọc `branchId`, validate số lượng & trạng thái món).
3. **Wave 3 — Lỗi Chức năng Frontend Theo 8 Vai Trò (CRITICAL / HIGH):**
   - `DEF-FE-02` (ẩn nút `SERVED` với `CHEF` trên KDS), `DEF-FE-03` + `DEF-FE-04` + `DEF-FE-13` (gắn Stocktake Session UI đầy đủ `START_COUNTING`, sửa path `/inventory/branches/:id/stock`, thêm nút `SUBMIT` cho `DRAFT` PO & cho nhận tiếp `PARTIALLY_RECEIVED`), `DEF-FE-05` (nối hoàn chỉnh luồng Refund cho `MANAGER`/`SUPER_ADMIN` và ẩn với `CASHIER`), `DEF-FE-06` (`/booking` $\rightarrow$ `/reservation`), `DEF-FE-07` (`RegisterPage` đồng bộ `AuthContext`), `DEF-FE-08` (Export CSV dùng `fetch` kèm `Bearer` token + Blob download), `DEF-FE-09` (xóa dữ liệu giả `SV-1763`/`1.245.000đ` & nối đúng API Check-in / ẩn hoặc nối nút giả trên `ReceptionPage`), `DEF-FE-10` (error state + retry cho `AdminDashboard` & `AIForecast`), `DEF-FE-11` & `DEF-FE-12` (bỏ hardcode `'branch-001'`/khu vực Q1 + sửa lỗi lệch `+7h` `Z` ở `ReservationPage`), `DEF-FE-14` (sửa hiển thị `AuditLog` `oldValues`/`newValues` + thêm `INVENTORY_STAFF` vào `/admin/forecast`).
4. **Wave 4 — Xử lý Lỗi Giao diện Phụ (MEDIUM / LOW — Tối giản, giữ nguyên Simple Business UI):**
   - `DEF-FE-15` (hiển thị error banner bị nuốt, sửa chuỗi LaTeX thô ở `CreatePurchaseOrderModal`, sửa active tab `/reception?tab=reservations`, sửa modal chồng ở `InventoryPage`), `DEF-POS-03` (VNPay `%20 -> +` & `vnp_TransactionStatus`), `DEF-OPS-04`.
5. **Tách riêng — Dữ liệu `restaurant_test_db` (`BLK-01`, `BLK-02`):**
   - Chỉ thực thi sau khi có phê duyệt tường minh từng mã `S-*`, `R-*`, `F-*` của chủ dự án.

---

**GIAI ĐOẠN 1 & 2 (READ-ONLY AUDIT) ĐÃ HOÀN TẤT.**  
**ĐANG DỪNG TRƯỚC GIAI ĐOẠN 3 (CONTROLLED FIX) — CHƯA SỬA BẤT KỲ FILE MÃ NGUỒN HAY BẢN GHI DATABASE NÀO.**


---

## 6. CẬP NHẬT TRẠNG THÁI NGHIỆM THU SAU PHASE 3 (WAVE 1 + WAVE 2A → 2E)

**Thời điểm đóng Wave 2:** 2026-12-03 ICT  
**Base Git HEAD:** `6a0d1aaf520f82e7ece20022e77027ae47aad694` (Bảo toàn nguyên vẹn — 0 commit/push/reset/clean)  
**Test DB:** `restaurant_test_db` (PostgreSQL 16.15, Port 5432, `REQUIRE_PERSISTENT_DB=true`)  
**Production DB:** `restaurant_db` (`STRICT READ-ONLY / ZERO WRITE` — `numbackends: 0`, `tup_inserted: 11829`, `tup_updated: 7106`, `tup_deleted: 2645` không đổi)

### Đối soát tổng số hạng mục (Reconciled Exact Counts)
Ma trận Section 4 gồm chính xác **39 mã `DEF-*`** (Bảng A: 9, Bảng B: 7, Bảng C: 7, Bảng D: 16) và **3 mã `BLK-*`** (Bảng E: 3):

| Phân loại trạng thái cuối Phase 3 | Số lượng | Danh sách mã |
| :--- | :---: | :--- |
| **`FIXED_VERIFIED`** | **38 / 39 DEFs** | **Wave 1 (2):** `DEF-SEC-01`, `DEF-SEC-02`<br>**Wave 2A (7):** `DEF-SEC-03`, `DEF-SEC-04`, `DEF-SEC-05`, `DEF-SEC-07`, `DEF-SEC-08`, `DEF-SEC-09`, `DEF-FE-01`<br>**Wave 2B (8):** `DEF-INV-01`, `DEF-INV-02`, `DEF-INV-03`, `DEF-INV-04`, `DEF-INV-05`, `DEF-INV-06`, `DEF-SEC-06`, `DEF-OPS-03`<br>**Wave 2C (5):** `DEF-POS-01` *(kèm ghi chú `NEEDS_BUSINESS_DECISION`)*, `DEF-POS-02`, `DEF-OPS-01`, `DEF-OPS-02`, `DEF-DB-01` *(+ `refundInvoice` AuditLog atomicity & `billing.test.ts` PostgreSQL migration)*<br>**Wave 2D (13):** `DEF-FE-02` → `DEF-FE-14`<br>**Wave 2E (3):** `DEF-OPS-04`, `DEF-FE-15`, `DEF-UI-01` *(dọn tối giản an toàn)* |
| **`PARTIALLY_FIXED` + `NEEDS_EXTERNAL_CONFIRMATION`** | **1 / 39 DEFs** | `DEF-POS-03` (VNPay v2.1.0 merchant spec `B-1`/`B-3` & live QueryDR API — chờ bộ credentials & tài liệu merchant VNPay chính thức; không giả lập) |
| **`BLOCKED` (Ngoài phạm vi sửa mã nguồn)** | **3 / 3 BLKs** | `BLK-01` (Phase 2B Test DB Cleanup), `BLK-02` (Phase 3 UAT Fixture Rebuild `F-01..F-03`), `BLK-03` (Production Cutover `restaurant_db`) |

### Kết quả kiểm chứng tự động cuối cùng
- `npm run build --workspace=server` (`tsc`): **Exit 0**
- `npm run build --workspace=client` (`tsc && vite build`): **Exit 0**
- 10 bộ kiểm thử Persistent DB (`REQUIRE_PERSISTENT_DB=true`: Wave 1 x 5 + Wave 2A/2B/2C/2E + `billing.test.ts`): **10/10 files — 94/94 tests PASS**
- Toàn bộ hồi quy Backend (`npm test --workspace=server`): **36/36 test files — 403/403 tests PASS** (0 failed, 0 skipped)
- Chi tiết báo cáo nghiệm thu từng đợt: `PHASE_3_WAVE_2A_SECURITY_ISOLATION_REPORT.md`, `PHASE_3_WAVE_2B_INVENTORY_INTEGRITY_REPORT.md`, `PHASE_3_WAVE_2C_POS_RESERVATION_DATABASE_REPORT.md`, `PHASE_3_WAVE_2D_FRONTEND_FUNCTIONAL_REPORT.md`, `PHASE_3_WAVE_2E_RUNTIME_UX_REPORT.md`, và `PHASE_3_WAVE_2_FINAL_CLOSURE_REPORT.md`.

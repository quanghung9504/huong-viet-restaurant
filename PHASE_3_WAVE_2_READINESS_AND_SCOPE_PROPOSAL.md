# HƯƠNG VIỆT RMS — PHASE 3 / WAVE 2 TRANSITION
# READINESS ASSESSMENT & CONTROLLED SCOPE PROPOSAL
## (READ-ONLY PLANNING — CHỜ PHÊ DUYỆT CHỦ DỰ ÁN — KHÔNG TỰ Ý SỬA CODE WAVE 2)

- **Dự án:** Hệ thống Quản lý Nhà hàng & Đặt bàn Trực tuyến Hương Việt RMS
- **Base Git HEAD:** `6a0d1aaf520f82e7ece20022e77027ae47aad694`
- **Tài liệu nguồn xác minh:** `FINAL_PROJECT_DEFECT_MATRIX.md` + `PHASE_3_WAVE_1_FINAL_PAYMENT_SECURITY_CLOSURE_REPORT.md`
- **Trạng thái thực thi Wave 2:** **NOT STARTED (chỉ lập kế hoạch & chờ phê duyệt scope)**

---

## 1. TỔNG QUAN KIẾN TRÚC HIỆN TẠI (CURRENT ARCHITECTURE OVERVIEW)

Hệ thống tổ chức theo monorepo 2 workspace:
- **Backend (`server/`):** Express + TypeScript + Prisma ORM + PostgreSQL 16 + Socket.IO gồm **16 module nghiệp vụ** (`auth`, `users`, `branches`, `tables`, `reservations`, `sessions`, `menu`, `orders`, `invoices`, `inventory` [gồm `branch-inventory`, `purchase-order`, `stocktake`], `promotions`, `shifts`, `reports`, `forecasts`, `search`, `audit`).
- **Frontend (`client/`):** React + Vite + TypeScript + Tailwind CSS, phục vụ **8 vai trò** (`SUPER_ADMIN`, `MANAGER`, `RECEPTIONIST`, `WAITER`, `CHEF`, `CASHIER`, `INVENTORY_MANAGER`, `CUSTOMER`) với xác thực cô lập đa tab bằng `sessionStorage`.
- **Database:** 2 cơ sở dữ liệu vật lý tách biệt trên PostgreSQL 16 (Port 5432): `restaurant_test_db` (Test/UAT) và `restaurant_db` (Production `STRICT READ-ONLY`), được bảo vệ bởi `VITEST DB ISOLATION GUARD`, `prisma.ts` physical guard, và `start_test_backend.ts`.
- **Kiểm thử hiện tại:** 32 test files, 376/376 tests PASS, Backend + Frontend builds Exit Code 0.

---

## 2. TRẠNG THÁI ĐÓNG WAVE 1

- **Quyết định:** **`CLOSED WITH EXTERNAL BLOCKERS`** (xem `PHASE_3_WAVE_1_FINAL_PAYMENT_SECURITY_CLOSURE_REPORT.md`).
- **Đã hoàn tất & xác minh (KHÔNG mở lại nếu không có regression):**
  - `DEF-SEC-01` & `DEF-SEC-02` nội bộ (15/17 sub-DEFs `FIXED_VERIFIED` / `ALREADY_FIXED`: `A-1`, `A-2`, `B-2`, `B-4`, `C-1..C-4`, `D-1..D-3`, `E-1..E-4`).
  - Các hạng mục lịch sử đã `FIXED_VERIFIED` (14 hạng mục lớn ở Mục 3 của `FINAL_PROJECT_DEFECT_MATRIX.md`, gồm Physical DB Guard, Multi-Tab Auth, Stocktake Four-Eyes, PO `APPROVE` vs `RECEIVE`, DEF-01 Backend State Machine, Opening Balance Seeder).

---

## 3. CÁC EXTERNAL DEPENDENCY CÒN TỒN TẠI

1. **VNPay Merchant Contract & Official 2.1.0 Spec (`B-1`, `B-3`):** Chờ hợp đồng Merchant VNPay, tài liệu chính thức 2.1.0, `VNPAY_TMN_CODE`, `VNPAY_HASH_SECRET`, IP whitelist để hoàn tất encoding/IPN `GET` và Live QueryDR HTTP API.
2. **Phê duyệt dữ liệu Test DB (`BLK-01`, `BLK-02`):** Dọn dẹp 565 `ServiceSession OPEN` / 1,107 `Order` / 367 `Reservation` trên `restaurant_test_db` (`CHECKPOINT_5_2C_APPROVAL_MATRIX.md`) và nạp UAT Fixtures `F-01..F-03`.
3. **Production Cutover (`BLK-03`):** Kiểm kê vật lý 2 chi nhánh, duyệt Opening Balance và cửa sổ bảo trì DBA cho `restaurant_db`.

---

## 4. NỢ KỸ THUẬT ĐÃ XÁC MINH (VERIFIED TECHNICAL DEBT)

1. **`billing.test.ts` vẫn chạy qua `inMemoryDB` (`ses-001`):** Cần tách/di chuyển sang fixture PostgreSQL thực tế và ép `REQUIRE_PERSISTENT_DB=true` mặc định trong `server/vitest.config.ts` để CI không bao giờ vô tình fallback RAM.
2. **Thiếu Transactional Outbox cho Socket.IO:** Cơ chế after-commit emit (Wave 1A.2D) ngăn emit khi rollback nhưng chưa giải quyết trường hợp process crash ngay sau DB commit trước khi emit.
3. **`refundInvoice` AuditLog nằm ngoài `prisma.$transaction` (`invoice.service.ts:530-538`):** Chưa đạt mức nguyên tử như `processGatewayWebhook` / `reconcilePayment`.
4. **`server.ts` `uncaughtException` & sinh mã không nguyên tử (`DEF-OPS-04`):** `poNumber`/`sessionNumber` sinh bằng `count() + 1` thay vì sequence/UUID/retry.

---

## 5. DEFECT BACKLOG CÒN LẠI (SAU KHI ĐÓNG WAVE 1)

Tổng còn **34 lỗi đã xác minh** từ `FINAL_PROJECT_DEFECT_MATRIX.md` (36 lỗi ban đầu trừ `DEF-SEC-01` & `DEF-SEC-02` đã đóng ở Wave 1):
- **Bảo mật / RBAC / BOLA / Socket (7 lỗi):** `DEF-SEC-03`, `DEF-SEC-04`, `DEF-SEC-05`, `DEF-SEC-06`, `DEF-SEC-07`, `DEF-SEC-08`, `DEF-SEC-09`.
- **Kho / BOM / Stocktake / PO / DB Guard (7 lỗi):** `DEF-INV-01`, `DEF-INV-02`, `DEF-INV-03`, `DEF-INV-04`, `DEF-INV-05`, `DEF-INV-06`, `DEF-DB-01`.
- **Nghiệp vụ POS / Đặt bàn / Phiên / Order / Runtime (6 lỗi):** `DEF-POS-01`, `DEF-POS-02`, `DEF-OPS-01`, `DEF-OPS-02`, `DEF-OPS-03`, `DEF-OPS-04`.
- **Frontend 8 vai trò & Tích hợp API (14 lỗi):** `DEF-FE-01..15` (trong đó `DEF-FE-01..08` là Critical, `DEF-FE-09..14` là High, `DEF-FE-15` là Medium), `DEF-UI-01` (Low).

---

## 6. MA TRẬN ƯU TIÊN P0 / P1 / P2 / P3

### P0 — Critical Security & Data Integrity (Ưu tiên tối cao)

| Finding | Mức | Root Cause & Bằng chứng | Module / File liên quan | Tác động nghiệp vụ | Phạm vi sửa tối thiểu | Phụ thuộc | Rủi ro DB |
|---|---|---|---|---|---|---|---|
| **DEF-SEC-03** | P0 | `GET /orders/session/:id` & `GET /invoices/calculate/:id` dùng `optionalAuthenticate` nhưng chỉ check owner khi `user?.role === 'CUSTOMER'` $\rightarrow$ bỏ token vượt qua hoàn toàn (`order.service.ts:235-258`, `invoice.service.ts:34-46`) | `orders`, `invoices` | Lộ đơn món & hóa đơn của bàn bất kỳ ra công khai | Yêu cầu `authenticate` hoặc `sessionToken` hợp lệ khớp phiên | Không | Không (chỉ đọc) |
| **DEF-SEC-04** + **DEF-FE-01** | P0 | Thiếu đối chiếu `resource.branchId === req.user.branchId` (fail-closed khi `branchId === null`) trên 10 module Backend (`tables`, `reservations`, `sessions`, `orders`, `invoices` pay/refund/calculate, `shifts`, `audit-logs`, `forecasts`, `users`, `purchase-orders`) + `WaiterPage`/`CashierPage` không truyền `branchId` | 10 backend modules + `WaiterPage.tsx`, `CashierPage.tsx` | Nhân viên Q3 xem/sửa/hoàn tiền/đổi trạng thái bàn dữ liệu Q1 (Cross-Branch IDOR/BOLA) | Bắt buộc fail-closed branch check trên từng resource mutation/read + truyền `branchId` ở FE | Không | Thấp (không đổi schema) |
| **DEF-SEC-07** | P0 | Socket.IO global rooms (`room_kitchen`, `room_waiter`, `room_cashier`, `room_reception`, `room_inventory`, `room_admin`) vẫn cho staff 1 chi nhánh join & nhận event mọi chi nhánh (`socket.ts:57-90, 186-206`) | `server/src/realtime/socket.ts` + client room joiners | Rò rỉ đơn bếp/kho/thu ngân xuyên chi nhánh qua WebSocket | Chặn non-`SUPER_ADMIN` join global room; chỉ broadcast theo `room_*_${branchId}` | Kiểm tra client room subscriptions | Không |
| **DEF-INV-01** | P0 | `order.service.ts:313, 392-393`: `PENDING -> READY -> SERVED` bỏ qua `shouldDeductBOM` (chỉ trừ ở `COOKING` hoặc `PENDING -> SERVED`) | `server/src/modules/orders/order.service.ts` | Bán hàng không trừ kho nguyên liệu (100% thất thoát kho theo đường `READY`) | Bắt buộc trừ kho BOM tại bất kỳ lần chuyển đầu tiên ra khỏi `PENDING` (idempotent theo `orderItemId`) | Không | Trung bình (ghi `BranchInventory` & `InventoryMovement` trên Test DB) |
| **DEF-OPS-03** | P0 | `order.service.ts:81-96` không validate `Number.isInteger(quantity) && quantity > 0` và không check `menuItem.status === 'AVAILABLE'` | `server/src/modules/orders/order.service.ts` | Gửi `quantity = -5` tạo hóa đơn âm & cộng ngược tồn kho | Validate Zod/runtime số nguyên dương + chỉ cho đặt món `AVAILABLE` | Không | Thấp |

### P1 — Business Correctness & Transaction Consistency

| Finding | Mức | Root Cause & Bằng chứng | Module / File liên quan | Tác động nghiệp vụ | Phạm vi sửa tối thiểu | Phụ thuộc | Rủi ro DB |
|---|---|---|---|---|---|---|---|
| **DEF-POS-01** + **DEF-POS-02** | P1 | `processPayment` tính bill ngoài lock (tính tiền cả món `PENDING` rồi tự hủy `PENDING`), trả `existingInv` khi thiếu `idempotencyKey`, không tăng `voucher.usedCount` / không tạo `VoucherUsage`, `refundInvoice` ghi AuditLog ngoài tx (`invoice.service.ts:116-384, 530-538`; `promotions.service.ts:9-50`) | `invoices`, `promotions` | Thu tiền món khách chưa được phục vụ; dùng voucher vô hạn; mất audit refund | Chuyển `calculateBill` vào trong lock `FOR UPDATE`, không tính tiền món `PENDING` bị hủy, cập nhật `VoucherUsage`/`usedCount` trong tx, đưa `refundInvoice` AuditLog vào tx | Quyết định nghiệp vụ về món `PENDING` khi thanh toán | Trung bình |
| **DEF-INV-02..06** | P1 | `order.service.ts:439` bootstrap từ `Ingredient.currentStock` + `Number()` float; `inventory.service.ts:98-143` cho `ADJUSTMENT` âm kéo tồn `< 0`; `stocktake.service.ts` 5 lỗi vòng đời (`APPROVED` check, `DRAFT` bypass `startCounting`, `POST` balance invariant, `totalVariance*`, `REOPEN` Advisory Lock); `purchase-order.service.ts` thiếu Four-Eyes `APPROVE` (`DEF-SEC-06`) + gộp trùng `purchaseOrderItemId` (`DEF-INV-05`); `inventory-lock.helper.ts` nuốt lỗi khóa (`DEF-INV-06`) | `orders`, `inventory`, `stocktake`, `purchase-order`, `inventory-lock.helper` | Lệch sổ kho giữa `BranchInventory` và `InventoryMovement`, tồn âm, bypass Four-Eyes PO | Dùng thuần `Prisma.Decimal`, fail-fast lock helper, vá đủ 5 lỗi Stocktake và Four-Eyes PO | Không | Trung bình (giữ nguyên lock order `Advisory -> Freeze -> Row ASC`) |
| **DEF-OPS-01** + **DEF-OPS-02** + **DEF-SEC-05** | P1 | Sai công thức kiểm tra trùng lịch & 15 phút đệm trong `reservation.service.ts:136` & `tableCapacityEngine.ts:167` + thiếu lock + cho check-in đơn `CANCELLED`; `session.service.ts:212` walk-in không lọc `branchId`; `POST /lookup/:code/cancel` duyệt bằng 3 số cuối SĐT công khai | `reservations`, `sessions` | Đặt trùng bàn; khách Q3 mở nhầm bàn Q1; hủy trộm đặt bàn của người khác | Sửa công thức overlap dùng duration thực của bản ghi cũ + `FOR UPDATE`, lọc `branchId` walk-in, yêu cầu full SĐT khi hủy | Không | Trung bình |
| **DEF-FE-02..08** | P1 | Lỗi chức năng nặng trên UI 8 role: `KitchenKDSPage` hiện nút `SERVED` cho `CHEF` (REGRESSION), `StockAuditTab` chưa nối API Stocktake Session, `api.ts:249` sai URL `/inventory/branch/:id`, `CashierPage`/`RefundsTab` hỏng hoàn tiền + lộ nút cho `CASHIER`, `CustomerPortalPage` trỏ `/booking` (404), `RegisterPage` không sync `AuthContext`, `AdminDashboard` xuất CSV lỗi 401 | `client/src/pages/*`, `client/src/components/*`, `client/src/services/api.ts` | Các luồng UAT chính bị gãy hoặc trả 401/403/404 | Sửa đúng từng file UI & API path đã chỉ rõ | Nên chạy sau khi Backend Wave 2A/2B ổn định | Không |

### P2 — Reliability, Observability & Secondary Security

| Finding | Mức | Root Cause & Bằng chứng | Module / File | Phạm vi sửa tối thiểu |
|---|---|---|---|---|
| **DEF-SEC-08** + **DEF-SEC-09** | P2 | `GET /menu/items/:id/recipes` public không auth; `authMiddleware.ts` không check `user.isActive` | `menu.routes.ts`, `authMiddleware.ts` | Gắn `authenticate` + `requirePermissions('menu.manage')` (hoặc `inventory.read`); check `isActive` với cache ngắn hoặc query nhẹ |
| **DEF-DB-01** + `billing.test.ts` | P2 | 3 catch-blocks RAM fallback còn sót ở `invoice.service.ts:137-150, 203-206, 243-245`; `forecast.service.ts` & `search.service.ts` nuốt lỗi DB trả `200 OK`; `billing.test.ts` phụ thuộc `inMemoryDB` | `invoice.service.ts`, `forecast.service.ts`, `search.service.ts`, `billing.test.ts` | Gắn `isPersistentDatabaseRequired()` throw fail-fast; chuyển `billing.test.ts` sang fixture PostgreSQL thực |
| **DEF-FE-09..14** | P2 | Dữ liệu giả `SV-1763`/`1.245.000đ` trên `ReceptionPage`, kẹt loading trên `AdminDashboard`/`AIForecast`, hardcode `branch-001` & lệch timezone `+7h` (`Z`) trên `ReservationPage`, PO thiếu nút `SUBMIT` & khóa `PARTIALLY_RECEIVED`, `SuperAdminDashboard` đọc sai field `AuditLog` | Các trang Frontend tương ứng | Xóa mock, nối API thật, sửa timezone `+07:00`, thêm error state & sửa field `oldValues`/`newValues` |
| **Transactional Outbox (Tech Debt)** | P2 | Process crash giữa DB commit và Socket emit | Kiến trúc realtime | Đề xuất đánh giá ở giai đoạn tối ưu reliability riêng (cần schema migration nếu triển khai) |

### P3 — UX Polish & Maintainability

| Finding | Mức | Mô tả | File |
|---|---|---|---|
| **DEF-FE-15**, **DEF-UI-01**, **DEF-OPS-04** | P3 | Error banners ở 7 trang, chuỗi LaTeX thô ở `CreatePurchaseOrderModal:207`, thay `alert()` bằng toast, dọn gradient/glassmorphism thừa, `uncaughtException` graceful exit & sinh mã nguyên tử | Các trang FE tương ứng & `server.ts` |

---

## 7. ĐỀ XUẤT CHIA WAVE 2 THÀNH CÁC ĐỢT NHỎ CÓ KIỂM SOÁT

| Đợt đề xuất | Trọng tâm | DEF trong phạm vi | Độ rủi ro |
|---|---|---|---|
| **Wave 2A** | **Access Control, Cross-Branch BOLA & Realtime Isolation (P0)** | `DEF-SEC-03`, `DEF-SEC-04`, `DEF-SEC-05`, `DEF-SEC-07`, `DEF-SEC-08`, `DEF-SEC-09`, `DEF-FE-01` | Trung bình (ảnh hưởng RBAC/test cũ cần kiểm thử kỹ) |
| **Wave 2B** | **Inventory, BOM, Stocktake & Purchase Order Integrity (P0/P1)** | `DEF-INV-01`, `DEF-INV-02`, `DEF-INV-03`, `DEF-INV-04`, `DEF-INV-05`, `DEF-INV-06`, `DEF-SEC-06`, `DEF-OPS-03` | Trung bình–Cao (chạm sổ kho & locking) |
| **Wave 2C** | **POS Checkout, Voucher, Reservation, Walk-in & Persistent DB Closure (P1/P2)** | `DEF-POS-01`, `DEF-POS-02`, `DEF-OPS-01`, `DEF-OPS-02`, `DEF-DB-01`, `refundInvoice` AuditLog atomicity, `billing.test.ts` Postgres migration | Trung bình |
| **Wave 2D** | **Frontend 8-Role Critical/High Functional Fixes (P1/P2)** | `DEF-FE-02..14` | Thấp (không chạm DB) |
| **Wave 2E** *(tùy chọn)* | **UX Polish & Runtime Hardening (P3)** | `DEF-FE-15`, `DEF-UI-01`, `DEF-OPS-04` | Thấp |
| **Tách riêng (Chờ duyệt độc lập)** | **Live VNPay Merchant Integration & Test DB UAT Cleanup** | `B-1`/`B-3` live VNPay + QueryDR; `BLK-01`, `BLK-02`, `BLK-03` | Theo cổng phê duyệt riêng |

---

## 8. FILE / MODULE ALLOWLIST DỰ KIẾN (THEO TỪNG ĐỢT WAVE 2)

- **Wave 2A:** `server/src/modules/{orders,invoices,tables,reservations,sessions,shifts,audit,forecasts,users,menu,inventory/purchase-order}*`, `server/src/middleware/authMiddleware.ts`, `server/src/realtime/socket.ts`, `client/src/pages/{WaiterPage,CashierPage}.tsx`, và test mới `server/tests/wave2a_bola_socket_security.test.ts`.
- **Wave 2B:** `server/src/modules/orders/order.service.ts`, `server/src/modules/inventory/{inventory.service,inventory.controller,stocktake.service,purchase-order.service,inventory-lock.helper}.ts`, và test mới `server/tests/wave2b_inventory_stocktake_bom.test.ts`.
- **Wave 2C:** `server/src/modules/invoices/invoice.service.ts`, `server/src/modules/promotions/promotions.service.ts`, `server/src/modules/reservations/{reservation.service,tableCapacityEngine}.ts`, `server/src/modules/sessions/session.service.ts`, `server/src/modules/{forecasts,search}/*.ts`, `server/tests/billing.test.ts`, và test mới `server/tests/wave2c_pos_reservation_consistency.test.ts`.
- **Wave 2D:** Chỉ các file trong `client/src/` tương ứng `DEF-FE-02..14` (không chạm Backend/DB).

---

## 9. CHIẾN LƯỢC KIỂM THỬ (TEST STRATEGY)

1. Áp dụng nguyên tắc **RED $\rightarrow$ GREEN** bắt buộc cho từng DEF trước khi áp patch.
2. Mọi suite mới chạy với `REQUIRE_PERSISTENT_DB=true` trên `restaurant_test_db` và tự dọn ephemeral fixtures trong `afterAll`.
3. Các ca tranh chấp đồng thời (Reservation double-booking, BOM concurrent deduction, Stocktake freeze/post, Voucher maxUsage) **phải** chạy trên PostgreSQL 16 thật (không dùng mock DB).
4. Sau mỗi đợt (`2A`, `2B`, `2C`, `2D`): chạy `npm run build --workspace=server`, `npm run build --workspace=client`, Targeted Suites (`REQUIRE_PERSISTENT_DB=true`), và Full Regression (`npm test --workspace=server`).
5. Không giảm assertion hay bỏ test cũ để làm suite PASS.

---

## 10. KẾ HOẠCH AN TOÀN CƠ SỞ DỮ LIỆU (DATABASE SAFETY PLAN)

- `restaurant_db` (Production): tiếp tục giữ **`STRICT READ-ONLY / ZERO WRITE`** trong toàn bộ Wave 2.
- `restaurant_test_db`: bắt buộc xác minh `SELECT current_database(), current_user, inet_server_port()` trước mọi nhóm test ghi DB; không thực thi `BLK-01`/`BLK-02` (cleanup/fixture rebuild) nếu chưa có phê duyệt riêng.
- Không thay đổi Prisma schema/migration trong Wave 2A–2D trừ khi được chủ dự án phê duyệt riêng bằng văn bản.

---

## 11. KẾ HOẠCH AN TOÀN GIT (GIT SAFETY PLAN)

- Tiếp tục giữ nguyên Base HEAD `6a0d1aaf520f82e7ece20022e77027ae47aad694` cho đến khi chủ dự án cho phép tạo commit/branch.
- Ghi nhận `git rev-parse HEAD` & `git status --short` trước và sau mỗi đợt; tuyệt đối không `reset --hard`, `clean`, `checkout`, `stash`, mass restore hoặc xóa file chưa duyệt.

---

## 12. TIÊU CHÍ NGHIỆM THU CHO TỪNG ĐỢT WAVE 2

Mỗi đợt `2A`/`2B`/`2C`/`2D` chỉ được đóng khi:
1. 100% DEF trong phạm vi có bằng chứng Baseline RED $\rightarrow$ Patch tối thiểu $\rightarrow$ GREEN.
2. Không tái mở hay làm hỏng bất kỳ control nào đã `FIXED_VERIFIED` ở Wave 1 (`376+` tests PASS).
3. `npm run build --workspace=server` & `npm run build --workspace=client` Exit Code 0.
4. `npm test --workspace=server` Exit Code 0 (`0 failed`, `0 skipped`).
5. Physical DB Guard xác nhận `restaurant_test_db` & Production `restaurant_db` có `0` kết nối/ghi.
6. Có báo cáo kiểm toán/nghiệm thu riêng cho đợt trước khi chuyển đợt tiếp theo.

---

## 13. CÁC QUYẾT ĐỊNH CẦN CHỦ DỰ ÁN PHÊ DUYỆT TRƯỚC KHI BẮT ĐẦU WAVE 2

1. **Phê duyệt thứ tự triển khai:** Chấp thuận bắt đầu từ **Wave 2A** (`DEF-SEC-03`, `DEF-SEC-04`, `DEF-SEC-05`, `DEF-SEC-07`, `DEF-SEC-08`, `DEF-SEC-09`, `DEF-FE-01`) hay muốn điều chỉnh danh sách DEF?
2. **Quyết định nghiệp vụ `D-1` (Payment vs Open Kitchen Items):** Khi khách thanh toán thành công (webhook/reconcile/POS) nhưng bếp vẫn còn món `PENDING`/`COOKING`/`READY`, hệ thống nên:
   - *(Phương án A — hiện tại trên webhook/reconcile):* Đóng `ServiceSession` & bàn $\rightarrow$ `CLEANING`, giữ nguyên `Order`/`OrderItem` trên KDS và ghi `pendingKitchenItemCount` vào `AuditLog` để bếp/phục vụ xử lý nốt; hay
   - *(Phương án B):* Chặn đóng phiên/bàn cho tới khi bếp hoàn tất hoặc hủy món?
3. **Quyết định nghiệp vụ `DEF-POS-01` (POS Checkout với món `PENDING`):** Khi thu ngân bấm thanh toán tại quầy mà phiên còn món `PENDING` chưa nấu, hệ thống nên chặn thanh toán yêu cầu xử lý món trước, hay tự hủy món `PENDING` **trước** khi tính tiền (không thu tiền món bị hủy)?
4. **Quyết định quyền `payments.reconcile` (`E-1`):** Giữ quyền cho `SUPER_ADMIN` + `MANAGER` + `CASHIER` hay thu hẹp chỉ còn `SUPER_ADMIN` + `MANAGER`?
5. **Quyết định về Live VNPay (`B-1`/`B-3`/QueryDR) và Test DB Cleanup (`BLK-01`/`BLK-02`):** Dự kiến thời điểm cung cấp tài liệu/credentials VNPay Merchant 2.1.0 và quyết định phê duyệt ma trận dọn `restaurant_test_db` (`docs/CHECKPOINT_5_2C_APPROVAL_MATRIX.md`).

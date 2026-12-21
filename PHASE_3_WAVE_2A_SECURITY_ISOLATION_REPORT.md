# PHASE 3 — WAVE 2A: ACCESS CONTROL, CROSS-BRANCH BOLA & REALTIME ISOLATION REPORT

**Dự án:** Hệ thống Quản lý Nhà hàng & Đặt bàn Trực tuyến Hương Việt RMS  
**Base Git HEAD:** `6a0d1aaf520f82e7ece20022e77027ae47aad694` (preserved untouched)  
**Test DB:** `restaurant_test_db` (PostgreSQL 16.15, port 5432, `REQUIRE_PERSISTENT_DB=true`)  
**Production DB:** `restaurant_db` (`STRICT READ-ONLY / ZERO WRITE` — `numbackends: 0`, `tup_inserted: 11829`, `tup_updated: 7106`, `tup_deleted: 2645` unchanged)  
**Wave 1 Preservation:** 5/5 Wave 1 security suites (**62/62 tests PASS**, 0 regression)

---

## 1. Tóm tắt nghiệm thu Wave 2A

| Mã DEF | Hạng mục | Trạng thái | Kiểm chứng tự động |
| --- | --- | --- | --- |
| `DEF-SEC-03` | `GET /orders/session/:sessionId` & `GET /invoices/calculate/:sessionId` mở không auth/ownership | `FIXED_VERIFIED` | `SEC03-1`, `SEC03-2` (401/403/200) |
| `DEF-SEC-04` | Cross-branch BOLA & fail-open khi `branchId=null` (tables, reservations, sessions, orders, invoices, audit, users, shifts, forecasts, PO idempotency) | `FIXED_VERIFIED` | `SEC04-1`, `SEC04-2`, `SEC04-3`, `SEC04-4`, `reservations.test.ts` |
| `DEF-SEC-05` | Hủy đặt bàn qua `/lookup/:code/cancel` dùng `endsWith` (3 số cuối bị lộ ở GET lookup) & role `'ADMIN'` không tồn tại | `FIXED_VERIFIED` | `SEC05-1` (từ chối 3/4 số cuối, chấp nhận full phone, ghi AuditLog `CANCEL_RESERVATION`) |
| `DEF-SEC-07` | Socket.IO cho phép non-`SUPER_ADMIN` join global staff rooms (`room_waiter`, `room_cashier`, `room_kitchen`, ...) gây rò rỉ xuyên chi nhánh | `FIXED_VERIFIED` | `SEC07-1` (real `socket.io-client` + `http.Server`, event Q1 không lọt Q3, `SUPER_ADMIN` hợp lệ) |
| `DEF-SEC-08` | `GET /menu/items/:id/recipes` công khai không auth/RBAC | `FIXED_VERIFIED` | `SEC08-1` (anonymous 401, CUSTOMER 403, MANAGER 200) |
| `DEF-SEC-09` | Tài khoản `isActive=false` vẫn dùng được JWT cũ trên HTTP và Socket.IO | `FIXED_VERIFIED` | `SEC09-1` (`/auth/me`, `/invoices`, `/tables` -> 401), `SEC09-2` (Socket.IO reject inactive & invalid token) |
| `DEF-FE-01` | `WaiterPage`, `CashierPage`, `KitchenKDSPage` không truyền `branchId` vào `api.getTables` / join global room | `FIXED_VERIFIED` | `client` `tsc && vite build` Exit 0; đã truyền `user?.branchId`, clear state khi đổi branch, chỉ join `room_*_${branchId}` & `leave:room` |

---

## 2. Danh sách file đã tạo / chỉnh sửa trong Wave 2A

### Backend
- **Tạo mới:** `server/src/lib/branchScope.ts` (`assertStaffBranchAccess`, `resolveScopedBranchId` fail-closed cho mọi non-`SUPER_ADMIN`).
- **Chỉnh sửa:**
  - `server/src/middleware/authMiddleware.ts` (`verifyUserIsActive` kiểm tra `User.isActive === true` cho cả `authenticate` và `optionalAuthenticate` — trả 401 khi tài khoản bị vô hiệu hóa).
  - `server/src/realtime/socket.ts` (async `io.use` reject inactive/expired/invalid tokens; `join:room` chặn non-`SUPER_ADMIN` join global rooms và fail-closed khi `branchId` thiếu hoặc lệch).
  - `server/src/modules/menu/menu.routes.ts` (bảo vệ `GET /items/:id/recipes` bằng `authenticate` + `requireAnyPermission('inventory.read', 'menu.manage', 'kitchen.read')`).
  - `server/src/modules/orders/order.controller.ts` & `order.service.ts` (xác thực + ownership/branch isolation cho `getSessionOrders`, `createOrder`, `getKitchenTickets`, `updateOrderItemStatus`).
  - `server/src/modules/invoices/invoice.controller.ts` & `invoice.service.ts` (xác thực + ownership/branch isolation cho `calculateBill`, `getInvoices`, `processPayment`, `refundInvoice`; giữ nguyên 100% Wave 1 webhook/reconcile).
  - `server/src/modules/tables/tables.controller.ts` & `tables.service.ts` (ép `resolveScopedBranchId` cho `getTables`, `assertStaffBranchAccess` cho `updateTableStatus`, `updateTablePositions`).
  - `server/src/modules/audit/audit.routes.ts` (fail-closed branch filtering cho non-`SUPER_ADMIN`).
  - `server/src/modules/users/users.service.ts` (fail-closed `getUsers`, `updateUser` khi `callerBranchId` hoặc `existing.branchId` null/lệch).
  - `server/src/modules/reservations/reservation.routes.ts`, `reservation.controller.ts`, `reservation.service.ts` (`publicBookingRateLimiter` trên `/lookup/:code/cancel`, bỏ `'ADMIN'`, yêu cầu khớp toàn bộ số điện thoại `>= 9` chữ số, ghi AuditLog `CANCEL_RESERVATION`, branch isolation cho `getReservations`, `getReservationByCode`, `checkInReservation`, `updateStatus`).
  - `server/src/modules/sessions/session.service.ts` (lọc `branchId` trong `getSessionByTable`, `assertStaffBranchAccess` trong `requestPayment`).
  - `server/src/modules/shifts/shifts.controller.ts` & `shifts.service.ts` (fail-closed `resolveScopedBranchId`, kiểm tra `employee.branchId` trong `createShift`, `updateShiftStatus`, `deleteShift`).
  - `server/src/modules/forecasts/forecast.controller.ts` (fail-closed `resolveScopedBranchId` cho cả revenue & ingredient forecast).
  - `server/src/modules/inventory/purchase-order.service.ts` (fail-closed branch check & chống va chạm `idempotencyKey` xuyên chi nhánh/phiếu PO).

### Frontend
- `client/src/pages/WaiterPage.tsx` (dùng `useAuth`, truyền `branchId` vào `api.getTables(branchId)`, reset state khi đổi branch, chỉ join `room_waiter_${branchId}` & `leave:room` khi unmount).
- `client/src/pages/CashierPage.tsx` (truyền `branchId` vào `api.getTables(branchId)`, chỉ join `room_cashier_${branchId}` & `leave:room` khi unmount).
- `client/src/pages/KitchenKDSPage.tsx` (bỏ unconditional `join:room` `'room_kitchen'`, chỉ join `room_kitchen_${branchId}` với non-`SUPER_ADMIN` và `leave:room` khi unmount).

### Kiểm thử
- **Tạo mới:** `server/tests/wave2a_security_isolation.test.ts` (**11/11 PASS** trên PostgreSQL 16 `restaurant_test_db` với `REQUIRE_PERSISTENT_DB=true`).
- **Cập nhật hợp đồng bảo mật mới:** `server/tests/reservations.test.ts` (cập nhật 2 test cũ sang xác minh `RECEPTIONIST` cùng chi nhánh/khác chi nhánh và từ chối 4 số cuối `6655`, **8/8 PASS**).

---

## 3. Kết quả Red → Green & Regression

- **Baseline RED (trước khi sửa):** `wave2a_security_isolation.test.ts` — **10 failed | 1 passed (11)** (tái hiện đầy đủ DEF-SEC-03, 04, 05, 07, 08, 09).
- **Post-Patch GREEN (`REQUIRE_PERSISTENT_DB=true`):**
  - `wave2a_security_isolation.test.ts`: **11/11 PASS**
  - Wave 1 (5 suites): **62/62 PASS**
  - `reservations.test.ts`: **8/8 PASS**
- **Build Gate:**
  - `npm run build --workspace=server` (`tsc`): **Exit 0**
  - `npm run build --workspace=client` (`tsc && vite build`): **Exit 0**
- **Full Backend Regression (`npm test --workspace=server`):** **33/33 test files — 387/387 tests PASS** (0 regression).
- **Wave 2A Gate Decision:** **ACCEPTED — READY TO PROCEED TO WAVE 2B**.

# CHECKPOINT 5.2C — PHASE 1: PERSISTENT DATABASE / RAM FALLBACK HARDENING
## HỆ THỐNG QUẢN LÝ NHÀ HÀNG & ĐẶT BÀN TRỰC TUYẾN HƯƠNG VIỆT RMS

**Dự án:** Hương Việt RMS  
**Checkpoint:** 5.2C — Phase 1  
**Thời điểm hoàn tất:** 2026-12-01 20:31 ICT  
**Database kiểm thử xác minh:** `restaurant_test_db` (PostgreSQL 16.15)  
**Production `restaurant_db`:** `STRICT READ-ONLY / ZERO WRITE`  

---

## 1. TỔNG KẾT GIA CỐ (BEFORE vs AFTER)

| Chỉ số kiểm toán toàn Backend (`server/src/**/*.ts`) | Trước Phase 1 (Baseline) | Sau Phase 1 (Hardened) |
| :--- | :---: | :---: |
| Số file runtime có tham chiếu `inMemoryDB` | 16 file | 16 file |
| Tổng số hàm/phương thức có nhánh `inMemoryDB` | 56 phương thức | 56 phương thức |
| Số phương thức đã gắn guard `isPersistentDatabaseRequired()` | 14 (25.0%) | **56 (100.0%)** |
| **Số phương thức fallback RAM chưa có guard** | **42 (75.0%)** | **0 (0.0%)** |
| Số hàm rơi xuống RAM khi bảng DB trả về 0 dòng (ở Persistent Mode) | 17 phương thức | **0 phương thức** |
| Hành vi `shiftsService.getShifts()` khi bảng `Shift` có 0 dòng | Rơi xuống `inMemoryDB.shifts` | **Luôn trả `[]` từ PostgreSQL** |

---

## 2. DANH SÁCH 15 FILE MÃ NGUỒN ĐÃ CHỈNH SỬA & LÝ DO

| STT | File thay đổi | Số phương thức gia cố | Thay đổi áp dụng khi `isPersistentDatabaseRequired() === true` |
| :---: | :--- | :---: | :--- |
| 1 | `server/src/lib/audit.ts` | 1 (`recordAuditLog`) | Khi DB lỗi hoặc offline: ném lỗi nếu `critical=true`, ghi `logger.error` và trả `null` nếu non-critical — tuyệt đối không ghi vào `inMemoryDB.auditLogs`. |
| 2 | `server/src/modules/audit/audit.routes.ts` | 1 (`GET /`) | Re-throw lỗi Prisma ra error handler (HTTP 500), không đọc `inMemoryDB.auditLogs`. |
| 3 | `server/src/modules/branches/branches.service.ts` | 2 (`getAllBranches`, `getRestaurantInfo`) | Trả `[]` / `null` khi PostgreSQL trả về 0 dòng; re-throw lỗi khi DB lỗi. |
| 4 | `server/src/modules/inventory/inventory.service.ts` | 2 (`getIngredients`, `getMovements`) | Trả `[]` khi PostgreSQL trả về 0 dòng; re-throw lỗi khi DB lỗi. |
| 5 | `server/src/modules/invoices/invoice.service.ts` | 1 (`getInvoices`) | Trả `[]` khi PostgreSQL trả về 0 dòng; re-throw lỗi khi DB lỗi. |
| 6 | `server/src/modules/menu/menu.service.ts` | 6 (`getCategories`, `getAllItems`, `updateItemStatus`, `deleteItem`, `getRecipeItems`, `removeRecipeItem`) | Trả `[]` cho list rỗng; map `P2025` $\rightarrow$ `NotFoundError(404)`; re-throw lỗi DB cho mọi truy vấn thất bại. |
| 7 | `server/src/modules/orders/order.service.ts` | 3 (`getSessionOrders`, `getUserOrders`, `getKitchenActiveItems`) | Trả `[]` khi 0 dòng; re-throw lỗi truy vấn quyền sở hữu và danh sách đơn. |
| 8 | `server/src/modules/promotions/promotions.service.ts` | 1 (`getActiveVouchers`) | Trả `[]` khi không có voucher active trong DB; re-throw khi DB lỗi. |
| 9 | `server/src/modules/reports/reports.service.ts` | 1 (`getDashboardSummary`) | Re-throw lỗi Prisma, không tính toán thống kê từ `inMemoryDB`. |
| 10 | `server/src/modules/reservations/reservation.service.ts` | 6 (`getReservations`, `getReservationByCode`, `cancelReservationByLookupCode`, `updateStatus`, `getUserReservations`, `cancelUserReservation`) | Trả `[]` cho list rỗng; ném `NotFoundError(404)` nếu không tìm thấy mã/ID trong PostgreSQL (hoặc `P2025`); re-throw lỗi kết nối DB. |
| 11 | `server/src/modules/reservations/tableCapacityEngine.ts` | 1 (`checkCapacity` — 4 catch blocks) | Re-throw lỗi ở cả 4 truy vấn (`restaurantTable`, `reservation.count`, `reservation.findMany`, `serviceSession.findMany`), không đọc RAM. |
| 12 | `server/src/modules/sessions/session.service.ts` | 5 (`getSessionByTable`, `getMyActiveSession`, `requestWalkInSession`, `requestPayment`, `callStaff`) | Re-throw lỗi DB; ném `NotFoundError(404)` cho `callStaff` khi bàn không có trong PostgreSQL; tuyệt đối không tạo session RAM. |
| 13 | `server/src/modules/shifts/shifts.service.ts` | 5 (`getEmployees`, `getShifts`, `createShift`, `updateShiftStatus`, `deleteShift`) | `getShifts()` luôn trả trực tiếp kết quả PostgreSQL (kể cả `[]` khi 0 dòng); cả 5 hàm ném lỗi nếu DB offline/truy vấn thất bại trong persistent mode; map `P2025` $\rightarrow$ `NotFoundError(404)`. |
| 14 | `server/src/modules/tables/tables.service.ts` | 4 (`getPublicTableStatus`, `getTables`, `updateTableStatus`, `updateTablePositions`) | Trả `[]` cho list rỗng; map `P2025` $\rightarrow$ `NotFoundError(404)`; re-throw lỗi DB. |
| 15 | `server/src/modules/users/users.service.ts` | 3 (`getUsers`, `createUser`, `updateUser`) | Re-throw lỗi DB; map `P2025` $\rightarrow$ `NotFoundError(404)`, tuyệt đối không tạo/sửa user trong `inMemoryDB`. |

*(Tổng: 15 file mã nguồn ứng dụng được gia cố + 1 file kiểm thử mới `server/tests/persistent_db_hardening_52c.test.ts`.)*

---

## 3. PHÂN TÁCH 4 CHẾ ĐỘ VẬN HÀNH

1. **Production Runtime (`NODE_ENV=production`):** `isPersistentDatabaseRequired() === true` $\rightarrow$ 100% PostgreSQL, 0 RAM fallback.
2. **Test Runtime Server (`npm run dev:test` $\rightarrow$ `start_test_backend.ts`):** `NODE_ENV=test`, `REQUIRE_PERSISTENT_DB=true`, `PHYSICAL_DB_GUARD === restaurant_test_db` $\rightarrow$ 100% PostgreSQL, 0 RAM fallback.
3. **Integration Tests (`vitest` kết nối `restaurant_test_db`):** Chạy trên dữ liệu thực PostgreSQL Test DB; các test với `REQUIRE_PERSISTENT_DB=true` khóa chặt 0 RAM fallback.
4. **Pure Unit Tests (`billing.test.ts`, `menu_bom.test.ts`, logic `isShiftTimeConflicting`):** Vẫn vượt qua 100% mà không phải hạ thấp bất kỳ assertion nào.

---

## 4. KẾT QUẢ BIÊN DỊCH & KIỂM THỬ PHASE 1

1. **Backend TypeScript Compilation (`npm run build --workspace=server` / `tsc`):** **Exit Code `0` (PASS)**.
2. **Quét tự động toàn Backend (`audit_ram_fallbacks.ts`):** `56/56` phương thức được bảo vệ (`0` phương thức unguarded).
3. **Kiểm thử tự động Vitest (5 file, 29 tests):**
   - `server/tests/persistent_db_hardening_52c.test.ts`: **7/7 PASS** (bao phủ đầy đủ 7 kịch bản bắt buộc: DB có dữ liệu, DB trả 0 dòng + canary RAM, `shiftsService.getShifts` 0 dòng, DB lỗi/mất kết nối trên tất cả service, Audit route/log 0 RAM fallback, 404 thay vì RAM fallback, unit logic độc lập).
   - `server/tests/shifts.test.ts`: **5/5 PASS**.
   - `server/tests/billing.test.ts`: **5/5 PASS**.
   - `server/tests/menu_bom.test.ts`: **6/6 PASS**.
   - `server/tests/db_safety_guard.test.ts`: **6/6 PASS**.
   - **Tổng kết Phase 1 Targeted Suite:** **5/5 files PASS, 29/29 tests PASS (100%)**.

*(Lưu ý: Live Test Backend Daemon `task-7765` chạy `tsx watch scripts/start_test_backend.ts` đã tự reload code mới từ Phase 1.)*

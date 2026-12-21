# CHECKPOINT 5.2C — PHASE 0: READ-ONLY BASELINE AUDIT
## HỆ THỐNG QUẢN LÝ NHÀ HÀNG & ĐẶT BÀN TRỰC TUYẾN HƯƠNG VIỆT RMS

**Dự án:** Hương Việt RMS  
**Checkpoint:** 5.2C — Phase 0 (Read-Only Baseline)  
**Thời điểm kiểm toán:** 2026-12-01 20:22 ICT  
**Chế độ:** STRICT READ-ONLY (0 thay đổi mã nguồn, 0 thay đổi dữ liệu)  

---

## 1. XÁC MINH TÀI LIỆU NỀN TẢNG (`docs/`)

Toàn bộ 8 tài liệu tham chiếu đều hiện diện và đã được đọc đối chiếu:
- `docs/PRE_UAT_FINAL_ENVIRONMENT_GATE.md` (23,696 bytes)
- `docs/CHECKPOINT_5_2B_FINAL_ACCEPTANCE.md` (9,441 bytes)
- `docs/CHECKPOINT_5_2B_REAL_WORLD_UAT_CHECKLIST.md` (14,094 bytes)
- `docs/CHECKPOINT_5_2B_IMPLEMENTATION_CHANGELOG.md` (7,606 bytes)
- `docs/CHECKPOINT_5_2B_PERSISTENT_DB_HARDENING.md` (6,427 bytes)
- `docs/CHECKPOINT_5_2B_INVENTORY_LOCK_PROTOCOL.md` (7,004 bytes)
- `docs/CHECKPOINT_5_2B_DATABASE_INTEGRITY.md` (4,579 bytes)
- `docs/CHECKPOINT_5_2B_TEST_ENVIRONMENT_RUNBOOK.md` (6,672 bytes)

---

## 2. GIT BASELINE & WORKING TREE

| Chỉ số | Giá trị đo thực tế trước Phase 1 |
| :--- | :--- |
| **Base Git HEAD** | `6a0d1aaf520f82e7ece20022e77027ae47aad694` (khớp tuyệt đối) |
| **Branch** | `master` |
| **Modified files** | `56` |
| **Untracked entries** | `169` (bao gồm `docs/PRE_UAT_FINAL_ENVIRONMENT_GATE.md`) |
| **Tổng `git status --short`** | `225` |
| **Thao tác cấm** | 0 commit, 0 push, 0 reset, 0 clean |

---

## 3. DATABASE, POSTGRESQL 16.15 & BACKUP BASELINE

- **PostgreSQL Service:** `postgresql-x64-16` — `Running`, Port `5432` (PID `6880`), `PostgreSQL 16.15 (Visual C++ build 1944, 64-bit)`.
- **Physical DB (`SELECT current_database()`):** `restaurant_test_db`.
- **`pg_stat_activity`:** `2` connections trên `restaurant_test_db`; **`0` connections trên `restaurant_db` (Production)**.
- **Test DB Backup:** `server/backups/restaurant_test_db_2026-11-30T15-43-46-993Z.dump` — `3,053,437 bytes` (~2.91 MB), `Format: CUSTOM`, `Compression: gzip`, `PostgreSQL 16.15`, `dbname: restaurant_test_db`, **247 TOC entries** đọc hợp lệ bằng `pg_restore -l`.
- **Production `restaurant_db`:** `STRICT READ-ONLY / ZERO WRITE`.

---

## 4. THỐNG KÊ CHÍNH XÁC TOÀN BỘ FALLBACK `inMemoryDB` TRONG BACKEND

Quét toàn bộ `server/src/**/*.ts` (không chỉ giới hạn danh sách báo cáo trước):
- **Tổng số file nhắc tới `inMemoryDB`:** `17` file (`1` file định nghĩa `server/src/lib/mockData.ts` + **`16` file runtime**).
- **Tổng số hàm/phương thức có nhánh fallback `inMemoryDB`:** **`56` phương thức**.
  - Đã có guard `isPersistentDatabaseRequired()`: **`14` phương thức** (`auth.service.ts`: 3, `inventory.service.ts`: 1, `invoice.service.ts`: 3, `menu.service.ts`: 3, `order.service.ts`: 2, `reservation.service.ts`: 2).
  - **Chưa có guard `isPersistentDatabaseRequired()`:** **`42` phương thức** rải trên **`15` file runtime** (không chỉ 10–11 file như thống kê sơ bộ ở Pre-UAT Gate — kể cả 5/6 file "lõi" như `invoice.service.ts`, `menu.service.ts`, `order.service.ts`, `reservation.service.ts`, `inventory.service.ts` vẫn còn các hàm đọc/ghi phụ chưa gắn guard!).
  - Trong đó có **`17` phương thức** mắc lỗi **empty-result fallthrough** (`if (list.length > 0) return list;` rồi rơi xuống `inMemoryDB` ngay cả khi PostgreSQL online và trả về 0 dòng hợp lệ).

### Bảng kê chính xác 16 file runtime & 42 hàm chưa có guard

| STT | File runtime | Tổng hàm có `inMemoryDB` | Đã có guard | Chưa có guard | Danh sách hàm chưa có guard |
| :---: | :--- | :---: | :---: | :---: | :--- |
| 1 | `server/src/lib/audit.ts` | 1 | 0 | **1** | `recordAuditLog` |
| 2 | `server/src/modules/audit/audit.routes.ts` | 1 | 0 | **1** | `GET /` |
| 3 | `server/src/modules/auth/auth.service.ts` | 3 | 3 | **0** | *(đủ guard)* |
| 4 | `server/src/modules/branches/branches.service.ts` | 2 | 0 | **2** | `getAllBranches`, `getRestaurantInfo` |
| 5 | `server/src/modules/inventory/inventory.service.ts` | 3 | 1 | **2** | `getIngredients`, `getMovements` |
| 6 | `server/src/modules/invoices/invoice.service.ts` | 4 | 3 | **1** | `getInvoices` |
| 7 | `server/src/modules/menu/menu.service.ts` | 9 | 3 | **6** | `getCategories`, `getAllItems`, `updateItemStatus`, `deleteItem`, `getRecipeItems`, `removeRecipeItem` |
| 8 | `server/src/modules/orders/order.service.ts` | 5 | 2 | **3** | `getSessionOrders`, `getUserOrders`, `getKitchenActiveItems` |
| 9 | `server/src/modules/promotions/promotions.service.ts` | 1 | 0 | **1** | `getActiveVouchers` |
| 10 | `server/src/modules/reports/reports.service.ts` | 1 | 0 | **1** | `getDashboardSummary` |
| 11 | `server/src/modules/reservations/reservation.service.ts` | 8 | 2 | **6** | `getReservations`, `getReservationByCode`, `cancelReservationByLookupCode`, `updateStatus`, `getUserReservations`, `cancelUserReservation` |
| 12 | `server/src/modules/reservations/tableCapacityEngine.ts` | 1 | 0 | **1** | `checkCapacity` (4 catch blocks riêng biệt) |
| 13 | `server/src/modules/sessions/session.service.ts` | 5 | 0 | **5** | `getSessionByTable`, `getMyActiveSession`, `requestWalkInSession`, `requestPayment`, `callStaff` |
| 14 | `server/src/modules/shifts/shifts.service.ts` | 5 | 0 | **5** | `getEmployees`, `getShifts`, `createShift`, `updateShiftStatus`, `deleteShift` |
| 15 | `server/src/modules/tables/tables.service.ts` | 4 | 0 | **4** | `getPublicTableStatus`, `getTables`, `updateTableStatus`, `updateTablePositions` |
| 16 | `server/src/modules/users/users.service.ts` | 3 | 0 | **3** | `getUsers`, `createUser`, `updateUser` |
| **Tổng** | **16 file runtime** | **56** | **14** | **42** | — |

*(Ngoài ra `forecast.service.ts` không dùng `inMemoryDB`, nhưng có 2 catch blocks cần kiểm tra xem trong persistent mode có nuốt lỗi DB hay không.)*

---

## 5. ROUTE THỰC TẾ TRONG `client/src/App.tsx`

- Public: `/`, `/reservation`, `/lookup`, `/menu`, `/order`, `/qr-order`, `/login`, `/register`, `/forbidden`
- Protected:
  - `/customer` (`CUSTOMER`, `SUPER_ADMIN`)
  - `/reception` (`SUPER_ADMIN`, `MANAGER`, `ADMIN`, `RESTAURANT_MANAGER`, `RECEPTIONIST`, `WAITER`)
  - `/waiter` (`SUPER_ADMIN`, `MANAGER`, `ADMIN`, `RESTAURANT_MANAGER`, `WAITER`)
  - `/kitchen` (`SUPER_ADMIN`, `MANAGER`, `ADMIN`, `RESTAURANT_MANAGER`, `CHEF`, `KITCHEN_STAFF`)
  - `/cashier` (`SUPER_ADMIN`, `MANAGER`, `ADMIN`, `RESTAURANT_MANAGER`, `CASHIER`)
  - `/inventory` (`SUPER_ADMIN`, `MANAGER`, `ADMIN`, `RESTAURANT_MANAGER`, `INVENTORY_MANAGER`, `INVENTORY_STAFF`)
  - `/super-admin`, `/admin/staff`, `/admin/users` (`SUPER_ADMIN`)
  - `/admin`, `/admin/promotions`, `/admin/menu`, `/admin/shifts`, `/admin/reports` (`SUPER_ADMIN`, `MANAGER`, `ADMIN`, `RESTAURANT_MANAGER`)
  - `/admin/forecast` (`SUPER_ADMIN`, `MANAGER`, `ADMIN`, `RESTAURANT_MANAGER`, `INVENTORY_MANAGER`)
  - `/admin/reservations` (+ `RECEPTIONIST`), `/admin/orders` (+ `WAITER`), `/admin/invoices` (+ `CASHIER`)
- Catch-all: `*` $\rightarrow$ `NotFoundPage` (404).

---

## 6. TÓM TẮT TRẠNG THÁI DỮ LIỆU `restaurant_test_db` (TRƯỚC PHASE 2)

- `Branch`: 2 (`HV-Q1`, `HV-Q3`), `Area`: 4 (`HV-Q1`: 3, `HV-Q3`: 1), `RestaurantTable`: 11 (`HV-Q1`: 9 `CLEANING` + 1 `AVAILABLE` (`B04`); `HV-Q3`: 1 `AVAILABLE` (`E2E-T3`)).
- `User`: 84 (9 tài khoản cốt lõi đại diện 8 role đều hợp lệ + 75 tài khoản phụ từ test).
- `MenuCategory`: 13, `MenuItem`: 383, `RecipeItem`: 291 (`KV-01` có `0` BOM).
- `Ingredient`: 836, `BranchInventory`: `HV-Q1` = 828 (chỉ 6 dòng `> 0`), `HV-Q3` = 382 (382 dòng `> 0`).
- `ServiceSession`: 565 `OPEN`, 1000 `CLOSED`; `Order`: 766 `PENDING`, 341 `IN_PROGRESS`, 589 `SERVED`, 242 `CANCELLED`.
- `Reservation`: 367; `PurchaseOrder`: 194; `Invoice`: 878; `Payment`: 772; `Shift`: 0; `StocktakeSession` active: 0.

---

**Phase 0 hoàn tất (Read-Only). Sẵn sàng chuyển sang Phase 1: Persistent Database / RAM Fallback Hardening.**

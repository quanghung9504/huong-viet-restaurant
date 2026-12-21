# PHASE 3 — WAVE 2B: INVENTORY, BOM, STOCKTAKE, PURCHASE ORDER & ORDER VALIDATION REPORT

**Dự án:** Hệ thống Quản lý Nhà hàng & Đặt bàn Trực tuyến Hương Việt RMS  
**Base Git HEAD:** `6a0d1aaf520f82e7ece20022e77027ae47aad694` (preserved untouched)  
**Test DB:** `restaurant_test_db` (PostgreSQL 16.15, port 5432, `REQUIRE_PERSISTENT_DB=true`)  
**Production DB:** `restaurant_db` (`STRICT READ-ONLY / ZERO WRITE` — `numbackends: 0`, `tup_inserted: 11829`, `tup_updated: 7106`, `tup_deleted: 2645` unchanged)  
**Lock Order Preserved:** `Advisory Lock (branchId) → Operational Freeze Check → Row Lock (ingredientId ASC)`

---

## 1. Tóm tắt nghiệm thu Wave 2B

| Mã DEF | Hạng mục | Trạng thái | Kiểm chứng tự động |
| --- | --- | --- | --- |
| `DEF-INV-01` | BOM deduction bỏ sót nhánh `PENDING → READY → SERVED`, không khóa `OrderItem` trong transaction, dùng JS float thay `Prisma.Decimal` | `FIXED_VERIFIED` | `INV01-1` (`10.0000 - 3*0.3333 = 9.0001`), `INV01-2` (concurrency 2 luồng chỉ trừ đúng 1 lần) |
| `DEF-INV-02` | `inventoryService.addStockMovement` cho phép `ADJUSTMENT` đẩy tồn kho âm, dùng float; `inventoryController` fail-open khi `branchId=null` | `FIXED_VERIFIED` | `INV02-1` (chặn `ADJUSTMENT` âm, giữ `2.5000 - 0.3001 = 2.1999`, Manager `branchId=null` -> 403) |
| `DEF-INV-03` | 5 lỗi Stocktake: thiếu `'APPROVED'` ở active check, `DRAFT → COUNTING` qua `updateStocktakeItems` không refresh snapshot, `startCounting` không cập nhật `totalVarianceQty/Amount`, `POST` dùng `session.items` stale ngoài transaction và không tính `diff = actualQty - balanceBefore` | `FIXED_VERIFIED` | `INV03-1` & `branch_inventory_e2e_acceptance.test.ts` (11/11 PASS) |
| `DEF-INV-04` | PO cho phép trùng `ingredientId` khi tạo (dùng float), cho phép trùng `purchaseOrderItemId` khi nhận hàng gây over-receive, không chặn đơn giá thực nhận âm, thiếu `FOR UPDATE` trên `PurchaseOrder` | `FIXED_VERIFIED` | `INV04-1` (chặn trùng `ingredientId`, chặn trùng `purchaseOrderItemId`, chặn `actualUnitPrice < 0`) |
| `DEF-SEC-06` | PO thiếu kiểm soát 4 mắt (người tạo tự phê duyệt được phiếu của chính mình) | `FIXED_VERIFIED` | `SEC06-1` (từ chối tự phê duyệt kể cả `SUPER_ADMIN` — zero bypass) |
| `DEF-INV-05` | `inventory-lock.helper.ts` nuốt lỗi `pg_advisory_xact_lock` và hạ cấp `FOR UPDATE` về `findMany` không khóa | `FIXED_VERIFIED` | `INV05-1` (fail-fast ném lỗi ngay khi raw lock thất bại) |
| `DEF-INV-06` | `POST /orders` thiếu validation `quantity` (chấp nhận âm, 0, thập phân, vượt ngưỡng) | `FIXED_VERIFIED` | `INV06-1` (`-2`, `0`, `1.5` -> HTTP 400) |
| `DEF-OPS-03` | `POST /orders` cho phép đặt món ở trạng thái `OUT_OF_STOCK` / `DISCONTINUED` | `FIXED_VERIFIED` | `INV06-1` (`OUT_OF_STOCK` -> HTTP 400) |

---

## 2. Danh sách file đã chỉnh sửa / tạo mới trong Wave 2B

- `server/src/modules/inventory/inventory-lock.helper.ts` (`DEF-INV-05` fail-fast cho `acquireBranchAdvisoryLock` và `lockBranchInventoryRows`).
- `server/src/modules/orders/order.service.ts` (`DEF-INV-01`, `DEF-INV-06`, `DEF-OPS-03`: validate `quantity` integer `1..100`, validate `MenuItem.status === 'AVAILABLE'`, rethrow `ForbiddenError`, khóa `OrderItem FOR UPDATE` + trừ BOM bằng `Prisma.Decimal` trên mọi nhánh `COOKING`/`READY`/`SERVED`).
- `server/src/modules/inventory/inventory.service.ts` & `inventory.controller.ts` (`DEF-INV-02`: toán học `Prisma.Decimal` thuần túy, chặn âm kho cho cả `ADJUSTMENT`, fail-closed `resolveScopedBranchId` & `assertStaffBranchAccess`).
- `server/src/modules/inventory/stocktake.service.ts` (`DEF-INV-03`: chặn tạo mới khi có `APPROVED`, refresh live snapshot khi `DRAFT → COUNTING` trong `updateStocktakeItems`, cập nhật `totalVarianceQty/Amount` trong `startCounting`, đọc tươi `freshItems` và tính `diff = balanceAfter - balanceBefore` trong `POST`).
- `server/src/modules/inventory/purchase-order.service.ts` (`DEF-INV-04`, `DEF-SEC-06`: chặn trùng `ingredientId` & `purchaseOrderItemId`, `Prisma.Decimal`, khóa `PurchaseOrder FOR UPDATE`, chặn `actualUnitPrice < 0`, Four-Eyes không ngoại lệ cho `SUPER_ADMIN`).
- **Tạo mới:** `server/tests/wave2b_inventory_integrity.test.ts` (**7/7 PASS**).
- **Cập nhật hợp đồng 4 mắt (DEF-SEC-06):** `server/tests/branch_inventory_e2e_acceptance.test.ts` (3 điểm duyệt PO dùng Manager khác người tạo; **11/11 PASS**).

---

## 3. Kết quả Red → Green & Regression

- **Baseline RED (trước khi sửa):** `wave2b_inventory_integrity.test.ts` — **6 failed | 1 passed (7)** (tái hiện đầy đủ `DEF-INV-01..06`, `DEF-SEC-06`, `DEF-OPS-03`).
- **Post-Patch GREEN:**
  - `npm run build --workspace=server` (`tsc`): **Exit 0**
  - `wave2b_inventory_integrity.test.ts` (`REQUIRE_PERSISTENT_DB=true`): **7/7 PASS**
  - `branch_inventory_e2e_acceptance.test.ts`: **11/11 PASS**
  - `bom_inventory_lifecycle.test.ts`: **12/12 PASS**
- **Full Backend Regression (`npm test --workspace=server`):** **34/34 test files — 394/394 tests PASS** (0 regression).
- **Wave 2B Gate Decision:** **ACCEPTED — READY TO PROCEED TO WAVE 2C**.

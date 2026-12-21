# PHASE 3 — WAVE 2E: RUNTIME HARDENING, ERROR UX & SIMPLE BUSINESS UI REPORT

**Dự án:** Hệ thống Quản lý Nhà hàng & Đặt bàn Trực tuyến Hương Việt RMS  
**Base Git HEAD:** `6a0d1aaf520f82e7ece20022e77027ae47aad694` (preserved untouched)  
**Test DB:** `restaurant_test_db` (PostgreSQL 16.15, port 5432, `REQUIRE_PERSISTENT_DB=true`)  
**Production DB:** `restaurant_db` (`STRICT READ-ONLY / ZERO WRITE`)

---

## 1. Tóm tắt nghiệm thu Wave 2E

| Mã DEF | Hạng mục | Trạng thái | Kiểm chứng |
| --- | --- | --- | --- |
| `DEF-OPS-04` | `uncaughtException` không tắt tiến trình an toàn; `poNumber` & `sessionNumber` sinh bằng `.count()` gây xung đột `P2002` khi chạy đồng thời | `FIXED_VERIFIED` | `OPS04-1` (3 PO đồng thời -> 3 `poNumber` duy nhất), `OPS04-2` (2 Stocktake Q1 & Q3 đồng thời -> 2 `sessionNumber` duy nhất), `OPS04-3` (`uncaughtException` gọi `shutdown` + `process.exit(1)`) |
| `DEF-FE-15` | 19 lệnh `alert()` trình duyệt chặn luồng tại 6 trang quản trị/vận hành, chuỗi LaTeX thô `$\rightarrow$` tại `CreatePurchaseOrderModal`, modal xếp chồng tại `InventoryPage` | `FIXED_VERIFIED` | Thay toàn bộ 19 `alert()` bằng inline error banner / toast không chặn luồng; sửa LaTeX thô thành `→`; sửa modal chồng; `client` build Exit 0 |
| `DEF-UI-01` | Dọn tối thiểu `backdrop-blur` và `font-serif` sót ở `HomePage.tsx` và `ReceptionPage.tsx` (giữ nguyên toàn bộ bố cục Simple Business UI đã nghiệm thu) | `FIXED_VERIFIED` *(phần tối giản an toàn; không thiết kế lại trang công khai đã nghiệm thu)* | `client` `tsc && vite build` Exit 0 |

---

## 2. Danh sách file đã chỉnh sửa / tạo mới trong Wave 2E

### Backend
- `server/src/server.ts` (`uncaughtException` gọi `shutdown('uncaughtException').finally(() => process.exit(1))`).
- `server/src/modules/inventory/purchase-order.service.ts` (`generatePONumberAtomic` dùng `pg_advisory_xact_lock(hashtext('seq:poNumber:YYYYMM'))` + `findFirst orderBy poNumber desc` trong `$transaction`).
- `server/src/modules/inventory/stocktake.service.ts` (`generateSessionNumberAtomic` dùng `pg_advisory_xact_lock(hashtext('seq:stocktake:YYYYMM'))` + `findFirst orderBy sessionNumber desc` trong `$transaction`).
- **Tạo mới:** `server/tests/wave2e_runtime_hardening.test.ts` (**3/3 PASS** với `REQUIRE_PERSISTENT_DB=true`).

### Frontend
- `client/src/pages/CustomerPortalPage.tsx`, `KitchenKDSPage.tsx`, `WaiterPage.tsx`, `SuperAdminDashboardPage.tsx`, `ShiftSchedulerPage.tsx`, `MenuManagementPage.tsx` (thay toàn bộ 19 lệnh `alert()` bằng inline error/notification).
- `client/src/pages/ReceptionPage.tsx` (bỏ `font-serif` & `backdrop-blur-xs` trên panel chi tiết bàn).
- *(Các mục `CreatePurchaseOrderModal.tsx` LaTeX thô, `InventoryPage.tsx` modal chồng và `HomePage.tsx` `backdrop-blur-md` đã được xử lý đồng bộ cùng Wave 2D.)*

---

## 3. Kết quả Red → Green

- **Baseline RED:** `wave2e_runtime_hardening.test.ts` — **2 failed | 1 passed (3)** (tái hiện P2002 trên cả `poNumber` và `sessionNumber`).
- **Post-Patch GREEN:** `wave2e_runtime_hardening.test.ts` — **3/3 PASS** (`REQUIRE_PERSISTENT_DB=true`).
- **Wave 2E Gate Decision:** **ACCEPTED — PROCEEDING TO FINAL CROSS-WAVE REGRESSION & CLOSURE**.

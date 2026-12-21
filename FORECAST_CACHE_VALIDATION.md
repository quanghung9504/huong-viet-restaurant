# HƯƠNG VIỆT RMS — WAVE 7: CACHE INVALIDATION & ISOLATION VALIDATION

**Phạm vi kiểm chứng:** `server/src/modules/forecasts/forecast.service.ts`  
**Database kiểm chứng:** `restaurant_test_db` (Vitest) & `restaurant_local_db` (Playwright E2E)

---

## 1. Thiết kế Cache & Cơ chế tự động làm mới (Auto-Invalidation)

- **Revenue Forecast Cache (`forecastCache`, TTL 60 giây):**
  - Khóa cache cô lập tuyệt đối: `REV|<branchId hoặc ALL>|<horizonDays>|<FORECAST_MODEL_VERSION>|<invoiceCount>|<totalRevFingerprint>|<latestInvoiceTimestamp>`.
  - Đã bổ sung `totalRevFingerprint` (tổng `finalAmount` làm tròn) trong Wave 7 để bảo đảm ngay cả khi một hóa đơn cũ được điều chỉnh số tiền tại chỗ (cùng `count` và `latestTs`), cache vẫn bị làm mới tức thì.
- **Ingredient Demand Forecast (`getIngredientDemandForecast`):**
  - **Không dùng cache in-memory** — luôn truy vấn song song trực tiếp `Ingredient`, `BranchInventory`, `InventoryMovement (EXPORT_RECIPE)`, và `PurchaseOrderItem` từ PostgreSQL, bảo đảm **0% khả năng trả về tồn kho/giá nhập cũ (zero stale inventory)**.

---

## 2. Bảng kết quả kiểm chứng từng kịch bản thay đổi dữ liệu

| Kịch bản thay đổi dữ liệu | Bằng chứng kiểm thử thực tế | Trạng thái |
|---|---|---|
| **Hóa đơn mới / Hoàn tiền (`REFUNDED`)** | `FC-E2E-09` (`restaurant_local_db`): đổi `inv-uat-q1-paid` sang `REFUNDED` → `totalPaidInvoices` lập tức giảm từ `22` xuống `21` ngay request kế tiếp. | **`PASS`** |
| **Thay đổi tồn kho (`BranchInventory`)** | `E1` (`restaurant_test_db`) & `FC-E2E-06` (`restaurant_local_db`): cập nhật `currentStock` từ `0.8` lên `15.8` → `recommendedOrderQty` lập tức về `0`. | **`PASS`** |
| **Thay đổi giá mua (`lastPurchasePrice`)** | `E1` (`restaurant_test_db`): cập nhật `lastPurchasePrice` từ `220.000` lên `250.000` → response phản ánh ngay `250.000`. | **`PASS`** |
| **Thay đổi `StockMovement` / `PurchaseOrder` / `Goods Receipt`** | `D1` (`restaurant_test_db`) & `FC-E2E-05` (`restaurant_local_db`): truy vấn trực tiếp không qua cache → phản ánh tức thì. | **`PASS`** |
| **Cô lập cache theo `branchId`, `horizon`, `modelVersion`** | `FC-E2E-02`: Q1 (`138.467.290 đ`) và Q3 (`96.103.995 đ`) hoàn toàn độc lập; không có rò rỉ chéo chi nhánh. | **`PASS`** |
| **Thay đổi Recipe/BOM (chưa phát sinh `EXPORT_RECIPE`)** | Tác động tiêu hao gián tiếp qua `EXPORT_RECIPE` khi bếp chế biến (không dùng bảng định mức tĩnh nếu chưa xuất kho). | **`PARTIALLY_VERIFIED`** |

# HƯƠNG VIỆT RMS — INVENTORY DEMAND & REPLENISHMENT VALIDATION

**Module:** `ForecastService.getIngredientDemandForecast` & `normalizeUnitQty`  
**Database kiểm chứng:** `restaurant_local_db` (UAT) & `restaurant_test_db` (Vitest)

---

## 1. Công thức & Kiểm soát nghiệp vụ tồn kho

- **Tốc độ tiêu hao thực tế (`avgDailyDemand`):** Tính trực tiếp từ `InventoryMovement` loại `EXPORT_RECIPE` trong 14 ngày gần nhất theo từng chi nhánh (`branchId`); chỉ fallback sang `minStockAlert * 2.5 / 7` (ghi rõ `source: 'MIN_STOCK_FALLBACK'`) khi chưa có lịch sử xuất bếp.
- **Tồn đang về từ Phiếu mua hàng (`incomingPoQty`):** Tổng hợp chính xác `(expectedQty - receivedQty)` của các `PurchaseOrder` ở trạng thái `APPROVED` và `PARTIALLY_RECEIVED` thuộc đúng `branchId`.
- **Công thức bổ sung hàng chuẩn:**
  - `safetyStock = max(minStockAlert, avgDailyDemand * 1.5)`
  - `reorderPoint = avgDailyDemand * leadTimeDays + safetyStock` (`leadTimeDays = 2` ngày)
  - `projectedStock = currentStock + incomingPoQty - forecastedConsumption`
  - `recommendedOrderQty = max(0, (forecastedConsumption + safetyStock) - (currentStock + incomingPoQty))`
  - `daysOfStockLeft = (currentStock + incomingPoQty) / avgDailyDemand`
- **Chuẩn hóa đơn vị (`normalizeUnitQty`):** Hỗ trợ quy đổi chính xác `g ↔ kg`, `ml ↔ l/lít`; **ném lỗi ngay** nếu cộng/đổi đơn vị không tương thích (`kg -> ml`). Đã kiểm chứng qua unit test (`Trường hợp 10`).
- **Chống giá giả:** Nếu `lastPurchasePrice`, `averageCost`, và `costPrice` đều không hợp lệ (`<= 0`), trả về `unitPrice: null`, `estimatedPurchaseCost: null` (hiển thị `N/A` trên giao diện và không cộng vào tổng chi phí dự trù).
- **Không tự tạo phiếu nhập:** Hệ thống chỉ xuất đề xuất; `INVENTORY_MANAGER` / `MANAGER` phải chủ động lập & duyệt PO theo quy trình Four-Eyes hiện có.

---

## 2. Kết quả đối chứng theo Chi nhánh (`restaurant_local_db`)

| Chi nhánh | Số nguyên liệu theo dõi | Tổng tồn đang về (`incomingPoQty`) | Nguyên liệu thiếu giá | Trạng thái |
|---|---:|---:|---:|---|
| `branch-001` (`HV-Q1`) | 8 | **11,0** (`5,0` từ `PO-UAT-Q1-APPROVED` + `6,0` từ `PO-UAT-Q1-PARTIAL`) | 0 | `PASS` |
| `branch-002` (`HV-Q3`) | 8 | **0,0** | 0 | `PASS` |

# HƯƠNG VIỆT RMS — WAVE 7: INVENTORY REPLENISHMENT E2E VALIDATION

**Suite kiểm chứng:** [forecast_wave7_validation.test.ts](file:///e:/Hệ thống quản lý nhà hàng và đặt bàn trực tuyến/server/tests/forecast_wave7_validation.test.ts) (`restaurant_test_db`) & [run_forecast_e2e.ts](file:///e:/Hệ thống quản lý nhà hàng và đặt bàn trực tuyến/server/scripts/run_forecast_e2e.ts) (`restaurant_local_db`)

---

## 1. Lỗi thực tế phát hiện & khắc phục tối thiểu trong Wave 7

1. **Lỗi cắt bớt danh mục nguyên liệu (`take: 50`):** Trong `getIngredientDemandForecast()`, câu truy vấn cũ dùng `take: 50` theo `Ingredient.currentStock` toàn cục khiến nguyên liệu có tồn chi nhánh thấp bị bỏ sót nếu danh mục vượt 50 mã. **Khắc phục:** Lọc đúng `branchInventories: { some: { branchId } }` và bỏ `take: 50` cắt cụt tùy tiện.
2. **Chuẩn hóa đơn vị khi cộng `incomingPoQty`:** Đã tích hợp `normalizeUnitQty(rem, poi.unit, targetUnit)` khi cộng tồn đang về từ nhiều PO có đơn vị khác nhau (`g` → `kg`, `ml` → `lít`), bỏ qua an toàn + ghi log cảnh báo nếu đơn vị không tương thích.

---

## 2. Kết quả kiểm chứng toàn bộ kịch bản Phần D

| Kịch bản kiểm thử | Kết quả thực tế | Trạng thái |
|---|---|---|
| `PO APPROVED` (`5 kg`) | Cộng đúng `+5.0 kg` (đúng 1 lần) | **`PASS`** |
| `PO PARTIALLY_RECEIVED` (`expected 10, received 4`) | Chỉ cộng phần chưa nhận `+6.0 kg` (không cộng `4 kg` đã nhập) | **`PASS`** |
| `PO COMPLETED` (`20 kg`) | Cộng `0 kg` (loại trừ hoàn toàn) | **`PASS`** |
| `PO CANCELLED` (`50 kg`) | Cộng `0 kg` (loại trừ hoàn toàn) | **`PASS`** |
| Nhiều PO cho 1 nguyên liệu + đổi đơn vị (`5kg + 6kg + 500g`) | Tổng `incomingPoQty = 11.5 kg` chính xác tuyệt đối | **`PASS`** |
| Công thức `projectedStock` & `recommendedOrderQty` | `4.0 + 11.5 - 14.0 = 1.5`; `safetyStock = 5.0`; `ROP = 9.0`; `rec = 3.5 kg`; `cost = 770.000 đ` | **`PASS`** |
| Thiếu giá mua (`costPrice=0, averageCost=0, lastPurchasePrice=null`) | Trả `unitPrice=null`, `estimatedPurchaseCost=null`; UI hiển thị **`Chưa có giá`** (`FC-E2E-07`) | **`PASS`** |
| Cô lập chi nhánh (PO `99 kg` ở Branch B) | Branch A thấy `11.5 kg`, Branch B thấy `99.0 kg` (không rò rỉ) | **`PASS`** |
| Không tự tạo phiếu nhập tự động | Forecast chỉ trả đề xuất, không ghi `PurchaseOrder` | **`PASS`** |

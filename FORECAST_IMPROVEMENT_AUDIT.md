# HƯƠNG VIỆT RMS — PHASE 0: READ-ONLY FORECAST ARCHITECTURE AUDIT

**Ngày kiểm toán:** 2026-12-04  
**Chế độ thực hiện:** READ-ONLY AUDIT (0 dòng code chỉnh sửa trong Phase 0)  
**Base Git HEAD:** `6a0d1aaf520f82e7ece20022e77027ae47aad694`  
**Database kiểm toán dữ liệu:** `restaurant_local_db` (xác minh vật lý qua `SELECT current_database()`)  
**Database Production (`restaurant_db`):** `numbackends = 0`, `tup_inserted = 0`, `tup_updated = 0`, `tup_deleted = 0` (**ZERO WRITE**)

---

## 1. Kiến trúc hiện tại & Luồng dữ liệu

```text
PostgreSQL (Invoice, ServiceSession, Ingredient, BranchInventory, InventoryMovement, PurchaseOrder)
  └──► server/src/modules/forecasts/forecast.service.ts (ForecastService)
        └──► server/src/modules/forecasts/forecast.controller.ts (ForecastController + resolveScopedBranchId)
              └──► server/src/modules/forecasts/forecast.routes.ts (authenticate + requirePermissions('forecasts.read'))
                    └──► client/src/services/api.ts (getRevenueForecast, getIngredientForecast)
                          └──► client/src/pages/AIForecastPage.tsx (Recharts ComposedChart + BarChart + Tables)
```

### API Endpoints hiện có
1. `GET /api/v1/forecasts/revenue?days=7|14|30&branchId=<id>` — Dự báo doanh thu, lượt khách, mùa vụ tuần.
2. `GET /api/v1/forecasts/ingredients?days=7|14|30&branchId=<id>` — Dự báo tiêu hao nguyên liệu & đề xuất nhập hàng.

---

## 2. Hiện trạng dữ liệu trên `restaurant_local_db` (Baseline)

| Chi nhánh | Hóa đơn `PAID` | Số ngày dương lịch (`Asia/Ho_Chi_Minh`) | Hóa đơn âm / bằng 0 | `EXPORT_RECIPE` (14 ngày) | PO đang chờ nhận (`APPROVED`/`PARTIALLY_RECEIVED`) | Nguyên liệu thiếu giá |
|---|---:|---:|---:|---:|---:|---:|
| `branch-001` (`HV-Q1`) | 22 (+1 `PENDING`) | 21 ngày | 0 / 0 | 7 bản ghi (`140.4000`) | 2 PO (`5.0` + `6.0` = `11.0` đơn vị chờ nhận) | 0 |
| `branch-002` (`HV-Q3`) | 21 | 21 ngày | 0 / 0 | 7 bản ghi (`96.9000`) | 0 | 0 |

---

## 3. Các lỗi & điểm yếu đã xác nhận (Confirmed Findings)

| Mã | Mức độ | Khu vực | Mô tả vấn đề xác nhận |
|---|---|---|---|
| `FC-01` | **CRITICAL** | `forecast.service.ts` | **Data Leakage trong Auto-Tuning:** `autoTuneHoltWinters()` gọi `winsorizeSeries(series)` trên toàn bộ chuỗi (bao gồm cả tập holdout) và dùng chính tập holdout đó để chọn `(α, β, γ)` rồi báo cáo sai số trên chính tập đó. |
| `FC-02` | **HIGH** | `forecast.service.ts` | **Thiếu so sánh đủ 4 mô hình & WAPE:** Chỉ so sánh 1 baseline (`7-Day SMA`), chưa có `Seasonal Naive (t-7)` và `Undamped Holt-Winters (φ=1.0)`; chưa tính `WAPE` và chưa tách báo cáo ngày doanh thu bằng 0. |
| `FC-03` | **HIGH** | `forecast.service.ts` | **Timezone & Missing Dates:** `toIsoDate()` dùng timezone cục bộ máy chủ thay vì cố định `Asia/Ho_Chi_Minh`; chưa phát hiện và phân biệt ngày thiếu dữ liệu (missing dates) vs ngày doanh thu 0; chưa xuất `dataQuality` summary theo chi nhánh. |
| `FC-04` | **HIGH** | `forecast.service.ts` & `AIForecastPage.tsx` | **Prediction Interval 90% chưa hiệu chỉnh:** Hiện dùng hệ số heuristic `1.28 * rmse` và ghi nhầm thành "Confidence Interval" thay vì hiệu chỉnh theo phân vị phần dư walk-forward (`PICP`, `MPIW`) và hiển thị đúng thuật ngữ **Prediction Interval (Khoảng dự báo 90%)**. |
| `FC-05` | **HIGH** | `forecast.service.ts` | **Thiếu tồn đang về (Incoming PO) & công thức Reorder chuẩn:** `getIngredientDemandForecast()` chưa cộng hàng đang đặt mua (`APPROVED`/`PARTIALLY_RECEIVED`), chưa tính đủ `leadTimeDays`, `safetyStock`, `reorderPoint`, `projectedStock`, và chưa trả `null` (`N/A`) khi thiếu giá nhập. |
| `FC-06` | **HIGH** | `forecast.routes.ts` & `forecast.controller.ts` | **RBAC & Validation chưa chặt:** (1) `INVENTORY_MANAGER` (không có quyền `reports.read`) vẫn gọi được `/forecasts/revenue`; (2) `?days` không hợp lệ bị fallback âm thầm thay vì trả `400`; (3) Nhân viên chi nhánh cố tình truyền `?branchId=<branch_khác>` bị bỏ qua thay vì từ chối `403`. |
| `FC-07` | **MEDIUM** | `forecast.service.ts` | **Thiếu cache cô lập theo chi nhánh:** Mỗi request chạy lại toàn bộ Grid Search + Backtesting gây tốn CPU khi nhiều Manager truy cập đồng thời. |

---

## 4. Vấn đề chưa đủ bằng chứng / Giới hạn dữ liệu

- Dữ liệu hiện tại trên `restaurant_local_db` là 21 ngày (3 chu kỳ tuần), đủ để chạy rolling walk-forward 2–3 cửa sổ và kiểm định cơ bản, nhưng **chưa đủ dữ liệu nhiều tháng/năm** để học hiệu ứng ngày lễ lớn (Tết, 30/4, 2/9) từ dữ liệu thật. Do đó hệ thống chỉ gắn cờ lịch lễ Việt Nam (Calendar Intelligence) ở mức cảnh báo tham khảo, **tuyệt đối không tự bịa hệ số doanh thu ngày lễ**.

---

## 5. Danh sách file dự kiến được phép sửa (Scope Control)

1. `server/src/modules/forecasts/forecast.service.ts`
2. `server/src/modules/forecasts/forecast.controller.ts`
3. `server/src/modules/forecasts/forecast.routes.ts`
4. `client/src/pages/AIForecastPage.tsx`
5. `client/src/services/api.ts`
6. `server/tests/forecast.test.ts` (mở rộng unit + integration + anti-leakage + RBAC tests)
7. Các file báo cáo Markdown theo Phase 10 (`FORECAST_*.md`)

**Cam kết không chạm:** Prisma schema, migrations, thanh toán, POS, KDS, đặt bàn, 8 roles trong `permissions.ts`, và Production `restaurant_db`.

# HƯƠNG VIỆT RMS — WAVE 7 TEST & REGRESSION REPORT

**Ngày thực thi:** 2026-12-04  
**Git HEAD (giữ nguyên tuyệt đối):** `6a0d1aaf520f82e7ece20022e77027ae47aad694`  
**Production DB (`restaurant_db`):** `numbackends = 0`, `tup_inserted = 0`, `tup_updated = 0`, `tup_deleted = 0` (**ZERO WRITE**)

---

## 1. Tổng hợp kết quả kiểm thử Wave 7

| Hạng mục kiểm thử | Database xác minh | Kết quả | Phân loại |
|---|---|---|---|
| Forecast Unit + Anti-Leakage + RBAC (`server/tests/forecast.test.ts`) | `restaurant_test_db` | **11 / 11 PASS** | **`PASS`** |
| Forecast Wave 7 PO/Unit/Price/Cache/RBAC (`server/tests/forecast_wave7_validation.test.ts`) | `restaurant_test_db` | **4 / 4 PASS** | **`PASS`** |
| Full Backend Regression (`npm test --workspace=server` — 35 file khác + 2 file Forecast) | `restaurant_test_db` | **37 / 37 files — 413 / 413 tests PASS** | **`PASS`** |
| Wave 7 Playwright E2E Forecast (`server/scripts/run_forecast_e2e.ts`) | `restaurant_local_db` | **10 / 10 PASS** (0 pageError, 0 HTTP 5xx) | **`PASS`** |
| Backend TypeScript Build (`npm run build --workspace=server`) | — | Exit 0 | **`PASS`** |
| Frontend Build (`npm run build --workspace=client`) | — | Exit 0 (2.457 modules) | **`PASS`** |

---

## 2. Chi tiết 10 kịch bản Playwright E2E Wave 7 (`restaurant_local_db`)

| ID | Kịch bản kiểm thử | Kết quả | Phân loại |
|---|---|---|---|
| `FC-E2E-01` | Chuyển đổi 7/14/30 ngày + Reload + UI 100% tiếng Việt (0 chuỗi `HW-DAMPED`/`RMSE`/`WAPE`) + `days=99` → `400` | `badDays=400, pageErr=0, 5xx=0` | **`PASS`** |
| `FC-E2E-02` | `SUPER_ADMIN` chuyển chi nhánh Q1 ↔ Q3 & đối khớp PostgreSQL | `q1Rev=138.467.290, q3Rev=96.103.995` | **`PASS`** |
| `FC-E2E-03` | `MANAGER Q1` & `MANAGER Q3` xem doanh thu đúng chi nhánh | `m1=200, m3=200` | **`PASS`** |
| `FC-E2E-04` | `INVENTORY_MANAGER Q1` chỉ thấy bảng `Đề xuất nhập hàng` (ẩn doanh thu) | `ingCount=8` | **`PASS`** |
| `FC-E2E-05` | PO `APPROVED` (`5kg`) & `PARTIALLY_RECEIVED` còn lại (`6kg`) tính đúng 1 lần | `ing008=5, ing007=6` | **`PASS`** |
| `FC-E2E-06` | Cập nhật tồn kho thực tế → tính lại ngay lập tức (không stale cache) | `stock=15.8, rec=0` | **`PASS`** |
| `FC-E2E-07` | Nguyên liệu thiếu giá hiển thị **`Chưa có giá`** (không bịa giá) | `foundLabel=true` | **`PASS`** |
| `FC-E2E-08` | Chặn truy cập chéo chi nhánh & chặn `INVENTORY_MANAGER` gọi API doanh thu | `crossMgr=403, invRev=403, crossInv=403` | **`PASS`** |
| `FC-E2E-09` | Hoàn tiền hóa đơn (`REFUNDED`) làm mới cache doanh thu tức thì | `beforePaid=22, afterRefundPaid=21` | **`PASS`** |
| `FC-E2E-10` | Chi nhánh mới không có hóa đơn trả `INSUFFICIENT_DATA` sạch sẽ (không 5xx) | `status=200, INSUFFICIENT_DATA` | **`PASS`** |

# HƯƠNG VIỆT RMS — FORECAST TEST & REGRESSION REPORT

**Ngày thực thi:** 2026-12-04  
**Base Git HEAD (giữ nguyên):** `6a0d1aaf520f82e7ece20022e77027ae47aad694`

---

## 1. Tổng hợp kết quả kiểm thử

| Bộ kiểm thử | Database sử dụng | Kết quả | Trạng thái |
|---|---|---|---|
| **Forecast Unit + Anti-Leakage + RBAC + API Integration** (`server/tests/forecast.test.ts`) | `restaurant_test_db` | **11 / 11 PASS** (0 fail) | **`PASS`** |
| **Full Backend Regression Suite** (`npm test --workspace=server`) | `restaurant_test_db` | **36 / 36 files — 409 / 409 tests PASS** (0 fail, 0 skip) | **`PASS`** |
| **Playwright E2E Forecast Suite** (`server/scripts/run_forecast_e2e.ts`) | `restaurant_local_db` (Live `:5173` + `:5000`) | **5 / 5 PASS** (0 pageError, 0 HTTP 5xx) | **`PASS`** |
| **Server TypeScript Build** (`npm run build --workspace=server`) | — | Exit 0 | **`PASS`** |
| **Client TypeScript + Vite Build** (`npm run build --workspace=client`) | — | Exit 0 (2.457 modules) | **`PASS`** |

---

## 2. Chi tiết 5 kịch bản Playwright E2E trên Localhost (`restaurant_local_db`)

| Mã | Kịch bản kiểm thử | Kết quả xác minh | Trạng thái |
|---|---|---|---|
| `FC-E2E-01` | `SUPER_ADMIN`: Toàn hệ thống + Q1/Q3 + chuyển `7/14/30 ngày` + reload + `days=99` → `400` | `q1=200`, `q3=200`, `badDays=400`, `pageErr=0`, `5xx=0` | **`PASS`** |
| `FC-E2E-02` | `MANAGER Q1`: Xem dự báo Q1 (`200`) & bị chặn chéo Q3 (`403`) | `own=200`, `crossQ3=403`, `pageErr=0`, `5xx=0` | **`PASS`** |
| `FC-E2E-03` | `MANAGER Q3`: Xem dự báo Q3 (`200`) & bị chặn chéo Q1 (`403`) | `own=200`, `crossQ1=403`, `pageErr=0`, `5xx=0` | **`PASS`** |
| `FC-E2E-04` | `INVENTORY_MANAGER Q1`: Chỉ thấy UI đề xuất nguyên liệu Q1, API doanh thu `403`, chéo Q3 `403` | `revApi=403`, `ownIng=200`, `crossIng=403`, `pageErr=0`, `5xx=0` | **`PASS`** |
| `FC-E2E-05` | `INVENTORY_MANAGER Q3`: Chỉ thấy UI đề xuất nguyên liệu Q3, API doanh thu `403`, chéo Q1 `403` | `revApi=403`, `ownIng=200`, `crossIng=403`, `pageErr=0`, `5xx=0` | **`PASS`** |

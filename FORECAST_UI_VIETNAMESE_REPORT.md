# HƯƠNG VIỆT RMS — BÁO CÁO VIỆT HÓA & TỐI GIẢN GIAO DIỆN DỰ BÁO

**Phạm vi:** Module Forecast Frontend (Simple Business UI — không đổi thuật toán Backend, không đổi API contract, không đổi Prisma schema, không đổi RBAC).

---

## 1. Danh sách file đã sửa

1. [AIForecastPage.tsx](file:///e:/Hệ thống quản lý nhà hàng và đặt bàn trực tuyến/client/src/pages/AIForecastPage.tsx) — Việt hóa toàn bộ nhãn, tiêu đề, KPI, biểu đồ, bảng dữ liệu, trạng thái tải/lỗi/trống; gỡ toàn bộ ghi chú và thuật ngữ kỹ thuật.
2. [navigationConfig.ts](file:///e:/Hệ thống quản lý nhà hàng và đặt bàn trực tuyến/client/src/config/navigationConfig.ts) — Chuẩn hóa menu điều hướng sang **`Dự báo`** và **`Dự báo nguyên liệu`** (bỏ tiền tố `AI` và badge `AI`).
3. [Navbar.tsx](file:///e:/Hệ thống quản lý nhà hàng và đặt bàn trực tuyến/client/src/components/Navbar.tsx) — Đổi `AI Dự Báo`, `AI Dự Báo Tồn Kho`, `AI Dự Báo Doanh Thu` sang **`Dự báo`**, **`Dự báo nguyên liệu`**, **`Dự báo doanh thu`**.
4. [run_forecast_e2e.ts](file:///e:/Hệ thống quản lý nhà hàng và đặt bàn trực tuyến/server/scripts/run_forecast_e2e.ts) — Cập nhật kiểm chứng Playwright xác nhận không còn chuỗi kỹ thuật (`HW-DAMPED`, `RMSE`, `WAPE`) trên màn hình.

---

## 2. Các nội dung đã Việt hóa & Chuẩn hóa

| Trước khi sửa | Sau khi sửa (Tiếng Việt chuẩn) |
|---|---|
| `AI Dự báo doanh thu & kho` / `Dự báo AI toàn hệ thống` | `Dự báo` |
| `Dự báo nhu cầu` / `AI Dự Báo Tồn Kho` | `Dự báo nguyên liệu` |
| `7 ngày tới` / `14 ngày tới` / `30 ngày tới` | `7 ngày` / `14 ngày` / `30 ngày` |
| `Tính toán lại` / `Đang tính lại...` | `Cập nhật` / `Đang tải...` |
| `Doanh thu dự báo (7 ngày)` + mô tả so sánh | `Doanh thu dự báo` (Tổng + `% tăng trưởng`) |
| `Lượt khách & Chi tiêu TB` + `(chuỗi lượt khách thực tế)` | `Khách dự kiến` (Tổng khách + `Chi tiêu TB`) |
| `Ngày cao điểm dự kiến` | `Ngày cao điểm` |
| `Kiểm định mô hình (11 cửa sổ) · WAPE · RMSE · MAE · PICP` | `Độ chính xác` (Chỉ số + `Cải thiện: +...%`) |
| `Khoảng dự báo 90% (PI)` / `Cận trên PI 90%` / `Cận dưới PI 90%` | `Khoảng dự báo` / `Khoảng dự báo (cao)` / `Khoảng dự báo (thấp)` |
| `Mùa vụ theo thứ (T2 – CN)` | `Xu hướng theo thứ` |
| `Chi tiết dự báo từng ngày` | `Bảng dự báo` (5 cột: `Ngày`, `Thứ`, `Doanh thu`, `Khách`, `Mức dự báo`) |
| `Đề xuất nhập nguyên liệu (7 ngày) — Chỉ đề xuất...` | `Đề xuất nhập hàng` (6 cột: `Nguyên liệu`, `Tồn kho`, `Tiêu hao`, `Số ngày còn`, `SL cần nhập`, `Chi phí`) |
| `N/A` (khi thiếu giá mua) | `Chưa có giá` |
| `Không thể tải dữ liệu dự báo` | `Có lỗi xảy ra` / `Không có quyền truy cập` / `Thử lại` |

---

## 3. Các ghi chú & thành phần kỹ thuật đã loại bỏ khỏi giao diện

- Gỡ badge phiên bản kỹ thuật (`HW-DAMPED-V2.0 · 21 ngày`) khỏi thanh tiêu đề.
- Gỡ dải thông số kỹ thuật Data Quality (`Asia/Ho_Chi_Minh`, `PAID`, `MPIW 90%`).
- Gỡ khung khuyến nghị dài và bảng so sánh 4 mô hình (`SMA`, `Seasonal Naive`, `HW Undamped`, `MAE`, `RMSE`, `WAPE`, `MAPE`, `α/β/γ/φ`) khỏi giao diện vận hành (toàn bộ dữ liệu kiểm định vẫn được bảo toàn nguyên vẹn ở Backend API và bộ báo cáo `FORECAST_BACKTESTING_REPORT.md`).
- Gỡ các cột kỹ thuật thừa (`LT / Safety / ROP`, `Đang về (PO)`, `Lịch sử xuất kho / Định mức tối thiểu`, `Chỉ đề xuất, cần thủ kho xác nhận`) trên bảng nguyên liệu, chỉ giữ 6 cột trực tiếp phục vụ thao tác.

---

## 4. Các chức năng được giữ nguyên 100%

- Toàn bộ thuật toán Backend `HW-DAMPED-V2.0`, walk-forward backtesting không data leakage, hiệu chỉnh Prediction Interval 90%, tính tồn đang về PO & công thức Reorder.
- Bộ lọc `7 / 14 / 30 ngày`, chọn chi nhánh cho `SUPER_ADMIN`, nút `Cập nhật`.
- Phân quyền RBAC chặt chẽ: `SUPER_ADMIN` xem toàn hệ thống + lọc Q1/Q3; `MANAGER` chỉ xem chi nhánh mình; `INVENTORY_MANAGER` chỉ thấy màn hình `Dự báo nguyên liệu` & `Đề xuất nhập hàng` (không thấy doanh thu, API `/forecasts/revenue` trả `403`).
- Simple Business UI (`#F7F7F7`, `#FFFFFF`, `#E5E5E5`, `#292929`, `#8F2635`, không gradient, không glassmorphism).

---

## 5. Kết quả kiểm thử

- **Frontend Build (`tsc && vite build`):** `PASS` (Exit 0).
- **Playwright E2E (`run_forecast_e2e.ts`):** **5 / 5 PASS** (`SUPER_ADMIN`, `MANAGER Q1`, `MANAGER Q3`, `INVENTORY_MANAGER Q1`, `INVENTORY_MANAGER Q3`, xác nhận chuyển `7/14/30 ngày`, reload, không còn `HW-DAMPED`/`RMSE`/`WAPE`, 0 lỗi console, 0 HTTP 5xx).
- **Nội dung không Việt hóa:** Tên đơn vị đo lường quốc tế (`kg`, `g`, `ml`, `lít`) và đơn vị tiền tệ (`đ`) giữ theo chuẩn hiển thị Việt Nam hiện hành của hệ thống.

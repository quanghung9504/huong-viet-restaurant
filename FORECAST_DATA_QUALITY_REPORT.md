# HƯƠNG VIỆT RMS — FORECAST DATA QUALITY REPORT

**Database kiểm toán:** `restaurant_local_db` (`Asia/Ho_Chi_Minh`)  
**Production Database (`restaurant_db`):** `STRICT READ-ONLY / ZERO WRITE`

---

## 1. Quy chuẩn làm sạch & Chuẩn hóa nguồn dữ liệu doanh thu

- **Trạng thái hợp lệ:** Chỉ tổng hợp hóa đơn `Invoice.status = 'PAID'`; loại trừ hoàn toàn `PENDING`, `CANCELLED`, `REFUNDED`.
- **Timezone:** Mọi mốc thời gian hóa đơn (`COALESCE(paidAt, createdAt)`) đều chuẩn hóa về ngày dương lịch `Asia/Ho_Chi_Minh` (`Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' })`), không phụ thuộc timezone của OS server hay trình duyệt.
- **Chống doanh thu âm:** Mọi bản ghi có `finalAmount < 0` hoặc `NaN` bị loại trừ và ghi nhận rõ trong `dataQuality.excludedNegativeInvoicesCount`.
- **Phân biệt ngày thiếu dữ liệu (Missing Dates) vs ngày doanh thu 0:** Các ngày không có bản ghi nằm giữa khoảng lịch sử được liệt kê trong `dataQuality.missingDates` (không âm thầm gán bằng 0 để làm méo MAPE), trong khi ngày doanh thu bằng 0 thật được báo cáo riêng trong `zeroRevenueDaysCount`.
- **Nghi vấn ngoại lai (Suspected Outliers):** Được gắn cờ `isSuspectedOutlier` và liệt kê trong `dataQuality.suspectedOutliers` — **không tự động xóa dữ liệu gốc**.

---

## 2. Data Quality Summary theo Chi nhánh (`restaurant_local_db`)

| Chỉ số chất lượng | Chi nhánh Quận 1 (`branch-001` / `HV-Q1`) | Chi nhánh Quận 3 (`branch-002` / `HV-Q3`) | Trạng thái |
|---|---:|---:|---|
| Hóa đơn `PAID` hợp lệ | 22 | 21 | `PASS` |
| Hóa đơn loại trừ (`PENDING` / `REFUNDED` / `CANCELLED`) | 1 (`PENDING`) | 0 | `PASS` |
| Hóa đơn âm (`finalAmount < 0`) | 0 | 0 | `PASS` |
| Số ngày hoạt động liên tục (`Asia/Ho_Chi_Minh`) | 21 | 21 | `PASS` |
| Ngày thiếu dữ liệu (`missingDatesCount`) | 0 | 0 | `PASS` |
| Ngày doanh thu bằng 0 (`zeroRevenueDaysCount`) | 0 | 0 | `PASS` |
| Nghi vấn ngoại lai (`suspectedOutliersCount`) | 0 | 0 | `PASS` |
| Trộn lẫn dữ liệu chi nhánh | Không (tách cứng theo `session.branchId`) | Không | `PASS` |

---

## 3. Hạn chế dữ liệu đã ghi nhận

- Tập 21 ngày trên `restaurant_local_db` là dữ liệu UAT chuẩn hóa (`LOCAL_UAT_SEED_V1`), chưa có chu kỳ nhiều năm để huấn luyện hệ số ngày lễ lớn (Tết Nguyên Đán, 30/4, 2/9). Hệ thống chỉ gắn cờ thông tin ngày lễ dương lịch (`holidayName`) trên bảng dự báo, **không tự bịa hệ số tăng doanh thu ngày lễ**.

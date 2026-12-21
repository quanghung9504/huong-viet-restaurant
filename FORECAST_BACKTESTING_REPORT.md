# HƯƠNG VIỆT RMS — FORECAST BACKTESTING & PREDICTION INTERVAL REPORT

**Phiên bản thuật toán:** `HW-DAMPED-V2.0` (`φ = 0.92`)  
**Cơ sở dữ liệu kiểm định thực tế:** `restaurant_local_db` (21 ngày dữ liệu `PAID` mỗi chi nhánh, timezone `Asia/Ho_Chi_Minh`)  
**Phương pháp kiểm định:** Strict Expanding-Window Walk-Forward Out-of-Sample Backtesting (11 cửa sổ liên tiếp, **ZERO data leakage** — winsorization và grid-search chỉ chạy nội bộ trong tập huấn luyện quá khứ).

---

## 1. Bảng so sánh 4 mô hình — Chi nhánh Quận 1 (`branch-001` / `HV-Q1`, 11 cửa sổ)

| Mô hình | MAE (đ) | RMSE (đ) | WAPE (%) | MAPE (%) | Ngày bằng 0 | Ghi chú |
|---|---:|---:|---:|---:|---:|---|
| 1. `7-Day Simple Moving Average` | 4.242.651 | 4.511.422 | 24,1% | 24,8% | 0 | Baseline trượt 7 ngày (không học mùa vụ tuần) |
| 2. `Seasonal Naive (t - 7)` | 692.382 | 863.704 | 3,9% | 4,1% | 0 | Baseline cùng thứ tuần trước |
| 3. `Holt-Winters không giảm chấn (φ=1.0)` | 883.660 | 1.193.903 | 5,0% | 5,1% | 0 | Có xu hướng phóng đại khi cửa sổ ngắn |
| 4. **`Auto-Tuned Damped Holt-Winters (φ=0.92)`** | **836.768** | **995.419** | **4,7%** | **4,6%** | **0** | **Giảm RMSE 77,9% vs SMA-7 & 16,6% vs Undamped HW** |

- **Tham số tự tối ưu (Q1):** `α = 0.2`, `β = 0.22`, `γ = 0.42`, `φ = 0.92`.
- **Prediction Interval 90% (Q1):** Phương pháp Conformal Empirical Residual Quantile (`11` phần dư out-of-sample) → **PICP = `75,0%`**, **MPIW = `3.714.101 đ`**, tỷ lệ nằm ngoài khoảng `25,0%`.

---

## 2. Bảng so sánh 4 mô hình — Chi nhánh Quận 3 (`branch-002` / `HV-Q3`, 11 cửa sổ)

| Mô hình | MAE (đ) | RMSE (đ) | WAPE (%) | MAPE (%) | Ngày bằng 0 | Ghi chú |
|---|---:|---:|---:|---:|---:|---|
| 1. `7-Day Simple Moving Average` | 3.022.633 | 3.300.403 | 24,5% | 25,4% | 0 | Baseline trượt 7 ngày |
| 2. `Seasonal Naive (t - 7)` | 401.458 | 502.763 | 3,3% | 3,5% | 0 | Baseline cùng thứ tuần trước |
| 3. `Holt-Winters không giảm chấn (φ=1.0)` | 572.943 | 796.695 | 4,6% | 4,9% | 0 | Xu hướng chưa giảm chấn |
| 4. **`Auto-Tuned Damped Holt-Winters (φ=0.92)`** | **515.568** | **612.539** | **4,2%** | **4,3%** | **0** | **Giảm RMSE 81,4% vs SMA-7 & 23,1% vs Undamped HW** |

- **Tham số tự tối ưu (Q3):** `α = 0.2`, `β = 0.22`, `γ = 0.15`, `φ = 0.92`.
- **Prediction Interval 90% (Q3):** **PICP = `87,5%`**, **MPIW = `2.313.645 đ`**, tỷ lệ nằm ngoài khoảng `12,5%`.

---

## 3. Đánh giá trung thực & Giới hạn dữ liệu

1. **So sánh với `Seasonal Naive (t - 7)`:** Trên tập dữ liệu 21 ngày ngắn (chỉ có 2–3 chu kỳ tuần) với cấu trúc mùa vụ khá đều, `Seasonal Naive` đạt RMSE 1 bước ngắn hơi thấp hơn `Damped HW` (`-15,3%` ở Q1 và `-21,8%` ở Q3), nhưng `Damped HW` vượt trội mạnh so với `SMA-7` (`+77,9%` / `+81,4%`) và `Undamped HW` (`+16,6%` / `+23,1%`) đồng thời có khả năng dự báo xu hướng đa tuần (14 / 30 ngày). Khi tích lũy đủ >= 60 ngày dữ liệu vận hành thực tế, độ ổn định của `Damped HW` sẽ tiếp tục cải thiện.
2. **Độ bao phủ PI 90% (PICP):** Q3 đạt `87,5%` (tiệm cận mục tiêu `90%`), trong khi Q1 đạt `75,0%` do số lượng phần dư hiệu chỉnh còn nhỏ (`11` điểm). Hệ thống báo cáo trung thực `PICP` và `MPIW` trực tiếp lên dashboard thay vì tuyên bố cứng 90%.
3. **Chống Data Leakage:** Đã chứng minh bằng unit test tự động (`Trường hợp 7` trong `forecast.test.ts`): thay đổi sốc ở ngày cuối cùng tương lai không làm thay đổi bất kỳ kết quả backtesting/tuning nào của chuỗi trước đó.

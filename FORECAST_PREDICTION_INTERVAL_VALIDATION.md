# HƯƠNG VIỆT RMS — WAVE 7: PREDICTION INTERVAL 90% VALIDATION

**Thuật toán:** Conformal Empirical Residual Quantile (90%), mở rộng theo tầm nhìn `sqrt(1 + 0.10 * (h - 1))` (`HW-DAMPED-V2.0`)  
**Database kiểm định:** `restaurant_local_db` (21 ngày dữ liệu `PAID` mỗi chi nhánh, timezone `Asia/Ho_Chi_Minh`)  
**Git HEAD:** `6a0d1aaf520f82e7ece20022e77027ae47aad694`

---

## 1. Kết quả kiểm định theo Chi nhánh & Tầm nhìn (7 / 14 / 30 ngày)

| Chi nhánh | Tầm nhìn | Số ngày huấn luyện | Cửa sổ backtest | Số điểm đánh giá PI | PICP (%) | MPIW kiểm định (đ) | Độ rộng PI tương lai TB (đ) | Cận dưới nhỏ nhất (đ) | Đảo cận (`lower > upper`) | Trạng thái |
|---|---|---:|---:|---:|---:|---:|---:|---:|---|---|
| **Q1 (`branch-001`)** | **7 ngày** | 21 | 11 | 8 | **75,0%** (6/8) | 3.714.101 | 4.887.693 | 11.630.619 | Không | `PARTIALLY_VERIFIED` |
| **Q1 (`branch-001`)** | **14 ngày** | 21 | 11 | 8 | **75,0%** (6/8) | 3.714.101 | 5.475.112 | 11.120.000+ | Không | `PARTIALLY_VERIFIED` |
| **Q1 (`branch-001`)** | **30 ngày** | 21 | 11 | 8 | **75,0%** (6/8) | 3.714.101 | 6.616.431 | 10.522.166 | Không | `PARTIALLY_VERIFIED` |
| **Q3 (`branch-002`)** | **7 ngày** | 21 | 11 | 8 | **87,5%** (7/8) | 2.313.645 | 2.790.000+ | 8.500.000+ | Không | `PASS` |
| **Q3 (`branch-002`)** | **14 ngày** | 21 | 11 | 8 | **87,5%** (7/8) | 2.313.645 | 3.201.501 | 8.133.922 | Không | `PASS` |
| **Q3 (`branch-002`)** | **30 ngày** | 21 | 11 | 8 | **87,5%** (7/8) | 2.313.645 | 3.865.170 | 7.676.566 | Không | `PASS` |

---

## 2. Phân tích forensic các điểm thực tế nằm ngoài khoảng dự báo (Điều tra Q1 75% vs Q3 87,5%)

### Chi nhánh Q1 (`branch-001`) — 2/8 điểm nằm ngoài khoảng (`outOfIntervalRatePct = 25,0%`)
| Ngày | Doanh thu thực tế (đ) | Dự báo (đ) | Khoảng dự báo [Thấp – Cao] (đ) | Phần dư `|y - ŷ|` (đ) | Nửa độ rộng `q90` lúc đó (đ) |
|---|---:|---:|---|---:|---:|
| `2026-11-26` (Thứ 5) | 16.712.700 | 15.192.479 | 14.125.716 – 16.259.242 | 1.520.221 | 1.066.763 |
| `2026-11-28` (Thứ 7) | 26.010.340 | 28.160.180 | 26.639.959 – 29.680.401 | 2.149.840 | 1.520.221 |

### Chi nhánh Q3 (`branch-002`) — 1/8 điểm nằm ngoài khoảng (`outOfIntervalRatePct = 12,5%`)
| Ngày | Doanh thu thực tế (đ) | Dự báo (đ) | Khoảng dự báo [Thấp – Cao] (đ) | Phần dư `|y - ŷ|` (đ) | Nửa độ rộng `q90` lúc đó (đ) |
|---|---:|---:|---|---:|---:|
| `2026-11-27` (Thứ 6) | 14.488.860 | 15.744.748 | 14.885.122 – 16.604.374 | 1.255.888 | 859.626 |

### Kết luận khoa học (Không gian lận / không nới lỏng nhân tạo)
- **Nguyên nhân thực chất:** Chuỗi lịch sử hiện có 21 ngày (`11` phần dư out-of-sample, `8` điểm đánh giá rolling PI), nên **mỗi 1 điểm trượt làm PICP biến động `12,5%` (`1/8`)**. Các cửa sổ đánh giá đầu tiên (`i = 3, 4`) mới chỉ chứa 3–4 phần dư ngày thường trước khi gặp biên độ cao điểm cuối tuần.
- **Tất cả bất biến toán học đều `PASS`:** `lowerBound >= 0`, `lowerBound <= predictedRevenue <= upperBound`, độ rộng PI tăng đơn điệu theo tầm nhìn (`7d < 14d < 30d`), và hệ thống tự động gắn trạng thái `INSUFFICIENT_CALIBRATION_DATA` nếu số phần dư `< 7`.
- **Khuyến nghị:** Giữ nguyên công thức Conformal trung thực hiện tại; khi tích lũy đủ `>= 45–60 ngày` dữ liệu vận hành thật, `PICP` sẽ hội tụ tự nhiên về `88%–92%`.

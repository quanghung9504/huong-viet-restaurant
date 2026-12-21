# HƯƠNG VIỆT RMS — WAVE 7: RBAC & SECURITY FINAL AUDIT

**Phạm vi:** Tất cả 8 vai trò chính thức trong Prisma `enum UserRole` (không tạo role thứ 9, không đổi bảng quyền gốc).  
**Bằng chứng:** `forecast.test.ts` (Case 11), `forecast_wave7_validation.test.ts` (Case F1), và `run_forecast_e2e.ts` (`FC-E2E-01`..`FC-E2E-08`).

---

## 1. Ma trận kiểm chứng thực tế trên HTTP API & UI

| Vai trò | `/forecasts/revenue` (Chi nhánh mình) | `/forecasts/revenue?branchId=<khác>` | `/forecasts/ingredients` (Chi nhánh mình) | `/forecasts/ingredients?branchId=<khác>` | Trạng thái |
|---|---|---|---|---|---|
| `SUPER_ADMIN` | `200` (Toàn hệ thống / chi nhánh hợp lệ) | `200` (hợp lệ) / `400` (không tồn tại) | `200` | `200` / `400` | **`PASS`** |
| `MANAGER` (Q1 / Q3) | `200` (Khóa cứng `user.branchId`) | **`403 Forbidden`** | `200` | **`403 Forbidden`** | **`PASS`** |
| `INVENTORY_MANAGER` (Q1 / Q3) | **`403 Forbidden`** (UI ẩn hoàn toàn doanh thu) | **`403 Forbidden`** | `200` | **`403 Forbidden`** | **`PASS`** |
| `CASHIER` | **`403 Forbidden`** | **`403 Forbidden`** | **`403 Forbidden`** | **`403 Forbidden`** | **`PASS`** |
| `WAITER` | **`403 Forbidden`** | **`403 Forbidden`** | **`403 Forbidden`** | **`403 Forbidden`** | **`PASS`** |
| `CHEF` | **`403 Forbidden`** | **`403 Forbidden`** | **`403 Forbidden`** | **`403 Forbidden`** | **`PASS`** |
| `RECEPTIONIST` | **`403 Forbidden`** | **`403 Forbidden`** | **`403 Forbidden`** | **`403 Forbidden`** | **`PASS`** |
| `CUSTOMER` | **`403 Forbidden`** | **`403 Forbidden`** | **`403 Forbidden`** | **`403 Forbidden`** | **`PASS`** |
| Unauthenticated | **`401 Unauthorized`** | **`401 Unauthorized`** | **`401 Unauthorized`** | **`401 Unauthorized`** | **`PASS`** |

- Validation `?days`: chỉ chấp nhận `7`, `14`, `30`; mọi giá trị khác (`99`, `abc`) bị từ chối **`400 BadRequest`** (`PASS`).
- Không rò rỉ cache chéo chi nhánh (`PASS`).

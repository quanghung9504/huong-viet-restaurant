# HƯƠNG VIỆT RMS — BÁO CÁO NẠP DỮ LIỆU LOCAL UAT (`LOCAL_UAT_SEED_V1`)

**Script nguồn:** [seed_local_uat.ts](file:///e:/Hệ thống quản lý nhà hàng và đặt bàn trực tuyến/server/prisma/seed_local_uat.ts)  
**Lệnh thực thi:** `npm run db:seed:local` / `npm run db:reset:local`  
**Cơ sở dữ liệu mục tiêu:** `restaurant_local_db` (đã xác minh vật lý bằng `SELECT current_database(), current_user, inet_server_port()`)

---

## 1. Kết quả kiểm chứng Idempotency (Chạy 2 lần liên tiếp)

Cả hai lần chạy liên tiếp `npm run db:seed:local` đều hoàn tất với **Exit Code 0** và trả về số lượng bản ghi **trùng khớp 100% (0 bản ghi trùng lặp)**:

| Thực thể (Table) | Run 1 | Run 2 | Sai lệch | Ghi chú nghiệp vụ |
|---|---:|---:|---:|---|
| `Branch` | 2 | 2 | 0 | `HV-Q1` (Quận 1), `HV-Q3` (Quận 3) |
| `User` | 15 | 15 | 0 | Đủ 8 vai trò chính thức cho cả Q1 & Q3 + 2 Customer |
| `Area` | 5 | 5 | 0 | Sảnh Trệt, Sân Vườn, VIP Q1 + Sảnh Chính, VIP Q3 |
| `RestaurantTable` | 15 | 15 | 0 | 10 bàn Q1 + 5 bàn Q3 đủ trạng thái `AVAILABLE`, `OCCUPIED`, `RESERVED`, `CLEANING` |
| `MenuCategory` | 5 | 5 | 0 | Khai vị, Món chính, Lẩu & Nướng, Tráng miệng, Đồ uống |
| `MenuItem` | 12 | 12 | 0 | 8 món có BOM, 3 món không BOM, 1 món `OUT_OF_STOCK` (`MNU-012`) |
| `Ingredient` | 8 | 8 | 0 | 7 nguyên liệu đủ tồn + 1 nguyên liệu tồn thấp (`ING-008`: Nấm hương rừng 0.8kg Q1) |
| `BranchInventory` | 16 | 16 | 0 | 8 nguyên liệu × 2 chi nhánh (`HV-Q1`, `HV-Q3`), có `averageCost` MAC |
| `RecipeItem` (BOM) | 12 | 12 | 0 | Định lượng chuẩn `Decimal(14,4)` |
| `InventoryMovement` | 16 | 16 | 0 | Số dư đầu kỳ `OPENING_BALANCE` idempotent theo `(referenceType, referenceId, ingredientId)` |
| `Voucher` | 3 | 3 | 0 | `HUONGVIET20` (active), `WELCOME50K` (active), `EXHAUSTED100` (hết lượt `10/10`) |
| `Reservation` | 6 | 6 | 0 | Đủ `PENDING`, `CONFIRMED`, `CHECKED_IN`, `CANCELLED`, khung giờ gần trùng, và đặt bàn Q3 |
| `ServiceSession` | 5 | 5 | 0 | Active mixed KDS (`B02`), Ready-to-pay (`SV-02`), Paid (`B01`), Failed-pay (`B04`), Q3 Active (`Q3-B02`) |
| `Order` | 5 | 5 | 0 | Khớp 5 phiên phục vụ |
| `OrderItem` | 10 | 10 | 0 | Đủ trạng thái `PENDING`, `COOKING`, `READY`, `SERVED`, `CANCELLED` |
| `Invoice` | 2 | 2 | 0 | 1 `PAID` (`INV-UAT-Q1-PAID`, refundable) + 1 `PENDING` (`INV-UAT-Q1-PENDING`) |
| `Payment` | 2 | 2 | 0 | 1 `SUCCESS` (`TXN-UAT-Q1-PAID`) + 1 `FAILED` (`TXN-UAT-Q1-FAILED`, kiểm tra chặn hồi sinh C-2) |
| `PurchaseOrder` | 5 | 5 | 0 | `DRAFT`, `SUBMITTED`, `APPROVED`, `PARTIALLY_RECEIVED` (Q1) + `SUBMITTED` (Q3) |
| `StocktakeSession` | 3 | 3 | 0 | Q1 `FINALIZED` (lịch sử), Q1 `COUNTING` (active), Q3 `SUBMITTED` (active) — tuân thủ partial unique index |
| `Shift` | 2 | 2 | 0 | Ca Sáng & Ca Tối Q1 |
| `ForecastRecord` | 5 | 5 | 0 | Dự báo doanh thu 5 ngày tới (`HOLT_WINTERS`) |

---

## 2. Cơ chế bảo vệ chống ghi nhầm Database

1. `seed_local_uat.ts` chỉ nạp `server/.env.local` và kiểm tra URL phải kết thúc bằng `/restaurant_local_db`.
2. Trước khi thực hiện bất kỳ thao tác ghi nào, script chạy truy vấn SQL vật lý `SELECT current_database(), current_user, inet_server_port()` và hủy tiến trình ngay nếu kết quả không phải `restaurant_local_db`.
3. `reset_local_db.ts` áp dụng cùng lớp bảo vệ vật lý kép trước khi `TRUNCATE ... CASCADE` 34 bảng nghiệp vụ (giữ nguyên `_prisma_migrations`) và gọi lại `seed_local_uat.ts`.

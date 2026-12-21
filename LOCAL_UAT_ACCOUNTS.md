# HƯƠNG VIỆT RMS — DANH SÁCH TÀI KHOẢN KIỂM THỬ LOCAL UAT

> [!IMPORTANT]
> Toàn bộ tài khoản dưới đây **CHỈ tồn tại trong database kiểm thử nội bộ `restaurant_local_db`** (`LOCAL_UAT_SEED_V1`). Tuyệt đối không sử dụng mật khẩu mẫu này trên môi trường Staging/Production.

- **Mật khẩu mặc định cho tất cả tài khoản Local UAT:** `HuongViet@2026`
- **Trang đăng nhập:** `http://localhost:5173/login`
- **Số vai trò chính thức:** **Đúng 8 vai trò** khớp 100% với Prisma `enum UserRole` (`SUPER_ADMIN`, `MANAGER`, `RECEPTIONIST`, `WAITER`, `CHEF`, `CASHIER`, `INVENTORY_MANAGER`, `CUSTOMER`). Không tồn tại vai trò thứ 9 (`INVENTORY_STAFF` đã được loại bỏ khỏi toàn bộ codebase).

---

## 1. Bảng tài khoản theo 8 vai trò & 2 chi nhánh (`HV-Q1` & `HV-Q3`)

| # | Vai trò (`UserRole`) | Chi nhánh | Email đăng nhập | Mật khẩu | Trang đích mặc định | Route bị chặn (403) |
|---|---|---|---|---|---|---|
| 1 | `SUPER_ADMIN` | Toàn hệ thống (`null`) | `superadmin@huongviet.vn` | `HuongViet@2026` | `/super-admin` | Không (Toàn quyền `*`) |
| 2 | `MANAGER` | Quận 1 (`HV-Q1`) | `manager.q1@huongviet.vn` | `HuongViet@2026` | `/admin` | `/super-admin`, `/admin/staff` |
| 3 | `MANAGER` | Quận 3 (`HV-Q3`) | `manager.q3@huongviet.vn` | `HuongViet@2026` | `/admin` | `/super-admin`, dữ liệu chi nhánh Q1 |
| 4 | `RECEPTIONIST` | Quận 1 (`HV-Q1`) | `reception.q1@huongviet.vn` | `HuongViet@2026` | `/reception` | `/cashier`, `/inventory`, `/admin`, `/super-admin` |
| 5 | `RECEPTIONIST` | Quận 3 (`HV-Q3`) | `reception.q3@huongviet.vn` | `HuongViet@2026` | `/reception` | `/cashier`, `/inventory`, dữ liệu Q1 |
| 6 | `WAITER` | Quận 1 (`HV-Q1`) | `waiter.q1@huongviet.vn` | `HuongViet@2026` | `/waiter` | `/cashier`, `/inventory`, `/super-admin` |
| 7 | `WAITER` | Quận 3 (`HV-Q3`) | `waiter.q3@huongviet.vn` | `HuongViet@2026` | `/waiter` | `/cashier`, `/inventory`, dữ liệu Q1 |
| 8 | `CHEF` | Quận 1 (`HV-Q1`) | `chef.q1@huongviet.vn` | `HuongViet@2026` | `/kitchen` | `/cashier`, `/inventory`, `/admin` |
| 9 | `CHEF` | Quận 3 (`HV-Q3`) | `chef.q3@huongviet.vn` | `HuongViet@2026` | `/kitchen` | `/cashier`, `/inventory`, dữ liệu Q1 |
| 10 | `CASHIER` | Quận 1 (`HV-Q1`) | `cashier.q1@huongviet.vn` | `HuongViet@2026` | `/cashier` | `/inventory`, `/super-admin`, Refund (`payments.refund`) |
| 11 | `CASHIER` | Quận 3 (`HV-Q3`) | `cashier.q3@huongviet.vn` | `HuongViet@2026` | `/cashier` | `/inventory`, dữ liệu Q1 |
| 12 | `INVENTORY_MANAGER` | Quận 1 (`HV-Q1`) | `inventory.q1@huongviet.vn` | `HuongViet@2026` | `/inventory` | `/cashier`, `/super-admin`, tự duyệt PO của mình |
| 13 | `INVENTORY_MANAGER` | Quận 3 (`HV-Q3`) | `inventory.q3@huongviet.vn` | `HuongViet@2026` | `/inventory` | `/cashier`, dữ liệu Q1 |
| 14 | `CUSTOMER` | Khách hàng (GOLD) | `customer1@huongviet.vn` | `HuongViet@2026` | `/customer` | Mọi trang nội bộ (`/admin`, `/reception`, `/cashier`, ...) |
| 15 | `CUSTOMER` | Khách hàng (SILVER) | `customer2@huongviet.vn` | `HuongViet@2026` | `/customer` | Mọi trang nội bộ (sở hữu phiên `B02` đang mở) |

---

## 2. Gợi ý ghép cặp kiểm thử Four-Eyes & Cô lập chi nhánh

- **PO Four-Eyes (`DEF-SEC-06`):**
  - Người tạo & gửi duyệt: `inventory.q1@huongviet.vn` (tự duyệt sẽ bị chặn `403`).
  - Người duyệt hợp lệ: `manager.q1@huongviet.vn`.
- **Stocktake Four-Eyes Level 1 & Level 2:**
  - Người tạo & nộp (`SUBMIT`): `inventory.q1@huongviet.vn`.
  - Người duyệt Level 1 (`APPROVE`): `manager.q1@huongviet.vn`.
  - Người hoàn tất Level 2 (`FINALIZE`, khác người duyệt): `superadmin@huongviet.vn` (nếu `manager.q1` tự finalize sẽ bị chặn).
- **Multi-Branch Isolation (`DEF-SEC-04`, `DEF-SEC-07`):**
  - Đăng nhập `manager.q1@huongviet.vn` hoặc `reception.q1@huongviet.vn` → thử truy cập/duyệt `PO-UAT-Q3-SUBMITTED`, `STK-UAT-Q3-SUBMITTED`, hoặc danh sách đặt bàn `branch-002` → bị chặn `403` / không rò rỉ dữ liệu Q3.
- **Public Reservation Lookup & Cancel (`DEF-SEC-05`):**
  - Mã `RES-UAT-Q1-002` — SĐT đầy đủ: `0901234567` (nhập 4 số cuối `4567` sẽ bị từ chối).

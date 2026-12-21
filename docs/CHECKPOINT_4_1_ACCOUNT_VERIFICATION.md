# CHECKPOINT 4.1 — TEST ACCOUNT VERIFICATION REPORT
## HƯƠNG VIỆT RMS — ROLES, CREDENTIALS & PERMISSION MATRIX

**Dự án:** Hệ thống Quản lý Nhà hàng & Đặt bàn Trực tuyến Hương Việt RMS  
**Mục tiêu:** Xác minh tính toàn vẹn của 8 tài khoản kiểm thử đại diện cho 8 vai trò trong hệ thống trên cơ sở dữ liệu `restaurant_test_db`.  
**Database xác minh:** `restaurant_test_db` (Port 5432)  
**Ngày kiểm toán:** 28/11/2026  
**Kết quả xác minh mật khẩu:** 100% khớp chuỗi mật khẩu `Admin@123456` (bcrypt pass).  

---

## 1. DANH SÁCH 8 TÀI KHOẢN KIỂM THỬ MẪU (TEST ACCOUNTS)

Toàn bộ 8 tài khoản dưới đây đã được kiểm tra trực tiếp trong bảng `User` của `restaurant_test_db`. Mật khẩu băm (passwordHash) đã được kiểm chứng khớp với mật khẩu văn bản `Admin@123456`.

| STT | Vai trò (Role) | Email đăng nhập | Mật khẩu mẫu | Họ và tên | Chi nhánh gắn kết | SĐT | Trạng thái |
| :---: | :--- | :--- | :---: | :--- | :--- | :---: | :---: |
| 1 | **SUPER_ADMIN** | `admin@huongviet.com` | `Admin@123456` | Nguyễn Văn An | Toàn chuỗi (Global / Null) | 0901234567 | Hoạt động |
| 2 | **MANAGER** | `quanly@huongviet.com` | `Admin@123456` | Trần Thị Bình | HV-Q1 (`branch-001`) | 0902345678 | Hoạt động |
| 3 | **RECEPTIONIST**| `letan@huongviet.com` | `Admin@123456` | Lê Văn Cường | HV-Q1 (`branch-001`) | 0903456789 | Hoạt động |
| 4 | **WAITER** | `phucvu@huongviet.com` | `Admin@123456` | Phạm Thị Dung | HV-Q1 (`branch-001`) | 0904567890 | Hoạt động |
| 5 | **CHEF** | `bep@huongviet.com` | `Admin@123456` | Hoàng Văn Em | HV-Q1 (`branch-001`) | 0905678901 | Hoạt động |
| 6 | **CASHIER** | `thungan@huongviet.com` | `Admin@123456` | Vũ Thị Giang | HV-Q1 (`branch-001`) | 0906789012 | Hoạt động |
| 7 | **INVENTORY_MANAGER** | `kho@huongviet.com` | `Admin@123456` | Đỗ Văn Hùng | HV-Q1 (`branch-001`) | 0907890123 | Hoạt động |
| 8 | **CUSTOMER** | `khachhang@gmail.com` | `Admin@123456` | Nguyễn Văn Khách | Toàn chuỗi (Khách hàng) | 0909999888 | Hoạt động |

> [!IMPORTANT]
> **LƯU Ý VỀ TÀI KHOẢN KHÁCH HÀNG (PHÁT HIỆN F-02):**  
> Trên giao diện đăng nhập `LoginPage.tsx` (dòng 53), nút bấm mẫu "Điền nhanh Khách hàng" liên kết với tài khoản `khachhang@gmail.com`.  
> Tài khoản này có mật khẩu hợp lệ `Admin@123456` và thông tin đầy đủ. Người kiểm thử nên sử dụng tài khoản `khachhang@gmail.com` khi thực hiện luồng đặt bàn trực tuyến và kiểm thử RBAC của khách hàng.  
> (Tài khoản phụ `khachhang.a@gmail.com` là fixture tự động của bài kiểm thử RBAC trước đây và có mật khẩu băm mock `'dummy'`).

---

## 2. MA TRẬN QUYỀN HẠN VÀ TUYẾN GIAO DIỆN ĐƯỢC PHÉP TRUY CẬP

Hệ thống Hương Việt RMS áp dụng cơ chế phân quyền RBAC đa cấp chặt chẽ kết hợp cô lập chi nhánh (`branchId`). Khi người dùng đăng nhập vào hệ thống, Router phía Frontend và Middleware phía Backend sẽ kiểm tra và điều hướng phù hợp:

| Vai trò (Role) | Route Frontend chính | Các Route được phép truy cập | Route bị chặn (Redirect về Unauthorized) |
| :--- | :--- | :--- | :--- |
| **SUPER_ADMIN** | `/admin` | Toàn bộ hệ thống: `/admin/*`, `/manager/*`, `/inventory/*`, `/reception/*`, `/cashier/*`, `/kitchen/*`, `/waiter/*`, `/reports/*` | Không có (Toàn quyền quản trị) |
| **MANAGER** | `/manager` | Quản lý chi nhánh: `/manager/*`, `/reports/*`, `/reception/*`, `/tables/*`, `/reservations/*`, duyệt PO/Stocktake | `/admin/system-config`, Quản trị chuỗi |
| **RECEPTIONIST**| `/reception` | Lễ tân & Đặt bàn: `/reception/*`, `/tables/map`, `/reservations/manage` | `/manager/*`, `/inventory/*`, `/cashier/pos`, `/admin/*` |
| **WAITER** | `/waiter` | Phục vụ bàn: `/waiter/*`, `/tables/active`, `/orders/create`, `/orders/status` | `/admin/*`, `/manager/*`, `/inventory/*`, `/cashier/*`, `/kitchen/*` |
| **CHEF** | `/kitchen` | Màn hình Bếp KDS: `/kitchen/*`, `/kds/display`, `/kds/history` | `/admin/*`, `/manager/*`, `/inventory/*`, `/cashier/*`, `/reception/*` |
| **CASHIER** | `/cashier` | Thu ngân POS: `/cashier/*`, `/pos/checkout`, `/invoices/*`, `/vouchers/validate` | `/admin/*`, `/manager/*`, `/inventory/*`, `/kitchen/*` |
| **INVENTORY_MANAGER**| `/inventory` | Quản lý kho: `/inventory/*`, `/inventory/stock`, `/inventory/po`, `/inventory/stocktake` | `/admin/*`, `/cashier/*`, `/reception/*`, `/waiter/*` |
| **CUSTOMER** | `/booking` | Cổng khách hàng: `/`, `/booking`, `/menu`, `/customer/history`, `/profile` | Toàn bộ giao diện nội bộ nhân viên (`/admin`, `/manager`, `/cashier`, ...) |

---

## 3. DANH MỤC API ENDPOINTS THEO VAI TRÒ

Mỗi vai trò chỉ được phép gọi các API tương ứng với phạm vi chức năng của mình. Backend trả về `403 Forbidden` đối với mọi truy cập trái quyền:

### A. Quản trị & Quản lý (`SUPER_ADMIN`, `MANAGER`):
- `GET/POST /api/branches` (Chỉ SUPER_ADMIN tạo/sửa)
- `GET /api/reports/revenue` (Doanh thu toàn chuỗi hoặc chi nhánh)
- `POST /api/inventory/purchase-orders/:id/approve` (Duyệt đơn nhập hàng PO - 4-Eyes Level 1)
- `POST /api/inventory/stocktakes/:id/approve` (Duyệt phiếu kiểm kê - 4-Eyes Level 1)
- `POST /api/inventory/stocktakes/:id/finalize` (SUPER_ADMIN chốt số dư - 4-Eyes Level 2)

### B. Lễ tân & Đặt bàn (`RECEPTIONIST`, `MANAGER`):
- `GET /api/reservations` (Danh sách đặt bàn theo chi nhánh)
- `POST /api/reservations/:id/checkin` (Nhận khách và gán bàn)
- `POST /api/tables/:id/walkin` (Xếp bàn cho khách vãng lai)
- `GET /api/tables/status` (Sơ đồ trạng thái bàn thời gian thực)

### C. Phục vụ bàn (`WAITER`):
- `POST /api/orders` (Tạo đơn gọi món tại bàn)
- `POST /api/orders/:id/items` (Gọi thêm món vào phiên phục vụ)
- `PATCH /api/order-items/:id/served` (Xác nhận đã bưng món lên bàn)

### D. Bếp trưởng KDS (`CHEF`):
- `GET /api/kds/tickets` (Danh sách món đang chờ chế biến của chi nhánh)
- `PATCH /api/kds/tickets/:id/status` (Chuyển trạng thái: `PENDING` -> `COOKING` -> `READY`)
- `POST /api/kds/tickets/:id/cancel` (Hủy chế biến kèm lý do ghi nhận hao hụt `EXPORT_SPOILAGE`)

### E. Thu ngân (`CASHIER`):
- `GET /api/pos/sessions/:id/bill` (Tính tiền bàn, tổng món, thuế VAT)
- `POST /api/vouchers/apply` (Áp dụng mã giảm giá)
- `POST /api/pos/payments` (Xử lý thanh toán Tiền mặt / Chuyển khoản / VNPay)
- `POST /api/pos/sessions/:id/checkout` (Xuất hóa đơn, giải phóng bàn sang trạng thái `CLEANING`)

### F. Thủ kho (`INVENTORY_MANAGER`):
- `GET /api/inventory/branches/:branchId/stock` (Xem tồn kho nguyên liệu chi nhánh)
- `POST /api/inventory/purchase-orders` (Tạo đơn mua hàng dự trù)
- `POST /api/inventory/purchase-orders/:id/receive` (Nhập kho thực tế từ nhà cung cấp)
- `POST /api/inventory/stocktakes` (Tạo phiên kiểm kê và kích hoạt Operational Freeze)
- `POST /api/inventory/stocktakes/:id/counts` (Nạp số lượng kiểm kê thực tế)

---

## 4. QUY TRÌNH KIỂM THỬ ĐĂNG NHẬP 8 TÀI KHOẢN

Người kiểm thử thực hiện các bước sau để xác nhận hoạt động của từng tài khoản:

1. Truy cập `http://localhost:5173/login`.
2. Lần lượt nhập Email và Mật khẩu `Admin@123456` cho từng tài khoản trong Bảng 1.
3. Nhấn nút "Đăng nhập".
4. Kiểm tra hệ thống:
   - Đăng nhập thành công không báo lỗi.
   - Điều hướng chính xác đến Route mặc định của vai trò đó.
   - Hiển thị đúng Họ tên, Vai trò và Chi nhánh trên Header thanh điều hướng.
   - Kiểm tra Token lưu tại `sessionStorage` không ghi đè lên các tab khác.

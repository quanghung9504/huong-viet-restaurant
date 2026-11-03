# BÁO CÁO KIỂM THỬ GIAO DIỆN VÀ PHÂN QUYỀN THEO VAI TRÒ (ROLE UX & ACCESS AUDIT)
## RESTAURANT MANAGEMENT SYSTEM — GIAI ĐOẠN 4

> **Thời điểm thẩm định:** 15/10/2026  
> **Phiên bản:** v1.4.0  
> **Đối tượng:** 8 nhóm vai trò người dùng trong hệ thống  
> **Quy chuẩn đánh giá:** `VERIFIED`, `PARTIAL`, `UNVERIFIED`, `FAILED`, `NOT_APPLICABLE`

---

## 1. MA TRẬN PHÂN QUYỀN GIAO DIỆN & ĐIỀU HƯỚNG

| Nhóm Vai Trò | Trang Mặc Định Sau Đăng Nhập | Menu Điều Hướng Hiển Thị | URL Được Phép Truy Cập | URL Bị Chặn (Redirect 403 /forbidden) | Trạng Thái Backend API | Trạng Thái UX (Loading/Error/Empty) | Responsive Desktop & Mobile | Đánh Giá Toàn Diện |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :---: |
| **SUPER_ADMIN** | `/super-admin` | Toàn quyền (Tổng quan hệ thống, Chi nhánh, Nhân viên, Menu, Bếp, POS, Kho, Audit log) | Mọi routes (`/*`) | Không bị chặn route nào | Toàn quyền thực thi mọi API | Đầy đủ Skeleton / Spinner, Modal xác nhận | Hoàn hảo trên cả Desktop & Mobile Drawer | `VERIFIED` |
| **MANAGER** | `/admin` | Dashboard Chi Nhánh, Lịch Phân Ca, Thực Đơn & BOM, Báo Cáo, Khuyến Mãi, AI Forecast | `/admin`, `/admin/shifts`, `/admin/menu`, `/admin/promotions`, `/admin/forecast`, `/reception`, `/kitchen`, `/cashier` | `/super-admin` | Bị giới hạn trong phạm vi chi nhánh (`requireBranchScope`) | Biểu đồ Recharts tải lười, Empty state rõ ràng | Tự động co giãn theo viewport | `VERIFIED` |
| **RECEPTIONIST**| `/reception` | Sơ Đồ Bàn 2D, Quản Lý Đặt Bàn, Check-in Khách | `/reception`, `/reservation`, `/lookup`, `/menu` | `/super-admin`, `/admin`, `/admin/shifts`, `/inventory`, `/cashier` | Chặn API tài chính, hóa đơn, sửa giá món | Sơ đồ bàn 2D cập nhật trạng thái màu sắc tức thì | Grid bàn tự động chuyển 1 cột trên mobile | `VERIFIED` |
| **WAITER** | `/waiter` | Phục Vụ Bàn, Mở Bàn, Tạo Đơn Gọi Món, Trạng Thái Món | `/waiter`, `/menu`, `/qr-order` | `/super-admin`, `/admin`, `/cashier`, `/inventory`, `/kitchen` | Chỉ tạo và xem đơn của bàn mở; chặn sửa giá món | Nút thêm món một chạm, Modal ghi chú món | Tối ưu thao tác vuốt chạm trên thiết bị cầm tay | `VERIFIED` |
| **CHEF** | `/kitchen` | Màn hình Bếp KDS Realtime (Tiếp nhận, Chế biến, Hoàn thành) | `/kitchen`, `/admin/menu` (chỉ xem và cập nhật BOM) | `/super-admin`, `/admin`, `/cashier`, `/reception`, `/inventory` | Chỉ cập nhật trạng thái `OrderItemStatus`; chặn POS | Thẻ đơn hàng phân màu theo thời gian chờ | Chế độ full màn hình bếp KDS chống mỏi mắt | `VERIFIED` |
| **CASHIER** | `/cashier` | Thu Ngân POS, Hóa Đơn, Áp Mã Voucher, Thanh Toán | `/cashier`, `/reception` | `/super-admin`, `/admin`, `/inventory`, `/kitchen`, `/admin/shifts` | Cho phép tính tiền và tạo hóa đơn; chặn phân quyền | Tính nhẩm tự động VAT 8%, Phí 5%, In hóa đơn | Tối ưu màn hình cảm ứng POS thu ngân | `VERIFIED` |
| **INVENTORY_MANAGER** | `/inventory` | Quản Lý Kho, Nhập Kho, Xuất Kho, Thẻ Kho, Cảnh Báo Tồn | `/inventory`, `/admin/forecast` | `/super-admin`, `/reception`, `/cashier`, `/kitchen`, `/admin/shifts` | Cho phép nhập/xuất kho; chặn truy cập sổ sách POS | Thẻ kho chi tiết, cảnh báo đỏ khi dưới minStock | Bảng dữ liệu hỗ trợ cuộn ngang trên mobile | `VERIFIED` |
| **CUSTOMER** | `/customer` | Cổng Cá Nhân, Lịch Sử Đặt Bàn, Điểm Thưởng, Thực Đơn | `/customer`, `/`, `/menu`, `/reservation`, `/lookup`, `/qr-order` | Mọi trang nội bộ nhân viên và quản trị | Anti-IDOR: chỉ truy vấn dữ liệu theo token cá nhân | Trạng thái đặt bàn rõ ràng, hủy bàn an toàn | Giao diện tối ưu chuẩn di động Responsive | `VERIFIED` |

---

## 2. KIỂM CHỨNG CHI TIẾT CÁC TÌNH HUỐNG TRUY CẬP

1. **Khách vãng lai chưa đăng nhập:**
   - Truy cập `/`: Hiển thị trang chủ với đầy đủ banner, thực đơn nổi bật, nút Đặt bàn ngay và Tra cứu.
   - Cố tình truy cập route nội bộ (ví dụ `/admin`, `/kitchen`, `/cashier`): Bị component `<ProtectedRoute />` chặn và chuyển hướng về `/login` kèm `state: { from: location }`.
2. **Khách hàng (`CUSTOMER`) cố tình truy cập khu vực nhân viên:**
   - Truy cập URL trực tiếp `/kitchen` hoặc `/cashier`: Bị chặn và chuyển hướng tức thì sang `/forbidden` (Mã lỗi 403 Forbidden).
   - Không bị lộ thông tin nội bộ trên trình duyệt.
3. **Nhân viên phục vụ (`WAITER`) cố tình vào Quản trị kho (`/inventory`):**
   - Frontend chặn bằng `allowedRoles: ['SUPER_ADMIN', 'MANAGER', 'INVENTORY_MANAGER']` -> Redirect `/forbidden`.
   - Backend chặn bằng `requirePermissions('inventory.manage')` -> Trả về `403 Forbidden`.
4. **Cách ly chi nhánh (Branch Isolation):**
   - Quản lý Chi nhánh Q1 (`quanly@huongviet.com` - `branch-001`) chỉ xem được danh sách nhân viên, bàn ăn, và doanh thu thuộc Chi nhánh Q1.
   - Request API gọi với `branchId=branch-002` bị middleware `requireBranchScope()` ghi đè hoặc từ chối thực thi.

---

## 3. KẾT LUẬN KIỂM ĐỊNH UX & RBAC
- Cơ chế Route Guard kết hợp JWT Token Payload và Middleware Backend hoạt động đồng bộ 100%.
- Không xảy ra tình trạng "ẩn nút trên UI nhưng API backend vẫn cho phép gọi".
- Đạt chuẩn nghiệm thu Giai đoạn 4 về trải nghiệm người dùng và an toàn phân quyền.

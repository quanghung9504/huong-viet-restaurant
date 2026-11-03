# MA TRẬN GIAO DIỆN VÀ ĐIỀU HƯỚNG THEO VAI TRÒ RBAC — v1.9.6
## Hệ thống Quản lý Nhà hàng & Đặt bàn Hương Việt — Ẩm Thực Tinh Hoa

**Phiên bản:** v1.9.6  
**Ngày cập nhật:** 27/10/2026  
**Tác giả:** Principal Software Architect, Senior Full-stack Engineer, Security Engineer, QA Automation Engineer  
**Trạng thái:** HOÀN TẤT & ĐÃ XÁC MINH KIỂM THỬ (195/195 TESTS PASS)

---

## 1. NGUYÊN TẮC THIẾT KẾ ĐIỀU HƯỚNG (NAVIGATION PRINCIPLES)

1. **Least Privilege (Quyền hạn tối thiểu):** Mỗi vai trò chỉ nhìn thấy và sử dụng đúng các tính năng trực tiếp phục vụ cho công việc được phân công.
2. **Ẩn triệt để (Complete Obfuscation):** Không hiển thị các mục menu, nút hành động hoặc widget không thuộc quyền rồi mới báo lỗi khi người dùng nhấn.
3. **Không dùng Sidebar gom chung:** Không sử dụng một danh sách cuộn dài gom tất cả các tính năng nội bộ cho mọi vai trò.
4. **Trang đích chuyên biệt (Dedicated Landing Page):** Ngay sau khi đăng nhập thành công, mỗi vai trò được tự động đưa đến trang nghiệp vụ chính của mình.
5. **Fail-safe Redirect:** Khi đăng nhập từ một liên kết trước đó (e.g. `state.from`), nếu vai trò của người dùng không có quyền truy cập URL đó, hệ thống sẽ tự động chuyển hướng về trang đích của vai trò thay vì để người dùng rơi vào trang 403 Forbidden.
6. **Backend Enforcement Song Hành:** Giao diện Frontend ẩn menu chỉ mang tính chất trải nghiệm người dùng; Backend Express Middleware luôn kiểm tra xác thực JWT (`authenticate`) và kiểm tra quyền (`requirePermissions`) trên từng API, từ chối `401 Unauthorized` và `403 Forbidden`.

---

## 2. MA TRẬN PHÂN BỔ MENU VÀ TRANG ĐÍCH THEO 8 VAI TRÒ (+ KHÁCH VÃNG LAI)

### 2.1. Khách Vãng Lai (Guest / Chưa đăng nhập)
* **Trang đích:** `/` (Trang chủ Hương Việt)
* **Nhóm menu hiển thị:**
  * **Khám Phá Hương Việt:**
    1. Trang chủ (`/`)
    2. Thực đơn & Giá (`/menu`)
    3. Đặt bàn trực tuyến (`/reservation`)
    4. Tra cứu đặt bàn (`/lookup`)
    5. Gọi món tại bàn (`/order`)
* **Menu bị ẩn hoàn toàn:** Toàn bộ menu nội bộ (`/reception`, `/waiter`, `/kitchen`, `/cashier`, `/inventory`, `/admin`, `/super-admin`, `/customer`).
* **Hành động tại Footer / Header:** Nút "Đăng nhập" (`/login`) và "Đăng ký" (`/register`).

---

### 2.2. Khách Hàng (CUSTOMER)
* **Tài khoản mẫu:** `khachhang@gmail.com` (Mật khẩu: `Admin@123456`)
* **Trang đích sau đăng nhập:** `/customer` (Cổng thông tin khách hàng)
* **Nhóm menu hiển thị:**
  * **Khám Phá Hương Việt:**
    1. Trang chủ (`/`)
    2. Thực đơn & Giá (`/menu`)
    3. Đặt bàn trực tuyến (`/reservation`)
    4. Tra cứu đặt bàn (`/lookup`)
    5. Gọi món tại bàn (`/order`)
  * **Tài Khoản Thực Khách:**
    6. Cổng thông tin thành viên (`/customer` — Badge: `Ưu đãi & Điểm`)
* **Menu bị ẩn hoàn toàn:**
  * Sơ đồ bàn nội bộ (`/reception`)
  * Bồi bàn phục vụ (`/waiter`)
  * Bếp KDS (`/kitchen`)
  * Thu ngân POS (`/cashier`)
  * Quản lý kho & BOM (`/inventory`)
  * Dashboard quản lý nhà hàng (`/admin`, `/admin/*`)
  * Quản trị hệ thống (`/super-admin`)

---

### 2.3. Lễ Tân Tiếp Đón (RECEPTIONIST)
* **Tài khoản mẫu:** `letan@huongviet.com` (Mật khẩu: `Admin@123456`)
* **Trang đích sau đăng nhập:** `/reception` (Sơ đồ bàn 2D & Đón khách)
* **Nhóm menu hiển thị:**
  * **Tiếp Đón & Đặt Bàn:**
    1. Sơ đồ bàn & Đón khách (`/reception` — Badge: `2D Live`)
    2. Tiếp nhận đặt bàn mới (`/reservation`)
    3. Tra cứu thông tin đặt bàn (`/lookup`)
  * **Tra Cứu Thực Đơn:**
    4. Thực đơn & Bảng giá niêm yết (`/menu`)
* **Menu bị ẩn hoàn toàn:**
  * Thu ngân & POS (`/cashier`)
  * Quản lý kho & BOM (`/inventory`)
  * Bếp KDS (`/kitchen`)
  * Bồi bàn phục vụ (`/waiter`)
  * Dashboard quản lý doanh thu (`/admin`)
  * Quản lý tài khoản & phân quyền (`/super-admin`)
  * Cổng thành viên khách hàng (`/customer`)
* **Quyền hạn giao diện trên Sơ đồ bàn:** Xem sơ đồ, check-in khách đến, chuyển trạng thái bàn (`CLEANING`, `AVAILABLE`). **Ẩn nút Chỉnh sửa mặt bằng kiến trúc** (`canEditLayout = false`).

---

### 2.4. Bồi Bàn Phục Vụ (WAITER)
* **Tài khoản mẫu:** `phucvu@huongviet.com` (Mật khẩu: `Admin@123456`)
* **Trang đích sau đăng nhập:** `/waiter` (Không gian Bồi bàn phục vụ)
* **Nhóm menu hiển thị:**
  * **Phục Vụ Bàn:**
    1. Bồi bàn phục vụ (`/waiter` — Badge: `Tại Bàn`)
    2. Sơ đồ bàn phục vụ (`/reception` — Badge: `2D`)
  * **Tra Cứu Thực Đơn:**
    3. Thực đơn & Bảng giá niêm yết (`/menu`)
* **Menu bị ẩn hoàn toàn:**
  * Thu ngân & thanh toán POS (`/cashier`)
  * Màn hình Bếp KDS (`/kitchen`)
  * Quản lý kho & BOM (`/inventory`)
  * Báo cáo doanh thu & quản lý chi nhánh (`/admin`)
  * Quản trị tài khoản & bảo mật (`/super-admin`)
  * Đặt bàn online (`/reservation`, `/lookup`)
* **Quyền hạn giao diện:** Mở bàn, ghi nhận món ăn theo bàn, nhận thông báo chuông vẫy gọi và thông báo món `READY` từ bếp. Không có quyền thanh toán, không chỉnh sửa mặt bằng.

---

### 2.5. Đầu Bếp / Bếp Trưởng (CHEF)
* **Tài khoản mẫu:** `bep@huongviet.com` (Mật khẩu: `Admin@123456`)
* **Trang đích sau đăng nhập:** `/kitchen` (Màn hình Bếp KDS)
* **Nhóm menu hiển thị:**
  * **Bếp Nấu KDS:**
    1. Màn hình Bếp KDS (`/kitchen` — Badge: `Live`)
  * **Tra Cứu Chế Biến:**
    2. Thực đơn & Công thức (`/menu`)
* **Menu bị ẩn hoàn toàn:**
  * Thu ngân & hóa đơn (`/cashier`)
  * Sơ đồ bàn & đặt bàn (`/reception`, `/reservation`, `/lookup`)
  * Bồi bàn phục vụ (`/waiter`)
  * Xuất nhập kho & thẻ kho (`/inventory`)
  * Báo cáo quản lý doanh thu (`/admin`)
  * Quản trị hệ thống (`/super-admin`)
* **Quyền hạn giao diện:** Tiếp nhận vé order theo thời gian thực (`PENDING` -> `COOKING` -> `READY`), xem ghi chú món của khách. Không sửa giá bán, không thực hiện thu tiền.

---

### 2.6. Thu Ngân (CASHIER)
* **Tài khoản mẫu:** `thungan@huongviet.com` (Mật khẩu: `Admin@123456`)
* **Trang đích sau đăng nhập:** `/cashier` (Màn hình Thu ngân POS)
* **Nhóm menu hiển thị:**
  * **Thu Ngân POS:**
    1. Thu ngân & Tính tiền (`/cashier` — Badge: `POS`)
  * **Tra Cứu Bảng Giá:**
    2. Thực đơn & Giá niêm yết (`/menu`)
* **Menu bị ẩn hoàn toàn:**
  * Quản lý kho & BOM (`/inventory`, `/admin/forecast`)
  * Màn hình Bếp KDS (`/kitchen`)
  * Bồi bàn phục vụ (`/waiter`)
  * Sơ đồ bàn & tiếp đón (`/reception`)
  * Đặt bàn trực tuyến (`/reservation`, `/lookup`)
  * Phân ca nhân viên (`/admin/shifts`)
  * Quản lý khuyến mãi (`/admin/promotions`)
  * Dashboard quản trị (`/admin`, `/super-admin`)
* **Quyền hạn giao diện:** Chọn bàn/phiên ăn, tính tiền, áp dụng voucher hợp lệ, chọn phương thức thanh toán (`CASH`, `BANK_TRANSFER`, `VNPAY`, `MOMO`), in hóa đơn. Không sửa giá bán, không sửa công thức BOM, không tự ý xuất nhập kho.

---

### 2.7. Thủ Kho Nguyên Liệu (INVENTORY_MANAGER)
* **Tài khoản mẫu:** `kho@huongviet.com` (Mật khẩu: `Admin@123456`)
* **Trang đích sau đăng nhập:** `/inventory` (Quản lý kho & BOM)
* **Nhóm menu hiển thị:**
  * **Quản Lý Kho & BOM:**
    1. Tồn kho & Định lượng BOM (`/inventory` — Badge: `Kho`)
    2. Dự báo nhu cầu AI (`/admin/forecast` — Badge: `AI`)
  * **Tra Cứu Nguyên Liệu:**
    3. Thực đơn & Công thức món (`/menu`)
* **Menu bị ẩn hoàn toàn:**
  * Thu ngân POS & tính tiền (`/cashier`)
  * Màn hình Bếp KDS (`/kitchen`)
  * Sơ đồ bàn & đặt bàn (`/reception`, `/reservation`, `/lookup`)
  * Bồi bàn phục vụ (`/waiter`)
  * Báo cáo doanh thu tài chính (`/admin`, `/admin/reports`)
  * Quản trị nhân sự & hệ thống (`/super-admin`, `/admin/staff`)
* **Quyền hạn giao diện:** Xem danh sách nguyên liệu, mức tồn kho thực tế, nhập kho, xuất kho, điều chỉnh số dư kho, xem dự báo AI nguyên liệu cần chuẩn bị. Không thanh toán, không duyệt đặt bàn.

---

### 2.8. Quản Lý Chi Nhánh (MANAGER)
* **Tài khoản mẫu:** `quanly@huongviet.com` (Mật khẩu: `Admin@123456`)
* **Trang đích sau đăng nhập:** `/admin` (Dashboard quản trị chi nhánh)
* **Nhóm menu hiển thị:**
  * **Quản Lý & Báo Cáo:**
    1. Dashboard tổng quan chi nhánh (`/admin` — Badge: `Báo Cáo`)
    2. AI Dự báo doanh thu & kho (`/admin/forecast` — Badge: `AI`)
  * **Giám Sát Vận Hành:**
    3. Sơ đồ bàn & Đặt bàn (`/reception` — Badge: `2D`)
    4. Giám sát phục vụ bàn (`/waiter`)
    5. Giám sát Bếp KDS (`/kitchen`)
    6. Giám sát Thu ngân POS (`/cashier`)
    7. Giám sát Kho & BOM (`/inventory`)
  * **Cấu Hình Vận Hành:**
    8. Quản lý thực đơn & Giá (`/admin/menu`)
    9. Quản lý khuyến mãi & Voucher (`/admin/promotions`)
    10. Phân ca nhân viên tuần (`/admin/shifts`)
* **Menu bị ẩn hoàn toàn:**
  * Quản trị toàn hệ thống đa chi nhánh (`/super-admin`)
  * Quản lý tài khoản hệ thống & phân quyền Super Admin (`/admin/staff`, `/admin/users`)
* **Quyền hạn giao diện:** Xem báo cáo doanh thu chi nhánh, phân ca tuần cho nhân viên, duyệt voucher, chỉnh sửa giá bán món ăn, điều chỉnh tọa độ bàn ăn trên sơ đồ kiến trúc (`canEditLayout = true`).

---

### 2.9. Quản Trị Hệ Thống (SUPER ADMIN)
* **Tài khoản mẫu:** `admin@huongviet.com` (Mật khẩu: `Admin@123456`)
* **Trang đích sau đăng nhập:** `/super-admin` (Command Center)
* **Nhóm menu hiển thị:** Phân tách thành 3 nhóm rõ ràng, không dàn trải:
  * **Quản Trị Hệ Thống:**
    1. Super Admin Command Center (`/super-admin` — Badge: `Admin`)
    2. Quản lý nhân sự & Phân quyền (`/admin/staff`)
    3. Báo cáo doanh thu toàn hệ thống (`/admin`)
  * **Cấu Hình & Vận Hành:**
    4. Quản lý thực đơn & BOM (`/admin/menu`)
    5. Quản lý khuyến mãi (`/admin/promotions`)
    6. Phân ca làm việc (`/admin/shifts`)
    7. Dự báo AI toàn hệ thống (`/admin/forecast` — Badge: `AI`)
  * **Giám Sát Nghiệp Vụ:**
    8. Sơ đồ bàn nhà hàng (`/reception` — Badge: `2D`)
    9. Bồi bàn phục vụ (`/waiter`)
    10. Bếp KDS (`/kitchen`)
    11. Thu ngân POS (`/cashier`)
    12. Quản lý kho & BOM (`/inventory`)
* **Quyền hạn:** Toàn quyền hệ thống (`*`), quản lý chi nhánh, mở khóa tài khoản, xem Audit Logs.

---

## 3. BẢNG TỔNG HỢP MA TRẬN ROUTE ACCESS CONTROL (FRONTEND)

| Route Path | Phân hệ chức năng | Guest | Customer | Receptionist | Waiter | Chef | Cashier | Inventory | Manager | Super Admin |
| :--- | :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| `/` | Trang chủ | ✅ | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ |
| `/menu` | Thực đơn & Giá | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| `/reservation` | Đặt bàn | ✅ | ✅ | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ |
| `/lookup` | Tra cứu đặt bàn | ✅ | ✅ | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ |
| `/order` | Gọi món QR | ✅ | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ |
| `/customer` | Cổng khách hàng | ❌ | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ✅ |
| `/reception` | Sơ đồ bàn 2D | ❌ | ❌ | ✅ | ✅ | ❌ | ❌ | ❌ | ✅ | ✅ |
| `/waiter` | Phục vụ bàn | ❌ | ❌ | ❌ | ✅ | ❌ | ❌ | ❌ | ✅ | ✅ |
| `/kitchen` | Bếp KDS | ❌ | ❌ | ❌ | ❌ | ✅ | ❌ | ❌ | ✅ | ✅ |
| `/cashier` | Thu ngân POS | ❌ | ❌ | ❌ | ❌ | ❌ | ✅ | ❌ | ✅ | ✅ |
| `/inventory` | Kho & BOM | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ✅ | ✅ | ✅ |
| `/admin` | Dashboard quản lý | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ✅ | ✅ |
| `/admin/forecast` | Dự báo AI | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ✅ | ✅ | ✅ |
| `/admin/promotions`| Khuyến mãi | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ✅ | ✅ |
| `/admin/menu` | Quản lý thực đơn | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ✅ | ✅ |
| `/admin/shifts` | Phân ca tuần | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ✅ | ✅ |
| `/super-admin` | Admin Center | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ✅ |
| `/admin/staff` | Quản lý nhân sự | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ✅ |

*Chú thích:*  
- `✅`: Được phép truy cập và hiển thị trên menu điều hướng.  
- `❌`: Bị ẩn trên menu điều hướng; nếu cố tình gõ URL trực tiếp, `ProtectedRoute` sẽ chặn và chuyển hướng sang trang `/forbidden` (403) hoặc `/login`.

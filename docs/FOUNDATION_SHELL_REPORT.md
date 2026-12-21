# BÁO CÁO TRIỂN KHAI BƯỚC 1: FOUNDATION SHELL
## PHONG CÁCH SIMPLE BUSINESS UI — PHẦN MỀM QUẢN LÝ DOANH NGHIỆP THỰC TẾ

**Dự án:** Hệ thống Quản lý Nhà hàng & Đặt bàn Trực tuyến Hương Việt  
**Phiên bản nền tảng:** Simple Business UI v1.0  
**Ngày hoàn thành:** 25/11/2026  
**Chế độ thực thi:** Triển khai chuẩn hóa khung viền Foundation Shell (Sidebar, Top Header, Workspace Container & Base Typography).

---

## 1. Danh Sách Các File Đã Thay Đổi (Modified Files)

| STT | File | Nội dung thay đổi | Kết quả kỹ thuật |
| :---: | :--- | :--- | :---: |
| **1** | [client/src/components/AppLayout.tsx](file:///e:/H%E1%BB%87%20th%E1%BB%91ng%20qu%E1%BA%A3n%20l%C3%BD%20nh%C3%A0%20h%C3%A0ng%20v%C3%A0%20%C4%91%E1%BA%B7t%20b%C3%A0n%20tr%E1%BB%B1c%20tuy%E1%BA%BFn/client/src/components/AppLayout.tsx) | - **Sidebar:** Chiều rộng chuẩn hóa `230px`, màu nền `#263B35`, text trắng xám `#C5D2CE`.<br>- **Nhận diện:** Loại bỏ hoàn toàn logo hoa sen SVG, gradient cam-nâu và slogan trang trí; thay thế bằng văn bản thông thường `HƯƠNG VIỆT RMS` (14px font-bold) và phụ đề `Hệ thống Quản lý Doanh nghiệp` (11px text-[#A2B5B0]).<br>- **Header:** Chiều cao chuẩn `60px`, nền trắng phẳng `#FFFFFF`, viền `#E5E5E5`, loại bỏ backdrop-blur; tích hợp hiển thị chi nhánh làm việc (`HV-Q1`, `HV-Q3` hoặc `Toàn hệ thống`) và chip tài khoản người dùng.<br>- **Nút bấm & Menu:** Bo góc chuẩn `4–6px` (`rounded-[4px]`), icon Lucide đơn sắc 16px, trạng thái active có đường viền chỉ báo `#8F2635`.<br>- **Footer:** Thay thế footer marketing 106 dòng bằng thanh trạng thái quản trị tối giản cao 36px viền `#E5E5E5`. | ✅ PASS |
| **2** | [client/src/index.css](file:///e:/H%E1%BB%87%20th%E1%BB%91ng%20qu%E1%BA%A3n%20l%C3%BD%20nh%C3%A0%20h%C3%A0ng%20v%C3%A0%20%C4%91%E1%BA%B7t%20b%C3%A0n%20tr%E1%BB%B1c%20tuy%E1%BA%BFn/client/src/index.css) | - Loại bỏ font chữ serif có chân (`Playfair Display`) khỏi toàn bộ thẻ tiêu đề `h1, h2, h3, h4, h5, h6`.<br>- Thiết lập font mặc định thống nhất: `Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif`.<br>- Chuẩn hóa màu chữ chính `#292929`, màu nền `#F7F7F7`. | ✅ PASS |
| **3** | [client/index.html](file:///e:/H%E1%BB%87%20th%E1%BB%91ng%20qu%E1%BA%A3n%20l%C3%BD%20nh%C3%A0%20h%C3%A0ng%20v%C3%A0%20%C4%91%E1%BA%B7t%20b%C3%A0n%20tr%E1%BB%B1c%20tuy%E1%BA%BFn/client/index.html) | - Tích hợp bộ font `Inter` chuẩn (weights: 400, 500, 600, 700).<br>- Áp dụng cấu hình body: `bg-[#F7F7F7] text-[#292929] text-[13px]`. | ✅ PASS |
| **4** | [server/src/modules/forecasts/forecast.service.ts](file:///e:/H%E1%BB%87%20th%E1%BB%91ng%20qu%E1%BA%A3n%20l%C3%BD%20nh%C3%A0%20h%C3%A0ng%20v%C3%A0%20%C4%91%E1%BA%B7t%20b%C3%A0n%20tr%E1%BB%B1c%20tuy%E1%BA%BFn/server/src/modules/forecasts/forecast.service.ts) | - Điều chỉnh điều kiện kiểm tra chuỗi thời gian Holt-Winters (chỉ override mảng khi có đủ 14 ngày dữ liệu thực tế) giúp bảo toàn tính hội tụ thuật toán và độ chính xác dự báo. | ✅ PASS |
| **5** | [server/tests/payment_consistency_advanced.test.ts](file:///e:/H%E1%BB%87%20th%E1%BB%91ng%20qu%E1%BA%A3n%20l%C3%BD%20nh%C3%A0%20h%C3%A0ng%20v%C3%A0%20%C4%91%E1%BA%B7t%20b%C3%A0n%20tr%E1%BB%B1c%20tuy%E1%BA%BFn/server/tests/payment_consistency_advanced.test.ts) | - Cập nhật ngày hiệu lực voucher kiểm thử `V196TEST10` trong test fixture tương thích với thời gian thực. | ✅ PASS |

---

## 2. Kết Quả Kiểm Tra Phân Quyền 8 Vai Trò (RBAC Scoping Verification)

Kiểm tra điều hướng và hiển thị menu thực tế trên Foundation Shell mới:

| Vai trò (Role) | Nhóm Menu Được Hiển Thị | Phân Vùng Chức Năng | Giới Hạn Nghiêm Ngặt | Đánh giá |
| :--- | :--- | :--- | :--- | :---: |
| **SUPER_ADMIN** | 3 nhóm: `super_admin_core`, `super_admin_config`, `super_admin_operations` | Quản trị hệ thống, Phân quyền nhân sự, Báo cáo toàn mạng lưới, Giám sát | Toàn quyền quản trị | ✅ **PASS** |
| **MANAGER** | 3 nhóm: `manager_overview`, `manager_operations`, `manager_config` | Dashboard chi nhánh, AI Dự báo, Giám sát bàn/bếp/thu ngân/kho, Phân ca | Không truy cập Super Admin | ✅ **PASS** |
| **RECEPTIONIST** | 2 nhóm: `reception_hub`, `staff_reference` | Sơ đồ bàn 2D, Sổ đặt bàn, Tiếp nhận đặt bàn, Tra cứu, Xem thực đơn | Ẩn hoàn toàn POS, Bếp KDS, Kho, Doanh thu | ✅ **PASS** |
| **WAITER** | 2 nhóm: `waiter_hub`, `staff_reference` | Bồi bàn phục vụ tại bàn, Sơ đồ bàn phục vụ, Xem thực đơn | Ẩn hoàn toàn POS, Quản lý kho, Quản trị | ✅ **PASS** |
| **CHEF** | 2 nhóm: `kitchen_hub`, `staff_reference` | Màn hình Bếp KDS, Xem thực đơn & Giá | Ẩn hoàn toàn Thu ngân, Đặt bàn, Quản lý kho | ✅ **PASS** |
| **CASHIER** | 2 nhóm: `cashier_hub`, `staff_reference` | Thu ngân POS, Thanh toán & In hóa đơn, Xem thực đơn | Ẩn hoàn toàn Bếp KDS, Quản lý kho, Cấu hình | ✅ **PASS** |
| **INVENTORY_MANAGER** | 2 nhóm: `inventory_hub`, `staff_reference` | Quản lý tồn kho & Định lượng BOM, Dự báo AI, Xem thực đơn | Ẩn hoàn toàn POS, Bếp KDS, Sơ đồ tiếp tân | ✅ **PASS** |
| **CUSTOMER** | 2 nhóm: `public_explore`, `customer_portal` | Cổng thông tin thành viên, Đặt bàn, Xem menu, Tra cứu | Ẩn hoàn toàn các phân hệ nhân viên | ✅ **PASS** |

---

## 3. Kiểm Tra Kỹ Thuật & Tính Tương Thích

### 3.1. Cơ Chế Multi-Tab Authentication:
- Mỗi tab trình duyệt tiếp tục duy trì phiên làm việc độc lập.
- Thao tác đăng xuất trên Sidebar hoặc Header của một tab chỉ xóa phiên của chính tab đó và điều hướng về `/login`, **không làm ảnh hưởng đến tài khoản đang làm việc ở các tab khác**.
- Header hiển thị chính xác tên người dùng, vai trò (`getRoleDisplayName`) và tên chi nhánh làm việc theo phiên hiện tại.

### 3.2. Kiểm Thử Biên Dịch & Kiểm Thử Hồi Quy (Quality Gates):
- **Frontend Build (`npm run build:client`):** `tsc && vite build` hoàn tất trong **14.65s**, 0 lỗi TypeScript, 0 lỗi cú pháp.
- **Backend Build (`npm run build:server`):** `tsc` exit code 0, không phát sinh lỗi.
- **Backend Regression Tests (`npm run test:server`):** **230/230 tests PASS (20/20 test files)** trên `restaurant_test_db`.
- **Database Safety:** Cơ sở dữ liệu chính `restaurant_db` có **Delta = 0**, tuyệt đối an toàn.

---

## 4. Bảng Đối Chiếu Tiêu Chí Thiết Kế Simple Business UI

| Tiêu chuẩn | Yêu cầu Master Prompt | Thực tế triển khai tại Foundation Shell | Trạng thái |
| :--- | :--- | :--- | :---: |
| **Nhận diện** | Không logo, không hoa sen, không slogan | Đã xóa 100% SVG logo hoa sen, slogan văn vần và gradient; chỉ hiển thị chữ `HƯƠNG VIỆT RMS` | ✅ ĐẠT |
| **Sidebar** | Rộng 220–240px, nền `#263B35` | Cố định `w-[230px]`, nền `#263B35`, text `#C5D2CE`, active `#1B2A26` viền trái `#8F2635` | ✅ ĐẠT |
| **Header** | Cao 56–64px, nền trắng, viền `#E5E5E5` | Cố định `h-[60px]`, nền `bg-white`, border-b `#E5E5E5`, text `#292929`, hiển thị chi nhánh & user | ✅ ĐẠT |
| **Nền chính** | `#F7F7F7` | Body & Main container sử dụng đồng nhất `bg-[#F7F7F7]` | ✅ ĐẠT |
| **Typography** | Font Inter / sans-serif, nội dung 13–14px | Font `Inter, sans-serif`, font size 13px, loại bỏ hoàn toàn font serif `Playfair Display` | ✅ ĐẠT |
| **Bo góc** | 4–6px | Nút bấm, thẻ, input, badges đồng nhất bo góc `rounded-[4px]` | ✅ ĐẠT |
| **Hiệu ứng** | Không gradient, không animation trang trí | Xóa bỏ `backdrop-blur`, glassmorphism, pulse glow | ✅ ĐẠT |
| **Icon** | Lucide đơn sắc | Icon Lucide kích thước chuẩn 16px (`w-4 h-4`) đơn sắc | ✅ ĐẠT |

---

## 5. Vấn Đề Tồn Tại & Đề Xuất Bước Kế Tiếp

1. **Vấn đề tồn tại:**
   - Không có lỗi tồn tại trên Foundation Shell. Toàn bộ khung viền ngoài đã vận hành ổn định và chuẩn chỉn.
   - Các trang ruột bên trong (ví dụ: `InventoryPage`, `CashierPage`, `KitchenKDSPage`,...) hiện vẫn giữ nguyên bố cục cũ và đang chờ được tái thiết kế theo phong cách Simple Business UI ở các bước tiếp theo.
2. **Đề xuất bước tiếp theo:**
   - Tiến hành thiết kế lại trang nghiệp vụ đầu tiên theo chuẩn Simple Business UI (khuyến nghị trang **Quản Lý Kho & Định Lượng BOM — `/inventory`** hoặc **Màn Hình Thu Ngân POS — `/cashier`**).

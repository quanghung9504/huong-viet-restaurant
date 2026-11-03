# BÁO CÁO KIỂM TOÁN VÀ CHUẨN HÓA RBAC — v1.9.6
## Hệ thống Quản lý Nhà hàng & Đặt bàn Hương Việt — Ẩm Thực Tinh Hoa

**Phiên bản kiểm toán:** v1.9.6  
**Thời gian thực hiện:** 27/10/2026  
**Đơn vị thẩm tra:** Ban Kiến trúc Phần mềm & An toàn Thông tin Hệ thống  
**Kết luận:** ĐẠT YÊU CẦU NGHIỆM THU — ZERO REGRESSION (195/195 TESTS PASS)

---

## 1. MỤC TIÊU & PHẠM VI KIỂM TOÁN

Thực hiện rà soát toàn diện cả hai phân hệ Frontend và Backend, chuẩn hóa triệt để giao diện theo nguyên tắc phân quyền RBAC:
* **Mỗi vai trò chỉ nhìn thấy và sử dụng đúng các chức năng phục vụ trực tiếp cho vị trí công việc của mình.**
* Không để Thu ngân thấy Quản lý kho; không để Thủ kho thấy Thu ngân; không để Khách hàng thấy nghiệp vụ nội bộ; không để Lễ tân/Bồi bàn/Đầu bếp thấy báo cáo doanh thu quản trị; không để Quản lý chi nhánh can thiệp vào quyền quản trị Super Admin.
* Backend đóng vai trò bức tường lửa thứ hai, thực thi kiểm tra JWT và Permission trên từng endpoint nhạy cảm, chặn mọi hành vi thao túng URL hoặc gọi API trực tiếp (`HTTP 401 / 403`).
* Đảm bảo an toàn tuyệt đối cho cơ sở dữ liệu vận hành `restaurant_db` (Delta = 0).

---

## 2. CÁC TỆP NGUỒN ĐÃ CHỈNH SỬA & NÂNG CẤP

| STT | Tệp tin | Loại chỉnh sửa | Mô tả chi tiết |
| :---: | :--- | :---: | :--- |
| 1 | `client/src/config/navigationConfig.ts` | **MỚI** | Xây dựng cấu hình menu tập trung theo 8 vai trò; bộ lọc `getNavigationForUser()`, hàm xác định trang đích `getDefaultLandingPage()`, ma trận `canRoleAccessRoute()` và từ điển hiển thị vai trò tiếng Việt chuẩn hóa. |
| 2 | `client/src/components/AppLayout.tsx` | **SỬA ĐỔI** | Tích hợp bộ lọc menu động theo vai trò; loại bỏ hoàn toàn sidebar dùng chung chứa mọi chức năng; hiển thị nhóm menu theo nghiệp vụ phân quyền; hiển thị chức danh nhân viên tiếng Việt tại Header và Sidebar. |
| 3 | `client/src/App.tsx` | **SỬA ĐỔI** | Bọc `ProtectedRoute` cho phân hệ Sơ đồ bàn `/reception` với danh sách vai trò cho phép: `['SUPER_ADMIN', 'MANAGER', 'ADMIN', 'RESTAURANT_MANAGER', 'RECEPTIONIST', 'WAITER']`. |
| 4 | `client/src/pages/LoginPage.tsx` | **SỬA ĐỔI** | Cập nhật logic điều hướng sau đăng nhập: Kiểm tra `canRoleAccessRoute()` trước khi chuyển hướng đến `state.from` hoặc `redirectParam`; nếu không đủ quyền, tự động điều hướng an toàn về trang đích của vai trò. |
| 5 | `client/src/pages/ReceptionPage.tsx` | **SỬA ĐỔI** | Cập nhật `canEditLayout` giới hạn riêng cho `SUPER_ADMIN` và `MANAGER`. Lễ tân và Bồi bàn chỉ được thực hiện nghiệp vụ tiếp đón/check-in/đổi trạng thái bàn, không được kéo thả sửa tọa độ kiến trúc. |
| 6 | `server/src/modules/tables/tables.routes.ts` | **SỬA ĐỔI** | Nâng cấp quyền bảo vệ endpoint `PATCH /layout/positions` từ `tables.update_status` lên `tables.manage` để đồng bộ với chính sách chỉ có Quản lý/SuperAdmin mới được sửa tọa độ kiến trúc. |
| 7 | `server/tests/rbac_matrix.test.ts` | **MỚI** | Xây dựng 38 test cases kiểm thử ma trận phân quyền Backend trên cả 8 vai trò và khách vãng lai. |
| 8 | `server/tests/navigation_matrix.test.ts` | **MỚI** | Xây dựng 31 test cases kiểm thử logic điều hướng, lọc menu và trang đích Frontend. |
| 9 | `docs/ROLE_NAVIGATION_MATRIX_v1.9.6.md` | **MỚI** | Tài liệu chi tiết ma trận phân bổ menu và trang đích cho toàn bộ 8 vai trò nghiệp vụ. |

---

## 3. KẾT QUẢ KIỂM THỬ THỰC TẾ (TEST EXECUTION EVIDENCE)

### 3.1. Kiểm thử Phân quyền Backend (`tests/rbac_matrix.test.ts` — 38/38 PASS)
1. **Khách chưa xác thực:** Bị chặn `401 Unauthorized` khi gọi `/invoices`, `/kitchen/active`, `/inventory/ingredients`, `/reports/summary`, `/tables/layout/positions`.
2. **Thu ngân (CASHIER):** Được gọi `/invoices` (200); Bị chặn `403 Forbidden` khi gọi `/inventory/ingredients`, `/orders/kitchen/active`, `/reports/summary`, `/tables/layout/positions`.
3. **Bếp trưởng (CHEF):** Được gọi `/orders/kitchen/active` (200), `/inventory/ingredients` (200); Bị chặn `403 Forbidden` khi gọi `/invoices/pay`, `/invoices`, `/reports/summary`.
4. **Thủ kho (INVENTORY_MANAGER):** Được gọi `/inventory/ingredients` (200), `/forecasts/ingredients` (200); Bị chặn `403 Forbidden` khi gọi `/invoices/pay`, `/orders/kitchen/active`, `/tables/layout/positions`, `/users`.
5. **Bồi bàn (WAITER):** Được gọi `/orders/kitchen/active` (200) để nhận thông báo món sẵn sàng; Bị chặn `403 Forbidden` khi gọi `/invoices/pay`, `/inventory/ingredients`, `/tables/layout/positions`.
6. **Lễ tân (RECEPTIONIST):** Được gọi `/reservations` (200); Bị chặn `403 Forbidden` khi gọi `/tables/layout/positions`, `/invoices`, `/inventory/ingredients`, `/reports/summary`.
7. **Khách hàng (CUSTOMER):** Được gọi `/orders/my` (200), `/reservations/my` (200); Bị chặn `403 Forbidden` khi gọi `/reservations` (danh sách nội bộ), `/users`, `/orders/kitchen/active`, `/invoices/pay`.
8. **Quản lý (MANAGER):** Được gọi `/reports/summary` (200), `/forecasts/revenue` (200), `/tables/layout/positions` (200), `/invoices` (200), `/orders/kitchen/active` (200), `/inventory/ingredients` (200).
9. **Super Admin (SUPER_ADMIN):** Toàn quyền truy cập mọi API (`users`, `reports`, `kitchen`, `invoices`, `audit-logs`).

### 3.2. Kiểm thử Điều hướng & Lọc Menu Frontend (`tests/navigation_matrix.test.ts` — 31/31 PASS)
1. Xác minh nhóm menu Khách vãng lai: chỉ chứa 5 mục public, 0 mục nội bộ.
2. Xác minh nhóm menu Khách hàng: chỉ chứa Khám phá + Cổng thành viên, 0 mục nhân viên.
3. Xác minh nhóm menu Thu ngân: chỉ chứa Thu ngân POS + Tra cứu thực đơn, ẩn hoàn toàn Kho, KDS, Đặt bàn, Quản trị.
4. Xác minh nhóm menu Bếp trưởng: chỉ chứa Bếp KDS + Tra cứu chế biến, ẩn hoàn toàn POS, Đặt bàn, Kho.
5. Xác minh nhóm menu Thủ kho: chỉ chứa Kho & BOM + Dự báo AI + Tra cứu, ẩn hoàn toàn POS, KDS, Đặt bàn.
6. Xác minh nhóm menu Bồi bàn: chỉ chứa Bồi bàn phục vụ + Sơ đồ bàn + Tra cứu thực đơn, ẩn hoàn toàn POS, Kho, Quản trị.
7. Xác minh nhóm menu Lễ tân: chỉ chứa Tiếp đón & Đặt bàn + Tra cứu thực đơn, ẩn hoàn toàn POS, KDS, Kho, Báo cáo doanh thu.
8. Xác minh nhóm menu Quản lý: chứa Dashboard, Giám sát vận hành, Cấu hình vận hành; không chứa Super Admin Center.
9. Xác minh nhóm menu Super Admin: phân thành 3 nhóm rõ ràng (Quản trị hệ thống, Cấu hình & Vận hành, Giám sát nghiệp vụ).
10. Xác minh ma trận `canRoleAccessRoute()`: kiểm thử hơn 15 route cho từng vai trò đảm bảo ngăn chặn truy cập trái quyền.

### 3.3. Toàn bộ Backend Regression Test Suite
* **Lệnh thực thi:** `npx vitest run`
* **Kết quả:** **18/18 test files PASS**, **195/195 tests PASS (100%)**
* **Thời gian chạy:** 9.96 giây

### 3.4. Biên dịch Production (Production Builds)
* **Frontend:** `npm run build` (`tsc && vite build`) ➔ **Thành công (0 lỗi)** trong 10.02 giây.
* **Backend:** `npm run build` (`tsc`) ➔ **Thành công (0 lỗi)**.

---

## 4. BẢO TỒN DỮ LIỆU CƠ SỞ DỮ LIỆU VẬN HÀNH (DATABASE SAFETY)

| Bảng dữ liệu | Số lượng trước chuẩn hóa | Số lượng sau chuẩn hóa | Biến động (Delta) | Trạng thái bảo toàn |
| :--- | :---: | :---: | :---: | :---: |
| **User (Tài khoản)** | 42 | 42 | 0 | **Nguyên vẹn 100%** |
| **RestaurantTable (Bàn ăn)** | 10 | 10 | 0 | **Nguyên vẹn 100%** |
| **MenuItem (Món ăn)** | 230 | 230 | 0 | **Nguyên vẹn 100%** |
| **Order (Đơn hàng)** | 1079 | 1079 | 0 | **Nguyên vẹn 100%** |

Không có bất kỳ thao tác `DROP`, `TRUNCATE`, `migrate reset` hay ghi đè dữ liệu nào trên cơ sở dữ liệu vận hành `restaurant_db`.

# CHECKPOINT 4.2 — GROUP A: MULTI-TAB AUTHENTICATION
## BÁO CÁO NGHIỆM THU KỊCH BẢN KIỂM THỬ XÁC THỰC ĐA TAB (TC-AUTH-01 → TC-AUTH-05)

- **Dự án:** Hệ thống Quản lý Nhà hàng & Đặt bàn Trực tuyến Hương Việt RMS
- **Môi trường:** `restaurant_test_db` | Backend: Port 5000 | Frontend: Port 5173
- **Công cụ thực thi:** Playwright Core (Microsoft Edge Engine)
- **Thời gian nghiệm thu:** 2026-11-28 19:18:13 ICT
- **Tổng số kịch bản:** 5
- **Kết quả:** **5/5 EXECUTED — 5 PASS — 0 FAIL — 0 BLOCKED**

---

### 1. BẢNG TỔNG HỢP KẾT QUẢ KIỂM THỬ NHÓM A

| Test ID | Tên Kịch Bản | Actor / Đối tượng | Kỳ vọng | Thực tế | Trạng thái |
| :--- | :--- | :--- | :--- | :--- | :---: |
| **TC-AUTH-01** | Multi-Tab Session Isolation | 7 Vai trò nhân viên | 7 Tab đăng nhập độc lập, token riêng biệt, không ghi đè | 7 Tab giữ 7 token độc lập trong sessionStorage | **PASS** |
| **TC-AUTH-02** | Independent Refresh & Keep-Alive | Bếp (CHEF) & 6 vai trò khác | F5 Tab Bếp không mất session; 6 tab còn lại hoạt động bình thường | Tab Bếp reload giữ nguyên URL `/kitchen` và token; 6 tab duy trì 200 OK | **PASS** |
| **TC-AUTH-03** | Single Tab Logout Isolation | Bếp (CHEF) & 6 vai trò khác | Đăng xuất Tab Bếp không làm mất session 6 tab còn lại | Tab Bếp về `/login`; 6 tab còn lại tiếp tục gọi `/api/v1/auth/me` đạt 200 OK | **PASS** |
| **TC-AUTH-04** | SessionStorage Token Binding & Cross-Tab Leak Prevention | Toàn bộ 7 vai trò | Không dùng `localStorage`, token lưu tách biệt tại từng `sessionStorage` | `localStorage.getItem('token') === null` trên cả 7 tab; vai trò đúng 100% | **PASS** |
| **TC-AUTH-05** | Expired Token Graceful Handling & Auto-Redirect | Phục vụ (WAITER) | Token hết hạn/giả mạo bị Backend trả về 401; Client chuyển hướng `/login` | Backend trả về 401 Unauthorized; Frontend chuyển hướng an toàn về `/login` | **PASS** |

---

### 2. CHI TIẾT TỪNG KỊCH BẢN VÀ BẰNG CHỨNG THỰC NGHIỆM

#### 2.1. TC-AUTH-01: Multi-Tab Session Isolation (7 Vai trò đồng thời)
- **Mục tiêu:** Xác minh 7 tài khoản thuộc 7 vai trò khác nhau có thể mở và thao tác đồng thời trên 7 tab trong cùng một cửa sổ trình duyệt Edge mà không bị xung đột phiên.
- **Dữ liệu thực thi:**
  1. `admin@huongviet.com` → Super Admin (`/super-admin`)
  2. `quanly@huongviet.com` → Manager (`/admin`)
  3. `letan@huongviet.com` → Receptionist (`/reception`)
  4. `phucvu@huongviet.com` → Waiter (`/waiter`)
  5. `bep@huongviet.com` → Kitchen Chef (`/kitchen`)
  6. `thungan@huongviet.com` → Cashier (`/cashier`)
  7. `kho@huongviet.com` → Inventory Manager (`/inventory`)
- **Bằng chứng thu nhận:**
  - Số tab mở đồng thời: 7.
  - Số lượng token duy nhất phát hiện: 7/7 (không có token trùng lặp).
  - Từng tab truy cập chính xác trang nghiệp vụ tương ứng theo cấu hình RBAC.
- **Đánh giá:** **PASS**

---

#### 2.2. TC-AUTH-02: Independent Refresh & Keep-Alive
- **Mục tiêu:** Kiểm tra khả năng giữ phiên làm việc khi người dùng bấm F5 (Reload) ở một tab bất kỳ mà không ảnh hưởng tới các tab khác.
- **Các bước thực hiện:**
  1. Chọn Tab 5 (CHEF - `bep@huongviet.com`).
  2. Thực hiện `page.reload()` tại Tab 5.
  3. Kiểm tra token và URL của Tab 5 sau khi reload.
  4. Gửi đồng thời request xác thực `GET /api/v1/auth/me` trên 6 tab còn lại.
- **Bằng chứng thu nhận:**
  - Tab Bếp tải lại trang hoàn tất, URL giữ nguyên `/kitchen`, token trước và sau khi reload khớp nhau hoàn toàn (`chefTokenPreserved: true`).
  - 6 tab còn lại (Super Admin, Manager, Receptionist, Waiter, Cashier, Inventory Manager) gửi request đến `/api/v1/auth/me` đều trả về `HTTP 200 OK` (`otherTabsAlive: true`).
- **Đánh giá:** **PASS**

---

#### 2.3. TC-AUTH-03: Single Tab Logout Isolation
- **Mục tiêu:** Xác minh tính năng đăng xuất tại một tab không phát tán sự kiện làm mất phiên (broadcast logout) sang các tab khác.
- **Các bước thực hiện:**
  1. Thực hiện đăng xuất tại Tab Bếp (xóa sessionStorage của tab và chuyển hướng về `/login`).
  2. Kiểm tra trạng thái URL của Tab Bếp: chuyển về `http://localhost:5173/login`.
  3. Kiểm tra token và phiên làm việc của 6 tab còn lại thông qua endpoint `/api/v1/auth/me`.
- **Bằng chứng thu nhận:**
  - Tab Bếp đã về `/login` (`chefLoggedOut: true`).
  - Trạng thái HTTP status code của 6 tab còn lại:
    - Super Admin: `200 OK`
    - Manager: `200 OK`
    - Receptionist: `200 OK`
    - Waiter: `200 OK`
    - Cashier: `200 OK`
    - Inventory Manager: `200 OK`
- **Đánh giá:** **PASS**

---

#### 2.4. TC-AUTH-04: SessionStorage Token Binding & Cross-Tab Leak Prevention
- **Mục tiêu:** Xác minh cơ chế lưu trữ bảo mật loại bỏ hoàn toàn `localStorage` và chỉ sử dụng `sessionStorage` để ngăn chặn token leaking giữa các context tab.
- **Các bước thực hiện:**
  1. Quét bộ nhớ `localStorage` trên tất cả 7 tab mở trong browser context.
  2. Đối chiếu key `token` và `user` trong `sessionStorage` với thông tin vai trò thực tế của tab.
- **Bằng chứng thu nhận:**
  - `localStorage.getItem('token')` trả về `null` trên toàn bộ 7 tab (`localStorageNullChecked: true`).
  - Key `user` trong `sessionStorage` của mỗi tab chứa đúng role và email của tài khoản đang đăng nhập trên tab đó, không xảy ra hiện tượng tab sau ghi đè thông tin tab trước (`sessionStorageRoleIntegrity: true`).
- **Đánh giá:** **PASS**

---

#### 2.5. TC-AUTH-05: Expired Token Graceful Handling & Auto-Redirect
- **Mục tiêu:** Kiểm tra phản ứng của hệ thống khi token hết hạn hoặc bị giả mạo.
- **Các bước thực hiện:**
  1. Tại Tab Waiter, thay thế token trong `sessionStorage` bằng token giả mạo có chữ ký không hợp lệ: `eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJ1c2VySWQiOiJmYWtlIiwiZXhwIjoxNTAwMDAwMDAwfQ.invalid_sig`.
  2. Kích hoạt request gọi API được bảo vệ `GET /api/v1/auth/me`.
  3. Kiểm tra phản hồi từ Backend và hành vi chuyển hướng của Frontend.
- **Bằng chứng thu nhận:**
  - Backend trả về mã lỗi `HTTP 401 Unauthorized` (`tamperedApiStatus: 401`).
  - Client bắt lỗi 401, dọn dẹp session và tự động chuyển hướng an toàn về URL `http://localhost:5173/login` mà không làm ứng dụng bị crash hay màn hình trắng (white screen of death).
- **Đánh giá:** **PASS**

---

### 3. KẾT LUẬN NHÓM A

Kiến trúc xác thực đa tab độc lập (Multi-Tab Session Isolation) trên Hương Việt RMS hoạt động hoàn hảo và đáp ứng toàn diện tiêu chuẩn bảo mật phiên làm việc:
1. Mỗi tab là một phiên hoàn toàn độc lập, cho phép một nhân viên kiêm nhiệm hoặc nhiều nhân viên sử dụng chung máy tính trên các tab khác nhau.
2. Không sử dụng `localStorage` cho token nhằm triệt tiêu hoàn toàn nguy cơ rò rỉ hoặc ghi đè session chéo tab.
3. Đăng xuất, F5 tải lại, hoặc hết hạn phiên trên một tab không gây ảnh hưởng tiêu cực đến các tab còn lại.

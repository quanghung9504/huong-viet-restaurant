# CHECKPOINT 4.1 — MANUAL ACCEPTANCE TEST CASES
## HƯƠNG VIỆT RMS — COMPREHENSIVE END-TO-END VERIFICATION SUITE

**Dự án:** Hệ thống Quản lý Nhà hàng & Đặt bàn Trực tuyến Hương Việt RMS  
**Mục tiêu:** Cung cấp bộ kịch bản kiểm thử chấp nhận thủ công (Manual Test Cases) chi tiết từng bước cho người kiểm thử trực tiếp thao tác trên trình duyệt web qua các tab độc lập.  
**Môi trường thực thi:** Backend: `http://localhost:5000` (`NODE_ENV=test`, `restaurant_test_db`), Frontend: `http://localhost:5173`.  
**Quy tắc điền kết quả:** Người kiểm thử trực tiếp ghi nhận `Actual Result`, đánh dấu `[X] PASS` hoặc `[ ] FAIL` và chụp lại `Evidence` sau khi thực hiện từng bước.  

---

# MỤC LỤC KỊCH BẢN KIỂM THỬ

- **NHÓM A: MULTI-TAB AUTHENTICATION & SESSION ISOLATION (TC-AUTH-01 → TC-AUTH-05)**
- **NHÓM B: RBAC & CÔ LẬP CHI NHÁNH (TC-RBAC-01 → TC-RBAC-06)**
- **NHÓM C: ĐẶT BÀN, ĐIỀU PHỐI BÀN & BẾP KDS (TC-RES-01 → TC-RES-06)**
- **NHÓM D: KHO, ĐƠN MUA HÀNG & TIÊU HAO ĐỊNH MỨC BOM (TC-INV-01 → TC-INV-08)**
- **NHÓM E: THU NGÂN, THANH TOÁN POS, KHUYẾN MÃI & BÁO CÁO (TC-POS-01 → TC-POS-06)**

---

# NHÓM A: MULTI-TAB AUTH & SESSION ISOLATION

---

### TC-AUTH-01: Đăng nhập đồng thời nhiều vai trò trên các Tab trình duyệt khác nhau
* **Mục tiêu:** Xác minh hệ thống hỗ trợ mở nhiều tab cùng lúc với các vai trò khác nhau mà không làm mất phiên hoặc ghi đè phiên của nhau.
* **Tiền điều kiện:** Trình duyệt Chrome/Edge mở mới, Backend và Frontend đang chạy trên Test DB.
* **Tài khoản sử dụng:**
  - Tab 1: `quanly@huongviet.com` / `Admin@123456` (MANAGER)
  - Tab 2: `thungan@huongviet.com` / `Admin@123456` (CASHIER)
  - Tab 3: `bep@huongviet.com` / `Admin@123456` (CHEF)
* **Phạm vi chi nhánh:** HV-Q1 (`branch-001`)
* **Các bước thực hiện:**
  1. Mở Tab 1, truy cập `http://localhost:5173/login`, đăng nhập với tài khoản `quanly@huongviet.com`.
  2. Mở Tab 2 (cùng cửa sổ trình duyệt), truy cập `http://localhost:5173/login`, đăng nhập tài khoản `thungan@huongviet.com`.
  3. Mở Tab 3, truy cập `http://localhost:5173/login`, đăng nhập tài khoản `bep@huongviet.com`.
  4. Quay lại Tab 1, nhấn F5 (Refresh trang).
  5. Quay lại Tab 2, nhấn F5 (Refresh trang).
  6. Quay lại Tab 3, nhấn F5 (Refresh trang).
* **Kết quả mong đợi:**
  - Tab 1 hiển thị giao diện Quản lý (`/manager`), Header ghi: "Trần Thị Bình - Quản lý - HV-Q1".
  - Tab 2 hiển thị giao diện Thu ngân (`/cashier`), Header ghi: "Vũ Thị Giang - Thu ngân - HV-Q1".
  - Tab 3 hiển thị giao diện Bếp KDS (`/kitchen`), Header ghi: "Hoàng Văn Em - Bếp trưởng - HV-Q1".
  - F5 trên từng tab không làm mất phiên, không bị đổi tên hay đổi vai trò sang tab khác.
* **Kết quả thực tế (User điền):**  
  `[ ] .......................................................................................`
* **Trạng thái:** `[ ] PASS   [ ] FAIL   [ ] BLOCKED`
* **Bằng chứng thu thập:** Chụp màn hình 3 tab trình duyệt hiển thị đúng 3 vai trò độc lập sau khi F5.

---

### TC-AUTH-02: Cơ chế Refresh Token độc lập giữa các Tab
* **Mục tiêu:** Đảm bảo khi Access Token của một tab hết hạn hoặc được cấp mới, hệ thống chỉ cập nhật token cho tab đó mà không ảnh hưởng hoặc làm lỗi token của tab khác.
* **Tiền điều kiện:** Tab 1 (Manager) và Tab 2 (Cashier) đang đăng nhập đồng thời.
* **Tài khoản sử dụng:** `quanly@huongviet.com`, `thungan@huongviet.com`
* **Các bước thực hiện:**
  1. Trên Tab 1, mở DevTools (F12) -> Console, gọi lệnh gọi API để kích hoạt Refresh Token hoặc chờ Access Token làm mới ngầm.
  2. Chuyển sang Tab 2, nhấn nút thao tác trên giao diện (ví dụ: bấm xem danh sách hóa đơn).
  3. Kiểm tra xem Tab 2 có bị ngắt kết nối hoặc gặp lỗi `401 Unauthorized` hay không.
* **Kết quả mong đợi:**
  - Token của Tab 1 được làm mới độc lập.
  - Tab 2 tiếp tục hoạt động bình thường, không bị văng đăng nhập.
* **Kết quả thực tế (User điền):**  
  `[ ] .......................................................................................`
* **Trạng thái:** `[ ] PASS   [ ] FAIL   [ ] BLOCKED`
* **Bằng chứng thu thập:** Network tab không xuất hiện lỗi 401 trên Tab 2 khi Tab 1 làm mới token.

---

### TC-AUTH-03: Cách ly đăng xuất đơn tab (Single Tab Logout Isolation)
* **Mục tiêu:** Khi đăng xuất trên Tab 1, các Tab 2 và Tab 3 vẫn tiếp tục duy trì phiên làm việc độc lập.
* **Tiền điều kiện:** Đang mở đồng thời 3 tab: Tab 1 (Manager), Tab 2 (Cashier), Tab 3 (Chef).
* **Các bước thực hiện:**
  1. Trên Tab 1 (Manager), nhấn vào Menu người dùng -> Nhấn nút "Đăng xuất".
  2. Quan sát chuyển hướng trên Tab 1 về trang `/login`.
  3. Chuyển sang Tab 2 (Cashier), thực hiện tải lại dữ liệu hoặc nhấn xem một bàn ăn.
  4. Chuyển sang Tab 3 (Chef), thực hiện đổi trạng thái một đơn món trên KDS.
* **Kết quả mong đợi:**
  - Tab 1 đăng xuất thành công và xóa thông tin phiên của Quản lý.
  - Tab 2 (Cashier) và Tab 3 (Chef) vẫn giữ nguyên trạng thái đăng nhập, thực hiện thao tác bình thường không bị đẩy ra login.
* **Kết quả thực tế (User điền):**  
  `[ ] .......................................................................................`
* **Trạng thái:** `[ ] PASS   [ ] FAIL   [ ] BLOCKED`
* **Bằng chứng thu thập:** Chụp màn hình Tab 1 ở màn hình Login trong khi Tab 2 và Tab 3 vẫn ở giao diện nghiệp vụ.

---

### TC-AUTH-04: Lưu trữ Token phân lập giữa SessionStorage và LocalStorage
* **Mục tiêu:** Kiểm tra kiến trúc lưu trữ token phía Client đảm bảo token phiên được giữ trong `sessionStorage` của từng tab, tránh xung đột lưu trữ chung.
* **Tiền điều kiện:** Đang đăng nhập trên 2 tab với 2 tài khoản khác nhau.
* **Các bước thực hiện:**
  1. Mở Tab 1, mở DevTools -> Application -> Session Storage -> `http://localhost:5173`.
  2. Kiểm tra các key lưu trữ token (ví dụ: `auth_token`, `user_session`).
  3. Mở Tab 2, kiểm tra Session Storage tương tự.
  4. So sánh giá trị token giữa Tab 1 và Tab 2.
* **Kết quả mong đợi:**
  - Mỗi tab lưu một access token riêng biệt tương ứng với User ID của vai trò đó.
  - Không có hiện tượng tab này ghi đè đè token của tab kia vào `localStorage`.
* **Kết quả thực tế (User điền):**  
  `[ ] .......................................................................................`
* **Trạng thái:** `[ ] PASS   [ ] FAIL   [ ] BLOCKED`
* **Bằng chứng thu thập:** Ảnh chụp Session Storage trên 2 tab cho thấy 2 token khác nhau.

---

### TC-AUTH-05: Gắn kết Header Token với API Request (Bearer Token Binding)
* **Mục tiêu:** Đảm bảo mọi request gửi từ Client lên Backend đều gắn đúng Header `Authorization: Bearer <token>` tương ứng với vai trò của tab đó.
* **Tiền điều kiện:** Đang đăng nhập trên Tab 1 (Cashier).
* **Các bước thực hiện:**
  1. Mở DevTools -> Network -> Lọc `Fetch/XHR`.
  2. Bấm vào bất kỳ chức năng nào tạo request API (ví dụ: lấy danh sách bàn).
  3. Chọn request API vừa gọi -> Xem mục Request Headers.
* **Kết quả mong đợi:**
  - Request Headers có: `Authorization: Bearer eyJhbGci...`
  - Backend giải mã thành công `req.user.role === 'CASHIER'` và `req.user.branchId === 'branch-001'`.
* **Kết quả thực tế (User điền):**  
  `[ ] .......................................................................................`
* **Trạng thái:** `[ ] PASS   [ ] FAIL   [ ] BLOCKED`
* **Bằng chứng thu thập:** Chụp Request Headers có gắn Bearer Token hợp lệ.

---

# NHÓM B: PHÂN QUYỀN RBAC & CÔ LẬP CHI NHÁNH

---

### TC-RBAC-01: Chặn truy cập trái quyền qua URL trực tiếp (Frontend Route Guard)
* **Mục tiêu:** Nhân viên Thu ngân không thể truy cập các trang nhạy cảm của Quản lý Kho hoặc Quản trị Chuỗi bằng cách gõ trực tiếp URL.
* **Tiền điều kiện:** Đang đăng nhập tài khoản Thu ngân (`thungan@huongviet.com`) trên Tab 1.
* **Các bước thực hiện:**
  1. Trên thanh địa chỉ trình duyệt của Tab 1, gõ trực tiếp: `http://localhost:5173/admin/branches`.
  2. Quan sát phản ứng của Router.
  3. Gõ tiếp URL: `http://localhost:5173/inventory/stocktake`.
  4. Quan sát phản ứng của Router.
* **Kết quả mong đợi:**
  - Hệ thống lập tức chặn truy cập, không hiển thị dữ liệu quản trị/kho.
  - Người dùng được chuyển hướng về trang chủ Thu ngân (`/cashier`) hoặc trang thông báo `403 Unauthorized`.
* **Kết quả thực tế (User điền):**  
  `[ ] .......................................................................................`
* **Trạng thái:** `[ ] PASS   [ ] FAIL   [ ] BLOCKED`
* **Bằng chứng thu thập:** Ảnh chụp màn hình điều hướng chuyển hướng chặn quyền.

---

### TC-RBAC-02: Backend từ chối API trái quyền với mã lỗi 403 Forbidden
* **Mục tiêu:** Kiểm tra lớp bảo vệ Backend RBAC Middleware ngăn chặn triệt để các lệnh API gọi sai quyền dù có bypass giao diện.
* **Tiền điều kiện:** Đăng nhập với tài khoản Phục vụ bàn (`phucvu@huongviet.com`).
* **Các bước thực hiện:**
  1. Mở DevTools Console trên tab của Phục vụ bàn.
  2. Dùng lệnh `fetch` gửi request duyệt đơn nhập hàng PO:
     ```javascript
     fetch('/api/inventory/purchase-orders/po-test-id/approve', {
       method: 'POST',
       headers: {
         'Authorization': `Bearer ${sessionStorage.getItem('access_token') || ''}`,
         'Content-Type': 'application/json'
       }
     }).then(res => console.log('HTTP Status:', res.status));
     ```
  3. Kiểm tra mã phản hồi HTTP trên Console và Network.
* **Kết quả mong đợi:**
  - Backend trả về mã lỗi HTTP `403 Forbidden`.
  - Thân phản hồi JSON ghi rõ: lỗi không đủ quyền hạn (Insufficient permissions).
* **Kết quả thực tế (User điền):**  
  `[ ] .......................................................................................`
* **Trạng thái:** `[ ] PASS   [ ] FAIL   [ ] BLOCKED`
* **Bằng chứng thu thập:** Console DevTools ghi nhận Status 403 Forbidden.

---

### TC-RBAC-03: Cô lập dữ liệu giữa Chi nhánh Q1 và Chi nhánh Q3 (Cross-Branch Isolation)
* **Mục tiêu:** Quản lý Chi nhánh Q1 không thể xem hoặc chỉnh sửa danh sách bàn, đơn hàng thuộc Chi nhánh Q3.
* **Tiền điều kiện:** Đăng nhập tài khoản Quản lý Q1 (`quanly@huongviet.com`) trên Tab 1.
* **Các bước thực hiện:**
  1. Trên Tab 1, truy cập mục Quản lý Bàn ăn (`/reception` hoặc `/manager/tables`).
  2. Quan sát danh sách bàn hiển thị trên màn hình.
  3. Kiểm tra xem bàn `E2E-T3` (thuộc Chi nhánh Q3) có xuất hiện hay không.
  4. Mở DevTools Console, gửi request cập nhật trạng thái bàn của Q3:
     `PATCH /api/tables/7d6b2bbd-337e-4862-b255-3b96951693d7/status` (ID của bàn `E2E-T3`).
* **Kết quả mong đợi:**
  - Giao diện Q1 chỉ hiển thị các bàn thuộc HV-Q1 (B01-B05, SV-01-SV-03, VIP-01-VIP-02).
  - Bàn `E2E-T3` của HV-Q3 hoàn toàn không hiển thị.
  - Request cập nhật bàn của chi nhánh khác bị Backend chặn với lỗi `403 Forbidden` hoặc `404 Not Found`.
* **Kết quả thực tế (User điền):**  
  `[ ] .......................................................................................`
* **Trạng thái:** `[ ] PASS   [ ] FAIL   [ ] BLOCKED`
* **Bằng chứng thu thập:** Sơ đồ bàn Q1 không có bàn Q3; request API cross-branch bị từ chối 403/404.

---

### TC-RBAC-04: Cô lập tồn kho chi nhánh (Branch Inventory Isolation)
* **Mục tiêu:** Thủ kho Q1 (`kho@huongviet.com`) chỉ xem và quản lý tồn kho tại kho HV-Q1, không thể can thiệp số lượng kho HV-Q3.
* **Tiền điều kiện:** Đăng nhập tài khoản Thủ kho (`kho@huongviet.com`) trên Tab 1.
* **Các bước thực hiện:**
  1. Truy cập mục Tồn kho chi nhánh (`/inventory/stock`).
  2. Kiểm tra bộ lọc chi nhánh: Chi nhánh mặc định là HV-Q1 và bị khóa (disabled) hoặc chỉ hiển thị kho HV-Q1.
  3. Thử gửi request API truy vấn tồn kho của HV-Q3:
     `GET /api/inventory/branches/branch-002/stock`.
* **Kết quả mong đợi:**
  - Giao diện hiển thị danh mục tồn kho của 745 bản ghi kho Q1.
  - Lệnh truy vấn kho Q3 của thủ kho Q1 bị Backend từ chối `403 Forbidden` do vi phạm branch scope.
* **Kết quả thực tế (User điền):**  
  `[ ] .......................................................................................`
* **Trạng thái:** `[ ] PASS   [ ] FAIL   [ ] BLOCKED`
* **Bằng chứng thu thập:** Màn hình tồn kho hiển thị đúng nhãn kho HV-Q1.

---

### TC-RBAC-05: Toàn quyền Quản trị Chuỗi (SUPER_ADMIN Global Switching)
* **Mục tiêu:** Super Admin có quyền chuyển đổi góc nhìn giữa toàn chuỗi, HV-Q1 và HV-Q3 để kiểm tra dữ liệu và xem nhật ký kiểm toán (Audit Log).
* **Tiền điều kiện:** Đăng nhập tài khoản `admin@huongviet.com` / `Admin@123456` (SUPER_ADMIN) trên Tab 1.
* **Các bước thực hiện:**
  1. Truy cập giao diện Quản trị (`/admin`).
  2. Trên thanh công cụ trên cùng, chọn Dropdown "Chi nhánh":
     - Chuyển sang "Chi nhánh Quận 1 (HV-Q1)".
     - Chuyển sang "Chi nhánh Quận 3 (HV-Q3)".
  3. Truy cập mục Báo cáo Doanh thu chuỗi (`/admin/reports` hoặc `/reports/revenue`).
  4. Truy cập mục Nhật ký Kiểm toán hệ thống (`/admin/audit-logs`).
* **Kết quả mong đợi:**
  - Super Admin chuyển đổi mượt mà giữa các chi nhánh mà không bị chặn.
  - Xem được tổng doanh thu gộp của cả 2 chi nhánh cũng như từng chi nhánh riêng biệt.
  - Xem được toàn bộ lịch sử thao tác của các nhân viên trên toàn hệ thống.
* **Kết quả thực tế (User điền):**  
  `[ ] .......................................................................................`
* **Trạng thái:** `[ ] PASS   [ ] FAIL   [ ] BLOCKED`
* **Bằng chứng thu thập:** Ảnh chụp màn hình Super Admin chuyển đổi chi nhánh xem báo cáo tổng hợp.

---

### TC-RBAC-06: Cô lập kênh phát thông báo Socket.IO theo Chi nhánh (Branch Rooms)
* **Mục tiêu:** Sự kiện tạo đơn hoặc gọi món mới tại HV-Q1 chỉ gửi về KDS và bồi bàn của HV-Q1, không làm nhiễu KDS của HV-Q3.
* **Tiền điều kiện:**
  - Tab 1: Bếp trưởng HV-Q1 (`bep@huongviet.com`) tại màn hình KDS (`/kitchen`).
  - Mở Tab 2: Quản lý hoặc nhân viên HV-Q3 trên trình duyệt khác.
* **Các bước thực hiện:**
  1. Tạo một đơn gọi món tại HV-Q1 (ví dụ tại bàn B04).
  2. Quan sát KDS tại Tab 1 (Bếp Q1).
  3. Quan sát KDS tại Tab 2 (Bếp Q3).
* **Kết quả mong đợi:**
  - KDS Tab 1 (Q1) nhận ticket món ăn tức thời qua Socket.IO phòng `branch:branch-001` (chuông reo / hiển thị thẻ mới).
  - KDS Tab 2 (Q3) hoàn toàn không nhận được ticket này (phòng Socket `branch:branch-002` cô lập).
* **Kết quả thực tế (User điền):**  
  `[ ] .......................................................................................`
* **Trạng thái:** `[ ] PASS   [ ] FAIL   [ ] BLOCKED`
* **Bằng chứng thu thập:** Màn hình KDS Q1 có ticket, KDS Q3 trống không bị ảnh hưởng.

---

# NHÓM C: ĐẶT BÀN, ĐIỀU PHỐI BÀN & BẾP KDS

---

### TC-RES-01: Khách hàng gửi yêu cầu Đặt bàn Trực tuyến (Online Reservation)
* **Mục tiêu:** Xác minh luồng khách hàng đặt bàn trực tuyến qua Cổng khách hàng thành công.
* **Tiền điều kiện:** Tab 1 mở trang Đặt bàn cho Khách hàng (`http://localhost:5173/booking`), đăng nhập bằng `khachhang@gmail.com`.
* **Các thông số đầu vào:**
  - Chi nhánh: Hương Việt - Chi nhánh Quận 1 (HV-Q1)
  - Số lượng khách: 4 người
  - Thời gian đặt: Ngày hiện tại, khung giờ 19:00
  - Ghi chú: "Bàn gần cửa sổ, tiệc kỷ niệm gia đình"
* **Các bước thực hiện:**
  1. Điền các trường thông tin theo thông số đầu vào.
  2. Nhấn nút "Xác nhận đặt bàn".
  3. Kiểm tra thông báo kết quả trên giao diện.
* **Kết quả mong đợi:**
  - Hệ thống thông báo "Đặt bàn thành công! Mã đặt bàn của bạn là RES-XXXX".
  - Yêu cầu được lưu vào hệ thống ở trạng thái `CONFIRMED` hoặc `PENDING`.
* **Kết quả thực tế (User điền):**  
  `[ ] .......................................................................................`
* **Trạng thái:** `[ ] PASS   [ ] FAIL   [ ] BLOCKED`
* **Bằng chứng thu thập:** Chụp màn hình thông báo đặt bàn thành công có mã đơn đặt.

---

### TC-RES-02: Lễ tân tiếp nhận, xếp bàn và Nhận khách (Check-in Reservation)
* **Mục tiêu:** Lễ tân xem danh sách đặt bàn, gán bàn phù hợp và thực hiện Check-in đón khách vào bàn.
* **Tiền điều kiện:** Đang mở Tab 2 đăng nhập tài khoản Lễ tân (`letan@huongviet.com`). Đơn đặt bàn từ TC-RES-01 đã được tạo.
* **Các bước thực hiện:**
  1. Trên Tab 2, vào mục Lễ tân (`/reception`).
  2. Tìm đơn đặt bàn vừa tạo từ TC-RES-01 trong danh sách "Lịch đặt hôm nay".
  3. Nhấn nút "Nhận khách (Check-in)".
  4. Chọn bàn trống phù hợp với số lượng khách (Ví dụ: chọn bàn `B04` - Sức chứa 6 khách).
  5. Xác nhận Check-in.
* **Kết quả mong đợi:**
  - Trạng thái đơn đặt bàn chuyển thành `CHECKED_IN`.
  - Trạng thái bàn `B04` trên sơ đồ chuyển từ màu xanh (`AVAILABLE`) sang màu đỏ/vàng (`OCCUPIED`).
  - Một phiên phục vụ (`ServiceSession`) mới được tạo tự động cho bàn `B04`.
* **Kết quả thực tế (User điền):**  
  `[ ] .......................................................................................`
* **Trạng thái:** `[ ] PASS   [ ] FAIL   [ ] BLOCKED`
* **Bằng chứng thu thập:** Sơ đồ bàn hiển thị bàn B04 chuyển sang trạng thái OCCUPIED (Đang có khách).

---

### TC-RES-03: Khách vãng lai vào nhà hàng và Khóa bàn tức thời (Walk-in Table Locking)
* **Mục tiêu:** Lễ tân đón khách vào trực tiếp không qua đặt trước, hệ thống khóa bàn ngay lập tức tránh xung đột xếp trùng bàn.
* **Tiền điều kiện:** Mở Tab 2 (Lễ tân), bàn `B01` đang ở trạng thái `AVAILABLE`.
* **Các bước thực hiện:**
  1. Nhấp trực tiếp vào bàn `B01` trên Sơ đồ bàn 2D.
  2. Chọn hành động "Mở bàn cho khách vãng lai (Walk-in)".
  3. Nhập số khách: 2 người -> Nhấn "Mở bàn".
* **Kết quả mong đợi:**
  - Bàn `B01` lập tức đổi trạng thái sang `OCCUPIED`.
  - Giao diện của các nhân viên khác (Phục vụ bàn, Thu ngân) cập nhật tức thời qua Socket.IO bàn `B01` đã có khách.
* **Kết quả thực tế (User điền):**  
  `[ ] .......................................................................................`
* **Trạng thái:** `[ ] PASS   [ ] FAIL   [ ] BLOCKED`
* **Bằng chứng thu thập:** Bàn B01 đổi màu hiển thị đang phục vụ, phiên phục vụ được tạo.

---

### TC-RES-04: Phục vụ bàn / QR gọi món tại bàn (Order Creation)
* **Mục tiêu:** Phục vụ bàn tạo đơn gọi món cho bàn `B04` vừa check-in.
* **Tiền điều kiện:** Mở Tab 3 đăng nhập Phục vụ bàn (`phucvu@huongviet.com`). Bàn `B04` đang có khách.
* **Các món gọi thử nghiệm:**
  - 1 x Cơm Chiên Hải Sản Trái Thơm (`CM-01`, 145,000 VND)
  - 1 x Món Bò Lúc Lắc Test v1.9.6 (`ITEM-V196-PAY`, 200,000 VND - Món có định mức BOM)
* **Các bước thực hiện:**
  1. Trên Tab 3, vào mục Phục vụ (`/waiter`), chọn bàn `B04`.
  2. Chọn các món ăn nêu trên từ thực đơn đưa vào giỏ hàng.
  3. Thêm ghi chú: "Ít cay, không hành tây".
  4. Nhấn nút "Gửi order xuống Bếp".
* **Kết quả mong đợi:**
  - Đơn món (`Order`) được tạo thành công với trạng thái `PENDING`.
  - Tổng tiền dự tính của bàn hiển thị 345,000 VND.
  - Thông báo âm thanh/visual gửi thành công xuống hệ thống Bếp KDS.
* **Kết quả thực tế (User điền):**  
  `[ ] .......................................................................................`
* **Trạng thái:** `[ ] PASS   [ ] FAIL   [ ] BLOCKED`
* **Bằng chứng thu thập:** Đơn gọi món xuất hiện trên danh sách Order của bàn B04 với 2 món ăn.

---

### TC-RES-05: Màn hình Bếp KDS cập nhật tiến độ chế biến (KDS Real-Time Lifecycle)
* **Mục tiêu:** Bếp trưởng nhận ticket theo thời gian thực và chuyển trạng thái từ Chờ nấu -> Đang nấu -> Nấu xong.
* **Tiền điều kiện:** Mở Tab 4 đăng nhập Bếp trưởng (`bep@huongviet.com`) tại `/kitchen`. Đơn món từ TC-RES-04 đã được gửi.
* **Các bước thực hiện:**
  1. Quan sát Ticket món ăn của bàn `B04` xuất hiện tại cột "Chờ chế biến (PENDING)".
  2. Bấm vào nút "Bắt đầu nấu" của món `ITEM-V196-PAY`.
  3. Quan sát ticket chuyển sang cột "Đang nấu (COOKING)".
  4. Bấm tiếp nút "Nấu xong (Sẵn sàng phục vụ)".
  5. Quan sát ticket chuyển sang cột "Đã hoàn thành (READY)".
* **Kết quả mong đợi:**
  - Trạng thái chuyển đổi mượt mà theo đúng vòng đời: `PENDING` -> `COOKING` -> `READY`.
  - Thời gian bắt đầu nấu và thời gian hoàn thành được ghi nhận chính xác.
* **Kết quả thực tế (User điền):**  
  `[ ] .......................................................................................`
* **Trạng thái:** `[ ] PASS   [ ] FAIL   [ ] BLOCKED`
* **Bằng chứng thu thập:** Ảnh chụp KDS hiển thị món ăn chuyển từ cột PENDING sang COOKING rồi READY.

---

### TC-RES-06: Phục vụ bưng món lên bàn (Mark Item Served)
* **Mục tiêu:** Phục vụ bàn nhận thông báo món đã sẵn sàng từ Bếp và xác nhận đã phục vụ lên bàn.
* **Tiền điều kiện:** Món ăn của bàn `B04` đang ở trạng thái `READY` trên Tab 3 (Phục vụ).
* **Các bước thực hiện:**
  1. Trên Tab 3, xem danh sách món cần phục vụ của bàn `B04`.
  2. Nhấn nút "Đã bưng món (SERVED)".
* **Kết quả mong đợi:**
  - Trạng thái món ăn chuyển sang `SERVED`.
  - Trên KDS món ăn biến mất khỏi danh sách chờ phục vụ hoặc hiển thị trong lịch sử hoàn thành.
* **Kết quả thực tế (User điền):**  
  `[ ] .......................................................................................`
* **Trạng thái:** `[ ] PASS   [ ] FAIL   [ ] BLOCKED`
* **Bằng chứng thu thập:** Trạng thái order item hiển thị SERVED trên giao diện Phục vụ bàn.

---

# NHÓM D: KHO, ĐƠN MUA HÀNG & TIÊU HAO ĐỊNH MỨC BOM

---

### TC-INV-01: Thủ kho lập Đơn Mua Hàng dự trù (Create Purchase Order)
* **Mục tiêu:** Thủ kho phát hiện nguyên liệu sắp hết và tạo Đơn Mua Hàng gửi cấp quản lý phê duyệt.
* **Tiền điều kiện:** Mở Tab 5 đăng nhập Thủ kho (`kho@huongviet.com`) tại `/inventory`.
* **Thông tin đơn mua:**
  - Nhà cung cấp: `Công Ty Nông Sản Sạch Đà Lạt Organic` (`sup-001`)
  - Nguyên liệu: Chọn nguyên liệu bất kỳ (ví dụ: `ING-V196-PAY-BOM` hoặc Thịt Bò Tươi)
  - Số lượng dự kiến: 20 kg
  - Đơn giá dự kiến: 250,000 VND/kg
* **Các bước thực hiện:**
  1. Vào mục "Đơn mua hàng (PO)" -> Nhấn nút "Tạo đơn PO mới".
  2. Chọn Nhà cung cấp `sup-001`.
  3. Thêm dòng nguyên liệu với số lượng 20 và đơn giá 250,000.
  4. Nhấn nút "Gửi phê duyệt".
* **Kết quả mong đợi:**
  - Đơn PO được tạo thành công với mã dạng `PO-202611-XXXX`.
  - Trạng thái đơn PO là `PENDING_APPROVAL` (Chờ duyệt).
  - Tồn kho thực tế trong `BranchInventory` chưa thay đổi ở bước này.
* **Kết quả thực tế (User điền):**  
  `[ ] .......................................................................................`
* **Trạng thái:** `[ ] PASS   [ ] FAIL   [ ] BLOCKED`
* **Bằng chứng thu thập:** Mã đơn PO mới tạo xuất hiện trong bảng ở trạng thái PENDING_APPROVAL.

---

### TC-INV-02: Quản lý chi nhánh phê duyệt Đơn PO (4-Eyes Level 1 Approval)
* **Mục tiêu:** Áp dụng quy tắc 4-Mắt (4-Eyes Principle Level 1) - Người tạo không thể tự duyệt, Quản lý phải là người thẩm định và duyệt đơn.
* **Tiền điều kiện:** Đơn PO vừa tạo ở TC-INV-01. Mở Tab 1 đăng nhập Quản lý Chi nhánh (`quanly@huongviet.com`).
* **Các bước thực hiện:**
  1. Trên Tab 1 (Quản lý), vào mục "Phê duyệt đơn mua hàng" (`/manager/approvals` hoặc `/inventory/po`).
  2. Mở chi tiết đơn PO vừa tạo.
  3. Nhấn nút "Phê duyệt đơn PO (Approve)".
* **Kết quả mong đợi:**
  - Đơn PO chuyển trạng thái thành `APPROVED`.
  - Hệ thống ghi nhận `approvedById` là ID của Quản lý Trần Thị Bình.
* **Kết quả thực tế (User điền):**  
  `[ ] .......................................................................................`
* **Trạng thái:** `[ ] PASS   [ ] FAIL   [ ] BLOCKED`
* **Bằng chứng thu thập:** Chi tiết đơn PO hiển thị trạng thái APPROVED kèm thông tin người phê duyệt.

---

### TC-INV-03: Nhập kho hàng về và Tăng số lượng BranchInventory (PO Goods Receipt)
* **Mục tiêu:** Thủ kho nhận hàng thực tế từ Nhà cung cấp, kiểm đếm và xác nhận nhập kho, số lượng tồn kho chi nhánh tăng ngay lập tức.
* **Tiền điều kiện:** Đơn PO đã ở trạng thái `APPROVED`. Mở Tab 5 (Thủ kho).
* **Các bước thực hiện:**
  1. Ghi lại số lượng tồn kho hiện tại của nguyên liệu vừa mua trong `BranchInventory`.
  2. Mở đơn PO đã duyệt -> Nhấn nút "Tạo phiếu nhập kho (Receive Goods)".
  3. Nhập số lượng thực nhận: 20 kg.
  4. Nhấn nút "Hoàn tất nhập kho".
* **Kết quả mong đợi:**
  - Phiếu nhập kho (`PurchaseOrderReceipt`) được tạo thành công.
  - Đơn PO chuyển trạng thái thành `COMPLETED` (hoặc `PARTIALLY_RECEIVED` nếu nhận thiếu).
  - Bản ghi `BranchInventory` của chi nhánh HV-Q1 cho nguyên liệu đó tăng đúng 20 kg.
  - Một bản ghi `InventoryMovement` loại `IMPORT_PURCHASE` được ghi nhận vào nhật ký.
* **Kết quả thực tế (User điền):**  
  `[ ] .......................................................................................`
* **Trạng thái:** `[ ] PASS   [ ] FAIL   [ ] BLOCKED`
* **Bằng chứng thu thập:** Số lượng tồn kho trên giao diện tăng lên tương ứng với số lượng nhập.

---

### TC-INV-04: Tự động trừ tồn kho theo Định mức BOM khi Bếp chuyển trạng thái COOKING
* **Mục tiêu:** Xác minh khi Bếp chuyển trạng thái món sang `COOKING`, hệ thống tự động trừ kho nguyên liệu cấu thành theo công thức BOM.
* **Tiền điều kiện:** Món `Món Bò Lúc Lắc Test v1.9.6` (`ITEM-V196-PAY`) có định mức BOM gồm 0.5 kg `ING-V196-PAY-BOM`.
* **Các bước thực hiện:**
  1. Xem và ghi lại tồn kho khả dụng hiện tại của nguyên liệu `ING-V196-PAY-BOM` tại kho HV-Q1 (ví dụ: $S_0$).
  2. Tại Tab Bếp KDS, khi chuyển món `ITEM-V196-PAY` từ `PENDING` sang `COOKING` (như đã làm ở TC-RES-05).
  3. Quay lại màn hình Tồn kho của Thủ kho, nhấn tải lại dữ liệu.
* **Kết quả mong đợi:**
  - Tồn kho khả dụng của `ING-V196-PAY-BOM` giảm chính xác 0.5 kg ($S_1 = S_0 - 0.5$).
  - Bảng `InventoryMovement` sinh ra một bản ghi loại `EXPORT_KITCHEN` liên kết với Order Item tương ứng.
* **Kết quả thực tế (User điền):**  
  `[ ] .......................................................................................`
* **Trạng thái:** `[ ] PASS   [ ] FAIL   [ ] BLOCKED`
* **Bằng chứng thu thập:** Nhật ký chuyển động kho ghi nhận phát sinh EXPORT_KITCHEN giảm đúng định mức.

---

### TC-INV-05: Hủy món khi đang nấu và Ghi nhận Hao hụt Phế phẩm (EXPORT_SPOILAGE)
* **Mục tiêu:** Khi món ăn đang chế biến bị cháy hỏng hoặc khách hủy ngang, Bếp hủy món và hệ thống ghi nhận hao hụt vào phế phẩm chứ không hoàn lại kho nguyên liệu sống.
* **Tiền điều kiện:** Một món ăn có định mức BOM đang ở trạng thái `COOKING` trên màn hình KDS.
* **Các bước thực hiện:**
  1. Trên KDS (Tab Bếp), chọn món đang nấu -> Nhấn nút "Hủy chế biến / Báo hỏng".
  2. Chọn lý do: "Món ăn bị cháy / hỏng trong quá trình nấu".
  3. Xác nhận hủy.
* **Kết quả mong đợi:**
  - Món ăn trên Order chuyển sang trạng thái `CANCELLED`.
  - Tồn kho không được cộng ngược lại kho nguyên liệu tươi sống.
  - Hệ thống ghi nhận một chuyển động kho loại `EXPORT_SPOILAGE` (Xuất phế phẩm/hao hụt) có gắn kèm lý do để phục vụ kiểm toán tài chính.
* **Kết quả thực tế (User điền):**  
  `[ ] .......................................................................................`
* **Trạng thái:** `[ ] PASS   [ ] FAIL   [ ] BLOCKED`
* **Bằng chứng thu thập:** Nhật ký kho có dòng EXPORT_SPOILAGE ghi nhận hao hụt chế biến.

---

### TC-INV-06: Ngăn chặn tự ý mượn hàng chéo chi nhánh (Cross-Branch Borrowing Prevention)
* **Mục tiêu:** Kho Q1 hết hàng không được tự ý xuất kho từ kho Q3 khi chưa có lệnh điều chuyển kho (Inter-Branch Transfer) được duyệt.
* **Tiền điều kiện:** Đăng nhập Thủ kho Q1 (`kho@huongviet.com`).
* **Các bước thực hiện:**
  1. Thử tạo phiếu xuất kho nhưng chọn đích trừ kho là chi nhánh HV-Q3.
  2. Thử gọi API xuất kho từ chi nhánh khác:
     `POST /api/inventory/branches/branch-002/movements`
* **Kết quả mong đợi:**
  - Giao diện không cho phép chọn kho chi nhánh khác.
  - API trả về lỗi `403 Forbidden` - Người dùng chỉ có quyền tác động vào kho được gán.
* **Kết quả thực tế (User điền):**  
  `[ ] .......................................................................................`
* **Trạng thái:** `[ ] PASS   [ ] FAIL   [ ] BLOCKED`
* **Bằng chứng thu thập:** Báo lỗi từ chối quyền hạn khi cố gắng xuất kho chi nhánh khác.

---

### TC-INV-07: Đóng băng vận hành kho khi bắt đầu Kiểm kê (Operational Freeze Invariant)
* **Mục tiêu:** Trong thời gian diễn ra kiểm kê (`COUNTING`), toàn bộ thao tác nhập/xuất/điều chỉnh kho của chi nhánh đó phải bị chặn (Đóng băng vận hành) để đảm bảo số liệu chốt sổ không bị lệch.
* **Tiền điều kiện:** Mở Tab 5 (Thủ kho HV-Q1).
* **Các bước thực hiện:**
  1. Vào mục "Kiểm kê kho (Stocktake)" -> Nhấn "Bắt đầu kỳ kiểm kê mới".
  2. Đặt phiên kiểm kê sang trạng thái `COUNTING`.
  3. Thử tạo một phiếu nhập kho hoặc xuất kho nguyên liệu tại HV-Q1.
* **Kết quả mong đợi:**
  - Thao tác ghi kho bị hệ thống từ chối kèm thông báo lỗi: "Kho đang trong phiên kiểm kê (Operational Freeze), tạm thời không thể nhập/xuất kho!".
* **Kết quả thực tế (User điền):**  
  `[ ] .......................................................................................`
* **Trạng thái:** `[ ] PASS   [ ] FAIL   [ ] BLOCKED`
* **Bằng chứng thu thập:** Thông báo lỗi Operational Freeze khi cố gắng nhập xuất kho trong lúc kiểm kê.

---

### TC-INV-08: Quy trình Phê duyệt và Chốt sổ Kiểm kê 4-Mắt (Stocktake 4-Eyes Workflow)
* **Mục tiêu:** Thủ kho nạp số đếm, Quản lý chi nhánh duyệt số chênh lệch, và Super Admin là người chốt sổ cuối cùng (POSTED).
* **Tiền điều kiện:** Phiên kiểm kê đang ở trạng thái `COUNTING`.
* **Các bước thực hiện:**
  1. Tab Thủ kho: Nhập số liệu đếm thực tế -> Nhấn "Gửi thẩm định (SUBMIT)".
  2. Tab Quản lý: Đăng nhập `quanly@huongviet.com`, xem chênh lệch -> Nhấn "Phê duyệt kiểm kê (APPROVE)".
  3. Tab Super Admin: Đăng nhập `admin@huongviet.com`, mở phiên kiểm kê đã duyệt -> Nhấn "Chốt sổ & Cân bằng tồn kho (POST)".
* **Kết quả mong đợi:**
  - Phiên kiểm kê chuyển tuần tự: `COUNTING` -> `SUBMITTED` -> `APPROVED` -> `POSTED`.
  - Tồn kho `BranchInventory` tự động điều chỉnh cân bằng theo số kiểm kê thực tế.
  - Lệnh đóng băng Operational Freeze được giải phóng, kho trở lại trạng thái bình thường.
* **Kết quả thực tế (User điền):**  
  `[ ] .......................................................................................`
* **Trạng thái:** `[ ] PASS   [ ] FAIL   [ ] BLOCKED`
* **Bằng chứng thu thập:** Phiên kiểm kê đạt trạng thái POSTED, tồn kho được cân bằng chính xác.

---

# NHÓM E: THU NGÂN, THANH TOÁN POS, KHUYẾN MÃI & BÁO CÁO

---

### TC-POS-01: Tính tiền bàn, Tổng hợp món và Tính thuế VAT (Bill Calculation)
* **Mục tiêu:** Thu ngân kiểm tra hóa đơn tạm tính của bàn `B04`, hệ thống tổng hợp chính xác tiền món và thuế VAT 8% hoặc 10%.
* **Tiền điều kiện:** Mở Tab 2 đăng nhập Thu ngân (`thungan@huongviet.com`) tại `/cashier`. Bàn `B04` đã dùng các món ở TC-RES-04.
* **Các bước thực hiện:**
  1. Trên màn hình Thu ngân POS, chọn bàn `B04`.
  2. Kiểm tra danh sách món:
     - 1 x Cơm Chiên Hải Sản Trái Thơm: 145,000 VND
     - 1 x Món Bò Lúc Lắc Test v1.9.6: 200,000 VND
  3. Kiểm tra mục tổng tiền hàng: 345,000 VND.
  4. Kiểm tra tiền thuế VAT (nếu có cấu hình) và phí dịch vụ.
* **Kết quả mong đợi:**
  - Tổng số tiền tạm tính hiển thị chính xác từng dòng món ăn, không làm tròn sai lệch.
  - Bảng kê thể hiện rõ Subtotal, Thuế VAT và Tiền thanh toán cuối cùng.
* **Kết quả thực tế (User điền):**  
  `[ ] .......................................................................................`
* **Trạng thái:** `[ ] PASS   [ ] FAIL   [ ] BLOCKED`
* **Bằng chứng thu thập:** Màn hình POS hiển thị bảng kê chi tiết bàn B04 với tổng tiền 345,000 VND.

---

### TC-POS-02: Áp dụng Mã giảm giá / Voucher hợp lệ (Promotion Voucher Application)
* **Mục tiêu:** Áp dụng voucher `HVCHAOBAN` (Giảm 50,000 VND cho đơn từ 200,000 VND) và kiểm tra tính toán giảm trừ chính xác.
* **Tiền điều kiện:** Đang ở màn hình thanh toán bàn `B04` (Tổng tiền: 345,000 VND >= 200,000 VND).
* **Các bước thực hiện:**
  1. Tại ô "Mã khuyến mãi / Voucher", nhập mã: `HVCHAOBAN`.
  2. Nhấn nút "Áp dụng".
  3. Quan sát mục giảm giá và tổng tiền cần thanh toán.
* **Kết quả mong đợi:**
  - Hệ thống báo: "Áp dụng mã HVCHAOBAN thành công! Giảm 50,000 VND".
  - Dòng Giảm giá hiển thị: -50,000 VND.
  - Tổng tiền khách cần trả giảm xuống còn: 295,000 VND.
* **Kết quả thực tế (User điền):**  
  `[ ] .......................................................................................`
* **Trạng thái:** `[ ] PASS   [ ] FAIL   [ ] BLOCKED`
* **Bằng chứng thu thập:** Giao diện POS hiển thị chiết khấu 50,000 VND và tổng tiền sau giảm là 295,000 VND.

---

### TC-POS-03: Xử lý Thanh toán đa phương thức (Payment Execution)
* **Mục tiêu:** Thực hiện thanh toán tiền bàn bằng Tiền mặt hoặc Chuyển khoản ngân hàng / VNPay QR.
* **Tiền điều kiện:** Bàn `B04` có tổng thanh toán sau giảm là 295,000 VND.
* **Các bước thực hiện:**
  1. Chọn phương thức thanh toán: "Tiền mặt (CASH)".
  2. Nhập số tiền khách đưa: 300,000 VND.
  3. Hệ thống hiển thị tiền thừa trả khách: 5,000 VND.
  4. Nhấn nút "Xác nhận thanh toán & Xuất hóa đơn".
* **Kết quả mong đợi:**
  - Giao dịch thanh toán được xử lý thành công.
  - Bản ghi `Payment` được tạo với trạng thái `COMPLETED`.
  - Hóa đơn điện tử (`Invoice`) được tạo với mã duy nhất `INV-202611-XXXX`.
* **Kết quả thực tế (User điền):**  
  `[ ] .......................................................................................`
* **Trạng thái:** `[ ] PASS   [ ] FAIL   [ ] BLOCKED`
* **Bằng chứng thu thập:** Popup thông báo thanh toán thành công và hiển thị bản xem trước Hóa đơn.

---

### TC-POS-04: Ngăn chặn thanh toán lặp / Trừ tiền 2 lần (Payment Idempotency)
* **Mục tiêu:** Kiểm tra cơ chế Idempotency Key ngăn chặn việc thu ngân bấm liên tiếp 2 lần nút thanh toán làm sinh 2 hóa đơn trùng lặp.
* **Tiền điều kiện:** Chuẩn bị thanh toán cho bàn `B01`.
* **Các bước thực hiện:**
  1. Mở bàn `B01`, điền thông tin thanh toán.
  2. Thực hiện click nhanh liên tiếp 2 lần vào nút "Xác nhận thanh toán".
  3. Kiểm tra số lượng bản ghi Payment và Invoice sinh ra trong cơ sở dữ liệu.
* **Kết quả mong đợi:**
  - Hệ thống chỉ xử lý duy nhất 1 giao dịch thành công.
  - Lệnh click thứ hai bị chặn do nút bấm bị vô hiệu hóa (disabled) ngay sau cú click đầu tiên hoặc Backend từ chối do trùng Idempotency Key.
  - Không sinh ra 2 hóa đơn hay 2 khoản thanh toán cho cùng một phiên phục vụ.
* **Kết quả thực tế (User điền):**  
  `[ ] .......................................................................................`
* **Trạng thái:** `[ ] PASS   [ ] FAIL   [ ] BLOCKED`
* **Bằng chứng thu thập:** Chỉ có 1 bản ghi thanh toán được tạo trong bảng Payment.

---

### TC-POS-05: Xuất hóa đơn và Giải phóng bàn (Table Release & Status Transition)
* **Mục tiêu:** Sau khi thanh toán xong, bàn ăn tự động chuyển sang trạng thái Cần dọn dẹp (`CLEANING`) và sau đó được nhân viên dọn dẹp chuyển về `AVAILABLE`.
* **Tiền điều kiện:** Bàn `B04` đã thanh toán hoàn tất ở TC-POS-03.
* **Các bước thực hiện:**
  1. Kiểm tra trạng thái bàn `B04` trên màn hình Thu ngân và Lễ tân ngay sau thanh toán.
  2. Đăng nhập tài khoản Phục vụ bàn (`phucvu@huongviet.com`), chọn bàn `B04`.
  3. Nhấn nút "Hoàn tất dọn bàn (Mark as Cleaned)".
* **Kết quả mong đợi:**
  - Ngay sau thanh toán, bàn `B04` tự động đổi từ `OCCUPIED` sang `CLEANING` (màu cam/vàng dọn dẹp).
  - Sau khi nhân viên bấm hoàn tất dọn bàn, bàn `B04` chuyển về `AVAILABLE` (màu xanh sẵn sàng đón khách mới).
  - Phiên phục vụ (`ServiceSession`) chính thức kết thúc (`CLOSED`).
* **Kết quả thực tế (User điền):**  
  `[ ] .......................................................................................`
* **Trạng thái:** `[ ] PASS   [ ] FAIL   [ ] BLOCKED`
* **Bằng chứng thu thập:** Trạng thái bàn B04 chuyển mượt mà: OCCUPIED -> CLEANING -> AVAILABLE.

---

### TC-POS-06: Chốt ca làm việc, Đối soát tiền mặt & Cập nhật Báo cáo Doanh thu (Shift Close & Reports)
* **Mục tiêu:** Thu ngân kết ca đối soát doanh thu trong ngày, Quản lý xem báo cáo doanh thu được cập nhật chính xác theo thời gian thực.
* **Tiền điều kiện:** Các đơn hàng trong ca đã được thanh toán hoàn tất.
* **Các bước thực hiện:**
  1. Thu ngân vào mục "Chốt ca làm việc (End Shift)" -> Kiểm tra tổng doanh thu tiền mặt, chuyển khoản đã ghi nhận trong ca.
  2. Nhấn nút "Xác nhận chốt ca".
  3. Mở Tab 1 (Quản lý Chi nhánh), vào mục "Báo cáo Doanh thu" (`/manager/reports`).
  4. Kiểm tra biểu đồ và số liệu doanh thu trong ngày của HV-Q1.
* **Kết quả mong đợi:**
  - Báo cáo chốt ca của Thu ngân khớp 100% với các hóa đơn thanh toán đã lập.
  - Dashboard Quản lý cập nhật tức thời doanh thu của HV-Q1 tăng tương ứng với số tiền thanh toán thực tế của các bàn.
* **Kết quả thực tế (User điền):**  
  `[ ] .......................................................................................`
* **Trạng thái:** `[ ] PASS   [ ] FAIL   [ ] BLOCKED`
* **Bằng chứng thu thập:** Chụp màn hình Báo cáo chốt ca Thu ngân và Dashboard Doanh thu Quản lý.

---

# TỔNG KẾT KẾT QUẢ KIỂM THỬ THỦ CÔNG

| Nhóm kiểm thử | Tổng số ca | Đạt (PASS) | Không đạt (FAIL) | Bị chặn (BLOCKED) | Ghi chú |
| :--- | :---: | :---: | :---: | :---: | :--- |
| **Nhóm A: Multi-Tab Auth & Session** | 5 | ... | ... | ... | |
| **Nhóm B: RBAC & Branch Isolation** | 6 | ... | ... | ... | |
| **Nhóm C: Đặt bàn, Điều phối & KDS** | 6 | ... | ... | ... | |
| **Nhóm D: Kho, Mua hàng & BOM** | 8 | ... | ... | ... | |
| **Nhóm E: Thu ngân, POS & Báo cáo** | 6 | ... | ... | ... | |
| **TỔNG CỘNG** | **31** | **...** | **...** | **...** | |

* **Người thực hiện kiểm thử:** ......................................................
* **Ngày hoàn thành kiểm thử:** ...... / ...... / 2026
* **Kết luận chung:** `[ ] ĐẠT CHUẨN ĐỂ GO-LIVE`      `[ ] CẦN SỬA LỖI TRƯỚC KHI RELEASE`

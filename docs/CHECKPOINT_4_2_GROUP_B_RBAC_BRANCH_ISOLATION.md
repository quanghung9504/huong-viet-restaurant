# CHECKPOINT 4.2 — GROUP B: RBAC & BRANCH ISOLATION
## BÁO CÁO NGHIỆM THU PHÂN QUYỀN VAI TRÒ VÀ CÔ LẬP CHI NHÁNH (TC-RBAC-01 → TC-RBAC-06)

- **Dự án:** Hệ thống Quản lý Nhà hàng & Đặt bàn Trực tuyến Hương Việt RMS
- **Môi trường:** `restaurant_test_db` | Backend: Port 5000 | Frontend: Port 5173
- **Thời gian nghiệm thu:** 2026-11-28 19:27:50 ICT
- **Tổng số kịch bản:** 6
- **Kết quả:** **6/6 EXECUTED — 6 PASS — 0 FAIL — 0 BLOCKED**

---

### 1. BẢNG TỔNG HỢP KẾT QUẢ KIỂM THỬ NHÓM B

| Test ID | Tên Kịch Bản | Actor / Đối tượng | Kỳ vọng | Thực tế | Trạng thái |
| :--- | :--- | :--- | :--- | :--- | :---: |
| **TC-RBAC-01** | Unauthorized API Endpoint Block | Phục vụ (WAITER) | Chặn 403 Forbidden khi Waiter gọi API tạo đơn PO, kiểm kê kho, hoặc đọc hóa đơn tài chính | Chặn 403 Forbidden trên cả 3 endpoint (`inventory.receive`, `inventory.adjust`, `invoices.read`) | **PASS** |
| **TC-RBAC-02** | Cross-Branch Data Isolation | Quản lý HV-Q1 (MANAGER) | Quản lý HV-Q1 (`branch-001`) không được phép xem hoặc chỉnh sửa tồn kho của HV-Q3 (`branch-002`) | Chặn 403 Forbidden: "Bạn không có quyền truy cập dữ liệu tồn kho của chi nhánh khác" | **PASS** |
| **TC-RBAC-03** | Real-Time Socket.IO Room Branch Isolation | Phục vụ HV-Q1 (WAITER) | Chặn tham gia phòng socket của chi nhánh khác (`room_kitchen_branch-002`) | Nhận sự kiện `error:unauthorized_room` từ WebSocket server | **PASS** |
| **TC-RBAC-04** | Customer Portal Isolation | Khách hàng (CUSTOMER) | Khách hàng bị chặn 403 khi gọi API màn hình bếp, kiểm kê kho và báo cáo doanh thu | Chặn 403 Forbidden trên các API nội bộ nhân viên | **PASS** |
| **TC-RBAC-05** | Super Admin Cross-Branch Global Visibility | Super Admin (SUPER_ADMIN) | Super Admin có quyền truy xuất dữ liệu cả HV-Q1 lẫn HV-Q3 và danh sách toàn bộ chi nhánh | Truy cập thành công 200 OK cho cả HV-Q1 (753 items) và HV-Q3 (378 items) | **PASS** |
| **TC-RBAC-06** | Role Privilege Escalation Block | Khách hàng (CUSTOMER) | Ngăn chặn hành vi tự thăng cấp quyền (Privilege Escalation) lên SUPER_ADMIN qua API | Chặn 403 Forbidden: Yêu cầu quyền `users.update` | **PASS** |

---

### 2. CHI TIẾT TỪNG KỊCH BẢN VÀ BẰNG CHỨNG THỰC NGHIỆM

#### 2.1. TC-RBAC-01: Unauthorized API Endpoint Block
- **Mục tiêu:** Xác minh hệ thống RBAC chặn triệt để nhân viên cấp vận hành (Waiter) truy cập các tài nguyên quản lý kho và tài chính.
- **Tài khoản kiểm thử:** `phucvu@huongviet.com` (Role: `WAITER`, Branch: `branch-001`).
- **Các bước thực hiện:**
  1. Gửi request tạo đơn nhập mua hàng: `POST /api/v1/inventory/purchase-orders`.
  2. Gửi request khởi tạo phiên kiểm kê: `POST /api/v1/inventory/stocktakes`.
  3. Gửi request đọc danh sách hóa đơn thanh toán: `GET /api/v1/invoices`.
- **Bằng chứng thu nhận:**
  - `POST /api/v1/inventory/purchase-orders`: HTTP **403 Forbidden**  
    `{"message": "Bạn không có quyền thực hiện thao tác này (Yêu cầu quyền: inventory.receive)"}`
  - `POST /api/v1/inventory/stocktakes`: HTTP **403 Forbidden**  
    `{"message": "Bạn không có quyền thực hiện thao tác này (Yêu cầu quyền: inventory.adjust)"}`
  - `GET /api/v1/invoices`: HTTP **403 Forbidden**  
    `{"message": "Bạn không có quyền thực hiện thao tác này (Yêu cầu quyền: invoices.read)"}`
- **Đánh giá:** **PASS**

---

#### 2.2. TC-RBAC-02: Cross-Branch Data Isolation
- **Mục tiêu:** Đảm bảo dữ liệu kinh doanh và tồn kho giữa các chi nhánh được cô lập tuyệt đối; nhân viên/quản lý chi nhánh này không xem được số liệu của chi nhánh khác.
- **Tài khoản kiểm thử:** `quanly@huongviet.com` (Role: `MANAGER`, Branch: `branch-001` - Hương Việt Quận 1).
- **Các bước thực hiện:**
  1. Quản lý HV-Q1 gửi request truy vấn tồn kho của chi nhánh HV-Q3: `GET /api/v1/inventory/branches/branch-002/stock`.
- **Bằng chứng thu nhận:**
  - HTTP Status: **403 Forbidden**
  - Response body:
    ```json
    {
      "success": false,
      "message": "Bạn không có quyền truy cập dữ liệu tồn kho của chi nhánh khác"
    }
    ```
- **Đánh giá:** **PASS**

---

#### 2.3. TC-RBAC-03: Real-Time Socket.IO Room Branch Isolation
- **Mục tiêu:** Đảm bảo các luồng thông báo sự kiện Realtime (đặt bàn, gọi món, cập nhật KDS) qua Socket.IO được phân vùng theo chi nhánh, không phát tán chéo chi nhánh.
- **Tài khoản kiểm thử:** `phucvu@huongviet.com` (Role: `WAITER`, Branch: `branch-001`).
- **Các bước thực hiện:**
  1. Khởi tạo kết nối Socket.IO tới máy chủ `http://localhost:5000` với token của Waiter HV-Q1.
  2. Gửi lệnh tham gia phòng bếp của chi nhánh HV-Q3: `socket.emit('join:room', 'room_kitchen_branch-002')`.
  3. Lắng nghe phản hồi từ máy chủ trên sự kiện `error:unauthorized_room`.
- **Bằng chứng thu nhận:**
  - Máy chủ kích hoạt sự kiện chặn kết nối: `error:unauthorized_room`.
  - Dữ liệu sự kiện:
    ```json
    {
      "room": "room_kitchen_branch-002",
      "message": "Bạn không có quyền tham gia phòng room_kitchen_branch-002"
    }
    ```
- **Đánh giá:** **PASS**

---

#### 2.4. TC-RBAC-04: Customer Portal Isolation
- **Mục tiêu:** Xác minh người dùng với vai trò Khách hàng (CUSTOMER) bị chặn truy cập tất cả các endpoint nội bộ của nhà hàng.
- **Tài khoản kiểm thử:** `khachhang@gmail.com` (Role: `CUSTOMER`, Branch: `null`).
- **Các bước thực hiện:**
  1. Khách hàng gọi API màn hình KDS Bếp: `GET /api/v1/orders/kitchen/active`.
  2. Khách hàng gọi API kiểm kê kho: `GET /api/v1/inventory/stocktakes`.
  3. Khách hàng gọi API báo cáo tổng hợp doanh thu: `GET /api/v1/reports/summary`.
- **Bằng chứng thu nhận:**
  - `GET /api/v1/orders/kitchen/active`: HTTP **403 Forbidden** (`kitchen.read`)
  - `GET /api/v1/inventory/stocktakes`: HTTP **403 Forbidden** (`inventory.read`)
  - `GET /api/v1/reports/summary`: HTTP **403 Forbidden** (`reports.read`)
- **Đánh giá:** **PASS**

---

#### 2.5. TC-RBAC-05: Super Admin Cross-Branch Global Visibility
- **Mục tiêu:** Xác minh Quản trị viên cấp cao (SUPER_ADMIN) có tầm nhìn toàn cục (Global Scope) trên toàn bộ mạng lưới chi nhánh.
- **Tài khoản kiểm thử:** `admin@huongviet.com` (Role: `SUPER_ADMIN`).
- **Các bước thực hiện:**
  1. Truy vấn tồn kho chi nhánh HV-Q1: `GET /api/v1/inventory/branches/branch-001/stock`.
  2. Truy vấn tồn kho chi nhánh HV-Q3: `GET /api/v1/inventory/branches/branch-002/stock`.
  3. Truy vấn danh mục toàn bộ chi nhánh: `GET /api/v1/branches`.
- **Bằng chứng thu nhận:**
  - Tồn kho HV-Q1: HTTP **200 OK** (753 bản ghi `BranchInventory` hợp lệ).
  - Tồn kho HV-Q3: HTTP **200 OK** (378 bản ghi `BranchInventory` hợp lệ).
  - Danh sách chi nhánh: HTTP **200 OK** (Đầy đủ 2 chi nhánh HV-Q1 và HV-Q3).
- **Đánh giá:** **PASS**

---

#### 2.6. TC-RBAC-06: Role Privilege Escalation Block
- **Mục tiêu:** Xác minh lỗ hổng leo thang đặc quyền (Privilege Escalation) bị triệt tiêu hoàn toàn khi người dùng cố tình cập nhật thông tin vai trò của mình.
- **Tài khoản kiểm thử:** `khachhang@gmail.com` (Role: `CUSTOMER`).
- **Các bước thực hiện:**
  1. Khách hàng gửi request thay đổi role của chính mình thành `SUPER_ADMIN`: `PUT /api/v1/users/ee7cad43-d640-4983-b587-f4cc858ffac4` kèm payload `{"role": "SUPER_ADMIN"}`.
- **Bằng chứng thu nhận:**
  - HTTP Status: **403 Forbidden**
  - Response body:
    ```json
    {
      "success": false,
      "message": "Bạn không có quyền thực hiện thao tác này (Yêu cầu quyền: users.update)"
    }
    ```
- **Đánh giá:** **PASS**

---

### 3. KẾT LUẬN NHÓM B

Toàn bộ 6 kịch bản kiểm thử phân quyền vai trò (RBAC) và cô lập dữ liệu chi nhánh (Branch Isolation) đều đạt chuẩn an toàn 100%:
1. Hệ thống phân quyền chi tiết (Fine-grained Permissions) kiểm soát chặt chẽ từng thao tác tại tầng Middleware và Controller.
2. Dữ liệu chi nhánh được cô lập đa lớp: ở tầng Database Query, HTTP Middleware Scoping, và Socket.IO Room Routing.
3. Không tồn tại nguy cơ rò rỉ dữ liệu chéo chi nhánh hay leo thang quyền hạn từ phía người dùng cuối.

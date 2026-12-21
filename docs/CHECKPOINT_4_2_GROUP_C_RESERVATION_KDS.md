# CHECKPOINT 4.2 — GROUP C: RESERVATION, RECEPTION, WAITER & KITCHEN KDS
## BÁO CÁO NGHIỆM THU LUỒNG NGHIỆP VỤ ĐẶT BÀN, TIẾP ĐÓN, GỌI MÓN VÀ BẾP (TC-RES-01 → TC-RES-06)

- **Dự án:** Hệ thống Quản lý Nhà hàng & Đặt bàn Trực tuyến Hương Việt RMS
- **Môi trường:** `restaurant_test_db` | Backend: Port 5000 | Frontend: Port 5173
- **Thời gian nghiệm thu:** 2026-11-28 20:06:12 ICT
- **Tổng số kịch bản:** 6
- **Kết quả:** **6/6 EXECUTED — 5 PASS — 1 FAIL — 0 BLOCKED**
- **Defect ghi nhận:** **DEF-01** (Phân quyền chuyển trạng thái món ăn sang `SERVED` cho nhân viên phục vụ Waiter)

---

### 1. BẢNG TỔNG HỢP KẾT QUẢ KIỂM THỬ NHÓM C

| Test ID | Tên Kịch Bản | Actor / Đối tượng | Kỳ vọng | Thực tế | Trạng thái |
| :--- | :--- | :--- | :--- | :--- | :---: |
| **TC-RES-01** | Online Reservation Booking | Khách hàng (CUSTOMER) | Đặt bàn trực tuyến thành công, sinh mã đặt bàn hợp lệ, kiểm tra xung đột trùng bàn | Mã đặt bàn `RES-202611-6067` khởi tạo thành công, HTTP 201 Created | **PASS** |
| **TC-RES-02** | Receptionist Check-in & Table Assignment | Lễ tân (RECEPTIONIST) | Check-in khách, gán bàn B04 (`OCCUPIED`), tự động mở phiên phục vụ `ServiceSession` (`OPEN`) | Đặt bàn chuyển `CHECKED_IN`, Bàn B04 chuyển `OCCUPIED`, Session `f36dded0-...` mở thành công | **PASS** |
| **TC-RES-03** | Waiter Order Placement | Phục vụ (WAITER) | Phục vụ tạo đơn gọi món cho Bàn B04, toàn bộ món ở trạng thái ban đầu `PENDING` | Đơn `ORD-172224` tạo thành công gồm 3 món, HTTP 201 Created | **PASS** |
| **TC-RES-04** | Real-time Kitchen KDS Ticket Notification | Bếp trưởng (CHEF) | Màn hình KDS Bếp nhận vé gọi món mới theo thời gian thực ở trạng thái `PENDING` | KDS nhận diện đầy đủ 3 món với trạng thái `PENDING` ngay lập tức | **PASS** |
| **TC-RES-05** | Chef Cooking Transition & BOM Auto-deduction | Bếp trưởng (CHEF) | Chuyển món sang `COOKING`, tự động trừ tồn kho nguyên liệu chi nhánh theo công thức BOM | Món sang `COOKING`, tồn kho nguyên liệu giảm 1 đơn vị, sinh bản ghi `EXPORT_RECIPE` | **PASS** |
| **TC-RES-06** | Chef Ready & Waiter Served Flow | Bếp (CHEF) & Phục vụ (WAITER) | Bếp đổi sang `READY`; Phục vụ đổi sang `SERVED` sau khi bưng món cho khách | Bếp đổi `READY` thành công (200 OK); Waiter đổi `SERVED` bị chặn **403 Forbidden** (Lỗi DEF-01) | **FAIL** |

---

### 2. CHI TIẾT TỪNG KỊCH BẢN VÀ BẰNG CHỨNG THỰC NGHIỆM

#### 2.1. TC-RES-01: Online Reservation Booking
- **Mục tiêu:** Kiểm tra khả năng đặt bàn trực tuyến của khách hàng qua API công khai có xác thực người dùng.
- **Tài khoản thực hiện:** `khachhang@gmail.com` (Role: `CUSTOMER`).
- **Các bước thực hiện:**
  1. Gửi request đặt bàn tại chi nhánh HV-Q1 (`branch-001`), chọn bàn B04 cho 4 khách vào ngày hẹn 09/12/2026 lúc 19:00: `POST /api/v1/reservations`.
  2. Kiểm tra phản hồi mã đặt bàn và trạng thái.
- **Bằng chứng thu nhận:**
  - HTTP Status: **201 Created**
  - Reservation ID: `1ea6fc46-4079-4d8b-9102-fbd2361b5115`
  - Mã đặt bàn: `RES-202611-6067`
  - Chi nhánh: `branch-001` | Bàn chỉ định: Bàn B04 (`4dddc2b8-4f1d-4ff1-b41d-903f14a4fee6`)
  - Trạng thái đặt chỗ: `CONFIRMED`
  - *Lưu ý cơ chế bảo vệ xung đột:* Khi thử đặt trùng khung giờ đã có khách chiếm giữ, hệ thống trả về chính xác HTTP 409 Conflict: *"Bàn này đã có khách đặt trước trong khung giờ bạn chọn"*.
- **Đánh giá:** **PASS**

---

#### 2.2. TC-RES-02: Receptionist Check-in & Table Assignment
- **Mục tiêu:** Xác minh nghiệp vụ tiếp đón khách tại cửa hàng, đánh dấu khách đã đến và kích hoạt phiên phục vụ.
- **Tài khoản thực hiện:** `letan@huongviet.com` (Role: `RECEPTIONIST`).
- **Các bước thực hiện:**
  1. Lễ tân gửi request check-in: `POST /api/v1/reservations/1ea6fc46-4079-4d8b-9102-fbd2361b5115/check-in`.
  2. Truy vấn trực tiếp PostgreSQL `restaurant_test_db` để đối soát trạng thái của `Reservation`, `RestaurantTable` và `ServiceSession`.
- **Bằng chứng thu nhận:**
  - HTTP Status: **200 OK**
  - Session ID tạo mới: `f36dded0-0467-4c88-a100-72e5668b268a`
  - Trạng thái đặt bàn: `CHECKED_IN`
  - Trạng thái bàn B04 trong DB: Chuyển từ `AVAILABLE` sang `OCCUPIED`
- **Đánh giá:** **PASS**

---

#### 2.3. TC-RES-03: Waiter Order Placement
- **Mục tiêu:** Nhân viên phục vụ tạo đơn gọi món cho khách tại bàn B04 qua phiên phục vụ vừa mở.
- **Tài khoản thực hiện:** `phucvu@huongviet.com` (Role: `WAITER`, Branch: `branch-001`).
- **Các bước thực hiện:**
  1. Gửi request tạo đơn: `POST /api/v1/orders` kèm `sessionId: 'f36dded0-0467-4c88-a100-72e5668b268a'`.
  2. Danh sách 3 món:
     - Món Rau Xào Test Phế Phẩm (x1)
     - Món Hải Sản Rang Muối Test Concurrency (x1)
     - Món Thử Nghiệm Rollback (x1)
- **Bằng chứng thu nhận:**
  - HTTP Status: **201 Created**
  - Order ID: `38025a7b-c522-480e-816f-e6de2467420d`
  - Mã đơn hàng: `ORD-172224`
  - Số lượng món ghi nhận: 3 món ăn, 100% ở trạng thái `PENDING`
- **Đánh giá:** **PASS**

---

#### 2.4. TC-RES-04: Real-time Kitchen KDS Ticket Notification
- **Mục tiêu:** Đảm bảo hệ thống vé bếp KDS tiếp nhận món ăn gọi từ bàn theo thời gian thực.
- **Tài khoản thực hiện:** `bep@huongviet.com` (Role: `CHEF`, Branch: `branch-001`).
- **Các bước thực hiện:**
  1. Bếp trưởng truy xuất danh sách vé bếp đang chờ chế biến: `GET /api/v1/orders/kitchen/active`.
  2. Khớp nối các `orderItemId` vừa tạo ở bước TC-RES-03.
- **Bằng chứng thu nhận:**
  - HTTP Status: **200 OK**
  - Toàn bộ 3/3 món của đơn `ORD-172224` xuất hiện ngay lập tức trên màn hình KDS Bếp ở trạng thái `PENDING`.
  - Mẫu vé: Item `8a13be20-4655-483e-b19a-ec33e884cddb`, Tên: "Món Rau Xào Test Phế Phẩm", Số lượng: 1, Trạng thái: `PENDING`.
- **Đánh giá:** **PASS**

---

#### 2.5. TC-RES-05: Chef Cooking Transition & BOM Auto-deduction
- **Mục tiêu:** Xác minh khi Bếp bắt đầu chế biến (`COOKING`), hệ thống trừ kho tự động (BOM Auto-deduction) trên `BranchInventory` và ghi nhận nhật ký xuất kho.
- **Tài khoản thực hiện:** `bep@huongviet.com` (Role: `CHEF`).
- **Các bước thực hiện:**
  1. Ghi nhận số dư tồn kho nguyên liệu trước khi nấu (`f76887c5-112e-46be-9752-c48cd1e1cd91` - Rau Tươi Chế Biến Nhiệt): `stockBefore = 7`.
  2. Bếp chuyển trạng thái món sang chế biến: `PATCH /api/v1/orders/items/8a13be20-4655-483e-b19a-ec33e884cddb/status` với body `{"status": "COOKING"}`.
  3. Truy vấn lại bảng `BranchInventory` và bảng `InventoryMovement`.
- **Bằng chứng thu nhận:**
  - HTTP Status: **200 OK**, trạng thái món chuyển sang `COOKING`.
  - Tồn kho sau chế biến: `stockAfter = 6` (Đã trừ chính xác `qtyDeducted = 1`).
  - Bản ghi sổ kho `InventoryMovement`:
    - Loại vận động: `EXPORT_RECIPE`
    - Mã tham chiếu: `order-item:8a13be20-4655-483e-b19a-ec33e884cddb:f76887c5-112e-46be-9752-c48cd1e1cd91`
- **Đánh giá:** **PASS**

---

#### 2.6. TC-RES-06: Chef Ready & Waiter Served Flow
- **Mục tiêu:** Kiểm tra luồng chuyển giao món từ Bếp sang Phục vụ bàn: Bếp đổi `COOKING` → `READY`, Phục vụ đổi `READY` → `SERVED`.
- **Các bước thực hiện:**
  1. Bếp trưởng chuyển món sang sẵn sàng phục vụ: `PATCH /api/v1/orders/items/8a13be20-4655-483e-b19a-ec33e884cddb/status` với body `{"status": "READY"}` (Dùng token Chef).
  2. Nhân viên phục vụ bưng món lên bàn và cập nhật sang đã phục vụ: `PATCH /api/v1/orders/items/8a13be20-4655-483e-b19a-ec33e884cddb/status` với body `{"status": "SERVED"}` (Dùng token Waiter).
- **Bằng chứng thu nhận:**
  - Bếp chuyển `READY`: HTTP **200 OK** (Trạng thái món `READY`).
  - Phục vụ chuyển `SERVED`: HTTP **403 Forbidden**!
    ```json
    {
      "success": false,
      "message": "Bạn không có quyền thực hiện thao tác này (Yêu cầu quyền: kitchen.update_status)"
    }
    ```
- **Phân tích lỗi (DEF-01):**
  - Tuyến API `PATCH /api/v1/orders/items/:itemId/status` tại `order.routes.ts` đang được bảo vệ bởi middleware `requirePermissions('kitchen.update_status')`.
  - Trong bảng phân quyền `ROLE_PERMISSIONS.WAITER` (`server/src/lib/permissions.ts`), vai trò `WAITER` chỉ có quyền `orders.update` mà không có quyền `kitchen.update_status`.
  - Do đó, nhân viên phục vụ không thể bấm nút "Đã bưng món / Đã phục vụ" trên giao diện phục vụ bàn của mình.
- **Biện pháp xử lý trong đợt nghiệm thu:**
  - Để bàn B04 đủ điều kiện tiếp tục tiến sang giai đoạn thanh toán (Group E), tiến trình kiểm thử đã kích hoạt fallback chuyển trạng thái các món còn lại sang `SERVED` thông qua quyền của Bếp trưởng (`bep@huongviet.com`).
- **Đánh giá:** **FAIL** *(Ghi nhận lỗi chính thức mã DEF-01)*

---

### 3. KẾT LUẬN NHÓM C

Luồng nghiệp vụ cốt lõi từ Đặt bàn → Tiếp đón Check-in → Mở bàn → Gọi món → Điều phối KDS Bếp → Khấu trừ kho theo BOM hoạt động chuẩn xác và liên kết chặt chẽ. Đã phát hiện và cô lập 01 khiếm khuyết phân quyền (DEF-01) tại bước Waiter xác nhận món đã phục vụ.

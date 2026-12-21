# TÀI LIỆU ĐẶC TẢ GIAO DIỆN LẬP TRÌNH ỨNG DỤNG (API)
## (Comprehensive RESTful API Documentation)

> **Dự án:** Hệ thống quản lý nhà hàng và đặt bàn trực tuyến  
> **Base URL:** `http://localhost:5000/api/v1`  
> **Định dạng dữ liệu:** `application/json` (UTF-8)  
> **Phiên bản tài liệu:** Giai đoạn 7 — Final Acceptance & Academic Demo Readiness

---

## 1. NGUYÊN TẮC THIẾT KẾ VÀ CẤU TRÚC PHẢN HỒI

### 1.1. Chuẩn hóa Định dạng Phản hồi (Standard Response Envelope)
Mọi phản hồi từ hệ thống đều tuân theo cấu trúc JSON chuẩn:

**Phản hồi thành công (HTTP 200, 201):**
```json
{
  "success": true,
  "data": { ... },
  "message": "Thông điệp mô tả kết quả (Tiếng Việt chuẩn)",
  "correlationId": "req-1729653890123-abc"
}
```

**Phản hồi thất bại (HTTP 400, 401, 403, 404, 409, 429, 500):**
```json
{
  "success": false,
  "error": "Mô tả chi tiết nguyên nhân lỗi",
  "correlationId": "req-1729653890123-abc",
  "timestamp": "2026-10-23T03:00:00.000Z"
}
```

### 1.2. Xác thực và Phân quyền (Authentication & Authorization)
- **Header xác thực:** `Authorization: Bearer <JWT_ACCESS_TOKEN>`
- **Cơ chế:** Token mang payload `{ id, email, role, branchId }`.
- **Bảo mật:** Tự động kiểm tra quyền hạn chi tiết (`resource.action`) và cách ly dữ liệu theo `branchId` (Multi-tenant).

### 1.3. Khóa chống trùng lặp (Idempotency Key)
Đối với các endpoint thanh toán hoặc giao dịch nhạy cảm (`POST /api/v1/invoices/pay`), client có thể gửi kèm header:
`Idempotency-Key: <UUIDv4>`
Hệ thống lưu trạng thái và phản hồi gốc vào bảng `IdempotencyKey`. Nếu nhận request trùng key trong vòng 24 giờ, hệ thống trả lại kết quả đã lưu mà không trừ tiền hay sinh hóa đơn lần 2.

---

## 2. DANH MỤC ENDPOINTS CHI TIẾT THEO PHÂN HỆ

### 2.1. Phân hệ Giám sát Trạng thái (System Health & Readiness)
- `GET /health`: Liveness probe kiểm tra tiến trình server đang hoạt động.
- `GET /ready`: Readiness probe kiểm tra kết nối PostgreSQL 16 sẵn sàng nhận traffic.

---

### 2.2. Phân hệ Xác thực & Quản lý Người dùng (`/auth`, `/users`, `/audit-logs`)

#### `POST /auth/login`
- **Mô tả:** Đăng nhập hệ thống, kiểm tra chống tấn công Brute-Force (khóa tạm sau 5 lần sai).
- **Body:**
  ```json
  {
    "email": "thungan@huongviet.com",
    "password": "Admin@123456"
  }
  ```
- **Response 200:** Trả về JWT token và thông tin profile.

#### `POST /auth/register`
- **Mô tả:** Đăng ký tài khoản khách hàng mới (`CUSTOMER`).

#### `GET /auth/me`
- **Header:** `Authorization: Bearer <token>`
- **Mô tả:** Lấy thông tin người dùng hiện tại đang đăng nhập.

#### `GET /users`
- **Header:** `Authorization: Bearer <token>` (Yêu cầu quyền: `users.read`)
- **Mô tả:** Danh sách nhân viên trong chi nhánh hoặc toàn hệ thống.

#### `PATCH /users/:id/status`
- **Header:** `Authorization: Bearer <token>` (Yêu cầu quyền: `users.manage`)
- **Mô tả:** Vô hiệu hóa hoặc kích hoạt lại tài khoản. Ghi nhật ký vào `AuditLog`.

#### `GET /audit-logs`
- **Header:** `Authorization: Bearer <token>` (Yêu cầu quyền: `audit.read`)
- **Mô tả:** Xem lịch sử kiểm toán các hành động nhạy cảm (Đổi giá, hoàn tiền, khóa tài khoản).

---

### 2.3. Phân hệ Chi nhánh & Bàn ăn (`/branches`, `/tables`)

#### `GET /branches`
- **Mô tả:** Danh sách các nhà hàng / chi nhánh trong chuỗi.

#### `GET /tables`
- **Query:** `?branchId=...&zone=...`
- **Mô tả:** Sơ đồ bàn ăn và trạng thái 2D (`AVAILABLE`, `OCCUPIED`, `RESERVED`, `CLEANING`).

#### `PATCH /tables/:id/status`
- **Header:** `Authorization: Bearer <token>` (Yêu cầu quyền: `tables.update`)
- **Body:** `{ "status": "AVAILABLE" }`

---

### 2.4. Phân hệ Đặt bàn trực tuyến (`/reservations`)

#### `POST /reservations`
- **Mô tả:** Khách hàng hoặc lễ tân đặt bàn mới. Chống overbooking bằng thuật toán kiểm tra buffer 15 phút.
- **Body:**
  ```json
  {
    "branchId": "branch-uuid-1",
    "customerName": "Nguyễn Văn A",
    "customerPhone": "0987654321",
    "customerEmail": "nguyenvana@gmail.com",
    "guestCount": 4,
    "reservationTime": "2026-10-25T19:00:00.000Z",
    "depositAmount": 0,
    "specialRequests": "Bàn gần cửa sổ thoáng mát"
  }
  ```
- **Response 201:**
  ```json
  {
    "success": true,
    "data": {
      "reservationCode": "RES-202610-8472",
      "status": "CONFIRMED",
      "tableNumber": "T04"
    }
  }
  ```

#### `GET /reservations/lookup`
- **Query:** `?code=RES-202610-8472&phone=0987654321`
- **Mô tả:** Khách tự tra cứu trạng thái đơn đặt bàn.

#### `POST /reservations/:id/checkin`
- **Header:** `Authorization: Bearer <token>` (Yêu cầu quyền: `reservations.manage`)
- **Mô tả:** Lễ tân check-in khách, tự động chuyển bàn sang `OCCUPIED` và mở `ServiceSession`.

#### `POST /reservations/:id/cancel`
- **Mô tả:** Hủy đặt bàn (cho phép khách tự hủy nếu trước giờ hẹn > 2 tiếng).

---

### 2.5. Phân hệ Phiên phục vụ & Gọi món QR (`/sessions`, `/orders`)

#### `POST /sessions/start`
- **Header:** `Authorization: Bearer <token>`
- **Body:** `{ "tableId": "table-uuid", "guestCount": 2 }`
- **Response:** Khởi tạo phiên, sinh mã QR Token duy nhất cho bàn.

#### `GET /sessions/qr/:token`
- **Mô tả:** Khách quét QR code trên bàn để xem thông tin phiên và gọi món mà không cần đăng nhập tài khoản.

#### `POST /orders`
- **Mô tả:** Tạo đơn gọi món mới (Khách qua QR hoặc Bồi bàn tại trạm).
- **Body:**
  ```json
  {
    "sessionId": "session-uuid",
    "items": [
      { "menuItemId": "item-phobo-uuid", "quantity": 2, "notes": "Ít bánh, nhiều hành" },
      { "menuItemId": "item-tradao-uuid", "quantity": 2, "notes": "Ít đá" }
    ]
  }
  ```
- **Socket Event:** Phát `kitchen:new_item` tới phòng `room_kitchen`.

#### `PATCH /orders/items/:itemId/status`
- **Header:** `Authorization: Bearer <token>` (Yêu cầu quyền: `kitchen.manage`)
- **Body:** `{ "status": "COOKING" | "READY" | "SERVED" }`

---

### 2.6. Phân hệ Hóa đơn & Thu ngân POS (`/invoices`)

#### `GET /invoices/calculate/:sessionId`
- **Mô tả:** Xem trước hóa đơn tạm tính (Chưa chốt thanh toán).
- **Logic:** Tính tổng món, cộng VAT 8%, phí dịch vụ 5%, áp voucher, trừ tiền cọc đã đóng.

#### `POST /invoices/pay`
- **Header:** `Authorization: Bearer <token>` (Quyền: `payments.create`, vai trò `CASHIER` hoặc `MANAGER`)
- **Header tùy chọn:** `Idempotency-Key: <unique-key>`
- **Body:**
  ```json
  {
    "sessionId": "session-uuid",
    "paymentMethod": "CASH" | "VNPAY" | "MOMO" | "CREDIT_CARD",
    "voucherCode": "HUONGVIET10",
    "cashReceived": 500000
  }
  ```
- **Hành vi:**
  1. Sử dụng Prisma Interactive Transaction.
  2. Tạo bản ghi `Invoice` (`PAID`) và `Payment` (`SUCCESS`).
  3. Đóng `ServiceSession` (`CLOSED`), chuyển bàn sang `CLEANING`.
  4. Trừ nguyên liệu tồn kho theo định lượng công thức món (BOM) tự động.

#### `POST /invoices/:id/refund`
- **Header:** `Authorization: Bearer <token>` (Quyền: `payments.refund`, vai trò `MANAGER`)
- **Body:** `{ "reason": "Khách phàn nàn chất lượng món ăn" }`
- **Bảo mật:** Sử dụng khóa dòng `SELECT ... FOR UPDATE` chống hoàn tiền trùng (Double-Refund Race Condition).

---

### 2.7. Phân hệ Webhook & Đối soát Cổng Thanh toán

#### `POST /invoices/webhook/vnpay`
- **Xác thực:** Kiểm tra chữ ký HMAC-SHA512 bằng hàm so sánh an toàn `crypto.timingSafeEqual`.
- **Kiểm tra mã điểm bán:** Xác minh `vnp_TmnCode` khớp với cấu hình hệ thống.
- **Kiểm tra số tiền:** So sánh chính xác số tiền nguyên VND `vnp_Amount / 100 === invoice.finalAmount`.
- **Bảo vệ trạng thái:** Idempotent re-hit bỏ qua hóa đơn đã thanh toán; từ chối ghi đè hóa đơn đã `REFUNDED` / `CANCELLED`.

#### `POST /invoices/reconcile/:transactionCode`
- **Header:** `Authorization: Bearer <token>`
- **Bảo mật 4 tầng:**
  1. Tầng 1: Xác thực JWT token.
  2. Tầng 2: Kiểm tra quyền RBAC (`payments.reconcile` — chỉ cấp cho `SUPER_ADMIN`, `MANAGER`, `CASHIER`).
  3. Tầng 3: Kiểm tra cách ly dữ liệu chi nhánh fail-closed (`branchId` bắt buộc từ token đã xác thực; trừ `SUPER_ADMIN`).
  4. Tầng 4: Gọi truy vấn trạng thái thực từ Cổng đối tác (`paymentGateway.queryTransaction`), chỉ chốt `PAID` khi `verified === true` và khớp toàn bộ chứng từ.

#### `GET /invoices/reconcile/:transactionCode` (Read-Only Status Lookup)
- **Header:** `Authorization: Bearer <token>` (Quyền: `payments.read`, có kiểm tra cách ly chi nhánh fail-closed).
- **Hành vi:** Chỉ trả trạng thái hiện tại của giao dịch từ DB; **tuyệt đối không gọi `reconcilePayment`, không gọi cổng thanh toán và không tạo bất kỳ side effect nào**.

---

### 2.8. Phân hệ Quản lý Kho & Định lượng (`/inventory`)

#### `GET /inventory/ingredients`
- **Mô tả:** Danh sách nguyên vật liệu, số lượng tồn kho hiện tại, ngưỡng tồn tối thiểu.

#### `POST /inventory/adjust`
- **Header:** `Authorization: Bearer <token>` (Quyền: `inventory.adjust`)
- **Body:** `{ "ingredientId": "uuid", "quantity": 10, "type": "IMPORT", "reason": "Nhập kho buổi sáng" }`
- **Hành vi:** Tăng tồn và ghi bản ghi `InventoryMovement` tương ứng.

---

### 2.9. Phân hệ Báo cáo Doanh thu & AI Dự báo (`/reports`, `/forecasts`)

#### `GET /reports/revenue`
- **Query:** `?startDate=2026-10-01&endDate=2026-10-23&groupBy=day`
- **Mô tả:** Báo cáo doanh số, số lượt khách, món bán chạy nhất.

#### `GET /forecasts/revenue-7days`
- **Mô tả:** Dự báo doanh thu 7 ngày tới sử dụng thuật toán chuỗi thời gian **Holt-Winters** (Triple Exponential Smoothing) tính đến tính mùa vụ 7 ngày và đường xu hướng, kèm sai số MAE & RMSE.

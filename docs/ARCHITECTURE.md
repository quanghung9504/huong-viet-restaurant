# KIẾN TRÚC HỆ THỐNG (SYSTEM ARCHITECTURE)

## 1. TỔNG QUAN KIẾN TRÚC

Hệ thống được thiết kế theo mô hình **Monorepo + Modular Monolith**, cân bằng giữa tính đơn giản trong vận hành, dễ debug và tính nhất quán dữ liệu cho đồ án tốt nghiệp công nghệ phần mềm.

```
+---------------------------------------------------------------------------------+
|                                CLIENT LAYER (React + Vite)                      |
|  - Giao diện Khách hàng (Đặt bàn, Tra cứu, Menu, QR gọi món)                    |
|  - Giao diện Vận hành (Lễ tân, Phục vụ, KDS Bếp, Thu ngân POS, Quản lý kho)     |
|  - Giao diện Quản trị & Báo cáo (Dashboard, Quản lý bàn/menu/users, AI Dự báo)  |
+----------------------------------------+----------------------------------------+
                                         | REST API (HTTP/JSON) & WebSocket (Socket.IO)
+----------------------------------------v----------------------------------------+
|                                SERVER LAYER (Node.js + Express)                 |
|  [Middleware: Auth JWT | Role RBAC | Validation Zod | Error Handler | Rate Limit]  |
|                                                                                 |
|  MODULAR MONOLITH:                                                              |
|  +-------------------+  +-------------------+  +-------------------+            |
|  | Auth & Users      |  | Branches & Tables |  | Reservations      |            |
|  +-------------------+  +-------------------+  +-------------------+            |
|  | Menu & Items      |  | Orders & Sessions |  | Kitchen (KDS)     |            |
|  +-------------------+  +-------------------+  +-------------------+            |
|  | Invoices & Pay    |  | Inventory & BOM   |  | Promotions & Club |            |
|  +-------------------+  +-------------------+  +-------------------+            |
|  | Realtime Events   |  | Reports & Export  |  | AI Forecasting    |            |
|  +-------------------+  +-------------------+  +-------------------+            |
+----------------------------------------+----------------------------------------+
                                         | Prisma ORM (Type-safe client)
+----------------------------------------v----------------------------------------+
|                             DATA LAYER (PostgreSQL)                             |
|  - Ràng buộc toàn vẹn khóa ngoại, Unique constraints, Transaction locks          |
|  - Thẻ kho (Ledger), Snapshot giá hóa đơn, Lịch sử đặt bàn                       |
+---------------------------------------------------------------------------------+
```

---

## 2. LUỒNG DỮ LIỆU ĐẶC TRƯNG

### 2.1. Luồng Đặt bàn & Chống xung đột (Double-Booking Prevention)
1. **Khách hàng** chọn Chi nhánh, Ngày, Giờ bắt đầu, Số lượng khách.
2. **Backend**:
   - Kiểm tra giờ mở cửa của chi nhánh.
   - Tính toán khung giờ chiếm dụng: `[Thời gian bắt đầu - Khoảng đệm] -> [Thời gian bắt đầu + Thời lượng giữ bàn + Khoảng đệm]`.
   - Chạy Prisma Transaction kiểm tra bàn phù hợp có sức chứa `>= số khách`, trạng thái bàn hoạt động và không có bất kỳ lượt đặt hoặc phiên phục vụ nào chồng lấn.
   - Khóa bản ghi đặt bàn và tạo mã đặt bàn ngẫu nhiên duy nhất (VD: `RES-202610-8472`).
   - Gửi sự kiện realtime cập nhật tới màn hình Lễ tân.

### 2.2. Luồng Gọi món & Bếp Realtime (KDS)
1. Khách check-in -> Tạo **Phiên phục vụ** (`ServiceSession`) gắn với Bàn (`Table`).
2. Nhân viên hoặc Khách qua mã QR đặt món -> Tạo `Order` và các `OrderItem` ở trạng thái `PENDING`.
3. Server phát sự kiện Socket.IO `kitchen:new_item` tới phòng `room_kitchen`.
4. Màn hình bếp hiển thị món với bộ đếm thời gian chờ. Đầu bếp click "Bắt đầu nấu" (`COOKING`) và "Hoàn thành" (`READY`).
5. Server phát lại sự kiện `waiter:item_ready` để bồi bàn đem món ra bàn cho khách (`SERVED`).

### 2.3. Luồng Tính tiền & Thanh toán Chống gian lận
1. Thu ngân yêu cầu tạm tính -> Backend tự động truy vấn đơn hàng, tính tổng tiền món + thuế VAT + phí dịch vụ - giảm giá voucher - tiền cọc.
2. Frontend không được phép truyền số tiền thanh toán cuối cùng; backend là nguồn tính toán duy nhất.
3. Khi thanh toán hoàn tất:
   - Cập nhật trạng thái Hóa đơn (`PAID`).
   - Đóng phiên phục vụ (`CLOSED`).
   - Chuyển trạng thái bàn sang `CLEANING` (Đang dọn bàn).
   - Tự động trừ nguyên liệu tồn kho theo định lượng (BOM) và ghi nhật ký Thẻ kho (`InventoryMovement`).

---

## 3. MÔ HÌNH PHÂN QUYỀN (RBAC)

| Vai trò (Role) | Mô tả quyền hạn |
|----------------|----------------|
| `SUPER_ADMIN` | Quản trị toàn hệ thống, cấu hình chi nhánh, xem toàn bộ log, phân quyền nhân viên |
| `MANAGER` | Quản lý nhà hàng, xem báo cáo tài chính, quản lý thực đơn, duyệt hủy món / hoàn tiền, xem dự báo AI |
| `RECEPTIONIST` | Tiếp nhận đặt bàn, gán bàn, check-in, đổi bàn, quản lý danh sách chờ |
| `WAITER` | Mở phiên phục vụ tại bàn, gọi món, thêm ghi chú, theo dõi món ra từ bếp |
| `CHEF` | Xem màn hình bếp KDS, cập nhật tiến độ chế biến món, báo hết món đột xuất |
| `CASHIER` | Xem hóa đơn, áp dụng voucher, thu tiền (tiền mặt / POS / chuyển khoản), in hóa đơn, đóng ca |
| `INVENTORY_MANAGER`| Nhập/xuất nguyên liệu, kiểm kê, cảnh báo tồn kho tối thiểu và hạn sử dụng |
| `CUSTOMER` | Xem thực đơn, đặt bàn trực tuyến, tra cứu mã đặt bàn, quét mã QR gọi món tại bàn |

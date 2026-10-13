# TÀI LIỆU CƠ SỞ DỮ LIỆU (DATABASE SCHEMA SPECIFICATION)

Hệ thống sử dụng cơ sở dữ liệu quan hệ **PostgreSQL**, quản lý thông qua **Prisma ORM**.

---

## 1. DANH SÁCH CÁC ENUMS

- `UserRole`: `SUPER_ADMIN`, `MANAGER`, `RECEPTIONIST`, `WAITER`, `CHEF`, `CASHIER`, `INVENTORY_MANAGER`, `CUSTOMER`
- `TableStatus`: `AVAILABLE` (Trống), `OCCUPIED` (Đang phục vụ), `RESERVED` (Đã đặt trước), `CLEANING` (Đang dọn bàn), `MAINTENANCE` (Bảo trì)
- `ReservationStatus`: `PENDING` (Chờ duyệt), `CONFIRMED` (Đã xác nhận), `CHECKED_IN` (Đã vào bàn), `CANCELLED` (Đã hủy), `NO_SHOW` (Không đến), `COMPLETED` (Hoàn thành)
- `SessionStatus`: `OPEN` (Đang mở), `PAYMENT_PENDING` (Chờ thanh toán), `CLOSED` (Đã đóng)
- `OrderStatus`: `PENDING` (Mới tạo), `IN_PROGRESS` (Đang xử lý), `SERVED` (Đã phục vụ xong), `CANCELLED` (Đã hủy)
- `OrderItemStatus`: `PENDING` (Chờ bếp), `COOKING` (Đang nấu), `READY` (Nấu xong), `SERVED` (Đã mang ra), `CANCELLED` (Hủy món)
- `InvoiceStatus`: `PENDING` (Chờ trả), `PAID` (Đã trả), `CANCELLED` (Hủy bỏ), `REFUNDED` (Đã hoàn tiền)
- `PaymentMethod`: `CASH` (Tiền mặt), `BANK_TRANSFER` (Chuyển khoản), `VNPAY` (Cổng VNPay Sandbox), `MOMO` (Cổng MoMo Sandbox), `CREDIT_CARD` (Thẻ)
- `PaymentStatus`: `PENDING`, `SUCCESS`, `FAILED`, `REFUNDED`
- `InventoryMovementType`: `IMPORT` (Nhập kho), `EXPORT_RECIPE` (Xuất theo định lượng món), `EXPORT_SPOILAGE` (Xuất hủy/hư hỏng), `ADJUSTMENT` (Kiểm kê cân chỉnh)

---

## 2. BẢNG DỮ LIỆU & QUAN HỆ

```mermaid
erDiagram
    Restaurant ||--o{ Branch : "có"
    Branch ||--o{ Area : "gồm các khu vực"
    Area ||--o{ RestaurantTable : "chứa"
    Branch ||--o{ Reservation : "tiếp nhận"
    RestaurantTable ||--o{ Reservation : "được gán"
    RestaurantTable ||--o{ ServiceSession : "phục vụ"
    ServiceSession ||--o{ Order : "chứa các đợt gọi món"
    Order ||--o{ OrderItem : "gồm các món"
    MenuItem ||--o{ OrderItem : "được gọi"
    MenuCategory ||--o{ MenuItem : "phân loại"
    MenuItem ||--o{ RecipeItem : "định lượng nguyên liệu"
    Ingredient ||--o{ RecipeItem : "sử dụng"
    Ingredient ||--o{ InventoryMovement : "ghi thẻ kho"
    ServiceSession ||--o| Invoice : "xuất hóa đơn"
    Invoice ||--o{ Payment : "thanh toán"
    User ||--o{ Reservation : "đặt bởi"
    User ||--o{ AuditLog : "thực hiện hành động"
```

### Các nhóm bảng chính:
1. **Quản lý Tài khoản & Phân quyền**: `User`, `EmployeeProfile`, `Shift`
2. **Chi nhánh & Sơ đồ bàn**: `Restaurant`, `Branch`, `Area`, `RestaurantTable`
3. **Đặt bàn & Phiên phục vụ**: `Reservation`, `ServiceSession`
4. **Thực đơn & Đơn hàng**: `MenuCategory`, `MenuItem`, `MenuItemVariant`, `Order`, `OrderItem`
5. **Thanh toán & Hóa đơn**: `Invoice`, `Payment`, `Voucher`, `VoucherUsage`
6. **Kho & Định lượng**: `Supplier`, `Ingredient`, `RecipeItem`, `InventoryMovement`
7. **Khách hàng thân thiết & Đánh giá**: `LoyaltyPointHistory`, `Review`
8. **Thông báo & Audit**: `Notification`, `AuditLog`, `ForecastRecord`

---

## 3. NGUYÊN TẮC TOÀN VẸN DỮ LIỆU (DATA INTEGRITY)

- **Snapshot giá trong OrderItem**: Lưu cứng `itemPrice`, `itemName` tại thời điểm tạo món. Khi người quản trị thay đổi giá ở bảng `MenuItem`, hóa đơn cũ và doanh thu quá khứ tuyệt đối không bị ảnh hưởng.
- **Ràng buộc giờ đặt bàn**: Không cho phép đặt trong quá khứ. Khoảng thời gian đặt được khóa bằng database transaction và logic so sánh thời gian overlap:
  `(newStart < existEnd + buffer) AND (newEnd + buffer > existStart)`.
- **Thẻ kho (Inventory Ledger)**: Không sửa trực tiếp số lượng tồn kho một cách mờ ám; mọi biến động bắt buộc phải sinh một bản ghi `InventoryMovement` ghi rõ nguyên nhân và người thực hiện.

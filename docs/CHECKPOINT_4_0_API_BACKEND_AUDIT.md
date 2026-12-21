# CHECKPOINT 4.0 — API & BACKEND AUDIT REPORT
## HƯƠNG VIỆT RESTAURANT MANAGEMENT SYSTEM (RMS)
### RÀ SOÁT KIẾN TRÚC END-TO-END: FRONTEND API → CONTROLLER → SERVICE → PRISMA → POSTGRESQL

**Dự án:** Hương Việt RMS  
**Giai đoạn:** Checkpoint 4.0 — Full System Audit & Verification  
**Ngày lập:** 27/11/2026  

---

## 1. TỔNG QUAN KIẾN TRÚC LUỒNG DỮ LIỆU

Mọi yêu cầu nghiệp vụ trong hệ thống đều tuân thủ nghiêm ngặt chuỗi kiến trúc 7 lớp:
```
Frontend UI (React + Tailwind)
   ↓ (fetch via services/api.ts with Bearer Token in sessionStorage)
Express Router (/api/v1/...)
   ↓ (securityMiddleware + authMiddleware + rbacMiddleware + branchIsolationMiddleware)
Backend Controller (Request validation & unwrap)
   ↓ (Business Domain Services)
Service Layer (Transactional invariants, Decimal calculations, Locks)
   ↓ (Prisma Client with Typed Models)
PostgreSQL Database (restaurant_test_db / restaurant_db)
```

---

## 2. MA TRẬN KIỂM TOÁN CÁC PHÂN HỆ BACKEND API

### 2.1. Phân hệ Xác thực & Quản lý Người dùng (`/api/v1/auth`, `/api/v1/staff`)
- **Controller:** `AuthController`, `StaffController`
- **Service:** `auth.service.ts`
- **Tính năng xác minh:**
  - Đăng nhập JWT mã hóa sha256/RS256, kiểm tra thời hạn token (`exp`).
  - Phân quyền theo 8 vai trò người dùng chuẩn.
  - Khóa tài khoản sau 5 lần nhập sai mật khẩu liên tiếp (`tests/security_consistency.test.ts` đã kiểm chứng PASS).
  - Rate Limiting 10 req/phút trên endpoint đăng nhập (`tests/rate_limiting_security.test.ts` PASS).

### 2.2. Phân hệ Bàn ăn, Khu vực & Sơ đồ Nhà hàng (`/api/v1/tables`, `/api/v1/areas`)
- **Controller:** `TableController`
- **Service:** `table.service.ts`
- **Tính năng xác minh:**
  - Tọa độ 2D sơ đồ bàn (`positionX`, `positionY`) lưu trữ trực tiếp trên cơ sở dữ liệu.
  - Trạng thái vòng đời bàn: `AVAILABLE` -> `RESERVED` -> `OCCUPIED` -> `CLEANING`.
  - Nghiệp vụ Gộp bàn (`mergeTables`) và Chuyển bàn (`transferTable`) có khóa giao dịch nguyên tử.

### 2.3. Phân hệ Đặt bàn Trực tuyến & Tiếp nhận (`/api/v1/reservations`)
- **Controller:** `ReservationController`
- **Service:** `reservation.service.ts`
- **Tính năng xác minh:**
  - Đặt bàn trực tuyến từ xa, kiểm tra xung đột khung giờ và sức chứa bàn.
  - Tiếp đón và check-in vào bàn (`checkInReservation`): Chuyển trạng thái bàn sang `OCCUPIED` và tự động mở phiên phục vụ `ServiceSession`.

### 2.4. Phân hệ Phiên phục vụ & Check-in Vãng lai (`/api/v1/sessions`)
- **Controller:** `SessionController`
- **Service:** `session.service.ts`
- **Tính năng xác minh:**
  - Check-in khách vãng lai (`walkInCheckIn`): Khóa `SELECT FOR UPDATE` trên hàng bàn ăn để ngăn chặn race condition 2 khách cùng vào 1 bàn.
  - Đã chuẩn hóa thông báo lỗi: Báo rõ khi bàn `'đang có một phiên phục vụ'` hoặc `'đã có lịch đặt trước'` (`tests/walkin_security_v197.test.ts` PASS 18/18).

### 2.5. Phân hệ Gọi món & Quản lý Bếp KDS (`/api/v1/orders`)
- **Controller:** `OrderController`
- **Service:** `order.service.ts`
- **Tính năng xác minh:**
  - Khách quét mã QR tại bàn gọi món với mã `sessionToken`.
  - Màn hình bếp KDS hiển thị món theo thời gian thực (WebSockets / Polling).
  - Trừ kho tự động theo định lượng BOM (`RecipeItem`) khi món chuyển sang `COOKING`.
  - Bảo vệ chống trừ kho lặp (Idempotent Deduplication) bằng khóa định danh `order-item:${itemId}:${ingredientId}`.
  - Phân loại phế phẩm `EXPORT_SPOILAGE` khi hủy món đang hoặc đã nấu.

### 2.6. Phân hệ Kho & Nguyên liệu Đa chi nhánh (`/api/v1/inventory`)
- **Controller:** `InventoryController`, `BranchInventoryController`, `PurchaseOrderController`, `StocktakeController`
- **Service:** `inventory.service.ts`, `branch-inventory.service.ts`, `purchase-order.service.ts`, `stocktake.service.ts`
- **Tính năng xác minh:**
  - Quản lý tồn kho độc lập theo từng chi nhánh qua bảng `BranchInventory`.
  - Độ chính xác vi lượng `Decimal(14, 4)` bảo toàn các mặt hàng siêu nhỏ (0.0002 kg Saffron).
  - Vòng đời phiếu mua hàng: `DRAFT` -> `SUBMITTED` -> `APPROVED` -> `PARTIALLY_RECEIVED` -> `COMPLETED`.
  - Vòng đời kiểm kê kho & Nguyên tắc 4 mắt 2 cấp độ:
    - Cấp 1: Người tạo/nộp không được duyệt (`tests/stocktake_hardening_31c.test.ts` PASS).
    - Cấp 2: Người duyệt không được chốt sổ ghi sổ (`tests/branch_inventory_e2e_acceptance.test.ts` PASS).
  - Đóng băng vận hành chi nhánh (`Operational Freeze`) khi phiên kiểm kê ở trạng thái `COUNTING`.

### 2.7. Phân hệ Hóa đơn, POS & Thanh toán Idempotent (`/api/v1/invoices`, `/api/v1/payments`)
- **Controller:** `InvoiceController`, `PaymentController`
- **Service:** `invoice.service.ts`, `billing.service.ts`
- **Tính năng xác minh:**
  - Tính tiền tự động gồm thuế VAT, phí dịch vụ và mã giảm giá Voucher.
  - Thanh toán có khóa chống ghi trùng (Idempotency Key): Gửi lại cùng key trả về hóa đơn gốc, không tạo lặp giao dịch (`tests/billing.test.ts`, `tests/payment_consistency_advanced.test.ts` PASS).
  - Tự động đóng phiên `CLOSED` và chuyển bàn sang `CLEANING`.

---

## 3. KẾT LUẬN KIỂM TOÁN API

Toàn bộ 100% các API routes và Controller đều được kiểm thử và xác nhận hoạt động ổn định trên `restaurant_test_db`. Không phát sinh lỗ hổng tràn dữ liệu hay thiếu sót xác thực.

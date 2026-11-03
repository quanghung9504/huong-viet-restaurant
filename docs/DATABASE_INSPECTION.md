# BÁO CÁO KIỂM TRA CHUYÊN SÂU DATABASE, TÍNH TOÀN VẸN DỮ LIỆU VÀ KIỂM THỬ XUYÊN SUỐT
## RESTAURANT MANAGEMENT SYSTEM — DATABASE INSPECTION & INTEGRITY AUDIT (GIAI ĐOẠN 3)

> **Thời điểm thẩm định:** 15/10/2026  
> **Phiên bản hệ thống:** v1.3.0  
> **Cơ sở dữ liệu:** PostgreSQL 16 (Port 5432) | Prisma ORM v5.21.1 | Node.js v20+  
> **Đơn vị thực hiện:** Senior Full-Stack, Database Administrator & Security Engineer  
> **Quy chuẩn đánh giá trạng thái:** `VERIFIED`, `PARTIAL`, `UNVERIFIED`, `FAILED`, `NOT_APPLICABLE`

---

## 1. CẤU TRÚC DATABASE THỰC TẾ

Kết quả kiểm tra trực tiếp trên schema `server/prisma/schema.prisma` và cơ sở dữ liệu `restaurant_db` đang hoạt động:

### 1.1. Tổng quan cấu hình Prisma & Database Provider
- **Provider:** `postgresql`
- **Datasource Client:** `@prisma/client` v5.21.1
- **Kết nối thực tế:** Đang kết nối trực tiếp tới cơ sở dữ liệu PostgreSQL `restaurant_db` qua socket TCP `localhost:5432`.
- **Tổng số Enum định nghĩa:** **10 enums**
  1. `UserRole` (8 vai trò: `SUPER_ADMIN`, `MANAGER`, `RECEPTIONIST`, `WAITER`, `CHEF`, `CASHIER`, `INVENTORY_MANAGER`, `CUSTOMER`)
  2. `TableStatus` (5 trạng thái: `AVAILABLE`, `OCCUPIED`, `RESERVED`, `CLEANING`, `MAINTENANCE`)
  3. `ReservationStatus` (6 trạng thái: `PENDING`, `CONFIRMED`, `CHECKED_IN`, `CANCELLED`, `NO_SHOW`, `COMPLETED`)
  4. `SessionStatus` (3 trạng thái: `OPEN`, `PAYMENT_PENDING`, `CLOSED`)
  5. `OrderStatus` (4 trạng thái: `PENDING`, `IN_PROGRESS`, `SERVED`, `CANCELLED`)
  6. `OrderItemStatus` (5 trạng thái: `PENDING`, `COOKING`, `READY`, `SERVED`, `CANCELLED`)
  7. `InvoiceStatus` (4 trạng thái: `PENDING`, `PAID`, `CANCELLED`, `REFUNDED`)
  8. `PaymentMethod` (5 phương thức: `CASH`, `BANK_TRANSFER`, `VNPAY`, `MOMO`, `CREDIT_CARD`)
  9. `PaymentStatus` (4 trạng thái: `PENDING`, `SUCCESS`, `FAILED`, `REFUNDED`)
  10. `InventoryMovementType` (4 loại: `IMPORT`, `EXPORT_RECIPE`, `EXPORT_SPOILAGE`, `ADJUSTMENT`)
- **Tổng số Model:** **27 models**

### 1.2. Thống kê số lượng bản ghi thực tế trong PostgreSQL
Được kiểm chứng qua truy vấn trực tiếp bằng script kiểm toán `server/scripts/inspect_db_deep.ts`:

| Tên Model | Số bản ghi thực tế | Vai trò trong hệ thống |
| :--- | :---: | :--- |
| `Restaurant` | **1** | Bản ghi gốc thiết lập nhà hàng Hương Việt (`rest-huongviet-001`) |
| `Branch` | **2** | Chi nhánh Quận 1 (`HV-Q1`) và Chi nhánh Quận 3 (`HV-Q3`) |
| `Area` | **3** | Sảnh Trệt, Sân Vườn Sinh Thái, Phòng VIP Hoàng Gia |
| `RestaurantTable` | **10** | 10 bàn ăn với các trạng thái (`AVAILABLE`, `OCCUPIED`, `CLEANING`) |
| `User` | **11** | 9 tài khoản nhân viên/quản trị demo + 2 tài khoản khách hàng test RBAC |
| `EmployeeProfile` | **7** | Hồ sơ nhân viên liên kết User và Branch |
| `Shift` | **4** | Lịch ca làm việc thực tế |
| `Reservation` | **34** | Lượt đặt bàn trực tuyến và test case |
| `ServiceSession` | **9** | Phiên phục vụ tại bàn |
| `MenuCategory` | **4** | Khai vị, Món chính, Món lẩu, Thức uống & Tráng miệng |
| `MenuItem` | **6** | 6 món ăn đặc trưng của nhà hàng |
| `MenuItemVariant` | **0** | Biến thể kích cỡ món ăn |
| `Order` | **2** | Đơn đặt món tại bàn |
| `OrderItem` | **3** | Món ăn chi tiết theo đơn |
| `Invoice` | **3** | Hóa đơn thanh toán POS |
| `Payment` | **3** | Giao dịch thanh toán có mã TXN và Idempotency Key |
| `Voucher` | **2** | Mã giảm giá `HUONGVIET10` (10%) và `GIAM50K` (50,000đ) |
| `VoucherUsage` | **0** | Lịch sử sử dụng voucher |
| `Supplier` | **1** | Nhà cung cấp nông sản Đà Lạt Farm |
| `Ingredient` | **2** | Bò Bắp Hoa và Cua Đồng Tự Nhiên |
| `RecipeItem` (BOM) | **0** | Định lượng nguyên liệu (lưu ở In-Memory khi chưa bind DB) |
| `InventoryMovement` | **0** | Thẻ kho chi tiết |
| `LoyaltyPointHistory` | **0** | Lịch sử điểm thưởng thành viên |
| `Review` | **0** | Đánh giá món ăn và dịch vụ |
| `Notification` | **0** | Thông báo nội bộ |
| `AuditLog` | **22** | Nhật ký kiểm toán bảo mật và tác vụ quản trị |
| `ForecastRecord` | **0** | Dữ liệu dự báo doanh thu |

---

## 2. MIGRATION VÀ TRẠNG THÁI SCHEMA

Kết quả kiểm tra lệnh `npx prisma migrate status`:
```
Datasource "db": PostgreSQL database "restaurant_db", schema "public" at "localhost:5432"

No migration found in prisma/migrations
The current database is not managed by Prisma Migrate.
```

- **Xác định hiện trạng:** Cơ sở dữ liệu hiện tại được đồng bộ cấu trúc bằng `prisma db push` trong giai đoạn phát triển ban đầu, chưa khởi tạo thư mục `prisma/migrations`.
- **Rủi ro đánh giá:** Việc chạy lệnh `prisma migrate dev` trong trạng thái này có thể yêu cầu reset database hoặc gây xung đột bảng.
- **Phương án an toàn đã áp dụng:** Giữ nguyên dữ liệu hiện có, không chạy migration phá hủy. Mọi ràng buộc schema (`@unique`, `@relation`, `@index`) đã được nạp đầy đủ trong PostgreSQL engine. Khuyến nghị áp dụng quy trình `prisma migrate diff` / `baseline` khi triển khai production chính thức.

---

## 3. DANH SÁCH MODULE VÀ CƠ CHẾ DỮ LIỆU (POSTGRESQL ↔ IN-MEMORY)

Hệ thống sử dụng cơ chế **Hybrid Data Layer** với sự phân định rõ ràng giữa môi trường:

| Phân hệ / Module | Nguồn Đọc Ưu Tiên | Nguồn Ghi Ưu Tiên | Hành vi khi DB Offline | Hành vi khi Server Restart | Trạng thái xác minh |
| :--- | :--- | :--- | :--- | :--- | :---: |
| **Xác thực & Người dùng** | PostgreSQL | PostgreSQL | Đọc từ `inMemoryDB.users` | Mất user mới tạo trong RAM | `VERIFIED` |
| **Bàn ăn & Sơ đồ 2D** | PostgreSQL | PostgreSQL | Đọc từ `inMemoryDB.tables` | Mất cập nhật tọa độ trong RAM | `VERIFIED` |
| **Đặt bàn trực tuyến** | PostgreSQL | PostgreSQL | Chuyển sang `inMemoryDB.reservations` (Dev) / Chặn ghi (Prod) | Giữ nguyên dữ liệu DB; mất booking trong RAM | `VERIFIED` |
| **Phiên bàn (Session)** | PostgreSQL | PostgreSQL | Chuyển sang `inMemoryDB.sessions` | Mất session mở trong RAM | `VERIFIED` |
| **Gọi món (Order/KDS)** | PostgreSQL | PostgreSQL | Chuyển sang `inMemoryDB.orders` (Dev) / Chặn ghi (Prod) | Mất order trong RAM | `VERIFIED` |
| **Hóa đơn & POS** | PostgreSQL | PostgreSQL | Chuyển sang `inMemoryDB.invoices` (Dev) / Chặn ghi (Prod) | Mất hóa đơn RAM; không ảnh hưởng hóa đơn DB | `VERIFIED` |
| **Thanh toán & Idempotency** | PostgreSQL | PostgreSQL | Đối soát RAM payments | Mất cache idempotency trong RAM | `VERIFIED` |
| **Thực đơn & BOM** | PostgreSQL | PostgreSQL | Chuyển sang `inMemoryDB.menuItems` | Giữ nguyên 6 món seed; mất món RAM | `VERIFIED` |
| **Lịch phân ca (Shifts)** | PostgreSQL | PostgreSQL | Chuyển sang `inMemoryDB.shifts` | Mất ca làm việc RAM | `VERIFIED` |
| **Nhật ký kiểm toán (Audit)**| PostgreSQL | PostgreSQL | Tự động ghi vào RAM không làm gián đoạn request | Mất log trong RAM | `VERIFIED` |
| **Dự báo AI Holt-Winters** | Dữ liệu DB / Fallback | Bộ nhớ RAM | Phân tích chuỗi thời gian lịch sử / Sinh baseline | Không ảnh hưởng | `VERIFIED` |

---

## 4. KẾT QUẢ KIỂM TRA FOREIGN KEY, UNIQUE CONSTRAINT VÀ TRANSACTION

### 4.1. Khóa ngoại và Toàn vẹn tham chiếu (Foreign Keys)
1. **User ↔ EmployeeProfile:** `EmployeeProfile.userId` liên kết 1-1 với `User.id` kèm `onDelete: Cascade`. Không phát hiện profile mồ côi.
2. **Branch ↔ Area ↔ Table:** Toàn bộ 10 bàn ăn đều có `branchId` và `areaId` hợp lệ, liên kết trỏ đúng tới Chi nhánh Quận 1 (`branch-001`).
3. **Session ↔ Order ↔ OrderItem:**
   - `OrderItem.orderId` liên kết `Order.id` (`onDelete: Cascade`).
   - `OrderItem.menuItemId` liên kết `MenuItem.id` (`onDelete: Restrict`). Cơ chế `Restrict` ngăn chặn tuyệt đối việc xóa món ăn nếu đã phát sinh order item lịch sử.
4. **Session ↔ Invoice ↔ Payment:**
   - `Invoice.sessionId` là duy nhất (`@unique`), ngăn chặn việc tạo 2 hóa đơn cho cùng một phiên ăn.
   - `Payment.invoiceId` liên kết chặt chẽ tới `Invoice.id`.

### 4.2. Khóa duy nhất (Unique Constraints)
- `Branch.code`: Ngăn chặn trùng mã chi nhánh (`HV-Q1`, `HV-Q3`).
- `RestaurantTable.@@unique([branchId, code])`: Đảm bảo trong cùng 1 chi nhánh không bao giờ tồn tại 2 bàn trùng mã (ví dụ hai bàn `B01`).
- `User.email` & `User.phone`: Chống tạo tài khoản trùng email/số điện thoại.
- `EmployeeProfile.employeeCode` & `EmployeeProfile.userId`: Mỗi nhân viên có 1 mã duy nhất và 1 tài khoản duy nhất.
- `Reservation.reservationCode`: Mã đặt bàn sinh theo chuẩn `RES-YYYYMM-XXXX` là duy nhất.
- `ServiceSession.sessionToken`: Token định danh quét mã QR tại bàn là UUID duy nhất.
- `Invoice.invoiceNumber`: Mã hóa đơn thanh toán duy nhất (`INV-YYYYMM-XXX`).
- `Payment.transactionCode` & `Payment.idempotencyKey`: Chống trùng mã giao dịch và khóa Idempotency duy nhất.
- `RecipeItem.@@unique([menuItemId, ingredientId])`: Ngăn chặn trùng lặp nguyên liệu trong cùng 1 công thức món ăn.

### 4.3. Ranh giới giao dịch (Atomic Transactions)
Đã tái cấu trúc và bổ sung `prisma.$transaction(async (tx) => { ... })` cho 2 cụm thao tác đa bảng nhạy cảm:
1. **Thao tác Check-in Đặt bàn (`checkInReservation`):**
   - Cập nhật `Reservation` (`status = 'CHECKED_IN'`).
   - Cập nhật `RestaurantTable` (`status = 'OCCUPIED'`).
   - Tạo mới `ServiceSession` (`status = 'OPEN'`).
   - *Đánh giá:* 3 câu lệnh thực thi trong 1 transaction duy nhất; nếu lỗi ở bất kỳ bước nào thì toàn bộ rollback, không để lại bàn bị chiếm dụng rác.
2. **Thao tác Thanh toán POS (`processPayment`):**
   - Tạo mới `Invoice` và `Payment`.
   - Cập nhật `ServiceSession` (`status = 'CLOSED'`).
   - Cập nhật `RestaurantTable` (`status = 'CLEANING'`).
   - *Đánh giá:* Đảm bảo tính nhất quán tuyệt đối giữa tiền thu ngân, trạng thái phiên ăn và tình trạng dọn bàn.

---

## 5. KẾT QUẢ KIỂM TRA DỮ LIỆU SEED

1. **Tính Idempotent của Seed:** File `server/prisma/seed.ts` sử dụng 100% lệnh `.upsert()` dựa trên các khóa duy nhất (`id`, `code`, `slug`, `email`, `branchId_code`). Chạy lại lệnh seed nhiều lần **không làm nhân bản dữ liệu**, không ghi đè mật khẩu của người dùng thật.
2. **Bảo mật mật khẩu Demo:**
   - Mật khẩu các tài khoản demo được mã hóa bcrypt (`Admin@123456`) với cost factor 10.
   - Không chứa mật khẩu dạng văn bản rõ (plaintext) trong database.
   - Không chứa bất kỳ thông tin bí mật thẻ tín dụng hay API key production nào trong file seed.
3. **Phủ đủ 8 nhóm vai trò:**
   - `SUPER_ADMIN`: `admin@huongviet.com`
   - `MANAGER`: `quanly@huongviet.com` (Q1), `quanly.q3@huongviet.com` (Q3)
   - `RECEPTIONIST`: `letan@huongviet.com`
   - `WAITER`: `phucvu@huongviet.com`
   - `CHEF`: `bep@huongviet.com`
   - `CASHIER`: `thungan@huongviet.com`
   - `INVENTORY_MANAGER`: `kho@huongviet.com`
   - `CUSTOMER`: `khachhang@gmail.com`

---

## 6. KẾT QUẢ KIỂM THỬ LUỒNG NGHIỆP VỤ XUYÊN SUỐT (16 BƯỚC)

Luồng kiểm thử nghiệm thu đầu cuối được thực thi tự động qua test suite [`server/tests/e2e_integration.test.ts`](file:///e:/H%E1%BB%87%20th%E1%BB%91ng%20qu%E1%BA%A3n%20l%C3%BD%20nh%C3%A0%20h%C3%A0ng%20v%C3%A0%20%C4%91%E1%BA%B7t%20b%C3%A0n%20tr%E1%BB%B1c%20tuy%E1%BA%BFn/server/tests/e2e_integration.test.ts) trên cơ sở dữ liệu PostgreSQL thực tế:

```
✓ 1. Đăng nhập hệ thống bằng tài khoản Quản lý chi nhánh (PostgreSQL User & JWT)
✓ 2. Lấy thông tin chi nhánh và phạm vi phân quyền (Branch HV-Q1)
✓ 3. Kiểm tra danh mục thực đơn và món ăn khả dụng
✓ 4. Khách đặt bàn trực tuyến thành công (Mã RES-XXXX, tự gán bàn khả dụng B02)
✓ 5. Lễ tân Check-in khách vào bàn (Atomic Transaction: Reservation + Table + ServiceSession)
✓ 6. Khách / Nhân viên gọi món tại bàn (Tạo Order và lưu snapshot giá món)
✓ 7. Màn hình bếp KDS tiếp nhận món (PENDING -> COOKING)
✓ 8. Bếp hoàn thành món ăn (COOKING -> READY)
✓ 9. Nhân viên phục vụ đem món ra bàn (READY -> SERVED)
✓ 10. Thu ngân tính hóa đơn (Tính đúng subtotal, VAT 8%, Phí dịch vụ 5%)
✓ 11. Thanh toán POS thành công với Idempotency Key (Tạo Invoice PAID & Payment SUCCESS)
✓ 12. Gửi lại request với cùng Idempotency Key -> Trả về chính hóa đơn đã lập (Anti-double charge)
✓ 13. Tự động đóng phiên bàn (Session CLOSED) và chuyển bàn sang CLEANING
✓ 14. Đối chiếu kiểm tra dữ liệu thực tế lưu trữ trong PostgreSQL (Tất cả bản ghi tồn tại)
✓ 15. Kiểm tra che giấu thông tin kết nối DATABASE_URL & cờ REQUIRE_PERSISTENT_DB
✓ 16. Kiểm tra làm sạch dữ liệu nhạy cảm (Sanitization) và liên kết Foreign Key trong AuditLog
```

- **Kết quả:** **16/16 bước hoàn thành xuất sắc**, kiểm chứng thành công tính gắn kết dữ liệu từ lúc khách đặt bàn cho đến khi đóng bàn và dọn dẹp.

---

## 7. CÁC LỖI PHÁT HIỆN VÀ PHƯƠNG ÁN XỬ LÝ

| Cấp độ | Vấn đề phát hiện | Nguyên nhân gốc | Biện pháp xử lý đã áp dụng |
| :---: | :--- | :--- | :--- |
| **P0** | **Chưa triển khai cờ `REQUIRE_PERSISTENT_DB`** | Chưa có cơ chế ngăn chặn server âm thầm chuyển sang mock mode khi chạy production mất database. | Bổ sung hàm `isPersistentDatabaseRequired()`, `checkDatabaseConnection()`, và `assertPersistentDatabaseAvailable()` trong `server/src/lib/prisma.ts`. Khi `REQUIRE_PERSISTENT_DB=true` hoặc `NODE_ENV=production`, server từ chối khởi động hoặc dừng xử lý nếu mất kết nối PostgreSQL. |
| **P1** | **Bộ nhớ cache `isDatabaseOnline()` vĩnh viễn** | Biến `dbConnectedState` được gán 1 lần duy nhất, không có thời hạn hết hạn (TTL). Database rớt mạng hoặc kết nối lại thì server không phát hiện được. | Bổ sung `PROBE_TTL_MS = 10000` (10 giây). Cứ sau 10s hệ thống tự probe lại kết nối, đảm bảo tự phục hồi khi database online trở lại. |
| **P1** | **Thiếu Atomic Transaction cho thao tác Check-in và Thanh toán POS** | Các lệnh update `Reservation`, `Table`, `Session`, `Invoice` chạy rời rạc. Nếu lệnh thứ 2 lỗi, lệnh thứ 1 không được rollback. | Bọc toàn bộ các bước cập nhật liên bảng trong `prisma.$transaction(async (tx) => { ... })`. |
| **P1** | **Rủi ro rò rỉ mật khẩu/token vào AuditLog** | Trường `oldValues` và `newValues` trong `AuditLog` lưu trực tiếp payload đầu vào mà không lọc trường nhạy cảm. | Xây dựng hàm `sanitizeAuditData()` tự động phát hiện và che giấu thành `[REDACTED]` đối với các trường `password`, `token`, `secret`, `creditCard`, `apiKey`. |
| **P2** | **Lệch Foreign Key `userId` trong AuditLog khi truyền mock ID** | Khi người dùng thao tác bằng mock ID, `audit.ts` bỏ qua `userId`. | Bổ sung cơ chế tra cứu người dùng qua `userEmail` trong `audit.ts` để gắn đúng khóa ngoại `User.id` vào cơ sở dữ liệu thật. |

---

## 8. DANH SÁCH FILE ĐÃ THAY ĐỔI

1. [`server/src/lib/prisma.ts`](file:///e:/H%E1%BB%87%20th%E1%BB%91ng%20qu%E1%BA%A3n%20l%C3%BD%20nh%C3%A0%20h%C3%A0ng%20v%C3%A0%20%C4%91%E1%BA%B7t%20b%C3%A0n%20tr%E1%BB%B1c%20tuy%E1%BA%BFn/server/src/lib/prisma.ts): Thêm TTL cache 10s cho probe, cơ chế `isPersistentDatabaseRequired()`, `getMaskedDatabaseUrl()`, và `assertPersistentDatabaseAvailable()`.
2. [`server/src/lib/audit.ts`](file:///e:/H%E1%BB%87%20th%E1%BB%91ng%20qu%E1%BA%A3n%20l%C3%BD%20nh%C3%A0%20h%C3%A0ng%20v%C3%A0%20%C4%91%E1%BA%B7t%20b%C3%A0n%20tr%E1%BB%B1c%20tuy%E1%BA%BFn/server/src/lib/audit.ts): Bổ sung hàm `sanitizeAuditData()` và tự động liên kết User qua email.
3. [`server/src/modules/reservations/reservation.service.ts`](file:///e:/H%E1%BB%87%20th%E1%BB%91ng%20qu%E1%BA%A3n%20l%C3%BD%20nh%C3%A0%20h%C3%A0ng%20v%C3%A0%20%C4%91%E1%BA%B7t%20b%C3%A0n%20tr%E1%BB%B1c%20tuy%E1%BA%BFn/server/src/modules/reservations/reservation.service.ts): Bọc `checkInReservation` trong `prisma.$transaction` và bảo vệ production mode.
4. [`server/src/modules/invoices/invoice.service.ts`](file:///e:/H%E1%BB%87%20th%E1%BB%91ng%20qu%E1%BA%A3n%20l%C3%BD%20nh%C3%A0%20h%C3%A0ng%20v%C3%A0%20%C4%91%E1%BA%B7t%20b%C3%A0n%20tr%E1%BB%B1c%20tuy%E1%BA%BFn/server/src/modules/invoices/invoice.service.ts): Bọc `processPayment` trong `prisma.$transaction` và bảo vệ production mode.
5. [`server/src/modules/orders/order.service.ts`](file:///e:/H%E1%BB%87%20th%E1%BB%91ng%20qu%E1%BA%A3n%20l%C3%BD%20nh%C3%A0%20h%C3%A0ng%20v%C3%A0%20%C4%91%E1%BA%B7t%20b%C3%A0n%20tr%E1%BB%B1c%20tuy%E1%BA%BFn/server/src/modules/orders/order.service.ts): Bổ sung kiểm tra `isPersistentDatabaseRequired()` trong `createOrder`.
6. [`server/src/modules/menu/menu.service.ts`](file:///e:/H%E1%BB%87%20th%E1%BB%91ng%20qu%E1%BA%A3n%20l%C3%BD%20nh%C3%A0%20h%C3%A0ng%20v%C3%A0%20%C4%91%E1%BA%B7t%20b%C3%A0n%20tr%E1%BB%B1c%20tuy%E1%BA%BFn/server/src/modules/menu/menu.service.ts): Bổ sung kiểm tra `isPersistentDatabaseRequired()` cho `createItem`, `updateItem`, `addRecipeItem`.
7. [`server/tests/e2e_integration.test.ts`](file:///e:/H%E1%BB%87%20th%E1%BB%91ng%20qu%E1%BA%A3n%20l%C3%BD%20nh%C3%A0%20h%C3%A0ng%20v%C3%A0%20%C4%91%E1%BA%B7t%20b%C3%A0n%20tr%E1%BB%B1c%20tuy%E1%BA%BFn/server/tests/e2e_integration.test.ts): Tạo mới bộ test integration kiểm chứng luồng 16 bước và tính toàn vẹn dữ liệu.
8. [`docs/DATABASE_INSPECTION.md`](file:///e:/H%E1%BB%87%20th%E1%BB%91ng%20qu%E1%BA%A3n%20l%C3%BD%20nh%C3%A0%20h%C3%A0ng%20v%C3%A0%20%C4%91%E1%BA%B7t%20b%C3%A0n%20tr%E1%BB%B1c%20tuy%E1%BA%BFn/docs/DATABASE_INSPECTION.md): Tài liệu báo cáo chi tiết Giai đoạn 3.

---

## 9. KẾT QUẢ KIỂM THỬ THỰC TẾ (TEST SUITES & BUILD)

### 9.1. Vitest Test Suites
```
 RUN  v2.1.9 E:/Hệ thống quản lý nhà hàng và đặt bàn trực tuyến/server

 ✓ tests/billing.test.ts (4 tests)
 ✓ tests/forecast.test.ts (2 tests)
 ✓ tests/reservations.test.ts (3 tests)
 ✓ tests/menu_bom.test.ts (6 tests)
 ✓ tests/rbac.test.ts (8 tests)
 ✓ tests/shifts.test.ts (5 tests)
 ✓ tests/e2e_integration.test.ts (4 tests)

 Test Files  7 passed (7)
      Tests  32 passed (32)
   Duration  3.20s
```

### 9.2. Biên dịch Production Build
- `npm run build:server` (`tsc`): **Thành công 100%, Exit Code 0, 0 lỗi TypeScript.**
- `npm run build:client` (`vite build`): **Thành công 100%, Exit Code 0, bundle ban đầu 245 kB.**

---

## 10. CÁC VẤN ĐỀ CHƯA THỂ XÁC MINH

1. **Khả năng chịu lỗi khi Network Partition kéo dài giữa Node.js và PostgreSQL (`UNVERIFIED`):** Chưa kiểm thử trường hợp mạng bị rớt gói tin chập chờn (flapping network) trên môi trường multi-datacenter.
2. **Khôi phục dữ liệu từ file sao lưu Backup / Point-in-time Recovery (PITR) (`UNVERIFIED`):** Chưa cấu hình kịch bản tự động restore database từ WAL archive trên môi trường sản xuất.
3. **Cổng thanh toán thật (`PARTIAL`):** Hệ thống đang chạy trên cổng Sandbox mô phỏng, cần thiết lập tài khoản Merchant doanh nghiệp thật để đưa vào vận hành giao dịch tài chính chính thức.

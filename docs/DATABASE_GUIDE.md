# CẨM NANG THIẾT KẾ VÀ QUẢN TRỊ CƠ SỞ DỮ LIỆU
## (Database Architecture, Schema & Prisma Migration Guide)

> **Hệ quản trị CSDL:** PostgreSQL 16.15 (x64)  
> **ORM & Migration Tool:** Prisma ORM 5.21.1  
> **Tên Cơ sở Dữ liệu:** `restaurant_db`  
> **Giai đoạn nghiệm thu:** Giai đoạn 7 — Final Acceptance & Academic Demo Readiness

---

## 1. TỔNG QUAN KIẾN TRÚC CƠ SỞ DỮ LIỆU

Cơ sở dữ liệu của Hệ thống quản lý nhà hàng và đặt bàn trực tuyến được thiết kế theo chuẩn hóa dữ liệu quan hệ (3NF), đảm bảo toàn vẹn tham chiếu thông qua khóa ngoại (`FOREIGN KEY` với `ON DELETE RESTRICT` hoặc `CASCADE` phù hợp), chỉ mục đánh dấu (`INDEXES`), và các ràng buộc duy nhất (`UNIQUE CONSTRAINTS`).

Hệ thống bao gồm **27 bảng dữ liệu** được tổ chức thành 7 phân hệ nghiệp vụ chính:
1. **Phân hệ Tổ chức & Người dùng:** `Branch`, `User`, `AccountLock`
2. **Phân hệ Bàn ăn & Đặt bàn:** `Table`, `Reservation`
3. **Phân hệ Thực đơn & Định lượng (BOM):** `MenuCategory`, `MenuItem`, `Ingredient`, `RecipeItem`
4. **Phân hệ Vận hành & Phục vụ:** `ServiceSession`, `Order`, `OrderItem`, `TableCall`
5. **Phân hệ Thu ngân & Hóa đơn:** `Invoice`, `Payment`, `PaymentReconciliation`, `IdempotencyKey`
6. **Phân hệ Kho bãi & Biến động tồn:** `InventoryMovement`, `StockAudit`, `StockAuditItem`
7. **Phân hệ Quản trị nhân sự & Tiếp thị:** `Shift`, `ShiftAssignment`, `Promotion`, `PromotionUsage`, `AuditLog`, `SystemConfig`

---

## 2. DANH MỤC 27 BẢNG DỮ LIỆU (DATA DICTIONARY)

| STT | Tên Bảng (Prisma Model) | Phân hệ Nghiệp vụ | Mô tả chức năng | Ràng buộc chính / Khóa chính & ngoại |
|:---:|:------------------------|:------------------|:----------------|:-------------------------------------|
| 1 | `Branch` | Tổ chức | Chi nhánh nhà hàng | PK `id`, `name`, `code` (Unique), `address`, `phone` |
| 2 | `User` | Người dùng | Tài khoản nhân viên & khách | PK `id`, `email` (Unique), `phone` (Unique), `role`, `branchId` (FK) |
| 3 | `AccountLock` | Bảo mật | Khóa tài khoản khi brute-force | PK `id`, `userId` (FK Unique), `failedAttempts`, `lockedUntil` |
| 4 | `Table` | Bàn ăn | Quản lý bàn theo khu vực | PK `id`, `branchId` (FK), `tableNumber`, `capacity`, `status`, `zone` |
| 5 | `Reservation` | Đặt bàn | Đặt bàn trực tuyến & tại chỗ | PK `id`, `code` (Unique), `branchId`, `tableId`, `status`, `reservationTime` |
| 6 | `MenuCategory` | Thực đơn | Danh mục món ăn | PK `id`, `name`, `displayOrder`, `branchId` (FK) |
| 7 | `MenuItem` | Thực đơn | Món ăn, đồ uống | PK `id`, `code` (Unique), `categoryId` (FK), `price`, `status`, `isVegetarian` |
| 8 | `Ingredient` | Kho bãi | Danh mục nguyên vật liệu | PK `id`, `code` (Unique), `name`, `unit`, `currentStock`, `minStock` |
| 9 | `RecipeItem` | Định lượng (BOM) | Công thức chế biến món | PK `id`, `menuItemId` (FK), `ingredientId` (FK), `quantity` |
| 10 | `ServiceSession` | Vận hành | Phiên ăn tại bàn | PK `id`, `tableId` (FK), `branchId` (FK), `status`, `openedAt`, `closedAt` |
| 11 | `Order` | Vận hành | Đơn gọi món gắn với phiên | PK `id`, `orderNumber` (Unique), `sessionId` (FK), `creatorId` (FK), `status` |
| 12 | `OrderItem` | Vận hành | Chi tiết món gọi trong đơn | PK `id`, `orderId` (FK), `menuItemId` (FK), `quantity`, `price`, `status` |
| 13 | `TableCall` | Vận hành | Khách gọi phục vụ qua QR | PK `id`, `tableId` (FK), `sessionId` (FK), `callType`, `status`, `resolvedAt` |
| 14 | `Invoice` | Thu ngân | Hóa đơn thanh toán | PK `id`, `invoiceNumber` (Unique), `sessionId` (FK), `status`, `finalAmount` |
| 15 | `Payment` | Thu ngân | Giao dịch thanh toán | PK `id`, `invoiceId` (FK), `transactionCode` (Unique), `amount`, `method`, `status` |
| 16 | `PaymentReconciliation` | Thu ngân | Bản ghi đối soát cổng thanh toán | PK `id`, `transactionCode` (Unique), `reconciledBy` (FK), `status` |
| 17 | `IdempotencyKey` | Thu ngân | Khóa chống trùng lặp request | PK `id`, `key` (Unique), `route`, `responseStatus`, `responseBody`, `expiresAt` |
| 18 | `InventoryMovement` | Kho bãi | Thẻ kho ghi nhận biến động | PK `id`, `ingredientId` (FK), `movementType`, `quantity`, `unitPrice` |
| 19 | `StockAudit` | Kho bãi | Phiếu kiểm kê kho | PK `id`, `branchId` (FK), `auditorId` (FK), `status`, `auditDate` |
| 20 | `StockAuditItem` | Kho bãi | Chi tiết kiểm kê theo món | PK `id`, `stockAuditId` (FK), `ingredientId` (FK), `systemStock`, `actualStock` |
| 21 | `Shift` | Nhân sự | Định nghĩa ca làm việc | PK `id`, `branchId` (FK), `shiftName`, `startTime`, `endTime` |
| 22 | `ShiftAssignment` | Nhân sự | Phân công nhân viên vào ca | PK `id`, `shiftId` (FK), `userId` (FK), `workDate`, `status` (Unique ghép) |
| 23 | `Promotion` | Tiếp thị | Mã giảm giá / Voucher | PK `id`, `code` (Unique), `discountType`, `discountValue`, `validFrom`, `validTo` |
| 24 | `PromotionUsage` | Tiếp thị | Lịch sử sử dụng voucher | PK `id`, `promotionId` (FK), `userId` (FK), `invoiceId` (FK), `usedAt` |
| 25 | `AuditLog` | Giám sát | Nhật ký kiểm toán hệ thống | PK `id`, `userId` (FK), `action`, `resource`, `resourceId`, `details`, `ipAddress` |
| 26 | `SystemConfig` | Quản trị | Tham số vận hành động | PK `id`, `configKey` (Unique), `configValue`, `description` |
| 27 | `_prisma_migrations` | Hệ thống | Bảng lịch sử migration của Prisma | PK `id`, `checksum`, `finished_at`, `migration_name` |

---

## 3. MỐI QUAN HỆ THỰC THỂ (ERD & RELATIONSHIPS)

```
[Branch] 1──* [User] 1──* [ShiftAssignment] *──1 [Shift]
   │             │
   │ 1           │ 1
   *             *
[Table] 1──* [Reservation]
   │
   │ 1
   *
[ServiceSession] 1──* [Order] 1──* [OrderItem] *──1 [MenuItem] *──1 [MenuCategory]
   │                     │                               │
   │ 1                   *                               * 1
   *                  [TableCall]                   [RecipeItem]
[Invoice] 1──* [Payment]                                 │ *
   │                                                     │
   │ 1                                                   * 1
   *                                                [Ingredient] 1──* [InventoryMovement]
[PromotionUsage] *──1 [Promotion]
```

### Các quy tắc toàn vẹn nghiệp vụ cốt lõi:
1. **Giá món được Snapshot:** Bảng `OrderItem` và `Invoice` lưu snapshot đơn giá tại thời điểm phát sinh. Bất kỳ sự thay đổi giá nào trong bảng `MenuItem` đều không làm sai lệch số liệu doanh thu lịch sử.
2. **Định lượng BOM trừ kho tự động:** Khi hóa đơn được thanh toán (`Invoice.status = 'PAID'`), hệ thống đọc `RecipeItem` của từng `OrderItem` đã phục vụ (`SERVED`), tính toán định lượng cần xuất và tạo các bản ghi `InventoryMovement` (Loại `AUTO_EXPORT_SALE`), đồng thời giảm `Ingredient.currentStock` tương ứng trong một transaction nguyên tử.
3. **Chống Overbooking & Chống Trùng ca:**
   - Đặt bàn sử dụng thuật toán kiểm tra giao thoa khoảng thời gian kết hợp buffer đệm 15 phút.
   - Phân ca kiểm tra ràng buộc `@@unique([shiftId, userId, workDate])` ngăn nhân viên bị phân trùng ca trong cùng một ngày.

---

## 4. QUẢN LÝ MIGRATION THEO CHUẨN PRISMA

### 4.1. Cấu trúc thư mục Migration trong Git
Migration baseline của dự án được lưu trữ tại:
`server/prisma/migrations/0_init/migration.sql` (kích thước: 24,241 bytes, UTF-8 sạch BOM).

Tập tin SQL này bao gồm:
- Định nghĩa toàn bộ 27 bảng dữ liệu.
- Định nghĩa các kiểu `ENUM` (như `UserRole`, `TableStatus`, `ReservationStatus`, `OrderStatus`, `InvoiceStatus`, `PaymentMethod`, `MovementType`).
- Toàn bộ chỉ mục tối ưu tìm kiếm (`INDEX`) và ràng buộc duy nhất (`UNIQUE`).
- Toàn bộ các khóa ngoại với hành vi `ON DELETE CASCADE` / `ON DELETE RESTRICT`.

### 4.2. Khả năng triển khai trên Cơ sở dữ liệu trống (Empty Database)
Để chứng minh migration baseline hoạt động độc lập, hệ thống có thể tạo mới database từ đầu:
```bash
# 1. Tạo database trống
psql -U postgres -c "CREATE DATABASE restaurant_db_staging;"

# 2. Triển khai migration baseline
DATABASE_URL="postgresql://postgres:password@localhost:5432/restaurant_db_staging" npx prisma migrate deploy

# 3. Kết quả: 27 bảng dữ liệu và bảng _prisma_migrations được tạo đầy đủ với 0 lỗi.
```

---

## 5. QUY TRÌNH THỰC HIỆN BASELINE TRÊN DATABASE CHÍNH (ZERO-LOSS MIGRATION PLAN)

> [!IMPORTANT]
> **Nguyên tắc an toàn:** Tuyệt đối không tự động chạy `prisma migrate resolve --applied 0_init` khi chưa thực hiện đầy đủ 5 bước kiểm tra và sao lưu dưới đây. Không chạy `prisma migrate dev` trên môi trường vận hành.

### Bước 1: Sao lưu toàn diện và xác minh bản sao lưu
Trước bất kỳ thao tác thay đổi nào trên cơ sở dữ liệu chính:
```cmd
cd server
scripts\backup_db.bat
scripts\verify_backup.bat
```
Xác nhận mã băm SHA-256 đã được sinh và danh mục bảng (TOC) đọc thành công.

### Bước 2: Kiểm tra độ lệch cấu trúc (Schema Drift Check)
Đảm bảo cơ sở dữ liệu hiện hữu khớp 100% với `schema.prisma`:
```cmd
npx prisma migrate diff --from-schema-datamodel prisma/schema.prisma --to-schema-datasource prisma/schema.prisma --script
```
Nếu màn hình thông báo `No difference detected.`, cơ sở dữ liệu hoàn toàn an toàn để baseline.

### Bước 3: Đánh dấu Migration Baseline đã áp dụng
Ghi nhận phiên bản `0_init` vào bảng quản lý migration của Prisma:
```cmd
npx prisma migrate resolve --applied 0_init
```

### Bước 4: Kiểm tra trạng thái Migration
```cmd
npx prisma migrate status
```
Kết quả kỳ vọng:
```
Database schema is up to date!
1 migration found in prisma/migrations
1 migration applied
```

### Bước 5: Kế hoạch quay lui (Rollback Procedure) — Tuân thủ nguyên tắc "Halt & Assess"
Nếu lệnh `migrate resolve` gặp sự cố:
1. **Dừng ngay lập tức:** Không chạy thêm bất kỳ lệnh thử nghiệm nào.
2. **Khảo sát trạng thái:**
   ```sql
   SELECT * FROM "_prisma_migrations";
   ```
3. **Đánh giá rủi ro:** Bản ghi baseline chỉ ghi metadata vào bảng `_prisma_migrations`, hoàn toàn không can thiệp hay làm mất dữ liệu của 26 bảng nghiệp vụ.
4. **Phục hồi an toàn:** Nếu cần khôi phục lại trạng thái trước baseline:
   - Nếu bảng `_prisma_migrations` mới chỉ vừa tạo và chưa áp dụng thêm migration nào:
     ```sql
     DROP TABLE IF EXISTS "_prisma_migrations";
     ```
   - Trong trường hợp xấu nhất có sự cố bất thường: Khôi phục lại bản backup vật lý đã xác minh bằng `scripts\restore_db.bat`.

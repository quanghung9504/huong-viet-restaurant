# BÁO CÁO NGHIỆM THU ĐỢT 2 — CHECKPOINT 2.1A
## PURCHASE ORDER FOUNDATION & SECURITY VERIFICATION
### HỆ THỐNG QUẢN LÝ NHÀ HÀNG & ĐẶT BÀN TRỰC TUYẾN HƯƠNG VIỆT

**Thời điểm hoàn thành:** 25/11/2026  
**Chế độ thực thi:** CONTROLLED IMPLEMENTATION — CHỈ TRIỂN KHAI DUY NHẤT CHECKPOINT 2.1A  
**Cơ sở dữ liệu kiểm thử:** `restaurant_test_db` (Xác thực 100% bằng câu lệnh `SELECT current_database()`)  
**Cơ sở dữ liệu vận hành (`restaurant_db`):** NGUYÊN VẸN 100%, KHÔNG CHẠY MIGRATION, KHÔNG GHI DỮ LIỆU.  
**Tồn kho nguyên liệu (`Ingredient.currentStock`):** NGUYÊN VẸN 100%, TUYỆT ĐỐI KHÔNG TĂNG/GIẢM.  

---

## 1. THÔNG TIN GIT CHECKPOINT

- **Git HEAD trước khi triển khai:** `6a0d1aaf520f82e7ece20022e77027ae47aad694`
- **Git HEAD sau khi triển khai:** `6a0d1aaf520f82e7ece20022e77027ae47aad694` (Chưa commit, chưa push theo đúng quy định).
- **Trạng thái Git (`git status --short`):**
  - File sửa đổi cho Checkpoint 2.1A:
    - `server/prisma/schema.prisma`
    - `server/src/modules/inventory/inventory.routes.ts`
  - File mới tạo cho Checkpoint 2.1A:
    - `server/src/modules/inventory/purchase-order.service.ts`
    - `server/src/modules/inventory/purchase-order.controller.ts`
    - `server/tests/purchase_order_foundation.test.ts`
    - `docs/PHASE_2_CHECKPOINT_2_1A_REPORT.md`

---

## 2. SCHEMA CƠ SỞ DỮ LIỆU MỚI & QUAN HỆ TOÀN VẸN

Đã bổ sung 3 Enums và 4 Models mới vào `server/prisma/schema.prisma`:

### Enums Mới
1. `PurchaseOrderStatus`: `DRAFT`, `SUBMITTED`, `APPROVED`, `PARTIALLY_RECEIVED`, `COMPLETED`, `CANCELLED`
2. `PurchaseOrderItemStatus`: `PENDING`, `PARTIALLY_RECEIVED`, `COMPLETED`, `CANCELLED`
3. `ReceiptStatus`: `RECEIVED`, `CANCELLED`

### Models Mới & Quan Hệ Khóa Ngoại
1. **`PurchaseOrder` (Phiếu Mua Hàng / Nhập Kho Header):**
   - Khóa chính: `id String @id @default(uuid())`
   - Mã phiếu: `poNumber String @unique` (Format tự động: `PO-YYYYMM-XXXX`)
   - Chi nhánh: `branchId String` $\to$ Liên kết `Branch`
   - Nhà cung cấp: `supplierId String?` $\to$ Liên kết `Supplier`, kèm `supplierName String` (snapshot tên NCC)
   - Trạng thái: `status PurchaseOrderStatus @default(DRAFT)`
   - Tiền tệ: `totalEstimatedAmount Decimal`, `totalActualAmount Decimal`
   - Ngày giao dự kiến: `expectedDate DateTime?`, Ghi chú: `notes String?`
   - Người lập: `createdById String` $\to$ Liên kết `User` (`POCreatedBy`)
   - Người duyệt: `approvedById String?` $\to$ Liên kết `User` (`POApprovedBy`), `approvedAt DateTime?`
   - Người hoàn tất: `completedById String?` $\to$ Liên kết `User` (`POCompletedBy`), `completedAt DateTime?`
   - Người hủy: `cancelledById String?` $\to$ Liên kết `User` (`POCancelledBy`), `cancelledAt DateTime?`, `cancelReason String?`
   - Quan hệ: `items PurchaseOrderItem[]`, `receipts PurchaseOrderReceipt[]`
   - Chỉ mục: `@@index([branchId, status])`, `@@index([poNumber])`, `@@index([createdAt])`

2. **`PurchaseOrderItem` (Chi Tiết Mặt Hàng Đặt Mua):**
   - Khóa chính: `id String @id @default(uuid())`
   - Liên kết PO: `purchaseOrderId String` $\to$ `PurchaseOrder` (onDelete: Cascade)
   - Nguyên liệu: `ingredientId String` $\to$ `Ingredient` (onDelete: Restrict)
   - Số lượng đặt: `expectedQty Decimal`
   - Số lượng nhận lũy kế: `receivedQty Decimal @default(0)`
   - Đơn giá thỏa thuận: `unitPrice Decimal`, Đơn vị tính: `unit String`
   - Trạng thái: `status PurchaseOrderItemStatus @default(PENDING)`
   - Chỉ mục: `@@unique([purchaseOrderId, ingredientId])`, `@@index([purchaseOrderId])`

3. **`PurchaseOrderReceipt` (Đợt Nhận Hàng Header):**
   - Khóa chính: `id String @id @default(uuid())`
   - Mã đợt nhận: `receiptNumber String @unique` (Format: `REC-PO-YYYYMM-XXXX-01`)
   - Phiếu cha: `purchaseOrderId String` $\to$ `PurchaseOrder`
   - Chi nhánh: `branchId String` $\to$ `Branch`
   - Số phiếu giao hàng/Hóa đơn đỏ: `deliveryNoteNumber String?`
   - Người nhận: `receivedById String` $\to$ `User` (`ReceiptReceivedBy`)
   - Thời điểm nhận: `receivedAt DateTime @default(now())`
   - Khóa chống lặp: `idempotencyKey String @unique`
   - Chỉ mục: `@@index([purchaseOrderId])`, `@@index([branchId, receivedAt])`, `@@index([idempotencyKey])`

4. **`PurchaseOrderReceiptItem` (Chi Tiết Mặt Hàng Trong Đợt Nhận):**
   - Khóa chính: `id String @id @default(uuid())`
   - Liên kết đợt nhận: `receiptId String` $\to$ `PurchaseOrderReceipt` (onDelete: Cascade)
   - Liên kết dòng đặt mua: `purchaseOrderItemId String` $\to$ `PurchaseOrderItem` (onDelete: Restrict)
   - Nguyên liệu: `ingredientId String` $\to$ `Ingredient` (onDelete: Restrict)
   - Số lượng thực nhận: `receivedQty Decimal`
   - Số lượng từ chối/trả lại: `rejectedQty Decimal @default(0)`
   - Lý do từ chối: `rejectionReason String?`
   - Đơn giá thực tế trên hóa đơn: `actualUnitPrice Decimal`

---

## 3. DANH SÁCH API ĐÃ TRIỂN KHAI (CHECKPOINT 2.1A)

Tất cả các API được bảo vệ bằng middleware JWT và ma trận RBAC theo `server/src/lib/permissions.ts`:

| STT | Phương thức | Đường dẫn API | Quyền yêu cầu | Mô tả nghiệp vụ & Bảo mật |
| :---: | :---: | :--- | :--- | :--- |
| 1 | `GET` | `/api/v1/inventory/purchase-orders` | `inventory.read` | Lấy danh sách phiếu mua hàng. **Bảo mật:** Nhân viên chi nhánh chỉ xem được phiếu của chi nhánh mình; `SUPER_ADMIN` xem được tất cả và có thể lọc theo `branchId`. Hỗ trợ phân trang và tìm kiếm theo mã phiếu/NCC. |
| 2 | `GET` | `/api/v1/inventory/purchase-orders/:id` | `inventory.read` | Lấy chi tiết phiếu mua hàng kèm danh sách mặt hàng và tóm tắt các đợt nhận. **Bảo mật:** Chặn 403 nếu nhân viên cố tình xem phiếu chi nhánh khác. |
| 3 | `POST` | `/api/v1/inventory/purchase-orders` | `inventory.receive` | Lập phiếu mua hàng mới (`DRAFT` hoặc `SUBMITTED`). Tự động sinh mã `PO-YYYYMM-XXXX`. **Bảo mật:** Buộc gán `branchId` theo chi nhánh của token đăng nhập; chỉ `SUPER_ADMIN` mới được chỉ định chi nhánh khác. Kiểm tra bắt buộc `expectedQty > 0`, `unitPrice >= 0`. |
| 4 | `PATCH` | `/api/v1/inventory/purchase-orders/:id/status` | `inventory.receive` / `inventory.adjust` | Chuyển trạng thái phiếu: `SUBMIT` (từ `DRAFT` sang `SUBMITTED`), `APPROVE` (từ `SUBMITTED` sang `APPROVED` - **chỉ `MANAGER` hoặc `SUPER_ADMIN` được duyệt**), `CANCEL` (hủy phiếu kèm lý do). |
| 5 | `GET` | `/api/v1/inventory/purchase-orders/:id/receipts` | `inventory.read` | Lấy lịch sử các đợt nhận hàng của phiếu, bao gồm số hóa đơn giao hàng, người kiểm nhận, số lượng nhận, số lượng từ chối và lý do từ chối. |

---

## 4. KẾT QUẢ KIỂM THỬ THỰC TẾ

### 1. Test Suite Chuyên Biệt Checkpoint 2.1A
Lệnh thực thi:
```bash
npm --prefix server test tests/purchase_order_foundation.test.ts
```
**Kết quả: 17/17 tests PASS (100%)**
- `[PASS]` Xác minh an toàn DB: `SELECT current_database()` trả về chính xác `restaurant_test_db`.
- `[PASS]` Tạo phiếu DRAFT, sinh mã định dạng `PO-YYYYMM-XXXX`, tính tổng tiền dự kiến chính xác.
- `[PASS]` Validation từ chối khi danh sách hàng rỗng, số lượng $\le 0$, hoặc đơn giá âm.
- `[PASS]` Validation chặn vi phạm chi nhánh (Branch Scope Violation) trả về HTTP 403.
- `[PASS]` Quy trình chuyển trạng thái: `DRAFT` $\to$ `SUBMITTED`.
- `[PASS]` Tách biệt thẩm quyền (Separation of Duties): Thủ kho không được tự duyệt phiếu của chính mình (HTTP 403).
- `[PASS]` Quản lý chi nhánh phê duyệt `SUBMITTED` $\to$ `APPROVED`, ghi nhận `approvedById` và timestamp.
- `[PASS]` Quản lý hủy phiếu `APPROVED` $\to$ `CANCELLED` kèm lý do.
- `[PASS]` Chặn không cho duyệt lại phiếu đã bị `CANCELLED`.
- `[PASS]` Cô lập chi nhánh: Nhân viên Q1 không thấy phiếu Q3, không đọc được chi tiết phiếu Q3 (HTTP 403).
- `[PASS]` Quản lý Q3 không thể thao tác trên phiếu của Q1 (HTTP 403).
- `[PASS]` Vai trò Phục vụ (WAITER) bị từ chối truy cập toàn bộ API kho (HTTP 403).
- `[PASS]` Super Admin xem và lọc được toàn bộ các chi nhánh.
- `[PASS]` API lịch sử đợt nhận hàng trả về đầy đủ `receivedQty`, `rejectedQty`, `rejectionReason`, `actualUnitPrice`.
- `[PASS]` **XÁC MINH CỐT TỬ:** Tồn kho nguyên liệu `Ingredient.currentStock` trước và sau toàn bộ 17 bài test không hề suy chuyển dù chỉ 0.0001 đơn vị.

### 2. Kiểm Thử Hồi Quy (Regression Tests)
Lệnh thực thi:
```bash
npm --prefix server test tests/bom_inventory_lifecycle.test.ts tests/menu_bom.test.ts tests/db_isolation.test.ts
```
**Kết quả: 24/24 tests PASS (100%)**
- Luồng trừ kho BOM tự động khi nấu món (`COOKING`), chuyển thẻ kho phế phẩm (`EXPORT_SPOILAGE`) vẫn hoạt động hoàn hảo 100%, không bị ảnh hưởng.
- Bộ lọc cô lập cơ sở dữ liệu (`db_isolation.test.ts`) đạt 6/6 tests PASS.

### 3. Kiểm Tra Biên Dịch & Đóng Gói (Build Verification)
- **Server Build:** `npm --prefix server run build` $\to$ `tsc` PASS (Exit code 0).
- **Client Build:** `npm --prefix client run build` $\to$ `tsc && vite build` PASS (Exit code 0, 2457 modules transformed in 26.62s).

---

## 5. NHỮNG CHỨC NĂNG CHƯA TRIỂN KHAI (THEO ĐÚNG GIỚI HẠN CHECKPOINT 2.1A)

Để bảo đảm tính an toàn và kiểm soát chặt chẽ theo chỉ đạo:
1. **Chưa có API nhận hàng ghi tăng tồn kho:** API `POST /api/v1/inventory/purchase-orders/:id/receipts` ghi tăng tồn kho chưa được kích hoạt trong Checkpoint 2.1A.
2. **`Ingredient.currentStock` chưa thay đổi:** Tuyệt đối không có bất kỳ dòng lệnh nào trong Checkpoint 2.1A ghi đè hay cộng dồn vào cột `currentStock` của bảng `Ingredient`.
3. **Chưa tạo `BranchInventory`:** Sẽ được tạo ở Checkpoint 3.1 cùng với quy trình kiểm kê phân tách cơ sở.
4. **Chưa di chuyển dữ liệu `localStorage`:** Giao diện frontend và wizard chuyển đổi sẽ được thực hiện tại Checkpoint 2.2.

---

## 6. RỦI RO CÒN TỒN TẠI & BƯỚC TIẾP THEO

- **Rủi ro phụ thuộc dữ liệu Client cũ:** Người dùng hiện tại trên trình duyệt vẫn đang xem danh sách phiếu từ `localStorage`. Cần hoàn thành sớm Checkpoint 2.2 để cung cấp công cụ Migration Wizard giúp thủ kho chuyển các phiếu cũ lên máy chủ.
- **Rủi ro tồn kho chưa phân tách:** Việc phân tách tồn kho thực tế cho HV-Q1 và HV-Q3 cần thực hiện kiểm kê tại Checkpoint 3.1 trước khi kích hoạt ghi nhận tồn kho từ phiếu nhập hàng.

---

**KẾT LUẬN NGHIỆM THU CHECKPOINT 2.1A:**
- **Trạng thái:** HOÀN THÀNH 100% CÁC MỤC TIÊU CỦA CHECKPOINT 2.1A.
- **Tuân thủ an toàn:** 100% PASS trên `restaurant_test_db`. `restaurant_db` không bị ảnh hưởng.
- **Dừng lại theo quy định:** Đã dừng lại hoàn toàn sau Checkpoint 2.1A, không tự ý chuyển sang Checkpoint 2.1B. Đang chờ phê duyệt từ bạn để tiến hành bước tiếp theo.

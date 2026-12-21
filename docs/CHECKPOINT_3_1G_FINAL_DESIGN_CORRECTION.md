# CHECKPOINT 3.1G — FINAL DESIGN CORRECTION REPORT
## HƯƠNG VIỆT RMS — ENTERPRISE INVENTORY HARDENING & ARCHITECTURE SPECIFICATION
### Chế độ kiểm toán & thiết kế: STRICT DATABASE ISOLATION — ZERO PRODUCTION DATA LOSS

**Dự án:** Hệ thống Quản lý Nhà hàng & Đặt bàn Trực tuyến Hương Việt RMS  
**Phiên bản thiết kế:** v1.0 Production Readiness  
**Thời điểm thực thi:** 2026-11-26  
**Git Baseline xác nhận:** `6a0d1aaf520f82e7ece20022e77027ae47aad694`  
**Database Test/Staging:** `restaurant_test_db` (Độc lập, 100% cách ly)  
**Database Production:** `restaurant_db` (Nguyên vẹn, ZERO DDL/DML)

---

## 1. CHUẨN HÓA DỮ LIỆU DECIMAL (DECIMAL STANDARDIZATION)

Toàn bộ hệ cơ sở dữ liệu đã được đối chiếu và chuẩn hóa theo quy chuẩn nghiệp vụ F&B:

| Nhóm nghiệp vụ | Kiểu dữ liệu | Lý do & Quy chuẩn kỹ thuật |
|---|---|---|
| **Tồn kho, Số lượng nhập/xuất** | `Decimal(14, 4)` | Hỗ trợ định lượng tới 0.0001 (0.1 gram / 0.1 ml), đủ đáp ứng 100% công thức định lượng gia vị nhỏ nhất trong bếp nhà hàng mà không có sai số dấu phẩy động. |
| **Định lượng BOM (Công thức)** | `Decimal(14, 4)` | Khớp 1:1 với tồn kho, cho phép trừ kho chính xác từng đơn vị suất ăn. |
| **Số lượng kiểm kê vật lý** | `Decimal(14, 4)` | Số liệu kiểm đếm thực tế khớp chính xác với hệ thống, không làm tròn số lượng lẻ. |
| **Đơn giá, Giá vốn (MAC)** | `Decimal(14, 2)` | Giá vốn bình quân gia quyền di động (Moving Average Cost) và giá nhập bảo đảm độ chính xác đến hàng xu/cent. |
| **Tiền thanh toán, Hóa đơn, Đặt cọc** | `Decimal(14, 2)` | Trần giá trị lên tới 999,999,999,999.99 VNĐ (gần 1 nghìn tỷ), bảo toàn nguyên vẹn mọi giao dịch. |
| **Voucher tiền, Giảm giá** | `Decimal(14, 2)` | Giá trị chiết khấu trực tiếp và điều kiện áp dụng hóa đơn. |
| **Tỷ lệ thuế VAT, Phí dịch vụ** | `Decimal(5, 4)` | Cho phép biểu diễn chính xác tỷ lệ phần trăm (VD: 0.0800 = 8.00%, 0.0500 = 5.00%). |

### Các trường được bổ sung `@db.Decimal` trong schema.prisma:
- `PurchaseOrder`: `totalEstimatedAmount` (14,2), `totalActualAmount` (14,2).
- `PurchaseOrderItem`: `expectedQty` (14,4), `receivedQty` (14,4), `unitPrice` (14,2).
- `PurchaseOrderReceiptItem`: `receivedQty` (14,4), `rejectedQty` (14,4), `actualUnitPrice` (14,2).

---

## 2. KẾ HOẠCH BASELINE MIGRATION PRODUCTION

Production database `restaurant_db` hiện tại có 27 bảng nhưng chưa có bảng `_prisma_migrations`.
- **Nguy cơ:** Chạy trực tiếp `prisma migrate deploy` sẽ gây lỗi do cố tạo lại 27 bảng và các ENUM đã có từ trước trong `0_init/migration.sql`.
- **Kế hoạch Baseline 5 bước:**
  1. `npx prisma migrate resolve --applied 0_init` (chỉ ghi nhận trạng thái, không chạy DDL).
  2. Tạo incremental migration từ `0_init` tới `schema.prisma` mới.
  3. Bổ sung Partial Unique Index `unique_active_stocktake_per_branch` và giá trị ENUM `OPENING_BALANCE`.
  4. Dry-run kiểm thử trên `restaurant_test_db`.
  5. Triển khai chính thức lên Production sau khi được nghiệm thu.

---

## 3. GIẢI QUYẾT TRANH CHẤP ĐỒNG THỜI STOCKTAKE (CONCURRENCY HARDENING)

Đã hoàn thiện xử lý 5 cặp tranh chấp tại `stocktake.service.ts`:
1. **CREATE + CREATE:** Partial Unique Index chặn luồng thứ hai với lỗi `23505`/`P2002`. Đã map trực tiếp thành `ConflictError` (HTTP 409 Conflict) với thông điệp rõ ràng: `"Chi nhánh đã có một phiên kiểm kê đang hoạt động"`.
2. **CREATE + REOPEN:** Bổ sung pre-check kiểm tra phiên active khác tại nhánh `REOPEN`. Bắt lỗi `P2002` và trả về `ConflictError` (HTTP 409).
3. **REOPEN + REOPEN:** Sử dụng conditional atomic update `updateMany({ where: { id, status: 'REJECTED' } })`. Luồng thứ hai nhận `count === 0` và bị từ chối sạch sẽ.
4. **APPROVE + REOPEN & REJECT + REOPEN:** Được tuần tự hóa chặt chẽ bởi khóa dòng PostgreSQL.
5. **POST + POST:** Kiểm tra `updateMany({ where: { id, status: 'APPROVED' } })` kết hợp `idempotencyKey`, ngăn chặn triệt để Double-Posting.

---

## 4. BỘ ĐIỀU PHỐI ADVISORY LOCK (INVENTORY LOCK HELPER ENGINE)

Đã tạo mô-đun chuẩn hóa `server/src/modules/inventory/inventory-lock.helper.ts`:
- **Hàm băm 64-bit BigInt (`get64BitBranchLockKey`):** Sử dụng MD5 hash từ `branch_inventory:${branchId}`, chuyển đổi 16 ký tự hexa thành signed 64-bit BigInt tương thích với PostgreSQL `bigint`. Xác suất đụng độ băm gần như bằng 0 ($5.4 \times 10^{-20}$).
- **Khóa đơn chi nhánh (`acquireBranchAdvisoryLock`):** `SELECT pg_advisory_xact_lock(${lockKey});` thực thi trong transaction `READ COMMITTED`.
- **Khóa đa chi nhánh chống Deadlock (`acquireMultiBranchAdvisoryLocks`):** Sắp xếp danh sách `branchIds` tăng dần theo thứ tự từ điển trước khi thu giữ khóa tuần tự.
- **Khóa dòng tồn kho (`lockBranchInventoryRows`):** Sắp xếp `ingredientIds` tăng dần trước khi thực thi `SELECT ... FOR UPDATE` trên `BranchInventory`.

---

## 5. CƠ CHẾ ĐÓNG BĂNG VẬN HÀNH (OPERATIONAL FREEZE PROTOCOL)

Đã xây dựng hàm `assertBranchNotFrozen(tx, branchId, excludeStocktakeId)`:
- Được tích hợp trực tiếp vào mọi luồng ghi kho (PO Receipt, Manual In/Out, Adjustment, Spoilage, KDS BOM).
- Khi chi nhánh có phiên kiểm kê ở trạng thái `COUNTING`, `SUBMITTED`, hoặc `APPROVED`: Mọi thao tác ghi kho bị từ chối với thông báo:
  `"Chi nhánh đang trong giai đoạn đóng băng kho vận hành để kiểm kê... Thao tác biến động kho tạm thời bị từ chối."`
- Luồng `POST` của chính phiên kiểm kê đó được cấp quyền ghi độc quyền để cập nhật số dư kho.
- Sau khi phiên chuyển sang `POSTED` hoặc `CANCELLED`, trạng thái đóng băng tự động được giải phóng.

---

## 6. NGUYÊN TẮC KIỂM SOÁT 4 MẮT (FOUR-EYES GOVERNANCE)

Hệ thống tuân thủ nghiêm ngặt 8 vai trò hiện có trong hệ thống (`SUPER_ADMIN`, `MANAGER`, `RECEPTIONIST`, `WAITER`, `CHEF`, `CASHIER`, `INVENTORY_MANAGER`, `CUSTOMER`):
- **Cấp độ 1 (Phê duyệt kiểm kê):**
  - Người thực hiện: `MANAGER` hoặc `SUPER_ADMIN`.
  - Điều kiện ràng buộc: `session.createdById !== user.userId && session.submittedById !== user.userId`.
  - Người lập hoặc người kiểm đếm/nộp biên bản tuyệt đối không được tự phê duyệt.
- **Cấp độ 2 (Ghi sổ chốt kho):**
  - Người thực hiện: `MANAGER` hoặc `SUPER_ADMIN`.
  - Điều kiện ràng buộc: `session.approvedById !== user.userId`.
  - Người đã duyệt biên bản kiểm kê không được phép tự thực hiện chốt sổ / ghi sổ điều chỉnh số dư tài sản.
- **Không có đặc quyền ngầm:** Kể cả tài khoản `SUPER_ADMIN` cũng không được tự duyệt và tự ghi sổ trên cùng một phiên kiểm kê.

---

**KẾT LUẬN GIAI ĐOẠN 3.1G:**
Thiết kế đã được chuẩn hóa toàn diện, mã nguồn helper đã được triển khai, và các ràng buộc bảo vệ đã sẵn sàng cho giai đoạn kiểm thử Migration Rehearsal (Checkpoint 3.1H).

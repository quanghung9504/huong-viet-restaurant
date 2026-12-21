# CHECKPOINT 3.2 — BRANCH INVENTORY IMPLEMENTATION REPORT
## HƯƠNG VIỆT RMS — ENTERPRISE MULTI-BRANCH INVENTORY ENGINE
### Chế độ thực thi: PRODUCTION-GRADE CONTROLLED IMPLEMENTATION

**Dự án:** Hệ thống Quản lý Nhà hàng & Đặt bàn Trực tuyến Hương Việt RMS  
**Phiên bản:** v1.0 Production Readiness  
**Thời điểm hoàn thành:** 2026-11-26  
**Git Baseline:** `6a0d1aaf520f82e7ece20022e77027ae47aad694`  
**Database Test/Staging:** `restaurant_test_db` (100% cách ly, đã chạy rehearsal thành công)  
**Database Production:** `restaurant_db` (Nguyên vẹn, ZERO DDL/DML)

---

## 1. TỔNG QUAN NÂNG CẤP KIẾN TRÚC CHECKPOINT 3.2

Checkpoint 3.2 đánh dấu bước chuyển mình toàn diện từ kiến trúc kho đơn lẻ (Single Global Inventory) sang **Kiến trúc Tồn kho Chi nhánh Độc lập (Multi-Branch Distributed Inventory Architecture)**.

### Các thành quả triển khai cốt lõi:
1. **`BranchInventory` là nguồn dữ liệu duy nhất cho vận hành:**
   - Mọi hoạt động kiểm tra tồn khả dụng, trừ kho chế biến (BOM), nhập hàng (PO Receipt), xuất kho hao hụt, và cân chỉnh kiểm kê đều đọc và ghi trực tiếp trên `BranchInventory`.
   - `Ingredient.currentStock` toàn cục được đóng băng, chỉ lưu vết dữ liệu lịch sử đối soát và không còn bị cập nhật bởi các luồng vận hành mới.
2. **Tiếp nhận hàng mua nguyên tử (Atomic Purchase Order Receiving):**
   - Triển khai hàm `receivePurchaseOrderItems()` trong `purchase-order.service.ts`.
   - Thu giữ Advisory Lock, kiểm tra Operational Freeze, khóa hàng `BranchInventory`, tính toán giá vốn bình quân gia quyền di động (MAC), tạo `PurchaseOrderReceipt` và cập nhật lũy kế `PurchaseOrderItem.receivedQty`.
   - Chống ghi trùng tuyệt đối qua `idempotencyKey` và khóa cấp giao dịch.
3. **Đồng bộ KDS/BOM với tồn kho theo chi nhánh:**
   - Khi món chuyển sang `COOKING`, hệ thống truy vết chính xác `OrderItem -> Order -> ServiceSession.branchId`.
   - Khóa các dòng nguyên liệu trong `BranchInventory` theo thứ tự sắp xếp `ingredientId ASC`.
   - Kiểm tra tồn kho tại chi nhánh: Nếu thiếu nguyên liệu, chặn chuyển trạng thái và trả lỗi chi tiết (Tên nguyên liệu, Tồn khả dụng, Số lượng cần).
   - Trừ kho trên `BranchInventory` và tạo bút toán `InventoryMovement` loại `EXPORT_RECIPE`.
4. **Chuẩn hóa Sổ cái Biến động Kho (Inventory Movement Ledger):**
   - Mọi biến động đều lưu đầy đủ: `branchId`, `balanceBefore`, `balanceAfter`, `unitCost`, `quantity`, `referenceType`, `referenceId`, `createdById`.
   - Ràng buộc bất biến toán học: `balanceAfter = balanceBefore + signedQuantity`.
5. **Ghi sổ Kiểm kê Nguyên tử (Atomic Stocktake Posting):**
   - Triển khai cập nhật số dư thực tế vào `BranchInventory` khi phiên kiểm kê được duyệt (`POSTED`).
   - Tự động sinh bút toán cân chỉnh `ADJUSTMENT` cho các mặt hàng có chênh lệch giữa thực tế và sổ sách.
   - Cơ chế kiểm soát 4 mắt 2 cấp độ: Người tạo/nộp không được duyệt; người duyệt không được tự ghi sổ.

---

## 2. CHI TIẾT CÁC TỆP MÃ NGUỒN ĐÃ HOÀN THIỆN

### 2.1. Tầng dịch vụ lõi (Core Backend Services):
- `server/src/modules/inventory/inventory-lock.helper.ts`:
  - `get64BitBranchLockKey()`: Hàm băm 64-bit MD5 chống va chạm băm ($5.4 \times 10^{-20}$).
  - `acquireBranchAdvisoryLock()`: Thu giữ Transaction-level Advisory Lock trên PostgreSQL.
  - `acquireMultiBranchAdvisoryLocks()`: Sắp xếp `branchId` tăng dần chống Deadlock liên chi nhánh.
  - `lockBranchInventoryRows()`: Sắp xếp `ingredientId` tăng dần trước khi thực thi `SELECT ... FOR UPDATE`.
  - `assertBranchNotFrozen()`: Cổng kiểm tra Operational Freeze trong giao dịch.
- `server/src/modules/inventory/purchase-order.service.ts`:
  - Hoàn thiện `receivePurchaseOrderItems()` với toàn bộ cơ chế nguyên tử và tính giá vốn MAC.
- `server/src/modules/orders/order.service.ts`:
  - Nâng cấp `updateOrderItemStatus()` trừ kho theo BOM trên `BranchInventory`.
  - Nâng cấp `getKitchenActiveItems(branchId)` lọc đơn bếp theo chi nhánh.
- `server/src/modules/inventory/inventory.service.ts`:
  - Nâng cấp `getIngredients(branchId)`, `getMovements(ingredientId, branchId)`, `addStockMovement()` hỗ trợ chi nhánh.
- `server/src/modules/inventory/stocktake.service.ts`:
  - Nâng cấp `createStocktakeSession()` bắt P2002 trả về 409 Conflict.
  - Nâng cấp `case 'REOPEN'` kiểm tra active session trước khi mở lại.
  - Nâng cấp `case 'POST'` ghi sổ nguyên tử vào `BranchInventory` và sinh ledger `ADJUSTMENT`.
- `server/src/modules/forecasts/forecast.service.ts`:
  - Nâng cấp `getIngredientDemandForecast(branchId)` phân tích theo tồn kho chi nhánh.

### 2.2. Tầng Controller & Routing:
- `server/src/modules/inventory/purchase-order.controller.ts`:
  - Thêm action `receiveItems()` tiếp nhận hàng.
- `server/src/modules/inventory/inventory.controller.ts`:
  - Trích xuất `branchId` từ `AuthenticatedRequest` cho `getIngredients`, `getMovements`, `addMovement`.
- `server/src/modules/orders/order.controller.ts`:
  - Trích xuất `branchId` cho `getKitchenTickets`.
- `server/src/modules/inventory/inventory.routes.ts`:
  - Đăng ký route `POST /purchase-orders/:id/receive`.

### 2.3. Tầng Realtime Socket.IO:
- `server/src/realtime/socket.ts`:
  - Xác thực phân quyền phòng theo chi nhánh: `room_kitchen_<branchId>`, `room_waiter_<branchId>`, `room_inventory_<branchId>`.
  - Ngăn chặn nhân viên chi nhánh A nhận dữ liệu bếp/kho của chi nhánh B.

---

## 3. KẾT LUẬN & ĐÁNH GIÁ

Hệ thống tồn kho theo chi nhánh đã được triển khai hoàn chỉnh ở tầng Backend, CSDL, Helper và Realtime. Sẵn sàng cho giai đoạn kiểm thử nghiệm thu toàn diện (Verification & Testing).

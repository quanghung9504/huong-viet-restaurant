# MA TRẬN TOÀN DIỆN CÁC LUỒNG GHI KHO (INVENTORY WRITE-PATH MATRIX)
## HƯƠNG VIỆT RMS — TRANSACTION BOUNDARIES, CONCURRENCY LOCKS & OPERATIONAL FREEZE GATES
### Chế độ: PRODUCTION ARCHITECTURE STANDARD

**Dự án:** Hệ thống Quản lý Nhà hàng & Đặt bàn Trực tuyến Hương Việt RMS  
**Phiên bản:** v1.0 Production Architecture  
**Thời điểm thực thi:** 2026-11-26  

---

## 1. TỔNG QUAN MA TRẬN LUỒNG GHI KHO

Mọi thao tác ghi dữ liệu vào hệ thống tồn kho (tạo mới, tăng, giảm, cân chỉnh số dư) đều bắt buộc phải tuân thủ nghiêm ngặt 5 nguyên tắc:
1. **Branch Scope Isolation:** Xác định rõ `branchId` từ phiên đăng nhập hoặc thực thể nghiệp vụ liên kết.
2. **Transaction-level Advisory Lock:** Thu giữ `pg_advisory_xact_lock(64-bit BigInt)` của chi nhánh trước khi đọc/sửa dữ liệu.
3. **Operational Freeze Gate:** Kiểm tra `assertBranchNotFrozen(tx, branchId)` để từ chối các thao tác ghi ngoài luồng khi chi nhánh đang trong phiên kiểm kê vật lý (`COUNTING`, `SUBMITTED`, `APPROVED`).
4. **Row-level Locks theo thứ tự sắp xếp:** Khóa các dòng `BranchInventory` theo thứ tự `ingredientId ASC` bằng `SELECT ... FOR UPDATE` để triệt tiêu nguy cơ Deadlock.
5. **Ledger Integrity:** Cập nhật `BranchInventory` và tạo bản ghi `InventoryMovement` tương ứng trong cùng một transaction nguyên tử (`balanceAfter = balanceBefore + signedQuantity`).

---

## 2. BẢNG CHI TIẾT 7 LUỒNG GHI KHO TRONG HỆ THỐNG

| STT | Luồng nghiệp vụ | API Endpoint | Tệp mã nguồn & Hàm xử lý | Cơ chế khóa & Mức cô lập | Kiểm tra Operational Freeze? | Công thức cập nhật tồn kho | Loại Movement sinh ra |
|---|---|---|---|---|---|---|---|
| **1** | **Bếp trừ BOM chế biến (KDS)** | `PATCH /api/orders/items/:itemId/status` | `server/src/modules/orders/order.service.ts`<br>`updateOrderItemStatus()` | Transaction `ReadCommitted`.<br>Thu giữ `acquireBranchAdvisoryLock(branchId)`.<br>`lockBranchInventoryRows` theo `ingredientId ASC`. | **CÓ (BẮT BUỘC)**.<br>Ném lỗi 400 nếu chi nhánh đang kiểm kê. | `newStock = currentStock - (quantityNeeded * quantity)` | `EXPORT_RECIPE`<br>(Số lượng âm: `-neededQty`) |
| **2** | **Tiếp nhận hàng mua (PO Receipt)** | `POST /api/inventory/purchase-orders/:id/receive` | `server/src/modules/inventory/purchase-order.service.ts`<br>`receivePurchaseOrderItems()` | Transaction `ReadCommitted`.<br>Thu giữ `acquireBranchAdvisoryLock(branchId)`.<br>`lockBranchInventoryRows` theo `ingredientId ASC`. | **CÓ (BẮT BUỘC)**.<br>Ném lỗi 400 nếu chi nhánh đang kiểm kê. | `newStock = currentStock + acceptedQty`<br>Cập nhật giá vốn MAC | `IMPORT`<br>(Số lượng dương: `+acceptedQty`) |
| **3** | **Nhập kho thủ công** | `POST /api/inventory/movements` | `server/src/modules/inventory/inventory.service.ts`<br>`addStockMovement()` | Transaction `ReadCommitted`.<br>Thu giữ `acquireBranchAdvisoryLock(branchId)`.<br>`lockBranchInventoryRows`. | **CÓ (BẮT BUỘC)**.<br>Ném lỗi 400 nếu chi nhánh đang kiểm kê. | `newStock = currentStock + quantity` | `IMPORT`<br>(Số lượng dương: `+quantity`) |
| **4** | **Xuất kho thủ công / Hư hỏng** | `POST /api/inventory/movements` | `server/src/modules/inventory/inventory.service.ts`<br>`addStockMovement()` | Transaction `ReadCommitted`.<br>Thu giữ `acquireBranchAdvisoryLock(branchId)`.<br>`lockBranchInventoryRows`. | **CÓ (BẮT BUỘC)**.<br>Ném lỗi 400 nếu chi nhánh đang kiểm kê. | `newStock = currentStock - quantity`<br>(Kiểm tra chống tồn kho âm) | `EXPORT_SPOILAGE`<br>(Số lượng âm: `-quantity`) |
| **5** | **Hủy món sau khi đã chế biến** | `PATCH /api/orders/items/:itemId/status` | `server/src/modules/orders/order.service.ts`<br>`updateOrderItemStatus(status: 'CANCELLED')` | Transaction `ReadCommitted`.<br>Không sửa lại số tồn vật lý vì nguyên liệu đã bị tiêu hao. | Không áp dụng (chỉ đổi loại movement). | Tồn kho giữ nguyên (đã trừ lúc vào bếp). | Cập nhật movement từ `EXPORT_RECIPE` sang `EXPORT_SPOILAGE`. |
| **6** | **Ghi sổ chốt kiểm kê (Stocktake Post)** | `PATCH /api/inventory/stocktakes/:id/status` (action: `'POST'`) | `server/src/modules/inventory/stocktake.service.ts`<br>`updateStatus(action: 'POST')` | Transaction `ReadCommitted` (Timeout 30s).<br>Thu giữ `acquireBranchAdvisoryLock(branchId)`.<br>`lockBranchInventoryRows` theo `ingredientId ASC`. | **LUỒNG GHI ĐỘC QUYỀN**.<br>Là luồng duy nhất được phép ghi đè số dư thực tế trong thời gian kiểm kê. | `currentStock = actualQty` | `ADJUSTMENT`<br>(Delta: `actualQty - systemQty`) |
| **7** | **Nạp số dư ban đầu (Opening Balance)** | `POST /api/inventory/movements` (type: `'OPENING_BALANCE'`) | `server/src/modules/inventory/inventory.service.ts`<br>`addStockMovement()` | Transaction `ReadCommitted`.<br>Thu giữ `acquireBranchAdvisoryLock(branchId)`.<br>Kiểm tra Idempotency chống nạp lặp. | **CÓ**.<br>Chỉ nạp khi chi nhánh chưa có số dư hoặc tại ca chuyển đổi. | `currentStock = actualQty` | `OPENING_BALANCE`<br>(Số lượng dương: `+actualQty`) |

---

## 3. CƠ CHẾ TRUY VẾT CHI NHÁNH CỦA ĐƠN HÀNG (ORDER BRANCH RESOLUTION)

Trong cơ sở dữ liệu Hương Việt RMS, bảng `OrderItem` và bảng `Order` không chứa trường `branchId` trực tiếp. Hệ thống thực hiện liên kết 2 chặng:
```text
OrderItem (orderId) 
   ──> Order (sessionId) 
         ──> ServiceSession (branchId) 
               ──> Branch (id, code, name)
```

Mọi truy vấn trừ kho BOM bắt buộc phải nạp qua `session.branchId` để bảo đảm dữ liệu tồn kho được trừ chính xác vào kho của chi nhánh đang phục vụ bàn đó.

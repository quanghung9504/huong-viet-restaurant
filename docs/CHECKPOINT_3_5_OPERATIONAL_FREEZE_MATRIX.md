# MA TRẬN ĐỐI SOÁT TOÀN DIỆN CÁC LUỒNG GHI KHO & OPERATIONAL FREEZE
## (OPERATIONAL FREEZE & INVENTORY WRITE PATHS AUDIT MATRIX)
### CHECKPOINT 3.5 — FULL BATCH VALIDATION & OPERATIONAL FREEZE AUDIT
**Mã tài liệu:** MTX-FREEZE-3.5-202611  
**Mục tiêu:** Rà soát 100% các điểm phát sinh ghi biến động tồn kho trong toàn bộ mã nguồn Backend, xác minh cơ chế khóa đồng thời, chống ghi trùng và chặn tuyệt đối khi Operational Freeze được kích hoạt.

---

## 1. CƠ CHẾ BẢO VỆ OPERATIONAL FREEZE TRONG BACKEND

Hệ thống Hương Việt RMS áp dụng cơ chế đóng băng kho vận hành cấp độ cơ sở dữ liệu thông qua hàm kiểm soát tập trung:
* **Hàm thực thi:** `assertBranchNotFrozen(tx, branchId, excludeStocktakeId)`
* **Vị trí định nghĩa:** `server/src/modules/inventory/inventory-lock.helper.ts` (Dòng 93-117)
* **Nguyên lý hoạt động:**
  Trước khi thực hiện bất kỳ lệnh ghi nào vào `BranchInventory` hoặc `InventoryMovement`, hệ thống truy vấn kiểm tra xem chi nhánh đó có đang tồn tại phiên kiểm kê nào ở trạng thái:
  $$\text{status} \in [\text{'COUNTING'}, \text{'SUBMITTED'}, \text{'APPROVED'}]$$
  Nếu có, transaction lập tức bị từ chối với lỗi `BadRequestError`:
  > *"Chi nhánh đang trong giai đoạn đóng băng kho vận hành để kiểm kê (Phiên: STK-... - Trạng thái: ...). Thao tác biến động kho tạm thời bị từ chối."*

---

## 2. MA TRẬN CHI TIẾT 9 LUỒNG GHI KHO (THE 9 INVENTORY WRITE PATHS)

| STT | Luồng nghiệp vụ | Service / API Endpoint | File & Dòng mã nguồn | Nguồn gốc `branchId` | Cơ chế kiểm tra Freeze | Cơ chế Khóa đồng thời | Cơ chế Transaction & Idempotency | Freeze ON | Freeze OFF |
| :---: | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :---: | :---: |
| **1** | **KDS / Xuất kho theo định lượng (BOM)** | `OrderService.updateOrderItemStatus` | `server/src/modules/orders/order.service.ts` (L343-420) | Trích xuất từ DB: `order.session.branchId` (Không thể giả mạo từ client) | `await assertBranchNotFrozen(tx, branchId)` (L356) | `lockBranchInventoryRows` (`SELECT ... FOR UPDATE` sắp xếp `ingredientId` ASC) | `Prisma.$transaction` (`ReadCommitted`). Kiểm tra idempotency qua `refKey = order-item:{id}:{status}`. | 🛑 **BLOCKED** | 🟢 **ALLOWED** |
| **2** | **Nhập kho mua hàng (PO Receipt)** | `PurchaseOrderService.receiveGoods` | `server/src/modules/inventory/purchase-order.service.ts` (L460-690) | Trích xuất từ DB: `initialPO.branchId` | `await assertBranchNotFrozen(tx, initialPO.branchId)` (L518) | `acquireBranchAdvisoryLock(tx, initialPO.branchId)` (L520) | `Prisma.$transaction` (`Serializable`). Idempotency qua `idempotencyKey` và `ReceiptStatus`. | 🛑 **BLOCKED** | 🟢 **ALLOWED** |
| **3** | **Nhập kho thủ công (Manual Import)** | `InventoryService.addStockMovement` (type `IMPORT`) | `server/src/modules/inventory/inventory.service.ts` (L90-205) | Xác thực qua RBAC Token: `targetBranchId` | `await assertBranchNotFrozen(tx, targetBranchId)` (L125) | `acquireBranchAdvisoryLock(tx, targetBranchId)` (L128) | `Prisma.$transaction`. Idempotency qua ràng buộc `("referenceType", "referenceId", "ingredientId")`. | 🛑 **BLOCKED** | 🟢 **ALLOWED** |
| **4** | **Xuất kho thủ công (Manual Export)** | `InventoryService.addStockMovement` (type `EXPORT_RECIPE`) | `server/src/modules/inventory/inventory.service.ts` (L90-205) | Xác thực qua RBAC Token: `targetBranchId` | `await assertBranchNotFrozen(tx, targetBranchId)` (L125) | `acquireBranchAdvisoryLock(tx, targetBranchId)` (L128) | `Prisma.$transaction`. Kiểm tra tồn kho trước khi trừ âm. | 🛑 **BLOCKED** | 🟢 **ALLOWED** |
| **5** | **Cân chỉnh kho thủ công (Adjustment)** | `InventoryService.addStockMovement` (type `ADJUSTMENT`) | `server/src/modules/inventory/inventory.service.ts` (L90-205) | Xác thực qua RBAC Token: `targetBranchId` | `await assertBranchNotFrozen(tx, targetBranchId)` (L125) | `acquireBranchAdvisoryLock(tx, targetBranchId)` (L128) | `Prisma.$transaction`. Yêu cầu quyền `INVENTORY_MANAGE`. | 🛑 **BLOCKED** | 🟢 **ALLOWED** |
| **6** | **Xuất hủy hàng hỏng (Spoilage)** | `InventoryService.addStockMovement` (type `EXPORT_SPOILAGE`) & Order Cancel | `server/src/modules/orders/order.service.ts` (L428-438) & `inventory.service.ts` | Trích xuất từ phiên phục vụ đơn hàng hoặc User Token | `await assertBranchNotFrozen(tx, branchId)` | Khóa hàng cấp độc quyền `lockBranchInventoryRows` | Cập nhật phân loại `EXPORT_SPOILAGE` trong cùng transaction hủy đơn. | 🛑 **BLOCKED** | 🟢 **ALLOWED** |
| **7** | **Ghi sổ phiên kiểm kê (Stocktake Post)** | `StocktakeService.postStocktakeSession` | `server/src/modules/inventory/stocktake.service.ts` (L645-680) | Lấy từ phiên kiểm kê: `session.branchId` | Cho phép ngoại lệ có kiểm soát: Đây là hành động kết thúc phiên Freeze của chính nó. | `acquireBranchAdvisoryLock(tx, session.branchId)` (L657) | Transaction atomic. Cập nhật có điều kiện `updateMany({ where: { id, status: 'APPROVED' } })`. | 🟢 **AUTHORIZED** (Chính chủ) | 🟢 **ALLOWED** |
| **8** | **Ghi số dư đầu kỳ (Opening Balance)** | DBA Script / Migration Runner | `docs/OPENING_BALANCE_LEDGER_DESIGN.md` | Tham số chỉ định chi nhánh rõ ràng: `branchId` | Thực hiện trong khung bảo trì có cờ `MAINTENANCE_MODE = true` | `pg_advisory_xact_lock(hashtext('OPENING_BALANCE_' \|\| branchId))` | Transaction `SERIALIZABLE` nguyên tử. Unique constraint chống ghi trùng 100%. | 🟢 **AUTHORIZED** (DBA Only) | 🟢 **ALLOWED** |
| **9** | **Tác vụ nền & Cron Jobs** | `ForecastService`, `ReportsService`, Socket.IO | `server/src/modules/forecasts/forecast.service.ts`, `reports.service.ts` | Phân vùng theo `branchId` của từng tác vụ | Không có tác vụ nền nào tự động ghi/sửa số dư kho | Chỉ đọc (Read-Only) để thống kê, dự báo và đẩy realtime | Không tác động đến dữ liệu tồn kho gốc. | 🟢 **READ-ONLY** | 🟢 **READ-ONLY** |

---

## 3. ĐÁNH GIÁ NGUY CƠ LỌT LUỒNG (LEAKAGE ASSESSMENT)

* **Phát hiện rò rỉ:** **0 luồng rò rỉ (Zero Leakage)**.
* **Cơ chế phòng thủ chiều sâu:**
  1. Mọi nghiệp vụ KDS xuất kho, nhập kho mua hàng, xuất nhập kho thủ công đều bắt buộc đi qua `assertBranchNotFrozen`.
  2. Việc trích xuất `branchId` được lấy từ nguồn dữ liệu cơ sở dữ liệu đã được xác thực (`order.session.branchId`, `initialPO.branchId`), ngăn chặn triệt để lỗ hổng giả mạo tham số `branchId` từ phía người dùng (IDOR - Insecure Direct Object References).
  3. Khi một chi nhánh bước vào trạng thái kiểm kê thực tế (`COUNTING`), toàn bộ thao tác làm biến động số lượng nguyên liệu của chi nhánh đó đều bị khóa cứng ở tầng Backend Application và Database.

---

## 4. KẾT LUẬN THẨM ĐỊNH

Hệ thống bảo vệ Operational Freeze của Hương Việt RMS đạt chuẩn an toàn cấp doanh nghiệp:
* Đảm bảo tính toàn vẹn tuyệt đối cho mốc thời gian snapshot (Cutoff Timestamp).
* Không có bất kỳ giao dịch ngầm nào có thể làm sai lệch số đếm của các tổ kiểm kê ngoài kho.
* Sẵn sàng kích hoạt Freeze an toàn trong khung giờ bảo trì.

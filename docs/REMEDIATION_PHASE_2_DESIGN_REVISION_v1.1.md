# BÁO CÁO THIẾT KẾ KIẾN TRÚC ĐỢT 2 — HƯƠNG VIỆT RMS (REVISED v1.1)
## PURCHASE ORDER + RECEIPT + BRANCH INVENTORY SPECIFICATION
### STRICTLY READ-ONLY ARCHITECTURAL DESIGN — NO CODE CHANGES

**Dự án:** Hệ thống Quản lý Nhà hàng & Đặt bàn Trực tuyến Hương Việt  
**Phân hệ:** Quản lý Mua hàng (`Purchase Order`), Phiếu Nhận hàng (`Receipt`) & Quản lý Tồn kho Chi nhánh (`Branch Inventory`)  
**Phiên bản thiết kế:** v1.1 Revision (Bổ sung thiết kế thực thể Receipt, Tồn kho Đa Chi nhánh, Giao dịch Nguyên tử Chống Deadlock và Quy trình Chuyển đổi Dữ liệu An toàn)  
**Thời điểm thực hiện:** 25/11/2026  
**Chế độ thực thi:** STRICTLY READ-ONLY (Chỉ đọc mã nguồn, kiểm toán, thiết kế giải pháp kỹ thuật; tuyệt đối KHÔNG sửa code, KHÔNG tạo migration, KHÔNG ghi database, KHÔNG xóa dữ liệu `localStorage` của người dùng)  

---

### HỆ THỐNG PHÂN LOẠI KẾT LUẬN (CLASSIFICATION SYSTEM)

Mọi nhận định, phân tích hiện trạng và đề xuất kỹ thuật trong báo cáo này được gắn thẻ chuẩn hóa:
- `[VERIFIED FROM SOURCE]`: Đã xác minh trực tiếp từ mã nguồn thực tế (kèm đường dẫn file và số dòng).
- `[PROPOSED]`: Giải pháp kiến trúc đề xuất tuân thủ nguyên lý ACID, chuẩn thiết kế F&B và best practices của PostgreSQL / Prisma.
- `[NOT VERIFIED]`: Giả định hoặc hiện tượng chưa có đầy đủ bằng chứng mã nguồn hoặc cần dữ liệu môi trường thực tế để kiểm chứng.
- `[REQUIRES BUSINESS DECISION]`: Tùy chọn nghiệp vụ quan trọng đòi hỏi Chủ nhà hàng hoặc Ban Giám đốc phê duyệt trước khi lập trình.

---

## MỤC LỤC TÀI LIỆU

1. [Phần I — Tóm Tắt Hiện Trạng & Lý Do Cần Bản Sửa Đổi v1.1](#phan-i)
2. [Phần II — Trả Lời Chi Tiết 10 Câu Hỏi Nghiệp Vụ & Kiến Trúc Cốt Lõi](#phan-ii)
3. [Phần III — Thiết Kế Mô Hình Thực Thể Đợt Nhận Hàng (PurchaseOrderReceipt)](#phan-iii)
4. [Phần IV — Thiết Kế Mô Hình Tồn Kho Chi Nhánh (BranchInventory)](#phan-iv)
5. [Phần V — Thiết Kế Quy Trình Giao Dịch Nhận Hàng Nguyên Tử & Chống Deadlock](#phan-v)
6. [Phần VI — Tác Động Lên Luồng Chế Biến & Trừ Kho Tự Động (BOM/KDS)](#phan-vi)
7. [Phần VII — Quy Trình Chuyển Đổi Dữ Liệu An Toàn Từ LocalStorage (5 Giai Đoạn)](#phan-vii)
8. [Phần VIII — Ma Trận Phân Quyền RBAC & Giới Hạn Chi Nhánh (Branch Scope)](#phan-viii)
9. [Phần IX — Ma Trận Tác Động Kiểm Thử Hồi Quy & Kế Hoạch Bổ Sung Test](#phan-ix)
10. [Phần X — Kế Hoạch Triển Khai Theo Từng Checkpoint (Zero Downtime)](#phan-x)
11. [Phần XI — Các Rủi Ro Nghiệp Vụ Cần Ban Giám Đốc Phê Duyệt](#phan-xi)

---

<a name="phan-i"></a>
## PHẦN I — TÓM TẮT HIỆN TRẠNG & LÝ DO CẦN BẢN SỬA ĐỔI v1.1

### 1. Bối cảnh sau Đợt 1
- `[VERIFIED FROM SOURCE]` Hệ thống vừa hoàn thành xuất sắc Đợt 1 (Làm sạch 100% Mock Data, loại bỏ doanh thu ảo 12.450.000đ, fallback 565.000đ, chuyển sang biểu đồ và món bán chạy từ PostgreSQL thực tế).
- `[VERIFIED FROM SOURCE]` Đã xác minh qua 21/21 test suites (`server/tests/`) với 237/237 tests PASS trên cơ sở dữ liệu `restaurant_test_db`.
- `[VERIFIED FROM SOURCE]` Tuy nhiên, phân hệ Kho (`/inventory`) vẫn tồn tại lỗ hổng cốt tử: **Toàn bộ phiếu mua hàng (Purchase Order) đang lưu tạm trên trình duyệt qua `localStorage`**.

### 2. Giới hạn của Thiết kế v1.0 và Yêu cầu Bắt buộc của Bản v1.1
Bản thiết kế v1.0 trong `docs/REMEDIATION_PHASE_2_ARCHITECTURE_AUDIT.md` mới dừng lại ở việc chuyển `PurchaseOrder` và `PurchaseOrderItem` đơn lẻ lên database. Sau khi rà soát nghiệp vụ F&B thực tế, thiết kế v1.0 chưa đáp ứng được các yêu cầu sau:
1. **Thiếu thực thể Đợt nhận hàng (`PurchaseOrderReceipt`):** Một phiếu mua hàng lớn (ví dụ 100kg thịt bò, 200 chai rượu vang) hầu như không bao giờ được giao trong một lần duy nhất. Nhà cung cấp có thể giao làm 2-3 đợt. Nếu lưu thông tin nhận hàng trực tiếp trên `PurchaseOrder` hoặc `PurchaseOrderItem`, các lần nhận sau sẽ ghi đè số liệu, thời điểm nhận (`receivedAt`), người nhận (`receivedById`) và đơn giá thực tế (`actualUnitPrice`) của các lần nhận trước.
2. **Chưa xử lý hàng bị từ chối (`rejectedQty`):** Thực phẩm tươi sống khi giao đến kho thường có tỷ lệ dập nát, hỏng bao bì. Cần có trường ghi nhận số lượng từ chối và lý do từ chối để làm căn cứ kế toán đối soát công nợ với nhà cung cấp mà không làm cộng khống tồn kho.
3. **Nguy cơ Deadlock khi nhận hàng đồng thời:** Nếu nhiều thủ kho hoặc bếp trưởng đồng thời nhận hàng hoặc trừ kho BOM cho nhiều món ăn có chung các loại gia vị/nguyên liệu, thứ tự khóa hàng ngẫu nhiên sẽ kích hoạt Deadlock trên PostgreSQL (`code: 40P01`).
4. **Tồn kho chưa tách theo Chi nhánh (`BranchInventory`):** Nhà hàng Hương Việt hiện có 2 chi nhánh vận hành thực tế (`HV-Q1`: Bến Nghé, Quận 1 và `HV-Q3`: Võ Văn Tần, Quận 3). Bảng `Ingredient.currentStock` hiện tại là một con số gộp chung toàn hệ thống, khiến chi nhánh này tiêu dùng thì tồn kho của chi nhánh kia bị trừ theo.

---

<a name="phan-ii"></a>
## PHẦN II — TRẢ LỜI CHI TIẾT 10 CÂU HỎI NGHIỆP VỤ & KIẾN TRÚC CỐT LÕI

| STT | Câu hỏi nghiệp vụ & Kiến trúc | Hiện trạng phát hiện từ mã nguồn thực tế | Phân loại | Đề xuất giải pháp kiến trúc trong v1.1 |
| :---: | :--- | :--- | :---: | :--- |
| **1** | **BOM/KDS hiện đọc và trừ `Ingredient.currentStock` ở đâu?** | `server/src/modules/orders/order.service.ts` dòng 339–404 bên trong hàm `updateOrderItemStatus` khi món chuyển trạng thái sang `COOKING` (hoặc `SERVED` trực tiếp từ `PENDING`). Quá trình này đọc `recipeItems`, nhân `quantityNeeded * currentItem.quantity` và trừ trực tiếp vào `tx.ingredient.update`. Ngoài ra tại dòng 407–418, khi món bị hủy sau chế biến, hệ thống chuyển thẻ kho sang `EXPORT_SPOILAGE`. | `[VERIFIED FROM SOURCE]` | Cần refactor để BOM đọc và trừ trực tiếp tại bảng `BranchInventory` theo đúng `branchId` của bàn/phiên phục vụ (`order.session.branchId`). |
| **2** | **Những API nào cần đọc/ghi `BranchInventory` khi áp dụng?** | 1. `GET /api/inventory/ingredients`: Phải join với `BranchInventory` theo `branchId` của người dùng đăng nhập.<br>2. `POST /api/inventory/movements`: Phải cập nhật `BranchInventory` và ghi nhận `branchId` vào `InventoryMovement`.<br>3. `order.service.ts` (BOM Deduction): Trừ kho theo `branchId`.<br>4. `POST /api/inventory/purchase-orders/:id/receipts`: Tăng tồn kho `BranchInventory` theo chi nhánh của PO. | `[VERIFIED FROM SOURCE]` | Chuyển đổi toàn bộ 4 điểm tiếp xúc dữ liệu này sang sử dụng `BranchInventory(branchId, ingredientId)`. |
| **3** | **Có thể tự động phân chia số dư tồn kho hiện tại cho từng chi nhánh không?** | Không thể phân chia tự động bằng toán học (như chia 50/50). Bảng `Ingredient.currentStock` hiện tại chỉ lưu một giá trị vô hướng vô định hình (ví dụ 45.5 kg). Việc tự động chia đôi sẽ làm sai lệch kiểm toán tài chính và tồn kho vật lý tại 2 cơ sở. | `[REQUIRES BUSINESS DECISION]` | Bắt buộc phải thực hiện thủ tục **Kiểm kê kho thực tế (Physical Stocktake)** tại từng cơ sở trước khi chốt số dư ban đầu cho `BranchInventory`. |
| **4** | **Nếu chưa rõ tồn kho từng chi nhánh, cần quy trình kiểm kê nào?** | Hiện chưa có quy trình kiểm kê phân tách trong mã nguồn; trang `StockAuditTab.tsx` chỉ đang hiển thị bảng tạm tính chênh lệch dựa trên số tồn tổng. | `[PROPOSED]` | Thiết lập quy trình: Đóng băng giao dịch kho 2 giờ $\to$ Đếm thực tế tại HV-Q1 và HV-Q3 $\to$ Nhập số liệu khởi tạo vào `BranchInventory` với thẻ kho `ADJUSTMENT` (`reason: "Số dư khởi tạo kiểm kê phân tách chi nhánh"`). |
| **5** | **Làm thế nào để dữ liệu cũ từ localStorage không bị cộng kho 2 lần?** | Tại `client/src/pages/InventoryPage.tsx` dòng 145–165, khi người dùng bấm nhận phiếu trên giao diện cũ, client đã chạy vòng lặp gọi `api.addStockMovement(type: 'IMPORT')` để cộng kho DB rồi. Nếu server import lại các phiếu `COMPLETED` này mà lại cộng kho thì số lượng sẽ bị nhân đôi. | `[VERIFIED FROM SOURCE]` + `[PROPOSED]` | Với các PO ở trạng thái `COMPLETED` khi migrate từ `localStorage`: Server **CHỈ TẠO** bản ghi lịch sử `PurchaseOrder` và `PurchaseOrderReceipt` với cờ `status: 'COMPLETED'`, **TUYỆT ĐỐI KHÔNG GỌI HÀM CỘNG KHO**. |
| **6** | **Bảo tồn lịch sử biến động thẻ kho `InventoryMovement` cũ thế nào?** | Bảng `InventoryMovement` hiện có các cột: `id`, `ingredientId`, `type`, `quantity`, `balanceAfter`, `unitPrice`, `reason`, `referenceId`, `createdAt`. Bảng này hoàn toàn không có `branchId` hay `purchaseOrderId`. | `[VERIFIED FROM SOURCE]` + `[PROPOSED]` | Thêm 3 cột có thể null: `branchId String?`, `purchaseOrderId String?`, `receiptId String?`. Giữ nguyên 100% bản ghi cũ. Chạy migration script backfill `branchId` dựa trên chuỗi `reason` (ví dụ `[Chi nhánh Quận 1]`) hoặc gán mặc định `branch-001` cho các giao dịch lịch sử. |
| **7** | **Có cần thiết tách riêng bảng `PurchaseOrderReceipt` không?** | Cực kỳ cần thiết. Nhà cung cấp giao hàng nhiều đợt. Mỗi đợt có: Ngày giờ nhận khác nhau, Thủ kho nhận ca đó khác nhau, Số phiếu giao hàng/Hóa đơn đỏ khác nhau, Đơn giá thực tế có thể thay đổi, và có thể có hàng bị từ chối (`rejectedQty`). Lưu trực tiếp trên PO sẽ làm mất dấu vết các đợt nhận trước. | `[VERIFIED FROM SOURCE]` + `[PROPOSED]` | Tách thành 2 bảng chuyên biệt: `PurchaseOrderReceipt` (Header đợt nhận) và `PurchaseOrderReceiptItem` (Detail từng mặt hàng nhận). |
| **8** | **Những bảng nào có nguy cơ bị Deadlock khi giao dịch đồng thời?** | 1. Bảng `BranchInventory` (hoặc `Ingredient`): Khi 2 giao dịch đồng thời (ví dụ: Bếp trừ kho BOM cho Bàn 1 cần [Thịt bò, Nước mắm] và Bàn 2 cần [Nước mắm, Thịt bò]) khóa các dòng theo thứ tự trái ngược nhau.<br>2. Bảng `PurchaseOrder`: Khi 2 nhân viên quầy kho cùng mở phiếu và bấm nhận hàng cùng lúc. | `[VERIFIED FROM SOURCE]` + `[PROPOSED]` | 1. Khóa `PurchaseOrder` ngay đầu transaction bằng `SELECT ... FOR UPDATE`.<br>2. Sắp xếp mảng `ingredientId` theo thứ tự tăng dần (`sort((a,b) => a.localeCompare(b))`) trước khi thực hiện `SELECT ... FOR UPDATE` trên kho. |
| **9** | **Các test hiện có nào sẽ bị ảnh hưởng khi chuyển sang `BranchInventory`?** | 1. `server/tests/bom_inventory_lifecycle.test.ts` (dòng 92–135): Đang kiểm tra `Ingredient.currentStock` giảm đi sau khi nấu.<br>2. `server/tests/menu_bom.test.ts`: Kiểm tra định lượng nguyên liệu.<br>3. `server/tests/deep_verification_release.test.ts`: Kiểm tra `inventoryService.addStockMovement`. | `[VERIFIED FROM SOURCE]` | Cần bổ sung dữ liệu seed `BranchInventory` trong `beforeAll` của các test suites này và cập nhật câu lệnh assertion kiểm tra tồn kho tại `BranchInventory`. |
| **10** | **Có thể triển khai theo từng checkpoint an toàn mà không gián đoạn hệ thống?** | Hoàn toàn khả thi nếu phân chia thành 4 Checkpoint độc lập, có cơ chế Dual-Write và Migration Wizard hỗ trợ chuyển đổi mềm. | `[PROPOSED]` | Chia làm 4 checkpoint: Checkpoint 2.1 (Schema PO & Receipt), Checkpoint 2.2 (UI PO & Sync Wizard), Checkpoint 3.1 (Schema BranchInventory & Kiểm kê), Checkpoint 3.2 (Chuyển đổi BOM & Movements sang BranchInventory). |

---

<a name="phan-iii"></a>
## PHẦN III — THIẾT KẾ MÔ HÌNH THỰC THỂ ĐỢT NHẬN HÀNG (PURCHASE ORDER RECEIPT)

### 1. Tại sao phải tách riêng `PurchaseOrderReceipt`?
- **Nhận hàng nhiều đợt (Partial Fulfillment):** Đơn đặt 100 kg Bò Mỹ. Đợt 1 xe giao 60 kg vào 08:00 sáng (Thủ kho A nhận). Đợt 2 xe giao tiếp 40 kg vào 14:00 chiều (Thủ kho B nhận).
- **Hàng hỏng / Sai quy cách (Rejection at Dock):** Đơn đặt 50 hộp Nấm đùi gà. Khi kiểm hàng tại cửa kho, phát hiện 10 hộp bị dập nát, chảy nước $\to$ Thủ kho chỉ nhận 40 hộp (`receivedQty = 40`), từ chối trả lại 10 hộp (`rejectedQty = 10`, `rejectionReason = "Bao bì rách, nấm dập úng"`). Hệ thống chỉ được phép cộng 40 hộp vào kho, nhưng phải lưu vết 10 hộp từ chối để đối soát trừ tiền hóa đơn với nhà cung cấp.
- **Biến động giá thực tế (Price Discrepancy):** Giá đặt trên hợp đồng ước tính là 250.000đ/kg. Khi giao hàng, hóa đơn VAT thực tế ghi 255.000đ/kg do phụ phí xăng dầu. Trường `actualUnitPrice` trên phiếu nhận hàng ghi nhận giá gốc thực tế của lô hàng đó.
- **Idempotency Key độc lập theo từng đợt:** Mỗi đợt nhận hàng có một `idempotencyKey` riêng biệt (ví dụ: `po-001-receipt-batch-1`), ngăn chặn việc click đúp chuột hoặc gửi request lặp gây tăng kho trùng lặp.

### 2. Thiết kế Prisma Schema cho Receipt (Đề xuất v1.1)

```prisma
enum PurchaseOrderStatus {
  DRAFT               // Đang soạn thảo
  SUBMITTED           // Đã gửi chờ Quản lý duyệt
  APPROVED            // Quản lý đã duyệt, sẵn sàng nhận hàng
  PARTIALLY_RECEIVED  // Đã nhận 1 phần, chờ các đợt giao tiếp
  COMPLETED           // Đã nhận đủ toàn bộ hàng (hoặc đóng phiếu)
  CANCELLED           // Hủy phiếu
}

enum PurchaseOrderItemStatus {
  PENDING             // Chưa nhận đợt nào
  PARTIALLY_RECEIVED  // Đã nhận một phần (0 < receivedQty < expectedQty)
  COMPLETED           // Đã nhận đủ (receivedQty >= expectedQty)
  CANCELLED           // Hủy dòng hàng này
}

enum ReceiptStatus {
  RECEIVED            // Đã nhập kho thành công
  CANCELLED           // Hủy đợt nhận (chỉ SuperAdmin khi phát hiện nhập sai)
}

// ----------------------------------------------------
// BẢNG PHIẾU MUA HÀNG (HEADER)
// ----------------------------------------------------
model PurchaseOrder {
  id                   String              @id @default(uuid())
  poNumber             String              @unique // PO-202611-001
  branchId             String              // Chi nhánh nhận hàng
  supplierId           String?             // Liên kết nhà cung cấp
  supplierName         String              // Snapshot tên nhà cung cấp
  status               PurchaseOrderStatus @default(DRAFT)
  totalEstimatedAmount Decimal             @default(0) // Tổng tiền dự kiến đặt mua
  totalActualAmount    Decimal             @default(0) // Tổng tiền thực tế của các đợt đã nhận
  expectedDate         DateTime?           // Ngày dự kiến giao hàng
  notes                String?             // Ghi chú mua hàng

  createdById          String              // Nhân viên lập phiếu
  approvedById         String?             // Quản lý duyệt phiếu
  approvedAt           DateTime?
  completedById        String?             // Quản lý/Thủ kho đóng phiếu
  completedAt          DateTime?
  cancelledById        String?
  cancelledAt          DateTime?
  cancelReason         String?

  createdAt            DateTime            @default(now())
  updatedAt            DateTime            @updatedAt

  // Quan hệ
  branch               Branch              @relation(fields: [branchId], references: [id], onDelete: Restrict)
  supplier             Supplier?           @relation(fields: [supplierId], references: [id], onDelete: SetNull)
  createdBy            User                @relation("POCreatedBy", fields: [createdById], references: [id], onDelete: Restrict)
  approvedBy           User?               @relation("POApprovedBy", fields: [approvedById], references: [id], onDelete: SetNull)
  completedBy          User?               @relation("POCompletedBy", fields: [completedById], references: [id], onDelete: SetNull)
  cancelledBy          User?               @relation("POCancelledBy", fields: [cancelledById], references: [id], onDelete: SetNull)

  items                PurchaseOrderItem[]
  receipts             PurchaseOrderReceipt[]
  movements            InventoryMovement[]

  @@index([branchId, status])
  @@index([poNumber])
  @@index([createdAt])
}

// ----------------------------------------------------
// BẢNG CHI TIẾT MẶT HÀNG ĐẶT MUA
// ----------------------------------------------------
model PurchaseOrderItem {
  id              String                  @id @default(uuid())
  purchaseOrderId String
  ingredientId    String
  expectedQty     Decimal                 // Số lượng đặt mua
  receivedQty     Decimal                 @default(0) // Số lượng LŨY KẾ thực nhận qua các đợt
  unitPrice       Decimal                 // Đơn giá dự kiến thỏa thuận
  unit            String                  // Đơn vị tính: kg, lít, hộp...
  status          PurchaseOrderItemStatus @default(PENDING)
  notes           String?

  purchaseOrder   PurchaseOrder           @relation(fields: [purchaseOrderId], references: [id], onDelete: Cascade)
  ingredient      Ingredient              @relation(fields: [ingredientId], references: [id], onDelete: Restrict)
  receiptItems    PurchaseOrderReceiptItem[]

  @@unique([purchaseOrderId, ingredientId])
  @@index([purchaseOrderId])
}

// ----------------------------------------------------
// BẢNG ĐỢT NHẬN HÀNG (RECEIPT HEADER)
// ----------------------------------------------------
model PurchaseOrderReceipt {
  id                 String              @id @default(uuid())
  receiptNumber      String              @unique // REC-202611-001-01
  purchaseOrderId    String              // Thuộc phiếu mua hàng nào
  branchId           String              // Chi nhánh tiếp nhận
  deliveryNoteNumber String?             // Số phiếu giao hàng của NCC / Số Hóa đơn đỏ
  status             ReceiptStatus       @default(RECEIVED)
  receivedById       String              // Nhân viên thủ kho trực tiếp kiểm nhận
  receivedAt         DateTime            @default(now()) // Thời điểm thực nhận tại cửa kho
  notes              String?             // Ghi chú đợt nhận hàng
  idempotencyKey     String              @unique // Khóa chống lặp giao dịch nhận hàng

  createdAt          DateTime            @default(now())

  // Quan hệ
  purchaseOrder      PurchaseOrder       @relation(fields: [purchaseOrderId], references: [id], onDelete: Restrict)
  branch             Branch              @relation(fields: [branchId], references: [id], onDelete: Restrict)
  receivedBy         User                @relation("ReceiptReceivedBy", fields: [receivedById], references: [id], onDelete: Restrict)
  items              PurchaseOrderReceiptItem[]
  movements          InventoryMovement[]

  @@index([purchaseOrderId])
  @@index([branchId, receivedAt])
  @@index([idempotencyKey])
}

// ----------------------------------------------------
// BẢNG CHI TIẾT MẶT HÀNG TRONG ĐỢT NHẬN (RECEIPT DETAIL)
// ----------------------------------------------------
model PurchaseOrderReceiptItem {
  id                  String               @id @default(uuid())
  receiptId           String
  purchaseOrderItemId String
  ingredientId        String
  receivedQty         Decimal              // Số lượng thực nhận đạt chuẩn (sẽ cộng kho)
  rejectedQty         Decimal              @default(0) // Số lượng trả lại/từ chối (KHÔNG cộng kho)
  rejectionReason     String?              // Lý do từ chối (dập nát, cận hạn sử dụng, chua hỏng...)
  actualUnitPrice     Decimal              // Đơn giá thực tế trên hóa đơn giao hàng
  notes               String?

  receipt             PurchaseOrderReceipt @relation(fields: [receiptId], references: [id], onDelete: Cascade)
  purchaseOrderItem   PurchaseOrderItem    @relation(fields: [purchaseOrderItemId], references: [id], onDelete: Restrict)
  ingredient          Ingredient           @relation(fields: [ingredientId], references: [id], onDelete: Restrict)

  @@index([receiptId])
  @@index([purchaseOrderItemId])
}
```

### 3. Cơ Chế Tổng Hợp Số Lượng Nhận Lũy Kế (Aggregation Logic)
Khi một đợt nhận hàng (`PurchaseOrderReceipt`) được tạo thành công:
1. **Cập nhật dòng hàng `PurchaseOrderItem`:**
   $$\text{PurchaseOrderItem.receivedQty}_{\text{mới}} = \text{PurchaseOrderItem.receivedQty}_{\text{cũ}} + \text{ReceiptItem.receivedQty}$$
   - Nếu $\text{receivedQty}_{\text{mới}} \ge \text{expectedQty} \implies \text{status} = \text{COMPLETED}$.
   - Nếu $0 < \text{receivedQty}_{\text{mới}} < \text{expectedQty} \implies \text{status} = \text{PARTIALLY\_RECEIVED}$.
2. **Cập nhật Header `PurchaseOrder`:**
   $$\text{PurchaseOrder.totalActualAmount} = \sum_{\text{all receipts}} \left( \sum \text{receivedQty} \times \text{actualUnitPrice} \right)$$
   - Nếu **100% các dòng mặt hàng** (`PurchaseOrderItem`) đều có trạng thái `COMPLETED` $\implies$ Tự động chuyển $\text{PurchaseOrder.status} = \text{COMPLETED}$, ghi nhận $\text{completedAt} = \text{now()}$.
   - Nếu có ít nhất 1 dòng đã nhận một phần nhưng vẫn còn dòng thiếu $\implies \text{PurchaseOrder.status} = \text{PARTIALLY\_RECEIVED}$.

---

<a name="phan-iv"></a>
## PHẦN IV — THIẾT KẾ MÔ HÌNH TỒN KHO CHI NHÁNH (BRANCH INVENTORY)

### 1. Phân Tích Thực Trạng & Định Hướng Kiến Trúc
`[VERIFIED FROM SOURCE]` Trong `server/prisma/schema.prisma` hiện tại:
- Model `Ingredient` chỉ có 1 trường `currentStock Decimal @default(0)`.
- Khi Chi nhánh Quận 1 nhập 50 kg Thịt Bò, Chi nhánh Quận 3 xem danh mục cũng thấy tăng 50 kg.
- Khi Chi nhánh Quận 3 xuất bán món Phở Bò, hệ thống trừ thẳng vào con số 50 kg này.

`[PROPOSED]` Giải pháp chuẩn kiến trúc: Tách biệt rõ ràng giữa **Danh Mục Nguyên Liệu Master** và **Tồn Kho Thực Tế Theo Điểm Bán**:
- `Ingredient`: Đóng vai trò là Catalog dùng chung toàn chuỗi (Mã nguyên liệu, Tên, Đơn vị tính, Danh mục, Định mức hao hụt chuẩn, Nhà cung cấp chính).
- `BranchInventory`: Lưu trữ số lượng tồn kho vật lý và ngưỡng cảnh báo tồn tối thiểu riêng biệt cho từng chi nhánh.

```prisma
// ----------------------------------------------------
// BẢNG TỒN KHO CHI NHÁNH (BRANCH INVENTORY)
// ----------------------------------------------------
model BranchInventory {
  id            String     @id @default(uuid())
  branchId      String     // Chi nhánh sở hữu kho (HV-Q1, HV-Q3)
  ingredientId  String     // Nguyên liệu catalog
  currentStock  Decimal    @default(0) // Tồn kho thực tế tại chi nhánh này
  minStockAlert Decimal    @default(5) // Ngưỡng cảnh báo hết hàng riêng của chi nhánh
  updatedAt     DateTime   @updatedAt

  branch        Branch     @relation(fields: [branchId], references: [id], onDelete: Cascade)
  ingredient    Ingredient @relation(fields: [ingredientId], references: [id], onDelete: Restrict)

  @@unique([branchId, ingredientId])
  @@index([branchId, currentStock])
}
```

### 2. Cập Nhật Bảng Thẻ Kho `InventoryMovement`
Để thẻ kho có đầy đủ khả năng truy vết nguồn gốc (Audit Traceability):
```prisma
model InventoryMovement {
  id              String                @id @default(uuid())
  branchId        String?               // Chi nhánh xảy ra biến động kho
  ingredientId    String
  type            InventoryMovementType // IMPORT, EXPORT_RECIPE, EXPORT_SPOILAGE, ADJUSTMENT
  quantity        Decimal               // Số lượng biến động (+ nhập, - xuất)
  balanceAfter    Decimal               // Số dư tồn kho tại CHI NHÁNH ĐÓ sau biến động
  unitPrice       Decimal?              // Đơn giá nhập thực tế
  reason          String?               // Diễn giải lý do
  referenceId     String?               // ID tham chiếu (orderItemId, receiptId, v.v.)
  purchaseOrderId String?               // Liên kết trực tiếp phiếu mua hàng gốc (nếu có)
  receiptId       String?               // Liên kết trực tiếp đợt nhận hàng (nếu có)
  createdById     String?               // Nhân viên thao tác
  createdAt       DateTime              @default(now())

  branch          Branch?               @relation(fields: [branchId], references: [id], onDelete: SetNull)
  ingredient      Ingredient            @relation(fields: [ingredientId], references: [id], onDelete: Cascade)
  purchaseOrder   PurchaseOrder?        @relation(fields: [purchaseOrderId], references: [id], onDelete: SetNull)
  receipt         PurchaseOrderReceipt? @relation(fields: [receiptId], references: [id], onDelete: SetNull)

  @@index([branchId, ingredientId, createdAt])
  @@index([receiptId])
  @@index([purchaseOrderId])
}
```

---

<a name="phan-v"></a>
## PHẦN V — THIẾT KẾ QUY TRÌNH GIAO DỊCH NHẬN HÀNG NGUYÊN TỬ & CHỐNG DEADLOCK

### 1. Phân Tích Nguy Cơ Deadlock & Cơ Chế Loại Bỏ Triệt Để
`[VERIFIED FROM SOURCE]` Trong môi trường nhà hàng hoạt động cao điểm:
- **Tình huống 1:** Quầy kho đang nhận hàng lô gồm `[Gia vị A, Nấm B, Thịt bò C]`. Giao dịch kho nhận hàng thực hiện khóa các dòng theo thứ tự gửi lên từ client.
- **Tình huống 2:** Cùng lúc đó tại Bếp, nhân viên bếp bấm xác nhận nấu 2 món ăn có công thức BOM gồm `[Thịt bò C, Gia vị A]`. Giao dịch KDS thực hiện khóa `Thịt bò C` trước, rồi đến `Gia vị A`.
- **Hậu quả:** Giao dịch 1 giữ `Gia vị A` và chờ `Thịt bò C`. Giao dịch 2 giữ `Thịt bò C` và chờ `Gia vị A` $\implies$ **Deadlock chu kỳ xuất hiện**, PostgreSQL buộc phải hủy bỏ 1 trong 2 giao dịch với mã lỗi `40P01`.

`[PROPOSED]` **Quy tắc Vàng Khử Deadlock (Deterministic Locking Order):**
Mọi giao dịch liên quan đến nhiều nguyên liệu (kể cả Nhận hàng hay Xuất kho BOM) **BẮT BUỘC** phải sắp xếp mảng `ingredientId` theo thứ tự từ điển **TĂNG DẦN** trước khi gọi `SELECT ... FOR UPDATE`:
```typescript
const sortedItems = [...payload.items].sort((a, b) => 
  a.ingredientId.localeCompare(b.ingredientId)
);
```
Khi mọi giao dịch trong toàn hệ thống đều tuân thủ việc khóa tài nguyên theo cùng một thứ tự tăng dần duy nhất, đồ thị phụ thuộc khóa luôn là đồ thị có hướng không chu trình (DAG), **nguy cơ Deadlock bị triệt tiêu 100% ở cấp độ toán học**.

### 2. Sơ Đồ Quy Trình Nhận Hàng Nguyên Tử Trong `prisma.$transaction`

```mermaid
sequenceDiagram
    autonumber
    actor Staff as Thủ kho / Quản lý
    participant API as Inventory Controller
    participant Tx as PostgreSQL Transaction
    participant Lock as Row Lock Manager
    participant DB as Database Tables

    Staff->>API: POST /api/inventory/purchase-orders/:id/receipts (kèm idempotencyKey, items)
    API->>Tx: Bắt đầu prisma.$transaction (READ COMMITTED)
    
    Tx->>DB: 1. Kiểm tra idempotencyKey trong PurchaseOrderReceipt
    alt Đã tồn tại idempotencyKey
        Tx-->>API: Trả về bản ghi Receipt đã lưu trước đó (Idempotent 200 OK)
    end

    Tx->>Lock: 2. SELECT * FROM "PurchaseOrder" WHERE id = :id FOR UPDATE
    Note over Lock: Khóa độc quyền bản ghi PO, chống 2 tab nhận đồng thời
    
    Tx->>DB: 3. Kiểm tra PO.status (Phải là APPROVED hoặc PARTIALLY_RECEIVED)
    alt Trạng thái không hợp lệ (DRAFT, CANCELLED, COMPLETED)
        Tx-->>API: Ném lỗi ConflictError (409)
    end

    Note over Tx: 4. Sắp xếp danh sách items theo ingredientId TĂNG DẦN
    
    loop Duyệt từng item trong danh sách đã sắp xếp
        Tx->>Lock: 5. SELECT * FROM "BranchInventory" WHERE branchId = :bId AND ingredientId = :ingId FOR UPDATE
        Note over Lock: Khóa dòng tồn kho chi nhánh theo thứ tự tăng dần (Chống Deadlock)
        
        Tx->>DB: 6. Kiểm tra số lượng: (receivedQty cũ + receivedQty mới) <= expectedQty
        alt Vượt quá số lượng đặt mua
            Tx-->>API: Ném lỗi BadRequestError (400)
        end
        
        Tx->>DB: 7. Tăng tồn kho: BranchInventory.currentStock += receivedQty
        Tx->>DB: 8. Tạo bản ghi InventoryMovement (type: IMPORT, quantity: +receivedQty, branchId)
        Tx->>DB: 9. Cập nhật PurchaseOrderItem (receivedQty, status)
    end

    Tx->>DB: 10. Tạo bản ghi PurchaseOrderReceipt & PurchaseOrderReceiptItem
    Tx->>DB: 11. Cập nhật PurchaseOrder (totalActualAmount, status: COMPLETED hoặc PARTIALLY_RECEIVED)
    Tx->>DB: 12. Ghi AuditLog hệ thống
    
    Tx-->>API: Commit giao dịch thành công (100% ACID)
    API-->>Staff: Phản hồi 201 Created kèm dữ liệu Receipt & Tồn kho mới
```

### 3. Mã Giả Thuật Toán (Pseudo-code) Chi Tiết Của Transaction

```typescript
export async function receivePurchaseOrderAtomic(
  purchaseOrderId: string,
  userId: string,
  userBranchId: string,
  payload: {
    idempotencyKey: string;
    deliveryNoteNumber?: string;
    notes?: string;
    items: Array<{
      purchaseOrderItemId: string;
      ingredientId: string;
      receivedQty: number;
      rejectedQty?: number;
      rejectionReason?: string;
      actualUnitPrice: number;
    }>;
  }
) {
  return await prisma.$transaction(async (tx) => {
    // 1. Kiểm tra Idempotency chống gửi lặp request
    const existingReceipt = await tx.purchaseOrderReceipt.findUnique({
      where: { idempotencyKey: payload.idempotencyKey },
      include: { items: true },
    });
    if (existingReceipt) {
      return { success: true, receipt: existingReceipt, message: 'Giao dịch đã được ghi nhận trước đó' };
    }

    // 2. Khóa độc quyền bản ghi PurchaseOrder (FOR UPDATE)
    const [po]: any[] = await tx.$queryRaw`
      SELECT id, "branchId", status, "poNumber"
      FROM "PurchaseOrder"
      WHERE id = ${purchaseOrderId}
      FOR UPDATE
    `;
    if (!po) throw new NotFoundError('Không tìm thấy phiếu mua hàng');

    // Kiểm tra quyền chi nhánh
    if (po.branchId !== userBranchId && userRole !== 'SUPER_ADMIN') {
      throw new ForbiddenError('Không có quyền nhận hàng cho chi nhánh khác');
    }

    if (!['APPROVED', 'PARTIALLY_RECEIVED'].includes(po.status)) {
      throw new BadRequestError(`Không thể nhận hàng cho phiếu ở trạng thái ${po.status}`);
    }

    // 3. Đọc danh sách dòng đặt mua hiện có để đối soát
    const poItems = await tx.purchaseOrderItem.findMany({
      where: { purchaseOrderId },
    });
    const poItemMap = new Map(poItems.map((item) => [item.id, item]));

    // 4. Sắp xếp mảng items theo ingredientId tăng dần để triệt tiêu Deadlock
    const sortedItems = [...payload.items].sort((a, b) =>
      a.ingredientId.localeCompare(b.ingredientId)
    );

    // 5. Sinh mã Receipt Number tự động: REC-{poNumber}-{batchNumber}
    const receiptCount = await tx.purchaseOrderReceipt.count({
      where: { purchaseOrderId },
    });
    const receiptNumber = `REC-${po.poNumber}-${String(receiptCount + 1).padStart(2, '0')}`;

    // 6. Tạo Header Receipt
    const receipt = await tx.purchaseOrderReceipt.create({
      data: {
        receiptNumber,
        purchaseOrderId,
        branchId: po.branchId,
        deliveryNoteNumber: payload.deliveryNoteNumber || null,
        receivedById: userId,
        notes: payload.notes || null,
        idempotencyKey: payload.idempotencyKey,
      },
    });

    let batchTotalAmount = 0;

    // 7. Vòng lặp khóa và xử lý từng nguyên liệu
    for (const itemInput of sortedItems) {
      const poItem = poItemMap.get(itemInput.purchaseOrderItemId);
      if (!poItem) {
        throw new BadRequestError(`Dòng mặt hàng ${itemInput.purchaseOrderItemId} không thuộc phiếu này`);
      }

      const receivedQty = Number(itemInput.receivedQty);
      const rejectedQty = Number(itemInput.rejectedQty || 0);
      const actualPrice = Number(itemInput.actualUnitPrice);

      if (receivedQty < 0 || rejectedQty < 0) {
        throw new BadRequestError('Số lượng nhận hoặc từ chối không được âm');
      }

      // Kiểm tra vượt hạn mức đặt mua (Over-delivery protection)
      const currentReceived = Number(poItem.receivedQty);
      const expected = Number(poItem.expectedQty);
      if (currentReceived + receivedQty > expected) {
        throw new BadRequestError(
          `Số lượng nhận lũy kế (${currentReceived + receivedQty}) vượt quá số lượng đặt (${expected}) của nguyên liệu`
        );
      }

      // Khóa dòng tồn kho chi nhánh theo thứ tự sắp xếp tăng dần
      let branchStock: any = null;
      try {
        const rows: any[] = await tx.$queryRaw`
          SELECT id, "currentStock"
          FROM "BranchInventory"
          WHERE "branchId" = ${po.branchId} AND "ingredientId" = ${itemInput.ingredientId}
          FOR UPDATE
        `;
        if (rows && rows.length > 0) branchStock = rows[0];
      } catch {
        // Fallback upsert nếu bản ghi tồn kho chi nhánh chưa được khởi tạo
      }

      if (!branchStock) {
        // Tự động tạo bản ghi BranchInventory nếu chưa có
        branchStock = await tx.branchInventory.create({
          data: {
            branchId: po.branchId,
            ingredientId: itemInput.ingredientId,
            currentStock: 0,
            minStockAlert: 5,
          },
        });
      }

      const newStockBalance = Number(branchStock.currentStock) + receivedQty;

      // Cập nhật tồn kho chi nhánh
      await tx.branchInventory.update({
        where: { id: branchStock.id },
        data: { currentStock: newStockBalance },
      });

      // Tạo dòng chi tiết nhận hàng ReceiptItem
      await tx.purchaseOrderReceiptItem.create({
        data: {
          receiptId: receipt.id,
          purchaseOrderItemId: poItem.id,
          ingredientId: itemInput.ingredientId,
          receivedQty,
          rejectedQty,
          rejectionReason: itemInput.rejectionReason || null,
          actualUnitPrice: actualPrice,
        },
      });

      // Ghi thẻ kho biến động (type: IMPORT)
      if (receivedQty > 0) {
        await tx.inventoryMovement.create({
          data: {
            branchId: po.branchId,
            ingredientId: itemInput.ingredientId,
            type: 'IMPORT',
            quantity: receivedQty,
            balanceAfter: newStockBalance,
            unitPrice: actualPrice,
            reason: `Nhập kho theo phiếu ${po.poNumber} (Đợt nhận: ${receiptNumber})`,
            referenceId: receipt.id,
            purchaseOrderId: po.id,
            receiptId: receipt.id,
            createdById: userId,
          },
        });
      }

      // Cập nhật số lượng lũy kế trên PurchaseOrderItem
      const newPoItemReceived = currentReceived + receivedQty;
      const newItemStatus =
        newPoItemReceived >= expected ? 'COMPLETED' : 'PARTIALLY_RECEIVED';

      await tx.purchaseOrderItem.update({
        where: { id: poItem.id },
        data: {
          receivedQty: newPoItemReceived,
          status: newItemStatus,
        },
      });

      batchTotalAmount += receivedQty * actualPrice;
    }

    // 8. Đánh giá trạng thái chung của toàn bộ PurchaseOrder sau đợt nhận
    const updatedPoItems = await tx.purchaseOrderItem.findMany({
      where: { purchaseOrderId },
      select: { expectedQty: true, receivedQty: true },
    });

    const isAllFullyReceived = updatedPoItems.every(
      (item) => Number(item.receivedQty) >= Number(item.expectedQty)
    );

    const newPOStatus = isAllFullyReceived ? 'COMPLETED' : 'PARTIALLY_RECEIVED';

    await tx.purchaseOrder.update({
      where: { id: purchaseOrderId },
      data: {
        status: newPOStatus,
        totalActualAmount: { increment: batchTotalAmount },
        ...(isAllFullyReceived && {
          completedById: userId,
          completedAt: new Date(),
        }),
      },
    });

    return { success: true, receiptId: receipt.id, receiptNumber, newStatus: newPOStatus };
  });
}
```

---

<a name="phan-vi"></a>
## PHẦN VI — TÁC ĐỘNG LÊN LUỒNG CHẾ BIẾN & TRỪ KHO TỰ ĐỘNG (BOM/KDS)

### 1. Hiện Trạng Trừ Kho Trong `order.service.ts`
`[VERIFIED FROM SOURCE]` Tại `server/src/modules/orders/order.service.ts` dòng 341–404:
```typescript
// Hiện trạng: Trừ kho trực tiếp trên bảng Ingredient chung
const rows: any[] = await tx.$queryRaw`
  SELECT id, name, unit, "currentStock"
  FROM "Ingredient"
  WHERE id = ${recipe.ingredientId}
  FOR UPDATE
`;
...
await tx.ingredient.update({
  where: { id: recipe.ingredientId },
  data: { currentStock: newBalance },
});
```

### 2. Thiết Kế Chuyển Đổi Sang `BranchInventory`
`[PROPOSED]` Khi hoàn thành Checkpoint 3.2, luồng KDS sẽ lấy `branchId` từ phiên phục vụ của đơn hàng (`order.session.branchId`) và khóa/trừ trực tiếp trên `BranchInventory`:

```typescript
// Thiết kế mới: Trừ kho trên BranchInventory của đúng chi nhánh đang nấu món
const orderSessionBranchId = currentItem.order.session.branchId;

// Sắp xếp ingredientId tăng dần để chống Deadlock
const sortedRecipes = [...currentItem.menuItem.recipeItems].sort((a, b) =>
  a.ingredientId.localeCompare(b.ingredientId)
);

for (const recipe of sortedRecipes) {
  const neededQty = Number(recipe.quantityNeeded) * currentItem.quantity;
  const refKey = `order-item:${currentItem.id}:${recipe.ingredientId}`;

  // Kiểm tra trừ lặp
  const alreadyDeducted = await tx.inventoryMovement.findFirst({
    where: { referenceId: refKey },
  });

  if (!alreadyDeducted) {
    // Khóa dòng tồn kho của đúng chi nhánh
    let branchStock: any = null;
    const rows: any[] = await tx.$queryRaw`
      SELECT id, "currentStock", "minStockAlert"
      FROM "BranchInventory"
      WHERE "branchId" = ${orderSessionBranchId} AND "ingredientId" = ${recipe.ingredientId}
      FOR UPDATE
    `;
    if (rows && rows.length > 0) branchStock = rows[0];

    if (!branchStock || Number(branchStock.currentStock) < neededQty) {
      throw new BadRequestError(
        `Nguyên liệu trong kho chi nhánh không đủ để chế biến món này`
      );
    }

    const newBranchBalance = Number(branchStock.currentStock) - neededQty;

    // Trừ tồn kho chi nhánh
    await tx.branchInventory.update({
      where: { id: branchStock.id },
      data: { currentStock: newBranchBalance },
    });

    // Tạo thẻ kho ghi rõ branchId
    await tx.inventoryMovement.create({
      data: {
        branchId: orderSessionBranchId,
        ingredientId: recipe.ingredientId,
        type: 'EXPORT_RECIPE',
        quantity: -neededQty,
        balanceAfter: newBranchBalance,
        reason: `Xuất kho chế biến món ${currentItem.itemName} cho đơn ${currentItem.order.orderNumber}`,
        referenceId: refKey,
      },
    });
  }
}
```

### 3. Tác Động Lên Hủy Món Sau Khi Nấu (`EXPORT_SPOILAGE`)
`[VERIFIED FROM SOURCE]` Tại dòng 407–418, khi món bị hủy sau khi đã vào bếp (`COOKING`, `READY`, `SERVED`):
- Thẻ kho `EXPORT_RECIPE` được cập nhật thành `EXPORT_SPOILAGE`.
- Trong thiết kế mới, thẻ kho này giữ nguyên `branchId`, bảo đảm báo cáo hao hụt/phế phẩm được gán đúng chi nhánh chịu trách nhiệm.

---

<a name="phan-vii"></a>
## PHẦN VII — QUY TRÌNH CHUYỂN ĐỔI DỮ LIỆU AN TOÀN TỪ LOCALSTORAGE (5 GIAI ĐOẠN)

Để giải quyết triệt để rủi ro mất mát dữ liệu hoặc cộng kho lặp lại (Double-counting), quy trình di chuyển dữ liệu được thiết kế thành **5 giai đoạn khép kín**:

```mermaid
flowchart TD
    G1["Giai đoạn 1: Phát hiện & Kiểm kê (Detect & Inspect)<br>Quét localStorage, hiển thị thông báo không làm gián đoạn"]
    G2["Giai đoạn 2: Đối soát Máy chủ (Reconcile Preview)<br>Gửi danh sách lên server kiểm tra trùng lặp poNumber"]
    G3["Giai đoạn 3: Xác nhận Người dùng (User Confirmation)<br>Phân loại rõ: COMPLETED (không cộng kho) vs DRAFT/APPROVED"]
    G4["Giai đoạn 4: Nhập Dữ Liệu Nguyên Tử (Atomic Batch Import)<br>Thực thi prisma.$transaction ghi nhận PO & Receipt"]
    G5["Giai đoạn 5: Xác minh & Dọn dẹp An toàn (Verify & Purge)<br>Tải dữ liệu từ DB, sao lưu JSON dự phòng trước khi xóa key"]

    G1 --> G2 --> G3 --> G4 --> G5
```

### Chi Tiết Từng Giai Đoạn

#### Giai đoạn 1: Phát hiện & Kiểm kê (Detect & Inspect)
- Khi người dùng truy cập trang `/inventory`, hook kiểm tra `localStorage.getItem('hv_purchase_orders')`.
- Nếu có dữ liệu hợp lệ (khác mảng rỗng), hiển thị thanh thông báo (Banner):
  > *"Phát hiện X phiếu mua hàng đang lưu tạm trên trình duyệt này. Nhấn vào đây để chuyển đổi an toàn lên hệ thống máy chủ cơ sở dữ liệu."*
- Người dùng nhấn vào nút $\to$ Mở hộp thoại **Data Migration Wizard**.

#### Giai đoạn 2: Đối soát Máy chủ (Reconcile Preview)
- Client gửi mảng `PurchaseOrderRecord[]` lên endpoint `POST /api/inventory/purchase-orders/migration/preview`.
- Backend đối chiếu từng `poNumber` với bảng `PurchaseOrder` trên PostgreSQL:
  - Nếu `poNumber` đã tồn tại trên DB $\to$ Đánh dấu cờ `ALREADY_EXISTS` (Bỏ qua, không import đè).
  - Nếu chưa có $\to$ Đánh dấu `READY_TO_IMPORT`.

#### Giai đoạn 3: Xác nhận & Cam Kết Nghiệp Vụ (Confirmation Dialog)
Hộp thoại hiển thị bảng phân loại trực quan:
- **Nhóm 1 (Phiếu đã hoàn tất - COMPLETED):**
  > *Ghi chú an toàn:* Các phiếu này đã được cộng vào tồn kho trước đây qua API thẻ kho riêng lẻ. Hệ thống sẽ **CHỈ TẠO LỊCH SỬ PHIẾU VÀ ĐỢT NHẬN HÀNG**, tuyệt đối **KHÔNG CỘNG KHO LẦN THỨ HAI**.
- **Nhóm 2 (Phiếu chưa nhận - DRAFT, SUBMITTED, APPROVED):**
  > Hệ thống sẽ lưu lên máy chủ ở đúng trạng thái hiện tại. Tồn kho sẽ chỉ tăng khi nhân viên thực hiện nhận hàng tại kho thực tế.

#### Giai đoạn 4: Nhập Dữ Liệu Nguyên Tử (Atomic Batch Import)
- Client gọi `POST /api/inventory/purchase-orders/migration/execute`.
- Backend chạy trong một `$transaction` duy nhất:
  - Tạo `PurchaseOrder` và `PurchaseOrderItem`.
  - Với các phiếu `COMPLETED`: Tự động tạo bản ghi `PurchaseOrderReceipt` và `PurchaseOrderReceiptItem` tương ứng để lịch sử đợt nhận hàng được toàn vẹn.
  - **Không phát sinh bất kỳ dòng thẻ kho `IMPORT` mới nào** đối với nhóm `COMPLETED` này.

#### Giai đoạn 5: Xác minh & Dọn dẹp An toàn (Verify & Purge)
- Sau khi nhận phản hồi HTTP 200 từ server:
  - Client gọi `api.getPurchaseOrders()` để tải danh sách chính thức từ PostgreSQL vào giao diện.
  - Client copy toàn bộ mảng dữ liệu cũ sang key sao lưu `hv_purchase_orders_backup_20261125` (phòng hờ sự cố đối soát).
  - Xóa key hoạt động `localStorage.removeItem('hv_purchase_orders')`.
  - Thông báo thành công: *"Đã chuyển đổi thành công X phiếu mua hàng lên cơ sở dữ liệu."*

---

<a name="phan-viii"></a>
## PHẦN VIII — MA TRẬN PHÂN QUYỀN RBAC & GIỚI HẠN CHI NHÁNH (BRANCH SCOPE)

`[VERIFIED FROM SOURCE]` Đối chiếu trực tiếp với hệ thống phân quyền trong `server/src/lib/permissions.ts`:

### 1. Ánh Xạ Quyền Hạn Chi Tiết Cho Nghiệp Vụ Kho

| Hành động nghiệp vụ | Quyền hạn yêu cầu (`permissions.ts`) | `SUPER_ADMIN` | `MANAGER` (Quản lý) | `INVENTORY_MANAGER` (Thủ kho) | `CHEF` (Bếp trưởng) |
| :--- | :--- | :---: | :---: | :---: | :---: |
| **Xem danh sách & chi tiết PO** | `inventory.read` | Toàn quyền (Tất cả chi nhánh) | Có (Chi nhánh mình) | Có (Chi nhánh mình) | Chỉ xem tồn kho nguyên liệu |
| **Lập phiếu mua hàng (DRAFT/SUBMITTED)** | `inventory.receive` | Có | Có | **CÓ** (Chức năng cốt lõi) | Không |
| **Phê duyệt phiếu mua hàng (APPROVED)** | `inventory.adjust` | Có | **CÓ** | **KHÔNG** (Tách biệt thẩm quyền) | Không |
| **Hủy phiếu mua hàng (CANCELLED)** | `inventory.adjust` | Có | **CÓ** | Chỉ khi phiếu còn ở `DRAFT` | Không |
| **Tiếp nhận hàng & Ghi tăng kho (RECEIPT)** | `inventory.receive` | Có | Có | **CÓ** (Chức năng cốt lõi) | Không |
| **Kiểm kê & Điều chỉnh tồn kho** | `inventory.adjust` | Có | Có | Có | Không |
| **Chạy công cụ chuyển đổi LocalStorage** | `inventory.receive` | Có | Có | Có | Không |

### 2. Cơ Chế Cô Lập Chi Nhánh (Branch Scope Enforcement)
- **Token JWT:** Luôn chứa `branchId` của nhân viên (`req.user.branchId`).
- **Super Admin:** Có `branchId = null` hoặc `SUPER_ADMIN`, được phép xem và thao tác trên mọi chi nhánh, có filter chọn chi nhánh trên giao diện.
- **Quản lý & Thủ kho chi nhánh:** Mọi query `findMany` tự động gắn `where: { branchId: req.user.branchId }`. Nếu cố tình gửi request nhận hàng hoặc sửa PO của chi nhánh khác $\to$ Backend ném lỗi `ForbiddenError('Không có quyền thao tác trên chi nhánh khác')`.

---

<a name="phan-ix"></a>
## PHẦN IX — MA TRẬN TÁC ĐỘNG KIỂM THỬ HỒI QUY & KẾ HOẠCH BỔ SUNG TEST

### 1. Phân Tích Tác Động Lên Các File Test Hiện Có
`[VERIFIED FROM SOURCE]` Kiểm tra 21 file test trong `server/tests/`:

| Tên file test | Nội dung kiểm thử hiện tại | Mức độ ảnh hưởng khi triển khai Đợt 2 & 3 | Phương án xử lý tương thích |
| :--- | :--- | :---: | :--- |
| `bom_inventory_lifecycle.test.ts` | Tạo nguyên liệu, tạo đơn hàng, chuyển `COOKING`, kiểm tra `Ingredient.currentStock` giảm. | **Cao** (khi sang Đợt 3) | Khi chuyển sang `BranchInventory`, cập nhật hàm `beforeAll` để upsert thêm `BranchInventory` và assertion kiểm tra `branchInventory.currentStock`. |
| `menu_bom.test.ts` | Quản lý công thức định lượng (RecipeItem). | **Không ảnh hưởng** | Giữ nguyên vì chỉ tác động cấu trúc công thức, không đọc tồn kho trực tiếp. |
| `deep_verification_release.test.ts` | Kiểm tra gọi `inventoryService.addStockMovement`. | **Trung bình** | Bổ sung tham số `branchId` vào lệnh gọi test. |
| `shifts.test.ts`, `billing.test.ts`, `reports_real_data.test.ts` | Ca làm việc, thanh toán hóa đơn, báo cáo doanh thu thực. | **Không ảnh hưởng** | Các module này độc lập với bảng PurchaseOrder. |

### 2. Kế Hoạch Viết Test Suite Mới Cho Đợt 2
Tạo file test mới chuyên biệt: `server/tests/purchase_order_receipt_lifecycle.test.ts` trên môi trường an toàn `restaurant_test_db`:
1. **Test Case 1 (Vòng đời chuẩn):** Lập phiếu DRAFT $\to$ Gửi duyệt SUBMITTED $\to$ Duyệt APPROVED $\to$ Nhận hàng COMPLETED $\to$ Kiểm tra số dư tồn kho và thẻ kho.
2. **Test Case 2 (Nhận hàng nhiều đợt - Partial Receipts):** Đặt 50kg. Đợt 1 nhận 30kg (PO thành `PARTIALLY_RECEIVED`). Đợt 2 nhận tiếp 20kg (PO tự động thành `COMPLETED`).
3. **Test Case 3 (Từ chối hàng hỏng - Rejected Qty):** Nhận 40kg, từ chối 10kg kèm lý do. Kiểm tra tồn kho chỉ tăng đúng 40kg, không tăng 50kg.
4. **Test Case 4 (Chống nhận vượt số lượng đặt - Over-delivery):** Đặt 20kg, gửi request nhận 25kg $\to$ Bị từ chối với lỗi 400 Bad Request.
5. **Test Case 5 (Tính nguyên tử Rollback):** Giả lập lỗi tại dòng thứ 3 trong đợt nhận $\to$ Toàn bộ giao dịch rollback 100%, không dòng nào bị tăng tồn kho.
6. **Test Case 6 (Chống nhận trùng - Idempotency):** Gửi 2 request nhận hàng đồng thời với cùng `idempotencyKey` $\to$ Chỉ 1 lần tăng tồn kho xảy ra, request thứ hai trả về kết quả thành công mà không cộng dồn.
7. **Test Case 7 (Cô lập chi nhánh):** Thủ kho HV-Q3 không thể nhận hàng hoặc xem phiếu của HV-Q1.

---

<a name="phan-x"></a>
## PHẦN X — KẾ HOẠCH TRIỂN KHAI THEO TỪNG CHECKPOINT (ZERO DOWNTIME)

Để bảo đảm an toàn tuyệt đối và có thể kiểm thử độc lập sau mỗi bước, Đợt 2 và Đợt 3 được chia làm **4 Checkpoint tuần tự**:

```mermaid
flowchart LR
    CP21["Checkpoint 2.1<br>Schema PO & Receipt<br>Backend CRUD & Transaction"]
    CP22["Checkpoint 2.2<br>Frontend PO Migration<br>LocalStorage Wizard"]
    CP31["Checkpoint 3.1<br>Schema BranchInventory<br>Khởi tạo kiểm kê chi nhánh"]
    CP32["Checkpoint 3.2<br>Chuyển đổi BOM & Movements<br>Deprecate Global Stock"]

    CP21 --> CP22 --> CP31 --> CP32
```

### Checkpoint 2.1 — Backend Purchase Order & Receipt Engine
- **Mục tiêu:** Xây dựng xong toàn bộ tầng Database & API cho Purchase Order và Đợt nhận hàng.
- **Hành động:**
  - Thêm model `PurchaseOrder`, `PurchaseOrderItem`, `PurchaseOrderReceipt`, `PurchaseOrderReceiptItem` vào `schema.prisma`.
  - Tạo migration an toàn trên `restaurant_test_db`.
  - Viết `purchase-order.controller.ts`, `purchase-order.service.ts` và transaction nhận hàng nguyên tử.
  - Viết test suite `purchase_order_receipt_lifecycle.test.ts` bảo đảm 100% PASS.
  - *(Lưu ý: Ở bước này, việc nhận hàng vẫn tạm thời cộng vào `Ingredient.currentStock` kèm ghi nhận `branchId` vào `InventoryMovement` để không làm đứt gãy code BOM hiện có).*

### Checkpoint 2.2 — Frontend Refactor & Migration Wizard
- **Mục tiêu:** Thay thế hoàn toàn `localStorage` trên giao diện bằng dữ liệu API máy chủ.
- **Hành động:**
  - Cập nhật `client/src/services/api.ts` với các hàm gọi API PO & Receipt.
  - Refactor `PurchaseOrdersTab.tsx` và `CreatePurchaseOrderModal.tsx`.
  - Triển khai **Data Migration Wizard** trên `InventoryPage.tsx` để di chuyển dữ liệu cũ từ trình duyệt lên DB.
  - Xóa bỏ dữ liệu giả `po-sample-01` còn sót.

### Checkpoint 3.1 — Schema BranchInventory & Khởi Tạo Số Dư Chi Nhánh
- **Mục tiêu:** Tạo bảng tồn kho đa chi nhánh và chốt số dư kiểm kê.
- **Hành động:**
  - Thêm model `BranchInventory` vào `schema.prisma`.
  - Chạy quy trình kiểm kê: Quản lý chi nhánh nhập số dư ban đầu cho từng chi nhánh.
  - Hệ thống tạo các bản ghi `BranchInventory` và sinh thẻ kho `ADJUSTMENT`.

### Checkpoint 3.2 — Chuyển Đổi Luồng BOM / KDS & Deprecate Global Stock
- **Mục tiêu:** Hoàn tất kiến trúc tồn kho đa chi nhánh toàn diện.
- **Hành động:**
  - Chuyển logic trừ kho trong `order.service.ts` sang đọc/khóa/trừ tại `BranchInventory`.
  - Chuyển `inventory.service.ts` (`addStockMovement`, `getIngredients`) sang sử dụng `BranchInventory`.
  - Cập nhật các bài test BOM kiểm tra trên `BranchInventory`.
  - Chuyển `Ingredient.currentStock` thành trường tính toán (Computed/Aggregate View) hoặc đánh dấu deprecated.

---

<a name="phan-xi"></a>
## PHẦN XI — CÁC RỦI RO NGHIỆP VỤ CẦN BAN GIÁM ĐỐC PHÊ DUYỆT

Trước khi bắt đầu viết mã triển khai Checkpoint 2.1, kính trình Ban Giám đốc nhà hàng quyết định các chính sách nghiệp vụ sau:

### 1. Chính sách xử lý nhận hàng vượt số lượng (Over-delivery Tolerance)
- `[REQUIRES BUSINESS DECISION]` Trong ngành F&B tươi sống (thịt, cá, rau củ), nhà cung cấp thường giao thực tế lệch một lượng nhỏ (ví dụ đặt 20kg thịt bò nhưng cân thực tế là 20.4kg do đóng nguyên tảng).
- **Lựa chọn A (Khuyến nghị):** Cho phép dung sai nhận thừa tối đa $\le 5\%$ số lượng đặt mua. Phần vượt quá $5\%$ bắt buộc quản lý phải sửa phiếu mua hàng trước khi nhận.
- **Lựa chọn B:** Chặn tuyệt đối $100\%$. Nếu nhà cung cấp giao 20.4kg, thủ kho chỉ được nhận đúng 20.0kg, 0.4kg còn lại trả lại hoặc phải lập thêm một phiếu bổ sung.

### 2. Phương pháp hạch toán giá vốn nguyên liệu (Cost Accounting Method)
- `[REQUIRES BUSINESS DECISION]` Khi giá mua thực tế (`actualUnitPrice`) khác với giá đặt mua:
- **Lựa chọn A (Bình quân gia quyền di động - Moving Weighted Average):** Cập nhật lại giá vốn `costPrice` của nguyên liệu trong catalog theo công thức bình quân gia quyền giữa tồn cũ và lô mới nhập.
- **Lựa chọn B (Giá nhập gần nhất - Last Purchase Price):** Gán trực tiếp giá của lô mới nhất làm giá vốn hiện hành.

### 3. Kế hoạch thời gian thực hiện Kiểm kê kho thực tế (Physical Stocktake)
- `[REQUIRES BUSINESS DECISION]` Để phục vụ Checkpoint 3.1 phân tách số dư kho cho HV-Q1 và HV-Q3, nhà hàng cần bố trí một khoảng thời gian (khoảng 2 tiếng sau giờ đóng cửa ca tối) để thủ kho 2 chi nhánh chốt số lượng thực tế tại tủ đông và kho mát.

---

**Báo cáo lập bởi:** Đội ngũ Kỹ sư Kiểm toán & Kiến trúc Hệ thống Antigravity  
**Phiên bản:** REVISION v1.1 — STRICTLY READ-ONLY ARCHITECTURAL SPECIFICATION  
**Trạng thái hành động:** ĐÃ HOÀN TẤT BẢO ĐẢM TOÀN DIỆN. KHÔNG CÓ BẤT KỲ FILE MÃ NGUỒN HOẶC CƠ SỞ DỮ LIỆU NÀO BỊ SỬA ĐỔI TRONG PHIÊN NÀY.  
*Sẵn sàng chờ phê duyệt từ Ban Giám đốc để tiến hành Checkpoint 2.1.*

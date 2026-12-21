# BÁO CÁO KIỂM TOÁN KIẾN TRÚC ĐỢT 2 — HƯƠNG VIỆT RMS
## PURCHASE ORDER LIFECYCLE & INVENTORY INBOUND ARCHITECTURE AUDIT v1.0
### READ-ONLY AUDIT & PROPOSED ARCHITECTURE FOR POSTGRESQL MIGRATION

**Dự án:** Hệ thống Quản lý Nhà hàng & Đặt bàn Trực tuyến Hương Việt  
**Phân hệ:** Quản lý Kho & Đơn Mua Hàng / Phiếu Nhập Kho (`Purchase Order`)  
**Thời điểm thực hiện:** 25/11/2026  
**Chế độ thực thi:** STRICTLY READ-ONLY (Không sửa code, không đổi schema, không migration, không ghi database)  
**Mục tiêu:** Phân tích toàn diện kiến trúc hiện tại, xác định 10 câu hỏi nghiệp vụ mấu chốt, thiết kế mô hình dữ liệu PostgreSQL / Prisma và quy trình giao dịch nguyên tử trước khi bắt đầu viết mã.

---

## MỤC LỤC BÁO CÁO

1. [Phần I — Hiện Trạng Kiến Trúc & Lưu Trữ Phiếu Mua Hàng](#phan-i--hien-trang-kien-truc)
2. [Phần II — Sơ Đồ & Luồng Dữ Liệu Hiện Tại (Current Flow)](#phan-ii--so-do--luong-du-lieu-hien-tai)
3. [Phần III — Trả Lời 10 Câu Hỏi Nghiệp Vụ Cốt Lõi](#phan-iii--tra-loi-10-cau-hoi-nghiep-vu)
4. [Phần IV — Các Lỗ Hổng & Rủi Ro Nghiêm Trọng](#phan-iv--cac-lo-hong--rui-ro-nghiem-trong)
5. [Phần V — Mô Hình Cơ Sở Dữ Liệu Prisma Hiện Có Liên Quan](#phan-v--mo-hinh-csdl-prisma-hien-co)
6. [Phần VI — Thiết Kế Schema Đề Xuất (PurchaseOrder, Item & Tồn Kho Chi Nhánh)](#phan-vi--thiet-ke-schema-de-xuat)
7. [Phần VII — Thiết Kế API Backend Đề Xuất](#phan-vii--thiet-ke-api-backend-de-xuat)
8. [Phần VIII — Thiết Kế Quy Trình Giao Dịch Nhận Hàng Nguyên Tử ($transaction)](#phan-viii--thiet-ke-giao-dich-nhan-hang-nguyen-tu)
9. [Phần IX — Ma Trận Phân Quyền RBAC Theo Vai Trò](#phan-ix--ma-tran-phan-quyen-rbac)
10. [Phần X — Kế Hoạch Migration & Tương Thích Dữ Liệu Cũ Từ LocalStorage](#phan-x--ke-hoach-migration--tuong-thich-localstorage)
11. [Phần XI — Danh Sách Kiểm Thử Bổ Sung (Test Plan)](#phan-xi--danh-sach-kiem-thu-bo-sung)
12. [Phần XII — Danh Sách File Dự Kiến Sửa Đổi & Rủi Ro Chưa Thể Quyết Định](#phan-xii--danh-sach-file-du-kien--rui-ro)

---

<a name="phan-i--hien-trang-kien-truc"></a>
## PHẦN I — HIỆN TRẠNG KIẾN TRÚC & LƯU TRỮ PHIẾU MUA HÀNG

Qua kiểm toán mã nguồn tại `client/src/pages/InventoryPage.tsx`, `client/src/components/inventory/PurchaseOrdersTab.tsx`, `CreatePurchaseOrderModal.tsx` và `server/src/modules/inventory/`:

1. **Ở Client (Frontend):**
   - Phiếu mua hàng (`PurchaseOrderRecord`) đang được lưu trữ **100% trên trình duyệt** qua cơ chế `localStorage.getItem('hv_purchase_orders')` và `localStorage.setItem('hv_purchase_orders', ...)`.
   - Mã phiếu (`PO-202611-xxx`) và mã định danh ID (`po-${Date.now()}`) được sinh phía client-side bằng `Math.random()`.
   - Danh sách phiếu bị cô lập hoàn toàn trên máy tính của người dùng đó. Nếu thủ kho đăng nhập trên máy tính quầy kho, người quản lý ở văn phòng chi nhánh mở trang `/inventory` sẽ thấy danh sách phiếu rỗng.

2. **Ở Server (Backend & Database):**
   - Trong `server/prisma/schema.prisma`: **Không tồn tại** model `PurchaseOrder` hay `PurchaseOrderItem`.
   - Trong `server/src/modules/inventory/`: Chỉ có 3 endpoint đơn giản:
     - `GET /api/inventory/ingredients`: Lấy danh mục nguyên liệu.
     - `GET /api/inventory/movements`: Lấy sổ thẻ kho biến động.
     - `POST /api/inventory/movements`: Ghi nhận biến động thẻ kho đơn lẻ từng nguyên liệu (`addStockMovement`).
   - Không có bất kỳ API nào để tạo, lưu trữ, phê duyệt hoặc quản lý vòng đời của phiếu mua hàng trên máy chủ.

---

<a name="phan-ii--so-do--luong-du-lieu-hien-tai"></a>
## PHẦN II — SƠ ĐỒ & LUỒNG DỮ LIỆU HIỆN TẠI (CURRENT FLOW)

```
[Thủ kho bấm "Lập phiếu"]
          │
          ▼
[CreatePurchaseOrderModal] ── Điền NCC, ngày giao, chọn nguyên liệu & đơn giá
          │
          ▼
[handleCreateOrder] ─────── Sinh ID "po-timestamp", lưu vào localStorage("hv_purchase_orders")
          │                  (Trạng thái: DRAFT hoặc SUBMITTED)
          │
          ▼
[Quản lý/Thủ kho bấm "Duyệt"] ── Chuyển status = 'APPROVED' trong localStorage
          │
          ▼
[Hàng về đến kho chi nhánh] ── Thủ kho mở chi tiết phiếu APPROVED, nhập receivedQty
          │
          ▼
[Bấm "Xác nhận nhận hàng"]
          │
          ├── (Vòng lặp tuần tự for-loop phía Client-Side):
          │     ├── POST /api/inventory/movements (Món 1: +Qty, type: IMPORT) ── Ghi DB
          │     ├── POST /api/inventory/movements (Món 2: +Qty, type: IMPORT) ── Ghi DB
          │     └── POST /api/inventory/movements (Món N: +Qty, type: IMPORT) ── Ghi DB
          │
          ▼
[localStorage.setItem] ─── Cập nhật order.status = 'COMPLETED', isInventoryUpdated = true
```

---

<a name="phan-iii--tra-loi-10-cau-hoi-nghiep-vu"></a>
## PHẦN III — TRẢ LỜI 10 CÂU HỎI NGHIỆP VỤ CỐT LÕI

| STT | Câu hỏi nghiệp vụ | Hiện trạng phát hiện từ mã nguồn | Đánh giá rủi ro |
| :---: | :--- | :--- | :---: |
| **1** | **Phiếu mua hàng hiện lưu ở đâu?** | Lưu tại `localStorage` trình duyệt dưới key `hv_purchase_orders` (`InventoryPage.tsx` dòng 54). Database chưa có bảng PO. | **Cực kỳ cao** (Mất dữ liệu khi xóa cache, không đồng bộ đa máy). |
| **2** | **Những thao tác nào đang dùng localStorage?** | Toàn bộ: Lập phiếu, Lưu nháp, Gửi duyệt, Duyệt phiếu, Hủy phiếu, Lưu cờ đã nhận hàng, Lọc/Tìm kiếm phiếu. | **Cực kỳ cao** (Toàn bộ nghiệp vụ inbound phụ thuộc client storage). |
| **3** | **Khi nào tồn kho được tăng?** | Tồn kho **chỉ được tăng** khi người dùng bấm nút *"Xác nhận nhận hàng & Ghi tăng tồn kho"* trên modal chi tiết của phiếu `APPROVED`. Khi lập hoặc duyệt phiếu, tồn kho chưa đổi. | **Hợp lý về thời điểm**, nhưng cơ chế thực thi sai kiến trúc. |
| **4** | **Có thể nhận một phần hàng không?** | Form cho phép sửa `receivedQty < expectedQty`, nhưng khi bấm xác nhận, hệ thống gán ngay `status: 'COMPLETED'` và đóng phiếu. **Không hỗ trợ nhận đợt 2** cho phần thiếu. | **Cao** (Không phản ánh đúng thực tế nhà cung cấp giao thiếu hàng). |
| **5** | **Có kiểm tra receivedQty <= expectedQty không?** | Có kiểm tra ở Frontend (`PurchaseOrdersTab.tsx` dòng 106–111). **Ở Backend API hoàn toàn không có**, client gọi API có thể truyền số lượng tùy ý. | **Cao** (Nguy cơ lỗi logic nếu can thiệp API). |
| **6** | **Khi nhận nhiều nguyên liệu, có dùng transaction nguyên tử không?** | **HOÀN TOÀN KHÔNG.** `InventoryPage.tsx` dòng 145–156 chạy vòng lặp `for` gọi tuần tự nhiều API `api.addStockMovement`. Rớt mạng ở giữa sẽ gây lỗi dở dang (Partial Failure). | **Cực kỳ cao** (Làm sai lệch sổ kho, không bảo đảm tính ACID). |
| **7** | **Có chống nhận hàng trùng không?** | Chỉ có cờ `isInventoryUpdated: true` lưu trong `localStorage` máy đó. Không có Idempotency Key, không có khóa ở Database. Mở 2 tab hoặc 2 máy có thể nhận trùng 2 lần. | **Cực kỳ cao** (Nguy cơ nhân đôi số lượng tồn kho). |
| **8** | **Có ghi nhận người tạo, duyệt, nhận không?** | Chỉ lưu chuỗi tĩnh `createdByName: string`. Không có UUID khóa ngoại `createdById`, `approvedById`, `receivedById`, không có timestamp duyệt/nhận chuẩn DB. | **Cao** (Thiếu khả năng truy vết kiểm toán AuditLog). |
| **9** | **Có phân biệt tồn kho giữa HV-Q1 và HV-Q3 không?** | **HOÀN TOÀN KHÔNG.** Bảng `Ingredient` chỉ có 1 cột `currentStock` duy nhất. HV-Q1 nhập hàng thì HV-Q3 cũng thấy tăng tồn kho đó. Kho đang bị dùng chung toàn chuỗi. | **Cực kỳ cao** (Sai lệch hoàn toàn quản trị kho chuỗi). |
| **10** | **Phiếu đã nhận có thể nhận lại lần nữa không?** | Trên cùng máy thì nút bị ẩn; nhưng nếu mở máy khác hoặc làm mới từ mảng JSON cũ, phiếu có thể bị gọi nhận lại nhiều lần, gây tăng khống kho. | **Cực kỳ cao** (Thiếu kiểm tra khóa trạng thái ở máy chủ). |

---

<a name="phan-iv--cac-lo-hong--rui-ro-nghiem-trong"></a>
## PHẦN IV — CÁC LỖ HỔNG & RỦI RO NGHIÊM TRỌNG

### 1. Rủi ro Bất đồng bộ Đa người dùng (Concurrency & Isolation Collapse)
- Hai thủ kho ở 2 máy tính khác nhau cùng lập phiếu nhập cho cùng một nhà cung cấp trong cùng một buổi sáng $\to$ Hai máy không nhìn thấy phiếu của nhau.
- Hai người có thể đặt trùng hàng, hoặc một người nhận hàng nhưng người kia không biết lô hàng đã về kho.

### 2. Rủi ro Mất tính Toàn vẹn Dữ liệu (Loss of Atomicity)
- Giả sử phiếu có 10 nguyên liệu. Đến nguyên liệu thứ 6, mạng bị ngắt (network timeout) hoặc cơ sở dữ liệu bị khóa:
  - 5 nguyên liệu đầu đã được cộng kho và ghi thẻ kho `InventoryMovement`.
  - 5 nguyên liệu sau chưa được xử lý.
  - Phía trình duyệt gặp ngoại lệ $\to$ không chạy đến đoạn cập nhật `isInventoryUpdated = true`.
  - Phiếu vẫn ở trạng thái `APPROVED`. Khi mạng có lại, thủ kho bấm "Xác nhận nhận hàng" một lần nữa $\to$ 5 món đầu bị cộng **lần thứ hai** (double counting), làm số liệu tồn kho sai lệch nghiêm trọng.

### 3. Rủi ro Tồn kho Đa Chi nhánh (Branch Stock Bleeding)
- Hiện tại mô hình dữ liệu chỉ có:
  $$\text{Ingredient.currentStock} = \sum \text{Nhập} - \sum \text{Xuất}$$
  hoàn toàn không có phân vùng theo `branchId`.
- Nếu Chi nhánh Quận 1 nhập 100 kg Thịt Bò Úc, đầu bếp Chi nhánh Quận 3 mở màn hình Bếp/Kho vẫn thấy tồn 100 kg và xuất chế biến $\to$ Làm sai lệch giá thành và tồn kho thực tế của cả 2 cơ sở.

---

<a name="phan-v--mo-hinh-csdl-prisma-hien-co"></a>
## PHẦN V — MÔ HÌNH CSDL PRISMA HIỆN CÓ LIÊN QUAN

Trích xuất từ `server/prisma/schema.prisma` (lines 444–501):
```prisma
model Supplier {
  id            String       @id @default(uuid())
  name          String
  contactPerson String?
  phone         String
  email         String?
  address       String?
  isActive      Boolean      @default(true)
  createdAt     DateTime     @default(now())
  ingredients   Ingredient[]
}

model Ingredient {
  id            String              @id @default(uuid())
  code          String              @unique // ING-001
  name          String
  unit          String              // kg, lít, hộp, chai
  currentStock  Decimal             @default(0)
  minStockAlert Decimal             @default(5)
  costPrice     Decimal             @default(0)
  supplierId    String?
  createdAt     DateTime            @default(now())
  updatedAt     DateTime            @updatedAt

  supplier      Supplier?           @relation(fields: [supplierId], references: [id], onDelete: SetNull)
  recipeItems   RecipeItem[]
  movements     InventoryMovement[]
}

model InventoryMovement {
  id           String                @id @default(uuid())
  ingredientId String
  type         InventoryMovementType // IMPORT, EXPORT_RECIPE, EXPORT_SPOILAGE, ADJUSTMENT
  quantity     Decimal               // Số lượng biến động (+ nhập, - xuất)
  balanceAfter Decimal               // Số lượng tồn sau biến động
  unitPrice    Decimal?              // Đơn giá tại thời điểm nhập
  reason       String?               // Xuất bếp đơn ORD-01, Hỏng vỡ, Nhập hàng định kỳ
  referenceId  String?               // Mã orderId hoặc receiptId
  createdById  String?
  createdAt    DateTime              @default(now())

  ingredient   Ingredient            @relation(fields: [ingredientId], references: [id], onDelete: Cascade)

  @@index([ingredientId, createdAt])
}
```

---

<a name="phan-vi--thiet-ke-schema-de-xuat"></a>
## PHẦN VI — THIẾT KẾ SCHEMA ĐỀ XUẤT (POSTGRESQL / PRISMA)

Tuân thủ nghiêm ngặt chỉ đạo của người dùng:
> *"Không nên vội thêm branchId trực tiếp vào Ingredient. Nếu cùng một loại nguyên liệu, ví dụ thịt bò, được sử dụng ở cả hai chi nhánh thì danh mục nguyên liệu nên có thể dùng chung, còn số lượng tồn nên quản lý riêng. Tôi nghiêng về mô hình BranchInventory(branchId, ingredientId, currentStock, minStockAlert) và InventoryMovement phải ghi nhận chi nhánh tương ứng."*

### 1. Bổ Sung Enum Trạng Thái
```prisma
enum PurchaseOrderStatus {
  DRAFT               // Bản nháp đang lập
  SUBMITTED           // Đã gửi chờ Quản lý duyệt
  APPROVED            // Đã phê duyệt, chờ NCC giao hàng
  PARTIALLY_RECEIVED  // Đã nhận 1 phần, chờ giao đợt tiếp
  COMPLETED           // Đã nhận đủ toàn bộ hàng (hoàn tất)
  CANCELLED           // Đã hủy phiếu
}

enum PurchaseOrderItemStatus {
  PENDING             // Chưa nhận
  PARTIALLY_RECEIVED  // Nhận một phần
  COMPLETED           // Đã nhận đủ
  REJECTED            // Trả lại do hàng hỏng / kém phẩm chất
}
```

### 2. Model `PurchaseOrder` (Phiếu Mua Hàng / Nhập Kho)
```prisma
model PurchaseOrder {
  id                   String              @id @default(uuid())
  poNumber             String              @unique // Mã phiếu: PO-202611-001
  branchId             String              // Chi nhánh nhận hàng
  supplierId           String?             // Nhà cung cấp (nếu có trong danh bạ)
  supplierName         String              // Lưu snapshot tên NCC
  status               PurchaseOrderStatus @default(DRAFT)
  totalEstimatedAmount Decimal             @default(0) // Tổng tiền dự kiến
  totalActualAmount    Decimal             @default(0) // Tổng tiền thực tế đã nhận
  expectedDate         DateTime?           // Ngày dự kiến giao hàng
  notes                String?             // Ghi chú nhập hàng
  
  createdById          String              // Người lập phiếu
  approvedById         String?             // Quản lý duyệt phiếu
  approvedAt           DateTime?
  completedById        String?             // Thủ kho nhận đủ hàng & đóng phiếu
  completedAt          DateTime?
  cancelledById        String?
  cancelledAt          DateTime?
  cancelReason         String?

  idempotencyKey       String?             @unique // Khóa chống lặp giao dịch
  createdAt            DateTime            @default(now())
  updatedAt            DateTime            @updatedAt

  // Quan hệ liên kết
  branch               Branch              @relation(fields: [branchId], references: [id], onDelete: Restrict)
  supplier             Supplier?           @relation(fields: [supplierId], references: [id], onDelete: SetNull)
  createdBy            User                @relation("POCreatedBy", fields: [createdById], references: [id], onDelete: Restrict)
  approvedBy           User?               @relation("POApprovedBy", fields: [approvedById], references: [id], onDelete: SetNull)
  completedBy          User?               @relation("POCompletedBy", fields: [completedById], references: [id], onDelete: SetNull)
  items                PurchaseOrderItem[]
  movements            InventoryMovement[]

  @@index([branchId, status])
  @@index([poNumber])
  @@index([createdAt])
}
```

### 3. Model `PurchaseOrderItem` (Chi Tiết Dòng Hàng)
```prisma
model PurchaseOrderItem {
  id              String                  @id @default(uuid())
  purchaseOrderId String
  ingredientId    String                  // Mã nguyên liệu
  expectedQty     Decimal                 // Số lượng đặt mua dự kiến
  receivedQty     Decimal                 @default(0) // Số lượng lũy kế thực nhận
  unitPrice       Decimal                 // Đơn giá thỏa thuận
  unit            String                  // Đơn vị tính: kg, lít...
  status          PurchaseOrderItemStatus @default(PENDING)
  notes           String?

  purchaseOrder   PurchaseOrder           @relation(fields: [purchaseOrderId], references: [id], onDelete: Cascade)
  ingredient      Ingredient              @relation(fields: [ingredientId], references: [id], onDelete: Restrict)

  @@unique([purchaseOrderId, ingredientId])
  @@index([purchaseOrderId])
}
```

### 4. Model `BranchInventory` (Chuẩn Bị Sẵn Nền Tảng Cho Đợt 3)
```prisma
model BranchInventory {
  id            String     @id @default(uuid())
  branchId      String
  ingredientId  String
  currentStock  Decimal    @default(0) // Tồn kho thực tế tại chi nhánh này
  minStockAlert Decimal    @default(5) // Ngưỡng cảnh báo theo chi nhánh
  updatedAt     DateTime   @updatedAt

  branch        Branch     @relation(fields: [branchId], references: [id], onDelete: Cascade)
  ingredient    Ingredient @relation(fields: [ingredientId], references: [id], onDelete: Restrict)

  @@unique([branchId, ingredientId])
  @@index([branchId, currentStock])
}
```

### 5. Cập Nhật Bảng Thẻ Kho `InventoryMovement`
Bổ sung các trường liên kết phục vụ truy vết:
- `branchId String?` (Liên kết chi nhánh biến động).
- `purchaseOrderId String?` (Liên kết trực tiếp phiếu nhập kho cha).
- Cột `createdById String?` (Liên kết người thực hiện giao dịch kho).

---

<a name="phan-vii--thiet-ke-api-backend-de-xuat"></a>
## PHẦN VII — THIẾT KẾ API BACKEND ĐỀ XUẤT

| Phương thức | Đường dẫn API | Quyền hạn yêu cầu | Mô tả nghiệp vụ |
| :---: | :--- | :--- | :--- |
| `GET` | `/api/inventory/purchase-orders` | `inventory.read` | Lấy danh sách phiếu (tự động lọc theo `branchId` của nhân viên; `SUPER_ADMIN` xem được tất cả). Hỗ trợ tìm kiếm, phân trang và lọc theo trạng thái. |
| `GET` | `/api/inventory/purchase-orders/:id` | `inventory.read` | Lấy chi tiết phiếu, danh sách các mặt hàng, lịch sử các đợt nhận hàng và thẻ kho kèm theo. |
| `POST` | `/api/inventory/purchase-orders` | `inventory.receive` | Lập phiếu mua hàng mới (`DRAFT` hoặc `SUBMITTED`). Tự động sinh `poNumber` duy nhất trên PostgreSQL. |
| `PATCH` | `/api/inventory/purchase-orders/:id/status` | `inventory.adjust` / Manager | Chuyển trạng thái phiếu (`APPROVED`, `CANCELLED`). Kiểm tra quyền hạn Quản lý chi nhánh. |
| `POST` | `/api/inventory/purchase-orders/:id/receive` | `inventory.receive` | **Giao dịch nhận hàng nguyên tử ($transaction).** Hỗ trợ nhận từng phần hoặc nhận đủ, ghi tăng tồn kho, sinh thẻ kho, chống nhận trùng. |
| `POST` | `/api/inventory/purchase-orders/sync-local` | `inventory.receive` | API hỗ trợ đồng bộ các phiếu cũ từ `localStorage` lên máy chủ một lần an toàn (Data Migration Helper). |

---

<a name="phan-viii--thiet-ke-giao-dich-nhan-hang-nguyen-tu"></a>
## PHẦN VIII — THIẾT KẾ QUY TRÌNH GIAO DỊCH NHẬN HÀNG NGUYÊN TỬ ($transaction)

Endpoint: `POST /api/inventory/purchase-orders/:id/receive`

### 1. Payload Đầu Vào
```json
{
  "idempotencyKey": "recv-po-202611-001-batch-1",
  "notes": "Nhận hàng đợt 1 xe nông sản Đà Lạt",
  "items": [
    {
      "ingredientId": "9b1deb4d-3b7d-4bad-9bdd-2b0d7b3dcb6d",
      "receivedQty": 15.0,
      "unitPrice": 45000
    },
    {
      "ingredientId": "a1b2c3d4-e5f6-7890-abcd-ef1234567890",
      "receivedQty": 20.0,
      "unitPrice": 85000
    }
  ]
}
```

### 2. Thuật Toán Xử Lý Nguyên Tử Trong `prisma.$transaction`

```
┌────────────────────────────────────────────────────────────────────────┐
│ BẮT ĐẦU $transaction (Isolation: Read Committed / Serializable)        │
└──────────────────────────────────┬─────────────────────────────────────┘
                                   │
                                   ▼
          Kiểm tra Idempotency Key trên DB (nếu đã xử lý -> trả lại kết quả cũ)
                                   │
                                   ▼
          Khóa độc quyền bản ghi PO: SELECT * FROM "PurchaseOrder" WHERE id = :id FOR UPDATE
                                   │
                                   ▼
          Xác thực trạng thái: Phải là APPROVED hoặc PARTIALLY_RECEIVED
          (Nếu COMPLETED hoặc CANCELLED -> Ném ConflictError / BadRequestError)
                                   │
                                   ▼
          Sắp xếp mảng items theo ingredientId TĂNG DẦN (Triệt tiêu nguy cơ Deadlock)
                                   │
                                   ▼
     ┌─────────────────────────────────────────────────────────────┐
     │ Vòng lặp kiểm tra & xử lý từng dòng nguyên liệu:            │
     │ 1. Khóa hàng tồn kho nguyên liệu FOR UPDATE                 │
     │ 2. Kiểm tra receivedQty >= 0                                │
     │ 3. Kiểm tra (item.receivedQty + receivedQty) <= expectedQty │
     │ 4. Cộng dồn tồn kho: currentStock += receivedQty            │
     │ 5. Ghi bản ghi InventoryMovement (type: IMPORT)             │
     │ 6. Cập nhật dòng PurchaseOrderItem (receivedQty, status)    │
     └─────────────────────────────┬───────────────────────────────┘
                                   │
                                   ▼
          Tính lại tổng tiền thực nhận: totalActualAmount += sum(receivedQty * unitPrice)
                                   │
                                   ▼
          Kiểm tra toàn bộ các dòng của PO:
          - Nếu 100% dòng đã nhận đủ expectedQty -> status = 'COMPLETED', completedAt = now()
          - Nếu còn dòng chưa nhận đủ            -> status = 'PARTIALLY_RECEIVED'
                                   │
                                   ▼
          Ghi nhận AuditLog & Sự kiện Realtime Socket.IO
                                   │
                                   ▼
┌────────────────────────────────────────────────────────────────────────┐
│ COMMIT THÀNH CÔNG (Nếu bất kỳ lỗi nào ở bất kỳ bước nào -> ROLLBACK 100%)│
└────────────────────────────────────────────────────────────────────────┘
```

---

<a name="phan-ix--ma-tran-phan-quyen-rbac"></a>
## PHẦN IX — MA TRẬN PHÂN QUYỀN RBAC THEO VAI TRÒ

| Hành động nghiệp vụ | `INVENTORY_MANAGER` | `MANAGER` | `SUPER_ADMIN` | `CHEF` | Các vai trò khác |
| :--- | :---: | :---: | :---: | :---: | :---: |
| **Xem danh sách PO** | Có (Chi nhánh) | Có (Chi nhánh) | Có (Tất cả) | Chỉ xem tồn kho | Không |
| **Lập phiếu mới (DRAFT/SUBMITTED)** | **CÓ** | **CÓ** | **CÓ** | Không | Không |
| **Duyệt phiếu mua hàng (APPROVED)** | Không (Tránh tự duyệt) | **CÓ** | **CÓ** | Không | Không |
| **Hủy phiếu mua hàng (CANCELLED)** | Chỉ khi DRAFT | **CÓ** | **CÓ** | Không | Không |
| **Nhận hàng & Tăng tồn kho (RECEIVE)**| **CÓ** | **CÓ** | **CÓ** | Không | Không |
| **Đồng bộ dữ liệu từ localStorage** | **CÓ** | **CÓ** | **CÓ** | Không | Không |

---

<a name="phan-x--ke-hoach-migration--tuong-thich-localstorage"></a>
## PHẦN X — KẾ HOẠCH MIGRATION & TƯƠNG THÍCH DỮ LIỆU CŨ TỪ LOCALSTORAGE

Để người dùng không bị mất các phiếu nhập kho đã tạo trước đó trên trình duyệt:

1. **Bước 1: Tạo Migration PostgreSQL:**
   - Tạo migration `add_purchase_order_tables` sinh bảng `PurchaseOrder`, `PurchaseOrderItem` và enum tương ứng.
   - Chạy trên `restaurant_test_db` trước để kiểm thử toàn diện.

2. **Bước 2: Xây Dựng Endpoint Đồng Bộ (`sync-local`):**
   - Viết API `POST /api/inventory/purchase-orders/sync-local` nhận payload là mảng `PurchaseOrderRecord[]` từ client.
   - Backend kiểm tra nếu `poNumber` đã tồn tại trong DB thì bỏ qua (chống ghi đè); nếu chưa có thì nạp an toàn vào DB với trạng thái tương ứng.

3. **Bước 3: Hiển Thị Thông Báo Di Chuyển Dữ Liệu Phía Client:**
   - Trong `InventoryPage.tsx`, khi phát hiện `localStorage.getItem('hv_purchase_orders')` có dữ liệu:
     - Hiển thị thanh thông báo (Banner): *"Phát hiện X phiếu nhập kho lưu tạm trên trình duyệt này. Hệ thống sẽ tự động đồng bộ lên máy chủ cơ sở dữ liệu."*
     - Gọi API đồng bộ, sau khi backend phản hồi thành công $\to$ xóa `localStorage.removeItem('hv_purchase_orders')`.

---

<a name="phan-xi--danh-sach-kiem-thu-bo-sung"></a>
## PHẦN XI — DANH SÁCH KIỂM THỬ BỔ SUNG (TEST PLAN)

Tạo file test mới: `server/tests/purchase_order_lifecycle.test.ts` trên môi trường an toàn `restaurant_test_db`:

1. **Kiểm thử Vòng đời Phiếu:**
   - Tạo phiếu `DRAFT` $\to$ Gửi duyệt `SUBMITTED` $\to$ Quản lý duyệt `APPROVED` $\to$ Nhận hàng `COMPLETED`.
   - Chặn không cho phép nhận hàng nếu phiếu đang ở trạng thái `DRAFT` hoặc `SUBMITTED`.
   - Chặn không cho phép duyệt phiếu đã bị `CANCELLED`.
2. **Kiểm thử Tính Nguyên Tử & Rollback:**
   - Giả lập lỗi ở dòng thứ 2 (ví dụ `ingredientId` không tồn tại hoặc số lượng âm) $\to$ Xác minh toàn bộ giao dịch bị rollback, không có dòng nào được tăng tồn kho.
3. **Kiểm thử Nhận Hàng Một Phần (Partial Delivery):**
   - Đặt 50 kg, nhận đợt 1 được 30 kg $\to$ Phiếu chuyển sang `PARTIALLY_RECEIVED`, tồn kho tăng đúng 30 kg.
   - Nhận đợt 2 nốt 20 kg $\to$ Phiếu tự động chuyển sang `COMPLETED`, tồn kho tăng thêm 20 kg.
4. **Kiểm thử Chống Nhận Hàng Vượt Số Lượng (Over-Delivery Protection):**
   - Đặt 20 kg, cố tình gửi `receivedQty: 25 kg` $\to$ Backend ném lỗi `BadRequestError`, từ chối giao dịch.
5. **Kiểm thử Chống Nhận Trùng (Idempotency):**
   - Gửi 2 request nhận hàng đồng thời với cùng một `idempotencyKey` $\to$ Chỉ 1 giao dịch được thực thi, request thứ hai trả về kết quả đã xử lý mà không tăng tồn kho lần 2.
6. **Kiểm thử Phân Quyền & Chi Nhánh:**
   - Thủ kho Chi nhánh Quận 3 không thể nhận hàng hoặc xem phiếu của Chi nhánh Quận 1.

---

<a name="phan-xii--danh-sach-file-du-kien--rui-ro"></a>
## PHẦN XII — DANH SÁCH FILE DỰ KIẾN THAY ĐỔI & RỦI RO CHƯA THỂ QUYẾT ĐỊNH

### 1. Danh Sách File Dự Kiến Sửa Đổi Khi Triển Khai Đợt 2
- `server/prisma/schema.prisma`: Thêm model `PurchaseOrder`, `PurchaseOrderItem` và enum.
- `server/src/modules/inventory/inventory.routes.ts`: Bổ sung các routes quản lý Purchase Order.
- `server/src/modules/inventory/inventory.controller.ts`: Thêm các controller handlers.
- `server/src/modules/inventory/inventory.service.ts`: Viết các hàm nghiệp vụ, transaction nhận hàng nguyên tử.
- `client/src/services/api.ts`: Bổ sung các hàm gọi API PO (`getPurchaseOrders`, `createPurchaseOrder`, `updatePOStatus`, `receivePurchaseOrder`).
- `client/src/pages/InventoryPage.tsx`: Chuyển đổi từ `localStorage` sang gọi API backend; dọn dẹp cache an toàn.
- `client/src/components/inventory/PurchaseOrdersTab.tsx`: Liên kết dữ liệu thật, hỗ trợ nhận từng phần.
- `client/src/components/inventory/CreatePurchaseOrderModal.tsx`: Gửi request tạo PO lên backend.

### 2. Các Rủi Ro & Điểm Cần Thống Nhất Nghiệp Vụ Trước Khi Code
1. **Xử lý số lượng nhận thừa (Over-delivery):**
   - Trong thực tế ngành F&B, đôi khi nhà cung cấp giao 20.5 kg (do đóng bao tải hoặc cân thực phẩm tươi sống). Cần thống nhất: Cho phép dung sai (ví dụ $\le 5\%$) hay chặn tuyệt đối $100\%$ không được vượt quá số lượng đặt?
   - *Khuyến nghị:* Mặc định chặn tuyệt đối; nếu vượt, hệ thống yêu cầu quản lý điều chỉnh tăng số lượng đặt trên phiếu trước khi nhận.
2. **Giá nhập biến động so với giá đặt:**
   - Khi nhận hàng, giá thực tế trên hóa đơn đỏ có thể lệch so với giá ước tính lúc lập phiếu. Cần cập nhật `unitPrice` thực tế vào thẻ kho và tính lại bình quân gia quyền.
3. **Phạm vi chi nhánh cho Đợt 3:**
   - Trong Đợt 2, phiếu `PurchaseOrder` đã có trường `branchId`. Tuy nhiên do bảng `Ingredient` chưa tách `BranchInventory`, việc tăng kho trong Đợt 2 vẫn sẽ tạm thời cộng vào `Ingredient.currentStock` chung, đồng thời ghi rõ `branchId` vào `InventoryMovement`. Đến Đợt 3 sẽ chính thức tách kho chi tiết sang bảng `BranchInventory`.

---
**Người thực hiện kiểm toán:** Hệ thống Kiểm toán Độc lập Antigravity  
**Trạng thái:** HOÀN TẤT BÁO CÁO KIỂM TOÁN KIẾN TRÚC ĐỢT 2.  
*Đã dừng lại theo đúng quy định. Chưa sửa code, chưa tạo migration. Sẵn sàng chờ người dùng duyệt thiết kế.*

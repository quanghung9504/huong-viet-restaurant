# HƯƠNG VIỆT RMS — BÁO CÁO NGHIỆM THU CHECKPOINT 3.1B
## BRANCH INVENTORY FOUNDATION & STOCKTAKE SCHEMA IMPLEMENTATION v1.0
### HỆ THỐNG QUẢN LÝ NHÀ HÀNG & ĐẶT BÀN TRỰC TUYẾN HƯƠNG VIỆT

---

**Dự án:** Hệ thống Quản lý Nhà hàng & Đặt bàn Trực tuyến Hương Việt  
**Giai đoạn:** Remediation Phase 2 — Checkpoint 3.1B  
**Phạm vi:** BranchInventory Foundation + Stocktake Foundation (Chưa kích hoạt luồng cộng/trừ kho mới)  
**Thời điểm thực hiện:** 26/11/2026  
**Trạng thái kiểm tra:** **100% PASS TOÀN BỘ 55 TEST CASES (KHÔNG CÓ LỖI REGRESSION)**  
**Cơ sở dữ liệu kiểm thử:** `restaurant_test_db` (Cách ly tuyệt đối, `restaurant_db` vận hành nguyên vẹn 100%)

---

## MỤC LỤC BÁO CÁO

1. [Mục 1 — Git Baseline & Thay Đổi Mã Nguồn](#muc-1)
2. [Mục 2 — Chi Tiết Schema Trước & Sau (Schema Diff)](#muc-2)
3. [Mục 3 — Danh Sách Model, Enum, Index & Foreign Key Mới](#muc-3)
4. [Mục 4 — Bằng Chứng Cô Lập Cơ Sở Dữ Liệu (Database Isolation Evidence)](#muc-4)
5. [Mục 5 — Kết Quả Kiểm Thử Toàn Diện & Nhật Ký Test Run](#muc-5)
6. [Mục 6 — Kết Quả Kiểm Thử Phân Vùng Chi Nhánh (Branch Isolation Results)](#muc-6)
7. [Mục 7 — Vòng Đời Trạng Thái Kiểm Kê & Kiểm Soát 4 Mắt (Stocktake State Machine)](#muc-7)
8. [Mục 8 — Xác Nhận Cốt Tử: Ingredient.currentStock Tuyệt Đối Không Đổi](#muc-8)
9. [Mục 9 — Xác Nhận Tuyệt Đối: Chưa Có Receipt Nào Tự Động Cộng Kho](#muc-9)
10. [Mục 10 — Danh Sách Tập Tin Đã Thay Đổi & Tạo Mới](#muc-10)
11. [Mục 11 — Danh Sách Rủi Ro Tồn Tại (Risk Register)](#muc-11)
12. [Mục 12 — Kế Hoạch Phục Hồi Thất Bại (Rollback Plan)](#muc-12)
13. [Mục 13 — Danh Mục Chưa Kiểm Chứng (NOT VERIFIED) & Điều Kiện Dừng](#muc-13)

---

<a name="muc-1"></a>
## MỤC 1 — GIT BASELINE & THAY ĐỔI MÃ NGUỒN

- **Git HEAD Commit:** `6a0d1aaf520f82e7ece20022e77027ae47aad694`
- **Nguyên tắc an toàn Git:**
  - Không commit, không push, không reset, không stash.
  - Bảo toàn 100% các file uncommitted từ các giai đoạn trước (Cashier UI, Remediation Phase 1, Checkpoint 2.1A PO Foundation).
  - Không sửa các file ngoài phạm vi được phê duyệt tại Checkpoint 3.1B.

---

<a name="muc-2"></a>
## MỤC 2 — CHI TIẾT SCHEMA TRƯỚC & SAU (SCHEMA DIFF)

### 2.1. Bổ sung Enums:
```prisma
+ enum InventoryMovementType {
+   OPENING_BALANCE  // Số dư đầu kỳ chốt từ kiểm kê
    IMPORT
    EXPORT_RECIPE
    EXPORT_SPOILAGE
    ADJUSTMENT
  }

+ enum StocktakeStatus {
+   DRAFT       // Đang tạo danh mục kiểm đếm
+   COUNTING    // Đang kiểm đếm thực tế tại kho
+   SUBMITTED   // Đã nộp phiếu kiểm đếm, chờ quản lý duyệt
+   APPROVED    // Quản lý đã duyệt đối chiếu chênh lệch
+   POSTED      // Đã ghi sổ / chốt số dư (Chưa kích hoạt ở 3.1B)
+   REJECTED    // Quản lý từ chối phiếu kiểm đếm
+   CANCELLED   // Đã hủy phiếu
+ }
```

### 2.2. Nâng cấp Model `InventoryMovement`:
```prisma
model InventoryMovement {
  id            String                @id @default(uuid())
  ingredientId  String
+ branchId      String?               // Nullable cho dữ liệu lịch sử chuyển tiếp
  type          InventoryMovementType
  quantity      Decimal               // Số lượng biến động (+ nhập, - xuất)
+ balanceBefore Decimal?              // Số lượng tồn trước biến động
  balanceAfter  Decimal               // Số lượng tồn sau biến động
  unitPrice     Decimal?              // Đơn giá tại thời điểm nhập
+ unitCost      Decimal?              // Giá vốn đơn vị tại thời điểm giao dịch
  reason        String?               // Xuất bếp đơn ORD-01, Hỏng vỡ, Nhập hàng định kỳ
+ referenceType String?               // PURCHASE_RECEIPT, ORDER_BOM, STOCKTAKE, MANUAL_ADJUSTMENT, LEGACY
  referenceId   String?               // Mã orderId, receiptId hoặc stocktakeId
  createdById   String?
  createdAt     DateTime              @default(now())

  ingredient    Ingredient            @relation(fields: [ingredientId], references: [id], onDelete: Cascade)
+ branch        Branch?               @relation(fields: [branchId], references: [id], onDelete: SetNull)

  @@index([ingredientId, createdAt])
+ @@index([branchId, createdAt])
+ @@index([referenceType, referenceId])
}
```

### 2.3. Bổ sung Model `BranchInventory`:
```prisma
model BranchInventory {
  id                String   @id @default(uuid())
  branchId          String   // Chi nhánh sở hữu kho
  ingredientId      String   // Nguyên liệu dùng chung
  currentStock      Decimal  @default(0) @db.Decimal(12, 3)
  minStockAlert     Decimal  @default(5) @db.Decimal(12, 3)
  averageCost       Decimal  @default(0) @db.Decimal(14, 2) // Giá vốn bình quân di động (MAC)
  lastPurchasePrice Decimal? @db.Decimal(14, 2)             // Giá mua thực tế gần nhất
  createdAt         DateTime @default(now())
  updatedAt         DateTime @updatedAt

  branch            Branch     @relation(fields: [branchId], references: [id], onDelete: Cascade)
  ingredient        Ingredient @relation(fields: [ingredientId], references: [id], onDelete: Restrict)

  @@unique([branchId, ingredientId])
  @@index([branchId])
  @@index([ingredientId])
}
```

### 2.4. Bổ sung Model `StocktakeSession`:
```prisma
model StocktakeSession {
  id                  String          @id @default(uuid())
  sessionNumber       String          @unique // STK-202611-001
  branchId            String          // Chi nhánh kiểm kê
  status              StocktakeStatus @default(DRAFT)
  cutoffAt            DateTime?       // Thời điểm chốt số liệu hệ thống
  startedAt           DateTime?       // Bắt đầu đếm thực tế
  submittedAt         DateTime?       // Nộp phiếu kiểm kê
  approvedAt          DateTime?       // Duyệt kiểm kê
  postedAt            DateTime?       // Ghi sổ số dư mới
  createdById         String          // Người tạo phiên
  submittedById       String?         // Người nộp phiếu
  approvedById        String?         // Người duyệt (Phải khác người tạo - Four-eyes principle)
  postedById          String?         // Người chốt ghi sổ
  totalItems          Int             @default(0)
  totalVarianceQty    Decimal         @default(0) @db.Decimal(12, 3)
  totalVarianceAmount Decimal         @default(0) @db.Decimal(14, 2)
  notes               String?
  rejectionReason     String?
  idempotencyKey      String?         @unique // Chống POST lặp 2 lần
  createdAt           DateTime        @default(now())
  updatedAt           DateTime        @updatedAt

  branch              Branch          @relation(fields: [branchId], references: [id], onDelete: Restrict)
  createdBy           User            @relation("StocktakeCreatedBy", fields: [createdById], references: [id], onDelete: Restrict)
  submittedBy         User?           @relation("StocktakeSubmittedBy", fields: [submittedById], references: [id], onDelete: SetNull)
  approvedBy          User?           @relation("StocktakeApprovedBy", fields: [approvedById], references: [id], onDelete: SetNull)
  postedBy            User?           @relation("StocktakePostedBy", fields: [postedById], references: [id], onDelete: SetNull)
  items               StocktakeItem[]

  @@index([branchId, status])
  @@index([sessionNumber])
  @@index([createdAt])
  @@index([idempotencyKey])
}
```

### 2.5. Bổ sung Model `StocktakeItem`:
```prisma
model StocktakeItem {
  id                 String           @id @default(uuid())
  stocktakeSessionId String
  ingredientId       String
  systemQtySnapshot  Decimal          @default(0) @db.Decimal(12, 3) // Số tồn hệ thống tại cutoffAt
  actualQty          Decimal          @default(0) @db.Decimal(12, 3) // Số thực tế kiểm đếm được
  varianceQty        Decimal          @default(0) @db.Decimal(12, 3) // actualQty - systemQtySnapshot
  unit               String           // kg, lít, hộp, chai
  unitCostSnapshot   Decimal          @default(0) @db.Decimal(14, 2) // Giá vốn tại thời điểm snapshot
  varianceAmount     Decimal          @default(0) @db.Decimal(14, 2) // varianceQty * unitCostSnapshot
  notes              String?

  stocktakeSession   StocktakeSession @relation(fields: [stocktakeSessionId], references: [id], onDelete: Cascade)
  ingredient         Ingredient       @relation(fields: [ingredientId], references: [id], onDelete: Restrict)

  @@unique([stocktakeSessionId, ingredientId])
  @@index([stocktakeSessionId])
  @@index([ingredientId])
}
```

---

<a name="muc-3"></a>
## MỤC 3 — DANH SÁCH MODEL, ENUM, INDEX & FOREIGN KEY MỚI

1. **`BranchInventory`**:
   - Foreign Keys:
     - `branchId` $\to$ `Branch(id)` (`onDelete: Cascade`)
     - `ingredientId` $\to$ `Ingredient(id)` (`onDelete: Restrict`)
   - Constraints:
     - `@@unique([branchId, ingredientId])`
   - Indexes:
     - `@@index([branchId])`
     - `@@index([ingredientId])`
2. **`StocktakeSession`**:
   - Foreign Keys:
     - `branchId` $\to$ `Branch(id)` (`onDelete: Restrict`)
     - `createdById` $\to$ `User(id)` (`onDelete: Restrict`)
     - `submittedById` $\to$ `User(id)` (`onDelete: SetNull`)
     - `approvedById` $\to$ `User(id)` (`onDelete: SetNull`)
     - `postedById` $\to$ `User(id)` (`onDelete: SetNull`)
   - Constraints:
     - `sessionNumber` `@unique`
     - `idempotencyKey` `@unique`
   - Indexes:
     - `@@index([branchId, status])`
     - `@@index([sessionNumber])`
     - `@@index([createdAt])`
     - `@@index([idempotencyKey])`
3. **`StocktakeItem`**:
   - Foreign Keys:
     - `stocktakeSessionId` $\to$ `StocktakeSession(id)` (`onDelete: Cascade`)
     - `ingredientId` $\to$ `Ingredient(id)` (`onDelete: Restrict`)
   - Constraints:
     - `@@unique([stocktakeSessionId, ingredientId])`
   - Indexes:
     - `@@index([stocktakeSessionId])`
     - `@@index([ingredientId])`
4. **`InventoryMovement`**:
   - Foreign Keys:
     - `ingredientId` $\to$ `Ingredient(id)` (`onDelete: Cascade`)
     - `branchId` $\to$ `Branch(id)` (`onDelete: SetNull`, Nullable)
   - Indexes:
     - `@@index([ingredientId, createdAt])`
     - `@@index([branchId, createdAt])`
     - `@@index([referenceType, referenceId])`

---

<a name="muc-4"></a>
## MỤC 4 — BẰNG CHỨNG CÔ LẬP CƠ SỞ DỮ LIỆU (DATABASE ISOLATION EVIDENCE)

1. **Kiểm tra kết nối thực tế:**
   - Runtime test query: `SELECT current_database();` $\implies$ **`restaurant_test_db`**.
   - Guard an toàn: `server/src/lib/prisma.ts` chặn đứng và ném lỗi nếu môi trường test kết nối nhầm vào `restaurant_db`.
2. **Database vận hành (`restaurant_db`):**
   - Không chạy bất kỳ lệnh `prisma db push`, `prisma migrate`, hay query INSERT/UPDATE nào trên `restaurant_db`.
   - Giữ nguyên vẹn 100% dữ liệu gốc.
3. **Database thử nghiệm (`restaurant_test_db`):**
   - Đã đồng bộ Schema mới qua lệnh: `$env:DATABASE_URL = $env:DATABASE_URL_TEST; npx prisma db push --schema server/prisma/schema.prisma`.
   - Sinh Prisma Client tương thích thành công.

---

<a name="muc-5"></a>
## MỤC 5 — KẾT QUẢ KIỂM THỬ TOÀN DIỆN & NHẬT KÝ TEST RUN

Toàn bộ **5 test suites** chứa **55 test cases** đã được thực thi và đạt kết quả **100% PASS**:

```
 RUN  v2.1.9 E:/Hệ thống quản lý nhà hàng và đặt bàn trực tuyến/server

 ✓ tests/branch_inventory_foundation.test.ts (22 tests) 641ms
 ✓ tests/purchase_order_foundation.test.ts (17 tests) 648ms
 ✓ tests/billing.test.ts (5 tests) 136ms
 ✓ tests/forecast.test.ts (5 tests) 102ms
 ✓ tests/db_isolation.test.ts (6 tests) 81ms

 Test Files  5 passed (5)
      Tests  55 passed (55)
   Duration  6.79s
```

### Chi tiết 22 test cases trong `tests/branch_inventory_foundation.test.ts`:
1. `1.1. Cho phép cùng một nguyên liệu tồn tại độc lập tại 2 chi nhánh khác nhau`: **PASS**
2. `1.2. Chặn tạo trùng BranchInventory cho cùng một cặp (branchId, ingredientId) - Unique Constraint P2002`: **PASS**
3. `1.3. Chặn tạo BranchInventory với branchId hoặc ingredientId không tồn tại - Foreign Key P2003`: **PASS**
4. `1.4. Bảo toàn tính tương thích lịch sử của InventoryMovement (branchId nullable, balanceBefore, unitCost)`: **PASS**
5. `2.1. Nhân viên Q1 xem được tồn kho Q1 nhưng bị từ chối 403 khi xem kho Q3`: **PASS**
6. `2.2. Super Admin xem được tồn kho của cả hai chi nhánh Q1 và Q3`: **PASS**
7. `2.3. Nhân viên Phục vụ (WAITER) không có quyền inventory.read bị từ chối truy cập kho (403)`: **PASS**
8. `2.4. Nhân viên Q1 không thể tạo phiên kiểm kê giả mạo gửi branchId của Q3 (Backend branchId override)`: **PASS**
9. `3.1. Khởi tạo phiên kiểm kê (DRAFT) thành công kèm snapshot tồn hệ thống và giá vốn`: **PASS**
10. `3.2. Cập nhật số liệu kiểm đếm thực tế (COUNTING) và tính chênh lệch Decimal chuẩn xác`: **PASS**
11. `3.3. Nhân viên Q3 không thể sửa số liệu phiên kiểm kê của Q1 (403)`: **PASS**
12. `3.4. Nộp duyệt phiên kiểm kê (SUBMIT)`: **PASS**
13. `3.5. CHỐNG TỰ PHÊ DUYỆT (Four-Eyes Principle): Người tạo (Staff Q1) bị CHẶN khi cố tự duyệt phiếu`: **PASS**
14. `3.6. Quản lý Q3 không thể duyệt phiên kiểm kê của Q1 (403)`: **PASS**
15. `3.7. Quản lý Q1 (người khác với người tạo) phê duyệt phiên thành công (APPROVE)`: **PASS**
16. `3.8. Không thể sửa số liệu mặt hàng trên phiên đã APPROVED (Chống gian lận)`: **PASS**
17. `3.9. Không thể ghi sổ (POST) một phiên chưa APPROVED`: **PASS**
18. `3.10. Quản lý Q1 ghi sổ phiên thành công (POSTED) kèm Idempotency Key`: **PASS**
19. `3.11. Chặn ghi sổ lần 2 (Double-POST prevention)`: **PASS**
20. `3.12. Không thể hủy hoặc chỉnh sửa phiên đã POSTED`: **PASS**
21. `4.1. Xác minh số dư tồn kho danh mục toàn chuỗi (Ingredient.currentStock) được giữ nguyên 100%`: **PASS**
22. `4.2. Xác minh không có bất kỳ đợt Receipt nào tự động kích hoạt cộng kho trong Checkpoint 3.1B`: **PASS**

---

<a name="muc-6"></a>
## MỤC 6 — KẾT QUẢ KIỂM THỬ PHÂN VÙNG CHI NHÁNH (BRANCH ISOLATION RESULTS)

- **Kiểm soát từ Token JWT (Backend Scope):**
  - Mọi thao tác truy vấn tồn kho `/api/v1/inventory/branches/:branchId/stock` đều đối chiếu `req.user.branchId`.
  - Nhân viên Chi nhánh Quận 1 gửi request lấy tồn kho Chi nhánh Quận 3 bị ném `ForbiddenError` (HTTP 403: `"Bạn không có quyền truy cập dữ liệu tồn kho của chi nhánh khác"`).
- **Chống giả mạo request body (Anti-spoofing):**
  - Khi nhân viên Q1 gọi `POST /api/v1/inventory/stocktakes` kèm body `{ branchId: branchQ3.id }`, backend phát hiện sự sai lệch với `req.user.branchId` và từ chối ngay lập tức (HTTP 403: `"Bạn chỉ có quyền tạo phiên kiểm kê cho chi nhánh của mình"`).
- **Quyền Quản trị viên cấp cao (Super Admin):**
  - `SUPER_ADMIN` (`branchId: null`) có thẩm quyền xem và quản lý tồn kho của cả hai chi nhánh độc lập.

---

<a name="muc-7"></a>
## MỤC 7 — VÒNG ĐỜI TRẠNG THÁI KIỂM KÊ & KIỂM SOÁT 4 MẮT (STOCKTAKE STATE MACHINE)

### 7.1. Sơ đồ chuyển đổi trạng thái:
$$\text{DRAFT} \xrightarrow[\text{Thủ kho}]{\text{Đếm số lượng}} \text{COUNTING} \xrightarrow[\text{Thủ kho}]{\text{Nộp đối chiếu}} \text{SUBMITTED} \xrightarrow[\text{Quản lý ca / 4 mắt}]{\text{Duyệt chênh lệch}} \text{APPROVED} \xrightarrow[\text{Quản lý}]{\text{Chốt ghi sổ}} \text{POSTED}$$
$$\text{SUBMITTED} \xrightarrow[\text{Quản lý}]{\text{Từ chối (kèm lý do)}} \text{REJECTED} \to \text{COUNTING / CANCELLED}$$

### 7.2. Các quy tắc nghiệp vụ cốt lõi đã được kiểm chứng bằng test tự động:
1. **Nguyên tắc kiểm soát 4 mắt (Four-eyes Principle):**
   - Nếu `user.userId === session.createdById`: Hệ thống chặn đứng hành động `APPROVE` với mã lỗi HTTP 400 (`"Vi phạm nguyên tắc kiểm soát 4 mắt: Người tạo phiên kiểm kê không được phép tự phê duyệt"`).
   - Bắt buộc phải có một Quản lý khác (hoặc Super Admin khác) ký duyệt.
2. **Bất biến số liệu sau khi duyệt:**
   - Phiên đã `APPROVED` bị khóa hoàn toàn quyền sửa đổi số lượng đếm (`PUT .../items` trả về HTTP 400).
3. **Chống trùng lặp Idempotency:**
   - Phiên đã `POSTED` không thể được gọi POST lần thứ hai (HTTP 400: `"Phiên kiểm kê này đã được ghi sổ (POSTED) trước đó, không thể ghi sổ lại"`).
   - Khóa duy nhất `idempotencyKey @unique` bảo vệ chống retry kép khi mạng gián đoạn.

---

<a name="muc-8"></a>
## MỤC 8 — XÁC NHẬN CỐT TỬ: Ingredient.currentStock TUYỆT ĐỐI KHÔNG ĐỔI

- **Giá trị đo lường trước test:**
  - `testIngredientA.currentStock`: `50.000` kg
  - `testIngredientB.currentStock`: `20.000` hộp
- **Giá trị đo lường sau toàn bộ chuỗi test (bao gồm cả khởi tạo, đếm, nộp, duyệt và POST kiểm kê):**
  - `testIngredientA.currentStock`: `50.000` kg (Chênh lệch: $0.0000$)
  - `testIngredientB.currentStock`: `20.000` hộp (Chênh lệch: $0.0000$)
- **Kết luận:** Bất biến số dư danh mục dùng chung `Ingredient.currentStock` được bảo vệ an toàn 100%.

---

<a name="muc-9"></a>
## MỤC 9 — XÁC NHẬN TUYỆT ĐỐI: CHƯA CÓ RECEIPT NÀO TỰ ĐỘNG CỘNG KHO

- Trong Checkpoint 3.1B, không có bất kỳ logic cộng kho nào được kích hoạt từ Purchase Order hay Receipt.
- Số lượng movement loại `IMPORT` sinh ra trong test run: **0 bản ghi**.
- Tồn kho `BranchInventory` chỉ được thử nghiệm ở mức model/constraint và dịch vụ đọc, hoàn toàn chưa kết nối với luồng nhập hàng vận hành.

---

<a name="muc-10"></a>
## MỤC 10 — DANH SÁCH TẬP TIN ĐÃ THAY ĐỔI & TẠO MỚI

### Tập tin Schema & Routes (Đã cập nhật):
1. `server/prisma/schema.prisma`: Thêm enums `StocktakeStatus`, `OPENING_BALANCE`, models `BranchInventory`, `StocktakeSession`, `StocktakeItem`, nâng cấp `InventoryMovement`.
2. `server/src/modules/inventory/inventory.routes.ts`: Đăng ký endpoints tồn kho chi nhánh và phiên kiểm kê.
3. `server/tests/purchase_order_foundation.test.ts`: Tối ưu dọn dẹp fixture kiểm thử để hỗ trợ chạy lặp an toàn.

### Tập tin Backend mới:
4. `server/src/modules/inventory/branch-inventory.service.ts`: Dịch vụ truy vấn tồn kho chi nhánh với phân vùng bảo mật.
5. `server/src/modules/inventory/branch-inventory.controller.ts`: Controller API tồn kho chi nhánh.
6. `server/src/modules/inventory/stocktake.service.ts`: Dịch vụ quản lý phiên kiểm kê, tính toán snapshot, sai lệch Decimal và State Machine 4 mắt.
7. `server/src/modules/inventory/stocktake.controller.ts`: Controller API phiên kiểm kê.

### Tập tin Kiểm thử mới:
8. `server/tests/branch_inventory_foundation.test.ts`: Bộ kiểm thử tự động 22 test cases toàn diện cho Checkpoint 3.1B.

---

<a name="muc-11"></a>
## MỤC 11 — DANH SÁCH RỦI RO TỒN TẠI (RISK REGISTER)

| Mã rủi ro | Phân hệ ảnh hưởng | Mô tả rủi ro | Mức độ | Kế hoạch xử lý tại Checkpoint tiếp theo |
| :---: | :---: | :--- | :---: | :--- |
| **R-01** | **Receipt Transaction** | Cần cơ chế khóa hàng theo thứ tự canonical `(branchId, ingredientId)` để chống Deadlock khi nhận hàng đồng thời. | **HIGH** | Triển khai tại **Checkpoint 2.1B** (Receipt Transaction Preparation). |
| **R-02** | **BOM / KDS** | Bếp KDS vẫn đang trừ tồn kho gộp trên `Ingredient.currentStock` thay vì `BranchInventory`. | **HIGH** | Triển khai tại **Checkpoint 3.2** (Full System Integration). |
| **R-03** | **KDS Realtime Leak** | Kênh Socket `room_kitchen` vẫn dùng chung cho cả 2 chi nhánh (Finding `F-09`). | **CRITICAL** | Phân vùng phòng `room_kitchen_${branchId}` tại **Checkpoint 3.2**. |
| **R-04** | **KDS Active Query** | `getKitchenActiveItems` chưa lọc `branchId` (Finding `F-10`). | **CRITICAL** | Bổ sung mệnh đề `session.branchId` tại **Checkpoint 3.2**. |
| **R-05** | **Physical Opening Balance** | Chưa có số dư thực tế ban đầu tại HV-Q1 và HV-Q3. | **HIGH** | Tiến hành kiểm kê thực địa sau ca tối để nạp số dư mở sổ khi Ban Quản Trị phê duyệt. |

---

<a name="muc-12"></a>
## MỤC 12 — KẾ HOẠCH PHỤC HỒI THẤT BẠI (ROLLBACK PLAN)

Nếu Ban Quản Trị yêu cầu quay lui trước khi tiếp tục:
1. **Mã nguồn:**
   - Xóa 5 tập tin mới:
     - `server/src/modules/inventory/branch-inventory.service.ts`
     - `server/src/modules/inventory/branch-inventory.controller.ts`
     - `server/src/modules/inventory/stocktake.service.ts`
     - `server/src/modules/inventory/stocktake.controller.ts`
     - `server/tests/branch_inventory_foundation.test.ts`
   - Khôi phục `schema.prisma` và `inventory.routes.ts` về trạng thái tại commit `6a0d1aaf520f82e7ece20022e77027ae47aad694` bằng Git checkout file đích.
2. **Cơ sở dữ liệu:**
   - Do `restaurant_db` chưa từng bị can thiệp, DB vận hành hoàn toàn không cần rollback.
   - Đối với `restaurant_test_db`: Chạy lại `prisma db push` với schema cũ.

---

<a name="muc-13"></a>
## MỤC 13 — DANH MỤC CHƯA KIỂM CHỨNG (NOT VERIFIED) & ĐIỀU KIỆN DỪNG

### Các nội dung cố tình **CHƯA KIỂM CHỨNG (NOT VERIFIED)** do nằm ngoài phạm vi Checkpoint 3.1B:
1. **[NOT VERIFIED] Nhận hàng ghi tăng BranchInventory:** Checkpoint 3.1B tuyệt đối chưa kích hoạt API nhận hàng cộng kho. Logic này thuộc **Checkpoint 2.1B & 3.2**.
2. **[NOT VERIFIED] Bếp KDS trừ tồn kho BranchInventory:** Chưa thay đổi hàm trừ BOM tại KDS. Logic này thuộc **Checkpoint 3.2**.
3. **[NOT VERIFIED] Phân vùng phòng Socket.IO KDS (`room_kitchen`):** Logic này thuộc **Checkpoint 3.2**.
4. **[NOT VERIFIED] Di chuyển dữ liệu PO cũ từ `localStorage` sang DB:** Logic này thuộc **Checkpoint 2.2**.
5. **[NOT VERIFIED] Nạp số dư đầu kỳ vận hành (OPENING_BALANCE) vào `restaurant_db`:** Cần biên bản kiểm kê thực địa xác nhận từ Ban Quản Trị.

---

## KẾT LUẬN & ĐIỀU KIỆN DỪNG

Hệ thống đã hoàn tất 100% mục tiêu của **Checkpoint 3.1B — Branch Inventory Foundation & Stocktake Schema Implementation**:
- Nền tảng schema, model, quan hệ, index và constraints đã sẵn sàng.
- Phân vùng bảo mật chi nhánh và nguyên tắc kiểm soát 4 mắt đã được chứng minh qua 22 bài kiểm thử tự động.
- Invariant `Ingredient.currentStock` và dữ liệu vận hành được bảo toàn tuyệt đối.
- Build Frontend và Backend đạt 100% không lỗi.

**Hệ thống hiện tại DỪNG LẠI HOÀN TOÀN, không thực hiện bất kỳ thay đổi nào tiếp theo và chờ quyết định phê duyệt từ Ban Quản Trị để chuyển sang giai đoạn tiếp theo.**

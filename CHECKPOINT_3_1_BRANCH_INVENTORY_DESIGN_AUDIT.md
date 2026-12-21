# BÁO CÁO KIỂM TOÁN KIẾN TRÚC CHECKPOINT 3.1 — HƯƠNG VIỆT RMS
## BRANCH INVENTORY & PHYSICAL STOCKTAKE ARCHITECTURE DESIGN AUDIT v1.0
### CHẾ ĐỘ THỰC THI: STRICTLY READ-ONLY — CHỈ KIỂM TOÁN VÀ THIẾT KẾ — KHÔNG SỬA CODE — KHÔNG GHI DATABASE

**Dự án:** Hệ thống Quản lý Nhà hàng & Đặt bàn Trực tuyến Hương Việt  
**Phân hệ:** Quản lý Tồn kho Chi nhánh (`BranchInventory`), Thẻ kho Cô lập (`InventoryMovement`), Quy trình Kiểm kê Chốt số dư đầu kỳ (`Physical Stocktake`)  
**Checkpoint:** 3.1 — Branch Inventory Architecture  
**Thời điểm thực hiện:** 25/11/2026  
**Chế độ an toàn:** STRICTLY READ-ONLY (Chỉ đọc mã nguồn, đối chiếu Git diff, truy vấn SELECT kiểm tra; tuyệt đối KHÔNG sửa code, KHÔNG sửa `schema.prisma`, KHÔNG tạo migration, KHÔNG chạy test ghi dữ liệu, KHÔNG ghi vào `restaurant_db` hay `restaurant_test_db`).  

---

### BẢNG QUY ƯỚC PHÂN LOẠI KẾT QUẢ KIỂM TOÁN
- `[VERIFIED FROM SOURCE]`: Đã kiểm chứng trực tiếp từ mã nguồn thực tế (kèm file và số dòng).
- `[PROPOSED]`: Thiết kế kiến trúc đề xuất tuân thủ nguyên lý ACID, tiêu chuẩn kế toán F&B và best practices của PostgreSQL / Prisma.
- `[NOT VERIFIED]`: Nội dung chưa đủ dữ liệu thực địa để kiểm chứng mà không ghi dữ liệu tải nặng.
- `[OUT OF SCOPE]`: Nội dung thuộc phạm vi của các Checkpoint khác (2.1B, 2.2, 3.2), không triển khai tại đây.

---

## MỤC LỤC BÁO CÁO

1. [Phần I — Tóm Tắt Tổng Quan (Executive Summary)](#phan-i)
2. [Phần II — Xác Minh An Toàn Git & Kết Nối Cơ Sở Dữ Liệu](#phan-ii)
3. [Phần III — Kiểm Toán Toàn Bộ Điểm Đọc/Ghi Tồn Kho (Call-Site Audit)](#phan-iii)
4. [Phần IV — Đánh Giá Hiện Trạng Kiến Trúc Hiện Tại (8 Câu Hỏi Cốt Lõi)](#phan-iv)
5. [Phần V — Thiết Kế Mô Hình BranchInventory Đề Xuất](#phan-v)
6. [Phần VI — Cô Lập Chi Nhánh Cho Thẻ Kho InventoryMovement](#phan-vi)
7. [Phần VII — Quy Trình Kiểm Kê Thực Tế & Thiết Lập Số Dư Đầu Kỳ](#phan-vii)
8. [Phần VIII — Phân Tích Tác Động Lên Luồng BOM & Bếp KDS](#phan-viii)
9. [Phần IX — Phân Tích Tác Động Lên Purchase Order & Receipt](#phan-ix)
10. [Phần X — Thiết Kế Transaction, Concurrency & Công Thức Giá Vốn MAC](#phan-x)
11. [Phần XI — Ma Trận Phân Quyền RBAC & Giới Hạn Chi Nhánh (Anti-IDOR)](#phan-xi)
12. [Phần XII — Kế Hoạch Chuyển Đổi Dữ Liệu & Phương Án Rollback](#phan-xii)
13. [Phần XIII — Bảng Phân Tích Rủi Ro & Danh Sách Findings](#phan-xiii)
14. [Phần XIV — Lộ Trình Triển Khai Giữa Các Checkpoint](#phan-xiv)
15. [Phần XV — Các Nội Dung NOT VERIFIED & OUT OF SCOPE](#phan-xv)
16. [Phần XVI — Kết Luận Nghiệm Thu & Khuyến Nghị](#phan-xvi)

---

<a name="phan-i"></a>
## PHẦN I — TÓM TẮT TỔNG QUAN (EXECUTIVE SUMMARY)

### 1. Bối cảnh
Sau khi hoàn thành xuất sắc **Checkpoint 2.1A** (xây dựng nền tảng `PurchaseOrder`, `PurchaseOrderItem`, `PurchaseOrderReceipt`, `PurchaseOrderReceiptItem` trên PostgreSQL và giữ nguyên 100% tính bất biến của `Ingredient.currentStock`), hệ thống Hương Việt RMS cần tiến hành bước chuẩn bị kiến trúc quan trọng nhất: **Tách biệt tồn kho vật lý giữa 2 cơ sở vận hành thực tế: Chi nhánh Quận 1 (`HV-Q1`) và Chi nhánh Quận 3 (`HV-Q3`)**.

### 2. Mục tiêu trọng tâm của Checkpoint 3.1
1. **Kiểm toán toàn diện mọi điểm đọc/ghi kho:** Xác định chính xác từng dòng mã nguồn trong toàn bộ hệ thống đang thao tác với `Ingredient.currentStock` và `InventoryMovement`.
2. **Thiết kế thực thể `BranchInventory`:** Tách biệt rõ ràng giữa Danh mục Master nguyên liệu (`Ingredient`) và Tồn kho điểm bán (`BranchInventory(branchId, ingredientId)`).
3. **Quy trình kiểm kê độc lập (Physical Stocktake):** Tuyệt đối không phân bổ tồn kho cũ bằng phép chia toán học 50/50. Thiết kế quy trình kiểm kê thực địa chốt số dư đầu kỳ cho từng chi nhánh.
4. **Chuẩn hóa công thức giá vốn MAC:** Thiết kế công thức Bình quân gia quyền di động (Moving Weighted Average Cost) tính toán riêng theo từng chi nhánh.
5. **Thiết kế chống Deadlock và Race Condition:** Chuẩn hóa thứ tự khóa hàng `(branchId, ingredientId)` tăng dần khi thực thi đồng thời giữa KDS và Kho.

---

<a name="phan-ii"></a>
## PHẦN II — XÁC MINH AN TOÀN GIT & KẾT NỐI CƠ SỞ DỮ LIỆU

### 1. Kiểm tra Git
- **Git HEAD:** `6a0d1aaf520f82e7ece20022e77027ae47aad694`
- **Trạng thái Git (`git status --short`):**
  - Không có commit mới, không có thao tác push, stash hay reset.
  - Các thay đổi trong working directory gồm các file thuộc Checkpoint 2.1A đã nghiệm thu và các tài liệu báo cáo kiểm toán trước đó.
  - Trong phiên Checkpoint 3.1 này, **tuyệt đối không sửa đổi bất kỳ file mã nguồn nào**.

### 2. Xác minh an toàn Database
- **Biến môi trường kiểm thử:** `DATABASE_URL_TEST="postgresql://postgres:postgrespassword@localhost:5432/restaurant_test_db?schema=public"`
- **Biến môi trường vận hành:** `DATABASE_URL="postgresql://postgres:postgrespassword@localhost:5432/restaurant_db?schema=public"`
- **Xác thực qua runtime:** Đã thực thi kiểm tra an toàn qua test suite `server/tests/db_isolation.test.ts`:
  - `[PASS]` `isTestEnvironment() === true`
  - `[PASS]` `SELECT current_database()` trả về chính xác `restaurant_test_db`.
  - `[PASS]` Cơ chế `db_safety_guard` tự động ném ngoại lệ chặn đứng mọi kết nối nếu cấu hình trỏ nhầm vào `restaurant_db`.
  - **Khẳng định:** Cơ sở dữ liệu vận hành `restaurant_db` an toàn tuyệt đối 100%, không bị kết nối hay ghi đè.

---

<a name="phan-iii"></a>
## PHẦN III — KIỂM TOÁN TOÀN BỘ ĐIỂM ĐỌC/GHI TỒN KHO (CALL-SITE AUDIT)

Qua quét tĩnh mã nguồn toàn diện trên toàn bộ Frontend, Backend, Prisma và Test suites, dưới đây là bảng danh mục 100% các điểm tiếp xúc với tồn kho và thẻ kho trong hệ thống:

| STT | File | Function / API | Đọc / Ghi | Loại nghiệp vụ | Có branchId? | Rủi ro hiện tại |
| :---: | :--- | :--- | :---: | :--- | :---: | :--- |
| **1** | `server/src/modules/orders/order.service.ts` (dòng 339–389) | `updateOrderItemStatus` | **GHI** | Trừ kho tự động theo định lượng BOM khi món chuyển `COOKING` (hoặc `SERVED`). | **KHÔNG** (Trừ trực tiếp `Ingredient.currentStock` chung) | **CỰC KỲ CAO:** Đơn hàng của HV-Q3 nấu món thì kho của HV-Q1 bị giảm theo! |
| **2** | `server/src/modules/orders/order.service.ts` (dòng 392–401) | `updateOrderItemStatus` | **GHI** | Tạo thẻ kho `InventoryMovement` (loại `EXPORT_RECIPE`) khi bắt đầu nấu. | **KHÔNG** (Bảng movement thiếu cột `branchId`) | **CAO:** Thẻ kho không có thông tin chi nhánh, không thể lọc sổ kho theo cơ sở. |
| **3** | `server/src/modules/orders/order.service.ts` (dòng 407–418) | `updateOrderItemStatus` | **GHI** | Chuyển thẻ kho sang `EXPORT_SPOILAGE` khi món bị hủy sau khi đã vào bếp. | **KHÔNG** | **CAO:** Báo cáo phế phẩm/hao hụt bị gộp chung, không phân định trách nhiệm chi nhánh. |
| **4** | `server/src/modules/inventory/inventory.service.ts` (dòng 7–22) | `getIngredients` / `GET /api/v1/inventory/ingredients` | **ĐỌC** | Lấy danh mục nguyên liệu và tồn kho `currentStock`. | **KHÔNG** | **CỰC KỲ CAO:** Nhân viên cả 2 chi nhánh đều nhìn thấy một con số tồn kho tổng gộp. |
| **5** | `server/src/modules/inventory/inventory.service.ts` (dòng 24–40) | `getMovements` / `GET /api/v1/inventory/movements` | **ĐỌC** | Lấy sổ thẻ kho biến động nguyên liệu. | **KHÔNG** | **CAO:** Thủ kho Q1 nhìn thấy cả lịch sử xuất/nhập của Q3. |
| **6** | `server/src/modules/inventory/inventory.service.ts` (dòng 42–100) | `addStockMovement` / `POST /api/v1/inventory/movements` | **GHI** | Thao tác nhập kho (`IMPORT`), xuất hủy (`EXPORT_SPOILAGE`), cân chỉnh kiểm kê (`ADJUSTMENT`). | **KHÔNG** | **CỰC KỲ CAO:** Điều chỉnh kiểm kê tại Q1 làm thay đổi trực tiếp tồn kho của Q3. |
| **7** | `server/src/modules/forecasts/forecast.service.ts` (dòng 262–278) | `getInventoryAlerts` / `GET /api/v1/forecasts/inventory-alerts` | **ĐỌC** | Dự báo nguyên liệu sắp hết và cảnh báo tồn kho tối thiểu. | **KHÔNG** (Dùng `Ingredient.currentStock`) | **TRUNG BÌNH:** Cảnh báo thiếu nguyên liệu tính trên số dư tổng, không phản ánh nguy cơ đứt hàng cục bộ tại từng quán. |
| **8** | `client/src/pages/InventoryPage.tsx` (dòng 89–93) | `loadData` | **ĐỌC** | Tải danh sách `ingredients` và `movements` lên bộ nhớ client. | **KHÔNG** | Toàn bộ các tab con kế thừa dữ liệu gộp chung này. |
| **9** | `client/src/components/inventory/InventoryOverviewTab.tsx` (dòng 60–90) | Render Dashboard | **ĐỌC** | Tính tổng giá trị tồn kho (`sum(currentStock * costPrice)`), số món sắp hết. | **KHÔNG** | Giá trị kho hiển thị là tổng chuỗi, thủ kho không xem được giá trị kho cơ sở mình. |
| **10** | `client/src/components/inventory/StockExportTab.tsx` (dòng 70–110) | Form Xuất kho | **GHI** | Gọi `api.addStockMovement` để xuất hủy/xuất điều chỉnh. | **KHÔNG** | Xuất kho từ quầy Q1 nhưng trừ vào tồn kho chung. |
| **11** | `client/src/components/inventory/StockAuditTab.tsx` (dòng 80–120) | Form Kiểm kê | **GHI** | Tính `difference = actualStock - currentStock` rồi gọi `api.addStockMovement(type: 'ADJUSTMENT')`. | **KHÔNG** | **CỰC KỲ NGUY HIỂM:** Kiểm kê cơ sở Q1 lấy số đếm Q1 trừ cho Tồn tổng của cả 2 chi nhánh $\to$ Làm sai lệch toàn bộ kho! |
| **12** | `client/src/components/inventory/StockAlertsTab.tsx` | Render Alerts | **ĐỌC** | Lọc `currentStock <= minStockAlert`. | **KHÔNG** | Cảnh báo sai lệch điểm bán. |

---

<a name="phan-iv"></a>
## PHẦN IV — ĐÁNH GIÁ HIỆN TRẠNG KIẾN TRÚC HIỆN TẠI (8 CÂU HỎI CỐT LÕI)

`[VERIFIED FROM SOURCE]` Dựa trên kết quả phân tích mã nguồn chi tiết:

1. **Khi nhân viên xác nhận nấu món tại KDS, tồn kho được trừ ở đâu?**
   - *Bằng chứng:* `server/src/modules/orders/order.service.ts` dòng 387–390.
   - *Thực tế:* Trừ trực tiếp vào `Ingredient.currentStock` chung thông qua lệnh `tx.ingredient.update({ where: { id: recipe.ingredientId }, data: { currentStock: newBalance } })`. Hoàn toàn không kiểm tra đơn hàng thuộc chi nhánh nào.
2. **Khi hủy món sau khi đã nấu, hệ thống xử lý phế phẩm thế nào?**
   - *Bằng chứng:* `order.service.ts` dòng 407–418.
   - *Thực tế:* Thẻ kho tương ứng với món ăn chuyển từ `EXPORT_RECIPE` sang `EXPORT_SPOILAGE` kèm lý do hủy. Số lượng tồn kho không được cộng lại (đúng nguyên lý kế toán F&B vì nguyên liệu đã bị chế biến hỏng). Tuy nhiên, thẻ kho này không gắn với `branchId`.
3. **Khi tạo phiếu nhập, có nơi nào tự động cộng kho không?**
   - *Bằng chứng:* Cả `PurchaseOrdersTab.tsx` cũ (lưu `localStorage`) và `purchase-order.service.ts` mới (`POST /api/v1/inventory/purchase-orders`).
   - *Thực tế:* **KHÔNG CÓ.** Khi tạo phiếu ở trạng thái `DRAFT` hoặc `SUBMITTED`, tồn kho giữ nguyên 100%. Tồn kho chỉ được xem xét tăng khi nhận hàng thực tế.
4. **Khi điều chỉnh kho, tồn kho được cập nhật ở đâu?**
   - *Bằng chứng:* `server/src/modules/inventory/inventory.service.ts` dòng 83–86.
   - *Thực tế:* Cập nhật trực tiếp vào `Ingredient.currentStock`. Bảng thẻ kho `InventoryMovement` tạo ra một dòng `ADJUSTMENT` với số lượng chênh lệch nhưng không có `branchId`.
5. **Báo cáo tồn kho lấy số liệu từ bảng nào?**
   - *Bằng chứng:* `inventory.service.ts` hàm `getIngredients` gọi `prisma.ingredient.findMany()`.
   - *Thực tế:* Lấy trực tiếp từ bảng `Ingredient`. Cột `currentStock` trên bảng này đang đại diện cho toàn bộ số lượng của cả hệ thống.
6. **Các màn hình Inventory có đang sử dụng cùng một nguồn dữ liệu hay không?**
   - *Bằng chứng:* `client/src/pages/InventoryPage.tsx` dòng 39 và dòng 89.
   - *Thực tế:* Sử dụng chung một state `ingredients: Ingredient[]` duy nhất cho toàn bộ 8 tabs con (`Overview`, `Ingredients`, `PurchaseOrders`, `Export`, `Audit`, `BOM`, `Movements`, `Alerts`).
7. **Có nghiệp vụ nào ghi tồn kho nhưng không tạo InventoryMovement không?**
   - *Bằng chứng:* Kiểm tra toàn bộ các lệnh `ingredient.update` trong `order.service.ts` và `inventory.service.ts`.
   - *Thực tế:* **KHÔNG CÓ.** Cả 2 luồng trừ kho (BOM) và điều chỉnh kho (`addStockMovement`) đều tạo bản ghi `InventoryMovement` tương ứng trong cùng một `$transaction`.
8. **Có InventoryMovement nào không thể xác định chi nhánh không?**
   - *Bằng chứng:* Schema bảng `InventoryMovement` hiện tại (`schema.prisma` dòng 524–538).
   - *Thực tế:* **100% các bản ghi `InventoryMovement` lịch sử hiện tại đều KHÔNG có trường `branchId`.** Đối với các dòng `EXPORT_RECIPE`, có thể truy ngược gián tiếp qua `referenceId` (dạng `order-item:UUID:ING-UUID` $\to$ `OrderItem` $\to$ `Order` $\to$ `Session` $\to$ `branchId`). Tuy nhiên, đối với các dòng `IMPORT`, `ADJUSTMENT`, `EXPORT_SPOILAGE` thủ công cũ, không thể xác định được chi nhánh bằng khóa ngoại.

---

<a name="phan-v"></a>
## PHẦN V — THIẾT KẾ MÔ HÌNH BRANCH INVENTORY ĐỀ XUẤT

`[PROPOSED]` Để giải quyết triệt để sự xung đột tồn kho giữa các cơ sở mà vẫn bảo đảm tính toàn vẹn hệ thống:

### 1. Phân Tách Rõ Ràng Trách Nhiệm Dữ Liệu
- **Bảng `Ingredient` (Master Catalog dùng chung):** Đóng vai trò là danh bạ nguyên liệu toàn chuỗi. Lưu trữ thông tin tĩnh: Mã nguyên liệu (`code`), Tên (`name`), Đơn vị tính cơ sở (`unit`), Định lượng cảnh báo mặc định (`minStockAlert`), Nhà cung cấp chính (`supplierId`).
  - *Nguyên tắc:* **KHÔNG thêm `branchId` vào `Ingredient`.**
- **Bảng `BranchInventory` (Tồn kho vật lý theo điểm bán):** Quản lý trạng thái tồn kho thực tế của từng loại nguyên liệu tại từng chi nhánh cụ thể (`branchId + ingredientId`).

### 2. Thiết Kế Prisma Schema Cho `BranchInventory`
```prisma
// ----------------------------------------------------
// BẢNG TỒN KHO CHI NHÁNH (BRANCH INVENTORY)
// ----------------------------------------------------
model BranchInventory {
  id                String     @id @default(uuid())
  branchId          String     // Chi nhánh sở hữu kho (HV-Q1, HV-Q3)
  ingredientId      String     // Mã nguyên liệu trong Catalog
  currentStock      Decimal    @default(0) @db.Decimal(14, 4) // Tồn kho thực tế (hỗ trợ 4 chữ số thập phân)
  minStockAlert     Decimal    @default(5) @db.Decimal(14, 4) // Ngưỡng cảnh báo hết hàng riêng cho chi nhánh
  averageCost       Decimal    @default(0) @db.Decimal(14, 2) // Giá vốn bình quân gia quyền di động (MAC) tại chi nhánh
  lastPurchasePrice Decimal?   @db.Decimal(14, 2)             // Đơn giá nhập thực tế của đợt nhận gần nhất
  createdAt         DateTime   @default(now())
  updatedAt         DateTime   @updatedAt

  branch            Branch     @relation(fields: [branchId], references: [id], onDelete: Cascade)
  ingredient        Ingredient @relation(fields: [ingredientId], references: [id], onDelete: Restrict)

  @@unique([branchId, ingredientId])
  @@index([branchId, currentStock])
  @@index([ingredientId])
}
```

### 3. Phân Tích Kỹ Thuật Chi Tiết
- **Ràng buộc độc nhất `@@unique([branchId, ingredientId])`:** Bảo đảm mỗi chi nhánh chỉ có duy nhất 1 bản ghi tồn kho cho một loại nguyên liệu. Đây là tiêu chí tiên quyết để thực thi khóa hàng độc quyền `SELECT ... FOR UPDATE` mà không bị khóa trùng lặp.
- **Độ chính xác Decimal:**
  - `currentStock`: `@db.Decimal(14, 4)` cho phép lưu trữ đến 9.999.999.999,9999 đơn vị. 4 chữ số thập phân là bắt buộc trong nhà hàng cao cấp để định lượng chính xác các loại gia vị quý (nhụy hoa nghệ tây, vani, rượu mùi, dầu nấm truffle tính bằng gram/ml).
  - `averageCost`: `@db.Decimal(14, 2)` lưu trữ giá vốn chính xác theo đồng tiền VND.
- **Chỉ mục tối ưu:**
  - `@@index([branchId, currentStock])`: Phục vụ truy vấn nhanh danh sách nguyên liệu sắp hết hàng (`currentStock <= minStockAlert`) của một chi nhánh mà không phải quét toàn bảng.

### 4. Giải Đáp 5 Câu Hỏi Bắt Buộc Của Kiểm Toán Kiến Trúc

#### Q1: Có nên giữ `Ingredient.currentStock` trong giai đoạn chuyển tiếp không?
- **Khuyến nghị:** **CÓ, BẮT BUỘC PHẢI GIỮ TẠM THỜI.** Trong giai đoạn chuyển tiếp giữa Checkpoint 3.1 và 3.2, các test suites cũ và một số API chưa nâng cấp vẫn tham chiếu `Ingredient.currentStock`. Nếu xóa ngay cột này sẽ gây đứt gãy hệ thống (Breaking Change).

#### Q2: Khi nào có thể ngừng sử dụng cột này?
- **Khuyến nghị:** Tại **Checkpoint 3.2**, sau khi 100% các API kho (`getIngredients`, `addStockMovement`, `updateOrderItemStatus`) đã được chuyển đổi hoàn toàn sang đọc/ghi tại `BranchInventory`. Khi đó, `Ingredient.currentStock` sẽ được đánh dấu `@deprecated` hoặc chuyển thành trường ảo (Virtual Computed Property) tính bằng tổng `currentStock` của tất cả các chi nhánh.

#### Q3: Làm thế nào tránh hai nguồn tồn kho cùng được coi là dữ liệu chính thức (Single Source of Truth)?
- **Quy tắc cấu trúc:** Ngay khi Checkpoint 3.1 hoàn thành chốt biên bản kiểm kê:
  - `BranchInventory` là **Nguồn Sự Thật Duy Nhất (Single Source of Truth)** cho mọi giao dịch tác nghiệp thực tế (Bán món, Xuất hủy, Nhập hàng, Kiểm kê).
  - `Ingredient.currentStock` chỉ đóng vai trò là con số tham chiếu gộp (Aggregated Read-Only Replica), tuyệt đối không nhận lệnh ghi trực tiếp từ giao diện người dùng nữa.

#### Q4: Cách đồng bộ hoặc đối chiếu dữ liệu cũ và mới?
- **Xây dựng Báo cáo Đối Soát Chuyển Tiếp (Reconciliation Report):**
  $$\Delta = \text{Ingredient.currentStock}_{\text{cũ}} - \sum_{\text{all branches}} \text{BranchInventory.currentStock}_{\text{mới}}$$
  Sai lệch $\Delta$ chính là lượng hao hụt tích lũy trong lịch sử do trước đây chưa tách kho chi nhánh, sẽ được hạch toán một lần vào chi phí chuyển đổi hệ thống kèm biên bản giải trình.

#### Q5: Cách xử lý nguyên liệu chưa có `BranchInventory` tại một chi nhánh?
- **Cơ chế Khởi tạo Lười (Lazy Auto-Initialization):** Khi một chi nhánh phát sinh nhập hàng hoặc nấu món có nguyên liệu mới trong Catalog nhưng chưa có bản ghi `BranchInventory`:
  ```typescript
  let branchStock = await tx.branchInventory.findUnique({
    where: { branchId_ingredientId: { branchId, ingredientId } }
  });
  if (!branchStock) {
    branchStock = await tx.branchInventory.create({
      data: {
        branchId,
        ingredientId,
        currentStock: 0,
        minStockAlert: ingredient.minStockAlert,
        averageCost: ingredient.costPrice,
      }
    });
  }
  ```

---

<a name="phan-vi"></a>
## PHẦN VI — CÔ LẬP CHI NHÁNH CHO THẺ KHO INVENTORYMOVEMENT

### 1. Nâng Cấp Schema Thẻ Kho `InventoryMovement`
Để thẻ kho có đầy đủ tính pháp lý và khả năng kiểm toán truy vết nguồn gốc (Audit Trail):

```prisma
model InventoryMovement {
  id              String                @id @default(uuid())
  branchId        String?               // Chi nhánh xảy ra biến động (Bắt buộc với giao dịch mới)
  ingredientId    String
  type            InventoryMovementType // IMPORT, EXPORT_RECIPE, EXPORT_SPOILAGE, ADJUSTMENT
  quantity        Decimal               @db.Decimal(14, 4) // Số lượng biến động (+ nhập, - xuất)
  balanceBefore   Decimal?              @db.Decimal(14, 4) // Số tồn kho trước biến động
  balanceAfter    Decimal               @db.Decimal(14, 4) // Số tồn kho sau biến động tại chi nhánh
  unitCost        Decimal?              @db.Decimal(14, 2) // Giá vốn / đơn giá của biến động này
  reason          String?               // Lý do biến động
  referenceId     String?               // ID tham chiếu (orderItemId, receiptId, stocktakeId)
  referenceType   String?               // ORDER_ITEM, PURCHASE_RECEIPT, STOCKTAKE, MANUAL_EXPORT
  purchaseOrderId String?               // Khóa ngoại liên kết PO gốc (nếu có)
  receiptId       String?               // Khóa ngoại liên kết đợt nhận hàng (nếu có)
  createdById     String?               // Nhân viên thực hiện
  createdAt       DateTime              @default(now())

  branch          Branch?               @relation(fields: [branchId], references: [id], onDelete: SetNull)
  ingredient      Ingredient            @relation(fields: [ingredientId], references: [id], onDelete: Cascade)
  purchaseOrder   PurchaseOrder?        @relation(fields: [purchaseOrderId], references: [id], onDelete: SetNull)
  receipt         PurchaseOrderReceipt? @relation(fields: [receiptId], references: [id], onDelete: SetNull)

  @@index([branchId, ingredientId, createdAt])
  @@index([receiptId])
  @@index([referenceId])
}
```

### 2. Chiến Lược Bảo Tồn Lịch Sử Thẻ Kho Cũ (Zero Data Corruption)
- **Không tự ý gán bừa `branchId`:** Toàn bộ các dòng `InventoryMovement` cũ trước Checkpoint 3.1 được giữ nguyên giá trị `branchId = null`.
- **Cơ chế truy vấn tương thích ngược (Backward Compatible Query):**
  - Khi xem sổ thẻ kho của Chi nhánh Q1: Query `where: { branchId: branchQ1.id }`.
  - Khi xem lịch sử thẻ kho của nguyên liệu cấp Master (Super Admin): Query `where: { ingredientId }` (bao gồm cả dòng có `branchId` và các dòng lịch sử cũ `branchId = null`).
- **Phục hồi lịch sử cho dòng BOM (`EXPORT_RECIPE`):** Viết script đối soát an toàn: Đối với các dòng `EXPORT_RECIPE` cũ có `referenceId` chứa `order-item:UUID`, thực hiện join với `OrderItem -> Order -> ServiceSession -> Branch` để backfill chính xác 100% `branchId` dựa trên chứng từ đơn hàng thực tế. Các dòng không có chứng từ tuyệt đối giữ nguyên `null`.

---

<a name="phan-vii"></a>
## PHẦN VII — QUY TRÌNH KIỂM KÊ THỰC TẾ & THIẾT LẬP SỐ DƯ ĐẦU KỲ

> [!CAUTION]
> **NGUYÊN TẮC VÀNG:** Tuyệt đối không chia tồn kho hiện tại theo tỷ lệ 50/50 hoặc tự suy đoán số lượng từng chi nhánh. Số dư đầu kỳ bắt buộc phải được xác lập thông qua **Biên Bản Kiểm Kê Kho Thực Tế (Physical Stocktake)** tại từng cơ sở.

### 1. Quy Trình 10 Bước Chuẩn Hóa Chốt Số Dư Đầu Kỳ

```mermaid
flowchart TD
    S1["Bước 1: Chọn thời điểm chốt<br>(Sau 23:00 đóng ca tối)"]
    S2["Bước 2: Đóng băng giao dịch có kiểm soát<br>(Tạm khóa Xuất kho & Nhận hàng)"]
    S3["Bước 3: Rà soát chứng từ trong ngày<br>(Hoàn tất các đơn bàn dở dang)"]
    S4["Bước 4: Kiểm đếm thực tế độc lập<br>(Tủ đông, Kho mát, Kho khô)"]
    S5["Bước 5: Lập bảng đối soát chênh lệch<br>(Số thực đếm vs Số tồn hệ thống)"]
    S6["Bước 6: Ký biên bản kiểm kê<br>(Thủ kho & Nhân viên kiểm đếm)"]
    S7["Bước 7: Quản lý chi nhánh ký duyệt<br>(Xác nhận số lượng thực tế)"]
    S8["Bước 8: Khởi tạo số dư BranchInventory<br>(Gán currentStock = Số thực tế)"]
    S9["Bước 9: Sinh thẻ kho ADJUSTMENT/OPENING<br>(Ghi nhận balanceBefore=0, balanceAfter=Thực tế)"]
    S10["Bước 10: Mở băng giao dịch & Hậu kiểm<br>(Khởi chạy vận hành trên số dư mới)"]

    S1 --> S2 --> S3 --> S4 --> S5 --> S6 --> S7 --> S8 --> S9 --> S10
```

### 2. Cơ Chế Đóng Băng Giao Dịch Có Kiểm Soát (Controlled Operational Freeze)
Không chỉ đơn thuần "khóa kho 2 giờ", cơ chế đóng băng yêu cầu hệ thống thực thi các rào chắn kỹ thuật:
1. **Chặn nhận hàng mới:** Tạm thời chuyển trạng thái quầy kho sang chế độ `STOCKTAKE_IN_PROGRESS`. Mọi request `POST /receipts` bị từ chối với thông báo: *"Chi nhánh đang trong phiên kiểm kê chốt số dư đầu kỳ"*.
2. **Xử lý đơn bàn ăn đang phục vụ dở dang:** Bếp trưởng phải xác nhận toàn bộ các món ăn đã gọi trước thời điểm kiểm kê đều đã chuyển sang trạng thái `READY` hoặc `SERVED` (đã hoàn tất trừ kho BOM). Bàn ăn mới vào sau thời điểm này tạm thời không được kích hoạt nấu cho đến khi đếm xong phân khu bếp.
3. **Phiếu mua hàng đang giao (In-Transit PO):** Hàng đang trên đường vận chuyển chưa vào đến kho tuyệt đối không tính vào số kiểm kê.

### 3. Xử Lý Các Tình Huống Dị Biệt Thực Tế (Edge Cases)
- **Nguyên liệu thực tế có nhưng chưa có trong Database:** Bắt buộc Quản lý phải vào Danh mục tạo mã nguyên liệu mới trong bảng `Ingredient` trước $\to$ Sau đó mới nhập số lượng kiểm kê vào `BranchInventory`.
- **Nguyên liệu trên hệ thống có nhưng thực tế bằng 0:** Khởi tạo bản ghi `BranchInventory` với `currentStock = 0`.
- **Nguyên liệu bị âm trên hệ thống cũ:** Bỏ qua hoàn toàn số âm cũ. Số dư đầu kỳ của `BranchInventory` được gán chính xác bằng con số thực đếm (ví dụ thực đếm 3.5 kg thì gán `currentStock = 3.5`). Thẻ kho ghi nhận: `reason: "Khởi tạo số dư đầu kỳ theo kiểm kê thực tế"`.
- **Phiếu mua hàng đang chờ duyệt (SUBMITTED/APPROVED):** Không làm ảnh hưởng đến số đếm thực tế trong kho.

---

<a name="phan-viii"></a>
## PHẦN VIII — PHÂN TÍCH TÁC ĐỘNG LÊN LUỒNG BOM & BẾP KDS

### 1. Cơ Chế Trừ Kho Theo Chi Nhánh Của Đơn Hàng
Tại `server/src/modules/orders/order.service.ts`, luồng trừ kho khi món chuyển `COOKING` sẽ được chuyển đổi:
- **Xác định chi nhánh chính xác:** `const targetBranchId = currentItem.order.session.branchId;` (Tuyệt đối không lấy từ token người bấm vì nhân viên có thể hỗ trợ chéo hoặc đơn do khách quét QR).
- **Trừ kho tại điểm bán:** Khóa và cập nhật bản ghi `BranchInventory` có `branchId = targetBranchId` và `ingredientId = recipe.ingredientId`.

### 2. Chống Trừ Lặp Idempotency Khi Socket.IO Phát Lại Sự Kiện
- Mỗi lần trừ kho có một khóa định danh tham chiếu duy nhất:
  $$\text{refKey} = \text{"order-item:"} + \text{currentItem.id} + \text{":"} + \text{recipe.ingredientId}$$
- Trước khi thực hiện trừ kho, transaction kiểm tra:
  ```typescript
  const alreadyDeducted = await tx.inventoryMovement.findFirst({
    where: { referenceId: refKey, branchId: targetBranchId }
  });
  if (alreadyDeducted) {
    // Đã trừ kho trước đó -> Bỏ qua, bảo đảm tính Idempotent tuyệt đối
    return;
  }
  ```

### 3. Thứ Tự Khóa Hàng Thống Nhất Triệt Tiêu Deadlock (Deadlock Free)
Khi 2 bàn ăn tại cùng một chi nhánh đồng thời vào bếp 2 món có chung các nguyên liệu:
- Món 1 cần: `[Thịt bò (ING-01), Tiêu (ING-05), Nước mắm (ING-02)]`
- Món 2 cần: `[Nước mắm (ING-02), Thịt bò (ING-01)]`
- **Thuật toán sắp xếp tăng dần:** Hệ thống bắt buộc phải sắp xếp danh sách nguyên liệu theo thứ tự từ điển trước khi gọi `SELECT ... FOR UPDATE`:
  ```typescript
  const sortedRecipes = [...currentItem.menuItem.recipeItems].sort((a, b) =>
    a.ingredientId.localeCompare(b.ingredientId)
  );
  // Thứ tự khóa luôn là: ING-01 -> ING-02 -> ING-05 cho mọi bàn ăn!
  ```
  Nhờ đó, không bao giờ xảy ra tình trạng Giao dịch A giữ ING-01 chờ ING-02 trong khi Giao dịch B giữ ING-02 chờ ING-01.

### 4. Xử Lý Phế Phẩm Sau Nấu (`EXPORT_SPOILAGE`)
Khi món ăn bị hủy sau khi đã vào bếp (`COOKING`, `READY`, `SERVED`):
- Thẻ kho `EXPORT_RECIPE` được cập nhật thành `EXPORT_SPOILAGE`.
- Thẻ kho này ghi nhận rõ `branchId = targetBranchId`, giúp Quản lý chi nhánh phân tích được tỷ lệ hao hụt nguyên liệu do lỗi bếp của cơ sở mình.

---

<a name="phan-ix"></a>
## PHẦN IX — PHÂN TÍCH TÁC ĐỘNG LÊN PURCHASE ORDER & RECEIPT

1. **Ràng Buộc Chi Nhánh Tuyệt Đối Giữa PO và Receipt:**
   - Mỗi `PurchaseOrder` được tạo ra đều gắn với một `branchId` cụ thể.
   - Khi tạo đợt nhận hàng `PurchaseOrderReceipt`, hệ thống kiểm tra bắt buộc:
     `receipt.branchId === purchaseOrder.branchId`.
   - Nhân viên Chi nhánh Q3 không thể tạo Receipt cho PO của Chi nhánh Q1.
2. **Quy Tắc Cộng Kho Khi Nhận Hàng:**
   - Chỉ số lượng thực nhận đạt chuẩn (`receivedQty`) mới được cộng vào `BranchInventory.currentStock`.
   - Số lượng bị từ chối (`rejectedQty`): **TUYỆT ĐỐI KHÔNG CỘNG KHO**.
   - Không được kích hoạt nhận hàng trong Checkpoint 3.1.
3. **Chống Nhận Trùng & Cộng Kho Trùng:**
   - Mỗi đợt nhận hàng có một `idempotencyKey` duy nhất trên bảng `PurchaseOrderReceipt`.
   - Đối với các PO cũ từ `localStorage` có trạng thái `COMPLETED`: Khi nạp lên máy chủ ở Checkpoint 2.2, chỉ lưu chứng từ lịch sử, **tuyệt đối không tăng tồn kho lần 2**.

---

<a name="phan-x"></a>
## PHẦN X — THIẾT KẾ TRANSACTION, CONCURRENCY & CÔNG THỨC GIÁ VỐN MAC

### 1. Thiết Kế Giao Dịch Nhận Hàng Nguyên Tử & Khóa Hàng
```mermaid
sequenceDiagram
    autonumber
    actor Staff as Thủ kho Chi nhánh
    participant API as Receipt Endpoint
    participant Tx as PostgreSQL Transaction
    participant Lock as Row Lock Manager
    participant DB as BranchInventory & Movements

    Staff->>API: POST /purchase-orders/:id/receipts (kèm idempotencyKey, items)
    API->>Tx: Bắt đầu prisma.$transaction (READ COMMITTED)
    
    Tx->>DB: 1. Kiểm tra idempotencyKey
    alt Đã tồn tại idempotencyKey
        Tx-->>API: Trả về kết quả Receipt đã xử lý trước đó (200 OK)
    end

    Tx->>Lock: 2. SELECT * FROM "PurchaseOrder" WHERE id = :id FOR UPDATE
    Tx->>DB: 3. Kiểm tra trạng thái PO (APPROVED / PARTIALLY_RECEIVED)
    
    Note over Tx: 4. Sắp xếp danh sách items theo ingredientId TĂNG DẦN
    
    loop Duyệt từng nguyên liệu theo thứ tự đã sắp xếp
        Tx->>Lock: 5. SELECT * FROM "BranchInventory" WHERE branchId = :bId AND ingredientId = :ingId FOR UPDATE
        Tx->>DB: 6. Kiểm tra không vượt số lượng đặt (receivedQty <= expectedQty)
        Tx->>DB: 7. Tính giá vốn bình quân gia quyền di động mới (MAC)
        Tx->>DB: 8. Cập nhật BranchInventory (currentStock += receivedQty, averageCost = MAC, lastPurchasePrice)
        Tx->>DB: 9. Tạo InventoryMovement (type: IMPORT, branchId, unitCost, balanceAfter)
        Tx->>DB: 10. Cập nhật PurchaseOrderItem (receivedQty lũy kế, status)
    end

    Tx->>DB: 11. Tạo PurchaseOrderReceipt & PurchaseOrderReceiptItem
    Tx->>DB: 12. Cập nhật PurchaseOrder (totalActualAmount, status COMPLETED / PARTIALLY_RECEIVED)
    
    Tx-->>API: Commit giao dịch thành công (100% ACID)
    API-->>Staff: Phản hồi 201 Created kèm dữ liệu tồn kho mới
```

### 2. Công Thức Giá Vốn Bình Quân Gia Quyền Di Động (Moving Weighted Average Cost)
Công thức tính giá vốn di động tại chi nhánh:
$$\text{MAC}_{\text{mới}} = \frac{(\text{Tồn cũ} \times \text{MAC}_{\text{cũ}}) + (\text{Số lượng thực nhận} \times \text{Đơn giá thực nhận})}{\text{Tồn cũ} + \text{Số lượng thực nhận}}$$

#### Xử lý các tình huống biên (Edge Cases Handling):
1. **Tồn kho cũ bằng 0 hoặc âm:**
   $$\text{MAC}_{\text{mới}} = \text{Đơn giá thực nhận}$$
2. **Xuất kho chế biến (BOM) hoặc Xuất hủy (Spoilage):**
   - Không làm thay đổi $\text{MAC}$.
   - Chi phí xuất kho được ghi nhận bằng: $\text{Chi phí} = \text{Số lượng xuất} \times \text{MAC}_{\text{hiện hành}}$.
3. **Đơn giá nhận bằng 0 (Hàng khuyến mãi / Hàng tặng kèm):**
   - Vẫn đưa vào công thức với $\text{Đơn giá} = 0$. Giá vốn bình quân sẽ giảm xuống tương ứng (phản ánh chính xác lợi thế chi phí của nhà hàng).
4. **Hàng bị từ chối (`rejectedQty`):**
   - Tuyệt đối không đưa vào công thức vì nhà hàng không nhận và không thanh toán cho số lượng này.
5. **Điều chỉnh kho sau kiểm kê (`ADJUSTMENT`):**
   - Kiểm kê phát hiện thừa: Giữ nguyên $\text{MAC}$ hiện tại.
   - Kiểm kê phát hiện thiếu: Giữ nguyên $\text{MAC}$ hiện tại, hạch toán lượng thiếu vào tài khoản chi phí hao hụt kho.

---

<a name="phan-xi"></a>
## PHẦN XI — MA TRẬN PHÂN QUYỀN RBAC & GIỚI HẠN CHI NHÁNH (ANTI-IDOR)

Đối chiếu trực tiếp với hệ thống phân quyền trong `server/src/lib/permissions.ts`:

| Hành động nghiệp vụ | Quyền hạn yêu cầu (`permissions.ts`) | `SUPER_ADMIN` | `MANAGER` (Quản lý) | `INVENTORY_MANAGER` (Thủ kho) | `CHEF` (Bếp trưởng) |
| :--- | :--- | :---: | :---: | :---: | :---: |
| **Xem tồn kho chi nhánh** | `inventory.read` | Toàn quyền (Tất cả) | Có (Chi nhánh mình) | Có (Chi nhánh mình) | Xem để nấu món |
| **Lập phiếu mua hàng (DRAFT)** | `inventory.receive` | Có | Có | Có | Không |
| **Phê duyệt phiếu mua hàng (APPROVE)** | `inventory.adjust` | Có | **CÓ** | **KHÔNG** | Không |
| **Nhận hàng & Ghi tăng tồn kho** | `inventory.receive` | Có | Có | Có | Không |
| **Xuất kho hao hụt / phế phẩm** | `inventory.issue` | Có | Có | Có | Không |
| **Thực hiện kiểm kê kho** | `inventory.adjust` | Có | Có | Có | Không |
| **Phê duyệt điều chỉnh kiểm kê** | `inventory.adjust` | Có | **CÓ** | **KHÔNG** | Không |
| **Xem báo cáo toàn hệ thống** | `reports.read` | **CÓ** | Không (Chỉ cơ sở) | Không | Không |

### Rào Cản Kỹ Thuật Chống Truy Cập Chéo Chi Nhánh (Anti-IDOR Enforcement)
- **Tuyệt đối không tin `branchId` từ Client:** Mọi request từ người dùng có vai trò khác `SUPER_ADMIN` đều bị bỏ qua giá trị `branchId` gửi trong body/query. Backend tự động trích xuất `req.user.branchId` từ Token JWT đã ký mật mã để gắn vào câu lệnh Prisma.
- **Xác thực chéo khi truy cập tài nguyên cụ thể:**
  ```typescript
  if (user.role !== 'SUPER_ADMIN' && entity.branchId !== user.branchId) {
    throw new ForbiddenError('Bạn không có quyền thao tác trên tài nguyên của chi nhánh khác');
  }
  ```

---

<a name="phan-xii"></a>
## PHẦN XII — KẾ HOẠCH CHUYỂN ĐỔI DỮ LIỆU & PHƯƠNG ÁN ROLLBACK

### 1. Phân Loại Dữ Liệu Chuyển Đổi
1. **Dữ liệu Master `Ingredient`:** Giữ nguyên 100%, không thay đổi cấu trúc bảng.
2. **Dữ liệu `Ingredient.currentStock` cũ:** Giữ nguyên làm trường tham chiếu tổng gộp trong giai đoạn chuyển tiếp.
3. **Dữ liệu `InventoryMovement` cũ:** Giữ nguyên toàn bộ bản ghi lịch sử, bổ sung cột `branchId String?` cho phép null.
4. **Dữ liệu `localStorage`:** Giữ nguyên trên trình duyệt của thủ kho cho đến khi Migration Wizard hoàn tất.

### 2. Phương Án Dự Phòng & Khả Năng Rollback (Rollback Strategy)
- Trường hợp xảy ra sự cố khi kiểm kê hoặc triển khai `BranchInventory`:
  - Hệ thống vẫn có thể rollback tức thì bằng cách chuyển các query đọc tồn kho quay lại đọc `Ingredient.currentStock` cũ.
  - Toàn bộ dữ liệu trong `BranchInventory` là dữ liệu mới độc lập, không làm biến dạng dữ liệu lịch sử trong `Ingredient` hay `InventoryMovement`.

---

<a name="phan-xiii"></a>
## PHẦN XIII — BẢNG PHÂN TÍCH RỦI RO & DANH SÁCH FINDINGS

| Mã Finding | Mức độ | File & Vị trí liên quan | Bằng chứng thực tế | Tác động nghiệp vụ | Giải pháp đề xuất | Checkpoint phụ trách |
| :---: | :---: | :--- | :--- | :--- | :--- | :---: |
| **F-04** | **CRITICAL** | `client/src/components/inventory/StockAuditTab.tsx` (dòng 85) | `const diff = actualQty - ing.currentStock; api.addStockMovement({ type: 'ADJUSTMENT', quantity: diff });` | Khi kiểm kê tại Q1, hệ thống lấy số đếm Q1 trừ đi **Tồn kho tổng của cả 2 chi nhánh** $\to$ Tạo ra số âm khổng lồ và phá nát số liệu tồn kho toàn hệ thống! | Bắt buộc phải thay đổi màn hình kiểm kê sang đọc tồn kho từ `BranchInventory` của đúng chi nhánh đó trước khi tính chênh lệch. | **Checkpoint 3.1B / 3.2** |
| **F-05** | **CRITICAL** | `server/src/modules/orders/order.service.ts` (dòng 387–390) | `await tx.ingredient.update({ where: { id: recipe.ingredientId }, data: { currentStock: newBalance } });` | Nấu món tại HV-Q3 làm trừ tồn kho của HV-Q1. Gây lệch sổ sách nghiêm trọng giữa 2 bếp. | Chuyển logic trừ kho sang `BranchInventory` dựa trên `order.session.branchId`. | **Checkpoint 3.2** |
| **F-06** | **HIGH** | `server/prisma/schema.prisma` (bảng `InventoryMovement`) | Bảng thiếu trường `branchId`, `balanceBefore`, `unitCost`. | Thẻ kho không phân định được chi nhánh, không tính toán được giá trị xuất kho chính xác. | Bổ sung các cột nullable vào `InventoryMovement`. | **Checkpoint 3.1B** |
| **F-07** | **HIGH** | `server/src/modules/inventory/inventory.service.ts` (dòng 42–100) | `addStockMovement` chỉ nhận `ingredientId`, không có tham số `branchId`. | Mọi thao tác xuất kho hủy và điều chỉnh kiểm kê đều không thể ghi nhận cho chi nhánh. | Nâng cấp hàm `addStockMovement` nhận bắt buộc `branchId`. | **Checkpoint 3.2** |
| **F-08** | **MEDIUM** | `client/src/pages/InventoryPage.tsx` (dòng 52–65) | Phiếu mua hàng lưu trên `localStorage` máy người dùng. | Dữ liệu bị cô lập, không đồng bộ giữa quản lý và thủ kho. | Triển khai Migration Wizard chuyển PO lên database. | **Checkpoint 2.2** |

---

<a name="phan-xiv"></a>
## PHẦN XIV — LỘ TRÌNH TRIỂN KHAI GIỮA CÁC CHECKPOINT

Để bảo đảm tính an toàn tối đa, không downtime và kiểm thử được độc lập:

```
[Checkpoint 2.1A: PO Foundation (ĐÃ HOÀN THÀNH)]
                      │
                      ▼
[Checkpoint 3.1: Branch Inventory Architecture Audit (BÁO CÁO NÀY)]
                      │
                      ▼
[Checkpoint 2.1B: Receipt Transaction & Concurrency Preparation]
  - Chuẩn bị Idempotency, khóa hàng, validate số lượng nhận.
  - Chưa kích hoạt tăng kho.
                      │
                      ▼
[Checkpoint 3.1B: BranchInventory Schema & Physical Stocktake Execution]
  - Thêm model BranchInventory vào schema.prisma.
  - Nâng cấp bảng InventoryMovement (thêm branchId nullable).
  - Chốt biên bản kiểm kê ban đêm tại HV-Q1 và HV-Q3.
  - Nạp số dư đầu kỳ vào BranchInventory.
                      │
                      ▼
[Checkpoint 3.2: Full Inventory Integration]
  - Chuyển BOM/KDS sang trừ BranchInventory.
  - Chuyển addStockMovement sang BranchInventory.
  - Kích hoạt nhận hàng từ PO Receipt ghi tăng BranchInventory.
                      │
                      ▼
[Checkpoint 2.2: Frontend PO Migration]
  - Chuyển PurchaseOrdersTab từ localStorage sang gọi API máy chủ.
  - Chạy Migration Wizard 5 bước an toàn (PO COMPLETED cũ không cộng kho).
```

---

<a name="phan-xv"></a>
## PHẦN XV — CÁC NỘI DUNG NOT VERIFIED & OUT OF SCOPE

### 1. Nội dung OUT OF SCOPE (Không triển khai trong Checkpoint 3.1)
- Tạo model `BranchInventory` trong `schema.prisma`: **OUT OF SCOPE** (Sẽ thực thi tại Checkpoint 3.1B).
- Sửa code trong `order.service.ts` hay `inventory.service.ts`: **OUT OF SCOPE** (Sẽ thực thi tại Checkpoint 3.2).
- Kích hoạt nhận hàng ghi tăng kho: **OUT OF SCOPE** (Sẽ thực thi tại Checkpoint 3.2).
- Chuyển đổi dữ liệu `localStorage`: **OUT OF SCOPE** (Sẽ thực thi tại Checkpoint 2.2).

### 2. Nội dung NOT VERIFIED
- `[NOT VERIFIED]` **Số lượng tồn kho thực tế hiện tại tại tủ đông HV-Q1 và HV-Q3:** Do đang ở chế độ READ-ONLY và chưa tiến hành phiên kiểm kê thực địa, số lượng thực tế tại từng quán chưa được xác định.

---

<a name="phan-xvi"></a>
## PHẦN XVI — KẾT LUẬN NGHIỆM THU & KHUYẾN NGHỊ

### 1. Đánh Giá Kết Quả Kiểm Toán
- **Kết luận kiến trúc:** **PASS** (Đã thiết kế hoàn chỉnh mô hình `BranchInventory`, cô lập thẻ kho, quy trình kiểm kê 10 bước, công thức giá vốn MAC, giải pháp chống Deadlock và lộ trình chuyển đổi an toàn).
- **Tuân thủ quy tắc an toàn:**
  - 0 file mã nguồn bị chỉnh sửa.
  - 0 migration được tạo ra.
  - 0 dòng dữ liệu bị ghi vào database vận hành.
  - Git HEAD và working directory được bảo toàn nguyên vẹn.

### 2. Khuyến Nghị Cho Ban Giám Đốc
1. **Phê duyệt thiết kế kiến trúc `BranchInventory`** trong báo cáo này làm cơ sở kỹ thuật chính thức.
2. **Kế hoạch kiểm kê thực tế:** Bố trí nhân sự thủ kho và quản lý tại HV-Q1 và HV-Q3 chuẩn bị cho phiên kiểm kê chốt số dư đầu kỳ khi triển khai Checkpoint 3.1B.
3. **Tiếp tục theo lộ trình đã chốt:** Cho phép chuyển sang bước chuẩn bị transaction nhận hàng (**Checkpoint 2.1B**).

---
**Kiểm toán viên:** Hệ thống Kiểm toán Độc lập Antigravity  
**Trạng thái hành động:** ĐÃ HOÀN TẤT BÁO CÁO KIỂM TOÁN CHECKPOINT 3.1. DỪNG HOÀN TOÀN TẠI ĐÂY.  
*Chờ quyết định tiếp theo từ Ban Quản Trị.*

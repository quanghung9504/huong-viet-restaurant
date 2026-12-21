# BÁO CÁO KHẢO SÁT & KIỂM TOÁN READ-ONLY — MODULE INVENTORY (QUẢN LÝ KHO & NGUYÊN LIỆU) v1.0

**Dự án:** Hệ thống Quản lý Nhà hàng & Đặt bàn Trực tuyến Hương Việt  
**Module:** Quản lý kho, nguyên liệu, định lượng món ăn (BOM) & thẻ kho  
**Route:** `/inventory`  
**Vai trò chính:** `INVENTORY_MANAGER` (Quản lý kho)  
**Thời điểm khảo sát:** 25/11/2026  
**Trạng thái:** READ-ONLY SURVEY COMPLETED (Chưa chỉnh sửa code)

---

## 1. TỔNG QUAN HIỆN TRẠNG ROUTE & COMPONENT

### 1.1. Cấu trúc Component hiện tại
* **File chính:** [client/src/pages/InventoryPage.tsx](file:///e:/H%E1%BB%87%20th%E1%BB%91ng%20qu%E1%BA%A3n%20l%C3%BD%20nh%C3%A0%20h%C3%A0ng%20v%C3%A0%20%C4%91%E1%BA%B7t%20b%C3%A0n%20tr%E1%BB%B1c%20tuy%E1%BA%BFn/client/src/pages/InventoryPage.tsx) (277 dòng mã).
* **Component con:** Chưa có component con nào (toàn bộ mã dồn vào một file đơn).
* **Thư mục liên quan:** `client/src/components/inventory/` hiện chưa được tạo.
* **Định tuyến:** Được khai báo trong [client/src/App.tsx](file:///e:/H%E1%BB%87%20th%E1%BB%91ng%20qu%E1%BA%A3n%20l%C3%BD%20nh%C3%A0%20h%C3%A0ng%20v%C3%A0%20%C4%91%E1%BA%B7t%20b%C3%A0n%20tr%E1%BB%B1c%20tuy%E1%BA%BFn/client/src/App.tsx) tại route `/inventory`, bọc bởi `ProtectedRoute` với các vai trò được phép theo [client/src/config/navigationConfig.ts](file:///e:/H%E1%BB%87%20th%E1%BB%91ng%20qu%E1%BA%A3n%20l%C3%BD%20nh%C3%A0%20h%C3%A0ng%20v%C3%A0%20%C4%91%E1%BA%B7t%20b%C3%A0n%20tr%E1%BB%B1c%20tuy%E1%BA%BFn/client/src/config/navigationConfig.ts#L442):
  `['SUPER_ADMIN', 'MANAGER', 'ADMIN', 'RESTAURANT_MANAGER', 'INVENTORY_MANAGER', 'INVENTORY_STAFF']`.

---

## 2. KHẢO SÁT API VÀ PHÂN QUYỀN RBAC

### 2.1. API Backend hiện có

| Endpoint | Method | Quyền yêu cầu (RBAC) | Chức năng nghiệp vụ |
| :--- | :--- | :--- | :--- |
| `/api/v1/inventory/ingredients` | `GET` | `inventory.read` | Lấy danh sách toàn bộ nguyên liệu tồn kho kèm thông tin nhà cung cấp (`Supplier`). |
| `/api/v1/inventory/movements` | `GET` | `inventory.read` | Lấy lịch sử biến động thẻ kho (hỗ trợ lọc theo `?ingredientId=...`). |
| `/api/v1/inventory/movements` | `POST` | `inventory.receive`, `inventory.issue`, `inventory.adjust` | Tạo biến động kho nguyên tử (`IMPORT`, `EXPORT_RECIPE`, `EXPORT_SPOILAGE`, `ADJUSTMENT`) có khóa dòng `FOR UPDATE`. |
| `/api/v1/menu/items/:id/recipes` | `GET` | `menu.read` / `inventory.read` | Lấy công thức định lượng (BOM) của một món ăn cụ thể. |
| `/api/v1/menu/items/:id/recipes` | `POST` | `menu.manage` / `inventory.manage` | Cập nhật / gán định lượng nguyên liệu cho món ăn. |
| `/api/v1/menu/items/:id/recipes/:ingId`| `DELETE` | `menu.manage` | Xóa một nguyên liệu khỏi công thức món ăn. |
| `/api/v1/menu` | `GET` | `menu.read` | Lấy danh mục món ăn thực tế từ cơ sở dữ liệu. |
| `/api/v1/branches` | `GET` | `branches.read` | Lấy danh sách chi nhánh nhà hàng. |
| `/api/v1/forecasts/ingredients` | `GET` | `forecasts.read` | Lấy dự báo nhu cầu tiêu thụ nguyên liệu theo mô hình chuỗi thời gian. |

### 2.2. Quyền hạn của vai trò `INVENTORY_MANAGER`
Trong [server/src/lib/permissions.ts:164](file:///e:/H%E1%BB%87%20th%E1%BB%91ng%20qu%E1%BA%A3n%20l%C3%BD%20nh%C3%A0%20h%C3%A0ng%20v%C3%A0%20%C4%91%E1%BA%B7t%20b%C3%A0n%20tr%E1%BB%B1c%20tuy%E1%BA%BFn/server/src/lib/permissions.ts#L164), `INVENTORY_MANAGER` được cấp:
* `branches.read`: Xem chi nhánh
* `inventory.read`: Xem kho và thẻ kho
* `inventory.receive`: Thực hiện nhập kho
* `inventory.issue`: Thực hiện xuất kho
* `inventory.adjust`: Thực hiện cân chỉnh tồn sau kiểm kê
* `forecasts.read`: Xem dự báo nhu cầu
* `profile.read_own`, `profile.update_own`: Quản lý thông tin cá nhân

---

## 3. KHẢO SÁT PRISMA MODELS VÀ QUAN HỆ DỮ LIỆU

### 3.1. Các bảng dữ liệu trong PostgreSQL
1. **`Ingredient` (Nguyên liệu kho):**
   * Trường: `id`, `code` (Unique), `name`, `unit`, `currentStock` (Decimal), `minStockAlert` (Decimal), `costPrice` (Decimal), `supplierId`, `createdAt`, `updatedAt`.
   * Quan hệ:
     * `supplier`: Liên kết `Supplier?` (N-1)
     * `recipeItems`: Liên kết `RecipeItem[]` (1-N)
     * `movements`: Liên kết `InventoryMovement[]` (1-N)
   * Hiện trạng dữ liệu thực tế: **376 nguyên liệu** trong cơ sở dữ liệu.

2. **`InventoryMovement` (Thẻ kho biến động):**
   * Trường: `id`, `ingredientId`, `type` (`InventoryMovementType`), `quantity` (Decimal), `balanceAfter` (Decimal), `unitPrice` (Decimal?), `reason` (String?), `referenceId` (String?), `createdById` (String?), `createdAt`.
   * Enum `InventoryMovementType`:
     * `IMPORT`: Nhập hàng vào kho (số lượng dương $+Q$).
     * `EXPORT_RECIPE`: Xuất kho phục vụ món ăn theo định lượng (số lượng âm $-Q$).
     * `EXPORT_SPOILAGE`: Xuất hủy hàng hư hỏng / hết hạn / hủy món sau chế biến (số lượng âm $-Q$).
     * `ADJUSTMENT`: Cân chỉnh sau khi kiểm kê kho (số lượng $+/-$).
   * Hiện trạng dữ liệu thực tế: **720 bản ghi thẻ kho** trong cơ sở dữ liệu.

3. **`RecipeItem` (Định lượng món ăn — BOM):**
   * Trường: `id`, `menuItemId`, `ingredientId`, `quantityNeeded` (Decimal cho 1 suất món).
   * Khóa duy nhất: `@@unique([menuItemId, ingredientId])`.
   * Quan hệ: Liên kết giữa `MenuItem` và `Ingredient`.
   * Hiện trạng dữ liệu thực tế: **224 công thức định lượng** trong cơ sở dữ liệu.

4. **`Supplier` (Nhà cung cấp):**
   * Trường: `id`, `name`, `contactPerson`, `phone`, `email`, `address`, `isActive`, `createdAt`.
   * Quan hệ: `ingredients`: `Ingredient[]` (1-N).
   * Hiện trạng dữ liệu thực tế: **1 nhà cung cấp** mẫu (`sup-dalat-001` - Nông Sản Xanh Dalat Farm).

---

## 4. QUY TRÌNH NGHIỆP VỤ & SỰ TƯƠNG THÍCH LOGIC

### 4.1. Quy trình biến động kho tại Backend
Backend hiện tại thực thi cơ chế giao dịch nguyên tử (Atomic Transaction với Row-level Lock):
* Khi nhận yêu cầu `POST /api/v1/inventory/movements`:
  1. `prisma.$transaction` bắt đầu.
  2. Khóa bản ghi nguyên liệu: `SELECT ... FROM "Ingredient" WHERE id = ... FOR UPDATE`.
  3. Tính toán tồn mới: `newBalance = currentStock + delta`.
  4. Nếu là thao tác xuất kho (`EXPORT_RECIPE` hoặc `EXPORT_SPOILAGE`) mà `newBalance < 0`, hệ thống ném `BadRequestError`: *"Số lượng xuất kho vượt quá số lượng tồn hiện có trong kho"*.
  5. Cập nhật `Ingredient.currentStock = newBalance`.
  6. Tạo dòng `InventoryMovement` với số lượng `quantity`, tồn tức thời `balanceAfter`, đơn giá `unitPrice` và diễn giải `reason`.

### 4.2. Khác biệt cấu trúc: Quản lý Phiếu nhập kho (Purchase Order)
* **Quy định tại Master Prompt:** Yêu cầu quy trình phiếu nhập theo các giai đoạn:
  `DRAFT → SUBMITTED → APPROVED → RECEIVED → COMPLETED` (và `CANCELLED`).
* **Thực tế Database & Backend:**
  * Schema Prisma hiện tại **chưa có bảng `PurchaseOrder`** riêng; toàn bộ biến động kho được ghi nhận trực tiếp qua `InventoryMovement`.
  * **Giải pháp giao diện Simple Business UI tuân thủ quy tắc:**
    * Giữ nguyên 100% backend và database schema (không tự ý tạo migration hay thêm bảng theo quy định Mục A và E).
    * Thiết kế màn hình "Phiếu nhập kho" và "Tạo phiếu nhập":
      * Cho phép nhân viên chọn nhà cung cấp, kho nhận, ngày nhập dự kiến, thêm nhiều dòng nguyên liệu kèm số lượng và đơn giá, tính tổng giá trị phiếu.
      * Cung cấp các thao tác xem trước (DRAFT/Review) trước khi gửi duyệt.
      * Khi người dùng nhấn "Xác nhận nhận hàng", hệ thống sẽ gửi các lệnh `IMPORT` thực tế tương ứng vào backend qua `api.addStockMovement`, ghi nhận đúng số lượng thực nhận vào từng nguyên liệu một cách nguyên tử.
      * Một phiếu sau khi hoàn tất sẽ được khóa trạng thái, không thể nhận trùng hay ghi tăng tồn hai lần.

### 4.3. Quản lý Tồn kho theo Chi nhánh
* **Thực tế Schema:** Cột `branchId` chưa nằm trực tiếp trong model `Ingredient` (kho nguyên liệu dùng chung cấp nhà hàng).
* **Giải pháp giao diện:**
  * Người dùng `INVENTORY_MANAGER` luôn có `branchId` xác định (`user.branchId = 'branch-001'`).
  * Giao diện UI sẽ hiển thị chi nhánh hoạt động của tài khoản hiện tại, hỗ trợ bộ lọc chi nhánh (nếu là Admin/Super Admin có thể xem kho theo từng chi nhánh), và tự động đính kèm thông tin chi nhánh vào diễn giải giao dịch `reason` khi nhập/xuất kho.

### 4.4. Cơ chế KDS kiểm tra nguyên liệu dựa trên BOM
Tại [server/src/modules/orders/order.service.ts:380-405](file:///e:/H%E1%BB%87%20th%E1%BB%91ng%20qu%E1%BA%A3n%20l%C3%BD%20nh%C3%A0%20h%C3%A0ng%20v%C3%A0%20%C4%91%E1%BA%B7t%20b%C3%A0n%20tr%E1%BB%B1c%20tuy%E1%BA%BFn/server/src/modules/orders/order.service.ts#L380-L405):
* Khi Bếp bắt đầu nấu một món (`status = 'COOKING'`), hệ thống tự động:
  1. Quét công thức BOM trong `RecipeItem` của món ăn đó.
  2. Nhân định lượng `quantityNeeded` với số lượng món `currentItem.quantity`.
  3. Khóa dòng nguyên liệu bằng `FOR UPDATE`.
  4. Nếu `currentStock < neededQty`, chặn ngay lập tức và báo lỗi thiếu nguyên liệu.
  5. Nếu đủ, tự động trừ tồn kho và ghi thẻ kho `EXPORT_RECIPE`.
* Do đó, mọi thao tác nhập kho trên giao diện UI mới sẽ phản ánh tức thì vào `Ingredient.currentStock`, giúp màn hình Bếp KDS ngay lập tức nhận biết nguyên liệu đã có sẵn để nấu.

---

## 5. ĐÁNH GIÁ CÁC VẤN ĐỀ UX & GIAO DIỆN HIỆN TẠI

1. **Phong cách giao diện cũ vi phạm Simple Business UI:**
   * Sử dụng card bo góc tròn lớn `rounded-3xl` và background xám `bg-stone-100`.
   * Banner cảnh báo màu đỏ lòe loẹt ở giữa trang.
   * Màu nút bấm cam đất không đúng design token quy định (`#8F2635`).
2. **Thiếu phân trang:**
   * Hiển thị toàn bộ 376 nguyên liệu trên một bảng cuộn duy nhất, không có phân trang gây lag trình duyệt khi tải.
3. **Thiếu tìm kiếm và bộ lọc đa tiêu chí:**
   * Không có ô tìm kiếm nguyên liệu theo tên / mã.
   * Không có bộ lọc theo nhóm nguyên liệu (Gia vị, Thịt, Hải sản, Rau củ, Nước sốt...).
   * Không có bộ lọc trạng thái (Đầy đủ, Sắp hết, Hết hàng).
4. **Form nhập kho quá thô sơ:**
   * Chỉ cho phép chọn 1 nguyên liệu duy nhất, không cho nhập danh sách nhiều mặt hàng.
   * Không có đơn giá, không có nhà cung cấp, không có tổng tiền.
   * Không thể kiểm tra tính hợp lệ trước khi ghi sổ.
5. **Thiếu màn hình quản lý Định lượng món ăn (BOM):**
   * Nhân viên kho hoàn toàn không xem được một món ăn cần những nguyên liệu nào và bao nhiêu gram/lít.
6. **Thiếu các trạng thái tiêu chuẩn doanh nghiệp:**
   * Loading: Chỉ có icon xoay nhỏ trên nút refresh, toàn bộ bảng bị giật khi tải.
   * Empty: Không có thông điệp hướng dẫn khi tìm kiếm không ra kết quả.
   * Error / Permission Denied: Sử dụng `alert()` trình duyệt thay vì banner / thông báo chuyên nghiệp.

---

## 6. DANH SÁCH FILE DỰ KIẾN TRIỂN KHAI Ở GIAI ĐOẠN 2

### 6.1. File màn hình chính
* [client/src/pages/InventoryPage.tsx](file:///e:/H%E1%BB%87%20th%E1%BB%91ng%20qu%E1%BA%A3n%20l%C3%BD%20nh%C3%A0%20h%C3%A0ng%20v%C3%A0%20%C4%91%E1%BA%B7t%20b%C3%A0n%20tr%E1%BB%B1c%20tuy%E1%BA%BFn/client/src/pages/InventoryPage.tsx): Tái cấu trúc hoàn toàn thành khung điều hướng Tab doanh nghiệp (Tabs: Tổng quan kho, Danh sách nguyên liệu, Phiếu nhập kho, Phiếu xuất kho, Định lượng món ăn BOM, Thẻ kho & Lịch sử giao dịch, Cảnh báo tồn kho).

### 6.2. Các component con chuyên biệt (Module Components)
Dự kiến tạo mới trong thư mục `client/src/components/inventory/`:
1. `InventoryOverviewTab.tsx`: Tổng quan kho (các chỉ số thẻ số liệu doanh nghiệp, cảnh báo khẩn cấp, phiếu gần đây).
2. `IngredientListTab.tsx`: Danh sách 376 nguyên liệu có tìm kiếm, lọc nhóm/trạng thái, phân trang 10/25/50 dòng.
3. `IngredientDetailModal.tsx`: Xem chi tiết nguyên liệu, tồn hiện tại, lịch sử nhập/xuất và các món ăn liên quan trong BOM.
4. `PurchaseOrderTab.tsx`: Bảng quản lý phiếu nhập kho kèm bộ lọc trạng thái, ngày tháng, nhà cung cấp.
5. `CreatePurchaseOrderModal.tsx`: Biểu mẫu lập phiếu nhập nhiều mặt hàng, tự động tính tổng tiền, kiểm tra dữ liệu.
6. `StockExportTab.tsx`: Phiếu xuất kho (xuất chế biến, xuất hao hụt/hỏng, xuất khác) kèm kiểm tra tồn khả dụng.
7. `RecipeBOMTab.tsx`: Bảng định lượng món ăn (BOM), liên kết trực tiếp danh sách món ăn từ `GET /api/v1/menu` và chi tiết công thức từ `GET /api/v1/menu/items/:id/recipes`.
8. `InventoryMovementsTab.tsx`: Sổ thẻ kho chi tiết (Ledger) với mã giao dịch, số lượng biến động, tồn trước, tồn sau, ngày giờ.
9. `StockAuditModal.tsx`: Biểu mẫu kiểm kê kho, so sánh tồn hệ thống với thực tế, tính chênh lệch trước khi xác nhận.

### 6.3. Tuân thủ Design Tokens & Không phá vỡ hệ thống
* Background: `#F7F7F7`
* Header/Content: `#FFFFFF`, viền `#E5E5E5`
* Chữ: `#292929`, Chữ phụ: `#777777`
* Nút chính: `#8F2635` (Burgundy doanh nghiệp)
* Trạng thái: Thành công `#27834A`, Cảnh báo `#D69A24`, Lỗi `#C73535`
* Bo góc: `rounded` (4–6px), không bo tròn lớn `rounded-3xl`
* Font: `Inter` (sans-serif), 13–14px nội dung, 20–22px tiêu đề.

---

## 7. KẾT LUẬN GIAI ĐOẠN 1 & XÁC NHẬN CHUYỂN BƯỚC

Khảo sát Read-only đã hoàn thành 100%. Toàn bộ dữ liệu nghiệp vụ, API, quan hệ bảng và cơ chế hoạt động của module Inventory đã được phân tích thấu đáo. Chưa có bất kỳ dòng code nào bị chỉnh sửa trong giai đoạn này.

**Đề xuất:** Kính đề nghị người dùng xem xét và phê duyệt Báo cáo khảo sát trên để bắt đầu tiến hành triển khai **Giai đoạn 2 — Thiết kế giao diện Simple Business UI** cho Module Quản lý Kho (`/inventory`).

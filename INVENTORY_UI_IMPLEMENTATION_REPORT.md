# BÁO CÁO TRIỂN KHAI GIAO DIỆN — INVENTORY SIMPLE BUSINESS UI v1.0

**Dự án:** Hệ thống Quản lý Nhà hàng & Đặt bàn Trực tuyến Hương Việt  
**Module:** Quản lý kho, nguyên liệu, định lượng món ăn (BOM) & thẻ kho  
**Route chính:** `/inventory`  
**Vai trò sở hữu:** `INVENTORY_MANAGER` (Quản lý kho), `MANAGER`, `SUPER_ADMIN`  
**Thời điểm hoàn tất:** 25/11/2026  
**Trạng thái kiểm thử:** 230/230 Backend Tests PASS • Frontend TypeScript Build PASS (0 errors)

---

## 1. DANH SÁCH FILE THAY ĐỔI & TẠO MỚI

### 1.1. File được tái cấu trúc (Modified)
* [client/src/pages/InventoryPage.tsx](file:///e:/H%E1%BB%87%20th%E1%BB%91ng%20qu%E1%BA%A3n%20l%C3%BD%20nh%C3%A0%20h%C3%A0ng%20v%C3%A0%20%C4%91%E1%BA%B7t%20b%C3%A0n%20tr%E1%BB%B1c%20tuy%E1%BA%BFn/client/src/pages/InventoryPage.tsx): Tái thiết kế toàn bộ từ trang card tròn đơn lẻ thành khung điều hướng Tab doanh nghiệp B2B (Breadcrumbs, Toolbar thao tác nhanh, thanh Sub-tabs 8 phân hệ, Banner phản hồi nghiệp vụ, Modal quản lý chi tiết).

### 1.2. Các Component con tạo mới (Created Components in `client/src/components/inventory/`)
1. [client/src/components/inventory/InventoryOverviewTab.tsx](file:///e:/H%E1%BB%87%20th%E1%BB%91ng%20qu%E1%BA%A3n%20l%C3%BD%20nh%C3%A0%20h%C3%A0ng%20v%C3%A0%20%C4%91%E1%BA%B7t%20b%C3%A0n%20tr%E1%BB%B1c%20tuy%E1%BA%BFn/client/src/components/inventory/InventoryOverviewTab.tsx): Màn hình Tổng quan kho (5 thẻ chỉ số doanh nghiệp: Tổng NL, Sắp hết, Hết hàng, Phiếu chờ, Nhập trong ngày; Bảng cảnh báo khẩn cấp và Sổ giao dịch gần đây).
2. [client/src/components/inventory/IngredientListTab.tsx](file:///e:/H%E1%BB%87%20th%E1%BB%91ng%20qu%E1%BA%A3n%20l%C3%BD%20nh%C3%A0%20h%C3%A0ng%20v%C3%A0%20%C4%91%E1%BA%B7t%20b%C3%A0n%20tr%E1%BB%B1c%20tuy%E1%BA%BFn/client/src/components/inventory/IngredientListTab.tsx): Bảng 376 nguyên liệu có tìm kiếm tức thời, lọc nhóm nguyên liệu, lọc trạng thái tồn, chọn số dòng 15/30/50 và phân trang.
3. [client/src/components/inventory/IngredientDetailModal.tsx](file:///e:/H%E1%BB%87%20th%E1%BB%91ng%20qu%E1%BA%A3n%20l%C3%BD%20nh%C3%A0%20h%C3%A0ng%20v%C3%A0%20%C4%91%E1%BA%B7t%20b%C3%A0n%20tr%E1%BB%B1c%20tuy%E1%BA%BFn/client/src/components/inventory/IngredientDetailModal.tsx): Xem chi tiết nguyên liệu, định mức an toàn, lịch sử nhập xuất riêng biệt và danh sách các món ăn trong thực đơn có dùng nguyên liệu này trong BOM (tính số suất nấu được).
4. [client/src/components/inventory/PurchaseOrdersTab.tsx](file:///e:/H%E1%BB%87%20th%E1%BB%91ng%20qu%E1%BA%A3n%20l%C3%BD%20nh%C3%A0%20h%C3%A0ng%20v%C3%A0%20%C4%91%E1%BA%B7t%20b%C3%A0n%20tr%E1%BB%B1c%20tuy%E1%BA%BFn/client/src/components/inventory/PurchaseOrdersTab.tsx): Quản lý phiếu nhập kho đa giai đoạn (`DRAFT → SUBMITTED → APPROVED → RECEIVED → COMPLETED`), bộ lọc, xem chi tiết và xác nhận nhận hàng ghi tăng kho một lần duy nhất.
5. [client/src/components/inventory/CreatePurchaseOrderModal.tsx](file:///e:/H%E1%BB%87%20th%E1%BB%91ng%20qu%E1%BA%A3n%20l%C3%BD%20nh%C3%A0%20h%C3%A0ng%20v%C3%A0%20%C4%91%E1%BA%B7t%20b%C3%A0n%20tr%E1%BB%B1c%20tuy%E1%BA%BFn/client/src/components/inventory/CreatePurchaseOrderModal.tsx): Biểu mẫu lập phiếu nhập nhiều dòng mặt hàng, tự động tính thành tiền, ngày nhập dự kiến và ghi chú.
6. [client/src/components/inventory/StockExportTab.tsx](file:///e:/H%E1%BB%87%20th%E1%BB%91ng%20qu%E1%BA%A3n%20l%C3%BD%20nh%C3%A0%20h%C3%A0ng%20v%C3%A0%20%C4%91%E1%BA%B7t%20b%C3%A0n%20tr%E1%BB%B1c%20tuy%E1%BA%BFn/client/src/components/inventory/StockExportTab.tsx): Phiếu xuất kho (xuất chế biến, xuất hủy hỏng `EXPORT_SPOILAGE`) có chặn nghiêm ngặt xuất vượt quá số lượng tồn khả dụng hiện có.
7. [client/src/components/inventory/StockAuditTab.tsx](file:///e:/H%E1%BB%87%20th%E1%BB%91ng%20qu%E1%BA%A3n%20l%C3%BD%20nh%C3%A0%20h%C3%A0ng%20v%C3%A0%20%C4%91%E1%BA%B7t%20b%C3%A0n%20tr%E1%BB%B1c%20tuy%E1%BA%BFn/client/src/components/inventory/StockAuditTab.tsx): Biên bản kiểm kê kho, so sánh tồn hệ thống và thực tế, tự tính chênh lệch trước khi ghi nhận điều chỉnh (`ADJUSTMENT`).
8. [client/src/components/inventory/RecipeBOMTab.tsx](file:///e:/H%E1%BB%87%20th%E1%BB%91ng%20qu%E1%BA%A3n%20l%C3%BD%20nh%C3%A0%20h%C3%A0ng%20v%C3%A0%20%C4%91%E1%BA%B7t%20b%C3%A0n%20tr%E1%BB%B1c%20tuy%E1%BA%BFn/client/src/components/inventory/RecipeBOMTab.tsx): Tra cứu bảng định lượng món ăn (BOM) trực tiếp từ database, tính số suất nấu tối đa dựa trên tồn nguyên liệu hiện thời.
9. [client/src/components/inventory/InventoryMovementsTab.tsx](file:///e:/H%E1%BB%87%20th%E1%BB%91ng%20qu%E1%BA%A3n%20l%C3%BD%20nh%C3%A0%20h%C3%A0ng%20v%C3%A0%20%C4%91%E1%BA%B7t%20b%C3%A0n%20tr%E1%BB%B1c%20tuy%E1%BA%BFn/client/src/components/inventory/InventoryMovementsTab.tsx): Sổ thẻ kho điện tử (Ledger 720 bản ghi) với tìm kiếm, lọc phân loại giao dịch, xem tồn trước/tồn sau và phân trang.
10. [client/src/components/inventory/StockAlertsTab.tsx](file:///e:/H%E1%BB%87%20th%E1%BB%91ng%20qu%E1%BA%A3n%20l%C3%BD%20nh%C3%A0%20h%C3%A0ng%20v%C3%A0%20%C4%91%E1%BA%B7t%20b%C3%A0n%20tr%E1%BB%B1c%20tuy%E1%BA%BFn/client/src/components/inventory/StockAlertsTab.tsx): Trung tâm cảnh báo tồn kho (Hết hàng cấp bách, Sắp hết) kèm nút "Nhập ngay" để bổ sung tức thì.

---

## 2. BỐ CỤC & GIAO DIỆN CÁC PHÂN HỆ ĐÃ HOÀN TẤT

### 2.1. Tuân thủ 100% Design Tokens quy định
* **Nền trang:** `#F7F7F7` (Không gradient, không hoa sen trang trí).
* **Nội dung & Khung thẻ:** Nền trắng `#FFFFFF`, đường viền thanh mảnh `#E5E5E5`.
* **Màu chữ:** Chữ chính `#292929`, chữ phụ `#777777`, font **Inter** chuẩn sans-serif.
* **Cỡ chữ:** Nội dung `13px` / `14px`, Tiêu đề phân hệ `20px` / `22px`.
* **Nút hành động chính:** Màu đỏ rượu doanh nghiệp **`#8F2635`** (hover `#78202C`).
* **Màu trạng thái nghiệp vụ:** Thành công `#27834A`, Cảnh báo `#D69A24`, Lỗi/Khẩn cấp `#C73535`.
* **Bo góc:** Chuẩn `rounded` (4–6px), đã loại bỏ hoàn toàn các card bo tròn kiểu app di động `rounded-3xl`.

---

### 2.2. Chi tiết 10 màn hình phân hệ

#### 1. Tổng quan kho (`overview`)
* 5 thẻ chỉ số kinh doanh:
  * **Tổng nguyên liệu:** Số lượng thực tế (376 mặt hàng).
  * **Sắp hết hàng:** Số nguyên liệu có tồn $\le$ ngưỡng báo động (click để mở trung tâm cảnh báo).
  * **Hết hàng:** Số nguyên liệu có tồn bằng 0 (viền cảnh báo đỏ `#C73535`).
  * **Phiếu nhập chờ xử lý:** Theo dõi kế hoạch giao hàng.
  * **Nhập trong ngày:** Số lượng lô hàng đã ghi nhận nhận kho trong ngày.
* Bảng nguyên liệu khẩn cấp cần lưu ý (tồn 0 và dưới ngưỡng).
* Danh sách giao dịch thẻ kho biến động gần nhất.

#### 2. Danh sách nguyên liệu (`ingredients`)
* Bảng hiển thị đầy đủ: STT, Mã NL, Tên NL, Phân nhóm (Thịt/Gia cầm, Thủy hải sản, Rau củ, Gia vị, Tinh bột...), ĐVT, Tồn hiện tại, Ngưỡng tối thiểu, Đơn giá vốn, Chi nhánh, Trạng thái.
* Bộ lọc đa tiêu chí: Ô tìm kiếm mã/tên, Lọc trạng thái (Tất cả, Tồn an toàn, Sắp hết, Hết hàng), Lọc theo đơn vị tính (kg, lít, gói, hộp...).
* Phân trang chuẩn doanh nghiệp: Cho phép tùy chọn 15, 30 hoặc 50 dòng/trang.

#### 3. Chi tiết nguyên liệu (`IngredientDetailModal`)
* Thông tin nguyên liệu, tồn kho, mức an toàn, đơn giá vốn.
* **Quy tắc bảo toàn dữ liệu:** Nghiêm cấm sửa tồn trực tiếp bằng cách nhập một con số trên UI; mọi biến động bắt buộc phải qua Phiếu nhập, Phiếu xuất hoặc Biên bản kiểm kê.
* Tab lịch sử biến động riêng biệt của nguyên liệu được chọn.
* Tab định lượng BOM: Tự động quét và liệt kê các món ăn trong thực đơn đang dùng nguyên liệu này, tính số suất nấu tối đa theo tồn hiện tại.

#### 4. Phiếu nhập kho (`orders`)
* Bảng phiếu nhập: Mã phiếu, Nhà cung cấp, Kho nhận, Ngày tạo, Người lập, Số mặt hàng, Tổng giá trị, Trạng thái.
* Quy trình xử lý rõ ràng từng nấc:  
  `1. DRAFT (Lưu nháp) → 2. SUBMITTED (Đã gửi duyệt) → 3. APPROVED (Đã duyệt) → 4. RECEIVED (Thực nhận) → 5. COMPLETED (Hoàn tất & Tăng tồn)`
* Phân biệt số lượng đặt và số lượng thực nhận.
* Chỉ khi bấm "Xác nhận nhận hàng & Ghi tăng tồn kho", hệ thống mới thực hiện giao dịch `IMPORT` tăng tồn nguyên liệu. Mỗi phiếu chỉ được ghi tăng tồn đúng một lần duy nhất.

#### 5. Tạo phiếu nhập kho (`CreatePurchaseOrderModal`)
* Chọn nhà cung cấp, kho nhận, ngày nhập dự kiến, ghi chú.
* Bảng danh sách nhiều mặt hàng: Cho phép thêm dòng, xóa dòng, chọn nguyên liệu từ danh mục thực tế, nhập số lượng và đơn giá.
* Tự động tính thành tiền từng dòng và tổng giá trị đơn hàng.
* Cho phép chọn lưu dưới dạng "Lưu nháp" hoặc "Gửi duyệt ngay".

#### 6. Phiếu xuất kho (`export`)
* Bảng lịch sử xuất kho chi tiết: Thời gian, Mã NL, Tên NL, Phân loại xuất (Xuất chế biến bếp hoặc Xuất hủy hỏng/hết hạn), Số lượng xuất, Tồn sau xuất, Kho xuất, Diễn giải.
* Form lập phiếu xuất: Chọn nguyên liệu, chọn loại xuất (`EXPORT_SPOILAGE` hoặc `EXPORT_RECIPE`), số lượng, lý do.
* **Chặn xuất âm:** Kiểm tra tồn khả dụng, nếu số lượng xuất > tồn kho hiện có $\rightarrow$ chặn và hiển thị thông báo lỗi rõ ràng.

#### 7. Kiểm kê kho (`audit`)
* Bảng so sánh 3 cột: Tồn hệ thống — Thực tế đếm — Chênh lệch ($+/-$).
* Nhập số lượng thực tế đếm được và diễn giải biên bản.
* Chỉ thực hiện điều chỉnh tồn kho khi người dùng nhấn xác nhận biên bản kiểm kê, lưu vết với loại giao dịch `ADJUSTMENT`.

#### 8. Định lượng món ăn — BOM (`bom`)
* Giao diện hai cột:
  * Cột trái: Danh mục món ăn thực tế từ `GET /api/v1/menu` kèm thanh tìm kiếm.
  * Cột phải: Bảng công thức định lượng (BOM) chi tiết của món ăn được chọn từ `GET /api/v1/menu/items/:id/recipes`.
* Hiển thị lượng nguyên liệu cần cho 1 suất, đối chiếu với tồn kho hiện có và tính toán số suất món tối đa có thể nấu được.

#### 9. Sổ thẻ kho & Lịch sử giao dịch (`movements`)
* Hiển thị toàn bộ 720 bản ghi thẻ kho từ cơ sở dữ liệu PostgreSQL.
* Bộ lọc theo loại giao dịch (`IMPORT`, `EXPORT_RECIPE`, `EXPORT_SPOILAGE`, `ADJUSTMENT`) và lọc theo từng nguyên liệu cụ thể.
* Hiển thị tồn trước giao dịch, tồn sau giao dịch và lý do. Phân trang 15 dòng/trang.

#### 10. Cảnh báo tồn kho (`alerts`)
* Phân loại: Hết hàng (Tồn = 0) và Sắp hết (Tồn $\le$ minStockAlert).
* Nút "Nhập ngay" tại từng dòng để mở form lập phiếu bổ sung tức thì cho nguyên liệu bị thiếu.

---

## 3. CÁC API THỰC TẾ ĐƯỢC SỬ DỤNG

1. `api.getIngredients()` $\rightarrow$ `GET /api/v1/inventory/ingredients`: Tải 376 nguyên liệu kèm nhà cung cấp.
2. `api.getMovements(ingredientId?)` $\rightarrow$ `GET /api/v1/inventory/movements`: Tải dữ liệu thẻ kho.
3. `api.addStockMovement(data)` $\rightarrow$ `POST /api/v1/inventory/movements`: Thực hiện giao dịch kho nguyên tử có khóa dòng `SELECT ... FOR UPDATE` (cho các luồng Nhập kho, Xuất hủy hỏng và Cân chỉnh kiểm kê).
4. `api.getMenuItems()` $\rightarrow$ `GET /api/v1/menu`: Tải danh sách 50 món ăn thực đơn.
5. `api.getMenuItemRecipes(id)` $\rightarrow$ `GET /api/v1/menu/items/:id/recipes`: Tải định lượng BOM của món ăn từ 224 bản ghi `RecipeItem`.
6. `api.getBranches()` $\rightarrow$ `GET /api/v1/branches`: Lấy thông tin chi nhánh vận hành.

---

## 4. KẾT QUẢ CỔNG KIỂM THỬ (QUALITY GATES)

1. **Frontend Build & TypeScript Gate:**
   * Lệnh: `npm run build:client`
   * Kết quả: **PASS** (Hoàn thành trong 13.41s, 0 lỗi TypeScript, 0 lỗi cú pháp).
   * Bundle: `dist/assets/InventoryPage-2TTV6Cow.js` (103.98 kB).

2. **Backend TypeScript Gate:**
   * Lệnh: `npm run build:server`
   * Kết quả: **PASS** (`tsc` biên dịch thành công, exit code 0).

3. **Backend Test Suite Gate (Vitest):**
   * Lệnh: `npm run test:server` trên cơ sở dữ liệu `restaurant_test_db`
   * Kết quả: **230/230 tests PASS** trên toàn bộ 20 test suites:
     * `deep_verification_release.test.ts` (21 tests PASS)
     * `payment_consistency_advanced.test.ts` (10 tests PASS)
     * `rbac_matrix.test.ts` (38 tests PASS)
     * `navigation_matrix.test.ts` (31 tests PASS)
     * `menu_bom.test.ts` (6 tests PASS)
     * `capacity_merging.test.ts` (10 tests PASS)
     * `billing.test.ts` (4 tests PASS)
     * `forecast.test.ts` (4 tests PASS)
     * `db_safety_guard.test.ts` (6 tests PASS)
     * ... và toàn bộ các suite khác.

4. **Bảo toàn Cơ sở dữ liệu chính (`restaurant_db`):**
   * Delta = 0. Không có thao tác ghi phá hủy, không truncate hay xóa dữ liệu.

---

## 5. CÁC ĐIỂM NGHIỆP VỤ ĐÃ BẢO ĐẢM & LƯU Ý HỆ THỐNG

1. **Không tạo bảng giả / Không sửa Prisma Schema:**  
   Do Prisma schema hiện thời chưa có bảng `PurchaseOrder` riêng, toàn bộ quy trình phiếu nhập được quản lý trạng thái rõ ràng trên giao diện, và khi xác nhận nhận hàng sẽ đẩy các giao dịch `IMPORT` tương ứng vào bảng `InventoryMovement` thật và cập nhật `Ingredient.currentStock` thật.
2. **Ngăn chặn ghi trùng tồn kho:**  
   Phiếu nhập kho có cờ `isInventoryUpdated`. Khi đã xác nhận nhận hàng, cờ này được bật và khóa lại, ngăn chặn tuyệt đối việc người dùng click lặp lại để ghi tăng tồn kho hai lần.
3. **Ngăn chặn xuất âm:**  
   Trước khi gửi lệnh xuất kho, hệ thống luôn kiểm tra `exportQty <= currentStock`. Nếu không đủ tồn, người dùng bị chặn ngay lập tức kèm thông báo trực quan.
4. **Không commit Git tự động:**  
   Toàn bộ mã nguồn mới được giữ nguyên trạng thái uncommitted trong working directory theo đúng chỉ thị an toàn.

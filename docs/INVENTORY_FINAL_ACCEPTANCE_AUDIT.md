# BÁO CÁO NGHIỆM THU ĐỘC LẬP — INVENTORY FINAL ACCEPTANCE AUDIT v1.0 (READ-ONLY)

- **Dự án:** Hệ thống Quản lý Nhà hàng & Đặt bàn Trực tuyến Hương Việt
- **Phân hệ:** Quản lý Kho & Nguyên liệu (`/inventory`)
- **Phiên bản kiểm toán:** `INVENTORY SIMPLE BUSINESS UI — MODULE REDESIGN v1.0`
- **Thời điểm kiểm toán:** 25/11/2026 21:22 (GMT+7)
- **Chế độ kiểm toán:** **READ-ONLY** (Không chỉnh sửa mã nguồn, không tạo migration, không can thiệp `restaurant_db`, không commit/push Git)
- **Kết luận tổng thể:** **CONDITIONAL PASS / APPROVED WITH FINDINGS** *(Các cổng Build, TypeScript, 230/230 Vitest tests trên `restaurant_test_db`, BOM/KDS Concurrency & Row-level Lock đều **PASS**; tuy nhiên phát hiện một số tồn tại ở tầng UI/Frontend và giới hạn kiến trúc Schema cần ghi nhận minh bạch — không kết luận "hoàn thành 100%")*.

---

## 1. TỔNG QUAN PHẠM VI KIỂM TOÁN

Đợt kiểm toán độc lập này rà soát toàn diện kết quả triển khai `INVENTORY SIMPLE BUSINESS UI — MODULE REDESIGN v1.0` tại route `/inventory`, đối chiếu trực tiếp giữa mã nguồn thực tế (`client/src/pages/InventoryPage.tsx`, 10 component trong `client/src/components/inventory/`), tầng API Backend (`server/src/modules/inventory/`, `server/src/modules/orders/`, `server/src/modules/menu/`), Prisma Schema (`server/prisma/schema.prisma`), ma trận phân quyền RBAC (`server/src/lib/permissions.ts`), và bộ kiểm thử tự động Vitest kết nối `restaurant_test_db`.

### Bảng tổng hợp kết quả theo 12 hạng mục nghiệm thu

| STT | Hạng mục kiểm toán | Phân loại kết quả | Tóm tắt bằng chứng thực tế |
| :---: | :--- | :---: | :--- |
| 1 | **Tuân thủ nguyên tắc Read-Only & DB Safety** | **PASS** | `SELECT current_database()` xác nhận `restaurant_test_db`; `restaurant_db` không bị ghi dữ liệu. |
| 2 | **Kiểm tra Git & Phạm vi File** | **PASS** *(kèm ghi chú pre-existing diffs)* | Trong phạm vi Inventory chỉ sửa `InventoryPage.tsx` và tạo `client/src/components/inventory/*`. |
| 3 | **Kiểm tra 10 màn hình Inventory UI** | **FAIL** *(3 lỗi hardcode/UI nhỏ)* | Đủ 10 màn hình; nhưng còn 1 số hardcode `'0'` ở thẻ chờ xử lý, 1 bản ghi mẫu `po-sample-01` fallback trong `localStorage`, và quét BOM cắt `slice(0, 30)`. |
| 4 | **Nghiệp vụ Nhập kho (Purchase Order Flow)** | **FAIL / PARTIAL** | UI có đủ 5 bước `DRAFT → SUBMITTED → APPROVED → RECEIVED → COMPLETED` và cờ `isInventoryUpdated` chống cộng lặp trên UI, nhưng lưu phiếu ở `localStorage` (do DB chưa có bảng `PurchaseOrder`) và nhận nhiều dòng qua vòng lặp tuần tự chưa gom chung 1 DB transaction. |
| 5 | **Nghiệp vụ Xuất kho (Stock Export)** | **PASS** *(thiếu cột Người thực hiện)* | Chặn xuất vượt tồn trên cả UI và Backend (`FOR UPDATE` lock + `BadRequestError`). Phân biệt `EXPORT_RECIPE` và `EXPORT_SPOILAGE`. |
| 6 | **Nghiệp vụ Kiểm kê kho (Stock Audit)** | **PASS** | Tính đúng chênh lệch `actualCount - currentStock`, không tự ý sửa tồn trước khi xác nhận, ghi vết `ADJUSTMENT`. |
| 7 | **Định lượng món ăn (BOM) & Tích hợp KDS** | **PASS** | KDS khóa dòng `SELECT ... FOR UPDATE`, sắp xếp `ingredientId` chống Deadlock, chống trừ lặp bằng `referenceId`, chặn nấu khi thiếu nguyên liệu. |
| 8 | **Phân quyền RBAC (Frontend & Backend API)** | **PASS** | Backend chặn 401/403 nghiêm ngặt theo permission (`rbac_matrix.test.ts` 38/38 PASS, `menu_bom.test.ts` 6/6 PASS). |
| 9 | **Cô lập Chi nhánh (Branch Scope)** | **FAIL** *(Giới hạn Schema)* | Bảng `Ingredient` và `InventoryMovement` trong `schema.prisma` chưa có cột `branchId`; kho đang dùng chung toàn hệ thống. |
| 10 | **Thiết kế Simple Business UI & Responsive** | **PASS** | Đúng mã màu `#F7F7F7`, `#FFFFFF`, `#E5E5E5`, `#292929`, `#8F2635`, font `Inter`, bo góc 4–6px (`rounded`), không logo/gradient. |
| 11 | **Cổng Build (`build:client`, `build:server`)** | **PASS** | Cả 2 lệnh exit code `0`, 0 lỗi TypeScript. |
| 12 | **Cổng Test (`test:server` trên `restaurant_test_db`)** | **PASS** | **20/20 test suites PASS (230/230 tests PASS, 0 FAIL, 0 SKIP)**. |

---

## 2. GIT AUDIT (KIỂM TRA TRẠNG THÁI GIT & PHẠM VI FILE)

### 2.1. Kết quả `git status --short` và `git diff --stat`

Lệnh kiểm tra thực tế đã chạy:
```text
git status --short
git diff --stat
git diff --name-only
```

**Danh sách 15 file tracked bị thay đổi so với `HEAD` (`6a0d1aa`):**
```text
 client/index.html                                 |   4 +-
 client/src/components/AppLayout.tsx               | 212 ++++---
 client/src/components/Navbar.tsx                  |  41 +-
 client/src/config/navigationConfig.ts             |   7 +
 client/src/index.css                              |   8 +-
 client/src/pages/InventoryPage.tsx                | 685 ++++++++++++++--------
 client/src/pages/MenuPage.tsx                     |  47 +-
 client/src/pages/ReceptionPage.tsx                | 204 ++++---
 client/src/pages/ReservationPage.tsx              |  21 +-
 server/package.json                               |   2 +-
 server/src/lib/permissions.ts                     |   1 +
 server/src/modules/forecasts/forecast.service.ts  |  73 ++-
 server/src/server.ts                              |  19 +
 server/tests/navigation_matrix.test.ts            |   2 +-
 server/tests/payment_consistency_advanced.test.ts |   2 +-
 15 files changed, 878 insertions(+), 450 deletions(-)
```

### 2.2. Đối chiếu phạm vi phân hệ Inventory

1. **Các file thuộc phạm vi triển khai Inventory UI Redesign v1.0:**
   - Tracked modified (1 file):
     - [client/src/pages/InventoryPage.tsx](file:///e:/H%E1%BB%87%20th%E1%BB%91ng%20qu%E1%BA%A3n%20l%C3%BD%20nh%C3%A0%20h%C3%A0ng%20v%C3%A0%20%C4%91%E1%BA%B7t%20b%C3%A0n%20tr%E1%BB%B1c%20tuy%E1%BA%BFn/client/src/pages/InventoryPage.tsx)
   - Untracked mới tạo trong `client/src/components/inventory/` (10 files):
     - [client/src/components/inventory/InventoryOverviewTab.tsx](file:///e:/H%E1%BB%87%20th%E1%BB%91ng%20qu%E1%BA%A3n%20l%C3%BD%20nh%C3%A0%20h%C3%A0ng%20v%C3%A0%20%C4%91%E1%BA%B7t%20b%C3%A0n%20tr%E1%BB%B1c%20tuy%E1%BA%BFn/client/src/components/inventory/InventoryOverviewTab.tsx)
     - [client/src/components/inventory/IngredientListTab.tsx](file:///e:/H%E1%BB%87%20th%E1%BB%91ng%20qu%E1%BA%A3n%20l%C3%BD%20nh%C3%A0%20h%C3%A0ng%20v%C3%A0%20%C4%91%E1%BA%B7t%20b%C3%A0n%20tr%E1%BB%B1c%20tuy%E1%BA%BFn/client/src/components/inventory/IngredientListTab.tsx)
     - [client/src/components/inventory/IngredientDetailModal.tsx](file:///e:/H%E1%BB%87%20th%E1%BB%91ng%20qu%E1%BA%A3n%20l%C3%BD%20nh%C3%A0%20h%C3%A0ng%20v%C3%A0%20%C4%91%E1%BA%B7t%20b%C3%A0n%20tr%E1%BB%B1c%20tuy%E1%BA%BFn/client/src/components/inventory/IngredientDetailModal.tsx)
     - [client/src/components/inventory/PurchaseOrdersTab.tsx](file:///e:/H%E1%BB%87%20th%E1%BB%91ng%20qu%E1%BA%A3n%20l%C3%BD%20nh%C3%A0%20h%C3%A0ng%20v%C3%A0%20%C4%91%E1%BA%B7t%20b%C3%A0n%20tr%E1%BB%B1c%20tuy%E1%BA%BFn/client/src/components/inventory/PurchaseOrdersTab.tsx)
     - [client/src/components/inventory/CreatePurchaseOrderModal.tsx](file:///e:/H%E1%BB%87%20th%E1%BB%91ng%20qu%E1%BA%A3n%20l%C3%BD%20nh%C3%A0%20h%C3%A0ng%20v%C3%A0%20%C4%91%E1%BA%B7t%20b%C3%A0n%20tr%E1%BB%B1c%20tuy%E1%BA%BFn/client/src/components/inventory/CreatePurchaseOrderModal.tsx)
     - [client/src/components/inventory/StockExportTab.tsx](file:///e:/H%E1%BB%87%20th%E1%BB%91ng%20qu%E1%BA%A3n%20l%C3%BD%20nh%C3%A0%20h%C3%A0ng%20v%C3%A0%20%C4%91%E1%BA%B7t%20b%C3%A0n%20tr%E1%BB%B1c%20tuy%E1%BA%BFn/client/src/components/inventory/StockExportTab.tsx)
     - [client/src/components/inventory/StockAuditTab.tsx](file:///e:/H%E1%BB%87%20th%E1%BB%91ng%20qu%E1%BA%A3n%20l%C3%BD%20nh%C3%A0%20h%C3%A0ng%20v%C3%A0%20%C4%91%E1%BA%B7t%20b%C3%A0n%20tr%E1%BB%B1c%20tuy%E1%BA%BFn/client/src/components/inventory/StockAuditTab.tsx)
     - [client/src/components/inventory/RecipeBOMTab.tsx](file:///e:/H%E1%BB%87%20th%E1%BB%91ng%20qu%E1%BA%A3n%20l%C3%BD%20nh%C3%A0%20h%C3%A0ng%20v%C3%A0%20%C4%91%E1%BA%B7t%20b%C3%A0n%20tr%E1%BB%B1c%20tuy%E1%BA%BFn/client/src/components/inventory/RecipeBOMTab.tsx)
     - [client/src/components/inventory/InventoryMovementsTab.tsx](file:///e:/H%E1%BB%87%20th%E1%BB%91ng%20qu%E1%BA%A3n%20l%C3%BD%20nh%C3%A0%20h%C3%A0ng%20v%C3%A0%20%C4%91%E1%BA%B7t%20b%C3%A0n%20tr%E1%BB%B1c%20tuy%E1%BA%BFn/client/src/components/inventory/InventoryMovementsTab.tsx)
     - [client/src/components/inventory/StockAlertsTab.tsx](file:///e:/H%E1%BB%87%20th%E1%BB%91ng%20qu%E1%BA%A3n%20l%C3%BD%20nh%C3%A0%20h%C3%A0ng%20v%C3%A0%20%C4%91%E1%BA%B7t%20b%C3%A0n%20tr%E1%BB%B1c%20tuy%E1%BA%BFn/client/src/components/inventory/StockAlertsTab.tsx)
   - Tài liệu báo cáo (4 files): `docs/INVENTORY_UI_AUDIT.md`, `INVENTORY_UI_AUDIT.md`, `docs/INVENTORY_UI_IMPLEMENTATION_REPORT.md`, `INVENTORY_UI_IMPLEMENTATION_REPORT.md`.

2. **Các file thay đổi từ các giai đoạn trước đang nằm chung trong working tree (OUT OF SCOPE đối với đợt sửa Inventory UI, nhưng chưa commit):**
   - Giai đoạn Bước 1 (Foundation Shell): `client/index.html`, `client/src/index.css`, `client/src/components/AppLayout.tsx`, `docs/FOUNDATION_SHELL_REPORT.md`, `docs/FOUNDATION_SHELL_FINAL_AUDIT.md`.
   - Giai đoạn Mock Data Audit & Sơ đồ bàn: `client/src/components/Navbar.tsx`, `client/src/config/navigationConfig.ts`, `client/src/pages/MenuPage.tsx`, `client/src/pages/ReceptionPage.tsx`, `client/src/pages/ReservationPage.tsx`, `client/src/components/reception/`, `server/package.json`, `server/src/lib/permissions.ts`, `server/src/server.ts`, `server/tests/navigation_matrix.test.ts`, `server/prisma/seed.js`, `docs/mocklog.md`.
   - Giai đoạn ổn định test: `server/src/modules/forecasts/forecast.service.ts`, `server/tests/payment_consistency_advanced.test.ts`.

3. **Kiểm tra an toàn phạm vi trong đợt triển khai Inventory UI:**
   - Không có bất kỳ file nào bị xóa ngoài dự kiến.
   - Đợt triển khai Inventory UI hoàn toàn không sửa đổi `AppLayout.tsx`, `AuthContext.tsx`, `api.ts`, `socket.ts`, `schema.prisma`, hay các module Backend.

---

## 3. DANH SÁCH 10 MÀN HÌNH VÀ COMPONENT — ĐỐI CHIẾU CHI TIẾT

| STT | Màn hình | Component | API gọi trực tiếp | Loading / Empty / Error / Permission States | Tìm kiếm / Lọc / Phân trang | Kết quả kiểm toán |
| :---: | :--- | :--- | :--- | :--- | :--- | :---: |
| 1 | **Tổng quan kho** | [InventoryOverviewTab.tsx](file:///e:/H%E1%BB%87%20th%E1%BB%91ng%20qu%E1%BA%A3n%20l%C3%BD%20nh%C3%A0%20h%C3%A0ng%20v%C3%A0%20%C4%91%E1%BA%B7t%20b%C3%A0n%20tr%E1%BB%B1c%20tuy%E1%BA%BFn/client/src/components/inventory/InventoryOverviewTab.tsx) | Nhận `ingredients`, `movements` từ `InventoryPage` (`GET /inventory/ingredients`, `GET /inventory/movements`) | Có loading (`'...'`), empty state cho bảng cảnh báo và giao dịch gần đây. | Top 6 nguyên liệu cần lưu ý & 6 giao dịch gần nhất. | **FAIL** *(Thẻ "Phiếu nhập chờ xử lý" tại dòng 117 đang hardcode `'0'`)* |
| 2 | **Danh sách nguyên liệu** | [IngredientListTab.tsx](file:///e:/H%E1%BB%87%20th%E1%BB%91ng%20qu%E1%BA%A3n%20l%C3%BD%20nh%C3%A0%20h%C3%A0ng%20v%C3%A0%20%C4%91%E1%BA%B7t%20b%C3%A0n%20tr%E1%BB%B1c%20tuy%E1%BA%BFn/client/src/components/inventory/IngredientListTab.tsx) | `GET /api/v1/inventory/ingredients` | Có spinner loading, empty state khi lọc không khớp. | Tìm kiếm mã/tên, lọc trạng thái (`ALL`/`SAFE`/`LOW`/`OUT`), lọc ĐVT, phân trang 15/30/50 dòng. | **PARTIAL / FAIL** *(Thiếu bộ lọc nhóm nguyên liệu, thiếu lọc chi nhánh và chưa có nút Thêm/Sửa nguyên liệu dù có prop `canManage`)* |
| 3 | **Chi tiết nguyên liệu** | [IngredientDetailModal.tsx](file:///e:/H%E1%BB%87%20th%E1%BB%91ng%20qu%E1%BA%A3n%20l%C3%BD%20nh%C3%A0%20h%C3%A0ng%20v%C3%A0%20%C4%91%E1%BA%B7t%20b%C3%A0n%20tr%E1%BB%B1c%20tuy%E1%BA%BFn/client/src/components/inventory/IngredientDetailModal.tsx) | `GET /api/v1/inventory/movements?ingredientId=...`, `GET /api/v1/menu/items`, `GET /api/v1/menu/items/:id/recipes` | Có loading/empty riêng cho tab Lịch sử và tab BOM. Không cho sửa tồn trực tiếp bằng con số. | 3 sub-tabs: Thông tin, Lịch sử nhập/xuất, Món ăn trong BOM. | **FAIL** *(Hàm `fetchBOM` tại dòng 64 giới hạn `allItems.slice(0, 30)`, bỏ sót 20/50 món ăn trong thực đơn)* |
| 4 | **Phiếu nhập kho** | [PurchaseOrdersTab.tsx](file:///e:/H%E1%BB%87%20th%E1%BB%91ng%20qu%E1%BA%A3n%20l%C3%BD%20nh%C3%A0%20h%C3%A0ng%20v%C3%A0%20%C4%91%E1%BA%B7t%20b%C3%A0n%20tr%E1%BB%B1c%20tuy%E1%BA%BFn/client/src/components/inventory/PurchaseOrdersTab.tsx) | Đọc danh sách phiếu từ state `purchaseOrders` (`localStorage`); khi nhận hàng gọi `POST /api/v1/inventory/movements` | Có empty state, error banner trong modal xử lý, khóa nút khi đang xử lý (`processingId`). | Tìm kiếm mã phiếu/NCC/người tạo, lọc theo trạng thái. | **FAIL** *(Khởi tạo mặc định trong `InventoryPage.tsx:60-86` chứa 1 phiếu mẫu hardcode `PO-202611-001`; thiếu bộ lọc khoảng thời gian & chi nhánh)* |
| 5 | **Tạo phiếu nhập kho** | [CreatePurchaseOrderModal.tsx](file:///e:/H%E1%BB%87%20th%E1%BB%91ng%20qu%E1%BA%A3n%20l%C3%BD%20nh%C3%A0%20h%C3%A0ng%20v%C3%A0%20%C4%91%E1%BA%B7t%20b%C3%A0n%20tr%E1%BB%B1c%20tuy%E1%BA%BFn/client/src/components/inventory/CreatePurchaseOrderModal.tsx) | Lấy danh mục `ingredients` thật; lưu phiếu mới ở trạng thái `DRAFT` hoặc `SUBMITTED` (chưa ghi tăng tồn) | Có kiểm tra lỗi đầu vào (`formError`), chặn xóa khi chỉ còn 1 dòng. | Thêm/xóa dòng nguyên liệu, tự động tính thành tiền và tổng tiền. | **PASS** |
| 6 | **Phiếu xuất kho** | [StockExportTab.tsx](file:///e:/H%E1%BB%87%20th%E1%BB%91ng%20qu%E1%BA%A3n%20l%C3%BD%20nh%C3%A0%20h%C3%A0ng%20v%C3%A0%20%C4%91%E1%BA%B7t%20b%C3%A0n%20tr%E1%BB%B1c%20tuy%E1%BA%BFn/client/src/components/inventory/StockExportTab.tsx) | `GET /api/v1/inventory/movements`, `POST /api/v1/inventory/movements` (`EXPORT_SPOILAGE`, `EXPORT_RECIPE`) | Có empty state, error state trong modal, disable nút khi tồn $\le 0$. | Tìm kiếm mã/tên/lý do, lọc loại xuất (`ALL`/`EXPORT_RECIPE`/`EXPORT_SPOILAGE`). | **PARTIAL / PASS** *(Chặn xuất vượt tồn đúng; thiếu cột Mã phiếu, Người thực hiện, Trạng thái và phân trang trên bảng xuất)* |
| 7 | **Kiểm kê kho** | [StockAuditTab.tsx](file:///e:/H%E1%BB%87%20th%E1%BB%91ng%20qu%E1%BA%A3n%20l%C3%BD%20nh%C3%A0%20h%C3%A0ng%20v%C3%A0%20%C4%91%E1%BA%B7t%20b%C3%A0n%20tr%E1%BB%B1c%20tuy%E1%BA%BFn/client/src/components/inventory/StockAuditTab.tsx) | `POST /api/v1/inventory/movements` (`type: 'ADJUSTMENT'`) | Kiểm tra quyền `canAdjust`, chặn submit khi `difference === 0`, hiển thị banner lỗi/thành công. | Chọn nguyên liệu, đối chiếu 3 cột: Tồn hệ thống, Thực tế đếm, Chênh lệch. | **PASS** |
| 8 | **Định lượng món ăn (BOM)** | [RecipeBOMTab.tsx](file:///e:/H%E1%BB%87%20th%E1%BB%91ng%20qu%E1%BA%A3n%20l%C3%BD%20nh%C3%A0%20h%C3%A0ng%20v%C3%A0%20%C4%91%E1%BA%B7t%20b%C3%A0n%20tr%E1%BB%B1c%20tuy%E1%BA%BFn/client/src/components/inventory/RecipeBOMTab.tsx) | `GET /api/v1/menu/items`, `GET /api/v1/menu/items/:id/recipes` | Có loading/empty state cho cả danh sách món và bảng công thức BOM. | Tìm kiếm món ăn theo mã/tên, tính số suất nấu tối đa dựa trên tồn kho. | **PASS** |
| 9 | **Thẻ kho & Lịch sử** | [InventoryMovementsTab.tsx](file:///e:/H%E1%BB%87%20th%E1%BB%91ng%20qu%E1%BA%A3n%20l%C3%BD%20nh%C3%A0%20h%C3%A0ng%20v%C3%A0%20%C4%91%E1%BA%B7t%20b%C3%A0n%20tr%E1%BB%B1c%20tuy%E1%BA%BFn/client/src/components/inventory/InventoryMovementsTab.tsx) | `GET /api/v1/inventory/movements` | Có spinner loading, empty state. | Tìm kiếm, lọc phân loại GD, lọc theo nguyên liệu (dropdown cắt `slice(0, 50)`), phân trang 15 dòng/trang. | **PARTIAL / PASS** *(Đọc 100% từ PostgreSQL; thiếu cột Mã giao dịch và Người thực hiện; dropdown lọc NL giới hạn 50 NL đầu)* |
| 10 | **Cảnh báo tồn kho** | [StockAlertsTab.tsx](file:///e:/H%E1%BB%87%20th%E1%BB%91ng%20qu%E1%BA%A3n%20l%C3%BD%20nh%C3%A0%20h%C3%A0ng%20v%C3%A0%20%C4%91%E1%BA%B7t%20b%C3%A0n%20tr%E1%BB%B1c%20tuy%E1%BA%BFn/client/src/components/inventory/StockAlertsTab.tsx) | Tính toán trực tiếp từ `ingredients` (`GET /api/v1/inventory/ingredients`) | Có empty state khi kho an toàn. | Lọc Tất cả / Hết hàng (`stock <= 0`) / Sắp hết (`0 < stock <= minStockAlert`), nút mở Chi tiết & Nhập ngay. | **PASS** |

---

## 4. KIỂM TRA DỮ LIỆU THẬT & PHÁT HIỆN MOCK/HARDCODE

### 4.1. Nguồn dữ liệu thực tế từ PostgreSQL
- **Danh sách nguyên liệu (`ingredients`):** Truy vấn trực tiếp từ bảng `Ingredient` qua `GET /api/v1/inventory/ingredients` ([inventory.service.ts:7-13](file:///e:/H%E1%BB%87%20th%E1%BB%91ng%20qu%E1%BA%A3n%20l%C3%BD%20nh%C3%A0%20h%C3%A0ng%20v%C3%A0%20%C4%91%E1%BA%B7t%20b%C3%A0n%20tr%E1%BB%B1c%20tuy%E1%BA%BFn/server/src/modules/inventory/inventory.service.ts#L7-L13)).
- **Lịch sử biến động (`movements`):** Truy vấn trực tiếp từ bảng `InventoryMovement` qua `GET /api/v1/inventory/movements` ([inventory.service.ts:24-31](file:///e:/H%E1%BB%87%20th%E1%BB%91ng%20qu%E1%BA%A3n%20l%C3%BD%20nh%C3%A0%20h%C3%A0ng%20v%C3%A0%20%C4%91%E1%BA%B7t%20b%C3%A0n%20tr%E1%BB%B1c%20tuy%E1%BA%BFn/server/src/modules/inventory/inventory.service.ts#L24-L31)).
- **Định lượng món ăn (`RecipeItem`):** Truy vấn trực tiếp từ bảng `MenuItem` và `RecipeItem` qua `GET /api/v1/menu/items` và `GET /api/v1/menu/items/:id/recipes` ([menu.service.ts:238-254](file:///e:/H%E1%BB%87%20th%E1%BB%91ng%20qu%E1%BA%A3n%20l%C3%BD%20nh%C3%A0%20h%C3%A0ng%20v%C3%A0%20%C4%91%E1%BA%B7t%20b%C3%A0n%20tr%E1%BB%B1c%20tuy%E1%BA%BFn/server/src/modules/menu/menu.service.ts#L238-L254)).
- **Không trùng lặp dữ liệu:** Mỗi lần `loadData()` gọi `Promise.all([api.getIngredients(), api.getMovements()])` và ghi đè state bằng `setIngredients(ings || [])`, `setMovements(movs || [])` ([InventoryPage.tsx:104-121](file:///e:/H%E1%BB%87%20th%E1%BB%91ng%20qu%E1%BA%A3n%20l%C3%BD%20nh%C3%A0%20h%C3%A0ng%20v%C3%A0%20%C4%91%E1%BA%B7t%20b%C3%A0n%20tr%E1%BB%B1c%20tuy%E1%BA%BFn/client/src/pages/InventoryPage.tsx#L104-L121)), không ghép nối mảng gây trùng bản ghi.

### 4.2. Các vị trí còn Hardcode / Dữ liệu mẫu ở Frontend (Phát hiện FAIL)
1. **Bản ghi phiếu nhập mẫu hardcode trong `InventoryPage.tsx` ([dòng 58-86](file:///e:/H%E1%BB%87%20th%E1%BB%91ng%20qu%E1%BA%A3n%20l%C3%BD%20nh%C3%A0%20h%C3%A0ng%20v%C3%A0%20%C4%91%E1%BA%B7t%20b%C3%A0n%20tr%E1%BB%B1c%20tuy%E1%BA%BFn/client/src/pages/InventoryPage.tsx#L58-L86)):**
   - Khi `localStorage.getItem('hv_purchase_orders')` trống, state `purchaseOrders` khởi tạo mảng có sẵn 1 phiếu mẫu hardcode `id: 'po-sample-01'`, `code: 'PO-202611-001'`, `ingredientId: '005b3e15-d5ef-45fc-afac-98b98610cabf'`, `name: 'Gạo ST25 Test Kho'`, `totalAmount: 1500000`.
   - Điều này vi phạm quy định *"Không tạo dữ liệu giả, mock data hoặc hardcode số liệu"*.
2. **Hardcode con số `'0'` trên thẻ "Phiếu nhập chờ xử lý" trong `InventoryOverviewTab.tsx` ([dòng 116-118](file:///e:/H%E1%BB%87%20th%E1%BB%91ng%20qu%E1%BA%A3n%20l%C3%BD%20nh%C3%A0%20h%C3%A0ng%20v%C3%A0%20%C4%91%E1%BA%B7t%20b%C3%A0n%20tr%E1%BB%B1c%20tuy%E1%BA%BFn/client/src/components/inventory/InventoryOverviewTab.tsx#L116-L118)):**
   - Hiển thị `{loading ? '...' : '0'}` thay vì đếm số phiếu nhập đang có trạng thái `DRAFT` / `SUBMITTED` / `APPROVED`.
3. **Giá trị mặc định trong form tạo phiếu ([CreatePurchaseOrderModal.tsx:66-72](file:///e:/H%E1%BB%87%20th%E1%BB%91ng%20qu%E1%BA%A3n%20l%C3%BD%20nh%C3%A0%20h%C3%A0ng%20v%C3%A0%20%C4%91%E1%BA%B7t%20b%C3%A0n%20tr%E1%BB%B1c%20tuy%E1%BA%BFn/client/src/components/inventory/CreatePurchaseOrderModal.tsx#L66-L72)):**
   - Tên nhà cung cấp mặc định đang điền sẵn chuỗi `'Nông Sản Xanh Dalat Farm'` thay vì nạp từ danh sách nhà cung cấp hoặc `ingredient.supplier`.

---

## 5. KIỂM TRA NGHIỆP VỤ NHẬP KHO

### 5.1. State Machine thực tế của hệ thống
- **Ở tầng Backend / Database (`server/prisma/schema.prisma` & `inventory.service.ts`):**
  - Hệ thống **không có bảng `PurchaseOrder`**. Mọi giao dịch nhập kho ở Backend là giao dịch tức thời 1 bước qua `POST /api/v1/inventory/movements` với `type: 'IMPORT'`.
- **Ở tầng Frontend (`InventoryPage.tsx` & `PurchaseOrdersTab.tsx`):**
  - UI mô phỏng vòng đời 5 giai đoạn `DRAFT → SUBMITTED → APPROVED → RECEIVED → COMPLETED` (và `CANCELLED`) lưu trong `localStorage` (`hv_purchase_orders`).

### 5.2. Xác minh chi tiết từng điều kiện nghiệp vụ

| Điều kiện kiểm tra | Trạng thái | Bằng chứng mã nguồn & Phân tích |
| :--- | :---: | :--- |
| Tạo phiếu (`DRAFT` / `SUBMITTED`) không làm tăng tồn | **PASS** | `handleCreateOrder` ([InventoryPage.tsx:136-140](file:///e:/H%E1%BB%87%20th%E1%BB%91ng%20qu%E1%BA%A3n%20l%C3%BD%20nh%C3%A0%20h%C3%A0ng%20v%C3%A0%20%C4%91%E1%BA%B7t%20b%C3%A0n%20tr%E1%BB%B1c%20tuy%E1%BA%BFn/client/src/pages/InventoryPage.tsx#L136-L140)) chỉ lưu phiếu với `isInventoryUpdated: false`, không gọi API `addStockMovement`. |
| Duyệt phiếu (`APPROVED`) không làm tăng tồn | **PASS** | `handleUpdateOrderStatus(id, 'APPROVED')` ([InventoryPage.tsx:201-204](file:///e:/H%E1%BB%87%20th%E1%BB%91ng%20qu%E1%BA%A3n%20l%C3%BD%20nh%C3%A0%20h%C3%A0ng%20v%C3%A0%20%C4%91%E1%BA%B7t%20b%C3%A0n%20tr%E1%BB%B1c%20tuy%E1%BA%BFn/client/src/pages/InventoryPage.tsx#L201-L204)) chỉ chuyển trạng thái sang `'APPROVED'`, không gọi API. |
| Xác nhận nhận hàng (`RECEIVED`) mới tạo giao dịch nhập và tăng tồn | **PASS** | Chỉ khi `newStatus === 'RECEIVED'` ([InventoryPage.tsx:152-173](file:///e:/H%E1%BB%87%20th%E1%BB%91ng%20qu%E1%BA%A3n%20l%C3%BD%20nh%C3%A0%20h%C3%A0ng%20v%C3%A0%20%C4%91%E1%BA%B7t%20b%C3%A0n%20tr%E1%BB%B1c%20tuy%E1%BA%BFn/client/src/pages/InventoryPage.tsx#L152-L173)), hệ thống mới gọi `api.addStockMovement({ type: 'IMPORT', quantity: item.receivedQty, ... })`. |
| Chỉ cộng theo số lượng thực nhận (`receivedQty`) | **PASS** | Sử dụng `receivedQtyMap[i.ingredientId]` truyền vào `quantity: item.receivedQty` ([PurchaseOrdersTab.tsx:100-104](file:///e:/H%E1%BB%87%20th%E1%BB%91ng%20qu%E1%BA%A3n%20l%C3%BD%20nh%C3%A0%20h%C3%A0ng%20v%C3%A0%20%C4%91%E1%BA%B7t%20b%C3%A0n%20tr%E1%BB%B1c%20tuy%E1%BA%BFn/client/src/components/inventory/PurchaseOrdersTab.tsx#L100-L104)). |
| Request lặp lại / Hai request đồng thời không cộng tồn lần 2 | **FAIL** *(Ở tầng API `/inventory/movements`)* | Trên UI có cờ `order.isInventoryUpdated` và `processingId` khóa nút bấm. Tuy nhiên ở tầng Backend API `POST /api/v1/inventory/movements` ([inventory.service.ts:42-98](file:///e:/H%E1%BB%87%20th%E1%BB%91ng%20qu%E1%BA%A3n%20l%C3%BD%20nh%C3%A0%20h%C3%A0ng%20v%C3%A0%20%C4%91%E1%BA%B7t%20b%C3%A0n%20tr%E1%BB%B1c%20tuy%E1%BA%BFn/server/src/modules/inventory/inventory.service.ts#L42-L98)), endpoint không nhận hay kiểm tra `idempotencyKey` hoặc `referenceId` duy nhất cho giao dịch `IMPORT` (khác với luồng BOM của `order.service.ts` có kiểm tra `referenceId`). |
| Không nhận hàng vượt quá số lượng được phép | **FAIL** | Ô nhập `SL Thực nhận` ([PurchaseOrdersTab.tsx:419-431](file:///e:/H%E1%BB%87%20th%E1%BB%91ng%20qu%E1%BA%A3n%20l%C3%BD%20nh%C3%A0%20h%C3%A0ng%20v%C3%A0%20%C4%91%E1%BA%B7t%20b%C3%A0n%20tr%E1%BB%B1c%20tuy%E1%BA%BFn/client/src/components/inventory/PurchaseOrdersTab.tsx#L419-L431)) chỉ giới hạn `min="0"`, chưa giới hạn `max={item.expectedQty}` và chưa chặn khi `receivedQty > expectedQty`. |
| Transaction consistency giữa Phiếu nhập, StockMovement và Tồn NL | **PARTIAL / FAIL** | Mỗi lần gọi `addStockMovement` cho 1 nguyên liệu là 1 `prisma.$transaction` nguyên tử với `SELECT ... FOR UPDATE` ([inventory.service.ts:58-98](file:///e:/H%E1%BB%87%20th%E1%BB%91ng%20qu%E1%BA%A3n%20l%C3%BD%20nh%C3%A0%20h%C3%A0ng%20v%C3%A0%20%C4%91%E1%BA%B7t%20b%C3%A0n%20tr%E1%BB%B1c%20tuy%E1%BA%BFn/server/src/modules/inventory/inventory.service.ts#L58-L98)). Tuy nhiên khi 1 phiếu nhập trên UI có nhiều mặt hàng, Frontend gọi vòng lặp `for (const item of itemsToReceive) { await api.addStockMovement(...) }` ([InventoryPage.tsx:163-173](file:///e:/H%E1%BB%87%20th%E1%BB%91ng%20qu%E1%BA%A3n%20l%C3%BD%20nh%C3%A0%20h%C3%A0ng%20v%C3%A0%20%C4%91%E1%BA%B7t%20b%C3%A0n%20tr%E1%BB%B1c%20tuy%E1%BA%BFn/client/src/pages/InventoryPage.tsx#L163-L173)), nên nếu dòng thứ 2 lỗi thì dòng thứ 1 đã được cộng tồn. |

---

## 6. KIỂM TRA NGHIỆP VỤ XUẤT KHO

- **Chặn xuất vượt tồn khả dụng (PASS):**
  - Frontend ([StockExportTab.tsx:92-97](file:///e:/H%E1%BB%87%20th%E1%BB%91ng%20qu%E1%BA%A3n%20l%C3%BD%20nh%C3%A0%20h%C3%A0ng%20v%C3%A0%20%C4%91%E1%BA%B7t%20b%C3%A0n%20tr%E1%BB%B1c%20tuy%E1%BA%BFn/client/src/components/inventory/StockExportTab.tsx#L92-L97)): Kiểm tra `if (exportQty > availableStock)` và chặn submit ngay trên form.
  - Backend ([inventory.service.ts:61-81](file:///e:/H%E1%BB%87%20th%E1%BB%91ng%20qu%E1%BA%A3n%20l%C3%BD%20nh%C3%A0%20h%C3%A0ng%20v%C3%A0%20%C4%91%E1%BA%B7t%20b%C3%A0n%20tr%E1%BB%B1c%20tuy%E1%BA%BFn/server/src/modules/inventory/inventory.service.ts#L61-L81)): Khóa dòng bằng `SELECT id, name, unit, "currentStock", "costPrice" FROM "Ingredient" WHERE id = ... FOR UPDATE`, tính `newBalance = Number(freshIng.currentStock) + delta`, và nếu `newBalance < 0` ném `BadRequestError` (*"Số lượng xuất kho vượt quá số lượng tồn hiện có trong kho"*).
  - Kiểm thử tự động: `tests/bom_inventory_lifecycle.test.ts` (*"Xuất kho vượt quá số lượng tồn bị từ chối và bảo toàn số dư kho"*) — **PASS**.
- **Hai request xuất đồng thời không tạo tồn âm (PASS):**
  - Nhờ khóa độc quyền `FOR UPDATE` trong `prisma.$transaction`, hai request xuất kho đồng thời trên PostgreSQL sẽ xếp hàng tuần tự tại dòng nguyên liệu; request thứ hai đọc `currentStock` mới sau khi request thứ nhất commit và bị từ chối nếu không đủ tồn.
- **Phân loại xuất chế biến và xuất hủy (PASS):**
  - Có 2 enum tách biệt trong PostgreSQL: `EXPORT_RECIPE` (Xuất chế biến) và `EXPORT_SPOILAGE` (Xuất hủy hàng hỏng / hết hạn).
- **Lịch sử, người thực hiện và chi nhánh (PARTIAL):**
  - Lưu thời gian (`createdAt`), lý do kèm tên chi nhánh (`reason: "... [Chi nhánh Quận 1]"`). Tuy nhiên trường `createdById` trong bảng `InventoryMovement` chưa được `inventoryController.addMovement` gán từ `req.user.userId`, nên bảng xuất kho chưa hiển thị cột "Người thực hiện".

---

## 7. KIỂM TRA NGHIỆP VỤ KIỂM KÊ KHO

- **Tính đúng chênh lệch (PASS):**
  - Tại [StockAuditTab.tsx:58-59](file:///e:/H%E1%BB%87%20th%E1%BB%91ng%20qu%E1%BA%A3n%20l%C3%BD%20nh%C3%A0%20h%C3%A0ng%20v%C3%A0%20%C4%91%E1%BA%B7t%20b%C3%A0n%20tr%E1%BB%B1c%20tuy%E1%BA%BFn/client/src/components/inventory/StockAuditTab.tsx#L58-L59): `currentStock = Number(selectedIng.currentStock)`, `difference = Number((actualCount - currentStock).toFixed(2))`.
- **Không cập nhật tồn trước khi xác nhận (PASS):**
  - Việc thay đổi `actualCount` trên giao diện chỉ cập nhật state hiển thị so sánh 3 cột (Tồn hệ thống — Thực tế đếm — Chênh lệch). Chỉ khi nhấn nút submit form và thỏa điều kiện `canAdjust && difference !== 0`, hệ thống mới gọi API.
- **Ghi nhận điều chỉnh đúng công thức và lưu vết (PASS):**
  - Gửi `type: 'ADJUSTMENT'`, `quantity: difference`, và ghi rõ tồn trước, tồn thực tế, lý do và chi nhánh vào `reason`:
    `[Biên bản kiểm kê] ${reason.trim()} (Tồn cũ: ${currentStock}, Thực tế: ${actualCount}) [${branchName}]`.
  - Được kiểm chứng bởi test `"Công thức bảo toàn: Tồn mới = Tồn cũ + Delta (IMPORT, EXPORT, ADJUSTMENT)"` trong `tests/bom_inventory_lifecycle.test.ts` — **PASS**.

---

## 8. KIỂM TRA ĐỊNH LƯỢNG MÓN ĂN (BOM) VÀ TÍCH HỢP KDS

| Tiêu chí kiểm tra | Kết quả | Bằng chứng thực tế |
| :--- | :---: | :--- |
| Liên kết `RecipeItem` và đơn vị nguyên liệu | **PASS** | `RecipeItem` có khóa duy nhất `@@unique([menuItemId, ingredientId])` ([schema.prisma:483](file:///e:/H%E1%BB%87%20th%E1%BB%91ng%20qu%E1%BA%A3n%20l%C3%BD%20nh%C3%A0%20h%C3%A0ng%20v%C3%A0%20%C4%91%E1%BA%B7t%20b%C3%A0n%20tr%E1%BB%B1c%20tuy%E1%BA%BFn/server/prisma/schema.prisma#L483)), lấy `unit` nhất quán từ `Ingredient`. |
| Tính số suất có thể chế biến trên UI | **PASS** | [RecipeBOMTab.tsx:95-112](file:///e:/H%E1%BB%87%20th%E1%BB%91ng%20qu%E1%BA%A3n%20l%C3%BD%20nh%C3%A0%20h%C3%A0ng%20v%C3%A0%20%C4%91%E1%BA%B7t%20b%C3%A0n%20tr%E1%BB%B1c%20tuy%E1%BA%BFn/client/src/components/inventory/RecipeBOMTab.tsx#L95-L112) tính `Math.floor(stock / needed)` cho từng nguyên liệu trong công thức và lấy giá trị nhỏ nhất (`minPossible`). |
| KDS đọc tồn mới sau khi nhận hàng & chặn nấu khi thiếu nguyên liệu | **PASS** | [order.service.ts:360-384](file:///e:/H%E1%BB%87%20th%E1%BB%91ng%20qu%E1%BA%A3n%20l%C3%BD%20nh%C3%A0%20h%C3%A0ng%20v%C3%A0%20%C4%91%E1%BA%B7t%20b%C3%A0n%20tr%E1%BB%B1c%20tuy%E1%BA%BFn/server/src/modules/orders/order.service.ts#L360-L384) đọc trực tiếp `"currentStock"` mới nhất từ bảng `"Ingredient"` bằng `SELECT ... FOR UPDATE`; nếu `< neededQty` thì ném `BadRequestError` và giữ nguyên trạng thái `PENDING`. |
| Xác nhận chế biến (`COOKING`) trừ kho đúng 1 lần (Idempotency) | **PASS** | [order.service.ts:349-356](file:///e:/H%E1%BB%87%20th%E1%BB%91ng%20qu%E1%BA%A3n%20l%C3%BD%20nh%C3%A0%20h%C3%A0ng%20v%C3%A0%20%C4%91%E1%BA%B7t%20b%C3%A0n%20tr%E1%BB%B1c%20tuy%E1%BA%BFn/server/src/modules/orders/order.service.ts#L349-L356) kiểm tra `referenceId = order-item:${currentItem.id}:${recipe.ingredientId}` trong `InventoryMovement` trước khi trừ. Test: `"Chống trừ lặp (Idempotency Deduplication)"` — **PASS**. |
| Hai yêu cầu chế biến đồng thời / Nguyên liệu dùng chung không làm âm kho hoặc Deadlock | **PASS** | [order.service.ts:343-345](file:///e:/H%E1%BB%87%20th%E1%BB%91ng%20qu%E1%BA%A3n%20l%C3%BD%20nh%C3%A0%20h%C3%A0ng%20v%C3%A0%20%C4%91%E1%BA%B7t%20b%C3%A0n%20tr%E1%BB%B1c%20tuy%E1%BA%BFn/server/src/modules/orders/order.service.ts#L343-L345) sắp xếp `sortedRecipes` theo `ingredientId` tăng dần trước khi `FOR UPDATE`. Test: `"Hai đơn đồng thời cùng tiêu thụ một mặt hàng nguyên liệu bảo toàn chính xác tổng lượng trừ kho"` — **PASS**. |
| Hủy món sau khi đã nấu chuyển sang hao hụt (`EXPORT_SPOILAGE`) | **PASS** | [order.service.ts:407-418](file:///e:/H%E1%BB%87%20th%E1%BB%91ng%20qu%E1%BA%A3n%20l%C3%BD%20nh%C3%A0%20h%C3%A0ng%20v%C3%A0%20%C4%91%E1%BA%B7t%20b%C3%A0n%20tr%E1%BB%B1c%20tuy%E1%BA%BFn/server/src/modules/orders/order.service.ts#L407-L418) chuyển movement từ `EXPORT_RECIPE` sang `EXPORT_SPOILAGE`. |

---

## 9. KIỂM TRA PHÂN QUYỀN RBAC VÀ BRANCH SCOPE

### 9.1. Ma trận RBAC trên Backend API & Frontend UI cho 8 vai trò

| Vai trò | Xem tồn kho & thẻ kho (`GET /inventory/*`) | Nhập / Xuất / Kiểm kê (`POST /inventory/movements`) | Sửa công thức BOM (`POST/DELETE /menu/items/:id/recipes`) | Truy cập route `/inventory` trên UI | Bằng chứng kiểm thử |
| :--- | :---: | :---: | :---: | :---: | :--- |
| `SUPER_ADMIN` | **200 OK** (`*`) | **201 Created** (`*`) | **200 OK** (`*`) | Cho phép | `rbac_matrix.test.ts` PASS |
| `MANAGER` | **200 OK** (`inventory.read`) | **201 Created** (`inventory.receive/issue/adjust`) | **200 OK** (`menu.manage`) | Cho phép | `rbac_matrix.test.ts`, `menu_bom.test.ts` PASS |
| `INVENTORY_MANAGER` | **200 OK** (`inventory.read`) | **201 Created** (`inventory.receive/issue/adjust`) | **403 Forbidden** *(chỉ xem BOM qua `GET`)* | Cho phép | `rbac_matrix.test.ts`, `navigation_matrix.test.ts` PASS |
| `CHEF` | **200 OK** (`inventory.read`) | **403 Forbidden** *(không có `receive/issue/adjust`)* | **200 OK** (`kitchen.update_status`) | Chặn trên menu & route `/inventory` | `rbac_matrix.test.ts`, `menu_bom.test.ts` PASS |
| `CASHIER` | **403 Forbidden** | **403 Forbidden** | **403 Forbidden** | Chặn (`ProtectedRoute` + `hasInventoryPermission`) | `rbac_matrix.test.ts` PASS |
| `WAITER` | **403 Forbidden** | **403 Forbidden** | **403 Forbidden** | Chặn | `rbac_matrix.test.ts`, `menu_bom.test.ts` PASS |
| `RECEPTIONIST` | **403 Forbidden** | **403 Forbidden** | **403 Forbidden** | Chặn | `rbac_matrix.test.ts` PASS |
| `CUSTOMER` | **403 Forbidden** | **403 Forbidden** | **403 Forbidden** | Chặn | `rbac_matrix.test.ts`, `menu_bom.test.ts` PASS |

### 9.2. Kiểm tra Branch Scope (Cô lập dữ liệu kho theo chi nhánh) — **FAIL (Giới hạn Schema)**
- Trong [server/prisma/schema.prisma](file:///e:/H%E1%BB%87%20th%E1%BB%91ng%20qu%E1%BA%A3n%20l%C3%BD%20nh%C3%A0%20h%C3%A0ng%20v%C3%A0%20%C4%91%E1%BA%B7t%20b%C3%A0n%20tr%E1%BB%B1c%20tuy%E1%BA%BFn/server/prisma/schema.prisma#L457-L501), hai bảng `Ingredient` và `InventoryMovement` **không có cột `branchId`**.
- Tại Backend [inventory.service.ts](file:///e:/H%E1%BB%87%20th%E1%BB%91ng%20qu%E1%BA%A3n%20l%C3%BD%20nh%C3%A0%20h%C3%A0ng%20v%C3%A0%20%C4%91%E1%BA%B7t%20b%C3%A0n%20tr%E1%BB%B1c%20tuy%E1%BA%BFn/server/src/modules/inventory/inventory.service.ts#L7-L40), `getIngredients()` và `getMovements()` trả về danh sách nguyên liệu chung của toàn hệ thống mà không lọc theo `branchId` của người dùng đăng nhập.
- Trên giao diện Frontend, tên chi nhánh của user (`user.branch.name`) được hiển thị trên thẻ thông tin và ghi kèm vào chuỗi `reason` khi tạo giao dịch, nhưng dữ liệu tồn kho giữa `branch-001` (Quận 1) và `branch-002` (Quận 3) chưa được tách biệt ở cấp độ cơ sở dữ liệu.

---

## 10. KIỂM TRA GIAO DIỆN (SIMPLE BUSINESS UI) VÀ RESPONSIVE

- **Bảng màu & Design Tokens (PASS):**
  - Background: `#F7F7F7`
  - Content / Card / Table: `#FFFFFF`
  - Border: `#E5E5E5`
  - Text chính: `#292929` | Text phụ: `#777777`
  - Primary Action: `#8F2635` (Hover `#78202C`)
  - Status badges: Thành công `#27834A`, Cảnh báo `#D69A24`, Lỗi/Hết hàng `#C73535`
- **Typography & Bo góc (PASS):**
  - Sử dụng font `Inter`, cỡ chữ bảng/nội dung `13px` (`text-[13px]`, `text-xs`), tiêu đề trang `20px–22px` (`text-xl sm:text-[22px]`).
  - Bo góc `rounded` (4px), đã loại bỏ hoàn toàn các card `rounded-3xl`, không dùng logo, không hình hoa sen, không gradient, không glassmorphism, không biểu đồ giả.
- **Responsive Desktop / Tablet / Mobile (PASS):**
  - Các lưới thẻ sử dụng `grid-cols-1 sm:grid-cols-2 lg:grid-cols-5` và `grid-cols-1 lg:grid-cols-12`.
  - Thanh sub-tabs và toàn bộ các bảng dữ liệu đều bọc `overflow-x-auto`, không làm vỡ khung `AppLayout.tsx`.

---

## 11. BẰNG CHỨNG BUILD VÀ TEST THỰC TẾ (BUILD / TEST EVIDENCE)

### 11.1. Xác minh cô lập Database trước và trong khi chạy Test
- Trong `tests/db_isolation.test.ts` (dòng 16-20) và `tests/db_safety_guard.test.ts` (dòng 51-53), truy vấn SQL thực tế `SELECT current_database();` được thực thi trên kết nối Prisma và xác nhận kết quả trả về chính xác là **`restaurant_test_db`**.
- Mọi test suite đều in guard log xác nhận:
  ```text
  🛡️ [VITEST DB ISOLATION GUARD] Test runner active DB: postgresql://postgres:****@localhost:5432/restaurant_test_db?schema=public
  ```

### 11.2. Kết quả chạy lệnh thực tế trong phiên kiểm toán

1. **Frontend Build (`npm run build:client`):**
   - **Exit code:** `0` (`BUILD_CLIENT_EXIT=0`)
   - **Thời gian:** `15.63s` (`tsc && vite build`, 2447 modules transformed, bundle `InventoryPage-2TTV6Cow.js` 103.98 kB).

2. **Backend Build (`npm run build:server`):**
   - **Exit code:** `0` (`BUILD_SERVER_EXIT=0`)
   - **Chi tiết:** `tsc` biên dịch sạch, 0 lỗi TypeScript.

3. **Backend Test Suite (`npm run test:server`):**
   - **Exit code:** `0` (`TEST_SERVER_EXIT=0`)
   - **Tổng số Test Files:** **20 passed (20)**
   - **Tổng số Tests:** **230 passed (230)**, **0 failed**, **0 skipped**
   - **Thời gian chạy:** `33.23s` (Start at 21:21:25)
   - **Các test suite kiểm chứng trực tiếp các khía cạnh trọng tâm:**
     - **Idempotency & Concurrency & BOM/KDS:** `tests/bom_inventory_lifecycle.test.ts` (11 tests PASS — kiểm tra trừ kho BOM khi `COOKING`, chống trừ lặp idempotency, chặn tồn kho âm, công thức bảo toàn `IMPORT`/`EXPORT`/`ADJUSTMENT`, 2 request đồng thời trên cùng `OrderItem`, và 2 đơn hàng đồng thời cùng tiêu thụ 1 nguyên liệu chung với `SELECT ... FOR UPDATE`).
     - **RBAC Backend Enforcement:** `tests/rbac_matrix.test.ts` (38 tests PASS) & `tests/rbac.test.ts` (11 tests PASS) & `tests/menu_bom.test.ts` (6 tests PASS).
     - **Navigation & Role Scoping:** `tests/navigation_matrix.test.ts` (31 tests PASS).
     - **DB Isolation & Safety Guard:** `tests/db_isolation.test.ts` (6 tests PASS) & `tests/db_safety_guard.test.ts` (6 tests PASS).

---

## 12. CÁC VẤN ĐỀ CÒN TỒN TẠI (OPEN ISSUES)

1. **[UI - Hardcode Fallback PO]:** `InventoryPage.tsx` (dòng 58-86) khởi tạo state `purchaseOrders` với 1 phiếu nhập mẫu hardcode (`PO-202611-001` - `Gạo ST25 Test Kho`) khi `localStorage` trống.
2. **[UI - Hardcode Metric `'0'`]:** `InventoryOverviewTab.tsx` (dòng 117) hiển thị cứng `'0'` cho chỉ số "Phiếu nhập chờ xử lý" thay vì tính động từ danh sách phiếu nhập.
3. **[UI - Giới hạn `slice(0, 30)` khi tra cứu BOM ngược]:** `IngredientDetailModal.tsx` (dòng 64) chỉ quét 30 món ăn đầu tiên (`allItems.slice(0, 30)`), dẫn tới bỏ sót 20 món ăn còn lại khi xem tab "Món ăn sử dụng trong BOM" của một nguyên liệu. Tương tự, dropdown lọc nguyên liệu trong `InventoryMovementsTab.tsx` (dòng 126) đang cắt `ingredients.slice(0, 50)`.
4. **[UI - Thiếu một số bộ lọc & cột phụ theo đặc tả]:**
   - `IngredientListTab.tsx`: Đã phân nhóm nguyên liệu trên bảng nhưng chưa có dropdown lọc theo Nhóm nguyên liệu; chưa có form Thêm/Sửa nguyên liệu.
   - `PurchaseOrdersTab.tsx`: Chưa có bộ lọc Khoảng thời gian (từ ngày - đến ngày) và chưa chặn giới hạn trên khi nhập `SL Thực nhận > SL Đặt`.
   - `InventoryMovementsTab.tsx` & `StockExportTab.tsx`: Chưa hiển thị cột "Người thực hiện" và "Mã giao dịch" (do Backend chưa lưu `req.user.userId` vào `InventoryMovement.createdById`).

---

## 13. RỦI RO KIẾN TRÚC & NGHIỆP VỤ CẦN XỬ LÝ Ở GIAI ĐOẠN SAU

1. **Chưa có bảng `PurchaseOrder` trong PostgreSQL:**
   - Toàn bộ vòng đời phiếu nhập (`DRAFT → SUBMITTED → APPROVED → RECEIVED → COMPLETED`) hiện đang lưu trên `localStorage` của trình duyệt; chỉ khi bấm "Xác nhận nhận hàng" thì các dòng nguyên liệu mới được ghi xuống PostgreSQL qua `POST /api/v1/inventory/movements`. Nếu đăng nhập trên thiết bị/tab khác, danh sách phiếu nháp/chờ duyệt sẽ không đồng bộ qua Database.
2. **Nhận hàng nhiều nguyên liệu chưa gom trong 1 Transaction duy nhất:**
   - Khi nhận 1 phiếu nhập có $N$ nguyên liệu, Frontend gọi tuần tự $N$ request `POST /api/v1/inventory/movements`. Nếu request thứ $k$ gặp lỗi mạng, $k-1$ nguyên liệu đầu đã được cộng tồn nhưng phiếu chưa chuyển sang `COMPLETED`.
3. **Chưa phân tách tồn kho theo `branchId` ở tầng Database Schema:**
   - Bảng `Ingredient` và `InventoryMovement` chưa có trường `branchId`, dẫn đến các chi nhánh đang đọc và trừ chung một kho nguyên liệu tập trung.

---

## 14. KẾT LUẬN NGHIỆM THU

- **Trạng thái nghiệm thu:** **CONDITIONAL PASS (ĐẠT CÓ ĐIỀU KIỆN — KHÔNG GHI NHẬN HOÀN THÀNH 100%)**
- **Đánh giá tổng kết:**
  - Giao diện `/inventory` đã được thiết kế lại sạch sẽ, tuân thủ đúng chuẩn **Simple Business UI** (`#F7F7F7`, `#FFFFFF`, `#E5E5E5`, `#292929`, `#8F2635`, font `Inter`, radius 4–6px), không phá vỡ `AppLayout` hay các module khác.
  - Các nghiệp vụ cốt lõi về bảo toàn tồn kho tại Backend (khóa dòng `SELECT ... FOR UPDATE`, chặn xuất âm, trừ kho tự động theo BOM khi KDS nấu món, chống trừ lặp idempotency, cân chỉnh kiểm kê `ADJUSTMENT`, và phân quyền RBAC 8 vai trò) đều hoạt động chính xác và vượt qua **230/230 bài kiểm thử tự động** trên `restaurant_test_db`.
  - Tuy nhiên, để đạt mức hoàn thiện 100% ở phiên bản kế tiếp, cần loại bỏ bản ghi mẫu `po-sample-01` và số `'0'` hardcode trên UI, bỏ giới hạn `slice(0, 30)` khi quét BOM trong modal chi tiết nguyên liệu, và (khi được phép mở rộng Backend/Schema) bổ sung bảng `PurchaseOrder` cùng cột `branchId` cho `Ingredient`.

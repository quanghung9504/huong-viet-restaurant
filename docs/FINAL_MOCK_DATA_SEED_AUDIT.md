# BÁO CÁO KIỂM TOÁN NGHIỆM THU CUỐI CÙNG — MOCK DATA & POSTGRESQL SEED
# (FINAL READ-ONLY ACCEPTANCE AUDIT)

**Dự án:** Hệ thống Quản lý Nhà hàng & Đặt bàn Trực tuyến Hương Việt  
**Base Checkpoint:** `e4fe117` | **Head Commit:** `6a0d1aa`  
**Ngày thực hiện kiểm toán:** 16/11/2026  
**Chế độ thực thi:** **READ-ONLY AUDIT** (Không sửa đổi mã nguồn, không sửa đổi database, không commit, không push)

---

## 1. Seed Safety Audit (Kiểm Toán An Toàn Kịch Bản Seed)

### 1.1. Cấu hình tự động chạy (`SEED_ON_START`)
- **Tập tin kiểm tra:** [server/src/server.ts](file:///e:/H%E1%BB%87%20th%E1%BB%91ng%20qu%E1%BA%A3n%20l%C3%BD%20nh%C3%A0%20h%C3%A0ng%20v%C3%A0%20%C4%91%E1%BA%B7t%20b%C3%A0n%20tr%E1%BB%B1c%20tuy%E1%BA%BFn/server/src/server.ts#L25-L40)
- **Cơ chế kích hoạt:** 
  ```typescript
  if (process.env.SEED_ON_START === 'true') {
    if (process.env.NODE_ENV === 'production') {
      logger.warn('⚠️ [AUTO-SEED SKIPPED] Bỏ qua auto-seed vì hệ thống đang chạy trong môi trường Production.');
    } else { ... }
  }
  ```
- **Đánh giá:** 
  - `SEED_ON_START` mặc định là `undefined` / `false`. Không tự ý chạy khi không có cờ môi trường tường minh.
  - Khi `NODE_ENV === 'production'`, hệ thống có chốt chặn cứng (`Production Guard`) từ chối khởi chạy seed tự động.

### 1.2. Tính bất biến đối với dữ liệu thực tế (`Upsert Safety`)
- **Tập tin kiểm tra:** [server/prisma/seed.js](file:///e:/H%E1%BB%87%20th%E1%BB%91ng%20qu%E1%BA%A3n%20l%C3%BD%20nh%C3%A0%20h%C3%A0ng%20v%C3%A0%20%C4%91%E1%BA%B7t%20b%C3%A0n%20tr%E1%BB%B1c%20tuy%E1%BA%BFn/server/prisma/seed.js)
- **Phương thức ghi:** 100% các câu lệnh khởi tạo đều sử dụng phương thức `prisma.<model>.upsert()`.
- **Cấu hình `update`:**
  - Đối với `Restaurant`, `Branch`, `Area`, `RestaurantTable`, `MenuCategory`, `MenuItem`, `Supplier`, `Ingredient`, `Voucher`: Khối `update` được cấu hình rỗng: `update: {}`. Do đó, nếu dữ liệu đã tồn tại hoặc đã được người dùng chỉnh sửa trong quá trình vận hành, kịch bản seed **tuyệt đối không ghi đè** bất kỳ trường dữ liệu nào.
  - Đối với 9 tài khoản mẫu (`User` & `EmployeeProfile`): Khối `update` chỉ đồng bộ lại `role`, `fullName` và `branchId` chuẩn định dạng UAT để đảm bảo tính sẵn sàng của tài khoản kiểm thử, không can thiệp vào các tài khoản khách hàng thật hay nhân viên khác.

### 1.3. Bảo mật mật khẩu & Tách biệt dữ liệu
- Mật khẩu các tài khoản nhân sự mẫu được mã hóa một chiều an toàn bằng chuẩn **bcrypt** (`Admin@123456` qua `bcryptjs.hashSync('Admin@123456', 10)`).
- Dữ liệu demo sử dụng tiền tố và mã định danh tách biệt (`HV-Q1`, `EMP-MGR-01`, `B01-B05`, `KV-01`,...).

### 1.4. Kiểm tra phá hủy dữ liệu (Destructive Statements Check)
- Quét toàn bộ `server/prisma/seed.js`: **0 lệnh `DELETE`**, **0 lệnh `TRUNCATE`**, **0 lệnh `DROP`**.
- Kịch bản hoàn toàn không chứa bất kỳ hành vi xóa hay reset cơ sở dữ liệu.

> [!NOTE] Khuyến nghị tăng cường:
> Khuyến nghị bổ sung thêm dòng kiểm tra `if (process.env.NODE_ENV === 'production') { console.error('Aborted on Production'); process.exit(0); }` trực tiếp ở đầu hàm `main()` của `seed.js` để bảo vệ bổ sung khi người dùng gõ lệnh thủ công `node prisma/seed.js` trên máy chủ production.

---

## 2. Data Integrity Audit (Kiểm Toán Tính Toàn Vẹn Dữ Liệu)

Kiểm tra trực tiếp trên `restaurant_test_db`:

| Mục kiểm tra | Kết quả thực tế | Tiêu chuẩn kỹ thuật | Đánh giá |
| :--- | :---: | :---: | :---: |
| **MenuItem & Category** | 211 món ăn / 0 món mồ côi | Tất cả món ăn đều liên kết khóa ngoại hợp lệ với `MenuCategory` | ✅ ĐẠT |
| **Đơn vị tính Ingredient** | Nhất quán: `kg`, `g`, `gói`, `con`, `xấp`, `lít`, `quả` | Không có đơn vị tính dị biệt hoặc null | ✅ ĐẠT |
| **Liên kết RecipeItem (BOM)** | 154 liên kết / 0 broken link | 100% `RecipeItem` trỏ đúng `menuItemId` và `ingredientId` tồn tại | ✅ ĐẠT |
| **Trùng lặp nguyên liệu trong cùng BOM** | 0 trường hợp trùng | Không có món nào chứa 2 bản ghi cùng 1 `ingredientId` | ✅ ĐẠT |
| **Quan hệ Branch - Area - Table** | 10 bàn / 3 khu vực / 2 chi nhánh | 0 bàn ăn thiếu khu vực (`areaId`) hoặc chi nhánh (`branchId`) | ✅ ĐẠT |
| **8 Vai trò tài khoản** | Đầy đủ 8 vai trò chính quy | `SUPER_ADMIN`, `MANAGER`, `RECEPTIONIST`, `WAITER`, `CHEF`, `CASHIER`, `INVENTORY_MANAGER`, `CUSTOMER` | ✅ ĐẠT |
| **Tính Idempotent (Seed lần 2)** | 0.39 giây, 0 duplicate key | Chạy lại nhiều lần không sinh bản ghi nhân bản | ✅ ĐẠT |

---

## 3. Mock Data Audit (Kiểm Toán Đối Chiếu `docs/mocklog.md`)

Đối chiếu chi tiết với tài liệu kiểm toán [docs/mocklog.md](file:///e:/H%E1%BB%87%20th%E1%BB%91ng%20qu%E1%BA%A3n%20l%C3%BD%20nh%C3%A0%20h%C3%A0ng%20v%C3%A0%20%C4%91%E1%BA%B7t%20b%C3%A0n%20tr%E1%BB%B1c%20tuy%E1%BA%BFn/docs/mocklog.md):

### 3.1. Phân bổ số lượng trạng thái:
- **Tổng số vị trí phát hiện:** **164 vị trí** (trên 24 files).
- **`CONVERTED_TO_SEED` (152 vị trí - STT 1–152):**
  - Toàn bộ các cơ chế fallback `inMemoryDB` trong các service (`auth`, `branches`, `inventory`, `invoice`, `menu`, `order`, `promotions`, `reports`, `reservation`, `session`, `shifts`, `tables`, `users`) đã được chuẩn hóa dữ liệu mẫu vào PostgreSQL Seed (`server/prisma/seed.js`). Trong môi trường vận hành chuẩn, các service này truy vấn 100% qua Prisma Client vào PostgreSQL.
- **`FIXED` (3 vị trí - STT 153–155):**
  - Tại [forecast.service.ts](file:///e:/H%E1%BB%87%20th%E1%BB%91ng%20qu%E1%BA%A3n%20l%C3%BD%20nh%C3%A0%20h%C3%A0ng%20v%C3%A0%20%C4%91%E1%BA%B7t%20b%C3%A0n%20tr%E1%BB%B1c%20tuy%E1%BA%BFn/server/src/modules/forecasts/forecast.service.ts): Xóa bỏ chuỗi doanh thu và lượng khách giả định; thay thế bằng truy vấn `prisma.invoice` (status=`PAID`) và tính toán nhu cầu nguyên liệu từ `prisma.ingredient`.
- **`REPLACED_WITH_API` (5 vị trí - STT 160–164):**
  - [MenuPage.tsx](file:///e:/H%E1%BB%87%20th%E1%BB%91ng%20qu%E1%BA%A3n%20l%C3%BD%20nh%C3%A0%20h%C3%A0ng%20v%C3%A0%20%C4%91%E1%BA%B7t%20b%C3%A0n%20tr%E1%BB%B1c%20tuy%E1%BA%BFn/client/src/pages/MenuPage.tsx): Kết nối API `api.getMenuItems()` & `api.getMenuCategories()`.
  - [ReceptionPage.tsx](file:///e:/H%E1%BB%87%20th%E1%BB%91ng%20qu%E1%BA%A3n%20l%C3%BD%20nh%C3%A0%20h%C3%A0ng%20v%C3%A0%20%C4%91%E1%BA%B7t%20b%C3%A0n%20tr%E1%BB%B1c%20tuy%E1%BA%BFn/client/src/pages/ReceptionPage.tsx): Xóa 3 món ăn hardcode tĩnh; hiển thị món gọi thực tế từ phiên phục vụ `ServiceSession`.
  - [ReservationPage.tsx](file:///e:/H%E1%BB%87%20th%E1%BB%91ng%20qu%E1%BA%A3n%20l%C3%BD%20nh%C3%A0%20h%C3%A0ng%20v%C3%A0%20%C4%91%E1%BA%B7t%20b%C3%A0n%20tr%E1%BB%B1c%20tuy%E1%BA%BFn/client/src/pages/ReservationPage.tsx): Tải danh sách món đặt trước trực tiếp từ API.
- **`INTENTIONALLY_RETAINED` (4 vị trí - STT 156–159):**
  1. `client/src/components/home/HomeHeroSlideshow.tsx:21`: 10 slide ảnh banner tiếp thị trang chủ.
  2. `client/src/pages/HomePage.tsx:188`: 4 thẻ giới thiệu món ăn tiêu biểu trên landing page.
  3. `client/src/pages/HomePage.tsx:263`: 3 khối giới thiệu kiến trúc không gian nhà hàng.
  4. `client/src/pages/LoginPage.tsx:38`: Thẻ nút bấm hỗ trợ đăng nhập nhanh 1-chạm cho 8 vai trò phục vụ UAT.

### 3.2. Đánh giá 4 vị trí giữ lại:
Cả 4 vị trí đều là nội dung trình bày giao diện (UI Presentation) và tiện ích kiểm thử UAT. Không có bất kỳ vị trí nào can thiệp vào tính toán hóa đơn, thanh toán, kho hàng, bảo mật hoặc luồng nghiệp vụ vận hành thực tế.

---

## 4. Inventory & KDS Business Verification (Kiểm Tra Nghiệp Vụ Kho & Bếp)

Kiểm tra luồng xử lý tại [order.service.ts](file:///e:/H%E1%BB%87%20th%E1%BB%91ng%20qu%E1%BA%A3n%20l%C3%BD%20nh%C3%A0%20h%C3%A0ng%20v%C3%A0%20%C4%91%E1%BA%B7t%20b%C3%A0n%20tr%E1%BB%B1c%20tuy%E1%BA%BFn/server/src/modules/orders/order.service.ts) và [inventory.service.ts](file:///e:/H%E1%BB%87%20th%E1%BB%91ng%20qu%E1%BA%A3n%20l%C3%BD%20nh%C3%A0%20h%C3%A0ng%20v%C3%A0%20%C4%91%E1%BA%B7t%20b%C3%A0n%20tr%E1%BB%B1c%20tuy%E1%BA%BFn/server/src/modules/inventory/inventory.service.ts):

1. **Khóa dữ liệu chống Race Condition / Deadlock:**
   - Trong giao dịch trừ kho theo BOM (`shouldDeductBOM`), danh sách nguyên liệu được sắp xếp theo thứ tự khóa tăng dần: `sortedRecipes = [...recipeItems].sort((a, b) => a.ingredientId.localeCompare(b.ingredientId))`.
   - Sử dụng cơ chế khóa bi quan cấp dòng: `SELECT ... FOR UPDATE` trên bảng `Ingredient`.
2. **Ngăn chặn xuất kho âm:**
   - Hệ thống kiểm tra số dư: `if (newBalance < 0) throw new BadRequestError(...)`. Bếp trưởng không thể chuyển trạng thái nấu nếu kho không đủ nguyên liệu định mức.
3. **Chống trùng lặp trừ kho (Idempotency):**
   - Sử dụng khóa đối chiếu duy nhất `referenceId: order-item:${currentItem.id}:${recipe.ingredientId}`.
   - Nếu bản ghi biến động kho loại `EXPORT_RECIPE` với khóa này đã tồn tại, hệ thống không thực hiện trừ kho lặp lại.
4. **Xử lý phế phẩm khi hủy món (Waste / Spoilage Tracking):**
   - Khi món ăn bị hủy sau khi bếp đã bắt đầu nấu (`COOKING`, `READY`, `SERVED`), hệ thống chuyển đổi phân loại biến động kho từ `EXPORT_RECIPE` sang `EXPORT_SPOILAGE` kèm lý do cụ thể, bảo toàn lịch sử hao hụt thực tế.
5. **Đồng bộ đơn vị tính & Chi nhánh:**
   - Nguyên liệu và công thức định lượng sử dụng đơn vị tính đồng nhất.
   - Các biến động kho liên kết chính xác với `branchId` của phiên phục vụ tương ứng.

---

## 5. Git Audit (Kiểm Toán Trạng Thái Git)

### 5.1. Lịch sử commit gần nhất (`git log -5 --oneline`)
```
6a0d1aa fix(auth): isolate multi-tab sessions and socket authentication
e4fe117 feat(v2.0): complete continuous improvement loop v2.0 (business integrity, security, kds lifecycle, branch isolation, 230 tests pass)
e85cc3d feat: complete Restaurant Management & Online Table Reservation System
```

### 5.2. Danh sách file thay đổi chưa commit (`git status` & `git diff --name-only`)
Có **10 files** đã theo dõi bị thay đổi trong working directory (chưa `git add`, chưa `git commit`):
1. `client/src/components/Navbar.tsx`
2. `client/src/config/navigationConfig.ts`
3. `client/src/pages/MenuPage.tsx`
4. `client/src/pages/ReceptionPage.tsx`
5. `client/src/pages/ReservationPage.tsx`
6. `server/package.json`
7. `server/src/lib/permissions.ts`
8. `server/src/modules/forecasts/forecast.service.ts`
9. `server/src/server.ts`
10. `server/tests/navigation_matrix.test.ts`

Có **2 files mới** chưa theo dõi (untracked):
11. `docs/mocklog.md`
12. `server/prisma/seed.js`

### 5.3. Thống kê sai khác (`git diff --stat`)
```
 client/src/components/Navbar.tsx                 |  41 ++++-
 client/src/config/navigationConfig.ts            |   7 +
 client/src/pages/MenuPage.tsx                    |  47 +++---
 client/src/pages/ReceptionPage.tsx               | 204 +++++++++++++++--------
 client/src/pages/ReservationPage.tsx             |  21 ++-
 server/package.json                              |   2 +-
 server/src/lib/permissions.ts                    |   1 +
 server/src/modules/forecasts/forecast.service.ts |  73 +++++++-
 server/src/server.ts                             |  19 +++
 server/tests/navigation_matrix.test.ts           |   2 +-
 10 files changed, 309 insertions(+), 108 deletions(-)
```
- **Xác nhận:** Toàn bộ 12 files trên đều đang ở trạng thái **UNCOMMITTED / UNSTAGED**. Không có bất kỳ lệnh commit hay push nào được thực hiện trong quá trình kiểm toán.

---

## 6. Database Safety Audit (Kiểm Toán An Toàn Cơ Sở Dữ Liệu)

Kiểm tra số liệu thực tế qua câu lệnh `SELECT current_database()`:

| Bảng nghiệp vụ | Checkpoint e4fe117 | Hiện tại (`restaurant_db`) | Biến động (Delta) | Hiện tại (`restaurant_test_db`) |
| :--- | :---: | :---: | :---: | :---: |
| `Restaurant` | 1 | 1 | **0** | 1 |
| `Branch` | 2 | 2 | **0** | 2 |
| `Area` | 3 | 3 | **0** | 3 |
| `RestaurantTable` | 10 | 10 | **0** | 10 |
| `User` | 42 | 42 | **0** | 41 |
| `EmployeeProfile` | 7 | 7 | **0** | 7 |
| `MenuCategory` | 4 | 4 | **0** | 13 |
| `MenuItem` | 230 | 230 | **0** | 211 |
| `Ingredient` | 376 | 376 | **0** | 234 |
| `RecipeItem` | 224 | 224 | **0** | 154 |
| `Voucher` | 2 | 2 | **0** | 6 |
| `Order` | 1080 | 1080 | **0** | 887 |
| `Invoice` | 439 | 439 | **0** | 428 |
| `ServiceSession` | 710 | 710 | **0** | 711 |
| `Reservation` | 192 | 192 | **0** | 186 |

- **Xác nhận tuyệt đối:**
  1. `restaurant_db` có **Delta = 0** trên toàn bộ 15 bảng nghiệp vụ trọng yếu.
  2. Môi trường kiểm thử vitest và script seed thực thi 100% trên `restaurant_test_db`.
  3. Không có câu lệnh `MIGRATION`, `RESET`, `DROP`, `TRUNCATE` hay `DELETE` nào tác động đến cơ sở dữ liệu chính.

---

## 7. Kết Luận Nghiệm Thu (Final Acceptance Decision)

### Kết quả phân loại: **APPROVED FOR ACCEPTANCE**

**Căn cứ phê duyệt:**
1. **Mock Data Cleanliness:** 160/164 vị trí mock data đã được dọn sạch và chuyển đổi sang PostgreSQL Seed / API thực tế; 4 vị trí giữ lại là tài nguyên UI/UX thuần túy không ảnh hưởng nghiệp vụ.
2. **PostgreSQL Seed Ready:** Kịch bản `server/prisma/seed.js` đạt 100% tính idempotent, thực thi an toàn, không ghi đè dữ liệu thật, không có lệnh phá hủy.
3. **Database Integrity:** Cơ sở dữ liệu vận hành chính `restaurant_db` được bảo vệ nguyên vẹn tuyệt đối (Delta = 0).
4. **Quality Gates:** 230/230 regression tests đạt 100%; TypeScript backend và Vite frontend build không phát sinh lỗi.
5. **Git Cleanliness:** Không có commit rác hay thao tác ngoài ý muốn trên Git tree.

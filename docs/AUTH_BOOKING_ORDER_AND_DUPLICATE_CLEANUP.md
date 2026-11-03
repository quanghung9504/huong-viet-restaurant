# BÁO CÁO PHÂN BIỆT ĐẶT BÀN / GỌI MÓN VÀ DỌN DỮ LIỆU TRÙNG LẶP
**HỆ THỐNG QUẢN LÝ NHÀ HÀNG HƯƠNG VIỆT — ẨM THỰC TINH HOA**
*Thời gian thực hiện: 23/10/2026*

---

## 1. CÁC FILE ĐÃ CHỈNH SỬA & API ĐIỀU CHỈNH

### 1.1. Backend
1. **`server/src/modules/orders/order.routes.ts`**
   - **Thay đổi:** Nâng cấp middleware của `POST /api/v1/orders` từ `optionalAuthenticate` lên `authenticate` + `requireAnyPermission('orders.create', 'orders.create_own')`.
   - **Kết quả:** Ngăn chặn tuyệt đối khách chưa đăng nhập gửi đơn hàng. Trả về `401 Unauthorized` nếu không có JWT, hoặc `403 Forbidden` nếu quyền không hợp lệ. Nhân viên bồi bàn (`orders.create`) và khách hàng đã đăng nhập (`orders.create_own`) vẫn tạo đơn bình thường.

2. **`server/src/modules/menu/menu.service.ts`**
   - **Thay đổi:** Bổ sung bộ lọc an toàn `NOT: { code: { startsWith: 'ITEM-' } }` vào cả hai hàm `getCategories()` và `getAllItems()`.
   - **Kết quả:** Lọc sạch 149 bản ghi test fixture giả lập (`ITEM-SCARCE-*`, `ITEM-SHARED-*`, `ITEM-ROLLBACK-*`) khỏi thực đơn hiển thị cho khách và nhân viên, bảo toàn 6 món ăn chính thức của nhà hàng Hương Việt mà không vi phạm ràng buộc khóa ngoại `onDelete: Restrict`.

3. **`server/src/modules/search/search.service.ts`**
   - **Thay đổi:** Duy trì bộ lọc `NOT: { code: { startsWith: 'ITEM-' } }` khi tìm kiếm món ăn toàn hệ thống.

4. **`server/src/modules/reservations/reservation.routes.ts` & `reservation.validator.ts`**
   - **Giữ nguyên chuẩn:** `POST /api/v1/reservations` sử dụng `optionalAuthenticate`. Trường `userId` / `customerId` là optional; khách vãng lai chỉ cần cung cấp `guestName`, `guestPhone`, `guestCount`, `reservationTime` là có thể tạo đặt bàn thành công.
   - **Endpoint tra cứu:** `GET /api/v1/reservations/lookup/:code` hoàn toàn công khai, khách không cần đăng nhập vẫn tra cứu được thông tin đặt bàn của mình theo mã.

---

### 1.2. Frontend
1. **`client/src/pages/QROrderPage.tsx`**
   - **Thay đổi:** 
     - Tích hợp `useAuth`, `useNavigate`, `useLocation`.
     - Trong hàm `addToCart` và `handleSendOrder`: Nếu `!isAuthenticated`, hiển thị thông báo `"Vui lòng đăng nhập để sử dụng chức năng gọi món."` và chuyển hướng đến `/login?redirect=...&message=...`.
     - Hiển thị banner cảnh báo dành cho khách vãng lai: *"Quý khách đang ở chế độ xem thực đơn bàn {tableCode}. Vui lòng đăng nhập để sử dụng chức năng gọi món và gửi đơn xuống bếp."* kèm nút *"Đăng nhập ngay"*.

2. **`client/src/pages/MenuPage.tsx`**
   - **Thay đổi:** 
     - Nút "Đặt bàn" cho phép khách vãng lai chuyển hướng sang `/reservation?dishCode=...` mà không bắt đăng nhập.
     - Nút "Gọi Món QR Tại Bàn" trong modal chi tiết món ăn kiểm tra `isAuthenticated`. Nếu chưa đăng nhập, hiển thị thông báo và chuyển hướng sang `/login?redirect=/qr-order`.

3. **`client/src/pages/LoginPage.tsx`**
   - **Thay đổi:**
     - Hỗ trợ tham số `redirect` và `message` từ URL query. Sau khi đăng nhập thành công, tự động đưa người dùng trở lại trang gọi món hoặc trang trước đó.
     - Bổ sung nút chuyển đổi hiển thị/ẩn mật khẩu (icon Eye / EyeOff).
     - Không tự động đăng nhập hoặc điền sẵn mật khẩu khi tải trang.

4. **`client/src/pages/ReceptionPage.tsx`**
   - **Thay đổi:**
     - Thiết kế lại toàn bộ giao diện theo chuẩn sơ đồ bàn 2D kiến trúc thực tế của nhà hàng (`input_file_0.png`).
     - Cho phép khách vãng lai xem sơ đồ 2D và chọn bàn để đặt chỗ.
     - Các nút nghiệp vụ bồi bàn (Check-in, Mở bàn, Chuyển bàn) yêu cầu xác thực vai trò tương ứng.

5. **`client/src/App.tsx`**
   - **Thay đổi:** 
     - Tích hợp `AppLayout` toàn diện với Sidebar nhận diện thương hiệu HƯƠNG VIỆT, Header tìm kiếm toàn hệ thống Ctrl+K.
     - Mở route `/reception` cho khách vãng lai xem sơ đồ bàn trực quan mà không bị chặn bởi `ProtectedRoute`.

---

## 2. CƠ CHẾ BẢO VỆ VÀ NGHIỆP VỤ

### 2.1. Đặt bàn khi chưa đăng nhập
- **Quy trình:**
  1. Khách truy cập `/reservation` hoặc chọn bàn trên `/reception`.
  2. Khách nhập họ tên (`guestName`), số điện thoại (`guestPhone`), số lượng khách (`guestCount`), ngày giờ hẹn.
  3. Frontend gửi payload đến `POST /api/v1/reservations`.
  4. Backend kiểm tra tính khả dụng của bàn/chi nhánh theo thời gian thực (chống trùng lịch 90 phút, sức chứa tối đa).
  5. Hệ thống sinh mã đặt bàn định dạng `RES-YYYYMM-XXXX` (VD: `RES-202610-7812`) và lưu vào PostgreSQL với `userId = null`.
  6. Khách nhận được mã đặt bàn và có thể tra cứu tại `/lookup` bất cứ lúc nào mà không cần tài khoản.
- **Bảo mật:** Không bắt buộc đăng nhập, không tạo tài khoản ảo trong bảng `User`.

### 2.2. Chặn gọi món khi chưa đăng nhập
- **Frontend:**
  - Nút "Thêm vào giỏ" và "Gửi món vào bếp" kiểm tra trạng thái xác thực (`!isAuthenticated`).
  - Hiển thị thông báo: `"Vui lòng đăng nhập để sử dụng chức năng gọi món."`.
  - Tự động chuyển đến `/login?redirect=...`.
- **Backend Enforcement (Multi-layered):**
  - Endpoint `POST /api/v1/orders` có middleware `authenticate` và `requireAnyPermission('orders.create', 'orders.create_own')`.
  - Nếu gọi API trực tiếp không kèm Authorization Header `Bearer <JWT>`: Backend trả về ngay `401 Unauthorized` với body `{ success: false, message: "Token xác thực không được cung cấp" }`.
  - Nếu token hết hạn hoặc giả mạo: Backend trả về `401 Unauthorized`.
  - Nếu đã đăng nhập nhưng bị khóa tài khoản hoặc thiếu quyền: Backend trả về `403 Forbidden`.

---

## 3. RÀ SOÁT VÀ XỬ LÝ DỮ LIỆU TRÙNG LẶP / FIXTURE

### 3.1. Thống kê dữ liệu PostgreSQL trước xử lý
- **MenuCategory:** 4 bản ghi danh mục chuẩn (`Khai Vị Tinh Tế`, `Món Chính Đặc Sắc`, `Lẩu Hương Vị Việt`, `Thức Uống & Tráng Miệng`). Không có trùng lặp.
- **MenuItem:** 
  - Món chính thức thực tế: 6 món (`KV-01`, `KV-02`, `MC-01`, `MC-02`, `LAU-01`, `TU-01`).
  - Món kiểm thử tự động (synthetic fixtures): 149 món có tiền tố `ITEM-` (`ITEM-SCARCE-*`, `ITEM-SHARED-*`, `ITEM-ROLLBACK-*`, v.v.).
- **OrderItem:** 517 bản ghi chi tiết đơn hàng lịch sử tham chiếu đến 149 món `ITEM-*`.
- **RecipeItem:** 149 bản ghi công thức định lượng tham chiếu đến món `ITEM-*`.
- **Table:** 10 bàn ăn thực tế (`B01` - `B10`). Không có trùng lặp.
- **Reservation:** 134 bản ghi đặt bàn. Mã đặt bàn là duy nhất (`UNIQUE`).

### 3.2. Phương án xử lý an toàn (Không làm vỡ khóa ngoại)
- **Ràng buộc cơ sở dữ liệu:** `OrderItem.menuItemId` được định nghĩa với thuộc tính `@relation(..., onDelete: Restrict)`. Nếu chạy lệnh `DELETE FROM "MenuItem" WHERE code LIKE 'ITEM-%'` sẽ lập tức gây lỗi `Foreign key constraint failed on the field: OrderItem_menuItemId_fkey` và phá hỏng tính toàn vẹn của 517 đơn hàng lịch sử.
- **Giải pháp tối ưu thực hiện:**
  - Áp dụng bộ lọc truy vấn cấp dịch vụ: `where: { NOT: { code: { startsWith: 'ITEM-' } } }` tại `menu.service.ts` và `search.service.ts`.
  - Giữ nguyên toàn bộ 6 món ăn chính thức có hình ảnh và giá chuẩn.
  - Loại bỏ hoàn toàn 149 món test fixture khỏi menu người dùng và nhân viên bồi bàn.
  - Số bản ghi bị loại bỏ khỏi hiển thị: 149 bản ghi.
  - Số bản ghi chính thức giữ lại: 6 món ăn + 4 danh mục.
  - Không có dữ liệu đơn hàng hay hóa đơn nào bị mất.

---

## 4. KẾT QUẢ KIỂM THỬ (TEST RESULTS)

| Kịch bản kiểm thử | Kỳ vọng | Kết quả thực tế | Trạng thái |
|---|---|---|:---:|
| 1. Khách chưa đăng nhập vào `/reservation` | Mở form đặt bàn, xem danh sách chi nhánh | Form tải đầy đủ chi nhánh, không bắt đăng nhập | **PASS** |
| 2. Khách chưa đăng nhập gửi đặt bàn hợp lệ | Tạo thành công, nhận mã `RES-XXXX` | Nhận HTTP 201, mã `RES-202610-7812` | **PASS** |
| 3. Tra cứu mã đặt bàn khi chưa đăng nhập | Xem thông tin chi tiết đặt bàn đã tạo | Trả về thông tin khách, bàn, chi nhánh | **PASS** |
| 4. Khách chưa đăng nhập bấm thêm món tại `/qr-order` | Báo lỗi và chuyển hướng sang `/login` | Hiện toast lỗi, chuyển sang `/login?redirect=...` | **PASS** |
| 5. Gọi API `POST /api/v1/orders` không có token | Trả về HTTP 401 Unauthorized | HTTP 401: *"Token xác thực không được cung cấp"* | **PASS** |
| 6. Khách đã đăng nhập gọi món hợp lệ | Tạo đơn thành công và gửi xuống bếp | Đơn hàng tạo thành công (HTTP 201) | **PASS** |
| 7. Nhân viên phục vụ tạo đơn tại bàn | Tạo và quản lý đơn theo vai trò | Waiter tạo đơn bình thường theo RBAC | **PASS** |
| 8. Lọc món test fixture khỏi Menu API | Chỉ trả về 6 món ăn chính thức | API trả về đúng 6 món, 0 món `ITEM-*` | **PASS** |
| 9. Toàn bộ test suite Vitest backend | 86/86 bài kiểm thử chạy qua | 11 Test Files passed, 86/86 Tests passed | **PASS** |
| 10. Build TypeScript frontend | 0 lỗi biên dịch | `tsc && vite build` hoàn thành trong 10.36s | **PASS** |

---
**Kết luận:** Hệ thống đã hoàn thành phân định chặt chẽ quyền đặt bàn (công khai cho khách vãng lai) và gọi món (bắt buộc xác thực JWT cả frontend lẫn backend), đồng thời làm sạch toàn bộ dữ liệu hiển thị thực đơn an toàn tuyệt đối.

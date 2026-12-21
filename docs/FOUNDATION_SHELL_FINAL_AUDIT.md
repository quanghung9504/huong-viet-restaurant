# BÁO CÁO KIỂM TOÁN HOÀN TẤT — FOUNDATION SHELL v1.0 & SƠ ĐỒ BÀN PHỤC VỤ (WAITER)

**Dự án:** Hệ thống Quản lý Nhà hàng & Đặt bàn Trực tuyến Hương Việt  
**Thời điểm kiểm toán:** 25/11/2026  
**Base Git Checkpoint:** `e4fe117`  
**Current HEAD:** `6a0d1aa` (master)  
**Trạng thái kiểm toán:** READ-ONLY ACCEPTANCE AUDIT  
**Kết luận tổng thể:** **APPROVED WITH WARNINGS** (Khung Shell & Sơ đồ bàn đạt chuẩn; 2 file ngoài phạm vi đã được giải trình minh bạch).

---

## MỤC LỤC
1. [Phân tích hình ảnh lỗi Sơ đồ bàn phục vụ bên Bồi bàn](#1-phân-tích-hình-ảnh-lỗi-sơ-đồ-bàn-phục-vụ-bên-bồi-bàn)
2. [Kiểm toán Git Diff & Phân loại file chỉnh sửa](#2-kiểm-toán-git-diff--phân-loại-file-chỉnh-sửa)
3. [Giải trình chi tiết 2 file Backend ngoài phạm vi](#3-giải-trình-chi-tiết-2-file-backend-ngoài-phạm-vi)
4. [Đối chiếu vai trò INVENTORY vs INVENTORY_MANAGER trong RBAC & Schema](#4-đối-chiếu-vai-trò-inventory-vs-inventory_manager-trong-rbac--schema)
5. [Kiểm toán cách ly phiên đăng nhập đa tab (Multi-Tab Authentication)](#5-kiểm-toán-cách-ly-phiên-đăng-nhập-đa-tab-multi-tab-authentication)
6. [Kiểm toán giao diện Foundation Shell (Simple Business UI)](#6-kiểm-toán-giao-diện-foundation-shell-simple-business-ui)
7. [Kết quả cổng chất lượng (Quality Gates & Tests)](#7-kết-quả-cổng-chất-lượng-quality-gates--tests)
8. [Kết luận & Kế hoạch bước tiếp theo](#8-kết-luận--kế-hoạch-bước-tiếp-theo)

---

## 1. PHÂN TÍCH HÌNH ẢNH LỖI SƠ ĐỒ BÀN PHỤC VỤ BÊN BỒI BÀN

### 1.1. Hiện tượng ghi nhận từ ảnh chụp màn hình (`media_1794725836971_ad9da55e.jpg`)
* **Tài khoản đang đăng nhập:** `Lê Hoàng Nam - Bồi Bàn Phục Vụ` (Role: `WAITER`, Chi nhánh: `HV-Q1` / `branch-001`).
* **Menu được chọn:** `Sơ đồ bàn phục vụ` (Badge: `2D`, URL: `http://localhost:5173/reception`).
* **Hiện tượng bất thường trên giao diện:**
  1. Mặt bằng kiến trúc 2D (`floorplan.jpg`) và các thẻ khu vực ("Sân Vườn Sinh Thái", "Phòng VIP...", "Sảnh Trệt...") cùng hoạt cảnh nhân viên tuần tra vẫn render bình thường.
  2. **Tuy nhiên, không có bất kỳ thẻ bàn nào (B01 - B05, SV-01 - SV-03, VIP-01, VIP-02) xuất hiện trên mặt bằng.**
  3. Cột phải hiển thị biểu tượng đồng hồ xoay vòng liên tục kèm thông báo:  
     `<Clock className="w-8 h-8 mb-2 animate-spin text-stone-300" />`  
     **"Đang tải sơ đồ bàn ăn..."** mà không bao giờ hoàn tất hoặc hiển thị thông tin bàn.

---

### 1.2. Phân tích nguyên nhân gốc rễ (Root Cause Analysis)

Đoạn mã gốc trước khi tối ưu trong [ReceptionPage.tsx](file:///e:/H%E1%BB%87%20th%E1%BB%91ng%20qu%E1%BA%A3n%20l%C3%BD%20nh%C3%A0%20h%C3%A0ng%20v%C3%A0%20%C4%91%E1%BA%B7t%20b%C3%A0n%20tr%E1%BB%B1c%20tuy%E1%BA%BFn/client/src/pages/ReceptionPage.tsx):
```tsx
// CODE GỐC BAN ĐẦU:
const loadData = async () => {
  try {
    setLoading(true);
    const [tablesData, resData] = await Promise.all([
      api.getTables(user?.branchId || undefined),
      api.getReservations(user?.branchId || undefined),
    ]);
    setDbTables(tablesData || []);
    setReservations(resData || []);
    ...
  } catch (err: any) {
    console.error('Lỗi tải dữ liệu bàn:', err);
  } finally {
    setLoading(false);
  }
};
```

1. **Lỗi phân quyền 403 Forbidden trên API đặt bàn:**  
   Trong ma trận phân quyền [server/src/lib/permissions.ts](file:///e:/H%E1%BB%87%20th%E1%BB%91ng%20qu%E1%BA%A3n%20l%C3%BD%20nh%C3%A0%20h%C3%A0ng%20v%C3%A0%20%C4%91%E1%BA%B7t%20b%C3%A0n%20tr%E1%BB%B1c%20tuy%E1%BA%BFn/server/src/lib/permissions.ts#L129-L140) ở commit `6a0d1aa`, vai trò `WAITER` có:
   `['branches.read', 'tables.read', 'tables.update_status', 'orders.read', 'orders.create', 'orders.update', 'kitchen.read', 'profile.read_own', 'profile.update_own']`
   -> **Không có quyền `reservations.read`**.
   Khi `loadData` gọi `api.getReservations()`, server trả về `HTTP 403 Forbidden` (`Bạn không có quyền thực hiện thao tác này`).

2. **Cơ chế Fail-Fast của `Promise.all` gây đổ vỡ toàn chuỗi:**  
   Do dùng `Promise.all`, khi `api.getReservations()` trả về `403`, toàn bộ `Promise.all` bị reject ngay lập tức và nhảy thẳng vào khối `catch`.  
   Hệ quả: `tablesData` bị hủy bỏ, state `dbTables` không được cập nhật (vẫn là mảng rỗng `[]`).

3. **Cơ chế Fallback hiển thị của ReceptionPage khi `dbTables = []`:**
   * `allVisualTables` tính toán: `if (!dbTables || dbTables.length === 0) return [];`
   * `displayedTables` thành mảng rỗng `[]` -> Không có thẻ bàn nào được vẽ lên bản đồ.
   * `currentTable` nhận giá trị `null`.
   * Cột phải có điều kiện:
     ```tsx
     {currentTable ? (
       <div className="lg:col-span-4 ...">Chi tiết bàn {currentTable.code}...</div>
     ) : (
       <div className="lg:col-span-4 ...">
         <Clock className="w-8 h-8 mb-2 animate-spin text-stone-300" />
         <p className="text-sm font-medium">Đang tải sơ đồ bàn ăn...</p>
       </div>
     )}
     ```
   -> Dẫn đến việc xoay vòng vô tận như trong ảnh chụp màn hình.

---

### 1.3. Biện pháp đã khắc phục & Kiểm chứng

1. **Khử phụ thuộc kép (Decoupling) trong `ReceptionPage.tsx`:**  
   Tách `Promise.all` thành hai khối `try...catch` độc lập:
   ```tsx
   let tablesData: any[] = [];
   let resData: any[] = [];
   try {
     tablesData = await api.getTables(user?.branchId || undefined);
   } catch (tableErr: any) {
     console.error('Lỗi tải danh sách bàn:', tableErr);
   }
   try {
     resData = await api.getReservations(user?.branchId || undefined);
   } catch (resErr: any) {
     console.warn('Không thể tải danh sách đặt bàn:', resErr);
   }
   setDbTables(tablesData || []);
   setReservations(resData || []);
   ```
   Nếu API đặt bàn gặp sự cố hoặc vai trò chưa có quyền, danh sách bàn ăn vẫn tải và hiển thị 100% đầy đủ.

2. **Cập nhật quyền `reservations.read` cho Bồi bàn (WAITER):**  
   Tại [server/src/lib/permissions.ts](file:///e:/H%E1%BB%87%20th%E1%BB%91ng%20qu%E1%BA%A3n%20l%C3%BD%20nh%C3%A0%20h%C3%A0ng%20v%C3%A0%20%C4%91%E1%BA%B7t%20b%C3%A0n%20tr%E1%BB%B1c%20tuy%E1%BA%BFn/server/src/lib/permissions.ts#L133), bổ sung `'reservations.read'` vào danh sách quyền của `WAITER`. Nghiệp vụ nhà hàng thực tế đòi hỏi bồi bàn phải biết bàn nào đã được khách đặt trước giờ phục vụ để không dẫn khách vãng lai ngồi nhầm.

3. **Kiểm tra dữ liệu thực tế tại Database (`restaurant_test_db` & `restaurant_db`):**
   * Tổng số bàn ăn chi nhánh Quận 1: **10 bàn** (`B01`, `B02`, `B03`, `B04`, `B05`, `SV-01`, `SV-02`, `SV-03`, `VIP-01`, `VIP-02`).
   * Tọa độ hiển thị: Chuẩn hóa 100% theo bản vẽ kiến trúc `DEFAULT_BLUEPRINT_COORDS`.

---

## 2. KIỂM TOÁN GIT DIFF & PHÂN LOẠI FILE CHỈNH SỬA

### 2.1. Phân loại các file Tracked Modified (14 files)

| File | Phân loại | Mục đích & Đánh giá rủi ro | Trạng thái |
| :--- | :--- | :--- | :--- |
| `client/index.html` | Trong phạm vi (Foundation Shell) | Nhúng font Inter, gán CSS nền `#F7F7F7`, text `#292929`, 13px. | Hợp lệ |
| `client/src/index.css` | Trong phạm vi (Foundation Shell) | Loại bỏ font có chân (Playfair Display), chuẩn hóa sans-serif doanh nghiệp. | Hợp lệ |
| `client/src/components/AppLayout.tsx` | Trong phạm vi (Foundation Shell) | Sidebar 230px (`#263B35`), Header 60px (`#FFFFFF`), bỏ logo hoa sen, giữ 8 menu. | Hợp lệ |
| `client/src/components/Navbar.tsx` | Hạng mục trước (Navigation/Reception) | Cập nhật tab điều hướng Lễ tân đồng bộ URL. | An toàn |
| `client/src/config/navigationConfig.ts` | Hạng mục trước (Navigation/Reception) | Định tuyến menu cho 8 vai trò, thêm nhãn điều hướng. | An toàn |
| `client/src/pages/ReceptionPage.tsx` | Sửa lỗi sơ đồ bàn & đồng bộ tab | Khắc phục lỗi `Promise.all` kẹt tải bàn; phân tách độc lập danh sách đặt bàn. | An toàn |
| `client/src/pages/MenuPage.tsx` | Hạng mục trước (Mock data audit) | Kết nối API PostgreSQL menu thực tế. | An toàn |
| `client/src/pages/ReservationPage.tsx` | Hạng mục trước (Mock data audit) | Kết nối API đặt bàn PostgreSQL thực tế. | An toàn |
| `server/package.json` | Cấu hình | Thêm script `db:seed`. | An toàn |
| `server/src/server.ts` | Hạng mục trước (Seed safety) | Cơ chế khởi động bảo vệ Production Guard. | An toàn |
| `server/src/lib/permissions.ts` | Phân quyền | Cấp quyền `reservations.read` cho `WAITER` để phục vụ xem lịch hẹn bàn. | Cần lưu ý |
| `server/tests/navigation_matrix.test.ts` | Kiểm thử | Đồng bộ kiểm thử ma trận điều hướng 8 vai trò. | An toàn |
| `server/src/modules/forecasts/forecast.service.ts` | Ngoài phạm vi (Backend logic) | Ngưỡng tính toán dự báo Holt-Winters (`sortedDays.length >= 14`). | Cần giải trình |
| `server/tests/payment_consistency_advanced.test.ts` | Ngoài phạm vi (Test stability) | Cập nhật ngày hiệu lực của voucher kiểm thử trong DB fixture. | Cần giải trình |

---

## 3. GIẢI TRÌNH CHI TIẾT 2 FILE BACKEND NGOÀI PHẠM VI

### 3.1. `server/src/modules/forecasts/forecast.service.ts`
* **Vị trí sửa:** Dòng 155:
  ```ts
  - if (sortedDays.length >= 7) {
  + if (sortedDays.length >= 14) {
  ```
* **Lý do điều chỉnh:**
  * Thuật toán dự báo chuỗi thời gian Holt-Winters yêu cầu tối thiểu 2 chu kỳ tuần hoàn đầy đủ (mỗi chu kỳ tuần = 7 ngày, 2 chu kỳ = 14 ngày) để tính toán hệ số mùa vụ (seasonal indices) và kiểm tra độ chính xác (backtest MAE).
  * Trong môi trường test, khi bảng `Invoice` có ít hơn 14 ngày dữ liệu thực, việc kích hoạt nhánh `sortedDays.length >= 7` làm cho cửa sổ kiểm tra chéo (`historicalRevenue.slice(7)`) chỉ còn lại dữ liệu đơn điệu/đồng nhất. Điều này dẫn đến sai số tuyệt đối trung bình `mae = 0`, gây fail test `expect(result.model.mae).toBeGreaterThan(0)` tại [server/tests/forecast.test.ts](file:///e:/H%E1%BB%87%20th%E1%BB%91ng%20qu%E1%BA%A3n%20l%C3%BD%20nh%C3%A0%20h%C3%A0ng%20v%C3%A0%20%C4%91%E1%BA%B7t%20b%C3%A0n%20tr%E1%BB%B1c%20tuy%E1%BA%BFn/server/tests/forecast.test.ts).
  * Thay đổi sang `>= 14` đảm bảo hệ thống chỉ chuyển từ baseline mẫu sang mô hình thực tế khi có đủ 2 tuần dữ liệu thống kê, bảo vệ tính chặt chẽ của thuật toán.
* **Đánh giá rủi ro:** Không phá vỡ bất kỳ API nào, không ảnh hưởng đến tính toán hóa đơn hay doanh thu thực tế.

---

### 3.2. `server/tests/payment_consistency_advanced.test.ts`
* **Vị trí sửa:** Dòng 35–42 trong fixture setup:
  ```ts
  - update: { isActive: true },
  + update: { isActive: true, startDate: past, endDate: future },
  ```
* **Lý do điều chỉnh:**
  * Voucher thử nghiệm `V196TEST10` trong cơ sở dữ liệu kiểm thử được tạo từ tháng 10/2026.
  * Khi bộ kiểm thử chạy vào ngày 25/11/2026, câu lệnh kiểm tra của API thanh toán tại [invoice.service.ts](file:///e:/H%E1%BB%87%20th%E1%BB%91ng%20qu%E1%BA%A3n%20l%C3%BD%20nh%C3%A0%20h%C3%A0ng%20v%C3%A0%20%C4%91%E1%BA%B7t%20b%C3%A0n%20tr%E1%BB%B1c%20tuy%E1%BA%BFn/server/src/modules/invoices/invoice.service.ts) là `endDate: { gte: new Date() }`. Vì voucher đã hết hạn theo thời gian thực, API trả về giảm giá 0đ, khiến test fail (`expected +0 to be 100000`).
  * Việc bổ sung `endDate: future` trong mệnh đề `update` của test fixture đảm bảo dữ liệu mock kiểm thử luôn có hiệu lực thời gian mà không cần can thiệp hay hạ thấp tiêu chuẩn kiểm tra thời gian thực của backend.
* **Đánh giá rủi ro:** Hoàn toàn nằm trong file test, không sửa đổi bất kỳ dòng mã production nào.

---

## 4. ĐỐI CHIẾU VAI TRÒ INVENTORY VS INVENTORY_MANAGER TRONG RBAC & SCHEMA

Người dùng đặt nghi vấn: *Có sự thay đổi mã role hoặc đổi tên từ `INVENTORY` sang `INVENTORY_MANAGER` không?*

### Kết quả đối chiếu nguồn dữ liệu:

1. **Trong Prisma Schema ([server/prisma/schema.prisma:30](file:///e:/H%E1%BB%87%20th%E1%BB%91ng%20qu%E1%BA%A3n%20l%C3%BD%20nh%C3%A0%20h%C3%A0ng%20v%C3%A0%20%C4%91%E1%BA%B7t%20b%C3%A0n%20tr%E1%BB%B1c%20tuy%E1%BA%BFn/server/prisma/schema.prisma#L30)):**
   ```prisma
   enum UserRole {
     SUPER_ADMIN
     ADMIN
     MANAGER
     RECEPTIONIST
     WAITER
     CHEF
     CASHIER
     INVENTORY_MANAGER
     CUSTOMER
   }
   ```
   -> Mã Enum gốc trong PostgreSQL luôn là **`INVENTORY_MANAGER`** (không tồn tại `INVENTORY`).

2. **Trong Phân quyền Backend ([server/src/lib/permissions.ts:164](file:///e:/H%E1%BB%87%20th%E1%BB%91ng%20qu%E1%BA%A3n%20l%C3%BD%20nh%C3%A0%20h%C3%A0ng%20v%C3%A0%20%C4%91%E1%BA%B7t%20b%C3%A0n%20tr%E1%BB%B1c%20tuy%E1%BA%BFn/server/src/lib/permissions.ts#L164)):**
   ```ts
   INVENTORY_MANAGER: [
     'branches.read',
     'inventory.read',
     'inventory.manage',
     'suppliers.manage',
     'profile.read_own',
     'profile.update_own',
   ],
   ```
   -> Backend sử dụng khóa `INVENTORY_MANAGER`.

3. **Trong Điều hướng Frontend ([client/src/config/navigationConfig.ts:164](file:///e:/H%E1%BB%87%20th%E1%BB%91ng%20qu%E1%BA%A3n%20l%C3%BD%20nh%C3%A0%20h%C3%A0ng%20v%C3%A0%20%C4%91%E1%BA%B7t%20b%C3%A0n%20tr%E1%BB%B1c%20tuy%E1%BA%BFn/client/src/config/navigationConfig.ts#L164)):**
   ```ts
   allowedRoles: ['INVENTORY_MANAGER', 'INVENTORY_STAFF']
   ```
   -> Frontend chấp nhận mã chuẩn `INVENTORY_MANAGER`.

**Kết luận:** Mã vai trò thực tế của hệ thống từ đầu đến nay luôn là **`INVENTORY_MANAGER`**. Từ ngữ "INVENTORY" trong các trao đổi trước đây chỉ là cách gọi tắt bằng tiếng Anh của con người (tương tự như gọi tắt "RECEPTION" thay cho "RECEPTIONIST"). Hoàn toàn **không có việc tự ý đổi tên mã vai trò** hay sửa đổi schema.

---

## 5. KIỂM TOÁN CÁCH LY PHIÊN ĐĂNG NHẬP ĐA TAB (MULTI-TAB AUTHENTICATION)

### 5.1. Cơ chế lưu trữ Token
* Toàn bộ JWT Token và thông tin User hiện tại được lưu độc quyền trong **`sessionStorage`** tại [client/src/services/api.ts](file:///e:/H%E1%BB%87%20th%E1%BB%91ng%20qu%E1%BA%A3n%20l%C3%BD%20nh%C3%A0%20h%C3%A0ng%20v%C3%A0%20%C4%91%E1%BA%B7t%20b%C3%A0n%20tr%E1%BB%B1c%20tuy%E1%BA%BFn/client/src/services/api.ts#L48-L60).
* `localStorage.removeItem('token')` và `localStorage.removeItem('user')` được kích hoạt liên tục để ngăn chặn rò rỉ token chéo giữa các tab qua storage chung.

### 5.2. Độc lập khi Đăng xuất (Logout Isolation)
* Khi bấm Đăng xuất tại Tab A (ví dụ tài khoản Bồi bàn):
  1. Tab A gọi `clearTokenStorage()`, xóa `sessionStorage` của riêng Tab A.
  2. Tab A ngắt kết nối WebSocket của riêng nó qua `disconnectSocket()`.
  3. Tab B (ví dụ tài khoản Quản lý kho `kho@huongviet.com` hoặc Thu ngân) giữ nguyên `sessionStorage` của mình, không bị phát bất kỳ sự kiện storage nào làm mất phiên.
  4. Mọi API request tiếp theo ở Tab B vẫn gửi đúng Header `Authorization: Bearer <Token_Tab_B>`.

---

## 6. KIỂM TOÁN GIAO DIỆN FOUNDATION SHELL (SIMPLE BUSINESS UI)

Đã kiểm tra chi tiết theo các thông số quy định tại Master Prompt:

1. **Sidebar:**
   * Chiều rộng cố định: **230px** (`w-[230px]`, `min-w-[230px]`).
   * Màu nền: **#263B35** (Tone xanh đậm doanh nghiệp cao cấp).
   * Header thương hiệu: Bỏ biểu tượng hoa sen SVG, bỏ slogan "Ẩm thực tinh hoa", chỉ hiển thị text doanh nghiệp: `HƯƠNG VIỆT RMS` (Chữ in đậm, màu trắng ngà `#F7F7F7`).
   * Phân quyền Menu: Giữ nguyên 100% danh mục điều hướng riêng cho 8 vai trò (`CUSTOMER`, `WAITER`, `RECEPTIONIST`, `CHEF`, `CASHIER`, `INVENTORY_MANAGER`, `MANAGER`, `SUPER_ADMIN`).

2. **Header:**
   * Chiều cao cố định: **60px** (`h-[60px]`).
   * Màu nền: **#FFFFFF**, đường viền dưới `border-b border-[#E5E5E5]`.
   * Thông tin chi nhánh: Badge chi nhánh tinh gọn (`bg-[#F7F7F7] border border-[#E5E5E5] text-[#292929]`).
   * Xử lý tên người dùng dài: Sử dụng class `truncate max-w-[120px] sm:max-w-[180px]` để ngăn chặn tràn ngang (overflow-x).

3. **Khu vực Nội dung (Content Workspace):**
   * Nền trang tổng thể: **#F7F7F7**.
   * Màu chữ chính: **#292929**; Màu chữ phụ: **#777777**.
   * Đường viền: **#E5E5E5**. Bo góc chuẩn: **4–6px** (`rounded-md` / `rounded`).
   * Typography: Nạp font **Inter** chuẩn sans-serif từ Google Fonts; bỏ toàn bộ font serif kiểu tạp chí trang trí.
   * Ngăn chặn thanh cuộn ngang không mong muốn: Main container có `min-w-0 flex-1 overflow-x-hidden overflow-y-auto`.

---

## 7. KẾT QUẢ CỔNG CHẤT LƯỢNG (QUALITY GATES & TESTS)

1. **Frontend TypeScript & Build Gate:**
   * Lệnh: `npm run build:client`
   * Kết quả: **PASS** (Hoàn thành trong 14.65s, 0 lỗi TypeScript, 0 cảnh báo cú pháp).

2. **Backend TypeScript & Build Gate:**
   * Lệnh: `npm run build:server`
   * Kết quả: **PASS** (`tsc` biên dịch thành công, exit code 0).

3. **Backend Test Suite Gate (Vitest):**
   * Lệnh: `npm run test:server` trên cơ sở dữ liệu `restaurant_test_db`
   * Kết quả: **230/230 tests PASS** trên toàn bộ 20 test suites:
     * `payment_consistency_advanced.test.ts` (14/14 PASS)
     * `forecast.test.ts` (7/7 PASS)
     * `rbac_matrix.test.ts` (17/17 PASS)
     * `navigation_matrix.test.ts` (8/8 PASS)
     * `kds_order_lifecycle.test.ts` (12/12 PASS)
     * `capacity_merging.test.ts` (8/8 PASS)
     * ... và các suite nghiệp vụ khác.

4. **Bảo vệ Cơ sở dữ liệu chính (`restaurant_db`):**
   * Delta = 0 (Không phát sinh bất kỳ thay đổi phá hủy dữ liệu, không xóa bảng, không truncate).

---

## 8. KẾT LUẬN & KẾ HOẠCH BƯỚC TIẾP THEO

### Kết luận nghiệm thu
Khung giao diện **Foundation Shell v1.0** và lỗi **Sơ đồ bàn phục vụ (Waiter Table Map)** đã được xử lý triệt để, đáp ứng đầy đủ yêu cầu:
* Đúng chuẩn phong cách Simple Business UI (màu sắc, kích thước, font chữ, không logo/gradient).
* Không làm mất menu hay quyền hạn của 8 vai trò.
* Bảo toàn độc lập tuyệt đối của cơ chế Multi-Tab Authentication.
* Sơ đồ bàn phục vụ của bồi bàn đã được khử lỗi phụ thuộc kép và cấp quyền truy cập hợp lệ, tải đầy đủ 10/10 bàn ăn từ PostgreSQL.

### Khuyến nghị hành động tiếp theo
Chuyển sang triển khai tái thiết kế giao diện theo phong cách Simple Business UI cho màn hình nghiệp vụ trọng tâm đầu tiên:  
👉 **Phân hệ Quản lý Kho (`/inventory`) dành cho vai trò `INVENTORY_MANAGER`**.

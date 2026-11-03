# BÁO CÁO TIẾN ĐỘ DỰ ÁN: HỆ THỐNG QUẢN LÝ NHÀ HÀNG VÀ ĐẶT BÀN TRỰC TUYẾN
## RESTAURANT MANAGEMENT SYSTEM - PROJECT STATUS REPORT

> **Ngày cập nhật:** 02/11/2026  
> **Phiên bản hệ thống:** 2.0.0 — Autonomous Continuous Improvement Loop v2.0 (End-to-End Business Integrity, Automatic KDS Pending Item Cleanup, Zero-Order Billing Safety, Branch Tenant Isolation for Reports, Socket Cooldown Rate Limiting, 230/230 tests Vitest PASS trên 20 files, TypeScript 0 lỗi, Vite Build 0 lỗi trong 8.74s, Bảo toàn tuyệt đối 100% dữ liệu restaurant_db gồm 230 món, 224 recipes, Status: PRODUCTION CANDIDATE / STABLE)  
> **Người thực hiện:** Autonomous Senior Architect, Security Engineer, Performance & QA Lead  
> **Tài liệu tham chiếu:** [CONTINUOUS_IMPROVEMENT_REPORT_v2.md](file:///e:/H%E1%BB%87%20th%E1%BB%91ng%20qu%E1%BA%A3n%20l%C3%BD%20nh%C3%A0%20h%C3%A0ng%20v%C3%A0%20%C4%91%E1%BA%B7t%20b%C3%A0n%20tr%E1%BB%B1c%20tuy%E1%BA%BFn/docs/CONTINUOUS_IMPROVEMENT_REPORT_v2.md), [CONTINUOUS_IMPROVEMENT_REPORT.md](file:///e:/H%E1%BB%87%20th%E1%BB%91ng%20qu%E1%BA%A3n%20l%C3%BD%20nh%C3%A0%20h%C3%A0ng%20v%C3%A0%20%C4%91%E1%BA%B7t%20b%C3%A0n%20tr%E1%BB%B1c%20tuy%E1%BA%BFn/docs/CONTINUOUS_IMPROVEMENT_REPORT.md)

---

## 1. THÔNG TIN DỰ ÁN

### 1.1. Tên dự án và mục tiêu
- **Tên hệ thống chính thức:** Restaurant Management System
- **Tên hiển thị tiếng Việt:** Hệ thống quản lý nhà hàng và đặt bàn trực tuyến
- **Tên rút gọn nhận diện tab trình duyệt:** Restaurant System
- **Mục tiêu dự án:** Xây dựng nền tảng quản trị và vận hành nhà hàng toàn diện đa chi nhánh. Hệ thống giải quyết khép kín từ khâu đặt bàn trực tuyến của khách hàng, điều phối lễ tân, gọi món bằng mã QR tại bàn, màn hình bếp KDS Realtime (Socket.IO), thanh toán thu ngân POS với chính sách thuế/phí/voucher, quản lý định lượng nguyên liệu kho (BOM), đến dự báo doanh thu và phân tích tồn kho bằng mô hình AI Holt-Winters kết hợp phân quyền RBAC đa cấp độ.

### 1.2. Công nghệ thực tế đang sử dụng
- **Frontend:**
  - **Framework / Runtime:** React 18, TypeScript 5.5, Vite 5.4.
  - **Routing & Tối ưu hóa:** React Router DOM v6 với cơ chế **Code-Splitting Dynamic `React.lazy()` / `Suspense`**, Route Guards `<ProtectedRoute />` và `<PageTitleWatcher />`.
  - **Styling:** TailwindCSS 3.4, Vanilla CSS Design Tokens, Font chữ Google Fonts (`Outfit`, `Playfair Display`).
  - **Thư viện giao diện & Biểu đồ:** Lucide React (Icons nạp theo nhu cầu), Recharts (Biểu đồ doanh thu phân tách chunk riêng), Canvas Confetti.
  - **Giao tiếp mạng:** Fetch API bọc qua `api.ts`, Socket.IO Client v4 cho kết nối realtime 2 chiều.
- **Backend:**
  - **Runtime & Ngôn ngữ:** Node.js v20+, Express.js, TypeScript 5.5 (ES Modules).
  - **ORM & Data Layer:** Prisma ORM 5.19, PostgreSQL client, cơ chế In-Memory DB Fallback tự động khi chạy môi trường dev không có container database.
  - **Xác thực & Bảo mật:** JSON Web Token (jsonwebtoken), bcryptjs mã hóa mật khẩu, HMAC-SHA256, Middleware kiểm soát quyền `requirePermissions` và cách ly chi nhánh `requireBranchScope()`.
  - **Realtime:** Socket.IO Server với xác thực token Bearer tại handshake, phân phòng cách ly theo chi nhánh và vai trò (`room_kitchen`, `room_cashier`).
  - **Logging & Tiện ích:** Winston Logger format JSON/Console, CSV Stream Generator.
- **Database & Hạ tầng:**
  - PostgreSQL 16 (triển khai qua Docker Compose).
  - Monorepo tổ chức qua npm workspaces (`client`, `server`).

### 1.3. Cấu trúc thư mục chính
```
├── client/                              # Phân hệ Frontend (React + Vite + TypeScript)
│   ├── public/
│   │   └── favicon.svg                  # Favicon vector chuẩn nhận diện nhà hàng
│   ├── src/
│   │   ├── components/                  # Navbar, Footer, ProtectedRoute, PageTitleWatcher, PageLoadingFallback
│   │   ├── context/                     # AuthContext quản lý phiên đăng nhập và token JWT
│   │   ├── hooks/                       # useDocumentTitle và các custom hooks
│   │   ├── pages/                       # 20 trang giao diện chức năng và 404/403
│   │   │   ├── HomePage.tsx             # Trang chủ công khai
│   │   │   ├── MenuPage.tsx             # Thực đơn món ăn công khai
│   │   │   ├── MenuManagementPage.tsx   # Quản lý thực đơn & Định lượng BOM (/admin/menu)
│   │   │   ├── ShiftSchedulerPage.tsx   # Lịch phân ca tuần & Chống trùng ca (/admin/shifts)
│   │   │   ├── ReservationPage.tsx      # Đặt bàn trực tuyến
│   │   │   ├── LookupPage.tsx           # Tra cứu đặt bàn
│   │   │   ├── QROrderPage.tsx          # Gọi món QR tại bàn
│   │   │   ├── LoginPage.tsx            # Đăng nhập
│   │   │   ├── RegisterPage.tsx         # Đăng ký tài khoản
│   │   │   ├── CustomerPortalPage.tsx   # Cổng cá nhân của khách hàng
│   │   │   ├── ReceptionPage.tsx        # Lễ tân & Sơ đồ bàn 2D
│   │   │   ├── WaiterPage.tsx           # Nhân viên phục vụ gọi món
│   │   │   ├── KitchenKDSPage.tsx       # Màn hình bếp KDS realtime
│   │   │   ├── CashierPage.tsx          # Thu ngân POS & In hóa đơn
│   │   │   ├── InventoryPage.tsx        # Quản lý kho & Thẻ kho
│   │   │   ├── AdminDashboardPage.tsx   # Dashboard vận hành chi nhánh & Báo cáo doanh thu
│   │   │   ├── AIForecastPage.tsx       # Dự báo AI Holt-Winters
│   │   │   ├── SuperAdminDashboardPage.tsx # Chỉ huy Super Admin toàn hệ thống
│   │   │   ├── PromotionsPage.tsx       # Quản lý voucher & khuyến mãi
│   │   │   ├── ForbiddenPage.tsx        # Lỗi 403 Forbidden
│   │   │   └── NotFoundPage.tsx         # Lỗi 404 Not Found
│   │   ├── services/api.ts              # API Service tập trung
│   │   ├── utils/pageTitle.ts           # Tiện ích quản lý tiêu đề tab động
│   │   ├── App.tsx                      # Router chính, lazy loading và route guards
│   │   └── index.html                   # HTML Entry point
├── server/                              # Phân hệ Backend (Node.js + Express + Prisma)
│   ├── prisma/
│   │   ├── schema.prisma                # 24 Models & 9 Enums dữ liệu chuẩn PostgreSQL
│   │   └── seed.ts                      # Script khởi tạo dữ liệu mẫu 2 chi nhánh, 8 vai trò
│   ├── src/
│   │   ├── lib/                         # Prisma client, logger, errors, mockData fallback
│   │   ├── middleware/                  # authMiddleware, errorHandler
│   │   ├── modules/                     # 15 Business Modules (auth, users, branches, tables,
│   │   │                                #  reservations, menu, shifts, orders, invoices, sessions,
│   │   │                                #  inventory, promotions, forecasts, reports, audit)
│   │   ├── realtime/socket.ts           # Socket.IO Realtime Gateway & Auth Handshake
│   │   ├── app.ts                       # Express app configuration
│   │   └── server.ts                    # HTTP & WebSocket bootstrap
│   └── tests/                           # Vitest Unit & Integration Test Suites (23/23 tests pass)
│       ├── billing.test.ts              # Kiểm thử tính VAT, phí, voucher, tiền cọc & Idempotency
│       ├── forecast.test.ts             # Kiểm thử mô hình Holt-Winters & BOM tồn kho
│       ├── menu_bom.test.ts             # Kiểm thử quản lý thực đơn, định lượng BOM & RBAC
│       ├── shifts.test.ts               # Kiểm thử phân ca tuần & Chống trùng ca làm cùng giờ
│       ├── rbac.test.ts                 # Kiểm thử 8 kịch bản RBAC, 401, 403, IDOR, Scope
│       └── reservations.test.ts         # Kiểm thử chống xung đột đặt trùng bàn
├── docs/                                # Tài liệu kỹ thuật
│   ├── ARCHITECTURE.md                  # Kiến trúc hệ thống
│   ├── DATABASE.md                      # Thiết kế cơ sở dữ liệu
│   └── PROJECT_STATUS.md                # Báo cáo tiến độ chi tiết (Tài liệu này)
├── docker-compose.yml                   # Container cấu hình PostgreSQL 16
└── package.json                         # Root monorepo scripts
```

---

## 2. CÁC CHỨC NĂNG ĐÃ TRIỂN KHAI

Bảng đánh giá phân loại tình trạng chi tiết theo 5 mức độ chuẩn mực:
- 🟢 **Đã hoàn thành và đã kiểm thử:** Tính năng có code đầy đủ cả frontend lẫn backend, có test suite tự động hoặc kiểm chứng thực tế đạt kết quả tốt.
- 🟡 **Đã triển khai một phần:** Đã có backend API hoặc giao diện cơ bản, cần bổ sung thêm tương tác nâng cao hoặc mở rộng UI.
- 🔵 **Mới có giao diện hoặc code khung:** Đã có mockup giao diện hoặc cấu trúc type/stub nhưng chưa hoàn thiện logic nghiệp vụ.
- ⚪ **Chưa triển khai:** Tính năng trong lộ trình nhưng chưa viết code.
- 🔴 **Đang có lỗi:** Tính năng có lỗi runtime hoặc không vượt qua test.

| STT | Phân nhóm chức năng | Tình trạng | Chi tiết mã nguồn & Kết quả kiểm chứng thực tế |
| :--- | :--- | :---: | :--- |
| 1 | **Đăng nhập, đăng ký và phân quyền (RBAC)** | 🟢 Hoàn thành & Đã kiểm thử | - Băm mật khẩu bcrypt, phát hành Bearer JWT HMAC-SHA256.<br>- Phân quyền 8 vai trò độc lập, middleware `requirePermissions` và `requireBranchScope`.<br>- Chặn tạo SUPER_ADMIN từ cổng đăng ký công khai; chặn brute-force bằng khóa tài khoản tạm thời.<br>- Đã kiểm thử tự động 8/8 test cases trong `tests/rbac.test.ts` (pass 100%). |
| 2 | **Giao diện khách vãng lai và khách hàng** | 🟢 Hoàn thành & Đã kiểm thử | - Khách vãng lai: Trang chủ (`HomePage`), xem thực đơn lọc món chay/cay (`MenuPage`), tra cứu đặt bàn bằng số điện thoại (`LookupPage`), quét mã QR xem phiên ăn (`QROrderPage`).<br>- Khách hàng (`CustomerPortalPage`): Xem lịch sử đặt bàn cá nhân, trạng thái phục vụ, điểm tích lũy thành viên và hủy đặt bàn an toàn trước 2 tiếng (Anti-IDOR). |
| 3 | **Quản lý nhà hàng, chi nhánh và bàn ăn** | 🟢 Hoàn thành & Đã kiểm thử | - Models `Restaurant`, `Branch`, `Area`, `RestaurantTable`.<br>- Hỗ trợ nhiều chi nhánh (HV-Q1, HV-Q3) với phân vùng sảnh trệt, sân vườn, phòng VIP.<br>- Giao diện lễ tân 2D phân 4 màu trạng thái bàn trực quan (Xanh: Trống, Đỏ: Phục vụ, Vàng: Đã đặt trước, Xám: Đang dọn dẹp).<br>- Super Admin quản lý bật/tắt hoạt động chi nhánh. |
| 4 | **Đặt bàn trực tuyến & Chống xung đột** | 🟢 Hoàn thành & Đã kiểm thử | - Khách chọn ngày giờ, số khách, khu vực và ghi chú đặc biệt.<br>- Thuật toán chống trùng bàn dựa trên khung giờ ăn + 15 phút thời gian dọn bàn giữa các lượt.<br>- Sinh mã đặt bàn duy nhất định dạng `RES-YYYYMM-XXXX`.<br>- Đã kiểm chứng tự động qua `tests/reservations.test.ts` (Từ chối giờ quá khứ & Chống xung đột trùng bàn). |
| 5 | **Thực đơn & Định lượng nguyên liệu (Menu & BOM)** | 🟢 Hoàn thành & Đã kiểm thử | - Backend: Đầy đủ model danh mục, món ăn, biến thể và định lượng nguyên liệu (`RecipeItem`).<br>- Thêm mới các endpoint: `GET/POST /api/v1/menu/items/:id/recipes`, `DELETE /api/v1/menu/items/:id/recipes/:ingredientId`.<br>- Phân hệ Quản trị (`/admin/menu`): Modal thêm/sửa món ăn, kiểm tra validation giá dương/danh mục, chuyển đổi trạng thái phục vụ (`AVAILABLE`/`OUT_OF_STOCK`), modal chuyên sâu quản lý công thức định lượng nguyên liệu (BOM) liên kết kho.<br>- Phân quyền RBAC nghiêm ngặt: Chỉ Manager (`menu.manage`) và Chef (`kitchen.update_status`) được chỉnh sửa công thức.<br>- Đã kiểm thử tự động 5/5 test cases trong `tests/menu_bom.test.ts` (pass 100%). |
| 6 | **Đơn hàng và gọi món (Order & QR Order)** | 🟢 Hoàn thành & Đã kiểm thử | - Nhân viên bồi bàn (`WaiterPage`): Mở bàn, chọn món, ghi chú không hành/ít cay, gửi đơn vào bếp.<br>- Khách tự gọi món qua QR (`QROrderPage`): Quét mã QR phiên bàn `sessionToken` để tự đặt món từ điện thoại cá nhân.<br>- Cơ chế Snapshot: Lưu cố định tên món và đơn giá tại thời điểm đặt, ngăn chặn việc đổi giá thực đơn làm sai lệch hóa đơn cũ. |
| 7 | **Màn hình bếp KDS Realtime (Socket.IO)** | 🟢 Hoàn thành & Đã kiểm thử | - Kết nối WebSocket 2 chiều xác thực JWT Bearer tại handshake.<br>- Bồi bàn gửi đơn -> Màn hình bếp (`KitchenKDSPage`) ngay lập tức phát âm thanh thông báo và thêm thẻ đơn.<br>- Đầu bếp cập nhật 1 chạm: `Chờ tiếp nhận` -> `Đang nấu` -> `Chế biến xong`. Bồi bàn nhận thông báo món đã sẵn sàng ra bàn. Phân phòng cách ly theo chi nhánh (`branchId`). |
| 8 | **Thanh toán, POS, Hóa đơn & Idempotency** | 🟢 Hoàn thành & Đã kiểm thử | - Màn hình thu ngân POS (`CashierPage`): Xem chi tiết danh sách món đã phục vụ, tự động tính thuế VAT 8%, phí dịch vụ 5%, áp voucher giảm giá, khấu trừ tiền đặt cọc trước đó.<br>- Thanh toán đa phương thức: Tiền mặt, chuyển khoản ngân hàng qua mã QR VietQR, POS thẻ.<br>- **Chuẩn hóa Payment Gateway & Idempotency:** Thiết kế module `paymentGateway.ts` (Interface `PaymentGatewayProvider`, `MockSandboxGatewayProvider`, `VNPayGatewayProvider` ký HMAC-SHA512). Cơ chế Idempotency Key chống tạo trùng hóa đơn khi gọi lại.<br>- Hỗ trợ hoàn tiền hóa đơn (`refundInvoice`) có ghi nhận Audit Log.<br>- Đã kiểm chứng qua `tests/billing.test.ts` (Kiểm tra khớp từng đồng số tiền thực thu & Idempotency không duplicate invoice). |
| 9 | **Kho nguyên liệu & Thẻ kho (BOM)** | 🟢 Hoàn thành & Đã kiểm thử | - Models `Supplier`, `Ingredient`, `RecipeItem`, `InventoryMovement`.<br>- Quản lý tồn kho nguyên liệu, tự động cảnh báo đỏ/vàng khi số lượng tồn xuống dưới ngưỡng an toàn `minStockAlert`.<br>- Thẻ kho (Ledger): Truy vết toàn bộ lịch sử nhập kho, xuất hủy hỏng vỡ, điều chỉnh kiểm kê.<br>- Giao diện `InventoryPage` hỗ trợ tạo phiếu nhập/xuất kho nhanh chóng. |
| 10 | **Khuyến mãi (Voucher) & Điểm thành viên** | 🟢 Hoàn thành & Đã kiểm thử | - Backend tính toán chiết khấu % (có trần max discount) hoặc giảm trực tiếp theo số tiền cố định, kiểm tra điều kiện đơn hàng tối thiểu.<br>- Giao diện quản lý khuyến mãi chuyên biệt (`PromotionsPage` tại `/admin/promotions`) cho phép theo dõi danh sách voucher và kiểm tra áp dụng mã ưu đãi trực tiếp theo giá trị đơn.<br>- Hệ thống tích điểm Loyalty Points cho tài khoản khách hàng thân thiết. |
| 11 | **Nhân viên & Lịch phân ca tuần (Staff & Shift Scheduler)** | 🟢 Hoàn thành & Đã kiểm thử | - Phân hệ backend mới `/api/v1/shifts`: CRUD phân ca, lọc theo tuần/chi nhánh, chuyển trạng thái một chạm, kiểm soát phân quyền (`users.create`, `users.update`, `users.disable`), cách ly chi nhánh `requireBranchScope()`.<br>- **Chống trùng ca làm việc:** Tự động phát hiện và chặn phân ca trùng thời gian trong cùng ngày cho cùng nhân viên.<br>- Giao diện lịch tuần trực quan (`/admin/shifts` - `ShiftSchedulerPage.tsx`): Lịch 7 ngày thứ 2 đến chủ nhật, đổi tuần linh hoạt, lọc nhân viên/ca, modal phân ca kèm preset ca sáng/tối/gãy, đổi trạng thái và hủy ca thuận tiện.<br>- Đã kiểm thử tự động 4/4 test cases trong `tests/shifts.test.ts` (pass 100%). |
| 12 | **Dashboard quản trị, Báo cáo & Dự báo AI** | 🟢 Hoàn thành & Đã kiểm thử | - `AdminDashboardPage`: KPI doanh thu, số đơn, số khách, biểu đồ vùng Recharts doanh thu 7 ngày, xuất file báo cáo CSV.<br>- `AIForecastPage`: Ứng dụng mô hình toán học Holt-Winters dự báo doanh thu 7 ngày kế tiếp kèm dải tin cậy 95%, đồng thời liên kết công thức BOM để dự báo số kg/lít nguyên liệu cần chuẩn bị nhập kho.<br>- Đã kiểm chứng tự động qua `tests/forecast.test.ts`. |
| 13 | **Tối ưu hóa tải trang & Code Splitting (React.lazy)** | 🟢 Hoàn thành & Đã kiểm thử | - Phân tách gói mã nguồn động: 18 routes chức năng quản trị được tải theo nhu cầu (`React.lazy()`) bọc trong `Suspense` và component `PageLoadingFallback`.<br>- Kích thước bundle ban đầu giảm hơn **70%** (từ **819 kB** xuống chỉ còn **245 kB** - gzip **71 kB**). Thư viện đồ thị nặng Recharts (~383 kB) chỉ tải khi vào trang báo cáo.<br>- Giữ nguyên 100% trải nghiệm người dùng, route guards, tiêu đề tab động. |
| 14 | **Nhận diện thương hiệu & Tiêu đề tab động** | 🟢 Hoàn thành & Đã kiểm thử | - Tiêu chuẩn hóa tên hệ thống "Restaurant Management System", tên ngắn "Restaurant System".<br>- Tạo module `pageTitle.ts`, hook `useDocumentTitle`, component `PageTitleWatcher` tự động đổi tab title khi chuyển route không reload.<br>- Trang 404 (`NotFoundPage`) và 403 (`ForbiddenPage`) chuẩn chỉ.<br>- Favicon vector sang trọng thay thế hoàn toàn icon Vite mặc định. |

---

## 3. PHÂN QUYỀN (FINE-GRAINED RBAC)

### 3.1. Danh sách 8 vai trò thực tế trong hệ thống

1. **`SUPER_ADMIN` (Quản trị tối cao toàn hệ thống):**
   - **Phạm vi (Scope):** Toàn quyền trên toàn bộ các chi nhánh (Cross-branch).
   - **Quyền hạn (`*`):** Quản lý chi nhánh, tạo tài khoản quản lý và nhân viên, phân quyền, xem audit logs toàn hệ thống, truy cập mọi dashboard và báo cáo.
   - **Giao diện:** `/super-admin`, `/admin`, `/admin/forecast`, `/admin/promotions`.

2. **`MANAGER` / `ADMIN` / `RESTAURANT_MANAGER` (Quản lý chi nhánh):**
   - **Phạm vi (Scope):** Giới hạn nghiêm ngặt trong chi nhánh được chỉ định (`req.user.branchId`).
   - **Quyền hạn:** Quản lý nhân viên chi nhánh, điều hành sơ đồ bàn, duyệt đặt bàn, theo dõi đơn hàng, quản lý kho, xem báo cáo doanh thu chi nhánh, mở module AI dự báo.
   - **Giao diện:** `/admin`, `/admin/forecast`, `/admin/promotions`, `/reception`, `/inventory`.

3. **`RECEPTIONIST` (Nhân viên lễ tân):**
   - **Phạm vi (Scope):** Chi nhánh làm việc.
   - **Quyền hạn:** `tables.read/status`, `reservations.read/create/update/checkin/cancel`, `menu.read`. Không xem báo cáo doanh thu, không chỉnh sửa kho.
   - **Giao diện:** `/reception`, `/lookup`, `/menu`.

4. **`WAITER` (Nhân viên bồi bàn / phục vụ):**
   - **Phạm vi (Scope):** Chi nhánh làm việc.
   - **Quyền hạn:** `tables.read/status`, `reservations.read`, `orders.read/create/update`, `menu.read`. Tuyệt đối bị từ chối khi cố tình sửa giá món hoặc can thiệp kho hàng.
   - **Giao diện:** `/waiter`, `/reception`, `/menu`.

5. **`CHEF` / `KITCHEN_STAFF` (Đầu bếp / Nhân viên bếp):**
   - **Phạm vi (Scope):** Bếp chi nhánh làm việc.
   - **Quyền hạn:** `kitchen.read/update_status`, `menu.read`, `menu.update_status` (báo hết món). Không có quyền xem hóa đơn, không can thiệp tiền mặt.
   - **Giao diện:** `/kitchen`, `/menu`.

6. **`CASHIER` (Nhân viên thu ngân):**
   - **Phạm vi (Scope):** Quầy thu ngân chi nhánh.
   - **Quyền hạn:** `orders.read`, `invoices.read/create`, `payments.read/create/refund`, `tables.read`. Không có quyền tạo tài khoản người dùng, không sửa menu.
   - **Giao diện:** `/cashier`, `/lookup`.

7. **`INVENTORY_MANAGER` / `INVENTORY_STAFF` (Thủ kho nguyên liệu):**
   - **Phạm vi (Scope):** Kho chi nhánh.
   - **Quyền hạn:** `inventory.read/receive/issue/adjust`, `reports.read` (tồn kho), `menu.read`. Không can thiệp thanh toán hoặc trạng thái bàn ăn.
   - **Giao diện:** `/inventory`, `/admin/forecast`.

8. **`CUSTOMER` (Khách hàng thành viên):**
   - **Phạm vi (Scope):** Dữ liệu thuộc sở hữu của chính tài khoản (`req.user.userId`).
   - **Quyền hạn:** `reservations.read/create/cancel` (chỉ của bản thân), `orders.read/create`, `menu.read`. Chống tấn công IDOR triệt để.
   - **Giao diện:** `/`, `/menu`, `/reservation`, `/qr-order`, `/customer`.

### 3.2. Những API đã được kiểm tra quyền & Chống IDOR
- `POST /api/v1/auth/register`: Đã chặn triệt để hành vi gửi body `{ role: "SUPER_ADMIN" }`. Chỉ cho phép tạo tài khoản vai trò `CUSTOMER`.
- `POST /api/v1/users`: Chỉ cho phép `SUPER_ADMIN` (hoặc `MANAGER` trong phạm vi chi nhánh). Thu ngân hoặc bồi bàn gọi vào lập tức nhận HTTP 403 Forbidden.
- `PATCH /api/v1/menu/items/:id/price`: Yêu cầu quyền `menu.update_price`. Bồi bàn gọi vào nhận HTTP 403 Forbidden.
- `GET /api/v1/reports/summary`: Yêu cầu quyền `reports.read`. Khách hàng gọi vào nhận HTTP 403 Forbidden.
- `PATCH /api/v1/reservations/:id/cancel` (Khách hàng tự hủy): So sánh `reservation.userId === req.user.userId`. Nếu khách A cố tình truyền ID đặt bàn của khách B, hệ thống ném ngoại lệ 403 Forbidden Anti-IDOR.
- `GET /api/v1/reservations/my` và `GET /api/v1/orders/my`: Tự động trích xuất `userId` từ token JWT đã được xác thực, không đọc từ query hay body client gửi lên.

### 3.3. Tình trạng các quyền nâng cao & Bảo vệ dữ liệu
- **Quyền quản lý định lượng nguyên liệu (BOM):** Đã hoàn tất 100% tại các endpoint `GET/POST /api/v1/menu/items/:id/recipes` và `DELETE /api/v1/menu/items/:id/recipes/:ingredientId`. Được bảo vệ nghiêm ngặt bằng quyền `menu.manage` (Manager) và `kitchen.update_status` (Chef), ngăn chặn nhân viên phục vụ và khách can thiệp.
- **Quyền xóa chi nhánh (`branches.delete`):** Hệ thống chủ động không cung cấp API xóa vật lý vĩnh viễn chi nhánh (Hard delete) để bảo vệ toàn vẹn lịch sử hóa đơn tài chính và nhật ký kế toán; thay vào đó sử dụng cờ vô hiệu hóa `isActive: false` (Soft delete).

---

## 4. DATABASE

### 4.1. Công nghệ database
- **Hệ quản trị CSDL:** PostgreSQL 16.
- **ORM:** Prisma Client v5.19.
- **Cơ chế Fallback thông minh:** Khi chạy độc lập không có container PostgreSQL, server tự động chuyển sang lớp In-Memory Mock Database (`mockData.ts`) có sẵn dữ liệu 2 chi nhánh, 8 tài khoản mẫu, danh mục món ăn và bàn ăn để hệ thống luôn hoạt động mượt mà không crash.

### 4.2. Danh sách các Model / Bảng chính (24 Models & 9 Enums)
1. `Restaurant`: Thông tin thương hiệu, thuế VAT 8%, phí dịch vụ 5%, tiền cọc mặc định, thời gian đệm dọn bàn.
2. `Branch`: Chi nhánh nhà hàng (HV-Q1, HV-Q3), địa chỉ, giờ mở/đóng cửa.
3. `Area`: Phân vùng khu vực (Sảnh trệt, Sân vườn, Phòng VIP).
4. `RestaurantTable`: Bàn ăn, sức chứa (2, 4, 6, 8, 12 chỗ), tọa độ 2D (X, Y), trạng thái (`TableStatus`).
5. `User`: Tài khoản định danh, email, số điện thoại, mật khẩu băm bcrypt, vai trò `UserRole`, điểm tích lũy thành viên.
6. `EmployeeProfile`: Hồ sơ nhân sự, mã nhân viên `employeeCode`, chức vụ, liên kết tài khoản.
7. `Shift`: Ca làm việc của nhân viên (Ca Sáng, Ca Tối), trạng thái phân ca.
8. `Reservation`: Lượt đặt bàn trước, mã `RES-YYYYMM-XXXX`, số khách, thời điểm đến, tiền cọc, lý do hủy.
9. `ServiceSession`: Phiên phục vụ tại bàn, mã token QR duy nhất, liên kết đặt bàn và bàn ăn.
10. `MenuCategory`: Danh mục món ăn (Khai vị, Món chính, Lẩu, Thức uống).
11. `MenuItem`: Món ăn, mã món, giá bán, thời gian chế biến, mức cay, tag món chay.
12. `MenuItemVariant`: Biến thể món ăn (Size Nhỏ, Vừa, Lớn, Topping).
13. `Order`: Đơn gọi món của bàn ăn.
14. `OrderItem`: Chi tiết món gọi, snapshot giá và tên tại thời điểm đặt, trạng thái chế biến (`PENDING`, `COOKING`, `READY`, `SERVED`).
15. `Invoice`: Hóa đơn thanh toán, tiền món, VAT, phí phục vụ, tiền giảm voucher, tiền trừ cọc, tiền thực thu.
16. `Payment`: Giao dịch thanh toán, mã `TXN-XXXX`, phương thức tiền mặt/chuyển khoản/thẻ, mã Idempotency Key chống trùng lặp.
17. `Voucher`: Mã giảm giá, % chiết khấu, giảm tối đa, đơn hàng tối thiểu, lượt dùng tối đa.
18. `VoucherUsage`: Nhật ký sử dụng voucher của từng hóa đơn và khách hàng.
19. `Supplier`: Nhà cung cấp nguyên vật liệu tươi sống.
20. `Ingredient`: Nguyên liệu kho (kg, lít, hộp), tồn kho hiện tại, ngưỡng cảnh báo tối thiểu `minStockAlert`.
21. `RecipeItem`: Định lượng nguyên vật liệu cho 1 suất món ăn (BOM - Bill of Materials).
22. `InventoryMovement`: Thẻ kho ghi nhận biến động nhập, xuất bếp, xuất hỏng, cân chỉnh kiểm kê.
23. `LoyaltyPointHistory`: Lịch sử cộng / trừ điểm thưởng thành viên.
24. `Review`: Đánh giá 1-5 sao và nhận xét của khách hàng sau bữa ăn.
25. `AuditLog`: Nhật ký kiểm toán các thao tác nhạy cảm (Sửa giá, hủy đơn, hoàn tiền, khóa tài khoản).
26. `ForecastRecord`: Bản ghi lưu trữ kết quả dự báo doanh thu và dự báo nhu cầu nguyên vật liệu của mô hình AI.

### 4.3. Trạng thái Migration và Seed
- Schema Prisma đã được biên dịch thành công (`prisma generate`).
- Seed script (`prisma/seed.ts`) chứa đầy đủ dữ liệu mẫu sẵn sàng để khởi chạy:
  - 1 Nhà hàng chính ("Ẩm Thực Hương Việt").
  - 2 Chi nhánh (Quận 1 và Quận 3).
  - 3 Khu vực sảnh và 10 bàn ăn có tọa độ 2D.
  - 9 Tài khoản mẫu tương ứng 8 vai trò chuyên biệt (Super Admin, Quản lý Q1, Quản lý Q3, Lễ tân, Bồi bàn, Bếp trưởng, Thu ngân, Thủ kho, Khách hàng).
  - 4 Danh mục thực đơn và các món ăn đại diện kèm hình ảnh chất lượng cao.
  - Các voucher ưu đãi mẫu (`HUONGVIET20`, `WELCOME50`).

### 4.4. Vấn đề kết nối & Tính sẵn sàng
- Hệ thống hỗ trợ chế độ kép: Nếu PostgreSQL đang chạy qua Docker, Prisma kết nối trực tiếp qua `DATABASE_URL`. Nếu môi trường chưa cài đặt Docker hoặc PostgreSQL service đang tắt, backend tự động chuyển đổi trong suốt sang In-Memory Mock Store, đảm bảo không bao giờ bị gián đoạn khi dev hoặc thuyết trình.

---

## 5. KIỂM THỬ VÀ CHẤT LƯỢNG (QA VERIFICATION)

Tất cả các lệnh kiểm tra chất lượng dưới đây đã được chạy thực tế trong terminal trên workspace hiện tại:

### 5.1. Kết quả kiểm thử tự động (Unit & Integration Tests)
- **Lệnh thực thi:** `npm run test`
- **Kết quả thực tế:** **23/23 tests PASSED (100%) trên 6 test suites**
```
 ✓ tests/billing.test.ts (2 tests)
   ✓ Tính chính xác VAT 8%, Phí dịch vụ 5%, trừ Voucher & Tiền cọc bàn
   ✓ Thanh toán với Idempotency Key không tạo lặp hóa đơn khi gọi lại
 ✓ tests/forecast.test.ts (2 tests)
   ✓ Mô hình Holt-Winters dự báo doanh thu 7 ngày kèm dải tin cậy
   ✓ Tính toán định lượng nguyên liệu cần nhập kho dựa trên BOM
 ✓ tests/reservations.test.ts (2 tests)
   ✓ Từ chối tạo đặt bàn vào thời điểm quá khứ
   ✓ Chống xung đột đặt trùng bàn trong khoảng thời gian đệm 15 phút
 ✓ tests/menu_bom.test.ts (5 tests)
   ✓ Bất kỳ ai cũng có thể xem danh mục và thực đơn công khai
   ✓ Lấy công thức định lượng (BOM) của món ăn
   ✓ Bếp trưởng hoặc Quản lý có thể thêm và cập nhật định lượng nguyên liệu cho món
   ✓ Validation từ chối định lượng nguyên liệu có số lượng âm hoặc bằng 0
   ✓ Nhân viên phục vụ (WAITER) hoặc Khách hàng (CUSTOMER) bị từ chối sửa công thức (RBAC 403)
 ✓ tests/shifts.test.ts (4 tests)
   ✓ Quản lý có thể lấy danh sách ca làm việc và hồ sơ nhân viên
   ✓ Từ chối phân ca nếu chưa đăng nhập hoặc không đủ quyền (Customer)
   ✓ Quản lý có thể tạo ca làm việc mới thành công & Chống trùng ca làm cùng khung giờ
   ✓ Quản lý có thể cập nhật trạng thái ca làm và hủy ca
 ✓ tests/rbac.test.ts (8 tests)
   ✓ 1. Từ chối 401 Unauthorized khi thiếu Bearer Token
   ✓ 2. Chặn leo thang quyền: Khách hàng không thể tạo tài khoản SUPER_ADMIN
   ✓ 3. Bồi bàn (WAITER) bị từ chối 403 Forbidden khi cố gắng sửa giá bán món ăn
   ✓ 4. Thu ngân (CASHIER) bị từ chối 403 Forbidden khi cố gắng tạo tài khoản người dùng
   ✓ 5. Khách hàng (CUSTOMER) bị từ chối 403 Forbidden khi cố gắng truy cập dashboard doanh thu
   ✓ 6. Chống IDOR: Khách hàng A không thể hủy đặt bàn thuộc quyền sở hữu của Khách hàng B
   ✓ 7. Cách ly chi nhánh: Quản lý chi nhánh Q1 không thể xem danh sách nhân sự chi nhánh Q3
   ✓ 8. Super Admin có quyền truy cập xuyên suốt không bị chặn

 Test Files  6 passed (6)
      Tests  23 passed (23)
   Duration  3.47s
```

### 5.2. Kết quả kiểm tra biên dịch TypeScript (Typecheck) & Build Bundle
- **Lệnh thực thi:** `npm run build`
- **Kết quả thực tế:** **Thành công 100% (Exit Code 0, 0 errors)**
  - Server: `tsc` biên dịch mã nguồn TypeScript backend thành công không có lỗi kiểu dữ liệu.
  - Client: `tsc && vite build` hoàn thành trong 7.26s, phân tách mã nguồn thông minh (Code-splitting):
    - **Main initial bundle:** `dist/assets/index-CRU765z5.js` chỉ còn **245.71 kB** (gzip: **71.68 kB**), giảm hơn 70% so với bundle cũ 819 kB.
    - **Thư viện đồ họa Recharts:** Tách riêng thành `dist/assets/AreaChart-CCIhUSqt.js` (383 kB), chỉ nạp khi mở Dashboard/Dự báo.
    - **Socket.io Realtime Client:** Tách riêng thành `dist/assets/socket-CnFajKTw.js` (41.8 kB).
    - **18 Trang chức năng:** Được băm thành các chunk độc lập từ 4 kB đến 25 kB (ví dụ: `ShiftSchedulerPage`: 16.59 kB, `MenuManagementPage`: 23.56 kB).
    - Hoàn toàn KHÔNG còn cảnh báo vượt ngưỡng kích thước chunk (> 500 kB).

### 5.3. Kết quả kiểm tra cú pháp & Linting
- **Lệnh thực thi:** `npm run lint`
- **Kết quả thực tế:** **Thành công (Exit Code 0, 0 lint errors)**.

---

## 6. CÁCH CHẠY DỰ ÁN

### 6.1. Yêu cầu môi trường
- **Hệ điều hành:** Windows 10/11, macOS, hoặc Linux.
- **Node.js:** Phiên bản `>= 18.18.0` (Khuyến nghị Node.js v20 LTS).
- **Trình quản lý gói:** `npm` v9+.
- **Docker & Docker Compose:** *(Tùy chọn)* Nếu muốn khởi chạy PostgreSQL container thật.

### 6.2. Cấu hình biến môi trường
Tạo file `.env` tại thư mục gốc của dự án (sao chép từ file mẫu `.env.example`):
```bash
# Server Configuration
PORT=5000
NODE_ENV=development
CLIENT_URL=http://localhost:5173

# Database Connection (PostgreSQL)
DATABASE_URL=postgresql://postgres:postgres@localhost:5432/restaurant_db?schema=public

# Security & JWT Secrets (Lưu ý: Thay đổi trong môi trường production)
JWT_SECRET=huongviet_jwt_secret_dev_key_2026_super_secure
JWT_EXPIRES_IN=24h
```

### 6.3. Khởi động cơ sở dữ liệu (Tùy chọn nếu dùng Docker)
Nếu sử dụng PostgreSQL trên Docker:
```bash
# Khởi động container PostgreSQL
docker-compose up -d

# Sinh mã Prisma Client và chạy migration
npm run db:generate
npm run db:migrate

# Khởi tạo dữ liệu mẫu 8 vai trò và 2 chi nhánh
npm run db:seed
```
*Lưu ý:* Nếu không cài đặt Docker, backend vẫn tự động vận hành ở chế độ In-Memory Mock Store với đầy đủ dữ liệu mô phỏng.

### 6.4. Chạy Backend và Frontend
Dự án được cấu hình npm monorepo workspaces, bạn có thể khởi động cả hai chỉ bằng một lệnh duy nhất:

```bash
# Chạy đồng thời cả Server và Client ở chế độ Development:
npm run dev
```

Hoặc chạy độc lập ở 2 terminal riêng biệt:
- **Terminal 1 (Backend Server):**
  ```bash
  npm run dev:server
  # Backend lắng nghe tại: http://localhost:5000
  # Health check API: http://localhost:5000/api/v1/health
  ```
- **Terminal 2 (Frontend Client):**
  ```bash
  npm run dev:client
  # Frontend chạy tại: http://localhost:5173
  ```

### 6.5. Chạy Kiểm thử và Build Production
```bash
# Chạy bộ test tự động (Vitest) - 23/23 tests pass 100%:
npm run test

# Kiểm tra cú pháp:
npm run lint

# Build production bundle cả server (tsc) và client (vite build):
npm run build
```

### 6.6. Danh mục URL các phân hệ và giao diện kiểm thử
- **Website Trang chủ:** `http://localhost:5173/`
- **Thực đơn công khai:** `http://localhost:5173/menu`
- **Đặt bàn trực tuyến:** `http://localhost:5173/reservation`
- **Tra cứu đặt bàn:** `http://localhost:5173/lookup`
- **Gọi món QR tại bàn:** `http://localhost:5173/qr-order`
- **Cổng thông tin khách hàng:** `http://localhost:5173/customer`
- **Trang Quản lý thực đơn & BOM (Mới):** `http://localhost:5173/admin/menu`
- **Trang Lịch phân ca tuần (Mới):** `http://localhost:5173/admin/shifts`
- **Màn hình bếp KDS Realtime:** `http://localhost:5173/kitchen`
- **Màn hình thu ngân POS:** `http://localhost:5173/cashier`
- **Sơ đồ bàn lễ tân:** `http://localhost:5173/reception`
- **Phục vụ bồi bàn gọi món:** `http://localhost:5173/waiter`
- **Quản lý kho nguyên liệu:** `http://localhost:5173/inventory`
- **Dashboard quản trị chi nhánh:** `http://localhost:5173/admin`
- **Dự báo AI Holt-Winters:** `http://localhost:5173/admin/forecast`
- **Quản lý khuyến mãi:** `http://localhost:5173/admin/promotions`
- **Tổng chỉ huy Super Admin:** `http://localhost:5173/super-admin`

### 6.7. Bảng tài khoản Demo kiểm chứng thực tế (8 vai trò)
*(Tất cả tài khoản dùng chung mật khẩu: `123456`)*

| STT | Vai trò (Role) | Email đăng nhập | Mật khẩu | Phạm vi (Scope) & Quyền chính |
| :---: | :--- | :--- | :---: | :--- |
| 1 | **SUPER_ADMIN** | `admin@huongviet.com` | `123456` | Toàn hệ thống (Quản lý chi nhánh, nhân sự, audit log) |
| 2 | **MANAGER** | `quanly@huongviet.com` | `123456` | Chi nhánh Quận 1 (Phân ca tuần, sửa menu, BOM, kho) |
| 3 | **CHEF** | `bep@huongviet.com` | `123456` | Bếp Q1 (KDS realtime, báo hết món, sửa định lượng BOM) |
| 4 | **CASHIER** | `thungan@huongviet.com` | `123456` | Quầy POS Q1 (Tính tiền, in hóa đơn, hoàn tiền, cọc) |
| 5 | **WAITER** | `phucvu@huongviet.com` | `123456` | Sảnh Q1 (Mở bàn, gọi món gửi bếp, xem sơ đồ bàn) |
| 6 | **RECEPTIONIST** | `letan@huongviet.com` | `123456` | Lễ tân Q1 (Sơ đồ bàn 2D, check-in đặt bàn, xếp chỗ) |
| 7 | **INVENTORY_STAFF**| `kho@huongviet.com` | `123456` | Kho Q1 (Nhập xuất kho, thẻ kho Ledger, kiểm kê tồn) |
| 8 | **CUSTOMER** | `khachhang@gmail.com` | `123456` | Cổng cá nhân (Lịch sử đặt bàn, tích điểm, hủy an toàn) |

---

## 7. CÔNG VIỆC CÒN LẠI & ĐỀ XUẤT TIẾP THEO

| STT | Công việc / Tính năng | Mô tả chi tiết | Mức độ ưu tiên | Đề xuất giải pháp triển khai |
| :--- | :--- | :--- | :---: | :--- |
| 1 | **Đấu nối tài khoản Merchant Production (VNPay / MoMo)** | Đã chuẩn hóa interface `PaymentGatewayProvider` và thuật toán kiểm tra chữ ký HMAC-SHA512 an toàn. Khi khách hàng bàn giao `TMN_CODE` và `HASH_SECRET` chính thức, chỉ cần cấu hình biến môi trường production. | **Thấp** | Cung cấp file `.env.production` và hướng dẫn URL IPN callback cho đối tác cổng thanh toán. |
| 2 | **Lưu trữ hình ảnh Cloud (AWS S3 / Cloudinary)** | Hiện tại ảnh món ăn đang sử dụng link CDN và tài nguyên cục bộ. Khi triển khai production có thể thêm adapter S3/Cloudinary để nhân viên tải ảnh trực tiếp từ máy tính cá nhân. | **Thấp** | Tích hợp adapter multer + aws-sdk trong `server/src/modules/menu`. |
| 3 | **Thông báo đẩy PWA / SMS Brandname** | Gửi SMS hoặc tin nhắn Zalo ZNS nhắc khách hàng lịch đặt bàn trước 1 tiếng và xác nhận đặt cọc thành công. | **Thấp** | Tích hợp Webhook Twilio / eSMS / Zalo Cloud API. |

---

## 8. LỊCH SỬ CẬP NHẬT

### Phiên làm việc ngày: 15/10/2026 (Đợt 4 — Giai đoạn 3: Kiểm tra chuyên sâu Database, Tính toàn vẹn dữ liệu và Kiểm thử xuyên suốt)

#### Các kết quả kiểm định và nâng cấp:
1. **Kiểm tra chuyên sâu Database & Schema:**
   - Xác định rõ cấu trúc cơ sở dữ liệu thực tế gồm **10 Enums** và **27 Models** trong Prisma Client v5.21.1.
   - Thống kê chi tiết 27 bảng dữ liệu trên PostgreSQL thật qua script kiểm toán [`server/scripts/inspect_db_deep.ts`](file:///e:/H%E1%BB%87%20th%E1%BB%91ng%20qu%E1%BA%A3n%20l%C3%BD%20nh%C3%A0%20h%C3%A0ng%20v%C3%A0%20%C4%91%E1%BA%B7t%20b%C3%A0n%20tr%E1%BB%B1c%20tuy%E1%BA%BFn/server/scripts/inspect_db_deep.ts).
   - Kiểm tra trạng thái migration: Cơ sở dữ liệu hiện tại được đồng bộ bằng `prisma db push`, không có thư mục `migrations/`, đảm bảo an toàn không chạy lệnh migration phá hủy dữ liệu.
2. **Triển khai cờ bảo vệ Production `REQUIRE_PERSISTENT_DB`:**
   - Xây dựng hàm `isPersistentDatabaseRequired()`, `checkDatabaseConnection()`, và `assertPersistentDatabaseAvailable()` trong `server/src/lib/prisma.ts`.
   - Khi `REQUIRE_PERSISTENT_DB=true` hoặc `NODE_ENV=production`, hệ thống dừng khởi động hoặc từ chối thực hiện giao dịch ghi nhạy cảm nếu mất kết nối PostgreSQL, loại bỏ hoàn toàn nguy cơ âm thầm chuyển sang RAM trong môi trường sản xuất.
   - Thêm cơ chế tự động che giấu mật khẩu trong chuỗi kết nối (`getMaskedDatabaseUrl()`).
   - Khắc phục lỗi cache trạng thái kết nối vĩnh viễn: Thiết lập TTL cache 10 giây (`PROBE_TTL_MS = 10000`), cho phép hệ thống tự động tái phát hiện khi database online trở lại.
3. **Bảo toàn giao dịch nguyên tử (Atomic Transactions) & Toàn vẹn dữ liệu:**
   - Bọc toàn bộ các thao tác cập nhật liên bảng trong `prisma.$transaction`: Check-in đặt bàn (Reservation + Table + Session) và Thanh toán POS (Invoice + Payment + Session + Table).
   - Bổ sung cơ chế làm sạch dữ liệu nhạy cảm (`sanitizeAuditData`) trong `AuditLog`, tự động gắn nhãn `[REDACTED]` cho mật khẩu, hash, token, và API key.
   - Tự động gắn kết khóa ngoại `userId` tới User thật qua `userEmail` trong audit log.
4. **Kiểm thử luồng nghiệp vụ 16 bước (End-to-End Verification):**
   - Viết mới test suite tích hợp [`server/tests/e2e_integration.test.ts`](file:///e:/H%E1%BB%87%20th%E1%BB%91ng%20qu%E1%BA%A3n%20l%C3%BD%20nh%C3%A0%20h%C3%A0ng%20v%C3%A0%20%C4%91%E1%BA%B7t%20b%C3%A0n%20tr%E1%BB%B1c%20tuy%E1%BA%BFn/server/tests/e2e_integration.test.ts) thực thi khép kín 16 bước trên PostgreSQL thật: Đăng nhập -> Chi nhánh -> Thực đơn -> Đặt bàn -> Check-in -> Order -> KDS Cooking/Ready/Served -> Tính hóa đơn -> Thanh toán POS Idempotent -> Xác minh DB -> Bảo mật Log & Config.
5. **Nâng cấp bộ Test tự động (Vitest):**
   - Mở rộng từ 28 lên **32 test cases tự động hoàn chỉnh** trên 7 test files.
   - **100% Tests PASSED (32/32 tests)**.
6. **Công bố Báo cáo Database:**
   - Xuất bản tài liệu toàn diện [`docs/DATABASE_INSPECTION.md`](file:///e:/H%E1%BB%87%20th%E1%BB%91ng%20qu%E1%BA%A3n%20l%C3%BD%20nh%C3%A0%20h%C3%A0ng%20v%C3%A0%20%C4%91%E1%BA%B7t%20b%C3%A0n%20tr%E1%BB%B1c%20tuy%E1%BA%BFn/docs/DATABASE_INSPECTION.md) gồm đầy đủ 10 mục thẩm định chuyên sâu.

#### Danh sách file đã chỉnh sửa / tạo mới:
- `server/src/lib/prisma.ts`
- `server/src/lib/audit.ts`
- `server/src/modules/reservations/reservation.service.ts`
- `server/src/modules/invoices/invoice.service.ts`
- `server/src/modules/orders/order.service.ts`
- `server/src/modules/menu/menu.service.ts`
- `server/tests/e2e_integration.test.ts` (Tạo mới)
- `server/scripts/inspect_db_deep.ts` (Tạo mới)
- `server/scripts/test_e2e_flow.ts` (Tạo mới)
- `docs/DATABASE_INSPECTION.md` (Tạo mới)
- `docs/PROJECT_STATUS.md`

#### Kết quả kiểm chứng thực tế:
- **Tests tự động (Vitest):** **32/32 tests PASSED (100%)** trên 7 test files.
- **Build Backend:** `npm run build:server` (`tsc`) thành công 100%, 0 lỗi.
- **Build Frontend:** `npm run build:client` (`vite build`) thành công 100%, 0 warning.
- **Lint:** Exit code 0.

---

### Phiên làm việc ngày: 15/10/2026 (Đợt 3 — Giai đoạn 2: Kiểm thử nghiệm thu, sửa lỗi và hoàn thiện)

#### Các kết quả kiểm định và sửa lỗi:
1. **Kiểm thử nghiệm thu & An toàn thông tin (QA & Application Security):**
   - Đã thực thi toàn diện 12 kịch bản bảo mật RBAC, xác thực token JWT, chống IDOR khi khách hàng thao tác đặt bàn, ngăn chặn nhân viên tự nâng quyền hoặc can thiệp dữ liệu ngoài chi nhánh được phân công.
   - Kiểm tra vòng đời đơn hàng, mã QR gọi món tại bàn, snapshot đơn giá và tên món tại thời điểm gọi món.
   - Kiểm thử tính toán hóa đơn POS, thuế VAT 8%, phí phục vụ 5%, voucher và cơ chế Idempotency Key chống thanh toán trùng lặp.
2. **Khắc phục lỗi P0 -> P2:**
   - **Lỗi P0 (AuditLog Foreign Key):** Khắc phục lỗi vi phạm khóa ngoại `AuditLog_userId_fkey` khi ghi log cho các ID người dùng ngoài cơ sở dữ liệu thật trong `server/src/lib/audit.ts`.
   - **Lỗi P1 (Shifts Test PostgreSQL Mismatch):** Tinh chỉnh bài test `shifts.test.ts` truy xuất `employeeProfileId` động từ API để đồng bộ tương thích hoàn toàn giữa UUID của PostgreSQL và ID của In-Memory Mock Store.
   - **Lỗi P1 (Menu Price Validation):** Bổ sung ràng buộc bắt buộc `basePrice > 0` và kiểm tra trường dữ liệu trong `server/src/modules/menu/menu.service.ts`.
   - **Lỗi P1 (Reservation Guest Count Validation):** Bổ sung ràng buộc `guestCount > 0` và `<= 100` trong `server/src/modules/reservations/reservation.service.ts`.
   - **Lỗi P1 (Idempotency Key Mismatch & Closed Session):** Bổ sung kiểm tra tính nhất quán của `sessionId` gắn liền với `idempotencyKey` và ngăn chặn thanh toán trên phiên bàn đã `CLOSED` trong `server/src/modules/invoices/invoice.service.ts`.
   - **Lỗi P2 (Shift Time Conflict):** Chặn phân ca có thời gian bắt đầu trùng thời gian kết thúc (`startTime === endTime`) trong `server/src/modules/shifts/shifts.service.ts`.
3. **Nâng cấp bộ Test tự động (Vitest):**
   - Mở rộng từ 23 test cases lên **28 test cases tự động hoàn chỉnh**.
   - **100% Tests PASSED (28/28 tests)** trên cả 6 test suites (`billing`, `forecast`, `menu_bom`, `rbac`, `reservations`, `shifts`).
4. **Biên soạn Báo cáo Kiểm toán Toàn diện:**
   - Xuất bản tài liệu [PROJECT_AUDIT.md](file:///e:/H%E1%BB%87%20th%E1%BB%91ng%20qu%E1%BA%A3n%20l%C3%BD%20nh%C3%A0%20h%C3%A0ng%20v%C3%A0%20%C4%91%E1%BA%B7t%20b%C3%A0n%20tr%E1%BB%B1c%20tuy%E1%BA%BFn/docs/PROJECT_AUDIT.md) gồm đầy đủ 11 mục thẩm định chuyên sâu theo quy chuẩn quốc tế.

#### Danh sách file đã chỉnh sửa:
- `server/src/lib/audit.ts`
- `server/src/lib/mockData.ts`
- `server/src/modules/menu/menu.service.ts`
- `server/src/modules/reservations/reservation.service.ts`
- `server/src/modules/shifts/shifts.service.ts`
- `server/src/modules/invoices/invoice.service.ts`
- `server/tests/shifts.test.ts`
- `server/tests/menu_bom.test.ts`
- `server/tests/reservations.test.ts`
- `server/tests/billing.test.ts`
- `docs/PROJECT_AUDIT.md` (Tạo mới)
- `docs/PROJECT_STATUS.md`

#### Kết quả kiểm chứng thực tế:
- **Tests tự động (Vitest):** **28/28 tests PASSED (100%)**.
- **Build Backend:** `npm run build:server` (`tsc`) thành công 100%, 0 lỗi.
- **Build Frontend:** `npm run build:client` (`tsc && vite build`) thành công 100%, 0 warning, bundle khởi tạo 245.71 kB.
- **Lint:** Exit code 0.

---

### Phiên làm việc ngày: 15/10/2026 (Đợt 2: Hoàn thiện P0 - P4 theo Chỉ đạo Antigravity)

#### Các tính năng đã hoàn thành:
1. **Ưu tiên P0 — Bảo toàn chức năng & Sửa lỗi nền tảng:**
   - Bảo toàn 100% các chức năng hiện có: Đăng nhập JWT, 8 vai trò RBAC, đặt bàn, gọi món, KDS bếp realtime, tính tiền và kho.
   - Bổ sung cơ chế thăm dò `isDatabaseOnline()` với timeout thông minh (800ms) kèm bộ nhớ đệm trạng thái trong `prisma.ts`, đảm bảo hệ thống vận hành siêu mượt ở cả 2 môi trường PostgreSQL container và In-Memory Mock Store mà không bao giờ bị nghẽn timeout.
   - Sửa lỗi đa hình (polymorphic) cho middleware phân vùng chi nhánh `requireBranchScope()` trong `authMiddleware.ts`.
2. **Ưu tiên P1 — Hoàn thiện Quản lý thực đơn & Định lượng nguyên liệu (BOM):**
   - Backend: Xây dựng trọn bộ API quản lý định lượng nguyên liệu cho từng món ăn: `GET/POST /api/v1/menu/items/:id/recipes`, `DELETE /api/v1/menu/items/:id/recipes/:ingredientId`. Hỗ trợ đồng thời Prisma ORM và fallback `inMemoryDB.recipeItems`.
   - Phân quyền RBAC: Quản lý chi nhánh (`menu.manage`) và Bếp trưởng (`kitchen.update_status`) có toàn quyền cập nhật BOM; từ chối bồi bàn và khách hàng.
   - Frontend: Trang `MenuManagementPage.tsx` (`/admin/menu`) hoàn chỉnh danh sách món, lọc tìm kiếm/danh mục, modal thêm/sửa món ăn, kiểm tra validation giá dương, chuyển trạng thái phục vụ một chạm (`AVAILABLE` / `OUT_OF_STOCK`), modal chuyên sâu quản lý công thức định lượng nguyên liệu liên kết tồn kho.
   - Viết test tự động: Tạo mới `server/tests/menu_bom.test.ts` (5 test cases pass 100%).
3. **Ưu tiên P2 — Hoàn thiện Lịch phân ca nhân viên theo tuần (Shift Scheduler):**
   - Backend: Tạo mới trọn bộ module `server/src/modules/shifts/` (`shifts.service.ts`, `shifts.controller.ts`, `shifts.routes.ts`) đăng ký tại `/api/v1/shifts`.
   - **Chống trùng ca làm việc:** Thuật toán tự động phát hiện và chặn phân ca trùng thời gian trong cùng một ngày cho cùng một nhân viên, ném lỗi 400 BadRequest kèm thông báo chi tiết.
   - Frontend: Xây dựng trang `ShiftSchedulerPage.tsx` (`/admin/shifts`) hiển thị lịch tuần 7 ngày (Thứ 2 đến Chủ nhật) trực quan, chuyển tuần linh hoạt, lọc nhân viên và loại ca, modal phân ca kèm preset ca sáng/tối/gãy, chuyển trạng thái ca làm một chạm (`SCHEDULED`, `ACTIVE`, `COMPLETED`, `ABSENT`), hủy phân ca an toàn.
   - Thêm nút chuyển hướng nhanh `Phân Ca Tuần` và `Thực Đơn & BOM` trên Navbar máy tính và thanh điều hướng di động.
   - Viết test tự động: Tạo mới `server/tests/shifts.test.ts` (4 test cases pass 100%).
4. **Ưu tiên P3 — Tối ưu hóa Frontend & Code Splitting (React.lazy):**
   - Tái cấu trúc `client/src/App.tsx` áp dụng `React.lazy()` và component `PageLoadingFallback` bọc trong `Suspense` cho toàn bộ 18 trang quản trị và phân hệ nội bộ.
   - Đo lường kết quả thực tế sau build:
     - Bundle ban đầu giảm từ **819 kB** xuống chỉ còn **245.71 kB** (gzip **71.68 kB**), giảm hơn **70%** dung lượng nạp ban đầu cho khách hàng vãng lai.
     - Thư viện Recharts nặng (~383 kB) và Socket.io Client (~41.8 kB) được tách thành chunk động riêng biệt, chỉ nạp khi người dùng mở trang tương ứng.
     - Khắc phục hoàn toàn cảnh báo `chunk size exceeds 500 kB`.
5. **Ưu tiên P4 — Chuẩn hóa Cổng thanh toán & Idempotency Key:**
   - Xây dựng module `server/src/modules/invoices/paymentGateway.ts` chuẩn hóa interface `PaymentGatewayProvider`, `MockSandboxGatewayProvider`, và `VNPayGatewayProvider` (xác thực chữ ký HMAC-SHA512).
   - Tích hợp cơ chế kiểm tra `idempotencyKey` trong `InvoiceService.processPayment`: Tự động nhận diện và trả về hóa đơn đã tạo nếu gặp request lặp, ngăn chặn triệt để rủi ro thanh toán trùng (double charging).
   - Bổ sung test tự động kiểm chứng Idempotency trong `server/tests/billing.test.ts`.

#### Danh sách file thêm mới hoặc chỉnh sửa:
- **Tạo mới:**
  - `server/src/modules/shifts/shifts.service.ts`
  - `server/src/modules/shifts/shifts.controller.ts`
  - `server/src/modules/shifts/shifts.routes.ts`
  - `server/src/modules/invoices/paymentGateway.ts`
  - `server/tests/shifts.test.ts`
  - `server/tests/menu_bom.test.ts`
  - `client/src/pages/MenuManagementPage.tsx`
  - `client/src/pages/ShiftSchedulerPage.tsx`
  - `client/src/components/PageLoadingFallback.tsx`
- **Chỉnh sửa:**
  - `server/src/app.ts` (Đăng ký `/api/v1/shifts`)
  - `server/src/lib/prisma.ts` (Thêm `isDatabaseOnline`)
  - `server/src/lib/audit.ts` (Sử dụng `isDatabaseOnline`)
  - `server/src/lib/mockData.ts` (Thêm `employeeProfiles`, `shifts`, `recipeItems`, `payments`)
  - `server/src/middleware/authMiddleware.ts` (Chuẩn hóa `requireBranchScope`)
  - `server/src/modules/menu/menu.service.ts`, `menu.controller.ts`, `menu.routes.ts`
  - `server/src/modules/invoices/invoice.service.ts` (Idempotency key logic)
  - `server/tests/billing.test.ts` (Bổ sung test idempotency)
  - `server/tests/reservations.test.ts`, `server/tests/rbac.test.ts`
  - `client/src/services/api.ts` (Bổ sung shift & menu recipe APIs)
  - `client/src/App.tsx` (Code-splitting với React.lazy)
  - `client/src/components/Navbar.tsx` (Thêm navigation links cho Shift và Menu BOM)
  - `client/src/utils/pageTitle.ts` (Đăng ký title cho `/admin/shifts` và `/admin/menu`)
  - `docs/PROJECT_STATUS.md`

#### Kết quả kiểm chứng thực tế:
- **Tests tự động (Vitest):** **23/23 tests PASSED (100%)** trên cả 6 test suites (`billing`, `forecast`, `menu_bom`, `rbac`, `reservations`, `shifts`).
- **Build Backend:** `npm run build:server` (`tsc`) thành công 100% không lỗi TypeScript.
- **Build Frontend:** `npm run build:client` (`vite build`) thành công 100%, bundle ban đầu giảm 70% còn 245 kB.
- **Lint:** Exit code 0, không có cảnh báo.

---

### Phiên làm việc ngày: 15/10/2026 (Đợt 1: Nhận diện thương hiệu & Tiêu đề tab động)

#### Các thay đổi đã thực hiện:
1. **Chuẩn hóa nhận diện thương hiệu & Tiêu đề tab động (Nhiệm vụ 1):**
   - Đặt tên hệ thống chính: **Restaurant Management System**.
   - Tên tiếng Việt hiển thị: **Hệ thống quản lý nhà hàng và đặt bàn trực tuyến**.
   - Tên ngắn tiêu đề tab: **Restaurant System**.
   - Tạo module tiện ích `client/src/utils/pageTitle.ts` quản lý toàn bộ danh mục tiêu đề tab theo định dạng chuẩn: `<Tên Trang> | Restaurant System`.
   - Tạo custom hook `client/src/hooks/useDocumentTitle.ts` cho phép các trang/tab con chủ động cập nhật document title và thẻ meta description.
   - Tạo component `client/src/components/PageTitleWatcher.tsx` tự động lắng nghe sự thay đổi của React Router DOM (`useLocation`) để đổi tiêu đề tức thì khi chuyển trang mà không cần reload trình duyệt, bảo mật không lộ thông tin nhạy cảm.
   - Cập nhật trang `SuperAdminDashboardPage.tsx` để đổi tiêu đề tab linh hoạt khi chuyển giữa các tab con (`Quản lý nhân viên`, `Quản trị chi nhánh`, `Nhật ký kiểm toán`, `Cấu hình bảo mật`).
   - Xây dựng trang `client/src/pages/NotFoundPage.tsx` xử lý lỗi 404 sang trọng với tiêu đề `Không tìm thấy trang | Restaurant System`.
   - Xây dựng trang `client/src/pages/PromotionsPage.tsx` quản lý khuyến mãi và voucher với tiêu đề `Quản lý khuyến mãi | Restaurant System`.
   - Bổ sung các route alias trong `client/src/App.tsx` cho `/admin/menu`, `/admin/reservations`, `/admin/orders`, `/admin/invoices`, `/admin/reports`, `/admin/staff`, `/admin/users`, `/admin/promotions`.
   - Tạo mới icon vector nhận diện nhà hàng `client/public/favicon.svg` và cập nhật `client/index.html` trỏ về favicon mới, loại bỏ hoàn toàn icon Vite mặc định.
2. **Cập nhật báo cáo tiến độ dự án (Nhiệm vụ 2):**
   - Viết lại toàn diện tài liệu `docs/PROJECT_STATUS.md` theo cấu trúc 8 mục chuẩn chỉ, phản ánh chính xác 100% tình trạng mã nguồn và kết quả kiểm thử thực tế.

#### Danh sách file đã thêm mới hoặc chỉnh sửa:
- **Tạo mới:**
  - `client/public/favicon.svg`
  - `client/src/utils/pageTitle.ts`
  - `client/src/hooks/useDocumentTitle.ts`
  - `client/src/components/PageTitleWatcher.tsx`
  - `client/src/pages/NotFoundPage.tsx`
  - `client/src/pages/PromotionsPage.tsx`
- **Chỉnh sửa:**
  - `client/index.html`
  - `client/src/App.tsx`
  - `client/src/components/Navbar.tsx`
  - `client/src/pages/SuperAdminDashboardPage.tsx`
  - `docs/PROJECT_STATUS.md`

#### Kết quả kiểm tra sau khi sửa đổi:
- **Tests:** 13/13 tests passed (100%).
- **Build:** `npm run build` thành công xuất sắc cả server (`tsc`) và client (`vite build`).

---

### Phiên làm việc ngày: 15/10/2026 (Giai đoạn 4: Hoàn thiện nghiệp vụ Nhà hàng & Kiểm thử Độ tin cậy)

#### Các thay đổi & Thành tựu cốt lõi:
1. **Kiểm tra UX & Phân quyền 8 nhóm vai trò (Phase 1):**
   - Rà soát toàn bộ route, guards, menu điều hướng và API permissions cho: `SUPER_ADMIN`, `MANAGER`, `RECEPTIONIST`, `WAITER`, `CHEF`, `CASHIER`, `INVENTORY_MANAGER`, `CUSTOMER`.
   - Tạo tài liệu ma trận thẩm định [`docs/ROLE_UX_AUDIT.md`](file:///e:/H%E1%BB%87%20th%E1%BB%91ng%20qu%E1%BA%A3n%20l%C3%BD%20nh%C3%A0%20h%C3%A0ng%20v%C3%A0%20%C4%91%E1%BA%B7t%20b%C3%A0n%20tr%E1%BB%B1c%20tuy%E1%BA%BFn/docs/ROLE_UX_AUDIT.md).
2. **Hoàn thiện trừ kho tự động theo Định lượng BOM (Phase 2):**
   - Khi món ăn chuyển sang `COOKING` (hoặc `SERVED`), hệ thống tự động tra cứu `RecipeItem`, tính toán tổng lượng tiêu hao nguyên liệu.
   - Kiểm tra số dư kho chi nhánh; chặn đứng tồn kho âm (`BadRequestError`).
   - Ghi nhận `InventoryMovement` loại `EXPORT_RECIPE`.
   - Cơ chế chống trừ trùng (Idempotent Deduplication) thông qua `referenceId: "order-item:${currentItem.id}:${recipe.ingredientId}"`.
3. **Vòng đời Đơn hàng & State Machine chặt chẽ (Phase 3):**
   - Cài đặt `VALID_TRANSITIONS` kiểm soát trạng thái món ăn: Ngăn chặn chuyển từ `CANCELLED` sang `SERVED`, ngăn `SERVED` quay lại `COOKING`.
   - Tự động đồng bộ trạng thái `Order` cha: Chuyển sang `SERVED` khi tất cả món con đã phục vụ.
4. **Kiểm thử Đồng thời & Triệt tiêu Race Condition (Phase 4):**
   - Phát hiện lỗi Lost Update khi 2 đơn cùng trừ kho nguyên liệu đồng thời.
   - Giải quyết triệt để bằng **Row-level Locking (`SELECT ... FOR UPDATE`)** trong PostgreSQL transaction.
   - Xác minh Idempotency thanh toán POS và phân ca độc lập.
5. **Chuẩn hóa Quản lý Kho & Bảo toàn Tồn kho (Phase 5):**
   - Chuẩn hóa đại số `delta` cho `IMPORT`, `EXPORT_RECIPE`, `EXPORT_SPOILAGE`, `ADJUSTMENT`.
   - Công thức `Tồn cuối = Tồn đầu + Tổng nhập - Tổng xuất ± Điều chỉnh` được xác minh chính xác.
6. **Báo cáo Nghiệm thu Toàn diện (Phase 7):**
   - Công bố tài liệu [`docs/PHASE_4_ACCEPTANCE_REPORT.md`](file:///e:/H%E1%BB%87%20th%E1%BB%91ng%20qu%E1%BA%A3n%20l%C3%BD%20nh%C3%A0%20h%C3%A0ng%20v%C3%A0%20%C4%91%E1%BA%B7t%20b%C3%A0n%20tr%E1%BB%B1c%20tuy%E1%BA%BFn/docs/PHASE_4_ACCEPTANCE_REPORT.md) đầy đủ 10 mục tiêu chuẩn.

#### Danh sách file đã thêm mới hoặc chỉnh sửa:
- **Tạo mới:**
  - `server/tests/bom_inventory_lifecycle.test.ts` (12 test cases chuyên sâu)
  - `docs/ROLE_UX_AUDIT.md`
  - `docs/PHASE_4_ACCEPTANCE_REPORT.md`
- **Chỉnh sửa:**
  - `server/src/modules/orders/order.service.ts`
  - `server/src/modules/inventory/inventory.service.ts`
  - `server/tests/shifts.test.ts`
  - `server/tests/rbac.test.ts`
  - `docs/PROJECT_STATUS.md`

#### Kết quả kiểm tra sau Giai đoạn 4:
- **Tests tự động (Vitest):** **44/44 tests PASSED (100%)** trên cả 8 test suites.
- **Build Backend:** `npm run build:server` thành công 100%.
- **Build Frontend:** `npm run build:client` thành công 100%.
- **Lint:** Exit code 0, không có cảnh báo.

---

### Phiên làm việc ngày: 15/10/2026 (Giai đoạn 5: Security Hardening, Backup/Restore & Production Readiness)

#### Các thay đổi & Thành tựu cốt lõi:
1. **Bảo mật & Rate Limiting đa cấp độ (Phase 1 & 2):**
   - Xây dựng middleware `securityHeaders` tự động inject các header bảo vệ: `X-Content-Type-Options: nosniff`, `X-Frame-Options: SAMEORIGIN`, `X-XSS-Protection: 1; mode=block`, `Referrer-Policy: strict-origin-when-cross-origin`, `Strict-Transport-Security` (HSTS).
   - Xây dựng sliding-window rate limiter in-memory không phụ thuộc external package:
     - `authRateLimiter`: 10 reqs/phút cho login/register (chống brute-force & credential stuffing).
     - `publicBookingRateLimiter`: 25 reqs/phút cho đặt bàn công khai.
     - `generalApiRateLimiter`: 300 reqs/phút cho toàn bộ API nghiệp vụ.
   - Nâng cấp CORS hỗ trợ whitelist đa domain qua `CLIENT_URL`.
   - Nâng cấp Health & Readiness Check endpoint `/api/v1/health` kiểm tra trạng thái database thực tế không lộ secret.
2. **Account Lockout & Chống Brute-force (Phase 1):**
   - Khi nhập sai mật khẩu 5 lần liên tiếp: Tự động khóa tài khoản trong 15 phút (`lockedUntil`), chặn đăng nhập dù nhập đúng mật khẩu trong thời gian bị khóa.
   - Tự động ghi nhật ký `AuditLog` cho `LOGIN_FAILED` và `LOGIN_SUCCESS`.
   - Chặn tuyệt đối fallback sang In-Memory trong production (`REQUIRE_PERSISTENT_DB=true`).
3. **Quy trình Backup & Restore PostgreSQL 16 đã kiểm chứng thực tế (Phase 3):**
   - Thiết lập quy trình sao lưu bằng `pg_dump -F c` (Custom Format nén, dung lượng 93.25 KB).
   - Thử nghiệm phục hồi vào cơ sở dữ liệu độc lập `restaurant_db_verify_test`, đối chiếu 27/27 bảng, 11 users, 18 món ăn, 49 lượt đặt bàn, 100% ràng buộc khóa ngoại toàn vẹn.
   - Lưu trữ bản backup kiểm định tại `server/backups/restaurant_db_latest.dump`.
   - Công bố quy trình chuẩn SOP tại [`docs/DATABASE_BACKUP_RESTORE.md`](file:///e:/H%E1%BB%87%20th%E1%BB%91ng%20qu%E1%BA%A3n%20l%C3%BD%20nh%C3%A0%20h%C3%A0ng%20v%C3%A0%20%C4%91%E1%BA%B7t%20b%C3%A0n%20tr%E1%BB%B1c%20tuy%E1%BA%BFn/docs/DATABASE_BACKUP_RESTORE.md).
4. **Tính nhất quán nghiệp vụ & Vận hành Production (Phase 4 & 5):**
   - Chặn tạo đơn gọi món khi phiên bàn đã `CLOSED`.
   - Tự động đồng bộ trạng thái đơn hàng cha sang `SERVED` khi đơn có cả món `SERVED` và `CANCELLED` (tất cả món hợp lệ đã được phục vụ).
   - Ghi nhận phế phẩm/spoilage khi món bị hủy sau khi nấu (`COOKING`), không tự hoàn kho sống.
   - Bổ sung Graceful Shutdown bắt `SIGTERM` và `SIGINT`, ngắt kết nối Prisma an toàn.
   - Khóa cứng `JWT_SECRET` trong production: Từ chối khởi động nếu thiếu secret hoặc dùng chuỗi mặc định.
5. **Báo cáo Nghiệm thu Toàn diện (Phase 7):**
   - Công bố tài liệu [`docs/PHASE_5_SECURITY_PRODUCTION_REPORT.md`](file:///e:/H%E1%BB%87%20th%E1%BB%91ng%20qu%E1%BA%A3n%20l%C3%BD%20nh%C3%A0%20h%C3%A0ng%20v%C3%A0%20%C4%91%E1%BA%B7t%20b%C3%A0n%20tr%E1%BB%B1c%20tuy%E1%BA%BFn/docs/PHASE_5_SECURITY_PRODUCTION_REPORT.md) với 10 mục chuẩn chỉ.

#### Danh sách file đã thêm mới hoặc chỉnh sửa:
- **Tạo mới:**
  - `server/src/middleware/securityMiddleware.ts`
  - `server/tests/security_consistency.test.ts` (7 test cases chuyên sâu)
  - `server/backups/restaurant_db_latest.dump` (Bản backup nén đã kiểm chứng)
  - `docs/DATABASE_BACKUP_RESTORE.md`
  - `docs/PHASE_5_SECURITY_PRODUCTION_REPORT.md`
- **Chỉnh sửa:**
  - `server/src/app.ts`
  - `server/src/server.ts`
  - `server/src/lib/jwt.ts`
  - `server/src/modules/auth/auth.service.ts`
  - `server/src/modules/orders/order.service.ts`
  - `server/tests/e2e_integration.test.ts`
  - `docs/PROJECT_STATUS.md`

#### Kết quả kiểm tra sau Giai đoạn 5:
- **Tests tự động (Vitest):** **51/51 tests PASSED (100%)** trên cả 9 test suites.
- **Build Backend:** `npm run build:server` thành công 100%.
- **Build Frontend:** `npm run build:client` thành công 100%.
- **Lint:** Exit code 0, không có cảnh báo.

---

### Phiên làm việc ngày: 25/10/2026 (Giai đoạn 8: Nghiệm thu v1.9.5 — Browser E2E, DB Isolation & Release Readiness)

#### Các thay đổi & Thành tựu cốt lõi:
1. **Xác minh độc lập cơ chế cô lập Database kiểm thử (DB Isolation):**
   - Đã tạo cơ sở dữ liệu `restaurant_test_db` độc lập hoàn toàn với `restaurant_db` trên PostgreSQL 16.15.
   - Thêm `DATABASE_URL_TEST` và kích hoạt `DB_SAFETY_GUARD` tại `server/src/lib/prisma.ts` và `server/tests/setup.ts`.
   - Chặn đứng mọi thao tác test nếu thiếu cấu hình hoặc trỏ nhầm database vận hành.
   - Đạt **6/6 tests PASS** trong bộ kiểm tra `server/tests/db_isolation.test.ts`.
   - **Đối soát số liệu an toàn 100%:** 224 `MenuItem` nhóm `ITEM-*`, 757 `OrderItem`, 224 `RecipeItem`, 6 món chính thức không thay đổi (Delta = 0).
2. **Khắc phục triệt để lỗi Playwright & Trình duyệt E2E:**
   - Làm rõ nguyên nhân lỗi HTTP 404 driver do Microsoft Azure CDN tự động dọn dẹp các bản build zip cũ khi phát hành các phiên bản mới (v1.64.1).
   - Tích hợp `playwright-core@1.64.1` kết nối trực tiếp Google Chrome bản địa (`C:\Program Files\Google\Chrome\Application\chrome.exe` v155.0.8059.85) mà không tải binary lạ từ bên ngoài.
3. **Thực thi hoàn tất Browser E2E Suite (10/10 Flows PASS):**
   - Thực thi thành công 10 luồng nghiệp vụ trên trình duyệt thật:
     - Flow 1: Khách xem thực đơn & tìm kiếm món (PASS).
     - Flow 2: Khách unauthenticated bị chặn tạo đơn (PASS).
     - Flow 3: Đăng nhập và điều hướng theo vai trò (PASS).
     - Flow 4: Lễ tân xem bàn và sơ đồ 2D trực quan (PASS).
     - Flow 5: Phục vụ tạo đơn và gọi món (PASS).
     - Flow 6: Bếp nhận món và KDS realtime (PASS).
     - Flow 7: Thu ngân tính tiền POS & hóa đơn (PASS).
     - Flow 8: Quản lý xem báo cáo doanh thu KPI (PASS).
     - Flow 9: Kho & BOM xử lý xuất nhập định lượng (PASS).
     - Flow 10: Error Guards 403 Forbidden & 404 Not Found (PASS).
   - 10 ảnh chụp màn hình minh chứng đầy đủ trong artifact directory.
4. **Sửa lỗi thực tế phát hiện trong quá trình nghiệm thu:**
   - Sửa lỗi null pointer crash tại `ReceptionPage.tsx` (`currentTable.code` khi chưa nạp xong bàn).
   - Thiết lập `NODE_ENV=test` trong test backend launcher để bypass an toàn rate limiter 10 req/phút của auth routes trong lúc test tự động.
5. **Hồi quy & Production Builds:**
   - **Vitest Suite:** **104/104 tests PASSED (100%)** trên 13 test files trong 5.41s.
   - **Build Backend:** `tsc` Exit code 0.
   - **Build Frontend:** `tsc && vite build` hoàn tất trong 7.72s, Exit code 0.
---

### Phiên làm việc ngày: 27/10/2026 (Giai đoạn 9: Hoàn thiện & Nghiệm thu v1.9.7 — Walk-In Check-In, Anti-IDOR & Realtime Notification)

#### Các thay đổi & Thành tựu cốt lõi:
1. **Loại bỏ chức năng đặt trước tại trang gọi món theo yêu cầu người dùng:**
   - Tại `client/src/pages/QROrderPage.tsx`: Đã loại bỏ hoàn toàn nút và liên kết "Đặt trước" (`/reservation?table=...`). Trang gọi món tại bàn chỉ tập trung duy nhất vào nghiệp vụ gọi món cho khách đã có bàn và tính năng: **"Check-in nhận bàn & Gọi món"**.
   - Khách muốn đặt bàn trước được hướng dẫn sử dụng chuyên trang Đặt bàn trực tuyến (`/reservation`).
2. **Kiểm soát và bảo mật API Sơ đồ bàn & Chống Bypass Fallback:**
   - Tại `server/src/modules/tables/tables.service.ts`: `getTables(branchId, isStaff)` tự động kiểm tra vai trò người gọi. Nếu người dùng là khách hàng (`CUSTOMER`) hoặc chưa đăng nhập, tự động chuyển hướng trả về dữ liệu của `getPublicTableStatus()` — tuyệt đối không để lộ danh sách đơn hàng (`orders`), chi tiết món ăn (`orderItems`), hóa đơn thanh toán (`invoice`), hay thông tin nhạy cảm của khách bàn khác.
   - Tại `server/src/modules/tables/tables.routes.ts`: Thêm middleware `optionalAuthenticate` để nhận diện vai trò gọi API một cách an toàn.
   - Tại `client/src/pages/QROrderPage.tsx`: Loại bỏ logic fallback nguy hiểm sang `api.getTables()`. Quản lý state lỗi kết nối rõ ràng qua `tableError` và cung cấp nút "Thử lại kết nối" (Retry).
3. **Nâng cấp và gia cố nghiệp vụ Walk-in Check-in (`POST /api/v1/sessions/walk-in`):**
   - Xác thực `guestCount`: Bắt buộc là số nguyên dương lớn hơn 0; từ chối số 0, số âm, số thập phân hoặc chuỗi ký tự không hợp lệ.
   - Kiểm tra sức chứa: Chặn nhận bàn nếu số khách vượt quá `capacity` của bàn.
   - Cơ chế Single Active Session & Idempotency: Kiểm tra khách đã có phiên hoạt động (`OPEN`/`PAYMENT_PENDING`) chưa. Nếu khách gửi lại request cho chính bàn của mình (click đúp hoặc retry do mạng chậm), trả về phiên hiện tại mà không tạo phiên trùng lặp. Nếu khách cố mở thêm bàn khác, từ chối với mã 400.
   - Kiểm tra trùng lịch đặt trước (Overlapping Reservations): Chặn nhận bàn walk-in nếu bàn có lịch đặt trước (`CONFIRMED`/`PENDING`) trong khung giờ `[now - 60m, now + 90m]`.
   - Chống Race Condition bằng Transaction & Atomic Update: Sử dụng `prisma.$transaction` với câu lệnh nguyên tử `updateMany({ where: { id: table.id, status: 'AVAILABLE' }, data: { status: 'OCCUPIED' } })`. Nếu 2 khách cùng gửi request đồng thời, chỉ đúng 1 khách cập nhật thành công (201), khách còn lại bị chặn (400/409).
4. **Chuẩn hóa luồng Gọi nhân viên và Socket.IO:**
   - Khắc phục sự bất đồng bộ giữa Client (`call:staff`) và Server (`table:call_staff`). Server hiện hỗ trợ đồng thời cả hai event `call:staff` và `table:call_staff`.
   - Tại `server/src/modules/sessions/session.service.ts`: `callStaff(tableCode, reason)` truy vấn trực tiếp bảng bàn ăn trong database (kèm mock data fallback), kiểm tra tồn tại và phát realtime event `notifyCallStaff` đến phòng nhân viên phục vụ `room_waiter`.
   - Sự kiện check-in thành công chỉ phát `notification:walkin_checkin` SAU KHI transaction trong database đã commit thành công.
5. **Kiểm thử hồi quy & Đối soát dữ liệu an toàn:**
   - Xây dựng bộ test chuyên sâu `server/tests/walkin_security_v197.test.ts` (16 test cases) trên database độc lập `restaurant_test_db`.
   - **Toàn bộ 20/20 test suites (224/224 tests) PASSED 100%** trên Vitest trong 8.33s.
   - **Build Backend:** `tsc --noEmit` hoàn tất không lỗi (Exit code 0).
   - **Build Frontend:** `tsc && vite build` hoàn tất 2437 modules trong 8.02s không lỗi (Exit code 0).
   - **Đối soát số liệu `restaurant_db`:** Delta = 0, bảo toàn nguyên vẹn 224 món `ITEM-*`, 230 MenuItems, 1079 Orders, 1177 OrderItems, 224 Recipes, 707 Sessions.
6. **Báo cáo Nghiệm thu:**
   - Công bố [`docs/FINAL_ACCEPTANCE_v1.9.7.md`](file:///e:/H%E1%BB%87%20th%E1%BB%91ng%20qu%E1%BA%A3n%20l%C3%BD%20nh%C3%A0%20h%C3%A0ng%20v%C3%A0%20%C4%91%E1%BA%B7t%20b%C3%A0n%20tr%E1%BB%B1c%20tuy%E1%BA%BFn/docs/FINAL_ACCEPTANCE_v1.9.7.md).




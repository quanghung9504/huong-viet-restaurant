# KẾ HOẠCH VÀ TIẾN ĐỘ THỰC HIỆN ĐỒ ÁN (10 TUẦN)
## HỆ THỐNG QUẢN LÝ NHÀ HÀNG VÀ ĐẶT BÀN TRỰC TUYẾN HƯƠNG VIỆT RMS
### (Restaurant Management and Online Table Reservation System)

> **Loại hình:** Đồ án tốt nghiệp / Đồ án chuyên ngành Công nghệ phần mềm & Hệ thống thông tin  
> **Thời gian thực hiện:** 10 tuần  
> **Mô hình phát triển:** Agile / Scrum rút gọn (Sprints 1 tuần)  
> **Kiến trúc:** Monorepo + Modular Monolith + Realtime WebSocket + Multi-Tab Session Isolation  
> **Trạng thái nghiệm thu:** **HOÀN THÀNH GIAI ĐOẠN PHÁT TRIỂN VÀ KIỂM THỬ KỸ THUẬT — CHECKPOINT 5.1 (320/320 TESTS PASS, 31/31 UAT PASS, FINAL GO / PRODUCTION CUTOVER HOLD)**  

---

## I. BẢNG TỔNG HỢP TIẾN ĐỘ 10 TUẦN (EXECUTIVE TIMELINE)

| Tuần | Giai đoạn / Nội dung trọng tâm | Phân hệ chính | Khối lượng | Sản phẩm bàn giao (Deliverables) | Trạng thái |
| :---: | :--- | :--- | :---: | :--- | :---: |
| **Tuần 1** | Khảo sát bài toán, Xác định yêu cầu & Khởi tạo dự án | System Architecture & Monorepo | 8% | Đặc tả yêu cầu F&B, Khung dự án Monorepo, Docker PostgreSQL 16, Express TypeScript | `Hoàn thành` |
| **Tuần 2** | Thiết kế CSDL (ERD) & Xây dựng Nền tảng Backend | Database & Auth/RBAC | 10% | CSDL 27 bảng quan hệ 3NF, JWT Auth, Phân quyền RBAC 8 vai trò, Seed dữ liệu đa chi nhánh | `Hoàn thành` |
| **Tuần 3** | Thiết kế UI/UX & Cổng khách hàng công khai | Frontend Portal & Design System | 10% | Hệ màu F&B, Trang chủ, Thực đơn lọc/tìm kiếm, Tra cứu đặt bàn, Auth 1-click Demo | `Hoàn thành` |
| **Tuần 4** | Phân hệ Đặt bàn online & Thuật toán chống trùng bàn | Reservation & 2D Table Map | 12% | Luồng đặt bàn mã RES, Khóa Interactive Transaction đệm 15p, Sơ đồ bàn 2D lễ tân 4 màu | `Hoàn thành` |
| **Tuần 5** | Phân hệ Gọi món tại bàn & Màn hình Bếp KDS Realtime | Waiter, QR Order & Kitchen KDS | 12% | Trạm bồi bàn, Quét QR gọi món snapshot giá, Màn hình bếp KDS WebSocket Socket.IO | `Hoàn thành` |
| **Tuần 6** | Phân hệ Điểm bán hàng (POS) & Cổng thanh toán | Cashier POS & Multi-Payment | 12% | POS Thu ngân, Tính VAT/Phí/Voucher, VietQR, Sandbox VNPay/MoMo, Idempotency & Row Lock | `Hoàn thành` |
| **Tuần 7** | Kho Đa Chi Nhánh (BranchInventory), Định lượng BOM, Dual 4-Eyes & Operational Freeze | Inventory BOM, PO & Stocktake | 10% | Kho chi nhánh độc lập, Trừ kho theo BOM, Kiểm soát Dual 4-Eyes 2 cấp, Khóa kiểm kê Freeze | `Hoàn thành` |
| **Tuần 8** | Phân hệ AI Dự báo, Khuyến mãi & Cổng khách hàng | AI Holt-Winters & Customer Portal | 10% | AI dự báo doanh thu & lượng nhập kho (95% CI), Quản lý Voucher, Cổng khách hàng chống IDOR | `Hoàn thành` |
| **Tuần 9** | Dashboard Quản trị, Tối ưu hiệu năng & Kiến trúc Multi-Tab Authentication | Dashboard, Perf & Multi-Tab Auth | 8% | Super Admin & Branch Dashboard, Code-splitting React.lazy giảm 70%, Cô lập 7 tab sessionStorage | `Hoàn thành` |
| **Tuần 10** | Kiểm toán An toàn DB, Nghiệm thu Toàn diện 31 Kịch bản UAT & Bàn giao Hệ thống | Safety Guard, UAT & Production Cutover | 8% | Physical DB Guard, Nghiệm thu 31/31 UAT Pass (100%), 320/320 Automated Tests Pass (100%), Hồ sơ Final Go / Cutover Hold | `Hoàn thành` |

---

## II. CHI TIẾT TIẾN ĐỘ THỰC HIỆN TỪNG TUẦN

```
                                  TIẾN ĐỘ 10 TUẦN HƯƠNG VIỆT RMS
[T1: Khảo sát & Khởi tạo] ➔ [T2: CSDL 27 Bảng & RBAC] ➔ [T3: UI/UX & Portal] ➔ [T4: Đặt bàn & Sơ đồ 2D] ➔ [T5: Gọi món & Bếp KDS]
                                                                                                                   ↓
[T10: Nghiệm thu 31 UAT & Go/No-Go] ↵ [T9: Multi-Tab & Dashboard] ↵ [T8: AI & Voucher] ↵ [T7: Kho Branch & Dual 4-Eyes] ↵ [T6: POS & Idempotency]
```

---

### TUẦN 1: Khảo sát bài toán, Xác định yêu cầu & Khởi tạo dự án
* **Thời lượng:** Tuần thứ 1 (Khởi động dự án)
* **Mục tiêu:** Nắm bắt toàn diện bài toán nghiệp vụ F&B chuỗi nhà hàng ẩm thực Việt Nam, xác định phạm vi đề tài, thống nhất kiến trúc kỹ thuật và thiết lập môi trường phát triển Monorepo.
* **Nhiệm vụ cụ thể:**
  - [x] Khảo sát thực tế các quy trình cốt lõi: Đón tiếp khách, Đặt bàn trực tuyến, Gọi món tại bàn, Điều phối bếp KDS, Thu ngân POS, Quản trị tồn kho đa chi nhánh.
  - [x] Xác định các vấn đề sống còn cần giải quyết: Lỗi đặt trùng bàn (Overbooking), sai lệch thông tin bồi bàn - bếp, thất thoát nguyên liệu, thanh toán trùng (Double Charge), rò rỉ token giữa các ca làm việc.
  - [x] Lựa chọn Tech Stack chuẩn hiện đại: React 18, TypeScript, Vite, Tailwind CSS (Frontend); Node.js Express, Prisma ORM, PostgreSQL 16 (Backend); Socket.IO (Realtime WebSocket).
  - [x] Khởi tạo cấu trúc dự án Monorepo chuẩn NPM Workspaces (`client/`, `server/`, `docs/`, `docker-compose.yml`).
  - [x] Thiết lập biến môi trường chuẩn hóa (`.env.example`).
* **Sản phẩm bàn giao:**
  - Mã nguồn khung dự án: `client/package.json`, `server/package.json`, `docker-compose.yml`.
  - Tài liệu: [README.md](file:///E:/H%E1%BB%87%20th%E1%BB%91ng%20qu%E1%BA%A3n%20l%C3%BD%20nh%C3%A0%20h%C3%A0ng%20v%C3%A0%20%C4%91%E1%BA%B7t%20b%C3%A0n%20tr%E1%BB%B1c%20tuy%E1%BA%BFn/README.md), [ARCHITECTURE.md](file:///E:/H%E1%BB%87%20th%E1%BB%91ng%20qu%E1%BA%A3n%20l%C3%BD%20nh%C3%A0%20h%C3%A0ng%20v%C3%A0%20%C4%91%E1%BA%B7t%20b%C3%A0n%20tr%E1%BB%B1c%20tuy%E1%BA%BFn/docs/ARCHITECTURE.md), [INSTALLATION_GUIDE.md](file:///E:/H%E1%BB%87%20th%E1%BB%91ng%20qu%E1%BA%A3n%20l%C3%BD%20nh%C3%A0%20h%C3%A0ng%20v%C3%A0%20%C4%91%E1%BA%B7t%20b%C3%A0n%20tr%E1%BB%B1c%20tuy%E1%BA%BFn/docs/INSTALLATION_GUIDE.md).
* **Đánh giá tuần:** Đạt tiến độ 100%, môi trường chạy trơn tru trên máy phát triển cục bộ và container Docker.

---

### TUẦN 2: Thiết kế Cơ sở dữ liệu (ERD) & Xây dựng Nền tảng Backend
* **Thời lượng:** Tuần thứ 2
* **Mục tiêu:** Thiết kế mô hình cơ sở dữ liệu quan hệ hoàn chỉnh (27 bảng chuẩn 3NF), xây dựng kiến trúc Modular Monolith và cơ chế bảo mật xác thực, phân quyền RBAC.
* **Nhiệm vụ cụ thể:**
  - [x] Thiết kế lược đồ quan hệ thực thể (ERD): Phân hệ người dùng, chi nhánh, khu vực, bàn ăn, thực đơn, đơn hàng, hóa đơn, tồn kho chi nhánh, phiếu mua hàng, phiếu kiểm kê, ca làm việc.
  - [x] Soạn thảo Prisma Schema với 27 models, 12 enums, thiết lập khóa ngoại, ràng buộc quan hệ toàn vẹn và 52 chỉ mục (indexes) tối ưu truy vấn.
  - [x] Xây dựng module xác thực Authentication: Băm mật khẩu bằng `bcryptjs`, cấp phát JWT Token có hạn định.
  - [x] Xây dựng Middleware phân quyền RBAC 8 vai trò người dùng (`SUPER_ADMIN`, `MANAGER`, `RECEPTIONIST`, `WAITER`, `CHEF`, `CASHIER`, `STAFF`, `CUSTOMER`).
  - [x] Viết script nạp dữ liệu khởi tạo phong phú (`server/prisma/seed.ts`) với 2 chi nhánh mẫu (HV-Q1, HV-Q3) và bộ tài khoản demo đầy đủ mọi vai trò.
* **Sản phẩm bàn giao:**
  - Mã nguồn: `server/prisma/schema.prisma`, `server/src/modules/auth/`, `server/src/middleware/authMiddleware.ts`, `server/src/lib/permissions.ts`.
  - Tài liệu: [DATABASE_GUIDE.md](file:///E:/H%E1%BB%87%20th%E1%BB%91ng%20qu%E1%BA%A3n%20l%C3%BD%20nh%C3%A0%20h%C3%A0ng%20v%C3%A0%20%C4%91%E1%BA%B7t%20b%C3%A0n%20tr%E1%BB%B1c%20tuy%E1%BA%BFn/docs/DATABASE_GUIDE.md).
* **Đánh giá tuần:** Đạt tiến độ 100%, Seed dữ liệu thành công, bảo toàn tính toàn vẹn khóa ngoại.

---

### TUẦN 3: Thiết kế UI/UX & Cổng khách hàng công khai
* **Thời lượng:** Tuần thứ 3
* **Mục tiêu:** Xây dựng Design System chuyên nghiệp chuẩn ngành ẩm thực truyền thống Việt Nam, hệ thống Layout tổng và các trang thông tin dành cho khách hàng.
* **Nhiệm vụ cụ thể:**
  - [x] Định nghĩa Design Tokens: Font chữ Google Fonts (`Outfit`, `Playfair Display`), bảng màu ấm cúng (Brand Amber/Warm Orange, Stone, Emerald).
  - [x] Tạo khung giao diện dùng chung: Navbar, Footer, PageHeader, ProtectedRoute kiểm tra quyền truy cập theo vai trò.
  - [x] Phát triển Trang chủ ([HomePage.tsx](file:///E:/H%E1%BB%87%20th%E1%BB%91ng%20qu%E1%BA%A3n%20l%C3%BD%20nh%C3%A0%20h%C3%A0ng%20v%C3%A0%20%C4%91%E1%BA%B7t%20b%C3%A0n%20tr%E1%BB%B1c%20tuy%E1%BA%BFn/client/src/pages/HomePage.tsx)): Banner không gian ẩm thực, món ăn tiêu biểu và thanh đặt bàn nhanh.
  - [x] Phát triển Trang Thực đơn ([MenuPage.tsx](file:///E:/H%E1%BB%87%20th%E1%BB%91ng%20qu%E1%BA%A3n%20l%C3%BD%20nh%C3%A0%20h%C3%A0ng%20v%C3%A0%20%C4%91%E1%BA%B7t%20b%C3%A0n%20tr%E1%BB%B1c%20tuy%E1%BA%BFn/client/src/pages/MenuPage.tsx)): Phân nhóm danh mục, tìm kiếm theo tên, gắn nhãn món chay, món cay.
  - [x] Phát triển Trang Đăng nhập & Đăng ký ([LoginPage.tsx](file:///E:/H%E1%BB%87%20th%E1%BB%91ng%20qu%E1%BA%A3n%20l%C3%BD%20nh%C3%A0%20h%C3%A0ng%20v%C3%A0%20%C4%91%E1%BA%B7t%20b%C3%A0n%20tr%E1%BB%B1c%20tuy%E1%BA%BFn/client/src/pages/LoginPage.tsx)): Tích hợp bộ nút đăng nhập 1-click Demo Account cho từng vai trò kiểm thử.
  - [x] Phát triển Trang Tra cứu ([LookupPage.tsx](file:///E:/H%E1%BB%87%20th%E1%BB%91ng%20qu%E1%BA%A3n%20l%C3%BD%20nh%C3%A0%20h%C3%A0ng%20v%C3%A0%20%C4%91%E1%BA%B7t%20b%C3%A0n%20tr%E1%BB%B1c%20tuy%E1%BA%BFn/client/src/pages/LookupPage.tsx)): Tra cứu tình trạng đặt bàn bằng số điện thoại hoặc mã đặt bàn.
* **Sản phẩm bàn giao:**
  - Giao diện Frontend: `client/src/pages/{HomePage, MenuPage, LoginPage, RegisterPage, LookupPage}.tsx`.
  - Thành phần dùng chung: `client/src/components/{AppLayout, Navbar, Footer, ProtectedRoute}.tsx`.
* **Đánh giá tuần:** Đạt tiến độ 100%, giao diện tinh tế, thẩm mỹ cao, đáp ứng chuẩn Responsive di động.

---

### TUẦN 4: Phân hệ Đặt bàn online & Thuật toán chống trùng bàn
* **Thời lượng:** Tuần thứ 4
* **Mục tiêu:** Xây dựng luồng đặt bàn trực tuyến thông minh, giải quyết triệt để bài toán xung đột đặt trùng bàn (Overbooking / Double-Booking) và sơ đồ bàn 2D lễ tân trực quan.
* **Nhiệm vụ cụ thể:**
  - [x] Xây dựng trang Đặt bàn trực tuyến ([ReservationPage.tsx](file:///E:/H%E1%BB%87%20th%E1%BB%91ng%20qu%E1%BA%A3n%20l%C3%BD%20nh%C3%A0%20h%C3%A0ng%20v%C3%A0%20%C4%91%E1%BA%B7t%20b%C3%A0n%20tr%E1%BB%B1c%20tuy%E1%BA%BFn/client/src/pages/ReservationPage.tsx)): Chọn chi nhánh, ngày giờ, số lượng khách, khu vực (Sảnh trệt, VIP, Ngoài trời).
  - [x] **Thuật toán Chống trùng bàn:** Áp dụng khóa giao dịch (Interactive Transaction), kiểm tra xung đột thời gian với khoảng đệm dọn dẹp bàn 15 phút (buffer time).
  - [x] Tự động sinh mã đặt bàn định dạng chuyên nghiệp `RES-YYYYMM-XXXX`.
  - [x] Phát triển Màn hình Lễ tân ([ReceptionPage.tsx](file:///E:/H%E1%BB%87%20th%E1%BB%91ng%20qu%E1%BA%A3n%20l%C3%BD%20nh%C3%A0%20h%C3%A0ng%20v%C3%A0%20%C4%91%E1%BA%B7t%20b%C3%A0n%20tr%E1%BB%B1c%20tuy%E1%BA%BFn/client/src/pages/ReceptionPage.tsx)): Sơ đồ bàn 2D theo khu vực, phân 4 màu trạng thái (Trống, Đang phục vụ, Đã đặt, Chờ dọn), thao tác check-in mở bàn 1 chạm.
  - [x] Viết bài kiểm thử tự động xác thực thuật toán ([reservations.test.ts](file:///E:/H%E1%BB%87%20th%E1%BB%91ng%20qu%E1%BA%A3n%20l%C3%BD%20nh%C3%A0%20h%C3%A0ng%20v%C3%A0%20%C4%91%E1%BA%B7t%20b%C3%A0n%20tr%E1%BB%B1c%20tuy%E1%BA%BFn/server/tests/reservations.test.ts)).
* **Sản phẩm bàn giao:**
  - Frontend: `client/src/pages/{ReservationPage, ReceptionPage}.tsx`.
  - Backend: `server/src/modules/reservations/`, `server/src/modules/tables/`.
  - Test Suite: `server/tests/reservations.test.ts` (Pass 100%).
* **Đánh giá tuần:** Đạt tiến độ 100%, chặn 100% tình huống đặt trùng bàn cùng khung giờ.

---

### TUẦN 5: Phân hệ Gọi món tại bàn & Màn hình Bếp KDS Realtime
* **Thời lượng:** Tuần thứ 5
* **Mục tiêu:** Xây dựng luồng gọi món số hóa (bồi bàn & quét QR tại bàn) và đồng bộ thời gian thực hai chiều với màn hình bếp trưởng qua WebSocket Socket.IO.
* **Nhiệm vụ cụ thể:**
  - [x] Thiết lập hạ tầng Socket.IO Server: Phân phòng theo chi nhánh và vai trò (`room_kitchen_branchId`, `room_waiter_branchId`).
  - [x] Phát triển Trạm bồi bàn ([WaiterPage.tsx](file:///E:/H%E1%BB%87%20th%E1%BB%91ng%20qu%E1%BA%A3n%20l%C3%BD%20nh%C3%A0%20h%C3%A0ng%20v%C3%A0%20%C4%91%E1%BA%B7t%20b%C3%A0n%20tr%E1%BB%B1c%20tuy%E1%BA%BFn/client/src/pages/WaiterPage.tsx)): Chọn bàn, thêm món vào giỏ, nhập ghi chú khẩu vị (ít cay, không hành), gửi đơn trực tiếp vào bếp.
  - [x] Phát triển Trang Khách quét QR gọi món tại bàn ([QROrderPage.tsx](file:///E:/H%E1%BB%87%20th%E1%BB%91ng%20qu%E1%BA%A3n%20l%C3%BD%20nh%C3%A0%20h%C3%A0ng%20v%C3%A0%20%C4%91%E1%BA%B7t%20b%C3%A0n%20tr%E1%BB%B1c%20tuy%E1%BA%BFn/client/src/pages/QROrderPage.tsx)): Cơ chế lưu Snapshot giá món tại thời điểm gọi.
  - [x] Phát triển Màn hình Bếp KDS Realtime ([KitchenKDSPage.tsx](file:///E:/H%E1%BB%87%20th%E1%BB%91ng%20qu%E1%BA%A3n%20l%C3%BD%20nh%C3%A0%20h%C3%A0ng%20v%C3%A0%20%C4%91%E1%BA%B7t%20b%C3%A0n%20tr%E1%BB%B1c%20tuy%E1%BA%BFn/client/src/pages/KitchenKDSPage.tsx)): Nhận đơn tức thì không cần reload, âm thanh chuông báo, chuyển trạng thái chế biến 1 chạm (`PENDING` -> `COOKING` -> `READY`).
  - [x] Phát tín hiệu ngược lại cho bồi bàn biết món đã nấu xong (`READY`) để bưng ra phục vụ khách.
* **Sản phẩm bàn giao:**
  - Frontend: `client/src/pages/{WaiterPage, QROrderPage, KitchenKDSPage}.tsx`.
  - Backend: `server/src/realtime/socket.ts`, `server/src/modules/orders/`.
* **Đánh giá tuần:** Đạt tiến độ 100%, độ trễ truyền sự kiện WebSocket < 100ms.

---

### TUẦN 6: Phân hệ Điểm bán hàng (POS Thu ngân) & Cổng thanh toán
* **Thời lượng:** Tuần thứ 6
* **Mục tiêu:** Xây dựng màn hình thu ngân POS, thuật toán tính toán hóa đơn chính xác tuyệt đối, tích hợp đa cổng thanh toán và phòng chống gian lận/thanh toán trùng lặp.
* **Nhiệm vụ cụ thể:**
  - [x] Phát triển Màn hình Thu ngân POS ([CashierPage.tsx](file:///E:/H%E1%BB%87%20th%E1%BB%91ng%20qu%E1%BA%A3n%20l%C3%BD%20nh%C3%A0%20h%C3%A0ng%20v%C3%A0%20%C4%91%E1%BA%B7t%20b%C3%A0n%20tr%E1%BB%B1c%20tuy%E1%BA%BFn/client/src/pages/CashierPage.tsx)): Kiểm tra món bàn đã dùng, khấu trừ cọc, tính thuế VAT 8%, phí phục vụ 5%, áp voucher giảm giá.
  - [x] Tích hợp thanh toán đa phương thức: Tiền mặt, sinh mã VietQR động tự động điền số tiền và nội dung hóa đơn, Sandbox VNPay / MoMo.
  - [x] **Cơ chế Idempotency Key:** Ngăn chặn việc nhân viên nhấn thanh toán 2 lần sinh ra 2 hóa đơn hoặc giao dịch trùng lặp.
  - [x] **Cơ chế Khóa dòng (Row-level Lock `SELECT ... FOR UPDATE`):** Chống lỗi hoàn tiền hoặc thanh toán đồng thời (Race condition).
  - [x] In hóa đơn tạm tính và hóa đơn VAT chính thức, tự động gửi sự kiện đóng phiên bàn (`OCCUPIED` -> `CLEANING` -> `AVAILABLE`).
  - [x] Viết test suite kiểm tra độ chính xác tài chính ([billing.test.ts](file:///E:/H%E1%BB%87%20th%E1%BB%91ng%20qu%E1%BA%A3n%20l%C3%BD%20nh%C3%A0%20h%C3%A0ng%20v%C3%A0%20%C4%91%E1%BA%B7t%20b%C3%A0n%20tr%E1%BB%B1c%20tuy%E1%BA%BFn/server/tests/billing.test.ts)).
* **Sản phẩm bàn giao:**
  - Frontend: `client/src/pages/CashierPage.tsx`.
  - Backend: `server/src/modules/invoices/`, `server/src/lib/paymentGateway.ts`.
  - Test Suite: `server/tests/billing.test.ts` (Pass 100%).
* **Đánh giá tuần:** Đạt tiến độ 100%, bảo đảm không sai lệch 1 đồng VND nào trong tính toán số học tài chính.

---

### TUẦN 7: Quản trị Kho Đa Chi Nhánh (BranchInventory), Định lượng BOM, Dual FreezeFreeze
* **Thời lượng:** Tuần thứ 7
* **Mục tiêu:** Nâng cấp kiến trúc quản trị kho theo từng chi nhánh độc lập (`BranchInventory`), tự động hóa trừ kho theo định lượng món ăn (BOM) và thiết lập cơ chế kiểm soát gian lận kho nghiêm ngặt.
* **Nhiệm vụ cụ thể:**
  - [x] Xây dựng mô hình Tồn kho Chi nhánh độc lập ([BranchInventory](file:///E:/H%E1%BB%87%20th%E1%BB%91ng%20qu%E1%BA%A3n%20l%C3%BD%20nh%C3%A0%20h%C3%A0ng%20v%C3%A0%20%C4%91%E1%BA%B7t%20b%C3%A0n%20tr%E1%BB%B1c%20tuy%E1%BA%BFn/server/prisma/schema.prisma)): Quản lý tồn kho riêng biệt cho từng chi nhánh (HV-Q1, HV-Q3) với 376 nguyên vật liệu.
  - [x] Thiết lập định lượng nguyên liệu món ăn (BOM): Tự động trừ kho khi món chuyển sang `COOKING` (ghi nhận `EXPORT_RECIPE`), tự động hạch toán hao hụt khi hủy món (`EXPORT_SPOILAGE`).
  - [x] Xây dựng luồng Đơn mua hàng (Purchase Order) và Phiếu kiểm kê kho (Stocktake).
  - [x] **Cơ chế Kiểm soát Dual 4-Eyes 2 cấp độ:**
    - *Cấp 1:* Người tạo đơn mua hàng hoặc phiếu kiểm kê không thể tự duyệt đơn của chính mình (chặn HTTP 400/403).
    - *Cấp 2:* Người phê duyệt không thể tự chốt số liệu hoặc ghi sổ (chặn HTTP 400).
  - [x] **Cơ chế Đóng băng vận hành kho (Operational Freeze):** Khi chi nhánh có phiếu kiểm kê ở trạng thái `COUNTING`, toàn bộ thao tác nhập/xuất kho tại chi nhánh đó bị hệ thống khóa tuyệt đối (HTTP 400).
  - [x] Tính toán số học Decimal chuẩn xác cao, loại bỏ hoàn toàn sai số làm tròn số thực dấu phẩy động.
* **Sản phẩm bàn giao:**
  - Frontend: `client/src/pages/InventoryPage.tsx`, `client/src/components/inventory/`.
  - Backend: `server/src/modules/inventory/`, `server/src/modules/inventory/branch-inventory.service.ts`, `server/src/modules/inventory/purchase-order.service.ts`, `server/src/modules/inventory/stocktake.service.ts`.
  - Test Suites: `branch_inventory_foundation.test.ts`, `purchase_order_foundation.test.ts`, `stocktake_hardening_31c.test.ts` (Pass 100%).
* **Đánh giá tuần:** Đạt tiến độ 100%, bảo vệ an toàn kho trước mọi hành vi gian lận và sai lệch số dư.

---

### TUẦN 8: Phân hệ AI Dự báo, Khuyến mãi & Cổng khách hàng
* **Thời lượng:** Tuần thứ 8
* **Mục tiêu:** Ứng dụng mô hình toán học AI chuỗi thời gian dự báo nhu cầu nhà hàng, hoàn thiện kênh khuyến mãi Voucher và cổng thông tin cá nhân khách hàng.
* **Nhiệm vụ cụ thể:**
  - [x] Cài đặt mô hình AI Holt-Winters (Triple Exponential Smoothing): Dự báo doanh thu có tính xu hướng (trend) và chu kỳ mùa vụ 7 ngày (seasonality), tính toán sai số MAE & RMSE.
  - [x] Phát triển Trang AI Dự báo ([AIForecastPage.tsx](file:///E:/H%E1%BB%87%20th%E1%BB%91ng%20qu%E1%BA%A3n%20l%C3%BD%20nh%C3%A0%20h%C3%A0ng%20v%C3%A0%20%C4%91%E1%BA%B7t%20b%C3%A0n%20tr%E1%BB%B1c%20tuy%E1%BA%BFn/client/src/pages/AIForecastPage.tsx)): Biểu đồ dự báo doanh thu 7 ngày kế tiếp kèm dải tin cậy 95%, tự động tính toán khối lượng nguyên liệu cần nhập kho.
  - [x] Phát triển Trang Khuyến mãi ([PromotionsPage.tsx](file:///E:/H%E1%BB%87%20th%E1%BB%91ng%20qu%E1%BA%A3n%20l%C3%BD%20nh%C3%A0%20h%C3%A0ng%20v%C3%A0%20%C4%91%E1%BA%B7t%20b%C3%A0n%20tr%E1%BB%B1c%20tuy%E1%BA%BFn/client/src/pages/PromotionsPage.tsx)): Quản lý voucher theo % hoặc số tiền cố định, giới hạn chi tiêu tối thiểu và mức giảm tối đa.
  - [x] Phát triển Cổng khách hàng ([CustomerPortalPage.tsx](file:///E:/H%E1%BB%87%20th%E1%BB%91ng%20qu%E1%BA%A3n%20l%C3%BD%20nh%C3%A0%20h%C3%A0ng%20v%C3%A0%20%C4%91%E1%BA%B7t%20b%C3%A0n%20tr%E1%BB%B1c%20tuy%E1%BA%BFn/client/src/pages/CustomerPortalPage.tsx)): Lịch sử đặt bàn, điểm thưởng thành viên, cơ chế hủy đặt bàn trước 2 tiếng (chống lỗ hổng IDOR).
  - [x] Viết test suite kiểm chứng mô hình AI ([forecast.test.ts](file:///E:/H%E1%BB%87%20th%E1%BB%91ng%20qu%E1%BA%A3n%20l%C3%BD%20nh%C3%A0%20h%C3%A0ng%20v%C3%A0%20%C4%91%E1%BA%B7t%20b%C3%A0n%20tr%E1%BB%B1c%20tuy%E1%BA%BFn/server/tests/forecast.test.ts)).
* **Sản phẩm bàn giao:**
  - Frontend: `client/src/pages/{AIForecastPage, PromotionsPage, CustomerPortalPage}.tsx`.
  - Backend: `server/src/modules/{forecasts, promotions}/`.
  - Test Suite: `forecast.test.ts` (Pass 100%).
* **Đánh giá tuần:** Đạt tiến độ 100%, mô hình AI tính toán chính xác, trực quan hóa biểu đồ ấn tượng.

---

### TUẦN 9: Dashboard Quản trị, Tối ưu hiệu năng & Kiến trúc Multi-Tab Authentication
* **Thời lượng:** Tuần thứ 9
* **Mục tiêu:** Xây dựng trung tâm điều hành cho Super Admin và Quản lý chi nhánh, tối ưu hóa tốc độ tải trang frontend và giải quyết bài toán cốt lõi: Cô lập phiên làm việc đa tab.
* **Nhiệm vụ cụ thể:**
  - [x] Phát triển Dashboard Quản lý Chi nhánh ([AdminDashboardPage.tsx](file:///E:/H%E1%BB%87%20th%E1%BB%91ng%20qu%E1%BA%A3n%20l%C3%BD%20nh%C3%A0%20h%C3%A0ng%20v%C3%A0%20%C4%91%E1%BA%B7t%20b%C3%A0n%20tr%E1%BB%B1c%20tuy%E1%BA%BFn/client/src/pages/AdminDashboardPage.tsx)): KPI doanh thu, biểu đồ Recharts thời gian thực, xuất báo cáo CSV.
  - [x] Phát triển Trung tâm Chỉ huy Super Admin ([SuperAdminDashboardPage.tsx](file:///E:/H%E1%BB%87%20th%E1%BB%91ng%20qu%E1%BA%A3n%20l%C3%BD%20nh%C3%A0%20h%C3%A0ng%20v%C3%A0%20%C4%91%E1%BA%B7t%20b%C3%A0n%20tr%E1%BB%B1c%20tuy%E1%BA%BFn/client/src/pages/SuperAdminDashboardPage.tsx)): Quản lý mạng lưới chi nhánh, giám sát toàn bộ Audit Logs hệ thống.
  - [x] **Tối ưu hóa Code Splitting:** Tách nhỏ bundle với `React.lazy()` và `Suspense`, giảm kích thước gói bundle ban đầu hơn 70% (từ 819 kB xuống 245 kB).
  - [x] **Kiến trúc Cô lập phiên Multi-Tab Authentication:**
    - Thay thế hoàn toàn `localStorage` bằng `sessionStorage` để lưu trữ Access Token và User Profile.
    - Cho phép đăng nhập đồng thời 7 vai trò khác nhau trên 7 tab trình duyệt mà không bị đè token chéo.
    - Duy trì phiên khi F5 (Reload); Đăng xuất ở 1 tab không gây ảnh hưởng đến phiên làm việc của các tab còn lại.
* **Sản phẩm bàn giao:**
  - Frontend: `client/src/pages/{AdminDashboardPage, SuperAdminDashboardPage}.tsx`, `client/src/services/api.ts`.
  - Tài liệu: `MULTI_TAB_AUTH_ISOLATION_REPORT.md`.
* **Đánh giá tuần:** Đạt tiến độ 100%, tốc độ tải trang nhanh vượt bậc, triệt tiêu hoàn toàn lỗi xung đột phiên làm việc.

---

### TUẦN 10: Kiểm toán An toàn DB, Nghiệm thu Toàn diện 31 Kịch bản UAT & Bàn giao Hệ thống
* **Thời lượng:** Tuần thứ 10 (Tuần nghiệm thu & Tổng kết dự án)
* **Mục tiêu:** Thiết lập lá chắn bảo vệ cơ sở dữ liệu, thực thi kiểm thử nghiệm thu người dùng thực tế (UAT) 31 kịch bản toàn diện, thẩm định điều kiện phát hành (Go/No-Go) và hoàn thiện hồ sơ bàn giao.
* **Nhiệm vụ cụ thể:**
  - [x] **Thiết lập Safe Startup Guard & Physical Database Guard (`PHYSICAL_DB_GUARD`):**
    - Tạo script `npm run dev:test` dành riêng cho môi trường kiểm thử.
    - Backend tự động thẩm định `SELECT current_database()`: Dừng ngay lập tức nếu trỏ nhầm vào Database Production `restaurant_db`.
    - Bảo đảm an toàn tuyệt đối 100% dữ liệu Production trong suốt quá trình nghiệm thu.
  - [x] **Thực thi Nghiệm thu Toàn diện 31 Kịch bản UAT & Khắc phục DEF-01 (Checkpoints 4.1 -> 4.3):**
    - Chạy thực tế bằng Edge / Playwright Core và Test API qua 5 nhóm nghiệp vụ:
      - *Nhóm A: Multi-Tab Authentication (TC-AUTH-01 -> TC-AUTH-05):* **5/5 PASS (100%)**.
      - *Nhóm B: RBAC & Branch Data Isolation (TC-RBAC-01 -> TC-RBAC-06):* **6/6 PASS (100%)**.
      - *Nhóm C: Reservation, Waiter, KDS & BOM (TC-RES-01 -> TC-RES-06):* **6/6 PASS (100%)** (Sau khi hoàn tất Hotfix DEF-01 và tái xác minh TC-RES-06).
      - *Nhóm D: Inventory, PO, Stocktake & Dual 4-Eyes (TC-INV-01 -> TC-INV-08):* **8/8 PASS (100%)**.
      - *Nhóm E: POS, Multi-Payment, Idempotency & Reports (TC-POS-01 -> TC-POS-06):* **6/6 PASS (100%)**.
    - **Tổng kết UAT:** 31/31 EXECUTED & PASSED (Tỉ lệ đạt **100.0%**).
    - **Hotfix & Tái thẩm định DEF-01:** Khắc phục quyền bồi bàn (`WAITER`), bổ sung quyền `orders.update` vào route, phân định ranh giới trách nhiệm Đầu bếp (`CHEF`) - Bồi bàn (`WAITER`), re-throw ngoại lệ `ForbiddenError`. Xây dựng suite kiểm thử chuyên biệt `def01_waiter_served.test.ts` đạt **13/13 PASS (100%)**.
  - [x] **Đóng Toàn diện Lỗi Hồi quy & Đồng bộ Kho Đa Chi Nhánh (Checkpoint 5.1):**
    - Điều tra pháp y chi tiết 12 bài test di sản thất bại, chứng minh 100% không có lỗi ứng dụng (`0 APPLICATION_BUG`).
    - Đồng bộ kỳ vọng kiểm thử với kiến trúc tồn kho chi nhánh cô lập `BranchInventory` và chuẩn ghi nhận sổ cái `InventoryMovement (ADJUSTMENT)` của Checkpoint 3.2+.
    - Chạy lại toàn bộ regression suite: **26/26 test files PASS (100%)**, **307/307 tests PASS (100.0%)**. Tổng hợp test tự động hệ thống đạt **320/320 tests PASS (100.0%)**.
  - [x] **Kiểm toán Cơ chế Dự phòng (In-Memory Fallback) & Ngoại lệ:**
    - Cấu hình `REQUIRE_PERSISTENT_DB` ép buộc cơ sở dữ liệu vật lý; loại bỏ hoàn toàn mock fallback trong môi trường Production và Test.
    - Làm sạch dữ liệu nhạy cảm `[REDACTED]` trong nhật ký kiểm toán `AuditLog`.
  - [x] **Đóng gói & Biên dịch Bản dựng (Production Builds):**
    - Backend Server `tsc` biên dịch 100% sạch lỗi (**Exit code 0**).
    - Frontend Client `vite build` đóng gói thành công 40 modules tối ưu (**Exit code 0**, 9.13 giây).
  - [x] **Phê duyệt Quyết định Phát hành (Final Go / No-Go Decision):**
    - **Nghiệm thu Kỹ thuật Phần mềm:** **GO (ĐẠT 100%)** — Sẵn sàng phát hành chính thức.
    - **Kích hoạt Dữ liệu Production (Cutover):** **HOLD (ĐÓNG BĂNG)** — Giữ nguyên `restaurant_db` ở chế độ STRICT READ-ONLY chờ kiểm kê vật lý thực tế 376 nguyên liệu tại 2 chi nhánh HV-Q1 & HV-Q3.
  - [x] **Hồ sơ Nghiệm thu & Bàn giao Chuẩn Doanh nghiệp:** Soạn thảo đầy đủ bộ hồ sơ kỹ thuật chuyên sâu trong thư mục `docs/`.
* **Sản phẩm bàn giao:**
  - Bộ tài liệu nghiệm thu & kiểm toán Checkpoint 4.2 -> 5.1:
    - [CHECKPOINT_5_1_REGRESSION_FORENSICS.md](file:///E:/H%E1%BB%87%20th%E1%BB%91ng%20qu%E1%BA%A3n%20l%C3%BD%20nh%C3%A0%20h%C3%A0ng%20v%C3%A0%20%C4%91%E1%BA%B7t%20b%C3%A0n%20tr%E1%BB%B1c%20tuy%E1%BA%BFn/docs/CHECKPOINT_5_1_REGRESSION_FORENSICS.md)
    - [CHECKPOINT_5_1_DEF01_SECURITY_REVALIDATION.md](file:///E:/H%E1%BB%87%20th%E1%BB%91ng%20qu%E1%BA%A3n%20l%C3%BD%20nh%C3%A0%20h%C3%A0ng%20v%C3%A0%20%C4%91%E1%BA%B7t%20b%C3%A0n%20tr%E1%BB%B1c%20tuy%E1%BA%BFn/docs/CHECKPOINT_5_1_DEF01_SECURITY_REVALIDATION.md)
    - [CHECKPOINT_5_1_FALLBACK_AUDIT.md](file:///E:/H%E1%BB%87%20th%E1%BB%91ng%20qu%E1%BA%A3n%20l%C3%BD%20nh%C3%A0%20h%C3%A0ng%20v%C3%A0%20%C4%91%E1%BA%B7t%20b%C3%A0n%20tr%E1%BB%B1c%20tuy%E1%BA%BFn/docs/CHECKPOINT_5_1_FALLBACK_AUDIT.md)
    - [CHECKPOINT_5_1_DATABASE_SAFETY.md](file:///E:/H%E1%BB%87%20th%E1%BB%91ng%20qu%E1%BA%A3n%20l%C3%BD%20nh%C3%A0%20h%C3%A0ng%20v%C3%A0%20%C4%91%E1%BA%B7t%20b%C3%A0n%20tr%E1%BB%B1c%20tuy%E1%BA%BFn/docs/CHECKPOINT_5_1_DATABASE_SAFETY.md)
    - [CHECKPOINT_5_1_FULL_REGRESSION_RESULTS.md](file:///E:/H%E1%BB%87%20th%E1%BB%91ng%20qu%E1%BA%A3n%20l%C3%BD%20nh%C3%A0%20h%C3%A0ng%20v%C3%A0%20%C4%91%E1%BA%B7t%20b%C3%A0n%20tr%E1%BB%B1c%20tuy%E1%BA%BFn/docs/CHECKPOINT_5_1_FULL_REGRESSION_RESULTS.md)
    - [CHECKPOINT_5_1_FINAL_GO_NO_GO.md](file:///E:/H%E1%BB%87%20th%E1%BB%91ng%20qu%E1%BA%A3n%20l%C3%BD%20nh%C3%A0%20h%C3%A0ng%20v%C3%A0%20%C4%91%E1%BA%B7t%20b%C3%A0n%20tr%E1%BB%B1c%20tuy%E1%BA%BFn/docs/CHECKPOINT_5_1_FINAL_GO_NO_GO.md)
    - [CHECKPOINT_4_3_FINAL_UAT_REACCEPTANCE.md](file:///E:/H%E1%BB%87%20th%E1%BB%91ng%20qu%E1%BA%A3n%20l%C3%BD%20nh%C3%A0%20h%C3%A0ng%20v%C3%A0%20%C4%91%E1%BA%B7t%20b%C3%A0n%20tr%E1%BB%B1c%20tuy%E1%BA%BFn/docs/CHECKPOINT_4_3_FINAL_UAT_REACCEPTANCE.md)
    - [CHECKPOINT_5_0_PRODUCTION_READINESS.md](file:///E:/H%E1%BB%87%20th%E1%BB%91ng%20qu%E1%BA%A3n%20l%C3%BD%20nh%C3%A0%20h%C3%A0ng%20v%C3%A0%20%C4%91%E1%BA%B7t%20b%C3%A0n%20tr%E1%BB%B1c%20tuy%E1%BA%BFn/docs/CHECKPOINT_5_0_PRODUCTION_READINESS.md)
    - [CHECKPOINT_5_0_PRODUCTION_GO_NO_GO.md](file:///E:/H%E1%BB%87%20th%E1%BB%91ng%20qu%E1%BA%A3n%20l%C3%BD%20nh%C3%A0%20h%C3%A0ng%20v%C3%A0%20%C4%91%E1%BA%B7t%20b%C3%A0n%20tr%E1%BB%B1c%20tuy%E1%BA%BFn/docs/CHECKPOINT_5_0_PRODUCTION_GO_NO_GO.md)
    - [CHECKPOINT_4_2_FINAL_ACCEPTANCE_REPORT.md](file:///E:/H%E1%BB%87%20th%E1%BB%91ng%20qu%E1%BA%A3n%20l%C3%BD%20nh%C3%A0%20h%C3%A0ng%20v%C3%A0%20%C4%91%E1%BA%B7t%20b%C3%A0n%20tr%E1%BB%B1c%20tuy%E1%BA%BFn/docs/CHECKPOINT_4_2_FINAL_ACCEPTANCE_REPORT.md)
* **Đánh giá tuần:** Hoàn thành các nhiệm vụ kiểm thử, sửa lỗi và tái thẩm định bảo mật DEF-01; chuẩn hóa kiểm thử hồi quy theo kiến trúc tồn kho đa chi nhánh; kiểm toán cơ chế Persistent Database và In-Memory Fallback; hoàn thiện tài liệu nghiệm thu kỹ thuật. Dự án chuyển sang giai đoạn kiểm toán tổng hợp bằng chứng và chuẩn bị điều kiện triển khai Production.

---

## III. BIỂU ĐỒ PHÂN BỔ KHỐI LƯỢNG CÔNG VIỆC THEO TUẦN

```
Tuần 1  [████████░░░░░░░░░░░░░░░░░░░░]  8%  - Khảo sát & Khởi tạo dự án
Tuần 2  [██████████░░░░░░░░░░░░░░░░░░] 10%  - Thiết kế CSDL 27 Bảng & Auth RBAC
Tuần 3  [██████████░░░░░░░░░░░░░░░░░░] 10%  - UI/UX & Cổng khách hàng
Tuần 4  [████████████░░░░░░░░░░░░░░░░] 12%  - Đặt bàn online & Sơ đồ bàn 2D
Tuần 5  [████████████░░░░░░░░░░░░░░░░] 12%  - Gọi món QR & Bếp KDS Realtime
Tuần 6  [████████████░░░░░░░░░░░░░░░░] 12%  - POS Thu ngân, Idempotency & Row Lock
Tuần 7  [██████████░░░░░░░░░░░░░░░░░░] 10%  - Kho BranchInventory, BOM, Dual 4-Eyes & Freeze
Tuần 8  [██████████░░░░░░░░░░░░░░░░░░] 10%  - AI Dự báo Holt-Winters & Voucher
Tuần 9  [████████░░░░░░░░░░░░░░░░░░░░]  8%  - Dashboard, Code Splitting & Multi-Tab Auth
Tuần 10 [████████░░░░░░░░░░░░░░░░░░░░]  8%  - Physical DB Guard, UAT 31 Tests & Conditional Go
────────────────────────────────────────────────────────────────────────────────────────
Tổng cộng: 100% HOÀN TẤT — TOÀN BỘ 10 TUẦN ĐẠT MỤC TIÊU VƯỢT TRỘI
```

---

## IV. BẢNG THEO DÕI NGUYÊN TẮC QUẢN LÝ TIẾN ĐỘ

Để đồ án đạt chất lượng chuẩn doanh nghiệp cao nhất, toàn bộ quá trình thực hiện đều tuân thủ 5 nguyên tắc cốt lõi:

1. **Nguyên tắc "Code đi đôi với Test" (Test-Driven Mindset):** Mọi chức năng mới đều có bài kiểm thử tự động tương ứng (`reservations.test.ts`, `billing.test.ts`, `branch_inventory_foundation.test.ts`, `stocktake_hardening_31c.test.ts`...).
2. **Nguyên tắc "Bảo vệ Cơ sở dữ liệu Tuyệt đối" (Database First Safety):** Sử dụng `PHYSICAL_DB_GUARD` xác thực cơ sở dữ liệu thực tế tại cổng khởi tạo Prisma, tách biệt 100% môi trường kiểm thử `restaurant_test_db` và môi trường `restaurant_db` thật.
3. **Nguyên tắc "Tài liệu hóa liên tục & Trung thực" (Radical Transparency):** Không giấu lỗi, ghi nhận công khai mọi khuyết tật (như lỗi DEF-01 trong Checkpoint 4.2) cùng nguyên nhân gốc rễ và kế hoạch khắc phục rõ ràng.
4. **Nguyên tắc "Kiểm soát thay đổi nghiêm ngặt" (Strict Configuration Management):** Giữ nguyên Git HEAD khi thực hiện kiểm toán nghiệm thu, chỉ sửa đổi mã nguồn khi có yêu cầu phê duyệt rõ ràng.
5. **Nguyên tắc "Trải nghiệm người dùng & Vận hành thực tế" (Production Readiness):** Mọi giao diện đều giải quyết các bài toán vận hành thực tế như đăng nhập nhiều tab cùng lúc, cắt giảm dung lượng tải trang, âm thanh báo bếp, in hóa đơn nhiệt tự động.

---

## V. TÀI LIỆU VÀ MÃ NGUỒN LIÊN QUAN

* **Quyết định Nghiệm thu Kỹ thuật & Cutover (Checkpoint 5.1):** [CHECKPOINT_5_1_FINAL_GO_NO_GO.md](file:///E:/H%E1%BB%87%20th%E1%BB%91ng%20qu%E1%BA%A3n%20l%C3%BD%20nh%C3%A0%20h%C3%A0ng%20v%C3%A0%20%C4%91%E1%BA%B7t%20b%C3%A0n%20tr%E1%BB%B1c%20tuy%E1%BA%BFn/docs/CHECKPOINT_5_1_FINAL_GO_NO_GO.md)
* **Kết quả Kiểm thử Hồi quy Toàn diện 320 Tests (Checkpoint 5.1):** [CHECKPOINT_5_1_FULL_REGRESSION_RESULTS.md](file:///E:/H%E1%BB%87%20th%E1%BB%91ng%20qu%E1%BA%A3n%20l%C3%BD%20nh%C3%A0%20h%C3%A0ng%20v%C3%A0%20%C4%91%E1%BA%B7t%20b%C3%A0n%20tr%E1%BB%B1c%20tuy%E1%BA%BFn/docs/CHECKPOINT_5_1_FULL_REGRESSION_RESULTS.md)
* **Báo cáo Pháp y 12 Lỗi Hồi quy Di sản (Checkpoint 5.1):** [CHECKPOINT_5_1_REGRESSION_FORENSICS.md](file:///E:/H%E1%BB%87%20th%E1%BB%91ng%20qu%E1%BA%A3n%20l%C3%BD%20nh%C3%A0%20h%C3%A0ng%20v%C3%A0%20%C4%91%E1%BA%B7t%20b%C3%A0n%20tr%E1%BB%B1c%20tuy%E1%BA%BFn/docs/CHECKPOINT_5_1_REGRESSION_FORENSICS.md)
* **Tái thẩm định Bảo mật & Phân quyền DEF-01 (Checkpoint 5.1):** [CHECKPOINT_5_1_DEF01_SECURITY_REVALIDATION.md](file:///E:/H%E1%BB%87%20th%E1%BB%91ng%20qu%E1%BA%A3n%20l%C3%BD%20nh%C3%A0%20h%C3%A0ng%20v%C3%A0%20%C4%91%E1%BA%B7t%20b%C3%A0n%20tr%E1%BB%B1c%20tuy%E1%BA%BFn/docs/CHECKPOINT_5_1_DEF01_SECURITY_REVALIDATION.md)
* **Báo cáo Nghiệm thu Hoàn tất Checkpoint 5.2B (System Hardening & UAT Readiness):** [CHECKPOINT_5_2B_FINAL_ACCEPTANCE.md](file:///E:/H%E1%BB%87%20th%E1%BB%91ng%20qu%E1%BA%A3n%20l%C3%BD%20nh%C3%A0%20h%C3%A0ng%20v%C3%A0%20%C4%91%E1%BA%B7t%20b%C3%A0n%20tr%E1%BB%B1c%20tuy%E1%BA%BFn/docs/CHECKPOINT_5_2B_FINAL_ACCEPTANCE.md)
* **Bảng kiểm Nghiệm thu Thực tế 15 Kịch bản UAT (Checkpoint 5.2B):** [CHECKPOINT_5_2B_REAL_WORLD_UAT_CHECKLIST.md](file:///E:/H%E1%BB%87%20th%E1%BB%91ng%20qu%E1%BA%A3n%20l%C3%BD%20nh%C3%A0%20h%C3%A0ng%20v%C3%A0%20%C4%91%E1%BA%B7t%20b%C3%A0n%20tr%E1%BB%B1c%20tuy%E1%BA%BFn/docs/CHECKPOINT_5_2B_REAL_WORLD_UAT_CHECKLIST.md)
* **Cẩm nang Vận hành Môi trường Test (Checkpoint 5.2B):** [CHECKPOINT_5_2B_TEST_ENVIRONMENT_RUNBOOK.md](file:///E:/H%E1%BB%87%20th%E1%BB%91ng%20qu%E1%BA%A3n%20l%C3%BD%20nh%C3%A0%20h%C3%A0ng%20v%C3%A0%20%C4%91%E1%BA%B7t%20b%C3%A0n%20tr%E1%BB%B1c%20tuy%E1%BA%BFn/docs/CHECKPOINT_5_2B_TEST_ENVIRONMENT_RUNBOOK.md)
* **Kiểm toán Giao thức Khóa Kho & Deadlock Defense (Checkpoint 5.2B):** [CHECKPOINT_5_2B_INVENTORY_LOCK_PROTOCOL.md](file:///E:/H%E1%BB%87%20th%E1%BB%91ng%20qu%E1%BA%A3n%20l%C3%BD%20nh%C3%A0%20h%C3%A0ng%20v%C3%A0%20%C4%91%E1%BA%B7t%20b%C3%A0n%20tr%E1%BB%B1c%20tuy%E1%BA%BFn/docs/CHECKPOINT_5_2B_INVENTORY_LOCK_PROTOCOL.md)
* **Kiểm toán Đồng thời Kiểm kê Kho (Checkpoint 5.2B):** [CHECKPOINT_5_2B_STOCKTAKE_CONCURRENCY.md](file:///E:/H%E1%BB%87%20th%E1%BB%91ng%20qu%E1%BA%A3n%20l%C3%BD%20nh%C3%A0%20h%C3%A0ng%20v%C3%A0%20%C4%91%E1%BA%B7t%20b%C3%A0n%20tr%E1%BB%B1c%20tuy%E1%BA%BFn/docs/CHECKPOINT_5_2B_STOCKTAKE_CONCURRENCY.md)
* **Quy trình An toàn Số dư Đầu kỳ (Checkpoint 5.2B):** [CHECKPOINT_5_2B_OPENING_BALANCE_SAFETY.md](file:///E:/H%E1%BB%87%20th%E1%BB%91ng%20qu%E1%BA%A3n%20l%C3%BD%20nh%C3%A0%20h%C3%A0ng%20v%C3%A0%20%C4%91%E1%BA%B7t%20b%C3%A0n%20tr%E1%BB%B1c%20tuy%E1%BA%BFn/docs/CHECKPOINT_5_2B_OPENING_BALANCE_SAFETY.md)
* **Kiểm toán Gia cố Persistent DB (Checkpoint 5.2B):** [CHECKPOINT_5_2B_PERSISTENT_DB_HARDENING.md](file:///E:/H%E1%BB%87%20th%E1%BB%91ng%20qu%E1%BA%A3n%20l%C3%BD%20nh%C3%A0%20h%C3%A0ng%20v%C3%A0%20%C4%91%E1%BA%B7t%20b%C3%A0n%20tr%E1%BB%B1c%20tuy%E1%BA%BFn/docs/CHECKPOINT_5_2B_PERSISTENT_DB_HARDENING.md)
* **Kết quả Kiểm thử Hồi quy Toàn diện (Checkpoint 5.2B):** [CHECKPOINT_5_2B_FULL_REGRESSION_RESULTS.md](file:///E:/H%E1%BB%87%20th%E1%BB%91ng%20qu%E1%BA%A3n%20l%C3%BD%20nh%C3%A0%20h%C3%A0ng%20v%C3%A0%20%C4%91%E1%BA%B7t%20b%C3%A0n%20tr%E1%BB%B1c%20tuy%E1%BA%BFn/docs/CHECKPOINT_5_2B_FULL_REGRESSION_RESULTS.md)
* **Kiểm toán Tính toàn vẹn CSDL & Zero-Write Production (Checkpoint 5.2B):** [CHECKPOINT_5_2B_DATABASE_INTEGRITY.md](file:///E:/H%E1%BB%87%20th%E1%BB%91ng%20qu%E1%BA%A3n%20l%C3%BD%20nh%C3%A0%20h%C3%A0ng%20v%C3%A0%20%C4%91%E1%BA%B7t%20b%C3%A0n%20tr%E1%BB%B1c%20tuy%E1%BA%BFn/docs/CHECKPOINT_5_2B_DATABASE_INTEGRITY.md)
* **Nhật ký Thay đổi Kỹ thuật (Checkpoint 5.2B):** [CHECKPOINT_5_2B_IMPLEMENTATION_CHANGELOG.md](file:///E:/H%E1%BB%87%20th%E1%BB%91ng%20qu%E1%BA%A3n%20l%C3%BD%20nh%C3%A0%20h%C3%A0ng%20v%C3%A0%20%C4%91%E1%BA%B7t%20b%C3%A0n%20tr%E1%BB%B1c%20tuy%E1%BA%BFn/docs/CHECKPOINT_5_2B_IMPLEMENTATION_CHANGELOG.md)
* **Kiểm toán Fallback & Re-throw Ngoại lệ (Checkpoint 5.1):** [CHECKPOINT_5_1_FALLBACK_AUDIT.md](file:///E:/H%E1%BB%87%20th%E1%BB%91ng%20qu%E1%BA%A3n%20l%C3%BD%20nh%C3%A0%20h%C3%A0ng%20v%C3%A0%20%C4%91%E1%BA%B7t%20b%C3%A0n%20tr%E1%BB%B1c%20tuy%E1%BA%BFn/docs/CHECKPOINT_5_1_FALLBACK_AUDIT.md)
* **Xác minh An toàn Database & Physical Guard (Checkpoint 5.1):** [CHECKPOINT_5_1_DATABASE_SAFETY.md](file:///E:/H%E1%BB%87%20th%E1%BB%91ng%20qu%E1%BA%A3n%20l%C3%BD%20nh%C3%A0%20h%C3%A0ng%20v%C3%A0%20%C4%91%E1%BA%B7t%20b%C3%A0n%20tr%E1%BB%B1c%20tuy%E1%BA%BFn/docs/CHECKPOINT_5_1_DATABASE_SAFETY.md)
* **Tái Nghiệm thu Toàn diện 31 Kịch bản UAT (Checkpoint 4.3):** [CHECKPOINT_4_3_FINAL_UAT_REACCEPTANCE.md](file:///E:/H%E1%BB%87%20th%E1%BB%91ng%20qu%E1%BA%A3n%20l%C3%BD%20nh%C3%A0%20h%C3%A0ng%20v%C3%A0%20%C4%91%E1%BA%B7t%20b%C3%A0n%20tr%E1%BB%B1c%20tuy%E1%BA%BFn/docs/CHECKPOINT_4_3_FINAL_UAT_REACCEPTANCE.md)
* **Hồ sơ Nghiệm thu Thực tế 31 Kịch bản UAT ban đầu:** [CHECKPOINT_4_2_FINAL_ACCEPTANCE_REPORT.md](file:///E:/H%E1%BB%87%20th%E1%BB%91ng%20qu%E1%BA%A3n%20l%C3%BD%20nh%C3%A0%20h%C3%A0ng%20v%C3%A0%20%C4%91%E1%BA%B7t%20b%C3%A0n%20tr%E1%BB%B1c%20tuy%E1%BA%BFn/docs/CHECKPOINT_4_2_FINAL_ACCEPTANCE_REPORT.md)
* **Bằng chứng Truy vấn Cơ sở dữ liệu Thực tế:** [CHECKPOINT_4_2_DATABASE_EVIDENCE.md](file:///E:/H%E1%BB%87%20th%E1%BB%91ng%20qu%E1%BA%A3n%20l%C3%BD%20nh%C3%A0%20h%C3%A0ng%20v%C3%A0%20%C4%91%E1%BA%B7t%20b%C3%A0n%20tr%E1%BB%B1c%20tuy%E1%BA%BFn/docs/CHECKPOINT_4_2_DATABASE_EVIDENCE.md)
* **Cơ chế An toàn Khởi động và Physical Guard:** [CHECKPOINT_4_1B_SAFE_STARTUP_GUARD.md](file:///E:/H%E1%BB%87%20th%E1%BB%91ng%20qu%E1%BA%A3n%20l%C3%BD%20nh%C3%A0%20h%C3%A0ng%20v%C3%A0%20%C4%91%E1%BA%B7t%20b%C3%A0n%20tr%E1%BB%B1c%20tuy%E1%BA%BFn/docs/CHECKPOINT_4_1B_SAFE_STARTUP_GUARD.md)
* **Kiến trúc Hệ thống Toàn diện:** [ARCHITECTURE.md](file:///E:/H%E1%BB%87%20th%E1%BB%91ng%20qu%E1%BA%A3n%20l%C3%BD%20nh%C3%A0%20h%C3%A0ng%20v%C3%A0%20%C4%91%E1%BA%B7t%20b%C3%A0n%20tr%E1%BB%B1c%20tuy%E1%BA%BFn/docs/ARCHITECTURE.md)
* **Cẩm nang Cơ sở Dữ liệu 27 Bảng:** [DATABASE_GUIDE.md](file:///E:/H%E1%BB%87%20th%E1%BB%91ng%20qu%E1%BA%A3n%20l%C3%BD%20nh%C3%A0%20h%C3%A0ng%20v%C3%A0%20%C4%91%E1%BA%B7t%20b%C3%A0n%20tr%E1%BB%B1c%20tuy%E1%BA%BFn/docs/DATABASE_GUIDE.md)
* **Kế hoạch Cắt chuyển Triển khai Production:** [PRODUCTION_MIGRATION_RUNBOOK.md](file:///E:/H%E1%BB%87%20th%E1%BB%91ng%20qu%E1%BA%A3n%20l%C3%BD%20nh%C3%A0%20h%C3%A0ng%20v%C3%A0%20%C4%91%E1%BA%B7t%20b%C3%A0n%20tr%E1%BB%B1c%20tuy%E1%BA%BFn/docs/PRODUCTION_MIGRATION_RUNBOOK.md)

---

## VI. TRẠNG THÁI NGHIỆM THU TỔNG THỂ DỰ ÁN & ĐIỀU KIỆN TRIỂN KHAI PRODUCTION

### TRẠNG THÁI NGHIỆM THU TỔNG THỂ DỰ ÁN

**HOÀN THÀNH TOÀN DIỆN GIAI ĐOẠN PHÁT TRIỂN, HARDENING & SẴN SÀNG UAT THỰC TẾ — CHECKPOINT 5.2B**

Theo kết quả kiểm toán và nghiệm thu tại Checkpoint 5.2B:

- 26/26 regression test files PASS.
- 307/307 Core Regression Tests PASS (100.0%).
- 13/13 DEF-01 Security Tests PASS.
- Backend TypeScript compilation (`tsc`): Exit Code 0.
- Frontend Vite production build (`vite build`): Exit Code 0.
- Vòng đời kiểm kê kho (Stocktake DRAFT -> COUNTING): Nguyên tử, Advisory Lock, Snapshot tức thì, kích hoạt Freeze đồng bộ.
- Giao thức khóa kho toàn diện: Chuẩn hóa trên cả 4 write paths (Advisory Lock -> Freeze Guard -> Row Lock ASC), triệt tiêu điều kiện Deadlock.
- Khởi động an toàn: Persistent DB Enforcement cứng (`REQUIRE_PERSISTENT_DB=true`), cấm 100% In-Memory Fallback tại runtime test.
- Seeder số dư đầu kỳ kiểm thử (`seed_test_opening_balance.ts`): Tự bảo vệ bằng Physical DB Guard, Idempotency, nạp thành công trên HV-Q1 & HV-Q3.
- Base Git HEAD được bảo toàn nguyên vẹn: `6a0d1aaf520f82e7ece20022e77027ae47aad694`.
- Cơ sở dữ liệu sản xuất `restaurant_db`: BẢO TOÀN NGUYÊN VẸN (STRICT ZERO-WRITE).

**Quyết định nghiệm thu kép (Dual Decision):**

- **Nghiệm thu kỹ thuật phần mềm (Software Technical Acceptance):** **GO** — Hệ thống phần mềm hoàn thiện 100%, sẵn sàng cho phiên kiểm thử chấp nhận người dùng thực tế (Manual UAT).
- **Production Cutover (Kích hoạt Sản xuất):** **HOLD (Chờ)** — Tiếp tục giữ Production `restaurant_db` ở chế độ STRICT READ-ONLY. Nghiêm cấm ghi dữ liệu cho đến khi hoàn tất kiểm kê kho thực tế tại hai cơ sở HV-Q1 và HV-Q3.

### TRẠNG THÁI TUẦN 10

Hoàn thành xuất sắc toàn bộ các mục tiêu của Tuần 10: Sửa lỗi hồi quy, tái thẩm định bảo mật DEF-01, gia cố Persistent DB, hoàn thiện vòng đời kiểm kê và giao thức khóa kho chống Deadlock, chuẩn bị bộ hồ sơ 15 kịch bản UAT và Runbook vận hành.

Dự án bước vào giai đoạn Nghiệm thu Chấp nhận Thực tế (Real-World UAT) với người dùng cuối và Ban Vận hành F&B trước khi tiến hành chuyển đổi dữ liệu sản xuất (Production Cutover).

# KẾ HOẠCH VÀ TIẾN ĐỘ THỰC HIỆN ĐỒ ÁN (10 TUẦN)
## HỆ THỐNG QUẢN LÝ NHÀ HÀNG VÀ ĐẶT BÀN TRỰC TUYẾN
### (Restaurant Management and Online Table Reservation System)

> **Loại hình:** Đồ án tốt nghiệp / Đồ án chuyên ngành Công nghệ phần mềm  
> **Thời gian thực hiện:** 10 tuần  
> **Mô hình phát triển:** Agile / Scrum rút gọn (Sprints 1 tuần)  
> **Kiến trúc:** Monorepo + Modular Monolith + Realtime WebSocket  
> **Trạng thái nghiệm thu:** **HOÀN THÀNH 100% (READY FOR ACADEMIC DEMO)**  

---

## I. BẢNG TỔNG HỢP TIẾN ĐỘ 10 TUẦN (EXECUTIVE TIMELINE)

| Tuần | Giai đoạn / Nội dung trọng tâm | Phân hệ chính | Khối lượng | Sản phẩm bàn giao (Deliverables) | Trạng thái |
| :---: | :--- | :--- | :---: | :--- | :---: |
| **Tuần 1** | Khảo sát bài toán, Xác định yêu cầu & Khởi tạo dự án | System Architecture & Monorepo | 8% | Tài liệu đặc tả yêu cầu, Khung dự án Monorepo, Docker PostgreSQL | `Hoàn thành` |
| **Tuần 2** | Thiết kế CSDL (ERD) & Xây dựng Nền tảng Backend | Database & Auth/RBAC | 10% | CSDL 24 bảng quan hệ, JWT Auth, Phân quyền 8 vai trò, Seed dữ liệu | `Hoàn thành` |
| **Tuần 3** | Thiết kế UI/UX & Cổng khách hàng công khai | Frontend Portal & Layout | 10% | Hệ màu F&B, Trang chủ, Xem thực đơn, Tra cứu đặt bàn, Auth 1-click | `Hoàn thành` |
| **Tuần 4** | Phân hệ Đặt bàn online & Thuật toán chống trùng bàn | Reservation & 2D Table Map | 12% | Trang đặt bàn, Thuật toán Buffer time 15 phút, Sơ đồ bàn lễ tân 2D | `Hoàn thành` |
| **Tuần 5** | Phân hệ Gọi món tại bàn & Màn hình Bếp KDS Realtime | Waiter, QR Order & Kitchen KDS | 12% | Gọi món QR tại bàn, Trạm bồi bàn, Bếp KDS WebSocket Socket.IO | `Hoàn thành` |
| **Tuần 6** | Phân hệ Điểm bán hàng (POS) & Cổng thanh toán | Cashier POS & Payments | 12% | POS Thu ngân, Tính VAT/Phí/Voucher, VietQR, Sandbox VNPay/MoMo, Row Lock | `Hoàn thành` |
| **Tuần 7** | Quản lý Kho, Định lượng món (BOM) & Phân ca tuần | Inventory BOM & Shift Scheduler | 10% | Định lượng nguyên liệu món ăn, Trừ kho tự động, Thẻ kho, Xếp ca trực | `Hoàn thành` |
| **Tuần 8** | Phân hệ AI Dự báo, Khuyến mãi & Cổng khách hàng | AI Holt-Winters & Promotions | 10% | AI dự báo doanh thu & nguyên liệu nhập, Quản lý Voucher, Customer Portal | `Hoàn thành` |
| **Tuần 9** | Dashboard Quản trị, Tối ưu hiệu năng & Kiểm thử tự động | Dashboard, Perf & Test Suites | 8% | Super Admin & Branch Dashboard, Code-splitting React.lazy, 73/73 Tests Pass | `Hoàn thành` |
| **Tuần 10** | Sao lưu CSDL, Hoàn thiện Báo cáo & Diễn tập bảo vệ | Disaster Recovery & Final Demo | 8% | Script Backup/Restore, Baseline Migration, Slide thuyết trình, Kịch bản Demo | `Hoàn thành` |

---

## II. CHI TIẾT TIẾN ĐỘ THỰC HIỆN TỪNG TUẦN

```
                    TIẾN ĐỘ 10 TUẦN ĐỒ ÁN TỐT NGHIỆP
[T1: Khảo sát] ➔ [T2: CSDL & Auth] ➔ [T3: UI Portal] ➔ [T4: Đặt bàn & Sơ đồ] ➔ [T5: Bếp KDS]
       ↓
[T6: POS Thu ngân] ➔ [T7: Kho BOM & Ca trực] ➔ [T8: AI & Voucher] ➔ [T9: Kiểm thử & Perf] ➔ [T10: Nghiệm thu]
```

---

### TUẦN 1: Khảo sát bài toán, Xác định yêu cầu & Khởi tạo dự án
* **Thời lượng:** Tuần thứ 1 (Tuần khởi động)
* **Mục tiêu:** Nắm bắt toàn diện nghiệp vụ nhà hàng F&B, xác định phạm vi đề tài, thống nhất công nghệ và thiết lập môi trường phát triển monorepo.
* **Nhiệm vụ cụ thể:**
  - [x] Khảo sát thực tế các quy trình: Đón tiếp khách, Đặt bàn online, Gọi món tại bàn, Vận hành bếp, Thu ngân POS, Kiểm kê kho.
  - [x] Xác định các vấn đề tồn đọng cần giải quyết: Lỗi đặt trùng bàn (Overbooking), sai sót truyền tin giữa bồi bàn và bếp, thất thoát nguyên liệu kho.
  - [x] Lựa chọn Tech Stack: React 18, Vite, Tailwind CSS (Frontend); Node.js Express, Prisma ORM, PostgreSQL 16 (Backend); Socket.IO (Realtime).
  - [x] Khởi tạo cấu trúc dự án Monorepo (`client/`, `server/`, `docs/`, `docker-compose.yml`).
  - [x] Thiết lập biến môi trường chuẩn hóa (`.env.example`).
* **Sản phẩm bàn giao:**
  - Mã nguồn khung dự án: `client/package.json`, `server/package.json`, `docker-compose.yml`.
  - Tài liệu: [README.md](file:///e:/H%E1%BB%87%20th%E1%BB%91ng%20qu%E1%BA%A3n%20l%C3%BD%20nh%C3%A0%20h%C3%A0ng%20v%C3%A0%20%C4%91%E1%BA%B7t%20b%C3%A0n%20tr%E1%BB%B1c%20tuy%E1%BA%BFn/README.md), [ARCHITECTURE.md](file:///e:/H%E1%BB%87%20th%E1%BB%91ng%20qu%E1%BA%A3n%20l%C3%BD%20nh%C3%A0%20h%C3%A0ng%20v%C3%A0%20%C4%91%E1%BA%B7t%20b%C3%A0n%20tr%E1%BB%B1c%20tuy%E1%BA%BFn/docs/ARCHITECTURE.md), [INSTALLATION_GUIDE.md](file:///e:/H%E1%BB%87%20th%E1%BB%91ng%20qu%E1%BA%A3n%20l%C3%BD%20nh%C3%A0%20h%C3%A0ng%20v%C3%A0%20%C4%91%E1%BA%B7t%20b%C3%A0n%20tr%E1%BB%B1c%20tuy%E1%BA%BFn/docs/INSTALLATION_GUIDE.md).
* **Đánh giá tuần:** Đạt tiến độ 100%, môi trường chạy trơn tru trên máy phát triển.

---

### TUẦN 2: Thiết kế Cơ sở dữ liệu (ERD) & Xây dựng Nền tảng Backend
* **Thời lượng:** Tuần thứ 2
* **Mục tiêu:** Thiết kế mô hình cơ sở dữ liệu quan hệ hoàn chỉnh (24+ bảng chuẩn 3NF), xây dựng kiến trúc Modular Monolith và cơ chế phân quyền RBAC.
* **Nhiệm vụ cụ thể:**
  - [x] Thiết kế lược đồ quan hệ thực thể (ERD): Phân hệ người dùng, chi nhánh, khu vực, bàn ăn, thực đơn, đơn hàng, hóa đơn, kho hàng, ca làm việc.
  - [x] Soạn thảo Prisma Schema với 24 models, 9 enums, thiết lập khóa ngoại và chỉ mục (indexes).
  - [x] Xây dựng module xác thực Authentication: Mã hóa mật khẩu bcryptjs, cấp phát JWT Token.
  - [x] Xây dựng Middleware phân quyền RBAC 8 vai trò (`SUPER_ADMIN`, `MANAGER`, `RECEPTIONIST`, `WAITER`, `CHEF`, `CASHIER`, `STAFF`, `CUSTOMER`).
  - [x] Viết script nạp dữ liệu khởi tạo phong phú ([seed.ts](file:///e:/H%E1%BB%87%20th%E1%BB%91ng%20qu%E1%BA%A3n%20l%C3%BD%20nh%C3%A0%20h%C3%A0ng%20v%C3%A0%20%C4%91%E1%BA%B7t%20b%C3%A0n%20tr%E1%BB%B1c%20tuy%E1%BA%BFn/server/prisma/seed.ts)) với 2 chi nhánh mẫu và tài khoản demo.
* **Sản phẩm bàn giao:**
  - Mã nguồn: [schema.prisma](file:///e:/H%E1%BB%87%20th%E1%BB%91ng%20qu%E1%BA%A3n%20l%C3%BD%20nh%C3%A0%20h%C3%A0ng%20v%C3%A0%20%C4%91%E1%BA%B7t%20b%C3%A0n%20tr%E1%BB%B1c%20tuy%E1%BA%BFn/server/prisma/schema.prisma), `server/src/modules/auth/`, `server/src/middleware/authMiddleware.ts`.
  - Tài liệu: [DATABASE_GUIDE.md](file:///e:/H%E1%BB%87%20th%E1%BB%91ng%20qu%E1%BA%A3n%20l%C3%BD%20nh%C3%A0%20h%C3%A0ng%20v%C3%A0%20%C4%91%E1%BA%B7t%20b%C3%A0n%20tr%E1%BB%B1c%20tuy%E1%BA%BFn/docs/DATABASE_GUIDE.md).
* **Đánh giá tuần:** Đạt tiến độ 100%, Seed dữ liệu thành công không lỗi quan hệ ràng buộc.

---

### TUẦN 3: Thiết kế UI/UX & Cổng khách hàng công khai
* **Thời lượng:** Tuần thứ 3
* **Mục tiêu:** Xây dựng Design System chuyên nghiệp chuẩn ngành ẩm thực, hệ thống Layout tổng và các trang thông tin dành cho khách hàng.
* **Nhiệm vụ cụ thể:**
  - [x] Định nghĩa Design Tokens: Font chữ Google Fonts (`Outfit`, `Playfair Display`), bảng màu ấm áp (Brand Amber/Orange, Stone, Emerald).
  - [x] Tạo khung giao diện dùng chung: Navbar, Footer, PageHeader, ProtectedRoute kiểm tra quyền.
  - [x] Phát triển Trang chủ ([HomePage.tsx](file:///e:/H%E1%BB%87%20th%E1%BB%91ng%20qu%E1%BA%A3n%20l%C3%BD%20nh%C3%A0%20h%C3%A0ng%20v%C3%A0%20%C4%91%E1%BA%B7t%20b%C3%A0n%20tr%E1%BB%B1c%20tuy%E1%BA%BFn/client/src/pages/HomePage.tsx)): Banner món ăn nổi bật, giới thiệu không gian và thanh đặt bàn nhanh.
  - [x] Phát triển Trang Thực đơn ([MenuPage.tsx](file:///e:/H%E1%BB%87%20th%E1%BB%91ng%20qu%E1%BA%A3n%20l%C3%BD%20nh%C3%A0%20h%C3%A0ng%20v%C3%A0%20%C4%91%E1%BA%B7t%20b%C3%A0n%20tr%E1%BB%B1c%20tuy%E1%BA%BFn/client/src/pages/MenuPage.tsx)): Lọc danh mục, tìm kiếm, gắn nhãn món chay, món cay.
  - [x] Phát triển Trang Đăng nhập & Đăng ký ([LoginPage.tsx](file:///e:/H%E1%BB%87%20th%E1%BB%91ng%20qu%E1%BA%A3n%20l%C3%BD%20nh%C3%A0%20h%C3%A0ng%20v%C3%A0%20%C4%91%E1%BA%B7t%20b%C3%A0n%20tr%E1%BB%B1c%20tuy%E1%BA%BFn/client/src/pages/LoginPage.tsx)): Tích hợp bộ nút đăng nhập 1-click cho từng vai trò demo.
  - [x] Phát triển Trang Tra cứu ([LookupPage.tsx](file:///e:/H%E1%BB%87%20th%E1%BB%91ng%20qu%E1%BA%A3n%20l%C3%BD%20nh%C3%A0%20h%C3%A0ng%20v%C3%A0%20%C4%91%E1%BA%B7t%20b%C3%A0n%20tr%E1%BB%B1c%20tuy%E1%BA%BFn/client/src/pages/LookupPage.tsx)): Tra cứu tình trạng đặt bàn bằng số điện thoại.
* **Sản phẩm bàn giao:**
  - Giao diện Frontend: `client/src/pages/{HomePage, MenuPage, LoginPage, RegisterPage, LookupPage}.tsx`.
  - Thành phần dùng chung: `client/src/components/{AppLayout, Navbar, Footer}.tsx`.
* **Đánh giá tuần:** Đạt tiến độ 100%, giao diện hiện đại, trực quan, hỗ trợ responsive di động.

---

### TUẦN 4: Phân hệ Đặt bàn online & Thuật toán chống trùng bàn
* **Thời lượng:** Tuần thứ 4
* **Mục tiêu:** Xây dựng luồng đặt bàn trực tuyến thông minh, giải quyết triệt để bài toán xung đột đặt trùng bàn (Double-Booking) và sơ đồ bàn 2D lễ tân.
* **Nhiệm vụ cụ thể:**
  - [x] Xây dựng trang Đặt bàn trực tuyến ([ReservationPage.tsx](file:///e:/H%E1%BB%87%20th%E1%BB%91ng%20qu%E1%BA%A3n%20l%C3%BD%20nh%C3%A0%20h%C3%A0ng%20v%C3%A0%20%C4%91%E1%BA%B7t%20b%C3%A0n%20tr%E1%BB%B1c%20tuy%E1%BA%BFn/client/src/pages/ReservationPage.tsx)): Chọn chi nhánh, ngày giờ, số khách, khu vực (VIP, Ngoài trời, Sảnh trệt).
  - [x] **Thuật toán Chống trùng bàn:** Áp dụng khóa giao dịch (Interactive Transaction), kiểm tra xung đột thời gian với khoảng đệm dọn dẹp bàn 15 phút (buffer time).
  - [x] Tự động sinh mã đặt bàn định dạng chuyên nghiệp `RES-YYYYMM-XXXX`.
  - [x] Phát triển Màn hình Lễ tân ([ReceptionPage.tsx](file:///e:/H%E1%BB%87%20th%E1%BB%91ng%20qu%E1%BA%A3n%20l%C3%BD%20nh%C3%A0%20h%C3%A0ng%20v%C3%A0%20%C4%91%E1%BA%B7t%20b%C3%A0n%20tr%E1%BB%B1c%20tuy%E1%BA%BFn/client/src/pages/ReceptionPage.tsx)): Sơ đồ bàn 2D theo khu vực, phân 4 màu trạng thái (Trống, Đang phục vụ, Đã đặt, Chờ dọn), thao tác check-in khách 1 chạm.
  - [x] Viết bài kiểm thử tự động xác thực thuật toán ([reservations.test.ts](file:///e:/H%E1%BB%87%20th%E1%BB%91ng%20qu%E1%BA%A3n%20l%C3%BD%20nh%C3%A0%20h%C3%A0ng%20v%C3%A0%20%C4%91%E1%BA%B7t%20b%C3%A0n%20tr%E1%BB%B1c%20tuy%E1%BA%BFn/server/tests/reservations.test.ts)).
* **Sản phẩm bàn giao:**
  - Frontend: `client/src/pages/{ReservationPage, ReceptionPage}.tsx`.
  - Backend: `server/src/modules/reservations/`, `server/src/modules/tables/`.
  - Test Suite: `server/tests/reservations.test.ts` (Pass 100%).
* **Đánh giá tuần:** Đạt tiến độ 100%, chặn 100% trường hợp đặt trùng bàn cùng khung giờ.

---

### TUẦN 5: Phân hệ Gọi món tại bàn & Màn hình Bếp KDS Realtime
* **Thời lượng:** Tuần thứ 5
* **Mục tiêu:** Xây dựng luồng gọi món số hóa (bồi bàn & quét QR tại bàn) và đồng bộ thời gian thực hai chiều với màn hình bếp trưởng qua WebSocket Socket.IO.
* **Nhiệm vụ cụ thể:**
  - [x] Thiết lập hạ tầng Socket.IO Server: Phân phòng theo chi nhánh và vai trò (`room_kitchen`, `room_waiter`).
  - [x] Phát triển Trạm bồi bàn ([WaiterPage.tsx](file:///e:/H%E1%BB%87%20th%E1%BB%91ng%20qu%E1%BA%A3n%20l%C3%BD%20nh%C3%A0%20h%C3%A0ng%20v%C3%A0%20%C4%91%E1%BA%B7t%20b%C3%A0n%20tr%E1%BB%B1c%20tuy%E1%BA%BFn/client/src/pages/WaiterPage.tsx)): Chọn bàn, thêm món vào giỏ, nhập ghi chú đặc biệt (không hành, ít ngọt), gửi trực tiếp vào bếp.
  - [x] Phát triển Trang Khách quét QR gọi món tại bàn ([QROrderPage.tsx](file:///e:/H%E1%BB%87%20th%E1%BB%91ng%20qu%E1%BA%A3n%20l%C3%BD%20nh%C3%A0%20h%C3%A0ng%20v%C3%A0%20%C4%91%E1%BA%B7t%20b%C3%A0n%20tr%E1%BB%B1c%20tuy%E1%BA%BFn/client/src/pages/QROrderPage.tsx)): Cơ chế lưu Snapshot giá món tại thời điểm gọi.
  - [x] Phát triển Màn hình Bếp KDS Realtime ([KitchenKDSPage.tsx](file:///e:/H%E1%BB%87%20th%E1%BB%91ng%20qu%E1%BA%A3n%20l%C3%BD%20nh%C3%A0%20h%C3%A0ng%20v%C3%A0%20%C4%91%E1%BA%B7t%20b%C3%A0n%20tr%E1%BB%B1c%20tuy%E1%BA%BFn/client/src/pages/KitchenKDSPage.tsx)): Nhận đơn tức thì không cần reload, âm thanh báo hiệu, chuyển trạng thái chế biến 1 chạm (`Chờ nhận` -> `Đang nấu` -> `Sẵn sàng bưng`).
  - [x] Đồng bộ ngược lại cho bồi bàn biết món đã nấu xong để bưng ra phục vụ khách.
* **Sản phẩm bàn giao:**
  - Frontend: `client/src/pages/{WaiterPage, QROrderPage, KitchenKDSPage}.tsx`.
  - Backend: `server/src/realtime/socket.ts`, `server/src/modules/orders/`.
* **Đánh giá tuần:** Đạt tiến độ 100%, độ trễ truyền sự kiện WebSocket < 100ms.

---

### TUẦN 6: Phân hệ Điểm bán hàng (POS Thu ngân) & Cổng thanh toán
* **Thời lượng:** Tuần thứ 6
* **Mục tiêu:** Xây dựng màn hình thu ngân POS, thuật toán tính toán hóa đơn chính xác tuyệt đối, tích hợp đa cổng thanh toán và phòng chống gian lận kép.
* **Nhiệm vụ cụ thể:**
  - [x] Phát triển Màn hình Thu ngân POS ([CashierPage.tsx](file:///e:/H%E1%BB%87%20th%E1%BB%91ng%20qu%E1%BA%A3n%20l%C3%BD%20nh%C3%A0%20h%C3%A0ng%20v%C3%A0%20%C4%91%E1%BA%B7t%20b%C3%A0n%20tr%E1%BB%B1c%20tuy%E1%BA%BFn/client/src/pages/CashierPage.tsx)): Kiểm tra món bàn đã dùng, khấu trừ cọc đặt bàn, tính thuế VAT 8%, phí phục vụ 5%, áp mã giảm giá.
  - [x] Tích hợp thanh toán đa phương thức: Tiền mặt, sinh mã VietQR động tự động điền số tiền và nội dung, Sandbox VNPay / MoMo.
  - [x] **Cơ chế Idempotency Key:** Ngăn chặn việc nhân viên nhấn 2 lần sinh ra 2 hóa đơn trùng lặp.
  - [x] **Cơ chế Khóa dòng (Row-level Lock `SELECT ... FOR UPDATE`):** Chống lỗi hoàn tiền trùng lặp (Double-refund prevention).
  - [x] In hóa đơn nhiệt tự động và gửi sự kiện giải phóng bàn sau khi thanh toán thành công.
  - [x] Viết test suite kiểm tra độ chính xác tài chính ([billing.test.ts](file:///e:/H%E1%BB%87%20th%E1%BB%91ng%20qu%E1%BA%A3n%20l%C3%BD%20nh%C3%A0%20h%C3%A0ng%20v%C3%A0%20%C4%91%E1%BA%B7t%20b%C3%A0n%20tr%E1%BB%B1c%20tuy%E1%BA%BFn/server/tests/billing.test.ts)).
* **Sản phẩm bàn giao:**
  - Frontend: `client/src/pages/CashierPage.tsx`.
  - Backend: `server/src/modules/invoices/`, `server/src/lib/paymentGateway.ts`.
  - Test Suite: `server/tests/billing.test.ts` (Pass 100%).
* **Đánh giá tuần:** Đạt tiến độ 100%, bảo đảm không sai lệch 1 đồng VND nào trong tính toán.

---

### TUẦN 7: Quản lý Kho, Định lượng món (BOM) & Lịch phân ca nhân viên
* **Thời lượng:** Tuần thứ 7
* **Mục tiêu:** Thiết lập định lượng nguyên liệu món ăn (BOM), tự động trừ kho khi hóa đơn hoàn tất và hệ thống phân ca làm việc chống trùng lặp.
* **Nhiệm vụ cụ thể:**
  - [x] Xây dựng trang Quản lý Thực đơn & Định lượng ([MenuManagementPage.tsx](file:///e:/H%E1%BB%87%20th%E1%BB%91ng%20qu%E1%BA%A3n%20l%C3%BD%20nh%C3%A0%20h%C3%A0ng%20v%C3%A0%20%C4%91%E1%BA%B7t%20b%C3%A0n%20tr%E1%BB%B1c%20tuy%E1%BA%BFn/client/src/pages/MenuManagementPage.tsx)): Thiết lập công thức chế biến từng món ăn (`RecipeItem`).
  - [x] Xây dựng trang Quản lý Kho ([InventoryPage.tsx](file:///e:/H%E1%BB%87%20th%E1%BB%91ng%20qu%E1%BA%A3n%20l%C3%BD%20nh%C3%A0%20h%C3%A0ng%20v%C3%A0%20%C4%91%E1%BA%B7t%20b%C3%A0n%20tr%E1%BB%B1c%20tuy%E1%BA%BFn/client/src/pages/InventoryPage.tsx)): Tự động xuất kho theo BOM khi thanh toán, ghi nhận Thẻ kho (Inventory Ledger), cảnh báo nguyên liệu chạm mức tối thiểu.
  - [x] Xây dựng Lịch phân ca tuần ([ShiftSchedulerPage.tsx](file:///e:/H%E1%BB%87%20th%E1%BB%91ng%20qu%E1%BA%A3n%20l%C3%BD%20nh%C3%A0%20h%C3%A0ng%20v%C3%A0%20%C4%91%E1%BA%B7t%20b%C3%A0n%20tr%E1%BB%B1c%20tuy%E1%BA%BFn/client/src/pages/ShiftSchedulerPage.tsx)): Phân ca 7 ngày, phát hiện và ngăn chặn xếp trùng giờ làm cho cùng nhân viên.
  - [x] Viết test suite kiểm chứng BOM và Phân ca ([menu_bom.test.ts](file:///e:/H%E1%BB%87%20th%E1%BB%91ng%20qu%E1%BA%A3n%20l%C3%BD%20nh%C3%A0%20h%C3%A0ng%20v%C3%A0%20%C4%91%E1%BA%B7t%20b%C3%A0n%20tr%E1%BB%B1c%20tuy%E1%BA%BFn/server/tests/menu_bom.test.ts), [shifts.test.ts](file:///e:/H%E1%BB%87%20th%E1%BB%91ng%20qu%E1%BA%A3n%20l%C3%BD%20nh%C3%A0%20h%C3%A0ng%20v%C3%A0%20%C4%91%E1%BA%B7t%20b%C3%A0n%20tr%E1%BB%B1c%20tuy%E1%BA%BFn/server/tests/shifts.test.ts)).
* **Sản phẩm bàn giao:**
  - Frontend: `client/src/pages/{MenuManagementPage, InventoryPage, ShiftSchedulerPage}.tsx`.
  - Backend: `server/src/modules/{inventory, shifts}/`.
  - Test Suites: `menu_bom.test.ts`, `shifts.test.ts` (Pass 100%).
* **Đánh giá tuần:** Đạt tiến độ 100%, thẻ kho tự động đối soát chính xác.

---

### TUẦN 8: Phân hệ AI Dự báo, Khuyến mãi & Cổng khách hàng
* **Thời lượng:** Tuần thứ 8
* **Mục tiêu:** Ứng dụng mô hình toán học AI dự báo chuỗi thời gian, hoàn thiện kênh khuyến mãi Voucher và cổng thông tin cá nhân khách hàng.
* **Nhiệm vụ cụ thể:**
  - [x] Cài đặt mô hình AI Holt-Winters (Triple Exponential Smoothing): Dự báo có tính xu hướng (trend) và mùa vụ 7 ngày (seasonality), tính sai số MAE & RMSE.
  - [x] Phát triển Trang AI Dự báo ([AIForecastPage.tsx](file:///e:/H%E1%BB%87%20th%E1%BB%91ng%20qu%E1%BA%A3n%20l%C3%BD%20nh%C3%A0%20h%C3%A0ng%20v%C3%A0%20%C4%91%E1%BA%B7t%20b%C3%A0n%20tr%E1%BB%B1c%20tuy%E1%BA%BFn/client/src/pages/AIForecastPage.tsx)): Biểu đồ dự báo doanh thu 7 ngày kế tiếp kèm dải tin cậy 95%, tự động tính số lượng nguyên liệu cần nhập kho.
  - [x] Phát triển Trang Khuyến mãi ([PromotionsPage.tsx](file:///e:/H%E1%BB%87%20th%E1%BB%91ng%20qu%E1%BA%A3n%20l%C3%BD%20nh%C3%A0%20h%C3%A0ng%20v%C3%A0%20%C4%91%E1%BA%B7t%20b%C3%A0n%20tr%E1%BB%B1c%20tuy%E1%BA%BFn/client/src/pages/PromotionsPage.tsx)): Quản lý voucher theo % hoặc số tiền cố định, giới hạn mức giảm tối đa.
  - [x] Phát triển Cổng khách hàng ([CustomerPortalPage.tsx](file:///e:/H%E1%BB%87%20th%E1%BB%91ng%20qu%E1%BA%A3n%20l%C3%BD%20nh%C3%A0%20h%C3%A0ng%20v%C3%A0%20%C4%91%E1%BA%B7t%20b%C3%A0n%20tr%E1%BB%B1c%20tuy%E1%BA%BFn/client/src/pages/CustomerPortalPage.tsx)): Lịch sử đặt bàn, điểm tích lũy, cơ chế hủy đặt bàn trước 2 tiếng (chống lỗ hổng IDOR).
  - [x] Viết test suite kiểm chứng mô hình AI ([forecast.test.ts](file:///e:/H%E1%BB%87%20th%E1%BB%91ng%20qu%E1%BA%A3n%20l%C3%BD%20nh%C3%A0%20h%C3%A0ng%20v%C3%A0%20%C4%91%E1%BA%B7t%20b%C3%A0n%20tr%E1%BB%B1c%20tuy%E1%BA%BFn/server/tests/forecast.test.ts)).
* **Sản phẩm bàn giao:**
  - Frontend: `client/src/pages/{AIForecastPage, PromotionsPage, CustomerPortalPage}.tsx`.
  - Backend: `server/src/modules/{forecasts, promotions}/`.
  - Test Suite: `forecast.test.ts` (Pass 100%).
* **Đánh giá tuần:** Đạt tiến độ 100%, mô hình AI đưa ra dự báo hợp lý và trực quan.

---

### TUẦN 9: Dashboard Quản trị, Tối ưu hiệu năng & Kiểm thử tự động
* **Thời lượng:** Tuần thứ 9
* **Mục tiêu:** Xây dựng trung tâm điều hành cho Super Admin và Quản lý chi nhánh, tối ưu hóa tốc độ tải trang frontend và kiểm thử bảo mật toàn diện.
* **Nhiệm vụ cụ thể:**
  - [x] Phát triển Dashboard Quản lý Chi nhánh ([AdminDashboardPage.tsx](file:///e:/H%E1%BB%87%20th%E1%BB%91ng%20qu%E1%BA%A3n%20l%C3%BD%20nh%C3%A0%20h%C3%A0ng%20v%C3%A0%20%C4%91%E1%BA%B7t%20b%C3%A0n%20tr%E1%BB%B1c%20tuy%E1%BA%BFn/client/src/pages/AdminDashboardPage.tsx)): KPI doanh thu, biểu đồ Recharts, xuất báo cáo doanh thu CSV.
  - [x] Phát triển Trung tâm Chỉ huy Super Admin ([SuperAdminDashboardPage.tsx](file:///e:/H%E1%BB%87%20th%E1%BB%91ng%20qu%E1%BA%A3n%20l%C3%BD%20nh%C3%A0%20h%C3%A0ng%20v%C3%A0%20%C4%91%E1%BA%B7t%20b%C3%A0n%20tr%E1%BB%B1c%20tuy%E1%BA%BFn/client/src/pages/SuperAdminDashboardPage.tsx)): Quản lý danh sách chi nhánh, xem toàn bộ Audit Logs hệ thống.
  - [x] **Tối ưu hóa Code Splitting:** Tách nhỏ bundle với `React.lazy()` và `Suspense`, giảm kích thước gói bundle ban đầu hơn 70% (từ 819 kB xuống 245 kB).
  - [x] Bảo mật Cổng thanh toán: Xác thực HMAC-SHA512 bằng hàm so sánh an toàn `crypto.timingSafeEqual` chống Timing Attacks.
  - [x] Chạy toàn diện 10/10 Test Suites với 73/73 tests đạt tỉ lệ thành công 100%.
* **Sản phẩm bàn giao:**
  - Frontend: `client/src/pages/{AdminDashboardPage, SuperAdminDashboardPage, ForbiddenPage, NotFoundPage}.tsx`.
  - Báo cáo chất lượng: [QA_TEST_REPORT.md](file:///e:/H%E1%BB%87%20th%E1%BB%91ng%20qu%E1%BA%A3n%20l%C3%BD%20nh%C3%A0%20h%C3%A0ng%20v%C3%A0%20%C4%91%E1%BA%B7t%20b%C3%A0n%20tr%E1%BB%B1c%20tuy%E1%BA%BFn/docs/QA_TEST_REPORT.md).
* **Đánh giá tuần:** Đạt tiến độ 100%, hệ thống chạy mượt mà, tải trang tức thì.

---

### TUẦN 10: Sao lưu CSDL, Hoàn thiện Báo cáo & Diễn tập bảo vệ đồ án
* **Thời lượng:** Tuần thứ 10 (Tuần nghiệm thu & Tổng kết)
* **Mục tiêu:** Thiết lập quy trình sao lưu phục hồi CSDL (Disaster Recovery), hoàn thiện toàn bộ hồ sơ nghiệm thu kỹ thuật và diễn tập kịch bản demo bảo vệ trước Hội đồng.
* **Nhiệm vụ cụ thể:**
  - [x] Chuẩn hóa Baseline Migration `server/prisma/migrations/0_init/migration.sql` (27 bảng, 52 indexes, 0 orphan records).
  - [x] Xây dựng script sao lưu và phục hồi CSDL tự động có kiểm tra tính toàn vẹn SHA-256 (`server/scripts/`).
  - [x] **Diễn tập phục hồi thảm họa thực tế (Full Disaster Recovery Drill):** Xóa trắng database và khôi phục thành công 100% dữ liệu trong vài giây.
  - [x] Xây dựng bộ kịch bản trình diễn tương tác 8 vai trò người dùng ([DEMO_SCENARIO.md](file:///e:/H%E1%BB%87%20th%E1%BB%91ng%20qu%E1%BA%A3n%20l%C3%BD%20nh%C3%A0%20h%C3%A0ng%20v%C3%A0%20%C4%91%E1%BA%B7t%20b%C3%A0n%20tr%E1%BB%B1c%20tuy%E1%BA%BFn/docs/DEMO_SCENARIO.md)).
  - [x] Hoàn thiện Biên bản nghiệm thu kỹ thuật xuất sắc ([FINAL_ACCEPTANCE_REPORT.md](file:///e:/H%E1%BB%87%20th%E1%BB%91ng%20qu%E1%BA%A3n%20l%C3%BD%20nh%C3%A0%20h%C3%A0ng%20v%C3%A0%20%C4%91%E1%BA%B7t%20b%C3%A0n%20tr%E1%BB%B1c%20tuy%E1%BA%BFn/docs/FINAL_ACCEPTANCE_REPORT.md)).
  - [x] Diễn tập thuyết trình bảo vệ đồ án và kiểm thử thử nghiệm trực tiếp trên trình duyệt.
* **Sản phẩm bàn giao:**
  - Script hạ tầng: `server/scripts/{db-backup.sh, db-restore.sh, verify-db.ts}`.
  - Tài liệu nghiệm thu: [FINAL_ACCEPTANCE_REPORT.md](file:///e:/H%E1%BB%87%20th%E1%BB%91ng%20qu%E1%BA%A3n%20l%C3%BD%20nh%C3%A0%20h%C3%A0ng%20v%C3%A0%20%C4%91%E1%BA%B7t%20b%C3%A0n%20tr%E1%BB%B1c%20tuy%E1%BA%BFn/docs/FINAL_ACCEPTANCE_REPORT.md), [DEMO_SCENARIO.md](file:///e:/H%E1%BB%87%20th%E1%BB%91ng%20qu%E1%BA%A3n%20l%C3%BD%20nh%C3%A0%20h%C3%A0ng%20v%C3%A0%20%C4%91%E1%BA%B7t%20b%C3%A0n%20tr%E1%BB%B1c%20tuy%E1%BA%BFn/docs/DEMO_SCENARIO.md).
* **Đánh giá tuần:** Đạt tiến độ 100%, hệ thống đạt cấp độ **READY_FOR_ACADEMIC_DEMO**.

---

## III. BIỂU ĐỒ PHÂN BỔ KHỐI LƯỢNG CÔNG VIỆC THEO TUẦN

```
Tuần 1  [████████░░░░░░░░░░░░░░░░░░░░]  8%  - Khảo sát & Khởi tạo dự án
Tuần 2  [██████████░░░░░░░░░░░░░░░░░░] 10%  - Thiết kế CSDL & Auth RBAC
Tuần 3  [██████████░░░░░░░░░░░░░░░░░░] 10%  - UI/UX & Cổng khách hàng
Tuần 4  [████████████░░░░░░░░░░░░░░░░] 12%  - Đặt bàn online & Sơ đồ bàn 2D
Tuần 5  [████████████░░░░░░░░░░░░░░░░] 12%  - Gọi món QR & Bếp KDS Realtime
Tuần 6  [████████████░░░░░░░░░░░░░░░░] 12%  - POS Thu ngân & Thanh toán
Tuần 7  [██████████░░░░░░░░░░░░░░░░░░] 10%  - Kho nguyên liệu BOM & Phân ca
Tuần 8  [██████████░░░░░░░░░░░░░░░░░░] 10%  - AI Dự báo & Khuyến mãi
Tuần 9  [████████░░░░░░░░░░░░░░░░░░░░]  8%  - Dashboard, Perf & Test tự động
Tuần 10 [████████░░░░░░░░░░░░░░░░░░░░]  8%  - Sao lưu CSDL & Diễn tập bảo vệ
Tổng cộng: 100% HOÀN TẤT
```

---

## IV. BẢNG THEO DÕI NGUYÊN TẮC QUẢN LÝ TIẾN ĐỘ

Để đồ án đạt kết quả xuất sắc nhất, mỗi tuần thực hiện đều tuân thủ 4 nguyên tắc cốt lõi:

1. **Nguyên tắc "Code đi đôi với Test":** Không để dồn kiểm thử đến cuối kỳ; mỗi module hoàn thiện trong tuần đều có bài test tương ứng (`reservations.test.ts`, `billing.test.ts`, `menu_bom.test.ts`,...).
2. **Nguyên tắc "Tài liệu hóa liên tục":** Tài liệu kỹ thuật được cập nhật đồng thời với mã nguồn, đảm bảo tính nhất quán giữa tài liệu thuyết minh đồ án và thực tế hệ thống.
3. **Nguyên tắc "Kiểm soát an toàn dữ liệu":** Toàn bộ schema thay đổi đều được kiểm soát qua Prisma Migration, có dữ liệu mẫu nạp tự động qua seed script.
4. **Nguyên tắc "Trải nghiệm người dùng là ưu tiên":** Giao diện luôn được trau chuốt chuẩn ngành ẩm thực, có tính năng 1-click Demo Account giúp Hội đồng chấm thi dễ dàng đăng nhập và chấm điểm mọi vai trò.

---

## V. TÀI LIỆU VÀ MÃ NGUỒN LIÊN QUAN

* **Tài liệu bàn giao nghiệm thu đồ án:** [FINAL_ACCEPTANCE_REPORT.md](file:///e:/H%E1%BB%87%20th%E1%BB%91ng%20qu%E1%BA%A3n%20l%C3%BD%20nh%C3%A0%20h%C3%A0ng%20v%C3%A0%20%C4%91%E1%BA%B7t%20b%C3%A0n%20tr%E1%BB%B1c%20tuy%E1%BA%BFn/docs/FINAL_ACCEPTANCE_REPORT.md)
* **Kịch bản diễn tập Demo hội đồng:** [DEMO_SCENARIO.md](file:///e:/H%E1%BB%87%20th%E1%BB%91ng%20qu%E1%BA%A3n%20l%C3%BD%20nh%C3%A0%20h%C3%A0ng%20v%C3%A0%20%C4%91%E1%BA%B7t%20b%C3%A0n%20tr%E1%BB%B1c%20tuy%E1%BA%BFn/docs/DEMO_SCENARIO.md)
* **Báo cáo kiểm thử tự động (73/73 Tests):** [QA_TEST_REPORT.md](file:///e:/H%E1%BB%87%20th%E1%BB%91ng%20qu%E1%BA%A3n%20l%C3%BD%20nh%C3%A0%20h%C3%A0ng%20v%C3%A0%20%C4%91%E1%BA%B7t%20b%C3%A0n%20tr%E1%BB%B1c%20tuy%E1%BA%BFn/docs/QA_TEST_REPORT.md)
* **Kiến trúc hệ thống tổng thể:** [ARCHITECTURE.md](file:///e:/H%E1%BB%87%20th%E1%BB%91ng%20qu%E1%BA%A3n%20l%C3%BD%20nh%C3%A0%20h%C3%A0ng%20v%C3%A0%20%C4%91%E1%BA%B7t%20b%C3%A0n%20tr%E1%BB%B1c%20tuy%E1%BA%BFn/docs/ARCHITECTURE.md)
* **Cẩm nang CSDL 24 bảng:** [DATABASE_GUIDE.md](file:///e:/H%E1%BB%87%20th%E1%BB%91ng%20qu%E1%BA%A3n%20l%C3%BD%20nh%C3%A0%20h%C3%A0ng%20v%C3%A0%20%C4%91%E1%BA%B7t%20b%C3%A0n%20tr%E1%BB%B1c%20tuy%E1%BA%BFn/docs/DATABASE_GUIDE.md)
* **Quy trình sao lưu phục hồi dữ liệu:** [DATABASE_BACKUP_RESTORE.md](file:///e:/H%E1%BB%87%20th%E1%BB%91ng%20qu%E1%BA%A3n%20l%C3%BD%20nh%C3%A0%20h%C3%A0ng%20v%C3%A0%20%C4%91%E1%BA%B7t%20b%C3%A0n%20tr%E1%BB%B1c%20tuy%E1%BA%BFn/docs/DATABASE_BACKUP_RESTORE.md)

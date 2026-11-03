# HỆ THỐNG QUẢN LÝ NHÀ HÀNG VÀ ĐẶT BÀN TRỰC TUYẾN
## (Restaurant Management and Online Table Reservation System)

> **Đồ án tốt nghiệp ngành Công nghệ phần mềm (Software Engineering Capstone Project)**  
> **Kiến trúc:** Monorepo + Modular Monolith + Realtime WebSocket  
> **Trạng thái nghiệm thu:** **READY_FOR_ACADEMIC_DEMO** (10/10 Test Suites Passed, 73/73 Tests Passed — 100%)  
> **Ngôn ngữ & Giao diện:** 100% Tiếng Việt Chuẩn Ngành F&B

---

## 1. GIỚI THIỆU DỰ ÁN

Hệ thống được xây dựng phục vụ việc số hóa toàn diện quy trình vận hành nhà hàng ẩm thực và đặt bàn trực tuyến, từ khâu tiếp nhận khách hàng bên ngoài đến vận hành bồi bàn, bếp KDS, thu ngân POS, quản trị kho bãi và hỗ trợ quyết định bằng AI.

### Các bài toán thực tế đã giải quyết triệt để:
- **Chống đặt trùng bàn (Double-Booking Prevention):** Thuật toán khóa tài nguyên và kiểm tra khoảng đệm (buffer time 15 phút), kiểm tra xung đột thời gian thực tại backend thông qua Prisma Interactive Transactions.
- **Màn hình Bếp KDS Realtime (Kitchen Display System):** Đồng bộ sự kiện hai chiều bằng WebSocket (Socket.IO) giữa bồi bàn, khách gọi món tại bàn qua QR code và bếp trưởng.
- **Điểm bán hàng & Thu ngân (POS):** Tính toán hóa đơn tự động (VAT 8%, Phí dịch vụ 5%, chiết khấu Voucher, trừ tiền cọc), hỗ trợ đa phương thức thanh toán (Tiền mặt, VietQR, Sandbox VNPay / MoMo) với cơ chế Idempotency chống lặp giao dịch và khóa dòng `SELECT ... FOR UPDATE` chống hoàn tiền trùng.
- **Bảo mật Cổng Thanh toán & Webhook:** Xác thực chữ ký HMAC-SHA512 bằng hàm so sánh an toàn `crypto.timingSafeEqual`, kiểm tra số tiền nguyên VND tuyệt đối, và quy trình đối soát giao dịch 4 tầng (Active Reconciliation).
- **Quản lý Kho & Định lượng (BOM):** Theo dõi nguyên liệu theo công thức món ăn, tự động trừ kho khi hóa đơn thanh toán thành công, ghi nhận thẻ kho biến động (Inventory Ledger) và cảnh báo nguyên liệu chạm ngưỡng tối thiểu.
- **Module AI Dự Báo:** Áp dụng mô hình chuỗi thời gian Holt-Winters (Triple Exponential Smoothing) có tính mùa vụ tuần (7 ngày) và đường xu hướng (Trend), đánh giá sai số MAE & RMSE, gợi ý nhập hàng tự động.
- **An toàn Cơ sở dữ liệu & Phục hồi thảm họa:** Migration baseline chuẩn hóa (`0_init/migration.sql`), diễn tập phục hồi thảm họa thực tế (Full Disaster Recovery Drill) với 0 bản ghi mồ côi.

---

## 2. CÔNG NGHỆ SỬ DỤNG

### Frontend (`client/`)
- **React 18** & **TypeScript 5.6**
- **Vite 5.4** (Build tool siêu tốc, chia nhỏ bundle linh hoạt)
- **Tailwind CSS 3.4** (Hệ màu ẩm thực ấm áp: Brand Amber/Orange, Đá phiến tự nhiên Stone, Ngọc lục bảo Emerald)
- **Lucide React** (Bộ icon hiện đại, nhất quán)
- **Recharts 2.13** (Biểu đồ doanh thu & dải độ tin cậy AI trực quan)
- **Socket.IO Client 4.8** (Giao tiếp sự kiện realtime)

### Backend (`server/`)
- **Node.js** (LTS v20+ / v22+) & **Express.js** (TypeScript)
- **Prisma ORM 5.21.1** (Type-safe client kết nối PostgreSQL)
- **PostgreSQL 16.15** (Hệ quản trị cơ sở dữ liệu quan hệ ACID)
- **Socket.IO 4.8** (Phòng chuyên biệt: `room_kitchen`, `room_waiter`, `room_reception`, `room_cashier`)
- **Zod 3.23** (Validation dữ liệu đầu vào chặt chẽ)
- **JWT & bcryptjs** (Xác thực tài khoản và mã hóa mật khẩu)
- **Winston 3.15** (Ghi log hệ thống chuẩn)
- **Vitest 2.1.3 & Supertest 7.0** (Bộ kiểm thử tự động 73 tests)

---

## 3. CẤU TRÚC THƯ MỤC DỰ ÁN

```
restaurant-management/
├── client/                     # Phân hệ Frontend React 18 + Vite
│   ├── src/
│   │   ├── components/         # Navbar, Footer, UI components
│   │   ├── pages/              # 20 trang nghiệp vụ & phân hệ đầy đủ
│   │   │   ├── HomePage.tsx            # Trang chủ & thanh đặt bàn nhanh
│   │   │   ├── ReservationPage.tsx     # Đặt bàn online & chống trùng
│   │   │   ├── LookupPage.tsx          # Tra cứu & hủy đặt bàn
│   │   │   ├── MenuPage.tsx            # Thực đơn & lọc thông minh
│   │   │   ├── MenuManagementPage.tsx  # Quản lý thực đơn & Định lượng BOM (/admin/menu)
│   │   │   ├── ShiftSchedulerPage.tsx  # Lịch phân ca tuần & Chống trùng ca (/admin/shifts)
│   │   │   ├── QROrderPage.tsx         # Gọi món tại bàn bằng QR Code
│   │   │   ├── ReceptionPage.tsx       # Sơ đồ bàn 2D & Check-in
│   │   │   ├── WaiterPage.tsx          # Trạm bồi bàn & bưng món
│   │   │   ├── KitchenKDSPage.tsx      # Màn hình bếp KDS Realtime
│   │   │   ├── CashierPage.tsx         # Thu ngân POS & in hóa đơn
│   │   │   ├── InventoryPage.tsx       # Tồn kho & thẻ kho Ledger
│   │   │   ├── AdminDashboardPage.tsx  # Báo cáo doanh thu & KPIs
│   │   │   ├── AIForecastPage.tsx      # AI dự báo chuỗi thời gian Holt-Winters
│   │   │   ├── SuperAdminDashboardPage.tsx # Chỉ huy Super Admin toàn hệ thống
│   │   │   ├── CustomerPortalPage.tsx  # Cổng khách hàng (Anti-IDOR)
│   │   │   ├── PromotionsPage.tsx      # Quản lý voucher & khuyến mãi
│   │   │   ├── LoginPage.tsx           # Đăng nhập & 1-click Demo Account
│   │   │   ├── RegisterPage.tsx        # Đăng ký thành viên
│   │   │   ├── ForbiddenPage.tsx       # Lỗi 403 Truy cập bị chặn
│   │   │   └── NotFoundPage.tsx        # Lỗi 404 Không tìm thấy trang
│   │   ├── services/           # API Client & Socket.IO client
│   │   └── App.tsx             # Định tuyến React Router & Code-splitting
│   └── package.json
├── server/                     # Phân hệ Backend API & Realtime Server
│   ├── prisma/
│   │   ├── migrations/         # Thư mục Migration chuẩn hóa
│   │   │   └── 0_init/         # Baseline migration (27 bảng, indexes, FKs)
│   │   ├── schema.prisma       # CSDL PostgreSQL chuẩn hóa
│   │   └── seed.ts             # Script nạp dữ liệu mẫu phong phú
│   ├── src/
│   │   ├── lib/                # Prisma client, Logger, JWT, MockData fallback
│   │   ├── middleware/         # Auth JWT, Role RBAC, ErrorHandler, Rate Limiter
│   │   ├── modules/            # 14 modules nghiệp vụ Modular Monolith
│   │   ├── app.ts              # Express App & Pipeline
│   │   └── server.ts           # Khởi động HTTP & WebSocket server
│   ├── scripts/                # Bộ script backup, restore, verify DB tự động
│   ├── backups/                # Lưu trữ file sao lưu PostgreSQL (.dump, .sha256)
│   ├── tests/                  # Bộ kiểm thử Vitest (73/73 tests pass 100%)
│   └── package.json
├── docs/                       # Toàn bộ tài liệu bàn giao kỹ thuật & hướng dẫn
│   ├── INSTALLATION_GUIDE.md   # Hướng dẫn cài đặt & triển khai
│   ├── ARCHITECTURE.md         # Kiến trúc hệ thống toàn diện & sơ đồ
│   ├── DATABASE_GUIDE.md       # Cẩm nang 27 bảng CSDL & Kế hoạch Migration
│   ├── API_DOCUMENTATION.md    # Đặc tả RESTful API chi tiết
│   ├── TESTING_GUIDE.md        # Cẩm nang kiểm thử & tái hiện test suite
│   ├── DATABASE_BACKUP_RESTORE.md # Quy trình sao lưu & diễn tập phục hồi thảm họa
│   ├── DEMO_SCENARIO.md        # Kịch bản bảo vệ đồ án 10 bước & Showcase bảo mật
│   ├── TIEN_DO_THUC_HIEN_10_TUAN.md # Kế hoạch và tiến độ thực hiện đồ án 10 tuần
│   └── FINAL_ACCEPTANCE_REPORT.md # Báo cáo nghiệm thu kỹ thuật Giai đoạn 7
├── package.json                # Monorepo NPM Workspaces
└── README.md
```

---

## 4. HƯỚNG DẪN CÀI ĐẶT NHANH (QUICK START)

### 4.1. Cài đặt Dependencies
```bash
npm install
```

### 4.2. Cấu hình Môi trường
Tạo file `.env` tại thư mục `server/.env` (tham khảo mẫu tại `server/.env.example`):
```env
PORT=5000
NODE_ENV=development
CLIENT_URL=http://localhost:5173
DATABASE_URL="postgresql://postgres:postgrespassword@localhost:5432/restaurant_db?schema=public"
JWT_SECRET=super_secret_jwt_key_restaurant_management_2026_academic_demo
JWT_EXPIRES_IN=1d
```

### 4.3. Khởi tạo Cơ sở dữ liệu & Dữ liệu mẫu
```bash
# Sinh mã Prisma Client
npm run db:generate

# Đẩy schema lên database PostgreSQL
npm run db:push --workspace=server

# Nạp dữ liệu ban đầu (Tài khoản 8 vai trò, bàn ăn, thực đơn, nguyên liệu...)
npm run db:seed
```

### 4.4. Khởi chạy Hệ thống
```bash
# Khởi động đồng thời cả Backend và Frontend:
npm run dev
```

Truy cập:
- **Frontend:** [http://localhost:5173](http://localhost:5173)
- **Backend Health Check:** [http://localhost:5000/api/v1/health](http://localhost:5000/api/v1/health)

---

## 5. TÀI KHOẢN TRẢI NGHIỆM DEMO (1-CLICK TRÊN GIAO DIỆN)

Trên trang Đăng nhập (`/login`), hệ thống tích hợp sẵn danh sách tài khoản 1-click cho từng vai trò:

| Vai trò | Email Đăng Nhập | Mật Khẩu | Trang Nghiệp Vụ Chính |
|:--------|:----------------|:---------|:----------------------|
| **SUPER_ADMIN** | `admin@huongviet.com` | `Admin@123456` | Command Center `/super-admin` |
| **MANAGER** | `quanly@huongviet.com` | `Admin@123456` | Dashboard Chi Nhánh `/admin` |
| **RECEPTIONIST** | `letan@huongviet.com` | `Admin@123456` | Sơ đồ bàn & Check-in `/reception` |
| **WAITER** | `phucvu@huongviet.com` | `Admin@123456` | Trạm bồi bàn & Gọi món `/waiter` |
| **CHEF** | `bep@huongviet.com` | `Admin@123456` | Bếp Realtime KDS `/kitchen` |
| **CASHIER** | `thungan@huongviet.com` | `Admin@123456` | Thu ngân POS & In bill `/cashier` |
| **INVENTORY_MANAGER** | `kho@huongviet.com` | `Admin@123456` | Quản lý kho & Thẻ kho `/inventory` |
| **CUSTOMER** | `khachhang@gmail.com` | `Admin@123456` | Cổng Khách Hàng `/customer` |

---

## 6. KIỂM THỬ TỰ ĐỘNG & BIÊN DỊCH PRODUCTION

### Chạy Toàn bộ 73 Tests Tự Động:
```bash
npm run test:server
```
**Kết quả ghi nhận:** `10 passed (10 test files)`, `73 passed (73 tests)`, `Duration: ~4.6s`, `Exit Code: 0`.

### Biên dịch Kiểm tra Lỗi (Production Build & Lint):
```bash
# Biên dịch Backend TypeScript:
npm run build:server

# Biên dịch Frontend React Vite:
npm run build:client

# Kiểm tra Linter:
npm run lint
```
**Kết quả:** 0 lỗi TypeScript, 0 lỗi cú pháp, 2433 modules bundled tối ưu.

---

## 7. HỆ THỐNG TÀI LIỆU BÀN GIAO CHI TIẾT (DOCUMENTATION DIRECTORY)

Vui lòng tham khảo các tài liệu chuyên sâu trong thư mục `docs/`:
1. [INSTALLATION_GUIDE.md](file:///e:/H%E1%BB%87%20th%E1%BB%91ng%20qu%E1%BA%A3n%20l%C3%BD%20nh%C3%A0%20h%C3%A0ng%20v%C3%A0%20%C4%91%E1%BA%B7t%20b%C3%A0n%20tr%E1%BB%B1c%20tuy%E1%BA%BFn/docs/INSTALLATION_GUIDE.md) — Hướng dẫn cài đặt, biến môi trường và xử lý sự cố.
2. [ARCHITECTURE.md](file:///e:/H%E1%BB%87%20th%E1%BB%91ng%20qu%E1%BA%A3n%20l%C3%BD%20nh%C3%A0%20h%C3%A0ng%20v%C3%A0%20%C4%91%E1%BA%B7t%20b%C3%A0n%20tr%E1%BB%B1c%20tuy%E1%BA%BFn/docs/ARCHITECTURE.md) — Kiến trúc hệ thống, transaction boundaries và thuật toán AI.
3. [DATABASE_GUIDE.md](file:///e:/H%E1%BB%87%20th%E1%BB%91ng%20qu%E1%BA%A3n%20l%C3%BD%20nh%C3%A0%20h%C3%A0ng%20v%C3%A0%20%C4%91%E1%BA%B7t%20b%C3%A0n%20tr%E1%BB%B1c%20tuy%E1%BA%BFn/docs/DATABASE_GUIDE.md) — Từ điển 27 bảng dữ liệu, ERD và quy trình baseline an toàn.
4. [API_DOCUMENTATION.md](file:///e:/H%E1%BB%87%20th%E1%BB%91ng%20qu%E1%BA%A3n%20l%C3%BD%20nh%C3%A0%20h%C3%A0ng%20v%C3%A0%20%C4%91%E1%BA%B7t%20b%C3%A0n%20tr%E1%BB%B1c%20tuy%E1%BA%BFn/docs/API_DOCUMENTATION.md) — Đặc tả toàn bộ RESTful API endpoints và mã lỗi.
5. [TESTING_GUIDE.md](file:///e:/H%E1%BB%87%20th%E1%BB%91ng%20qu%E1%BA%A3n%20l%C3%BD%20nh%C3%A0%20h%C3%A0ng%20v%C3%A0%20%C4%91%E1%BA%B7t%20b%C3%A0n%20tr%E1%BB%B1c%20tuy%E1%BA%BFn/docs/TESTING_GUIDE.md) — Cẩm nang kiểm thử, tái hiện concurrency và bảo mật.
6. [DATABASE_BACKUP_RESTORE.md](file:///e:/H%E1%BB%87%20th%E1%BB%91ng%20qu%E1%BA%A3n%20l%C3%BD%20nh%C3%A0%20h%C3%A0ng%20v%C3%A0%20%C4%91%E1%BA%B7t%20b%C3%A0n%20tr%E1%BB%B1c%20tuy%E1%BA%BFn/docs/DATABASE_BACKUP_RESTORE.md) — Quy trình sao lưu, checksum và bằng chứng diễn tập phục hồi thảm họa.
7. [DEMO_SCENARIO.md](file:///e:/H%E1%BB%87%20th%E1%BB%91ng%20qu%E1%BA%A3n%20l%C3%BD%20nh%C3%A0%20h%C3%A0ng%20v%C3%A0%20%C4%91%E1%BA%B7t%20b%C3%A0n%20tr%E1%BB%B1c%20tuy%E1%BA%BFn/docs/DEMO_SCENARIO.md) — Kịch bản trình diễn 10 bước bảo vệ đồ án và tình huống bảo mật.
8. [TIEN_DO_THUC_HIEN_10_TUAN.md](file:///e:/H%E1%BB%87%20th%E1%BB%91ng%20qu%E1%BA%A3n%20l%C3%BD%20nh%C3%A0%20h%C3%A0ng%20v%C3%A0%20%C4%91%E1%BA%B7t%20b%C3%A0n%20tr%E1%BB%B1c%20tuy%E1%BA%BFn/docs/TIEN_DO_THUC_HIEN_10_TUAN.md) — Kế hoạch và tiến độ thực hiện đồ án 10 tuần chi tiết, ngắn gọn, dễ hiểu.
9. [FINAL_ACCEPTANCE_REPORT.md](file:///e:/H%E1%BB%87%20th%E1%BB%91ng%20qu%E1%BA%A3n%20l%C3%BD%20nh%C3%A0%20h%C3%A0ng%20v%C3%A0%20%C4%91%E1%BA%B7t%20b%C3%A0n%20tr%E1%BB%B1c%20tuy%E1%BA%BFn/docs/FINAL_ACCEPTANCE_REPORT.md) — Báo cáo tổng kết nghiệm thu Giai đoạn 7 và kết luận học thuật.

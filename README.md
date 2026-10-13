# HỆ THỐNG QUẢN LÝ NHÀ HÀNG VÀ ĐẶT BÀN TRỰC TUYẾN
## (Restaurant Management and Online Table Reservation System)

> **Đồ án tốt nghiệp ngành Công nghệ phần mềm (Software Engineering Capstone Project)**  
> **Kiến trúc:** Monorepo + Modular Monolith  
> **Ngôn ngữ & Giao diện:** 100% Tiếng Việt Chuẩn Ngành F&B

---

## 1. GIỚI THIỆU DỰ ÁN

Hệ thống được xây dựng phục vụ việc số hóa toàn diện quy trình vận hành nhà hàng ẩm thực và đặt bàn trực tuyến, từ khâu tiếp nhận khách hàng bên ngoài đến vận hành bồi bàn, bếp, thu ngân và quản trị kho bãi.

Hệ thống giải quyết triệt để các bài toán thực tế:
- **Chống đặt trùng bàn (Double-Booking Prevention):** Thuật toán khóa tài nguyên và kiểm tra khoảng đệm (buffer time 15 phút), kiểm tra xung đột thời gian thực tại backend.
- **Màn hình Bếp KDS Realtime (Kitchen Display System):** Đồng bộ sự kiện hai chiều bằng WebSocket (Socket.IO) giữa bồi bàn, khách gọi món tại bàn qua QR code và bếp trưởng.
- **Điểm bán hàng & Thu ngân (POS):** Tính toán hóa đơn tự động (VAT 8%, Phí dịch vụ 5%, chiết khấu Voucher, trừ tiền cọc), hỗ trợ đa phương thức thanh toán (Tiền mặt, VietQR, Sandbox VNPay / MoMo) với cơ chế Idempotency chống lặp giao dịch.
- **Quản lý Kho & Định lượng (BOM):** Theo dõi nguyên liệu theo công thức món ăn, thẻ kho biến động (Inventory Ledger) và cảnh báo nguyên liệu chạm ngưỡng tối thiểu.
- **Module AI Dự Báo:** Áp dụng mô hình chuỗi thời gian Holt-Winters (Triple Exponential Smoothing) có tính mùa vụ tuần (7 ngày) và đường xu hướng (Trend), đánh giá sai số MAE & RMSE, gợi ý nhập hàng tự động.

---

## 2. CÔNG NGHỆ SỬ DỤNG

### Frontend (`client/`)
- **React 18** & **TypeScript**
- **Vite** (Build tool siêu tốc)
- **Tailwind CSS** (Hệ màu ẩm thực ấm áp: Brand Amber/Orange, Đá phiến tự nhiên Stone, Ngọc lục bảo Emerald)
- **Lucide React** (Bộ icon hiện đại, nhất quán)
- **Recharts** (Biểu đồ doanh thu & dải độ tin cậy AI trực quan)
- **Socket.IO Client** (Giao tiếp sự kiện realtime)

### Backend (`server/`)
- **Node.js** (LTS v24 / v20+) & **Express.js** (TypeScript)
- **Prisma ORM** (Client type-safe kết nối PostgreSQL)
- **PostgreSQL** (Hệ quản trị cơ sở dữ liệu quan hệ)
- **Socket.IO** (Phòng chuyên biệt: `room_kitchen`, `room_waiter`, `room_reception`, `room_cashier`)
- **Zod** (Validation dữ liệu đầu vào chặt chẽ)
- **JWT & bcryptjs** (Xác thực tài khoản và mã hóa mật khẩu)
- **Winston** (Ghi log hệ thống chuẩn)
- **Vitest** (Unit & Integration tests)

---

## 3. CẤU TRÚC THƯ MỤC MONOREPO

```
restaurant-management/
├── client/                     # Ứng dụng Frontend React
│   ├── src/
│   │   ├── components/         # Navbar, Footer, UI components
│   │   ├── pages/              # 12 trang nghiệp vụ đầy đủ
│   │   │   ├── HomePage.tsx            # Trang chủ & thanh đặt bàn nhanh
│   │   │   ├── ReservationPage.tsx     # Đặt bàn online & chống trùng
│   │   │   ├── LookupPage.tsx          # Tra cứu & hủy đặt bàn
│   │   │   ├── MenuPage.tsx            # Thực đơn & lọc thông minh
│   │   │   ├── QROrderPage.tsx         # Gọi món tại bàn bằng QR Code
│   │   │   ├── ReceptionPage.tsx       # Sơ đồ bàn 2D & Check-in
│   │   │   ├── WaiterPage.tsx          # Trạm bồi bàn & bưng món
│   │   │   ├── KitchenKDSPage.tsx      # Màn hình bếp KDS Realtime
│   │   │   ├── CashierPage.tsx         # Thu ngân POS & in hóa đơn
│   │   │   ├── InventoryPage.tsx       # Tồn kho & thẻ kho Ledger
│   │   │   ├── AdminDashboardPage.tsx  # Báo cáo doanh thu & KPIs
│   │   │   ├── AIForecastPage.tsx      # AI dự báo chuỗi thời gian
│   │   │   ├── LoginPage.tsx           # Đăng nhập & 1-click Demo Account
│   │   │   └── RegisterPage.tsx        # Đăng ký thành viên
│   │   ├── services/           # API Client & Socket.IO client
│   │   ├── types/              # Định nghĩa Typescript
│   │   ├── App.tsx             # Định tuyến React Router
│   │   └── main.tsx
│   └── package.json
├── server/                     # Backend API & Realtime Server
│   ├── prisma/
│   │   ├── schema.prisma       # CSDL PostgreSQL chuẩn hóa
│   │   └── seed.ts             # Script nạp dữ liệu mẫu phong phú
│   ├── src/
│   │   ├── lib/                # Prisma client, Logger, JWT, MockData fallback
│   │   ├── middleware/         # Auth JWT, Role RBAC, ErrorHandler, Zod validator
│   │   ├── modules/
│   │   │   ├── auth/           # Đăng nhập, Đăng ký, RBAC 8 vai trò
│   │   │   ├── branches/       # Quản lý nhà hàng & chi nhánh
│   │   │   ├── tables/         # Trạng thái bàn ăn (Trống, Đang dùng, Đã đặt, Đang dọn)
│   │   │   ├── reservations/   # Đặt bàn, chống xung đột, check-in
│   │   │   ├── menu/           # Quản lý thực đơn & danh mục
│   │   │   ├── orders/         # Gọi món, snapshot giá, gửi bếp
│   │   │   ├── sessions/       # Phiên phục vụ gắn bàn & QR Token
│   │   │   ├── invoices/       # Tính tiền, VAT 8%, Phí 5%, trừ cọc, voucher
│   │   │   ├── inventory/      # Nguyên liệu tồn kho & Thẻ kho Ledger
│   │   │   ├── promotions/     # Quản lý Voucher & giảm giá
│   │   │   ├── forecasts/      # Thuật toán AI Holt-Winters & MAE/RMSE
│   │   │   └── reports/        # Báo cáo doanh thu & xuất CSV
│   │   ├── realtime/           # Socket.IO handlers & broadcast events
│   │   ├── app.ts              # Cấu hình Express & Routes API /api/v1
│   │   └── server.ts           # Khởi động HTTP & WebSocket server
│   ├── tests/                  # Kiểm thử tự động Vitest
│   └── package.json
├── docs/
│   ├── PROJECT_STATUS.md       # Báo cáo tiến độ chi tiết
│   ├── ARCHITECTURE.md         # Kiến trúc hệ thống
│   └── DATABASE.md             # Thiết kế mô hình dữ liệu
├── docker-compose.yml          # Chạy PostgreSQL nhanh qua Docker
├── .env.example                # File cấu hình mẫu
├── package.json                # Monorepo NPM Workspaces
└── README.md
```

---

## 4. HƯỚNG DẪN CÀI ĐẶT VÀ KHỞI CHẠY

### 4.1. Yêu cầu môi trường
- Node.js LTS (khuyến nghị v18, v20 hoặc v24)
- npm 9+
- PostgreSQL (Cài cục bộ hoặc sử dụng Docker Compose)

### 4.2. Cài đặt Dependencies
Tại thư mục gốc dự án:
```bash
npm install
```

### 4.3. Cấu hình Biến Môi Trường (`.env`)
Copy file cấu hình mẫu từ `.env.example`:
```bash
cp .env.example .env
```
Nội dung `.env` chuẩn:
```env
PORT=5000
NODE_ENV=development
DATABASE_URL="postgresql://postgres:postgrespassword@localhost:5432/restaurant_db?schema=public"
JWT_SECRET=super_secret_jwt_key_restaurant_management_2026_xyz123
JWT_EXPIRES_IN=1d
CLIENT_URL=http://localhost:5173
```

### 4.4. Khởi động Cơ Sở Dữ Liệu PostgreSQL
**Cách 1: Sử dụng Docker Compose (Nhanh nhất)**
```bash
docker compose up -d
```

**Cách 2: Sử dụng PostgreSQL cục bộ hoặc Cloud (Neon / Supabase)**
Chỉ cần cập nhật chuỗi kết nối vào biến `DATABASE_URL` trong file `.env`.

### 4.5. Khởi tạo Prisma Client & Nạp Dữ Liệu Demo (Seed)
```bash
# Tạo mã TypeScript Prisma Client
npm run db:generate

# Đẩy schema lên database PostgreSQL
npm run db:push --workspace=server

# Nạp dữ liệu ban đầu (Tài khoản 8 vai trò, bàn ăn, thực đơn, nguyên liệu...)
npm run db:seed
```

> **Ghi chú tính năng Resilient Fallback:** Nếu chưa khởi động PostgreSQL, hệ thống tự động kích hoạt bộ nhớ đệm giả lập in-memory hoàn chỉnh theo đúng schema. Toàn bộ tính năng trên giao diện đều có thể thao tác và trình diễn mượt mà mà không bị lỗi màn hình trắng!

### 4.6. Chạy Ứng Dụng (Development)
Khởi động đồng thời cả Backend và Frontend:
```bash
npm run dev
```
Hoặc chạy riêng biệt trong 2 terminal:
```bash
# Terminal 1: Backend API & WebSocket (Cổng 5000)
npm run dev:server

# Terminal 2: Frontend React Vite (Cổng 5173)
npm run dev:client
```

Truy cập:
- **Frontend:** [http://localhost:5173](http://localhost:5173)
- **Backend Health Check:** [http://localhost:5000/api/v1/health](http://localhost:5000/api/v1/health)

---

## 5. TÀI KHOẢN TRẢI NGHIỆM DEMO (1-CLICK CHỌN TRÊN GIAO DIỆN)

Trên trang Đăng nhập (`/login`), hệ thống tích hợp sẵn danh sách tài khoản 1-click cho từng vai trò:

| Vai trò | Email Đăng Nhập | Mật Khẩu | Trang Nghiệp Vụ Chính |
|---------|-----------------|----------|------------------------|
| **SUPER_ADMIN** (Quản trị viên) | `admin@huongviet.com` | `Admin@123456` | Dashboard `/admin` |
| **MANAGER** (Quản lý) | `quanly@huongviet.com` | `Admin@123456` | Báo cáo & AI `/admin/forecast` |
| **RECEPTIONIST** (Lễ tân) | `letan@huongviet.com` | `Admin@123456` | Sơ đồ bàn `/reception` |
| **WAITER** (Bồi bàn) | `phucvu@huongviet.com` | `Admin@123456` | Trạm bồi bàn `/waiter` |
| **CHEF** (Bếp trưởng) | `bep@huongviet.com` | `Admin@123456` | Bếp Realtime `/kitchen` |
| **CASHIER** (Thu ngân) | `thungan@huongviet.com` | `Admin@123456` | Thu ngân POS `/cashier` |
| **INVENTORY_MANAGER** (Thủ kho) | `kho@huongviet.com` | `Admin@123456` | Quản lý kho `/inventory` |
| **CUSTOMER** (Khách hàng) | `khachhang@gmail.com` | `Admin@123456` | Đặt bàn `/reservation` |

---

## 6. CHẠY KIỂM THỬ (TESTS) & BUILD PRODUCTION

### Chạy Unit & Integration Tests:
```bash
npm test
```
Bộ test bao gồm:
1. `tests/reservations.test.ts`: Kiểm tra chống đặt trùng bàn (Double-booking prevention), từ chối giờ trong quá khứ, sinh mã `RES-XXXX`.
2. `tests/billing.test.ts`: Kiểm tra độ chính xác của công thức tính tiền hóa đơn POS (VAT 8%, Phí 5%, Voucher, Tiền cọc).
3. `tests/forecast.test.ts`: Kiểm tra thuật toán chuỗi thời gian Holt-Winters và tính toán chỉ số MAE/RMSE.

### Build Production Bundle:
```bash
npm run build
```
Build hoàn tất tạo bundle tối ưu tại `client/dist/` và `server/dist/`.

---

## 7. CÁC TÍNH NĂNG NỔI BẬT ĐÃ HOÀN THÀNH

- [x] **Trang chủ & Đặt bàn nhanh:** Giới thiệu không gian 3 khu vực (Sảnh trệt, Sân vườn ngoài trời, Phòng VIP), món ăn nổi bật, hotline.
- [x] **Đặt bàn online:** Kiểm tra xung đột bàn tự động, hỗ trợ đặt cọc cho đoàn từ 6 người, sinh mã đặt bàn định dạng `RES-YYYYMM-XXXX`.
- [x] **Tra cứu đặt bàn:** Tra cứu theo mã đặt bàn, xem chi tiết và cho phép hủy trước 2 giờ.
- [x] **Thực đơn trực tuyến:** Lọc theo danh mục, tìm kiếm, nhãn món chay, cấp độ cay và nhãn dị ứng.
- [x] **Gọi món tại bàn bằng QR Code:** Xem thực đơn theo bàn, thêm món vào giỏ, gửi trực tiếp vào bếp, nút "Gọi nhân viên" và "Yêu cầu thanh toán".
- [x] **Giao diện Lễ tân:** Sơ đồ bàn 2D trực quan hiển thị 4 màu trạng thái bàn (Trống, Đang dùng, Đã đặt, Đang dọn), bảng check-in khách một chạm.
- [x] **Giao diện Bồi bàn:** Ghi món bổ sung cho từng bàn, chuông báo món nấu xong từ bếp và nút đánh dấu đã bưng ra bàn.
- [x] **Màn hình Bếp KDS Realtime:** Nhận đơn mới tức thì qua WebSocket, bộ đếm thời gian, chuyển trạng thái Chờ nấu -> Đang nấu -> Nấu xong.
- [x] **Thu ngân POS:** Tính hóa đơn chuẩn xác từ backend, áp dụng voucher `HUONGVIET10` / `GIAM50K`, hỗ trợ đa phương thức và in phiếu thu.
- [x] **Quản lý Kho & Định lượng (BOM):** Cảnh báo nguyên liệu sắp hết hàng bằng màu đỏ/vàng, thẻ kho theo dõi lịch sử biến động nhập/xuất.
- [x] **Dashboard Quản trị:** Các chỉ số KPIs doanh thu, số đơn, tỷ lệ chiếm dụng bàn, biểu đồ 7 ngày qua và chức năng xuất báo cáo CSV.
- [x] **Module AI Dự Báo:** Dự báo doanh thu 7 ngày tới theo mô hình Holt-Winters, tính toán MAE & RMSE, dự báo số lượng nguyên liệu cần nhập thêm.

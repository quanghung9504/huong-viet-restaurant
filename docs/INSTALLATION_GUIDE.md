# HƯỚNG DẪN CÀI ĐẶT VÀ TRIỂN KHAI HỆ THỐNG
## (Installation and Deployment Guide)

> **Dự án:** Hệ thống quản lý nhà hàng và đặt bàn trực tuyến (Restaurant Management & Online Table Reservation System)  
> **Kiến trúc:** Monorepo (Node.js Express TypeScript + React Vite TypeScript + PostgreSQL 16 + Prisma ORM)  
> **Phiên bản tài liệu:** Giai đoạn 7 — Final Acceptance & Academic Demo Readiness

---

## 1. YÊU CẦU TIỀN ĐỀ HỆ THỐNG (PREREQUISITES)

| Thành phần | Yêu cầu phiên bản tối thiểu | Khuyến nghị tối ưu | Kiểm tra bằng lệnh |
|------------|-----------------------------|---------------------|--------------------|
| **Hệ điều hành** | Windows 10/11, Ubuntu 20.04+, macOS 12+ | Windows 11 x64 / Ubuntu 22.04 LTS | `systeminfo` / `uname -a` |
| **Node.js** | `>= 18.18.0` | `v20.x LTS` hoặc `v22.x LTS` | `node -v` |
| **NPM** | `>= 9.0.0` | `v10.x` | `npm -v` |
| **PostgreSQL** | `14.x` | `PostgreSQL 16.x` | `psql -V` hoặc `pg_restore -V` |
| **Git** | `>= 2.30.0` | `v2.40+` | `git --version` |

---

## 2. CẤU TRÚC MÔI TRƯỜNG & BIẾN MÔI TRƯỜNG (`.env`)

Hệ thống sử dụng cấu hình tập trung thông qua file `.env` tại thư mục gốc và/hoặc thư mục `server/`.

### 2.1. Thiết lập file `.env` mẫu an toàn (Sanitized Template)
Tạo file `.env` tại thư mục `server/.env` (hoặc copy từ `.env.example`):

```bash
# Di chuyển vào thư mục server
cp .env.example server/.env
```

Nội dung cấu hình chuẩn:
```env
# ==============================================================================
# CẤU HÌNH SERVER & HTTP
# ==============================================================================
PORT=5000
NODE_ENV=development
CLIENT_URL=http://localhost:5173

# ==============================================================================
# CƠ SỞ DỮ LIỆU POSTGRESQL 16
# Format: postgresql://<USER>:<PASSWORD>@<HOST>:<PORT>/<DATABASE>?schema=public
# ==============================================================================
DATABASE_URL="postgresql://postgres:YOUR_STRONG_PASSWORD@localhost:5432/restaurant_db?schema=public"

# ==============================================================================
# BẢO MẬT & JWT (JsonWebToken)
# Lưu ý: Trong môi trường triển khai thực tế, sinh chuỗi ngẫu nhiên >= 32 bytes
# ==============================================================================
JWT_SECRET=super_secret_jwt_key_restaurant_management_2026_academic_demo
JWT_EXPIRES_IN=1d

# ==============================================================================
# CỔNG THANH TOÁN (MÔI TRƯỜNG SANDBOX / THỬ NGHIỆM HỌC THUẬT)
# ==============================================================================
VNPAY_TMN_CODE=TESTTMN1
VNPAY_HASH_SECRET=SECRETKEYFORTESTINGHMACSHA512ONLY
VNPAY_URL=https://sandbox.vnpayment.vn/paymentv2/vpcpay.html
VNPAY_API_URL=https://sandbox.vnpayment.vn/merchant_webapi/api/transaction
VNPAY_RETURN_URL=http://localhost:5173/payment/vnpay-return

MOMO_PARTNER_CODE=MOMOTEST
MOMO_ACCESS_KEY=MOMOACCESSKEY
MOMO_SECRET_KEY=MOMOSECRETKEY
MOMO_ENDPOINT=https://test-payment.momo.vn/v2/gateway/api/create
```

> [!CAUTION]
> **Cảnh báo bảo mật:** Tuyệt đối không commit file `.env` chứa mật khẩu thật hoặc secret key thật lên GitHub/GitLab. File `.gitignore` của dự án đã được cấu hình loại trừ toàn bộ các file `*.env`.

---

## 3. CÁC BƯỚC CÀI ĐẶT CHI TIẾT (STEP-BY-STEP INSTALLATION)

### Bước 1: Clone mã nguồn và cài đặt dependencies
```bash
git clone https://github.com/your-repo/restaurant-management-system.git
cd restaurant-management-system

# Cài đặt toàn bộ packages cho cả Server và Client thông qua NPM Workspaces
npm install
```

### Bước 2: Thiết lập Cơ sở Dữ liệu PostgreSQL
1. Đảm bảo dịch vụ PostgreSQL đang chạy:
   - **Windows:** Mở `services.msc`, kiểm tra dịch vụ `postgresql-x64-16` đang ở trạng thái `Running`.
   - **Linux:** `sudo systemctl status postgresql`
   - **Docker:** `docker compose up -d` (nếu dùng docker-compose.yml kèm theo dự án)

2. Tạo database `restaurant_db` nếu chưa có:
```bash
# Đăng nhập bằng psql
psql -U postgres -h localhost

# Chạy lệnh tạo database
CREATE DATABASE restaurant_db ENCODING 'UTF8';
\q
```

### Bước 3: Đồng bộ Prisma Schema & Khởi tạo Dữ liệu mẫu (Database Seeding)
```bash
# 1. Sinh Prisma Client TypeScript
npm run db:generate

# 2. Khởi tạo cấu trúc bảng trên cơ sở dữ liệu (Dev mode)
npm run db:push --workspace=server

# 3. Nạp dữ liệu ban đầu (Tài khoản 8 vai trò, 10 bàn ăn, 16 món, nguyên liệu BOM, ca làm, voucher)
npm run db:seed
```

> [!NOTE]
> Để áp dụng baseline migration chuẩn hoá cho triển khai staging/production mà không làm mất dữ liệu hiện hữu, xem hướng dẫn chi tiết tại [DATABASE_GUIDE.md](file:///e:/H%E1%BB%87%20th%E1%BB%91ng%20qu%E1%BA%A3n%20l%C3%BD%20nh%C3%A0%20h%C3%A0ng%20v%C3%A0%20%C4%91%E1%BA%B7t%20b%C3%A0n%20tr%E1%BB%B1c%20tuy%E1%BA%BFn/docs/DATABASE_GUIDE.md).

---

## 4. KHỞI CHẠY HỆ THỐNG (DEVELOPMENT MODE)

### Cách 1: Khởi chạy đồng thời (Khuyến nghị)
Tại thư mục gốc dự án:
```bash
npm run dev
```
Lệnh trên sử dụng NPM Workspaces đồng thời khởi động:
- **Backend Express & Socket.IO:** Lắng nghe tại `http://localhost:5000`
- **Frontend Vite React:** Lắng nghe tại `http://localhost:5173`

### Cách 2: Khởi chạy riêng biệt từng phân hệ (2 Terminal)
- **Terminal 1 (Backend):**
  ```bash
  npm run dev:server
  ```
- **Terminal 2 (Frontend):**
  ```bash
  npm run dev:client
  ```

### Kiểm tra hệ thống sau khởi chạy:
1. Mở trình duyệt và truy cập: `http://localhost:5173`
2. Kiểm tra trạng thái Backend API:
   - Endpoint kiểm tra sống: `http://localhost:5000/api/v1/health`
   - Endpoint kiểm tra sẵn sàng DB: `http://localhost:5000/api/v1/ready`

Phản hồi chuẩn:
```json
{
  "status": "UP",
  "database": "CONNECTED",
  "timestamp": "2026-10-23T03:00:00.000Z"
}
```

---

## 5. ĐÓNG GÓI VÀ CHẠY THỬ BẢN PRODUCTION (PRODUCTION BUILD & PREVIEW)

### 5.1. Biên dịch mã nguồn (Build)
```bash
# Biên dịch Backend TypeScript sang CommonJS/ESM trong server/dist/
npm run build:server

# Biên dịch Frontend React sang Static Bundle trong client/dist/
npm run build:client

# Kiểm tra Linter toàn dự án
npm run lint
```

### 5.2. Chạy thử nghiệm bản Production
- **Backend Production Server:**
  ```bash
  node server/dist/server.js
  ```
- **Frontend Preview:**
  ```bash
  npm run preview --workspace=client
  ```

---

## 6. XỬ LÝ SỰ CỐ THƯỜNG GẶP (TROUBLESHOOTING RUNBOOK)

### Sự cố 1: Lỗi kết nối PostgreSQL (`P1001: Can't reach database server`)
- **Nguyên nhân:** Dịch vụ PostgreSQL chưa khởi động hoặc sai thông tin đăng nhập trong `DATABASE_URL`.
- **Khắc phục:**
  1. Kiểm tra trạng thái dịch vụ: `Get-Service -Name "postgresql*"` (PowerShell).
  2. Xác minh port 5432 có đang lắng nghe: `netstat -ano | findstr 5432`.
  3. Thử kết nối trực tiếp bằng công cụ `psql -U postgres -h localhost -d restaurant_db`.

### Sự cố 2: Trùng port `5000` hoặc `5173`
- **Nguyên nhân:** Một tiến trình Node.js hoặc ứng dụng khác đang chiếm cổng.
- **Khắc phục:**
  ```powershell
  # Tìm PID tiến trình chiếm cổng 5000
  netstat -ano | findstr :5000
  # Dừng tiến trình (ví dụ PID là 1234)
  Stop-Process -Id 1234 -Force
  ```

### Sự cố 3: Lỗi thiếu thư viện binary hoặc Prisma Client lỗi thời
- **Khắc phục:**
  ```bash
  npm run db:generate
  ```
  Nếu vẫn lỗi, xóa thư mục `node_modules/@prisma/client` và chạy lại `npm run db:generate`.

### Sự cố 4: Giao diện hiển thị dữ liệu giả lập (Mock In-Memory)
- **Giải thích:** Hệ thống tích hợp cơ chế **Resilient Fallback**. Nếu cơ sở dữ liệu PostgreSQL chưa sẵn sàng hoặc bị gián đoạn, backend sẽ tự động chuyển sang lớp In-Memory Mock Repository để đảm bảo buổi demo không bị lỗi màn hình trắng.
- **Khắc phục:** Khởi động lại PostgreSQL và chạy lại `npm run dev:server`. Hệ thống sẽ tự động nhận diện kết nối DB và sử dụng PostgreSQL.

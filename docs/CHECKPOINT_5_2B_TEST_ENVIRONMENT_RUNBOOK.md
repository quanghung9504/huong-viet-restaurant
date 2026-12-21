# CHECKPOINT 5.2B — TEST ENVIRONMENT RUNBOOK & OPERATIONAL MANUAL
## HƯƠNG VIỆT RESTAURANT MANAGEMENT SYSTEM (RMS)

**Project:** Hệ thống Quản lý Nhà hàng & Đặt bàn Trực tuyến Hương Việt RMS  
**Target Audience:** Ban Giám đốc, Trưởng dự án, Kỹ sư kiểm thử, Nhân sự vận hành UAT  
**Test Database:** `restaurant_test_db` (PostgreSQL 16, Port 5432)  
**Backend Port:** `5000` (`http://localhost:5000`)  
**Frontend Port:** `5173` (`http://localhost:5173`)  
**Date:** 2026-11-30  
**Phase:** CHECKPOINT 5.2B — OPERATIONAL RUNBOOK  

---

### 1. NGUYÊN TẮC CỐT LÕI VỀ AN TOÀN HỆ THỐNG (GOLDEN RULES)

> [!CAUTION]
> **QUY TẮC BẢO VỆ DỮ LIỆU SẢN XUẤT (PRODUCTION SAFETY FIRST):**
> 1. Toàn bộ hoạt động thử nghiệm, chạy demo, đào tạo nhân viên và kiểm thử chấp nhận người dùng (UAT) **CHỈ ĐƯỢC PHÉP THỰC HIỆN TRÊN DATABASE `restaurant_test_db`**.
> 2. **TUYỆT ĐỐI KHÔNG CHẠY** các lệnh `npm run dev:server`, `npm run db:seed`, `npm run db:migrate` khi biến môi trường đang trỏ vào `restaurant_db` (Production).
> 3. Luôn sử dụng lệnh chuyên biệt `npm run dev:test` để khởi động Backend an toàn.

---

### 2. HƯỚNG DẪN KHỞI ĐỘNG HỆ THỐNG KIỂM THỬ (QUICK START)

#### Bước 1: Mở Terminal 1 — Khởi động Backend Test Daemon
Tại thư mục gốc của dự án (`E:\Hệ thống quản lý nhà hàng và đặt bàn trực tuyến`):
```powershell
npm run dev:test
```
*Tiến trình sẽ kích hoạt file `server/scripts/start_test_backend.ts`.*
*Màn hình sẽ hiển thị thông báo kiểm toán an toàn:*
```text
🛡️ [ENVIRONMENT GUARD]: Đang thẩm định an toàn môi trường Test...
✅ [ISOLATION VERIFIED]: DATABASE_URL_TEST trỏ an toàn vào database kiểm thử:
   "postgresql://postgres:****@localhost:5432/restaurant_test_db?schema=public"
⚙️ [RUNTIME_FLAGS]: NODE_ENV=test, REQUIRE_PERSISTENT_DB=true
✅ [PRISMA CLIENT ISOLATED]: Prisma kết nối thành công vào Test Database.
🚀 Backend Test Server khởi chạy an toàn tại http://localhost:5000
```

#### Bước 2: Mở Terminal 2 — Khởi động Frontend Client
Tại thư mục gốc của dự án:
```powershell
npm run dev:client
```
*Màn hình hiển thị:*
```text
  VITE v5.4.21  ready in 450 ms

  ➜  Local:   http://localhost:5173/
  ➜  Network: use --host to expose
```

#### Bước 3: Truy cập hệ thống trên Trình duyệt
- Mở Google Chrome hoặc Microsoft Edge.
- Truy cập địa chỉ: `http://localhost:5173/login`.
- Đăng nhập bằng danh sách tài khoản trong Bảng ở Phần 3 dưới đây.

---

### 3. THÔNG TIN KẾT NỐI & TÀI KHOẢN MẪU

**Mật khẩu dùng chung cho tất cả tài khoản:** `Admin@123456`

| Vai trò Nghiệp vụ | Email Đăng nhập | Chi nhánh | URL Truy cập Trực tiếp |
| :--- | :--- | :---: | :--- |
| **Quản trị Toàn chuỗi (Super Admin)** | `admin@huongviet.com` | Toàn quyền | `http://localhost:5173/admin` |
| **Quản lý Chi nhánh Q1 (Manager)** | `quanly@huongviet.com` | HV-Q1 | `http://localhost:5173/manager` |
| **Lễ tân Tiếp đón (Receptionist)** | `letan@huongviet.com` | HV-Q1 | `http://localhost:5173/reception` |
| **Bồi bàn Phục vụ (Waiter)** | `phucvu@huongviet.com` | HV-Q1 | `http://localhost:5173/waiter` |
| **Bếp trưởng Điều hành (Chef)** | `bep@huongviet.com` | HV-Q1 | `http://localhost:5173/kitchen` |
| **Thu ngân POS (Cashier)** | `thungan@huongviet.com` | HV-Q1 | `http://localhost:5173/cashier` |
| **Thủ kho Nguyên liệu (Inventory)** | `kho@huongviet.com` | HV-Q1 | `http://localhost:5173/inventory` |
| **Quản lý Chi nhánh Q3 (Manager Q3)** | `quanly.q3@huongviet.com` | HV-Q3 | `http://localhost:5173/manager` |
| **Khách hàng Trực tuyến (Customer)** | `khachhang@gmail.com` | Cổng khách | `http://localhost:5173/customer` |

---

### 4. QUẢN LÝ DỮ LIỆU KIỂM THỬ (TEST DATA MANAGEMENT)

#### 4.1. Nạp số dư tồn kho đầu kỳ kiểm thử (Opening Balance Fixture)
Nếu cần tái tạo dữ liệu tồn kho mẫu cho 10 nguyên liệu chính tại hai chi nhánh `HV-Q1` và `HV-Q3`:
```powershell
$env:NODE_ENV="test"; npx tsx server/scripts/seed_test_opening_balance.ts
```
*Script có cơ chế tự vệ kiểm tra `SELECT current_database()` và tự động bỏ qua nếu số dư ngày hôm đó đã được nạp (Idempotent).*

#### 4.2. Sao lưu cơ sở dữ liệu kiểm thử (Backup Test DB)
Để tạo bản sao lưu snapshot trước khi thực hiện các bài test tải hoặc UAT lớn:
```powershell
node scratch/backup_test_db.cjs
```
*Tệp sao lưu nhị phân nén sẽ được lưu tại thư mục `server/backups/restaurant_test_db_<timestamp>.dump`.*

#### 4.3. Chạy toàn bộ bộ kiểm thử tự động (Regression Test Suite)
Để xác nhận tính toàn vẹn phần mềm bất kỳ lúc nào:
```powershell
npm run test:server
```
*Toàn bộ 26 file kiểm thử (307 bài test) sẽ được thực thi trong ~40 giây.*

---

### 5. XỬ LÝ SỰ CỐ THƯỜNG GẶP (TROUBLESHOOTING)

1. **Lỗi: Cổng 5000 hoặc 5173 bị chiếm dụng (Port already in use):**
   - Kiểm tra các tiến trình Node đang chạy ngầm:
     ```powershell
     Get-Process node | Stop-Process -Force
     ```
   - Khởi động lại `npm run dev:test` và `npm run dev:client`.

2. **Lỗi: Không đăng nhập được hoặc báo sai mật khẩu:**
   - Bảo đảm gõ chính xác mật khẩu: `Admin@123456` (chữ `A` viết hoa).
   - Kiểm tra xem Backend Test Server tại port 5000 có đang hoạt động hay không bằng cách truy cập `http://localhost:5000/api/health`.

3. **Lỗi: Không đồng bộ trạng thái đơn hàng thời gian thực:**
   - Mở cửa sổ DevTools (F12) $\rightarrow$ Tab Console $\rightarrow$ Kiểm tra thông báo kết nối Socket.IO: `Socket connected to http://localhost:5000`.
   - Bảo đảm không bật phần mềm diệt virus hoặc tường lửa chặn cổng WebSocket cục bộ.

---

### 6. HƯỚNG DẪN DỪNG VÀ GIẢI PHÓNG HỆ THỐNG (TEARDOWN)

Khi kết thúc phiên làm việc hoặc kiểm thử:
1. Tại cửa sổ Terminal chạy Frontend: Nhấn `Ctrl + C`, chọn `Y` để dừng Vite.
2. Tại cửa sổ Terminal chạy Backend: Nhấn `Ctrl + C`, chọn `Y` để dừng tiến trình test server.
3. Không cần xóa dữ liệu trên `restaurant_test_db`. Dữ liệu sẽ được bảo lưu phục vụ phiên UAT kế tiếp.

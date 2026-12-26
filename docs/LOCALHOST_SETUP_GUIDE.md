# HƯƠNG VIỆT RMS — HƯỚNG DẪN KHỞI CHẠY & VẬN HÀNH LOCALHOST UAT

**Phiên bản cấu hình:** Local UAT Ready (`LOCAL_UAT_SEED_V1`)  
**Cơ sở dữ liệu cô lập:** `restaurant_local_db` (PostgreSQL 16, Port `5432`)  
**Chế độ bảo vệ dữ liệu:** `REQUIRE_PERSISTENT_DB=true`, `REQUIRE_LOCAL_DB=true` (Zero RAM fallback, chặn vật lý mọi kết nối tới `restaurant_db` Production và `restaurant_test_db` Test).

---

## 1. Kiến trúc cô lập 3 Database

| Môi trường | Database PostgreSQL | Mục đích | Quy tắc an toàn |
|---|---|---|---|
| **Production** | `restaurant_db` | Dữ liệu vận hành thật | **STRICT READ-ONLY / ZERO WRITE** — bị chặn cứng ở `prisma.ts`, `start_local_backend.ts`, `migrate_local_db.ts`, `reset_local_db.ts`, `seed_local_uat.ts`. |
| **Automated Test** | `restaurant_test_db` | Vitest regression (`npm test --workspace=server`) | Chỉ dùng cho automated test với `DATABASE_URL_TEST`. Không nạp UAT fixture thủ công. |
| **Localhost UAT** | `restaurant_local_db` | Chạy localhost toàn hệ thống & UAT thủ công / Playwright | Có file cấu hình riêng `server/.env.local` (gitignored), kiểm tra vật lý bằng `SELECT current_database()`. |

---

## 2. Yêu cầu môi trường

- **Node.js:** v18+ / v20+ (npm workspaces)
- **PostgreSQL:** 16.x đang chạy tại `localhost:5432`
- **Google Chrome:** Đã cài đặt (cho Playwright Browser E2E tại `C:\Program Files\Google\Chrome\Application\chrome.exe`)

---

## 3. Cài đặt cấu hình Local (`server/.env.local`)

1. Copy mẫu cấu hình từ `server/.env.local.example` sang `server/.env.local` (file này đã nằm trong `.gitignore`, **không commit** vào Git).
2. Điền mật khẩu PostgreSQL nội bộ của bạn vào `DATABASE_URL` và `DATABASE_URL_LOCAL` trỏ chính xác đến `restaurant_local_db`:

```env
NODE_ENV=development
PORT=5000
REQUIRE_PERSISTENT_DB=true
REQUIRE_LOCAL_DB=true
DATABASE_URL="postgresql://postgres:<LOCAL_PASSWORD>@localhost:5432/restaurant_local_db?schema=public"
DATABASE_URL_LOCAL="postgresql://postgres:<LOCAL_PASSWORD>@localhost:5432/restaurant_local_db?schema=public"
CLIENT_URL=http://localhost:5173
PAYMENT_GATEWAY_MODE=sandbox
SANDBOX_WEBHOOK_SECRET=local_uat_sandbox_webhook_secret_2026_hv
VNPAY_TMN_CODE=HV_LOCAL_TMN
VNPAY_HASH_SECRET=local_uat_vnpay_hash_secret_2026_hv
```

---

## 4. Các lệnh vận hành chuẩn (từ thư mục gốc dự án)

### 4.1. Đồng bộ Schema & Migration trên `restaurant_local_db`
```bash
npm run db:migrate:local
```
Lệnh này tự động xác minh `SELECT current_database() = 'restaurant_local_db'` trước khi chạy `prisma migrate deploy` và đồng bộ các cột/chỉ mục mới nhất của `schema.prisma`.

### 4.2. Nạp dữ liệu mẫu UAT (Idempotent — chạy lại nhiều lần không trùng lặp)
```bash
npm run db:seed:local
```

### 4.3. Reset sạch & nạp lại dữ liệu UAT từ đầu (Guarded)
```bash
npm run db:reset:local
```
> **Cơ chế an toàn:** `reset_local_db.ts` từ chối khởi chạy ngay lập tức nếu URL hoặc kết quả SQL `SELECT current_database()` khác `restaurant_local_db`.

### 4.4. Khởi chạy Backend & Frontend Localhost
Mở 2 terminal riêng biệt tại thư mục gốc:

- **Terminal 1 — Backend API & Socket.IO (Port 5000, `restaurant_local_db`):**
  ```bash
  npm run dev:local
  ```
- **Terminal 2 — Frontend Vite React (Port 5173, proxy `/api` & `/socket.io` -> `:5000`):**
  ```bash
  npm run dev:client
  ```

### 4.5. Kiểm tra sức khỏe dịch vụ (Health & Ready)
- Backend Health: `http://localhost:5000/api/v1/health` → `{"status":"UP","database":"CONNECTED"}`
- Backend Readiness: `http://localhost:5000/api/v1/ready` → `{"status":"READY","database":"CONNECTED"}`
- Frontend App: `http://localhost:5173`
- Vite Proxy Check: `http://localhost:5173/api/v1/health`

### 4.6. Chạy bộ kiểm thử tự động Local UAT E2E (Playwright 8 vai trò + 12 luồng)
```bash
npx tsx server/scripts/run_local_uat_e2e.ts
```

---

## 5. Lưu ý về thanh toán VNPay & Sandbox Local (`DEF-POS-03`)

- Trên môi trường localhost, hệ thống chạy ở chế độ `PAYMENT_GATEWAY_MODE=sandbox` với secret kiểm thử nội bộ (`SANDBOX_WEBHOOK_SECRET`, `VNPAY_TMN_CODE`, `VNPAY_HASH_SECRET`).
- Mọi kiểm soát bảo mật thanh toán Wave 1 (chữ ký HMAC fail-closed, đối chiếu số tiền, chặn hồi sinh `FAILED`/`REFUNDED`, kiểm tra branch scope khi reconcile) đều được kích hoạt đầy đủ.
- **Giới hạn đã ghi nhận trung thực:** Tích hợp VNPay Production / Official Sandbox 2.1.0 (`DEF-POS-03`) vẫn ở trạng thái `PARTIALLY_FIXED` / `NEEDS_EXTERNAL_CONFIRMATION` do chưa có tài khoản Merchant chính thức từ VNPay.

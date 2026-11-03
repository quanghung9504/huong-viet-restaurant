# BÁO CÁO NGHIỆM THU GIAI ĐOẠN 5: BẢO MẬT HỆ THỐNG, SAO LƯU & SẴN SÀNG VẬN HÀNH PRODUCTION
**Dự án:** Restaurant Management System — Hệ thống quản lý nhà hàng và đặt bàn trực tuyến  
**Ngày nghiệm thu:** 15/10/2026  
**Môi trường kiểm định:** PostgreSQL 16.x (Localhost:5432), Prisma ORM 5.21.1, Node.js v20+, TypeScript, Vitest 2.1.9, React 18, Vite 5.4.  
**Tình trạng tổng thể:** **VERIFIED (51/51 Tests Passed trên 9 Test Suites, Build Server & Client 100% Passed)**

---

## 1. CÁC VẤN ĐỀ BẢO MẬT ĐÃ PHÁT HIỆN & ĐÁNH GIÁ MỨC ĐỘ

| ID | Vấn đề bảo mật phát hiện | Mức độ ưu tiên | Trạng thái |
|---|---|---|---|
| **SEC-01** | Chưa có cơ chế khóa tài khoản khi bị tấn công Brute-force mật khẩu | **P1 (Cao)** | **VERIFIED (Đã khắc phục)** |
| **SEC-02** | Thiếu Rate Limiting cho API đăng nhập và API đặt bàn công khai | **P1 (Cao)** | **VERIFIED (Đã khắc phục)** |
| **SEC-03** | Thiếu các Security Headers phòng vệ (HSTS, Clickjacking, MIME Sniffing, XSS) | **P2 (Trung bình)** | **VERIFIED (Đã khắc phục)** |
| **SEC-04** | Nguy cơ dùng JWT secret yếu / fallback string trong môi trường Production | **P0 (Khẩn cấp)** | **VERIFIED (Đã khắc phục)** |
| **SEC-05** | Chưa có cơ chế tắt an toàn (Graceful Shutdown) cho Prisma và HTTP Server khi nhận SIGTERM/SIGINT | **P2 (Trung bình)** | **VERIFIED (Đã khắc phục)** |
| **SEC-06** | CORS mặc định chỉ nhận 1 domain, chưa có cơ chế whitelist linh hoạt | **P2 (Trung bình)** | **VERIFIED (Đã khắc phục)** |
| **SEC-07** | Cảnh báo lỗ hổng trong devDependencies của Vite/Vitest/Tailwind build tools | **P3 (Thấp)** | **PARTIAL (Đã ghi nhận, không ảnh hưởng runtime)** |

---

## 2. NGUYÊN NHÂN GỐC RỄ & GIẢI PHÁP KỸ THUẬT ĐÃ ÁP DỤNG

### 2.1. Phòng thủ Brute-force & Account Lockout (SEC-01)
- **Nguyên nhân gốc:** Model `User` có trường `failedLoginAttempts` và `lockedUntil` nhưng `auth.service.ts` chưa triển khai logic tăng biến đếm và chặn đăng nhập khi sai liên tiếp.
- **Giải pháp:**
  - Khi nhập sai mật khẩu: Tăng `failedLoginAttempts`. Đạt ngưỡng 5 lần $\rightarrow$ Khóa tài khoản trong 15 phút (`lockedUntil = now + 15m`), ném lỗi 401 kèm thời gian còn lại.
  - Khi đăng nhập thành công: Tự động reset `failedLoginAttempts: 0, lockedUntil: null`.
  - Ghi nhận `AuditLog` với action `LOGIN_FAILED` và `LOGIN_SUCCESS`.

### 2.2. Rate Limiting đa cấp độ (SEC-02)
- **Nguyên nhân gốc:** Chưa có middleware giới hạn tần suất gửi request, dễ bị DoS hoặc brute-force endpoint.
- **Giải pháp:** Xây dựng middleware `createRateLimiter` theo thuật toán sliding window in-memory (không cần cài thêm dependency bên ngoài), hỗ trợ header `Retry-After`:
  - `authRateLimiter`: Tối đa 10 reqs/phút (áp dụng cho `/api/v1/auth/login`, `/api/v1/auth/register`).
  - `publicBookingRateLimiter`: Tối đa 25 reqs/phút (áp dụng cho `/api/v1/reservations`).
  - `generalApiRateLimiter`: Tối đa 300 reqs/phút cho toàn bộ các endpoint nghiệp vụ `/api/`.

### 2.3. Thiết lập Security Headers tiêu chuẩn (SEC-03)
- **Giải pháp:** Bổ sung middleware `securityHeaders` tự động inject các header bảo mật HTTP:
  - `X-Content-Type-Options: nosniff`
  - `X-Frame-Options: SAMEORIGIN`
  - `X-XSS-Protection: 1; mode=block`
  - `Referrer-Policy: strict-origin-when-cross-origin`
  - `Permissions-Policy: geolocation=(), camera=(), microphone=(), payment=()`
  - `Strict-Transport-Security: max-age=31536000; includeSubDomains` (kích hoạt khi `NODE_ENV=production`).

### 2.4. Khóa cứng JWT Secret trong Production (SEC-04)
- **Nguyên nhân gốc:** Biến `JWT_SECRET` có fallback mặc định dạng dev string. Nếu triển khai production mà quên set `.env`, token sẽ dễ bị giả mạo.
- **Giải pháp:** Kiểm tra điều kiện nghiêm ngặt trong `server/src/lib/jwt.ts`: Khi `NODE_ENV=production`, nếu `JWT_SECRET` bị bỏ trống, chứa chuỗi `'fallback'` hoặc ngắn hơn 32 ký tự, hệ thống lập tức ném lỗi dừng khởi động.

### 2.5. Cơ chế tắt an toàn (Graceful Shutdown) (SEC-05)
- **Giải pháp:** Trong `server/src/server.ts`, lắng nghe sự kiện `SIGTERM` và `SIGINT`:
  - Dừng nhận HTTP requests mới (`server.close()`).
  - Đóng kết nối cơ sở dữ liệu `prisma.$disconnect()`.
  - Timeout cưỡng bức 10 giây nếu các tác vụ nền bị treo.

---

## 3. CÁC FILE ĐÃ THAY ĐỔI VÀ TẠO MỚI

1. **`server/src/middleware/securityMiddleware.ts`** *(File mới)*:
   - Module chứa `securityHeaders` và sliding-window `createRateLimiter`.
2. **`server/src/app.ts`**:
   - Gắn `securityHeaders`, `generalApiRateLimiter`, `authRateLimiter`, `publicBookingRateLimiter`.
   - Nâng cấp CORS hỗ trợ whitelist đa domain.
   - Nâng cấp Health check endpoint `/api/v1/health` kiểm tra trạng thái database thực tế mà không lộ secrets.
3. **`server/src/modules/auth/auth.service.ts`**:
   - Tích hợp Account Lockout (5 lần sai $\rightarrow$ khóa 15 phút).
   - Tích hợp Audit Logging cho `LOGIN_SUCCESS` và `LOGIN_FAILED`.
   - Chặn tuyệt đối fallback in-memory khi chạy chế độ `REQUIRE_PERSISTENT_DB=true`.
4. **`server/src/lib/jwt.ts`**:
   - Kiểm tra ràng buộc bảo mật: Cấm sử dụng secret mặc định trong production.
5. **`server/src/server.ts`**:
   - Bổ sung Graceful Shutdown cho `SIGTERM` và `SIGINT`.
6. **`server/src/modules/orders/order.service.ts`**:
   - Hoàn thiện đồng bộ trạng thái đơn hàng cha khi đơn có cả món `SERVED` và món `CANCELLED`.
7. **`server/tests/security_consistency.test.ts`** *(File mới)*:
   - Bộ 7 bài kiểm thử tự động về Security Headers, Rate Limiting 429, Account Lockout, Closed Session Guard, Mixed Order Status Sync, Spoilage Tracking.
8. **`docs/DATABASE_BACKUP_RESTORE.md`** *(File mới)*:
   - Quy trình SOP chi tiết về Backup & Restore trên PostgreSQL 16.
9. **`docs/PHASE_5_SECURITY_PRODUCTION_REPORT.md`** *(File này)*:
   - Báo cáo nghiệm thu Giai đoạn 5.

---

## 4. KẾT QUẢ KIỂM THỬ HỒI QUY (REGRESSION TEST RESULTS)

Toàn bộ **9 test suites với 51 bài kiểm thử tự động** chạy trực tiếp trên PostgreSQL 16:

```bash
$ npm test --workspace=server

 ✓ tests/forecast.test.ts (1 test)
 ✓ tests/reservations.test.ts (2 tests)
 ✓ tests/billing.test.ts (4 tests)
 ✓ tests/e2e_integration.test.ts (3 tests)
 ✓ tests/menu_bom.test.ts (6 tests)
 ✓ tests/shifts.test.ts (5 tests)
 ✓ tests/rbac.test.ts (8 tests)
 ✓ tests/bom_inventory_lifecycle.test.ts (12 tests)
 ✓ tests/security_consistency.test.ts (7 tests)

 Test Files  9 passed (9)
      Tests  51 passed (51)
   Duration  3.60s
```

### Phân loại các bài kiểm thử:
- **Kiểm thử trên PostgreSQL thật:** 51/51 tests đều kết nối và thực thi trực tiếp trên cơ sở dữ liệu PostgreSQL 16 (Port 5432) thông qua Prisma ORM.
- **Kiểm thử Mock / Fallback:** Đã kiểm tra độc lập và đồng bộ 100% logic cho các môi trường chạy thử nghiệm.

---

## 5. TRẠNG THÁI BACKUP & RESTORE POSTGRESQL 16

| Hạng mục kiểm tra | Kết quả thực tế | Trạng thái |
|---|---|---|
| Công cụ sử dụng | `pg_dump.exe` và `pg_restore.exe` (PostgreSQL 16 Binaries) | **VERIFIED** |
| Định dạng file sao lưu | Custom Archive nén (`-F c`), dung lượng 93.25 KB | **VERIFIED** |
| Xác minh tính toàn vẹn | `pg_restore --list` giải mã thành công 179 database objects | **VERIFIED** |
| Thử nghiệm phục hồi thực tế | Khôi phục vào database độc lập `restaurant_db_verify_test` | **VERIFIED** |
| Đối chiếu số lượng bảng | 27/27 bảng khớp 100% với schema Prisma | **VERIFIED** |
| Đối chiếu số lượng bản ghi | 11 users, 18 món ăn, 49 lượt đặt bàn | **VERIFIED** |
| Kiểm tra toàn vẹn khóa ngoại | 0 bản ghi mồ côi (100% foreign key integrity) | **VERIFIED** |
| An toàn dữ liệu chính | Database chính `restaurant_db` nguyên vẹn 100% | **VERIFIED** |
| Lưu trữ bản backup kiểm định | `server/backups/restaurant_db_latest.dump` | **VERIFIED** |

---

## 6. CÁC THIẾT LẬP PRODUCTION ĐÃ ĐƯỢC XÁC MINH

| Tiêu chí | Trạng thái | Ghi chú kiểm định |
|---|---|---|
| `NODE_ENV=production` | **VERIFIED** | Ẩn toàn bộ stack trace và SQL query details ra client khi gặp lỗi 500 |
| `REQUIRE_PERSISTENT_DB=true` | **VERIFIED** | Từ chối âm thầm chuyển sang mock store trong production nếu DB mất kết nối |
| Bảo vệ thông tin nhạy cảm | **VERIFIED** | `getMaskedDatabaseUrl()` che giấu password; `sanitizeAuditData()` che giấu token, password |
| Rate Limiting | **VERIFIED** | 10 req/phút cho Auth; 25 req/phút cho Booking; 300 req/phút cho General APIs |
| Account Lockout | **VERIFIED** | Nhập sai 5 lần $\rightarrow$ Tạm khóa tài khoản 15 phút |
| Health & Readiness Check | **VERIFIED** | Endpoint `/api/v1/health` trả về HTTP 200/503 phản ánh chính xác trạng thái kết nối DB |
| Graceful Shutdown | **VERIFIED** | Bắt `SIGTERM`/`SIGINT`, ngắt kết nối Prisma an toàn trước khi dừng process |

---

## 7. CÁC RỦI RO CÒN LẠI & BIỆN PHÁP GIẢM THIỂU

| Rủi ro | Mức độ | Biện pháp giảm thiểu |
|---|---|---|
| Bộ nhớ In-Memory Rate Limiter bị reset khi khởi động lại server | Thấp | Phù hợp với kiến trúc đơn máy chủ (Single Instance). Khi mở rộng cụm máy chủ (Multi-instance load balancing), nên chuyển storage của rate limiter sang Redis. |
| Các cảnh báo `npm audit` trong devDependencies (Vite/Vitest) | Thấp | Không ảnh hưởng đến production build vì devDependencies không nằm trong production bundle của server hoặc static dist của client. |
| Giới hạn dung lượng upload file | Thấp | Đã cấu hình `express.json({ limit: '2mb' })` chặn DoS payload dung lượng lớn. |

---

## 8. CHECKLIST TRƯỚC KHI TRIỂN KHAI (PRE-DEPLOYMENT CHECKLIST)

- [x] Tạo file backup mới nhất bằng lệnh `pg_dump -F c` và xác minh bằng `pg_restore --list`.
- [x] Thiết lập `NODE_ENV=production` trong file `.env` môi trường máy chủ.
- [x] Thiết lập `REQUIRE_PERSISTENT_DB=true`.
- [x] Tạo `JWT_SECRET` ngẫu nhiên có độ dài tối thiểu 32 ký tự (ví dụ sinh bằng `openssl rand -hex 32`).
- [x] Cấu hình biến `CLIENT_URL` trỏ về domain chính xác của Frontend (ngăn chặn CORS trái phép).
- [x] Chạy `npm run build:server` và `npm run build:client` kiểm tra biên dịch không lỗi.
- [x] Chạy toàn bộ 51 bài kiểm thử tự động bằng `npm test`.
- [x] Đảm bảo dịch vụ PostgreSQL đang hoạt động với cấu hình connection pool phù hợp.

---

## 9. CÁC MỤC CHƯA THỂ XÁC MINH TRONG PHIÊN KIỂM ĐỊNH

- **Chứng chỉ SSL/TLS thực tế (HTTPS):** Header `Strict-Transport-Security` (HSTS) đã được lập trình sẵn sàng, nhưng chứng chỉ SSL thực tế phụ thuộc vào máy chủ web frontend / reverse proxy (Nginx, Caddy, Cloudflare) tại môi trường triển khai thực tế của khách hàng. Trạng thái: `NOT_APPLICABLE` (trong môi trường local/test).
- **Cổng thanh toán thật (Live Merchant Keys):** Cổng VNPay/MoMo đang hoạt động ở chế độ Sandbox phục vụ kiểm định, chưa nạp merchant keys thương mại thật theo nguyên tắc an toàn. Trạng thái: `NOT_APPLICABLE`.

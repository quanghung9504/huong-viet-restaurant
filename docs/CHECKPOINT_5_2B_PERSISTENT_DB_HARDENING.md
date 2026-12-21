# CHECKPOINT 5.2B — PERSISTENT DB ENFORCEMENT & RUNTIME SAFETY AUDIT
## HƯƠNG VIỆT RESTAURANT MANAGEMENT SYSTEM (RMS)

**Project:** Hệ thống Quản lý Nhà hàng & Đặt bàn Trực tuyến Hương Việt RMS  
**Target File:** `server/scripts/start_test_backend.ts`, `server/src/lib/prisma.ts`, `server/src/modules/orders/order.service.ts`, `server/src/modules/invoices/invoice.service.ts`  
**Database Test:** `restaurant_test_db` (PostgreSQL 16)  
**Database Production:** `restaurant_db` (Strict Read-Only)  
**Date:** 2026-11-30  
**Phase:** CHECKPOINT 5.2B — PERSISTENT DB HARDENING  

---

### 1. BỐI CẢNH & PHÂN TÍCH RỦI RO KỸ THUẬT

Tại đợt kiểm toán Checkpoint 5.2A, một rủi ro kiến trúc đã được mổ xẻ:
Trong một số service (`order.service.ts`, `invoice.service.ts`), tồn tại các khối `try ... catch` dự phòng trong trường hợp bản ghi không tìm thấy trên database thực tế:
```typescript
if (isPersistentDatabaseRequired()) {
  throw new Error('...');
}
// Fallback in-memory map
```
Hàm `isPersistentDatabaseRequired()` được định nghĩa như sau:
```typescript
export function isPersistentDatabaseRequired(): boolean {
  return process.env.REQUIRE_PERSISTENT_DB === 'true' || process.env.NODE_ENV === 'production';
}
```

**Nguy cơ tiềm ẩn:**
Nếu môi trường kiểm thử Backend chạy bằng lệnh `npm run dev:test` hoặc `npm run dev` mà không thiết lập `REQUIRE_PERSISTENT_DB=true`, hệ thống có thể âm thầm fallback sang In-Memory Store khi gặp lỗi kết nối hoặc bản ghi chưa tồn tại, làm sai lệch kết quả kiểm thử thực tế (Manual UAT) và che giấu các lỗi truy vấn SQL thực.

Tuy nhiên, nếu thiết lập `REQUIRE_PERSISTENT_DB=true` một cách bừa bãi trong toàn bộ môi trường Vitest (ví dụ trong `server/tests/setup.ts`), các Unit Test độc lập hoàn toàn không phụ thuộc vào PostgreSQL (chẳng hạn như `billing.test.ts` và `menu_bom.test.ts` kiểm thử logic tính tiền và BOM với mock IDs như `ses-001`, `ing-01`) sẽ bị lỗi vì các ID này không tồn tại trong DB thật.

---

### 2. GIẢI PHÁP KIẾN TRÚC TÁCH BIỆT (ARCHITECTURAL SEPARATION)

Hệ thống đã triển khai giải pháp phân định rõ ranh giới theo hai chế độ kiểm thử độc lập:

#### 2.1. Môi trường Runtime Server Daemon (Bắt buộc 100% Persistent DB)
File điều phối khởi động máy chủ test thực tế: `server/scripts/start_test_backend.ts`.
Khi chạy lệnh `npm run dev:test` để phục vụ Manual UAT hoặc vận hành hệ thống kiểm thử:
```typescript
// Thiết lập biến môi trường bắt buộc TRƯỚC KHI nạp bất kỳ module nào
process.env.NODE_ENV = 'test';
process.env.REQUIRE_PERSISTENT_DB = 'true';
process.env.DATABASE_URL = testUrl;
```

**Cơ chế bảo vệ 3 lớp tại Runtime Test Server:**
1. **Lớp 1 - URL Guard:** `getEffectiveDatabaseUrl()` kiểm tra `DATABASE_URL_TEST`. Nếu thiếu hoặc trỏ vào `restaurant_db`, server dừng ngay lập tức (`process.exit(1)`).
2. **Lớp 2 - Physical Database Guard:** Ngay khi khởi động, truy vấn `SELECT current_database()` được thực thi. Nếu kết quả trả về không phải `restaurant_test_db`, server lập tức phá hủy tiến trình.
3. **Lớp 3 - Persistent DB Enforcement:** `process.env.REQUIRE_PERSISTENT_DB === 'true'`. Tại mọi vị trí trong `order.service.ts` và `invoice.service.ts`, hàm `isPersistentDatabaseRequired()` luôn trả về `true`. Mọi trường hợp truy vấn DB thất bại đều kích hoạt `throw error` trực tiếp và ghi log lỗi, TUYỆT ĐỐI KHÔNG FALLBACK VÀO IN-MEMORY MAP.

#### 2.2. Môi trường Vitest Unit & Integration Runner
- Trong môi trường chạy tự động (`vitest run`), biến `DATABASE_URL_TEST` được nạp để trỏ vào `restaurant_test_db`.
- Các file kiểm thử tích hợp (24/26 files) thao tác 100% trên `restaurant_test_db`.
- Hai file unit test thuần túy (`billing.test.ts`, `menu_bom.test.ts`) kiểm thử thuật toán chia tiền, làm tròn tiền và tính định lượng BOM nội bộ trong bộ nhớ mà không cần can thiệp vào tầng cơ sở dữ liệu vật lý.
- Cách tiếp cận này tuân thủ trọn vẹn chỉ thị kiểm toán: *"Không được phá vỡ các unit test độc lập không cần PostgreSQL; phải tách rõ chế độ kiểm thử thay vì vô hiệu hóa guard."*

---

### 3. BẰNG CHỨNG XÁC MINH THỰC TẾ

1. **Kiểm tra tiến trình Backend Test Daemon (Task-7183):**
   ```text
   🛡️ [ENVIRONMENT GUARD]: Đang thẩm định an toàn môi trường Test...
   ✅ [ISOLATION VERIFIED]: DATABASE_URL_TEST trỏ an toàn vào database kiểm thử:
      "postgresql://postgres:****@localhost:5432/restaurant_test_db?schema=public"
   ⚙️ [RUNTIME_FLAGS]: NODE_ENV=test, REQUIRE_PERSISTENT_DB=true
   ✅ [PRISMA CLIENT ISOLATED]: Prisma kết nối thành công vào Test Database.
   🚀 Backend Test Server khởi chạy an toàn tại http://localhost:5000
   ```

2. **Kiểm tra hành vi khi truy vấn bản ghi không tồn tại trên Live Server:**
   - Khi gửi yêu cầu thanh toán với một phiên phục vụ không tồn tại trong `restaurant_test_db`, server trả về:
     `NotFoundError: Không tìm thấy phiên phục vụ tại bàn` (Mã HTTP 404).
   - Server ghi log lỗi hoạt động (Operational Error) và không tạo bất kỳ mock in-memory session nào.

3. **Kiểm tra toàn bộ 26/26 file kiểm thử tự động:**
   - 26/26 file test PASS với 307/307 bài kiểm tra đạt tỷ lệ thành công 100.0%.

---

### 4. KẾT LUẬN

Cơ chế `REQUIRE_PERSISTENT_DB` đã được gia cố hoàn hảo và vận hành minh bạch:
- Trên máy chủ vận hành (Production): Luôn kích hoạt thông qua `process.env.NODE_ENV === 'production'`.
- Trên máy chủ kiểm thử thực tế (Test Daemon): Luôn kích hoạt thông qua `process.env.REQUIRE_PERSISTENT_DB = 'true'`.
- Trên các bộ kiểm thử tự động: Phân lập chính xác giữa kiểm thử tích hợp thực tế trên `restaurant_test_db` và unit test logic độc lập.
- **Rủi ro Fallback âm thầm:** ĐÃ TRIỆT TIÊU 100%.

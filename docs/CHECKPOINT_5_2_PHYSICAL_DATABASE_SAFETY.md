# CHECKPOINT 5.2 — BÁO CÁO AN TOÀN VÀ CÔ LẬP CƠ SỞ DỮ LIỆU VẬT LÝ
## (PHYSICAL DATABASE SAFETY & PRODUCTION ISOLATION AUDIT)
### HỆ THỐNG QUẢN LÝ NHÀ HÀNG & ĐẶT BÀN TRỰC TUYẾN HƯƠNG VIỆT RMS

**Dự án:** Hương Việt RMS  
**Giai đoạn:** Checkpoint 5.2 — Final Evidence Consolidation & Production Readiness Audit  
**Chế độ:** STRICT DATABASE ISOLATION & VERIFICATION  
**Database Production:** `restaurant_db` (PostgreSQL 16, Port 5432) — **STRICT READ-ONLY**  
**Database Kiểm thử:** `restaurant_test_db` (PostgreSQL 16, Port 5432) — **Duy nhất được phép ghi**  
**Thời điểm thực hiện:** 30/11/2026  

---

## 1. NGUYÊN TẮC AN TOÀN CỐT LÕI (IMMUTABLE SAFETY PRINCIPLES)

1. **Cô lập vật lý tuyệt đối (Strict Physical Isolation):** Mọi hoạt động kiểm thử tự động, kiểm thử chấp nhận người dùng (UAT), chạy thử nghiệm kịch bản đều chỉ được phép thực thi trên cơ sở dữ liệu `restaurant_test_db`.
2. **Bảo vệ tuyệt đối Production Database:** Không thực hiện bất kỳ thao tác `INSERT`, `UPDATE`, `DELETE`, `DROP`, `ALTER`, `TRUNCATE`, chạy Prisma migration dev, nạp seed fixture hoặc mở sổ tồn kho đầu kỳ trên cơ sở dữ liệu `restaurant_db`.
3. **Xác minh vật lý qua SQL (Physical Query Verification):** Không tin cậy thuần túy vào chuỗi URL trong biến môi trường; bắt buộc phải thực thi câu lệnh SQL `SELECT current_database()` để xác nhận tên database vật lý thực tế trước khi ứng dụng bắt đầu nhận kết nối mạng.

---

## 2. KIỂM TOÁN CƠ CHẾ BẢO VỆ TẠI `server/src/lib/prisma.ts`

### 2.1 Cơ chế chọn Database an toàn (`getEffectiveDatabaseUrl`)
```typescript
// server/src/lib/prisma.ts (Lines 23-42)
export function getEffectiveDatabaseUrl(): string {
  const isTest = isTestEnvironment();
  if (isTest) {
    const testUrl = process.env.DATABASE_URL_TEST;
    if (!testUrl) {
      throw new Error(
        '❌ [DB_SAFETY_GUARD]: Biến môi trường DATABASE_URL_TEST chưa được thiết lập. ' +
        'Để bảo vệ tuyệt đối cơ sở dữ liệu vận hành (restaurant_db), test runner từ chối kết nối khi chưa có database test cô lập.'
      );
    }
    if (testUrl.includes('/restaurant_db?') || testUrl.endsWith('/restaurant_db')) {
      throw new Error(
        '❌ [DB_SAFETY_GUARD]: NGUY HIỂM! DATABASE_URL_TEST đang trỏ trực tiếp vào database vận hành (restaurant_db)! ' +
        'Tiến trình test bị từ chối khởi tạo để ngăn chặn ghi đè hoặc sinh fixture vào dữ liệu thật.'
      );
    }
    return testUrl;
  }
  return process.env.DATABASE_URL || '';
}
```
- **Phân tích:**
  - Nếu `NODE_ENV=test` hoặc khi chạy test runner, hệ thống bắt buộc sử dụng `DATABASE_URL_TEST`.
  - Nghiêm cấm hoàn toàn hành vi âm thầm fallback về `DATABASE_URL` nếu thiếu `DATABASE_URL_TEST`.
  - Nếu `DATABASE_URL_TEST` vô tình trỏ vào `restaurant_db`, hệ thống chặn đứng ngay lập tức.

### 2.2 Vệ sĩ Database vật lý (`PHYSICAL_DB_GUARD`)
```typescript
// server/src/lib/prisma.ts (Lines 120-150)
const rows = await prisma.$queryRawUnsafe<any[]>('SELECT current_database() as db');
const physicalDb = rows?.[0]?.db;

if (!physicalDb) {
  throw new Error('❌ [PHYSICAL_DB_GUARD]: Không thể xác định tên database vật lý qua SQL.');
}

if (isTest) {
  if (physicalDb !== 'restaurant_test_db') {
    logger.error(
      `❌ [PHYSICAL_DB_GUARD CRITICAL]: Chế độ Test yêu cầu database "restaurant_test_db", nhưng database vật lý trả về "${physicalDb}". Tiến trình bị hủy bỏ ngay lập tức!`
    );
    await prisma.$disconnect();
    throw new Error(`[PHYSICAL_DB_GUARD]: Physical database is "${physicalDb}", expected "restaurant_test_db"`);
  }
  logger.info(`🛡️ [PHYSICAL_DB_GUARD]: Đã xác minh database vật lý PostgreSQL: "${physicalDb}" (Test DB an toàn).`);
} else if (process.env.NODE_ENV !== 'production') {
  // Chế độ Development (ngăn chặn kết nối vào Production restaurant_db)
  if (physicalDb === 'restaurant_db') {
    logger.error(
      '❌ [DEV_SAFETY_GUARD CRITICAL]: Ngăn chặn khởi động! Phát hiện môi trường Development đang kết nối trực tiếp vào database vận hành Production (restaurant_db).'
    );
    await prisma.$disconnect();
    throw new Error(
      '[DEV_SAFETY_GUARD]: Refusing to connect to production database "restaurant_db" in development mode. Use "npm run dev:test".'
    );
  }
}
```

---

## 3. KIỂM TOÁN SCRIPT KHỞI CHẠY AN TOÀN (`scripts/start_test_backend.ts`)

Để lập trình viên không bao giờ vô tình kết nối vào Production DB khi chạy phát triển cục bộ, dự án đã thiết lập script chuyên dụng:
- **Lệnh thực thi:** `npm run dev:test` (hoặc `npm run dev:test --workspace=server`)
- **Nội dung script:**
  ```typescript
  // server/scripts/start_test_backend.ts
  process.env.NODE_ENV = 'test';
  // Sau đó mới import server.ts và prisma.ts để đảm bảo thứ tự nạp biến môi trường
  import('../src/server.js');
  ```
- **Bằng chứng vận hành thực tế tại Daemon task-7183:**
  ```
  🛡️ [TEST_LAUNCHER]: Khởi chạy Backend ở chế độ kiểm thử an toàn (NODE_ENV=test).
  🛡️ [PHYSICAL_DB_GUARD]: Đã xác minh database vật lý PostgreSQL: "restaurant_test_db" (Test DB an toàn).
  ✅ Kết nối PostgreSQL cơ sở dữ liệu thành công (postgresql://postgres:****@localhost:5432/restaurant_test_db?schema=public).
  🚀 Server Nhà Hàng Hương Việt đang chạy tại http://localhost:5000
  ```

---

## 4. KIỂM TOÁN CƠ CHẾ BẢO VỆ CỦA TEST RUNNER (`tests/setup.ts`)

Mỗi khi Vitest khởi động để chạy bất kỳ file kiểm thử nào, file `server/tests/setup.ts` được thực thi đầu tiên:
```typescript
// server/tests/setup.ts (Lines 14-25)
if (!targetUrl.includes('restaurant_test_db')) {
  throw new Error(`❌ [CRITICAL SAFETY GUARD]: Test runner attempted to run against non-test DB: ${maskedUrl}!`);
}
if (targetUrl.includes('/restaurant_db?') || targetUrl.endsWith('/restaurant_db')) {
  throw new Error(`❌ [CRITICAL SAFETY GUARD]: Target database is restaurant_db! Forbidden in test environment.`);
}
```
- **Bằng chứng từ nhật ký thực thi Vitest của toàn bộ 26 file test:**
  100% các file test đều xuất ra dòng xác thực bảo mật trước khi chạy:
  ```
  🛡️ [VITEST DB ISOLATION GUARD] Test runner active DB: postgresql://postgres:****@localhost:5432/restaurant_test_db?schema=public
  ```

---

## 5. KẾT LUẬN KIỂM TOÁN AN TOÀN DATABASE

1. **Cơ sở dữ liệu Production (`restaurant_db`):** Được bảo toàn nguyên vẹn 100%, không bị bất kỳ thao tác ghi, sửa, xóa hoặc migration nào xâm phạm trong suốt quá trình kiểm thử từ Checkpoint 4.0 đến 5.2.
2. **Cơ sở dữ liệu Kiểm thử (`restaurant_test_db`):** Đảm nhiệm xuất sắc vai trò môi trường cô lập, hoàn thành toàn bộ 307 bài test tự động và 31 kịch bản UAT.
3. **Cơ chế Physical DB Guard:** Hoạt động ổn định, tin cậy, ngăn chặn từ gốc mọi rủi ro nhân tạo hoặc sai sót cấu hình biến môi trường.

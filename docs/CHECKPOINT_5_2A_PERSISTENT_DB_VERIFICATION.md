# CHECKPOINT 5.2A — BÁO CÁO THẨM TRA CƠ CHẾ PERSISTENT DATABASE ENFORCEMENT
## HỆ THỐNG QUẢN LÝ NHÀ HÀNG & ĐẶT BÀN TRỰC TUYẾN HƯƠNG VIỆT RMS

**Dự án:** Hương Việt RMS  
**Giai đoạn:** Checkpoint 5.2A — Final Technical Evidence Clarification & Audit Closure  
**Chế độ:** READ-ONLY FORENSIC VERIFICATION  
**Thời điểm thực hiện:** 30/11/2026  

---

## 1. PHẠM VI KIỂM TOÁN VÀ CÁC ĐIỂM KIỂM TRA MÃ NGUỒN

Kiểm toán đã rà soát toàn bộ các file khởi tạo Prisma và xử lý ngoại lệ:
1. `server/src/lib/prisma.ts` (Khởi tạo PrismaClient, `getEffectiveDatabaseUrl`, `isPersistentDatabaseRequired`, `checkDatabaseConnection`, `PHYSICAL_DB_GUARD`).
2. `server/scripts/start_test_backend.ts` (Test Backend Launcher).
3. `server/package.json` và `package.json` (Scripts khởi chạy `dev`, `dev:test`, `test`).
4. `server/tests/setup.ts` và `server/vitest.config.ts` (Cấu hình runner Vitest).
5. Các tầng dịch vụ có cơ chế fallback: `server/src/modules/orders/order.service.ts`, `server/src/modules/invoices/invoice.service.ts`, `server/src/modules/inventory/stocktake.service.ts`.

---

## 2. KẾT QUẢ ĐỐI SOÁT CHI TIẾT 6 CÂU HỎI XÁC MINH

### 2.1. Test launcher có đặt `REQUIRE_PERSISTENT_DB=true` không?
- **KẾT QUẢ: KHÔNG (NEGATIVE).**
- **Bằng chứng mã nguồn (`server/scripts/start_test_backend.ts` dòng 25-29):**
  ```typescript
  // Thiết lập NODE_ENV=test và gán DATABASE_URL trước khi import server.ts
  process.env.NODE_ENV = 'test';
  process.env.DATABASE_URL = testUrl;

  console.log('🛡️ [TEST_LAUNCHER]: Khởi chạy Backend ở chế độ kiểm thử an toàn (NODE_ENV=test).');
  ```
- Tiến trình `start_test_backend.ts` chỉ thiết lập `process.env.NODE_ENV = 'test'` và `process.env.DATABASE_URL = testUrl`.
- Biến `REQUIRE_PERSISTENT_DB` **không được gán giá trị** trong `start_test_backend.ts`, cũng không xuất hiện trong file `.env` hay `server/.env`.

### 2.2. Biến này có được đặt trước khi import Prisma client không?
- **KẾT QUẢ: KHÔNG ĐƯỢC ĐẶT (NOT SET).**
- Vì biến này không được khai báo trong test launcher, giá trị của `process.env.REQUIRE_PERSISTENT_DB` tại thời điểm nạp Prisma client là `undefined`.

### 2.3. Có tiến trình nào ghi đè biến môi trường sau khi khởi chạy không?
- **KẾT QUẢ: KHÔNG PHÁT HIỆN GHI ĐÈ BẤT THƯỜNG (NO TAMPERING).**
- Ngoại trừ dòng 57 trong `server/src/lib/prisma.ts`:
  ```typescript
  const effectiveUrl = getEffectiveDatabaseUrl();
  if (isTestEnvironment() && effectiveUrl) {
    process.env.DATABASE_URL = effectiveUrl;
  }
  ```
  Nhằm mục đích ép biến `DATABASE_URL` trỏ đồng nhất vào `DATABASE_URL_TEST` (`restaurant_test_db`), không có bất kỳ dòng mã nào thay đổi `REQUIRE_PERSISTENT_DB` trong suốt vòng đời tiến trình.

### 2.4. Test DB mất kết nối có tự fallback sang RAM không?
- **KẾT QUẢ: PHÂN HÓA GIỮA THỜI ĐIỂM KHỞI ĐỘNG VÀ THỜI ĐIỂM RUNTIME.**
  1. **Tại thời điểm khởi động (Startup):** **KHÔNG FALLBACK (BLOCKED).**
     - Tại `server/src/lib/prisma.ts` (dòng 107-113):
       ```typescript
       if (!online) {
         if (isPersistentDatabaseRequired() || isTest) {
           logger.error('❌ KHỞI ĐỘNG THẤT BẠI: Cơ sở dữ liệu PostgreSQL không khả dụng. Không thể tiếp tục trong môi trường Production/Test.');
           throw new Error('Database connection failed: PostgreSQL unreachable');
         }
       ...
       ```
     - Vì có điều kiện `|| isTest`, nếu PostgreSQL offline tại thời điểm start, tiến trình test sẽ dừng ngay lập tức (throw error), không fallback sang RAM.
  2. **Tại thời điểm đang chạy (Runtime Queries):** **CÓ NGUY CƠ FALLBACK (FALLBACK PERMITTED).**
     - Tại `server/src/modules/orders/order.service.ts` (dòng 546-553) và `server/src/modules/invoices/invoice.service.ts` (dòng 403-408):
       ```typescript
       if (isPersistentDatabaseRequired()) {
         logger.error('Lỗi cập nhật món ăn trên cơ sở dữ liệu bền vững: ' + err.message);
         throw new Error('Chế độ bảo đảm dữ liệu bền vững (Production)...');
       }
       logger.warn('Prisma update order item fallback: ' + err.message);
       // Rơi xuống khối In-memory fallback
       ```
     - Hàm `isPersistentDatabaseRequired()` chỉ kiểm tra:
       ```typescript
       return process.env.REQUIRE_PERSISTENT_DB === 'true' || process.env.NODE_ENV === 'production';
       ```
     - Do trong môi trường Test `NODE_ENV === 'test'` và `REQUIRE_PERSISTENT_DB` chưa gán, `isPersistentDatabaseRequired()` trả về `false`.
     - Nếu một truy vấn Prisma gặp lỗi kỹ thuật trong lúc chạy test (ví dụ: `Record to lock not found in database` như đã ghi nhận trong `tests/billing.test.ts`), hàm này chỉ ghi log `warn` và tiếp tục chạy xuống khối `inMemoryDB`.

### 2.5. Production DB mất kết nối có tự fallback sang RAM không?
- **KẾT QUẢ: TUYỆT ĐỐI KHÔNG (100% BLOCKED).**
- Trong môi trường Production, `process.env.NODE_ENV === 'production'` $\rightarrow$ `isPersistentDatabaseRequired()` luôn trả về `true`.
- Cả hai thời điểm khởi động và thời điểm runtime đều ném lỗi `throw new Error(...)` dừng giao dịch, chặn đứng hoàn toàn việc fallback sang bộ nhớ RAM.

### 2.6. Có đường ghi nào không đi qua Persistent DB enforcement không?
- **KẾT QUẢ: CÓ SỰ PHÂN HÓA THEO MODULE.**
  - **Nhóm Module Hiện Đại (100% Persistent, Zero Fallback):**
    - `StocktakeService` (`server/src/modules/inventory/stocktake.service.ts`): Toàn bộ các thao tác tạo phiếu, kiểm đếm, duyệt và chốt sổ đều chạy trực tiếp trên `prisma.$transaction`. Hoàn toàn không có khối mã in-memory fallback.
    - `PurchaseOrderService` (`server/src/modules/inventory/purchase-order.service.ts`): 100% chạy trên Prisma và Advisory Lock.
    - `BranchInventoryService` (`server/src/modules/inventory/branch-inventory.service.ts`): 100% chạy trên PostgreSQL.
  - **Nhóm Module Di Sản (Chứa In-Memory Fallback):**
    - `OrderService` (`server/src/modules/orders/order.service.ts`): `createOrder`, `updateOrderItemStatus`, `getKitchenActiveItems` có khối `catch` chuyển sang `inMemoryDB`.
    - `InvoiceService` (`server/src/modules/invoices/invoice.service.ts`): `processPayment`, `createInvoice` có khối fallback sang `inMemoryDB.invoices`.

---

## 3. BẢNG TỔNG HỢP PERSISTENT DB ENFORCEMENT THEO MÔI TRƯỜNG

| Môi trường (Environment) | `NODE_ENV` | `REQUIRE_PERSISTENT_DB` thực tế | Chặn Fallback khi Startup | Chặn Fallback khi Runtime | Kết luận an toàn dữ liệu |
| :--- | :---: | :---: | :---: | :---: | :--- |
| **Production** | `'production'` | Mặc định kích hoạt qua `NODE_ENV` | **CHẶN HOÀN TOÀN (100%)** | **CHẶN HOÀN TOÀN (100%)** | **AN TOÀN BỀN VỮNG** (Không thể rò rỉ dữ liệu sang RAM) |
| **Test** | `'test'` | Không được đặt (`undefined`) | **CHẶN THÀNH CÔNG** (qua `isTest`) | **CHƯA CHẶN HOÀN TOÀN** (Có fallback nếu DB query lỗi) | **CẦN LƯU Ý** (Cần gán `REQUIRE_PERSISTENT_DB=true` để đồng bộ) |
| **Development** | `'development'` | Không được đặt (`undefined`) | **CHO PHÉP FALLBACK** | **CHO PHÉP FALLBACK** | **CHẾ ĐỘ MOCK** (Phục vụ lập trình khi chưa có Docker DB) |

---

## 4. KẾT LUẬN VÀ KIẾN NGHỊ KỸ THUẬT

1. **Khẳng định tính trung thực:** Báo cáo Checkpoint 5.2 tuyên bố "loại bỏ hoàn toàn fallback" là **chính xác 100% đối với môi trường Production**, nhưng **chưa bao quát hết môi trường Test** do thiếu biến `REQUIRE_PERSISTENT_DB=true` trong script test launcher.
2. **Khuyến nghị chuẩn hóa (Pre-Cutover):** Trước khi diễn tập Cutover, cần bổ sung `process.env.REQUIRE_PERSISTENT_DB = 'true'` vào `server/scripts/start_test_backend.ts` và `server/tests/setup.ts` để đồng nhất 100% hành vi chặn fallback giữa Test và Production.

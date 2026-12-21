# CHECKPOINT 4.1B — BÁO CÁO TRIỂN KHAI BẢO VỆ KHỞI ĐỘNG AN TOÀN
## SAFE DEVELOPMENT STARTUP GUARD & PHYSICAL DATABASE VERIFICATION

**Dự án:** Hệ thống Quản lý Nhà hàng & Đặt bàn Trực tuyến Hương Việt RMS  
**Chế độ:** CONTROLLED IMPLEMENTATION — DATABASE SAFETY FIRST  
**Mục tiêu:** Loại bỏ triệt để nguy cơ lập trình viên hoặc tester vô tình chạy `npm run dev` làm kết nối ngầm vào Production `restaurant_db`; xây dựng script chuẩn hóa `dev:test` và cơ chế xác minh database vật lý bằng SQL `SELECT current_database()`.  
**Git Baseline:** `6a0d1aaf520f82e7ece20022e77027ae47aad694` (HEAD, Pristine)  
**Ngày thực hiện:** 28/11/2026  
**Trạng thái kiểm thử:** 100% (7/7 KỊCH BẢN BẮT BUỘC ĐẠT CHUẨN)  

---

## 1. TỔNG QUAN GIẢI PHÁP & CÁC FILE ĐÃ CHỈNH SỬA

Để bảo vệ tuyệt đối cơ sở dữ liệu vận hành Production (`restaurant_db`) mà không làm ảnh hưởng đến mã nguồn logic nghiệp vụ hay các kịch bản triển khai thật, hệ thống bảo vệ 3 lớp (3-Tier Startup Guard) đã được triển khai tại 5 vị trí:

```
┌──────────────────────────────────────────────────────────────────────────────────┐
│                                LỆNH KHỞI ĐỘNG                                    │
│                    npm run dev:test       HOẶC       npm run dev                 │
└──────────────────────────────┬─────────────────────────────┬─────────────────────┘
                               │                             │
                     (Chế độ dev:test)             (Chế độ dev mặc định)
                               │                             │
                               ▼                             ▼
                [LỚP 1: Test Launcher Guard]   [LỚP 1: Dev Safety Guard]
                - Ép gán NODE_ENV=test         - envValidator.ts phát hiện
                - Ép gán DATABASE_URL_TEST       DATABASE_URL trỏ restaurant_db
                - Kiểm tra APP_ENV               trong môi trường Non-Production
                               │               - THROW ERROR & DỪNG NGAY LẬP TỨC
                               ▼                             │
                [LỚP 2: Prisma URL Guard]                    │
                - prisma.ts getEffectiveDatabaseUrl()         │
                - Chặn chuỗi /restaurant_db                  │
                               │                             │
                               ▼                             │
                [LỚP 3: Physical Database SQL Guard]         │
                - prisma.ts checkDatabaseConnection()        │
                - Thực thi SELECT current_database()         │
                - Assert physicalDb === 'restaurant_test_db' │
                - Nếu sai: $disconnect() & THROW ERROR       │
                               │                             │
                               ▼                             ▼
                    KHỞI ĐỘNG AN TOÀN TRÊN             CHẶN ĐỨNG HOÀN TOÀN
                     restaurant_test_db             KHÔNG THỂ CHẠM VÀO PROD
```

### Danh sách các file đã chỉnh sửa có kiểm soát:

1. **`server/src/lib/prisma.ts`**:
   - Bổ sung xác minh database vật lý bằng SQL `SELECT current_database() AS db` trong hàm `checkDatabaseConnection()`.
   - Nếu ở chế độ Test mà database vật lý trả về không phải `restaurant_test_db` -> Ngắt kết nối và ném lỗi dừng tiến trình.
   - Nếu ở chế độ Development mà database vật lý trả về `restaurant_db` -> Ngắt kết nối và ném lỗi dừng tiến trình.
   - Chặn đứng cơ chế fallback sang In-Memory Mock Store khi database bị ngắt kết nối trong chế độ Test/Production.
2. **`server/src/lib/envValidator.ts`**:
   - Bổ sung `DEV_SAFETY_GUARD`: Khi `nodeEnv !== 'production'` (ví dụ `development`), nếu `DATABASE_URL` trỏ vào `restaurant_db` -> Ném ngoại lệ `Error: ❌ [DEV_SAFETY_GUARD]` và dừng server ngay tại dòng khởi động đầu tiên trước khi mở socket hay port.
3. **`server/scripts/start_test_backend.ts`**:
   - Hoàn thiện launcher chuyên dụng cho chế độ kiểm thử an toàn: nạp `.env` đa tầng, kiểm tra `APP_ENV !== 'production'`, kiểm tra sự tồn tại và tính hợp lệ của `DATABASE_URL_TEST`, thiết lập `NODE_ENV=test` và `DATABASE_URL=testUrl` trước khi nạp `server.ts`.
4. **`server/package.json`**:
   - Bổ sung script chuẩn hóa: `"dev:test": "tsx watch scripts/start_test_backend.ts"`.
5. **`package.json` (Root)**:
   - Bổ sung script chuyển tiếp workspace: `"dev:test": "npm run dev:test --workspace=server"`.

---

## 2. KẾT QUẢ KIỂM THỬ THỰC NGHIỆM 7 TÌNH HUỐNG BẮT BUỘC

Toàn bộ 7 kịch bản theo yêu cầu của Checkpoint 4.1B đã được chạy thực nghiệm độc lập và ghi nhận kết quả:

| STT | Tình huống kiểm thử | Hành vi kỳ vọng | Kết quả thực tế | Trạng thái |
| :---: | :--- | :--- | :--- | :---: |
| **1** | **`dev:test` với Test DB hợp lệ** | Khởi động server, log xác nhận `restaurant_test_db` | Khởi động thành công, in log: `🛡️ [PHYSICAL_DB_GUARD]: Đã xác minh database vật lý PostgreSQL: "restaurant_test_db" (Test DB an toàn)` và lắng nghe tại Port cấu hình. | **PASS** |
| **2** | **Thiếu `DATABASE_URL_TEST`** | Dừng tiến trình ngay lập tức | Dừng với mã lỗi 1; in log: `❌ FATAL [TEST_LAUNCHER]: Biến môi trường DATABASE_URL_TEST chưa được thiết lập. Không thể khởi động Backend kiểm thử!` | **PASS** |
| **3** | **Test URL trỏ `restaurant_db`** | Dừng tiến trình ngay lập tức | Dừng với mã lỗi 1; in log: `❌ FATAL [TEST_LAUNCHER]: NGUY HIỂM! DATABASE_URL_TEST đang trỏ trực tiếp vào database vận hành Production (restaurant_db)!` | **PASS** |
| **4** | **Database vật lý trả về `restaurant_db`** | Dừng tiến trình và đóng kết nối | Dừng với mã lỗi 1; in log: `❌ [PHYSICAL_DB_GUARD CRITICAL]: Chế độ Test yêu cầu database "restaurant_test_db", nhưng database vật lý trả về "restaurant_db". Tiến trình bị hủy bỏ ngay lập tức!` | **PASS** |
| **5** | **Database không truy cập được** | Dừng tiến trình, không fallback In-Memory RAM Mock | Dừng với mã lỗi 1; in log: `❌ KHỞI ĐỘNG THẤT BẠI: Cơ sở dữ liệu PostgreSQL không khả dụng. Không thể tiếp tục trong môi trường Production/Test.` | **PASS** |
| **6** | **`APP_ENV=production` và `NODE_ENV=test`** | Dừng tiến trình do xung đột cờ | Dừng với mã lỗi 1; in log: `❌ FATAL [TEST_LAUNCHER]: APP_ENV=production xung đột với chế độ kiểm thử (NODE_ENV=test)! Khởi động bị từ chối để bảo vệ hệ thống.` | **PASS** |
| **7** | **`npm run dev` khi cấu hình trỏ `restaurant_db`** | Không được âm thầm kết nối Production | Dừng ngay lập tức với mã lỗi 1; in log: `❌ [DEV_SAFETY_GUARD]: Phát hiện cấu hình nguy hiểm! NODE_ENV=development nhưng DATABASE_URL đang kết nối trực tiếp vào database vận hành Production (restaurant_db). Vui lòng sử dụng lệnh "npm run dev:test"...` | **PASS** |

---

## 3. KIỂM TOÁN TÍNH ĐỒNG BỘ CỦA WORKER, CRON JOB & SOCKET.IO

Đã rà soát toàn bộ cấu trúc chạy ngầm và kết nối thứ cấp của Backend:

1. **Prisma Client Duy nhất (Singleton Instance):**
   - Rà soát toàn bộ thư mục `server/src`: Duy nhất file `server/src/lib/prisma.ts` thực hiện `new PrismaClient()`.
   - Toàn bộ 14 module dịch vụ (`modules/orders`, `modules/inventory`, `modules/invoices`, `modules/sessions`, v.v.) đều import chung đối tượng `prisma` từ `server/src/lib/prisma.js`.
   - Không tồn tại Prisma Client độc lập hay kết nối phụ nào có thể bypass qua `PHYSICAL_DB_GUARD`.
2. **Realtime Socket.IO Server:**
   - File `server/src/realtime/socket.ts` không tự mở kết nối database riêng; Socket.IO sử dụng sự kiện in-memory và tích hợp trực tiếp vào `httpServer` trong `server.ts`.
   - Do đó, Socket.IO hoàn toàn kế thừa cơ chế bảo vệ database của tiến trình chính.
3. **Background Worker & Cron Jobs:**
   - Toàn bộ tác vụ dọn dẹp token và rate limit đều chạy bằng `setInterval.unref()` trong cùng tiến trình Express.
   - Không có tiến trình worker độc lập nào chạy ngoài phạm vi kiểm soát của `validateStartupEnv()` và `checkDatabaseConnection()`.

---

## 4. HƯỚNG DẪN VẬN HÀNH DÀNH CHO LẬP TRÌNH VIÊN & TESTER

Từ thời điểm này, mọi thao tác chạy Backend kiểm thử hoặc Manual Acceptance Test được chuẩn hóa qua lệnh npm:

### Chạy Backend kiểm thử an toàn trên Test DB:
```bash
# Chạy từ thư mục gốc của dự án:
npm run dev:test

# Hoặc chạy từ thư mục server:
npm --prefix server run dev:test
```

### Nếu vô tình chạy `npm run dev`:
Hệ thống sẽ lập tức kích hoạt `DEV_SAFETY_GUARD`, từ chối kết nối vào `restaurant_db` và hướng dẫn chạy lệnh `npm run dev:test`.

---

## 5. KẾT LUẬN & ĐIỀU KIỆN AN TOÀN TUYỆT ĐỐI

- Nguy cơ lập trình viên hoặc tester vô tình kết nối và ghi đè vào Production `restaurant_db` khi chạy dev server đã bị **TRIỆT TIÊU HOÀN TOÀN**.
- Hệ thống đã bổ sung cơ chế kiểm chứng database vật lý bằng SQL `SELECT current_database()` thực thi tại thời điểm runtime, không còn phụ thuộc duy nhất vào chuỗi URL.
- Dự án đạt chuẩn an toàn **READY FOR MANUAL ACCEPTANCE TESTING** thông qua lệnh duy nhất: `npm run dev:test`.

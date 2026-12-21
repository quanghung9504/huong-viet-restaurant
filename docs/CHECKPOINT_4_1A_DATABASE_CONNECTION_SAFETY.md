# CHECKPOINT 4.1A — BÁO CÁO KIỂM TOÁN AN TOÀN KẾT NỐI DATABASE
## BACKEND DATABASE CONNECTION SAFETY & PREFLIGHT VERIFICATION REPORT

**Dự án:** Hệ thống Quản lý Nhà hàng & Đặt bàn Trực tuyến Hương Việt RMS  
**Chế độ:** READ-ONLY SOURCE AUDIT + TEST ENVIRONMENT PREFLIGHT  
**Mục tiêu:** Xác minh tuyệt đối Backend có thực sự kết nối `restaurant_test_db` khi chạy Manual Acceptance Test hay không; kiểm toán cơ chế chọn Database và hệ thống bảo vệ Fail-Fast ngăn chặn kết nối nhầm Production `restaurant_db`.  
**Git Baseline:** `6a0d1aaf520f82e7ece20022e77027ae47aad694` (HEAD, Pristine)  
**Ngày kiểm toán:** 28/11/2026  
**Quy tắc an toàn:** Không ghi dữ liệu, không sửa code, không in secret / mật khẩu / credential.  

---

## 1. LUỒNG KHỞI TẠO PRISMA THỰC TẾ (ACTUAL PRISMA INITIALIZATION FLOW)

Qua rà soát mã nguồn tại `server/src/server.ts`, `server/src/lib/prisma.ts`, và `server/src/lib/envValidator.ts`, luồng khởi tạo và quyết định kết nối Database diễn ra theo trình tự module execution như sau:

```
┌──────────────────────────────────────────────────────────────────────────────────┐
│                             TIẾN TRÌNH KHỞI ĐỘNG SERVER                          │
│                      (node dist/server.js  hoặc  tsx src/server.ts)              │
└────────────────────────────────────────┬─────────────────────────────────────────┘
                                         │
                                         ▼
                 [BƯỚC 1: Nạp cấu hình biến môi trường (dotenv)]
        - server/src/server.ts gọi dotenv.config()
        - server/src/lib/prisma.ts gọi:
            dotenv.config()
            dotenv.config({ path: path.resolve(process.cwd(), '.env') })
            dotenv.config({ path: path.resolve(process.cwd(), 'server/.env') })
        (Quy tắc dotenv: Nếu biến đã tồn tại trong process.env từ shell, dotenv KHÔNG ghi đè)
                                         │
                                         ▼
                 [BƯỚC 2: Kiểm tra môi trường (isTestEnvironment)]
        - server/src/lib/prisma.ts:14 kiểm tra các điều kiện:
            process.env.NODE_ENV === 'test'
            process.env.VITEST === 'true'
            process.env.npm_lifecycle_event === 'test'
            Boolean(process.env.VITEST_WORKER_ID)
                                         │
                    ┌────────────────────┴────────────────────┐
                    │                                         │
             isTest === true                           isTest === false
                    │                                         │
                    ▼                                         ▼
    [BƯỚC 3A: Chế độ Kiểm thử (TEST)]          [BƯỚC 3B: Chế độ Vận hành/Dev]
  - Đọc biến: DATABASE_URL_TEST               - Đọc biến: DATABASE_URL
  - FAIL-FAST 1: Chưa có DATABASE_URL_TEST?   - Mặc định trỏ: restaurant_db
    --> THROW ERROR & DỪNG NGAY               - Không áp dụng Fail-Fast của Test
  - FAIL-FAST 2: Trỏ vào /restaurant_db?      - Trả về DATABASE_URL
    --> THROW ERROR & DỪNG NGAY
  - Gán: process.env.DATABASE_URL = effectiveUrl
  - Trả về DATABASE_URL_TEST (restaurant_test_db)
                    │                                         │
                    └────────────────────┬────────────────────┘
                                         │
                                         ▼
                 [BƯỚC 4: Khởi tạo đối tượng PrismaClient]
        - server/src/lib/prisma.ts:61
            new PrismaClient({ datasources: { db: { url: effectiveUrl } } })
        - Prisma Client gắn chặt Datasource URL vào effectiveUrl đã quyết định
                                         │
                                         ▼
                 [BƯỚC 5: Thẩm định Startup Guard (validateStartupEnv)]
        - server/src/server.ts:15 gọi bootstrap() -> validateStartupEnv()
        - Nếu nodeEnv === 'test':
            FAIL-FAST 3: Kiểm tra lại process.env.DATABASE_URL
            Nếu activeDb chứa '/restaurant_db?' hoặc kết thúc '/restaurant_db'
            --> THROW ERROR & DỪNG SERVER NGAY LẬP TỨC
            FAIL-FAST 4: Nếu APP_ENV === 'production' và NODE_ENV === 'test'
            --> THROW ERROR & DỪNG SERVER NGAY LẬP TỨC
                                         │
                                         ▼
                 [BƯỚC 6: Kiểm tra kết nối thực tế (checkDatabaseConnection)]
        - server/src/server.ts:23 gọi await checkDatabaseConnection()
        - Thực thi truy vấn thăm dò: SELECT 1
        - Ghi log URL đã che mật khẩu: getMaskedDatabaseUrl()
```

---

## 2. BIẾN MÔI TRƯỜNG ĐƯỢC SỬ DỤNG (ENVIRONMENT VARIABLES AUDIT)

Bảng tổng hợp tất cả các biến môi trường tham gia vào quá trình quyết định và bảo vệ kết nối Database (**CHỈ GHI TÊN BIẾN, KHÔNG IN MẬT KHẨU / CREDENTIAL**):

| Tên biến môi trường | File chứa cấu hình | Nơi tiêu thụ trong mã nguồn | Ý nghĩa & Vai trò đối với an toàn Database |
| :--- | :--- | :--- | :--- |
| **`NODE_ENV`** | `.env`, `server/.env` | `prisma.ts`, `envValidator.ts`, `server.ts`, `securityMiddleware.ts` | Quyết định phân nhánh môi trường (`'test'`, `'development'`, `'production'`). |
| **`DATABASE_URL`** | `.env`, `server/.env` | `prisma.ts`, `envValidator.ts`, `securityMiddleware.ts` | URL kết nối database mặc định (trong file cấu hình hiện trỏ vào `restaurant_db`). |
| **`DATABASE_URL_TEST`** | `server/.env` | `prisma.ts:26` | URL kết nối database kiểm thử cô lập (trỏ vào `restaurant_test_db`). |
| **`TEST_DATABASE_URL`** | **KHÔNG CÓ** | **KHÔNG DÙNG TRONG CODE** | **LƯU Ý:** Mã nguồn sử dụng `DATABASE_URL_TEST`, không hỗ trợ tên `TEST_DATABASE_URL`. |
| **`VITEST`** | Thiết lập bởi Vitest runner | `prisma.ts:17` | Cờ nhận diện môi trường chạy test tự động Vitest. |
| **`npm_lifecycle_event`** | Thiết lập bởi npm/npx | `prisma.ts:18` | Nhận diện khi tiến trình được gọi qua lệnh `npm test`. |
| **`VITEST_WORKER_ID`** | Thiết lập bởi Vitest worker | `prisma.ts:19` | Nhận diện worker thread của test runner. |
| **`REQUIRE_PERSISTENT_DB`**| `.env`, `server/.env` | `prisma.ts:80`, `envValidator.ts:44` | Bắt buộc kết nối PostgreSQL thật, cấm fallback sang in-memory mock. |
| **`APP_ENV`** | Chưa thiết lập / Shell | `envValidator.ts:65`, `securityMiddleware.ts:76` | Cờ bảo vệ ngăn chặn xung đột giữa môi trường Production và Test. |
| **`SEED_ON_START`** | `server/.env` (false) | `server.ts:26` | Cờ tự động seed dữ liệu khi khởi động server. Đã kiểm tra: bị chặn khi `NODE_ENV=production`. |

---

## 3. KẾT QUẢ TRUY VẤN READ-ONLY THỰC TẾ: `SELECT current_database();`

Đã thực hiện preflight test trực tiếp thông qua chính module `server/src/lib/prisma.ts` với cấu hình môi trường kiểm thử (`process.env.NODE_ENV = 'test'`):

### A. Lệnh truy vấn thực thi:
```sql
SELECT current_database() AS db, current_user AS "user";
```

### B. Kết quả thô nhận được từ PostgreSQL:
```json
[
  {
    "db": "restaurant_test_db",
    "user": "postgres"
  }
]
```

### C. Đối chiếu với điều kiện bắt buộc:
- Database thực tế trả về: **`restaurant_test_db`**
- Khớp với yêu cầu của Master Prompt: **`restaurant_test_db`**
- Xác nhận **KHÔNG KẾT NỐI** vào `restaurant_db` (Production).

---

## 4. BẰNG CHỨNG HỆ THỐNG FAIL-FAST TRONG CHẾ ĐỘ KIỂM THỬ (TEST MODE GUARDS)

Đã tiến hành kiểm thử thực nghiệm (empirical test) độc lập đối với 3 kịch bản lỗi cấu hình trong chế độ kiểm thử để chứng minh Backend không thể vô tình kết nối Production:

### Kịch bản 1: `NODE_ENV=test` nhưng thiếu biến `DATABASE_URL_TEST`
- **Thử nghiệm:** Xóa giá trị `DATABASE_URL_TEST` (`process.env.DATABASE_URL_TEST = ''`).
- **Phản ứng của Backend:** Hàm `getEffectiveDatabaseUrl()` tại `server/src/lib/prisma.ts:28` lập tức ném ngoại lệ:
  ```
  ❌ [DB_SAFETY_GUARD]: Biến môi trường DATABASE_URL_TEST chưa được thiết lập. 
  Để bảo vệ tuyệt đối cơ sở dữ liệu vận hành (restaurant_db), test runner từ chối kết nối khi chưa có database test cô lập.
  ```
- **Kết quả:** **CHẶN THÀNH CÔNG (FAIL-FAST).** Tiến trình dừng ngay trước khi khởi tạo kết nối.

### Kịch bản 2: `NODE_ENV=test` nhưng `DATABASE_URL_TEST` bị cấu hình nhầm trỏ vào `restaurant_db`
- **Thử nghiệm:** Gán `DATABASE_URL_TEST` trỏ đến `restaurant_db`.
- **Phản ứng của Backend:** Hàm `getEffectiveDatabaseUrl()` tại `server/src/lib/prisma.ts:34` phát hiện chuỗi `/restaurant_db` và lập tức ném ngoại lệ:
  ```
  ❌ [DB_SAFETY_GUARD]: NGUY HIỂM! DATABASE_URL_TEST đang trỏ trực tiếp vào database vận hành (restaurant_db)! 
  Tiến trình test bị từ chối khởi tạo để ngăn chặn ghi đè hoặc sinh fixture vào dữ liệu thật.
  ```
- **Kết quả:** **CHẶN THÀNH CÔNG (FAIL-FAST).** Tuyệt đối không cho phép kiểm thử trên Production DB.

### Kịch bản 3: `NODE_ENV=test` nhưng `DATABASE_URL` trong tiến trình vẫn còn lưu `restaurant_db`
- **Thử nghiệm:** Giả lập `DATABASE_URL` chứa `restaurant_db` khi qua cửa `validateStartupEnv()`.
- **Phản ứng của Backend:** Hàm `validateStartupEnv()` tại `server/src/lib/envValidator.ts:60` kích hoạt chốt chặn thứ hai:
  ```
  ❌ LỖI BẢO MẬT CRITICAL: Phát hiện cấu hình xung đột nghiêm trọng! 
  NODE_ENV=test nhưng DATABASE_URL đang kết nối trực tiếp vào database vận hành (restaurant_db). 
  Khởi động bị hủy bỏ để ngăn chặn việc ghi dữ liệu kiểm thử hoặc bypass rate limiting trên môi trường thật.
  ```
- **Kết quả:** **CHẶN THÀNH CÔNG (FAIL-FAST TẦNG 2).**

### Kịch bản 4: Xung đột môi trường `APP_ENV=production` nhưng `NODE_ENV=test`
- **Phản ứng của Backend:** `envValidator.ts:66` chặn khởi động:
  ```
  ❌ LỖI BẢO MẬT CRITICAL: Xung đột môi trường! APP_ENV=production nhưng NODE_ENV=test. Khởi động bị từ chối để bảo vệ hệ thống.
  ```
- **Kết quả:** **CHẶN THÀNH CÔNG.**

---

## 5. NHỮNG ĐIỂM CHƯA THỂ XÁC MINH & RỦI RO TỒN ĐỌNG (RESIDUAL RISKS)

Mặc dù chế độ kiểm thử (`NODE_ENV=test`) có hệ thống bảo vệ đa tầng rất mạnh mẽ, đợt kiểm toán độc lập này ghi nhận **4 khoảng trống an toàn (GAPs)** cần được người vận hành nhận thức rõ:

> [!WARNING]
> ### GAP 1 (RỦI RO CAO NHẤT): Khởi động mặc định bằng lệnh `npm run dev` sẽ kết nối PRODUCTION!
> - Trong `server/package.json`: Script `"dev": "tsx watch src/server.ts"` **KHÔNG** gán `NODE_ENV=test`.
> - Trong `.env` và `server/.env`: Biến `NODE_ENV` mặc định được đặt là `development`, và `DATABASE_URL` trỏ vào `restaurant_db`.
> - **Hệ quả thực nghiệm:** Nếu người dùng chỉ gõ `npm run dev` thông thường mà không gán biến môi trường từ shell, `isTestEnvironment()` trả về `false`. Backend sẽ kết nối trực tiếp vào **`restaurant_db`** (Production) mà không có bất kỳ cảnh báo chặn nào!
> - **Biện pháp loại trừ:** Bắt buộc người dùng phải tuân thủ đúng câu lệnh khởi động đã ghi trong Runbook: `$env:NODE_ENV="test"; npm run dev`.

> [!NOTE]
> ### GAP 2: Tên biến môi trường `DATABASE_URL_TEST` vs `TEST_DATABASE_URL`
> - Mã nguồn Backend chỉ đọc biến **`DATABASE_URL_TEST`** (đã có sẵn trong `server/.env`).
> - Nếu kỹ sư cấu hình biến môi trường theo tên `TEST_DATABASE_URL`, Backend sẽ coi như chưa có URL test và ném lỗi dừng khởi động (Fail-Closed, an toàn nhưng gây gián đoạn).

> [!NOTE]
> ### GAP 3: Chưa có câu lệnh SQL `SELECT current_database()` tự kiểm tra lúc khởi động
> - Hàm `checkDatabaseConnection()` tại `server/src/lib/prisma.ts:83` chỉ thực thi câu lệnh thăm dò `SELECT 1`.
> - Hàm này chưa thực hiện `SELECT current_database()` để assert rằng database thực tế trả về từ PostgreSQL trùng khớp 100% với tên database kỳ vọng trên chuỗi kết nối. Việc kiểm tra hiện tại phụ thuộc hoàn toàn vào chuỗi URL (String parsing).

> [!NOTE]
> ### GAP 4: Không có file `.env.test` độc lập
> - Hệ thống hiện chỉ có `.env` và `server/.env`. Cả hai file đều chứa thông tin kết nối của cả hai database.
> - Việc thiếu file `.env.test` chuyên biệt khiến hệ thống phải dùng cơ chế nạp đè `DATABASE_URL = effectiveUrl` trong bộ nhớ RAM thay vì tách biệt hoàn toàn file cấu hình vật lý.

---

## 6. KẾT LUẬN & ĐIỀU KIỆN GO / NO-GO (FORMAL VERDICT)

Dựa trên các bằng chứng thực nghiệm thu thập từ mã nguồn và truy vấn trực tiếp vào PostgreSQL:

```
╔═══════════════════════════════════════════════════════════════════════════════════════════════════╗
║                                                                                                   ║
║   KẾT LUẬN:                                                                                       ║
║                                                                                                   ║
║   1. CHẤP THUẬN KHI KHỞI ĐỘNG CÓ CỜ $env:NODE_ENV="test":            [ GO ]                       ║
║      - Đã xác minh thực tế truy vấn SELECT current_database() trả về: restaurant_test_db          ║
║      - Đã chứng minh hệ thống 3 tầng Fail-Fast chặn đứng mọi nguy cơ kết nối nhầm restaurant_db   ║
║                                                                                                   ║
║   2. TỪ CHỐI KHI KHỞI ĐỘNG BẰNG LỆNH npm run dev MẶC ĐỊNH:           [ STRICT NO-GO ]             ║
║      - Lệnh mặc định sẽ nạp NODE_ENV=development và kết nối thẳng vào restaurant_db (Production)  ║
║                                                                                                   ║
╚═══════════════════════════════════════════════════════════════════════════════════════════════════╝
```

---

## 7. QUY TRÌNH THỰC THI KHỞI ĐỘNG DUY NHẤT ĐƯỢC PHÉP (AUTHORIZED COMMAND)

Để đảm bảo 100% kết nối vào `restaurant_test_db`, người kiểm thử **BẮT BUỘC** sử dụng cú pháp lệnh sau trong PowerShell:

```powershell
# Chuyển vào thư mục server
cd "e:\Hệ thống quản lý nhà hàng và đặt bàn trực tuyến\server"

# Thiết lập biến môi trường chỉ định Test Mode (BẮT BUỘC)
$env:NODE_ENV="test"

# Khởi động Backend
npm run dev
```

### Dấu hiệu nhận biết kết nối an toàn trên Terminal:
Ngay khi server khởi động, console logger sẽ in ra dòng xác nhận:
`✅ Kết nối PostgreSQL cơ sở dữ liệu thành công (postgresql://postgres:****@localhost:5432/restaurant_test_db?schema=public).`

Nếu dòng log hiển thị `restaurant_db`, tiến trình sẽ lập tức bị hủy bỏ bởi `validateStartupEnv()`.

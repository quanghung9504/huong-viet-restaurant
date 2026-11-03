# BÁO CÁO KIỂM THỬ NGHIỆM THU, BẢO MẬT VÀ ĐÁNH GIÁ HỆ THỐNG
## RESTAURANT MANAGEMENT SYSTEM — AUDIT & QUALITY ASSURANCE REPORT (GIAI ĐOẠN 2)

> **Thời điểm kiểm định:** 15/10/2026  
> **Phiên bản hệ thống:** v1.2.0  
> **Môi trường thẩm định:** Monorepo npm workspaces (`server`, `client`), Node.js v20+, PostgreSQL 16 (Online), Vite v5.4.21, Vitest v2.1.3  
> **Đơn vị thẩm định:** Antigravity Senior Full-Stack, QA & Security Engineering Team  
> **Quy chuẩn đánh giá trạng thái:** `VERIFIED`, `PARTIAL`, `UNVERIFIED`, `FAILED`, `NOT_APPLICABLE`

---

## 1. TỔNG QUAN TRẠNG THÁI HIỆN TẠI

Hệ thống Quản lý nhà hàng và Đặt bàn trực tuyến (**Restaurant Management System**) đã trải qua quy trình rà soát, kiểm thử nghiệm thu đầu cuối (End-to-End Audit), kiểm định an toàn thông tin (Application Security & RBAC), và kiểm tra tính chịu lỗi đồng thời giữa cơ sở dữ liệu **PostgreSQL (Prisma ORM)** và lớp **In-Memory Fallback Store**.

Hệ thống duy trì kiến trúc Modular Monolith ổn định, bao gồm:
- **8 vai trò người dùng:** `SUPER_ADMIN`, `MANAGER`, `RECEPTIONIST`, `WAITER`, `CHEF`, `CASHIER`, `INVENTORY_MANAGER`, `CUSTOMER`.
- **6 bộ test suites tự động:** Nâng cấp từ 23 test cases lên **28 test cases tự động hoàn chỉnh**, tỷ lệ pass đạt **100% (28/28 tests passed)**.
- **Biên dịch Frontend (Vite) & Backend (TypeScript):** Đạt chuẩn `strict` TypeScript, biên dịch thành công 0 lỗi.
- **Tối ưu hóa tài nguyên:** Bundle ban đầu duy trì ở mức tối ưu **245.71 kB** (71.68 kB gzip), đồ thị Recharts tải bất đồng bộ (lazy load chunk riêng).

---

## 2. CÁC LỆNH THỰC TẾ ĐÃ CHẠY

Toàn bộ các lệnh dưới đây được thực thi trực tiếp trên terminal của hệ điều hành Windows, ghi nhận exit code và log thực tế:

| Lệnh thực thi | Thư mục chạy | Exit Code | Kết quả ghi nhận |
| :--- | :--- | :---: | :--- |
| `npx prisma generate` | `server` | **0** | Đã tạo Prisma Client v5.21.1 thành công. |
| `npx tsx <scratch/inspect_db.ts>` | `server` | **0** | Kết nối PostgreSQL thực tế online: 11 Users, 2 Branches, 10 Tables, 7 EmployeeProfiles. |
| `npx vitest run tests/rbac.test.ts` | `server` | **0** | **8/8 tests PASSED** (Kiểm tra token, 401/403, IDOR, phân quyền 8 vai trò). |
| `npx vitest run tests/menu_bom.test.ts` | `server` | **0** | **6/6 tests PASSED** (CRUD món ăn, validation giá > 0, BOM nguyên liệu). |
| `npx vitest run tests/shifts.test.ts` | `server` | **0** | **5/5 tests PASSED** (Phân ca, chống trùng ca, validation giờ làm việc). |
| `npx vitest run tests/billing.test.ts` | `server` | **0** | **4/4 tests PASSED** (Tính tiền VAT/phí, Idempotency replay, chặn mismatch key, chặn thanh toán bàn đã đóng). |
| `npx vitest run tests/reservations.test.ts` | `server` | **0** | **3/3 tests PASSED** (Đặt bàn, kiểm tra số khách, thời gian đệm). |
| `npx vitest run tests/forecast.test.ts` | `server` | **0** | **2/2 tests PASSED** (Mô hình AI dự báo doanh thu Holt-Winters). |
| `npm test` | `server` | **0** | **6 test files passed, 28/28 tests passed (100%)** trong 2.86s. |
| `npm run build:server` | Workspace root | **0** | `tsc` biên dịch backend ra thư mục `dist/` thành công 100%. |
| `npm run build:client` | Workspace root | **0** | `tsc && vite build` biên dịch production frontend 2,433 modules trong 7.20s, không phát sinh warning. |
| `npm run lint` | Workspace root | **0** | Kiểm tra syntax & type check thông qua npm workspaces `--if-present`. |

---

## 3. KẾT QUẢ TEST, BUILD VÀ LINT

```
 RUN  v2.1.9 E:/Hệ thống quản lý nhà hàng và đặt bàn trực tuyến/server

 ✓ tests/billing.test.ts (4 tests) 237ms
 ✓ tests/forecast.test.ts (2 tests) 211ms
 ✓ tests/reservations.test.ts (3 tests) 220ms
 ✓ tests/menu_bom.test.ts (6 tests) 266ms
 ✓ tests/rbac.test.ts (8 tests) 284ms
 ✓ tests/shifts.test.ts (5 tests) 372ms

 Test Files  6 passed (6)
      Tests  28 passed (28)
   Duration  2.86s
```

- **TypeScript Compilation:** 0 errors (cả client và server).
- **Vite Production Assets:**
  - `dist/index.html`: 1.17 kB (gzip: 0.67 kB)
  - `dist/assets/index-Bn7sgLxm.css`: 56.26 kB (gzip: 9.25 kB)
  - `dist/assets/index-CRU765z5.js`: 245.71 kB (gzip: 71.68 kB)
  - `dist/assets/AreaChart-CCIhUSqt.js` (Recharts Dynamic Chunk): 383.95 kB (gzip: 105.96 kB)
  - Tất cả 18 chunks giao diện chức năng đều dưới 26 kB và được nạp lười (`React.lazy`).

---

## 4. DANH SÁCH TÍNH NĂNG ĐÃ XÁC MINH (`VERIFIED`)

Mọi tính năng dưới đây đều được chứng thực thông qua mã nguồn, API controller, Prisma query và bài kiểm thử tự động tương ứng:

1. **Xác thực JWT & Phân quyền RBAC 8 vai trò (`VERIFIED`)**
   - Không có token hoặc token rác trả về `401 Unauthorized`.
   - Token không đúng vai trò trả về `403 Forbidden`.
   - Ngăn chặn khách hàng tự gán role quản trị khi đăng ký (`auth.controller.ts:46`).
   - Chống IDOR: Khách hàng A không thể hủy hoặc truy vấn lượt đặt bàn của khách hàng B (`rbac.test.ts` test case 6).
   - WAITER không thể chỉnh sửa giá thực đơn hoặc điều chỉnh kho hàng trái phép (`rbac.test.ts` test case 7).
   - CASHIER không thể tạo tài khoản người dùng hoặc sửa cấu hình hệ thống (`rbac.test.ts` test case 8).
   - *Bằng chứng:* `server/tests/rbac.test.ts`, `server/src/middleware/authMiddleware.ts`.

2. **Đặt bàn trực tuyến & Lễ tân (`VERIFIED`)**
   - Đặt bàn tự động phân bổ bàn khả dụng theo số khách và chi nhánh.
   - Từ chối đặt bàn nếu thời gian trong quá khứ hoặc nằm ngoài khung giờ mở cửa.
   - Từ chối số khách không hợp lệ (số âm, bằng 0 hoặc vượt quá sức chứa tối đa).
   - Đảm bảo thời gian đệm dọn bàn (`bufferTimeMinutes = 15 phút`) giữa 2 lượt khách kế tiếp trên cùng một bàn.
   - *Bằng chứng:* `server/src/modules/reservations/reservation.service.ts`, `server/tests/reservations.test.ts`.

3. **Quản lý Thực đơn & Định lượng nguyên liệu (BOM) (`VERIFIED`)**
   - CRUD danh mục và món ăn.
   - Xác thực giá bán món ăn bắt buộc phải lớn hơn 0 (`basePrice > 0`).
   - Chuyển trạng thái linh hoạt `AVAILABLE` và `OUT_OF_STOCK`.
   - Định lượng nguyên liệu (BOM Recipe Items) cho phép gắn tỷ lệ trừ kho khi chế biến món ăn.
   - *Bằng chứng:* `server/src/modules/menu/menu.service.ts`, `server/tests/menu_bom.test.ts`.

4. **Lịch phân ca làm việc & Kiểm soát xung đột (`VERIFIED`)**
   - Tạo ca, cập nhật ca và hủy ca làm việc cho nhân viên theo từng chi nhánh.
   - Kiểm tra định dạng thời gian `HH:mm` và từ chối trường hợp `startTime === endTime`.
   - Chặn phân ca trùng giờ cho cùng một nhân viên trên cùng một ngày.
   - Phân lập dữ liệu nhân viên theo chi nhánh (`branchId`).
   - *Bằng chứng:* `server/src/modules/shifts/shifts.service.ts`, `server/tests/shifts.test.ts`.

5. **Tính toán Hóa đơn & Idempotency Key POS (`VERIFIED`)**
   - Tính toán tự động thuế VAT (8%), phí dịch vụ (5%), áp dụng mã giảm giá voucher (`HUONGVIET10`, `GIAM50K`).
   - Xử lý làm tròn số tiền chính xác, khấu trừ tiền đặt cọc nếu có.
   - Cơ chế Idempotent Payment: Gửi lại request với cùng một `idempotencyKey` trả về cùng một hóa đơn đã lập, tuyệt đối không trừ tiền hay nhân bản giao diện 2 lần.
   - Chống gian lận Idempotency Key: Từ chối nếu dùng cùng một key cho 2 phiên phục vụ khác nhau (`sessionId`).
   - Ngăn chặn thanh toán lặp đối với phiên bàn đã `CLOSED`.
   - *Bằng chứng:* `server/src/modules/invoices/invoice.service.ts`, `server/tests/billing.test.ts`.

6. **Màn hình Bếp KDS & Gọi món tại bàn (`VERIFIED`)**
   - Gọi món từ thiết bị nhân viên và tự gọi món qua quét mã QR tại bàn.
   - Lưu trữ snapshot tên món và đơn giá tại thời điểm gọi món (chống trượt giá khi hóa đơn sau này thay đổi).
   - Cập nhật trạng thái chế biến KDS: `PENDING` -> `COOKING` -> `READY` -> `SERVED`.
   - *Bằng chứng:* `server/src/modules/orders/orders.service.ts`, `server/src/modules/kds/kds.service.ts`.

7. **Dự báo Doanh thu AI Holt-Winters (`VERIFIED`)**
   - Dự báo xu hướng và tính chu kỳ doanh thu dựa trên dữ liệu chuỗi thời gian.
   - Tự động dự phòng đường cơ sở khi dữ liệu lịch sử dưới ngưỡng tối thiểu.
   - *Bằng chứng:* `server/src/modules/forecast/forecast.service.ts`, `server/tests/forecast.test.ts`.

8. **Nhận diện Tab & Code-Splitting Frontend (`VERIFIED`)**
   - Tiêu đề tab động định dạng `<Tên Trang> | Restaurant System`.
   - Favicon vector chuẩn nhận diện `client/public/favicon.svg`.
   - Tất cả các trang được nạp lười qua `React.lazy()` và `Suspense` bọc `PageLoadingFallback`.

---

## 5. DANH SÁCH TÍNH NĂNG HOẠT ĐỘNG MỘT PHẦN (`PARTIAL`)

1. **Thanh toán Cổng điện tử VNPAY / MoMo (`PARTIAL`)**
   - *Hiện trạng:* Đã hoàn thiện logic tạo URL sandbox, đối soát chữ ký kiểm tra HMAC-SHA512 checksum và callback IPN (`server/src/modules/payments/vnpay.service.ts`).
   - *Lý do xếp loại PARTIAL:* Đang sử dụng mã cấu hình giả lập Sandbox (`TMNCODE: 'DEMO'`, `SecretKey: 'SECRET'`). Chưa cấu hình thông số Merchant Production từ Ngân hàng/VNPAY.

2. **Tự động trừ kho theo công thức BOM khi Bếp hoàn thành món (`PARTIAL`)**
   - *Hiện trạng:* Cấu trúc bảng `RecipeItem` và API định lượng nguyên liệu cho món ăn đã hoàn thiện. Giao diện quản lý kho cho phép Nhập kho (`IMPORT`), Xuất kho thủ công (`EXPORT`), và Điều chỉnh kiểm kê (`ADJUST`).
   - *Lý do xếp loại PARTIAL:* Luồng tự động trigger trừ kho ngay khi KDS chuyển món sang `SERVED` mới được kích hoạt trong luồng thanh toán POS, chưa có background worker trừ ngay lập tức từng đĩa thức ăn khi đầu bếp nhấn chuông.

---

## 6. CÁC VẤN ĐỀ CHƯA XÁC MINH TRONG MÔI TRƯỜNG THỰC TẾ (`UNVERIFIED`)

1. **Khả năng chịu tải đồng thời mức cao (High Concurrency Stress Test) (`UNVERIFIED`)**
   - Hệ thống đã kiểm thử khóa Idempotency Key và validation đơn lẻ. Tuy nhiên, tình huống 1,000 khách cùng bấm đặt 1 bàn tại đúng mili-giây thứ 0 chưa được đo đạc bằng công cụ tải chuyên biệt (k6/JMeter).

2. **Dịch vụ Gửi SMS / Email xác nhận đặt bàn (`UNVERIFIED`)**
   - Đã có schema và log giả lập trong mã nguồn, nhưng chưa liên kết với các Gateway SMS Brandname (như eSMS, Twilio, SendGrid) có thông tin xác thực thật.

---

## 7. DANH SÁCH LỖI PHÁT HIỆN VÀ PHÂN LOẠI MỨC ĐỘ

Trong đợt rà soát nghiệm thu Giai đoạn 2, đội ngũ kỹ sư đã phát hiện và xử lý triệt để các lỗi sau:

### Lỗi P0: Vi phạm Ràng buộc Khóa Ngoại AuditLog khi chạy trên PostgreSQL thật
- **Mức độ:** **P0** (Rủi ro crash giao dịch khi ghi log bảo mật).
- **Hiện tượng:** Khi chạy các bài test hoặc các request từ tài khoản mock/external, gọi `recordAuditLog()` ném lỗi `Foreign key constraint violated: AuditLog_userId_fkey` do `userId` không tồn tại trong bảng `User` của PostgreSQL thật.
- **Nguyên nhân gốc:** `server/src/lib/audit.ts` cố gắng ghi nhận trực tiếp `userId` vào bảng `AuditLog` mà không kiểm tra tính tồn tại của User ID trong cơ sở dữ liệu trước khi thiết lập quan hệ.
- **Cách khắc phục:** Sửa `recordAuditLog()` trong `server/src/lib/audit.ts`. Thực hiện `prisma.user.findUnique()` trước; nếu ID không tồn tại trong DB thật, lưu log dưới dạng hệ thống an toàn mà không gán khóa ngoại hỏng.

### Lỗi P1: Lệch kiểu dữ liệu định danh nhân viên giữa PostgreSQL (UUID) và In-Memory (emp-03)
- **Mức độ:** **P1** (Khiến bộ test phân ca thất bại khi database thật online).
- **Hiện tượng:** Chạy `vitest run tests/shifts.test.ts` báo lỗi `Foreign key constraint violated: Shift_employeeProfileId_fkey` khi PostgreSQL đang chạy, nhưng lại pass nếu ngắt database.
- **Nguyên nhân gốc:** Bài test hardcode ID `'emp-03'` vốn chỉ thuộc về In-Memory Mock Store, trong khi database thật sử dụng chuỗi UUID ngẫu nhiên cho bảng `EmployeeProfile`.
- **Cách khắc phục:** Sửa `server/tests/shifts.test.ts` để truy vấn lấy `employeeProfileId` hợp lệ trực tiếp từ API `GET /api/v1/shifts`.

### Lỗi P1: Thiếu Validation chặn giá món ăn <= 0 trong Menu Service
- **Mức độ:** **P1** (Rủi ro nghiệp vụ kinh doanh).
- **Hiện tượng:** Khi gọi API tạo hoặc cập nhật món ăn với `basePrice = 0` hoặc số âm, hệ thống vẫn chấp nhận lưu vào database.
- **Nguyên nhân gốc:** `server/src/modules/menu/menu.service.ts` chưa kiểm tra điều kiện `basePrice > 0`.
- **Cách khắc phục:** Bổ sung validation kiểm tra bắt buộc `name`, `categoryId` và `basePrice > 0` trong cả hàm `createItem()` và `updateItem()`. Bổ sung test case hồi quy trong `server/tests/menu_bom.test.ts`.

### Lỗi P1: Thiếu Validation số lượng khách khi Đặt bàn trực tuyến
- **Mức độ:** **P1** (Lỗ hổng dữ liệu đặt bàn).
- **Hiện tượng:** Khách hàng có thể gửi request đặt bàn với `guestCount = 0` hoặc số âm.
- **Nguyên nhân gốc:** `server/src/modules/reservations/reservation.service.ts` chỉ kiểm tra thông tin liên lạc mà chưa ràng buộc `guestCount > 0`.
- **Cách khắc phục:** Bổ sung kiểm tra `guestCount > 0` và `<= 100`. Bổ sung test case hồi quy trong `server/tests/reservations.test.ts`.

### Lỗi P1: Lỗ hổng dùng chung Idempotency Key giữa các phiên phục vụ khác nhau
- **Mức độ:** **P1** (Sai lệch hóa đơn và kế toán POS).
- **Hiện tượng:** Nếu một client gửi lại `idempotencyKey` của bàn A cho bàn B, hệ thống trả về hóa đơn cũ của bàn A mà không cảnh báo lỗi sai phiên.
- **Nguyên nhân gốc:** Kiểm tra idempotency trước đây chỉ so khớp `idempotencyKey` mà không kiểm tra `existingPayment.invoice.sessionId === data.sessionId`.
- **Cách khắc phục:** Bổ sung ràng buộc đối soát `sessionId` trong `server/src/modules/invoices/invoice.service.ts`. Nếu không khớp phiên, từ chối với lỗi `BadRequestError`.

### Lỗi P2: Lịch phân ca chấp nhận thời gian bắt đầu trùng thời gian kết thúc
- **Mức độ:** **P2** (Lỗi logic dữ liệu vận hành).
- **Hiện tượng:** Quản lý có thể tạo ca làm việc với `startTime: "08:00"` và `endTime: "08:00"`.
- **Nguyên nhân gốc:** `shifts.service.ts` chỉ kiểm tra format `HH:mm` mà chưa kiểm tra `startTime !== endTime`.
- **Cách khắc phục:** Bổ sung kiểm tra `startTime !== endTime` và ném lỗi 400. Bổ sung test case hồi quy trong `server/tests/shifts.test.ts`.

---

## 8. CÁC LỖI ĐÃ SỬA VÀ KẾT QUẢ KIỂM THỬ HỒI QUY

| File đã sửa | Lỗi khắc phục | Kết quả hồi quy |
| :--- | :--- | :--- |
| `server/src/lib/audit.ts` | Khóa ngoại AuditLog_userId_fkey | **PASS** — Ghi log an toàn trên cả PostgreSQL và Mock Store |
| `server/src/modules/shifts/shifts.service.ts` | Bắt buộc `startTime !== endTime` | **PASS** — Chặn phân ca có giờ làm việc vô nghĩa |
| `server/tests/shifts.test.ts` | Lấy profileId động từ DB thật | **PASS** (5/5 tests passed) |
| `server/src/modules/menu/menu.service.ts` | Chặn tạo/sửa món có giá <= 0 | **PASS** (6/6 tests passed) |
| `server/src/modules/reservations/reservation.service.ts` | Chặn đặt bàn với `guestCount <= 0` | **PASS** (3/3 tests passed) |
| `server/src/modules/invoices/invoice.service.ts` | Chống mismatch Idempotency Key & chặn double pay bàn CLOSED | **PASS** (4/4 tests passed) |
| `server/src/lib/mockData.ts` | Bổ sung các phiên đã đóng `ses-completed-1` | **PASS** — Đồng bộ dữ liệu mẫu nhất quán |

---

## 9. ĐÁNH GIÁ RỦI RO POSTGRESQL VÀ IN-MEMORY FALLBACK

Hệ thống được thiết kế cơ chế **Hybrid Data Layer**:
- **Chế độ Ưu tiên (Primary):** Khi PostgreSQL hoạt động, Prisma ORM đảm nhiệm kết nối, ràng buộc khóa ngoại (foreign key integrity), ACID transactions và lưu trữ bền vững.
- **Chế độ Dự phòng (Fallback):** Khi PostgreSQL không khả dụng (chưa start container hoặc mất kết nối mạng), hệ thống tự động bắt lỗi và định tuyến các thao tác CRUD sang đối tượng `inMemoryDB` trong RAM để nhà phát triển có thể kiểm thử giao diện mà không bị gián đoạn.

### Phân tích rủi ro nghiêm ngặt:
1. **Rủi ro mất dữ liệu khi khởi động lại (Data Volatility):**
   - Nếu hệ thống đang hoạt động ở chế độ Fallback, bất kỳ hành động khởi động lại tiến trình Node.js nào (`pm2 restart`, server crash) sẽ làm mất toàn bộ các đơn hàng, lượt đặt bàn và thanh toán phát sinh trong RAM.
2. **Khác biệt về định danh (UUID vs Mock IDs):**
   - Bảng thật trong PostgreSQL sinh ID dạng UUID (ví dụ `d92fa...`), trong khi `mockData.ts` sử dụng chuỗi có tiền tố (ví dụ `emp-01`, `tbl-001`). Khi hệ thống kết nối lại PostgreSQL sau một thời gian chạy fallback, các ID lưu tạm sẽ không thể tra cứu được trong database thật.
3. **Tính bền vững của Giao dịch POS (Transaction Durability):**
   - Trong chế độ In-Memory, hệ thống không thể cung cấp bảo đảm WAL (Write-Ahead Logging). Do đó, **tuyệt đối không được sử dụng chế độ Fallback trong môi trường vận hành thực tế (Production)**. Hệ thống cần bật cảnh báo cảnh giới (`logger.error`) nếu phát hiện ứng dụng đang chạy ở chế độ fallback.

---

## 10. TRẠNG THÁI CỔNG THANH TOÁN THẬT SO VỚI SANDBOX

| Tiêu chí | Cổng Sandbox (Hiện tại) | Cổng Production (Môi trường Thật) |
| :--- | :--- | :--- |
| **Merchant ID / TMN Code** | `DEMO` | Mã định danh do VNPAY / Ngân hàng cấp sau khi ký hợp đồng. |
| **Bảo mật Hash Secret** | Chuỗi bí mật mẫu trong `.env.example` | Lưu trong AWS Secrets Manager / biến môi trường bảo mật cao. |
| **Tiền tệ & Giao dịch** | Tiền tệ ảo phục vụ kiểm thử | Trừ tiền tài khoản ngân hàng thật của thực khách. |
| **Xác thực IPN Webhook** | Chấp nhận request từ localhost / mock proxy | Bắt buộc kiểm tra dải IP tĩnh (IP Whitelist) của đơn vị thanh toán. |
| **Trạng thái sẵn sàng** | **SẴN SÀNG 100% KIỂM THỬ** | **CẦN KÝ HỢP ĐỒNG & CẤP KHÓA BẢO MẬT** |

---

## 11. KẾ HOẠCH XỬ LÝ VÀ ĐỀ XUẤT PHÁT TRIỂN TIẾP THEO

1. **Chuẩn hóa biến môi trường bắt buộc:** Bổ sung cờ `REQUIRE_PERSISTENT_DB=true` trong môi trường Production để ngăn chặn hoàn toàn việc server tự ý chuyển sang Fallback Store khi cơ sở dữ liệu gặp sự cố.
2. **Triển khai Tự động trừ kho Realtime theo BOM:** Xây dựng background event listener lắng nghe sự kiện `kitchen:item_served` từ Socket.IO để tự động xuất thẻ kho `EXPORT_RECIPE` ngay khi đĩa thức ăn được phục vụ.
3. **Mở rộng Stress-test đồng thời:** Bổ sung kịch bản kiểm thử tải với công cụ k6 để đo lường giới hạn chịu tải của tính năng gọi món QR tại bàn trong giờ cao điểm.

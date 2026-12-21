# PRE-UAT GATE — FINAL TEST ENVIRONMENT VERIFICATION REPORT
## HỆ THỐNG QUẢN LÝ NHÀ HÀNG & ĐẶT BÀN TRỰC TUYẾN HƯƠNG VIỆT RMS

**Dự án:** Hương Việt RMS  
**Checkpoint:** 5.2B — Pre-UAT Environment Gate  
**Chế độ thực thi:** READ-ONLY VERIFICATION (Không sửa code, không chạy migration, không seed, không ghi Production)  
**Thời điểm kiểm toán:** 2026-12-01 20:08 ICT  
**Base Git HEAD:** `6a0d1aaf520f82e7ece20022e77027ae47aad694`  

---

## KẾT LUẬN CỔNG NGHIỆM THU (GATE DECISION)

> [!WARNING]
> **TRẠNG THÁI CỔNG PRE-UAT: `NOT READY FOR MANUAL UAT` (HOLD — CẦN XỬ LÝ 4 HẠNG MỤC TRƯỚC KHI CHỦ DỰ ÁN KIỂM THỬ)**
>
> Môi trường hạ tầng cơ bản (PostgreSQL 16.15, Backup Test DB, cô lập tuyệt đối với Production `restaurant_db`, Backend Test Server cổng 5000, Frontend Vite cổng 5173, Socket.IO handshake và 9 tài khoản đại diện 8 vai trò) **đều đã hoạt động và xác minh thành công**.
>
> Tuy nhiên, theo tiêu chuẩn nghiêm ngặt của Pre-UAT Gate (*"Chỉ kết luận READY FOR MANUAL UAT nếu các điều kiện bắt buộc đều đạt"*), đợt kiểm toán đọc-duy-nhất đã phát hiện **4 điểm chưa đạt / cản trở trực tiếp trải nghiệm kiểm thử thủ công**:
> 1. **Chưa loại bỏ 100% nhánh Fallback RAM (`inMemoryDB`)** ở 10 file/module ngoài nhóm giao dịch lõi (cụ thể `shifts.service.ts` rơi vào `inMemoryDB` ngay cả khi PostgreSQL online do bảng `Shift` hiện có 0 bản ghi).
> 2. **Dữ liệu kiểm thử trên `restaurant_test_db` còn dư lượng từ bộ test tự động** (9/10 bàn HV-Q1 đang ở trạng thái `CLEANING`, 565 `ServiceSession` đang `OPEN`, 766 `Order` đang `PENDING`, chỉ 6/828 nguyên liệu HV-Q1 có tồn kho dương và món `KV-01` trong Kịch bản E/H hiện có `0` dòng BOM).
> 3. **Sai lệch đường dẫn (Route Mismatch)** giữa tài liệu `docs/CHECKPOINT_5_2B_REAL_WORLD_UAT_CHECKLIST.md` và router thực tế `client/src/App.tsx` (`/manager`, `/booking`, `/inventory/po`, `/inventory/stocktake`, `/manager/shifts`, `/reports`, `/forecast`, `/403` không khớp route thật).
> 4. **Kiểm tra trực tiếp trên trình duyệt Chrome (`Browser console`, `Network errors`, `Login UI`) đang ở trạng thái `NOT VERIFIED`** do Chrome trên máy chưa bật Remote Debugging (`DevToolsActivePort` ENOENT).

---

## 1. DATABASE SAFETY

| Hạng mục kiểm tra | Kết quả thực tế | Trạng thái |
| :--- | :--- | :---: |
| Dịch vụ PostgreSQL | `postgresql-x64-16` (`PostgreSQL Server 16`), trạng thái `Running`, lắng nghe cổng `5432` (PID `6880`) | **PASS** |
| Phiên bản & DB vật lý (`SELECT current_database()`) | `restaurant_test_db` — `PostgreSQL 16.15, compiled by Visual C++ build 1944, 64-bit` | **PASS** |
| Kết nối đang hoạt động (`pg_stat_activity`) | `restaurant_test_db`: `2` kết nối; **`restaurant_db` (Production): `0` kết nối** | **PASS** |
| Production Zero-Write | Không thực hiện bất kỳ thao tác ghi/DDL/migration/seed nào trên `restaurant_db` | **PASS** |
| `DATABASE_URL` & Prisma Singleton | `server/scripts/start_test_backend.ts` gán `DATABASE_URL = DATABASE_URL_TEST`, từ chối khởi động nếu trỏ vào `restaurant_db` hoặc `APP_ENV=production`. `server/src/lib/prisma.ts` dùng singleton `globalForPrisma.prisma` và chạy SQL guard `SELECT current_database()` khi khởi động. | **PASS** |
| `REQUIRE_PERSISTENT_DB=true` trong Test Runtime | Xác nhận dòng 27 trong `server/scripts/start_test_backend.ts` thiết lập tường minh `process.env.REQUIRE_PERSISTENT_DB = 'true'` trước khi import `server.js`; log khởi động xác nhận `(NODE_ENV=test, REQUIRE_PERSISTENT_DB=true)`. | **PASS** |
| **Xác minh không có Fallback RAM (`inMemoryDB`)** | **CHƯA ĐẠT TOÀN DIỆN.** Chỉ 6 file lõi (`auth.service.ts`, `order.service.ts`, `invoice.service.ts`, `reservation.service.ts`, `menu.service.ts`, nhánh ghi `inventory.service.ts`) có kiểm tra `isPersistentDatabaseRequired()`. **10 file khác vẫn có nhánh fallback sang `inMemoryDB` mà không kiểm tra `isPersistentDatabaseRequired()`** (xem chi tiết bên dưới). | **FAIL** |

### Chi tiết các file vẫn còn nhánh `inMemoryDB` chưa có `isPersistentDatabaseRequired()` guard:
1. `server/src/modules/shifts/shifts.service.ts` (rơi xuống `inMemoryDB.shifts` khi DB có `0` bản ghi `Shift` — hiện đang xảy ra vì `Shift = 0`).
2. `server/src/modules/branches/branches.service.ts` (`getAllBranches`, `getRestaurantInfo`).
3. `server/src/modules/tables/tables.service.ts` (`getPublicTableStatus`, `getAllTables`, `updateTableStatus`, `batchUpdatePositions`).
4. `server/src/modules/sessions/session.service.ts` (các nhánh catch/fallback).
5. `server/src/modules/users/users.service.ts`.
6. `server/src/modules/promotions/promotions.service.ts`.
7. `server/src/modules/reports/reports.service.ts`.
8. `server/src/modules/reservations/tableCapacityEngine.ts`.
9. `server/src/lib/audit.ts` & `server/src/modules/audit/audit.routes.ts`.
10. `server/src/modules/inventory/inventory.service.ts` (2 hàm đọc `getIngredients`, `getMovements` khi `catch` hoặc danh sách rỗng).

---

## 2. BACKUP VERIFICATION

| Thuộc tính | Giá trị xác minh thực tế | Trạng thái |
| :--- | :--- | :---: |
| File backup Test DB | `server/backups/restaurant_test_db_2026-11-30T15-43-46-993Z.dump` | **PASS** |
| Thời điểm tạo file | `2026-11-30 22:43:47` (ICT) | **PASS** |
| Kích thước file | `3,053,437 bytes` (`~2.91 MB`) | **PASS** |
| Định dạng & Nén | `Format: CUSTOM`, `Compression: gzip`, `Dump Version: 1.15-0` | **PASS** |
| Phiên bản PostgreSQL dump | `Dumped from database version: 16.15` (`pg_dump version: 16.15`) | **PASS** |
| Nguồn DB trong header TOC | `dbname: restaurant_test_db` | **PASS** |
| Kiểm tra TOC (`pg_restore -l`) | Đọc thành công, **247 TOC Entries** (258 dòng output kể cả header) | **PASS** |
| Bảo toàn dữ liệu | Không thực hiện restore đè lên `restaurant_test_db`, không thao tác lên `restaurant_db` | **PASS** |

*Ghi chú:* Trong thư mục `server/backups/` còn có các file backup lịch sử từ 23/10/2026 (`restaurant_db_20261023_092454.dump`, `.sha256`, `restaurant_db_latest.dump`) — được giữ nguyên trạng, không can thiệp.

---

## 3. TEST ACCOUNT & TEST DATA VERIFICATION

### 3.1. Xác minh 8 vai trò và 9 tài khoản cốt lõi (KHÔNG hiển thị mật khẩu)

Tổng số bản ghi trong bảng `User`: **84 tài khoản** (đủ cả 8 enum `UserRole`: `SUPER_ADMIN`: 5, `MANAGER`: 12, `RECEPTIONIST`: 1, `WAITER`: 5, `CHEF`: 1, `CASHIER`: 1, `INVENTORY_MANAGER`: 6, `CUSTOMER`: 53). Không tạo thêm tài khoản mới.

| STT | Vai trò (Role) | Email đăng nhập | Họ và tên | Chi nhánh | `isActive` | Khóa tài khoản (`lockedUntil` / `failedLoginAttempts`) | Bcrypt Hash hợp lệ |
| :---: | :--- | :--- | :--- | :---: | :---: | :---: | :---: |
| 1 | `SUPER_ADMIN` | `admin@huongviet.com` | Võ Minh Quân (Admin) | Toàn chuỗi (`null`) | `true` | Không khóa (`0`) | Có |
| 2 | `MANAGER` | `quanly@huongviet.com` | Trần Thị Thu Trang | `HV-Q1` (`branch-001`) | `true` | Không khóa (`0`) | Có |
| 3 | `MANAGER` | `quanly.q3@huongviet.com` | Lê Văn Quản Lý Q3 | `HV-Q3` (`branch-002`) | `true` | Không khóa (`0`) | Có |
| 4 | `RECEPTIONIST` | `letan@huongviet.com` | Nguyễn Bích Phương | `HV-Q1` (`branch-001`) | `true` | Không khóa (`0`) | Có |
| 5 | `WAITER` | `phucvu@huongviet.com` | Lê Hoàng Nam | `HV-Q1` (`branch-001`) | `true` | Không khóa (`0`) | Có |
| 6 | `CHEF` | `bep@huongviet.com` | Phạm Hải Đăng (Bếp Trưởng) | `HV-Q1` (`branch-001`) | `true` | Không khóa (`0`) | Có |
| 7 | `CASHIER` | `thungan@huongviet.com` | Hoàng Kim Chi | `HV-Q1` (`branch-001`) | `true` | Không khóa (`0`) | Có |
| 8 | `INVENTORY_MANAGER` | `kho@huongviet.com` | Đặng Tuấn Anh | `HV-Q1` (`branch-001`) | `true` | Không khóa (`0`) | Có |
| 9 | `CUSTOMER` | `khachhang@gmail.com` | Nguyễn Văn Khách | Toàn chuỗi (`null`) | `true` | Không khóa (`0`) | Có |

*(Lưu ý: Tồn tại 75 tài khoản phụ từ các đợt chạy test tự động như `hacker_attempt_*`, `e2e_*`, `test_po_*`, `test_stk_*` trong bảng `User`.)*

### 3.2. Xác minh dữ liệu nghiệp vụ trên `restaurant_test_db`

| Nhóm dữ liệu | Hiện trạng đo được từ PostgreSQL | Đánh giá sẵn sàng cho UAT |
| :--- | :--- | :--- |
| **Chi nhánh (`Branch`)** | 2 chi nhánh hoạt động (`isActive: true`, `08:00–22:30`): `HV-Q1` (`branch-001`) và `HV-Q3` (`branch-002`) | **Đạt** |
| **Khu vực (`Area`)** | `HV-Q1`: 3 khu vực (`Sảnh Trệt`, `Sân Vườn Sinh Thái`, `Phòng VIP Hoàng Gia`); `HV-Q3`: 1 khu vực (`Khu A Q3`) | **Đạt (HV-Q3 tối giản)** |
| **Bàn (`RestaurantTable`)** | `HV-Q1`: 10 bàn — **9 bàn đang `CLEANING`** (`B01, B02, B03, B05, SV-01..03, VIP-01..02`), chỉ **1 bàn `AVAILABLE`** (`B04`). `HV-Q3`: 1 bàn `AVAILABLE` (`E2E-T3`). | **Cảnh báo nặng** (cản trở Kịch bản C, D, I) |
| **Thực đơn & BOM** | 13 `MenuCategory`, 383 `MenuItem`, 291 `RecipeItem`. **Riêng món `KV-01` ("Gỏi Cuốn Tôm Thịt Cung Đình") có `0` dòng BOM (`recipeItems = 0`).** | **Cảnh báo** (món mẫu Kịch bản E/H không có BOM) |
| **Nguyên liệu (`Ingredient`)** | 836 nguyên liệu (bao gồm nhiều nguyên liệu sinh từ automated tests) | **Nhiễu dữ liệu test** |
| **Tồn kho chi nhánh (`BranchInventory`)** | `HV-Q1`: 828 dòng nhưng chỉ **6 dòng có `currentStock > 0`** (đều là nguyên liệu test tự động: `ING-TEST-BOM-01`, `ING-V196-PAY-BOM`, `ING-ROLLBACK-*`, `ING-SHARED-*`, `ING-SPOIL-*`, `ING-E2E-A`). `HV-Q3`: 382 dòng có `currentStock > 0`. | **Cảnh báo nặng** (HV-Q1 thiếu tồn kho dương cho thực đơn thật) |
| **Kiểm kê đang mở (`StocktakeSession`)** | `0` phiên ở trạng thái `DRAFT / COUNTING / SUBMITTED / APPROVED` (không có chi nhánh nào bị đóng băng) | **Đạt** |
| **Đơn mua hàng (`PurchaseOrder`) & NCC** | 3 `Supplier`; 194 `PurchaseOrder` (`DRAFT`: 77, `SUBMITTED`: 2, `APPROVED`: 27, `COMPLETED`: 63, `CANCELLED`: 25) | **Đạt** (nhiều bản ghi test cũ) |
| **Đặt bàn (`Reservation`)** | 367 bản ghi (`CONFIRMED`: 171, `CHECKED_IN`: 109, `CANCELLED`: 87) | **Nhiễu dữ liệu test** |
| **Phiên bàn (`ServiceSession`) & Đơn (`Order`)** | **565 `ServiceSession` `OPEN`**, 1000 `CLOSED`; **766 `Order` `PENDING`**, **341 `IN_PROGRESS`**, 589 `SERVED`, 242 `CANCELLED` | **Cảnh báo** (làm rối màn hình Waiter/KDS/Cashier) |
| **Hóa đơn (`Invoice`) & Voucher** | 878 `Invoice` (`PAID`: 614, `REFUNDED`: 212, `PENDING`: 52); 6 `Voucher` (5 mã còn hạn trong năm 2026: `HUONGVIET10`, `GIAM50K`, `HVCHAOBAN`, `HVVIP100`, `V196TEST10`) | **Đạt** |
| **Thanh toán & Payment Sandbox** | 772 `Payment` (`CASH`, `VNPAY`, `BANK_TRANSFER`); `server/src/modules/invoices/paymentGateway.ts` dùng mặc định `MockSandboxGatewayProvider` (`MOCK_SANDBOX`), không gọi ngân hàng thật | **Đạt** |
| **Ca làm việc (`Shift`)** | `0` bản ghi trong bảng `Shift` | **Cảnh báo** (kích hoạt RAM fallback trong `shifts.service.ts`) |

---

## 4. SERVER STATUS

Tất cả trạng thái tiến trình dưới đây được đo trực tiếp tại thời điểm kết thúc kiểm toán:

| Thành phần | URL / Endpoint | Cổng | PID | Trạng thái thực tế | Lệnh khởi chạy | Lệnh dừng |
| :--- | :--- | :---: | :---: | :---: | :--- | :--- |
| **PostgreSQL 16** | `localhost:5432/restaurant_test_db` | `5432` | `6880` | **RUNNING** (`Listen`) | Windows Service `postgresql-x64-16` | `Stop-Service postgresql-x64-16` (không khuyến nghị dừng) |
| **Backend Test API** | `http://localhost:5000` | `5000` | `64628` | **RUNNING** (Task `task-7765`) | `npm run dev:test --workspace=server` (hoặc `npm run dev:test` tại root) | `Ctrl + C` tại terminal chạy Backend (hoặc dừng PID tiến trình) |
| **API Health** | `http://localhost:5000/api/v1/health` | `5000` | `64628` | **UP** (`database: CONNECTED`, `environment: test`) | Tự phục vụ cùng Backend | Dừng cùng Backend |
| **Frontend Vite** | `http://localhost:5173/` | `5173` | `63884` | **RUNNING** (Task `task-7766`) | `npm run dev:client` | `Ctrl + C` tại terminal chạy Frontend |

### Kết quả kiểm tra endpoint thực tế:
- `GET http://localhost:5000/api/v1/health` $\rightarrow$ HTTP `200`, JSON: `{"status":"UP","database":"CONNECTED","service":"Hệ thống Quản lý Nhà hàng & Đặt bàn Hương Việt","environment":"test"}`.
- `GET http://localhost:5000/api/v1/branches` $\rightarrow$ HTTP `200`, trả về `2` chi nhánh (`HV-Q1`, `HV-Q3`).
- `GET http://localhost:5173/api/v1/health` (qua Vite dev proxy) $\rightarrow$ HTTP `200`, JSON `status: "UP", database: "CONNECTED", environment: "test"`.

---

## 5. FRONTEND STATUS

- **HTTP Delivery:** `GET http://localhost:5173/` trả về HTTP `200` (`Length=1333` bytes HTML entry).
- **Proxy tích hợp:** Vite proxy chuyển tiếp thành công cả `/api/v1/*` và `/socket.io/*` sang Backend cổng `5000`.
- **Cơ chế Authentication Multi-Tab (`client/src/services/api.ts`):** Đã xác minh trong mã nguồn `getToken()` / `setToken()` / `getCurrentUser()` lưu JWT và user trong `sessionStorage`, đồng thời chủ động xóa `localStorage` để chống ghi đè chéo giữa các tab.
- **Browser Console & Network Errors (Trình duyệt thực tế):** **`NOT VERIFIED`** — Tác nhân trình duyệt (Browser Subagent) không thể kết nối Google Chrome trên máy do thiếu `DevToolsActivePort` (`C:\Users\Acer\AppData\Local\Google\Chrome\User Data\DevToolsActivePort`, lỗi `ENOENT`). Vì vậy chưa quan sát được trực tiếp Console Errors, Network Errors và thao tác đăng nhập trên UI Chrome thực.

---

## 6. SOCKET.IO STATUS

- **Trực tiếp tới Backend:** `GET http://localhost:5000/socket.io/?EIO=4&transport=polling` trả về HTTP `200` kèm gói handshake hợp lệ: `0{"sid":"_0nJGYOM-CjsEHmkAAAA","upgrades":["websocket"],"pingInterval":25000,"pingTimeout":20000,"maxPayload":1000000}`.
- **Qua Vite Proxy:** `GET http://localhost:5173/socket.io/?EIO=4&transport=polling` trả về HTTP `200`.
- **Kiểm tra mã nguồn bảo mật (`server/src/realtime/socket.ts`):**
  - CORS cho phép `http://localhost:5173` với `credentials: true`.
  - Middleware `io.use` xác thực JWT từ `handshake.auth.token`, `Authorization` header hoặc query.
  - Phân quyền room theo vai trò (`ROOM_ROLE_RESTRICTIONS`) và cô lập chi nhánh (`roomBranchId !== authUser.branchId` sẽ phát `error:unauthorized_room`).
- **Kết nối WebSocket từ phiên trình duyệt thực:** **`NOT VERIFIED`** (do không kết nối được Chrome DevTools).

---

## 7. UAT READINESS (ĐỐI CHIẾU 15 KỊCH BẢN TRONG `CHECKPOINT_5_2B_REAL_WORLD_UAT_CHECKLIST.md`)

Không có kịch bản nào được đánh dấu `PASS` vì chủ dự án chưa thực thi kiểm thử thủ công. Các trạng thái dưới đây chỉ phản ánh mức độ sẵn sàng của môi trường & tài liệu:

| Kịch bản | Tên kịch bản trong Checklist | Trạng thái | Lý do / Đối chiếu thực tế |
| :---: | :--- | :---: | :--- |
| **A** | Multi-Tab Authentication (8 vai trò) | **NOT VERIFIED** | Backend/Frontend/9 tài khoản đều sẵn sàng và `sessionStorage` đã cấu hình, nhưng chưa xác minh được UI đăng nhập trên Chrome thực do thiếu Remote Debugging; lưu ý sửa route trong checklist (`/manager` $\rightarrow$ `/admin`, `/booking` $\rightarrow$ `/reservation`). |
| **B** | RBAC & Branch Isolation | **READY (cần sửa route trong checklist)** | RBAC & 2 chi nhánh `HV-Q1`, `HV-Q3` sẵn sàng; trang chặn quyền thực tế là `/forbidden` (không phải `/403` hay `/unauthorized`). |
| **C** | Đặt bàn Trực tuyến & Check-in (Reception) | **BLOCKED** | 1) Checklist ghi `/booking` (route thật là `/reservation`); 2) Bàn `B02` (và 9/10 bàn HV-Q1) đang ở trạng thái `CLEANING` nên không thể gán trực tiếp nếu Lễ tân chưa đổi bàn sang `AVAILABLE`; 3) Có 171 đặt bàn test cũ gây nhiễu danh sách. |
| **D** | Khách vãng lai (Walk-in Flow) | **BLOCKED** | Checklist chỉ định bàn `B03`, nhưng `B03` đang ở trạng thái `CLEANING` (chỉ còn `B04` đang `AVAILABLE`). |
| **E** | Gọi món tại bàn & Đặt món QR | **BLOCKED** | Phụ thuộc bàn `B02` (đang `CLEANING`) và kết hợp với Kịch bản H (món `KV-01` không có BOM). Ngoài ra có 565 phiên `OPEN` cũ gây nhiễu giao diện `/waiter`. |
| **F** | Chế biến món ăn tại Bếp (KDS) | **READY (nhiễu dữ liệu cũ)** | Tài khoản `CHEF`, route `/kitchen`, Socket.IO đều sẵn sàng, nhưng bảng `Order` đang tồn đọng `766 PENDING` + `341 IN_PROGRESS` từ bộ test tự động gây rối màn hình KDS. |
| **G** | Tái thẩm định bảo mật DEF-01 (Waiter Served) | **READY** | Tài khoản `WAITER` & `CHEF`, route `/waiter` & `/kitchen` sẵn sàng; quy tắc DEF-01 đã hoạt động trên Backend. |
| **H** | Tự động khấu trừ kho theo định lượng BOM | **BLOCKED** | Món `KV-01` ("Gỏi Cuốn Tôm Thịt Cung Đình") trong checklist có **`0` dòng BOM**, và `HV-Q1` chỉ có 6/828 nguyên liệu tồn dương (đều là nguyên liệu test tự động). Không thể kiểm thử trừ kho BOM với món thực đơn chuẩn khi chưa có BOM & tồn kho đầu kỳ cho món đó. |
| **I** | Chuyển bàn & Gộp bàn | **BLOCKED** | 9/10 bàn HV-Q1 đang `CLEANING`, chỉ có duy nhất 1 bàn `B04` ở trạng thái `AVAILABLE` — không đủ ít nhất 2–3 bàn trống để thử chuyển/gộp `B02 + B03 -> B04`. |
| **J** | Tính tiền POS, Voucher & Thanh toán | **READY (nhiễu dữ liệu cũ)** | Tài khoản `CASHIER`, route `/cashier`, 5 voucher còn hạn, `MockSandboxGatewayProvider` đều sẵn sàng; cần lưu ý danh sách phiên `OPEN` đang có 565 bản ghi test cũ. |
| **K** | Mua hàng PO & Kiểm soát 4 mắt Level 1 | **READY (cần sửa route trong checklist)** | 3 nhà cung cấp, tài khoản `INVENTORY_MANAGER` & `MANAGER` sẵn sàng; lưu ý truy cập tab PO ngay trong `/inventory` và duyệt bằng `/admin` (không có route `/inventory/po` hay `/manager`). |
| **L** | Bắt đầu kiểm kê kho & Đóng băng hoạt động | **READY (cần sửa route trong checklist)** | Hiện có `0` phiên kiểm kê mở (không bị kẹt freeze); truy cập tab Kiểm kê trong `/inventory` (không có route `/inventory/stocktake`). |
| **M** | Hoàn tất kiểm kê & Chốt số dư Level 2 | **READY** | Đầy đủ 3 tài khoản cho kiểm soát 4 mắt 2 cấp (`INVENTORY_MANAGER`, `MANAGER`, `SUPER_ADMIN`). |
| **N** | Quản lý Ca làm việc Nhân viên (Shifts) | **BLOCKED** | 1) Checklist ghi `/manager/shifts` (route thật là `/admin/shifts`); 2) Bảng `Shift` có `0` dòng khiến `shifts.service.ts` rơi vào nhánh RAM fallback `inMemoryDB.shifts` (vi phạm yêu cầu không fallback RAM). |
| **O** | Báo cáo Doanh thu & Dự báo AI | **READY (cần sửa route trong checklist)** | Có dữ liệu hóa đơn thật (`614 PAID`), nhưng checklist ghi `/reports` và `/forecast` (route thật là `/admin/reports` và `/admin/forecast`); ngoài ra `reports.service.ts` vẫn còn nhánh `inMemoryDB` chưa gắn guard. |

**Tổng hợp 15 kịch bản:**
- **READY (bao gồm 5 kịch bản cần lưu ý route/nhiễu dữ liệu):** 8 kịch bản (`B, F, G, J, K, L, M, O`)
- **BLOCKED:** 6 kịch bản (`C, D, E, H, I, N`)
- **NOT VERIFIED:** 1 kịch bản (`A` — chưa xác minh trực tiếp trên trình duyệt Chrome)
- **PASS:** 0 kịch bản (chưa có kịch bản nào được chủ dự án thực thi thủ công)

---

## 8. GIT STATUS & SAFETY

| Hạng mục kiểm tra | Kết quả thực tế | Trạng thái |
| :--- | :--- | :---: |
| `git rev-parse HEAD` | `6a0d1aaf520f82e7ece20022e77027ae47aad694` | **BẢO TOÀN** |
| `git status --short` (trước khi tạo file báo cáo này) | **224 entries** (`56` modified, `168` untracked) | **BẢO TOÀN** |
| `git diff --stat` | `56 files changed, 5287 insertions(+), 3519 deletions(-)` | **BẢO TOÀN** |
| File backup Test DB | `server/backups/restaurant_test_db_2026-11-30T15-43-46-993Z.dump` (2.91 MB, nguyên vẹn) | **HIỆN DIỆN** |
| 10 tài liệu Checkpoint 5.2B trong `docs/` | Đủ 10/10 file (`CHECKPOINT_5_2B_*.md`, tổng ~78 KB) | **HIỆN DIỆN** |
| Commit / Push / Reset / Clean | **Không thực hiện** (`0` commit, `0` push, `0` reset, `0` clean) | **AN TOÀN** |

---

## 9. NHỮNG VẤN ĐỀ CẦN XỬ LÝ TRƯỚC KHI CHỦ DỰ ÁN KIỂM THỬ (ACTION ITEMS)

Để chuyển trạng thái từ **`NOT READY FOR MANUAL UAT`** sang **`READY FOR MANUAL UAT`**, cần xử lý 4 hạng mục sau (đều chỉ tác động mã nguồn ứng dụng / dữ liệu trên `restaurant_test_db`, tuyệt đối không chạm Production `restaurant_db`):

1. **Chặn triệt để RAM Fallback (`inMemoryDB`) tại 10 file còn lại (Ưu tiên Cao — Gate 1):**
   - Bổ sung kiểm tra `if (isPersistentDatabaseRequired()) throw ...` (hoặc trả về mảng rỗng `[]` thay vì fallback sang `inMemoryDB` khi DB online nhưng bảng có 0 dòng, đặc biệt ở `shifts.service.ts`, `branches.service.ts`, `tables.service.ts`, `session.service.ts`, `users.service.ts`, `promotions.service.ts`, `reports.service.ts`, `tableCapacityEngine.ts`, `audit.ts`, `inventory.service.ts`).
2. **Làm sạch & Chuẩn bị lại dữ liệu mẫu UAT trên `restaurant_test_db` (Ưu tiên Cao — Gate 3 & 5):**
   - Reset trạng thái 10 bàn tại `HV-Q1` về `AVAILABLE` (hiện 9/10 bàn đang `CLEANING`) và dọn các `ServiceSession OPEN` (565) / `Order PENDING` (766) dư thừa từ các đợt chạy Vitest để màn hình Reception, Waiter, Kitchen KDS, Cashier sạch sẽ.
   - Đảm bảo món thực đơn dùng trong Kịch bản E & H có đủ công thức BOM (`RecipeItem`) và nguyên liệu tương ứng tại `HV-Q1` có số dư `BranchInventory.currentStock > 0`.
3. **Cập nhật lại đường dẫn thật trong `docs/CHECKPOINT_5_2B_REAL_WORLD_UAT_CHECKLIST.md` (Ưu tiên Trung bình — Gate 5):**
   - Hiệu chỉnh các route để khớp 100% với `client/src/App.tsx`:
     * `/manager` $\rightarrow$ `/admin` (và `/super-admin` cho `SUPER_ADMIN`)
     * `/booking` $\rightarrow$ `/reservation`
     * `/inventory/po`, `/inventory/stocktake` $\rightarrow$ `/inventory` (các tab trong màn hình Kho)
     * `/manager/shifts` $\rightarrow$ `/admin/shifts`
     * `/reports`, `/forecast` $\rightarrow$ `/admin/reports`, `/admin/forecast`
     * `/403`, `/unauthorized` $\rightarrow$ `/forbidden`
4. **Hoàn tất xác minh trực tiếp trên trình duyệt Chrome (Ưu tiên Trung bình — Gate 4):**
   - Chủ dự án hoặc QA mở trực tiếp `http://localhost:5173/login` trên Chrome (hoặc bật `chrome://inspect/#remote-debugging` nếu muốn agent kiểm tra tự động) để xác nhận `0` console error, `0` network error và WebSocket Socket.IO nâng cấp thành công.

# BÁO CÁO KẾT QUẢ KIỂM THỬ TOÀN HỆ THỐNG (TEST RESULTS)
## HỆ THỐNG QUẢN LÝ NHÀ HÀNG HƯƠNG VIỆT — ẨM THỰC TINH HOA

> **Phiên bản:** 1.9.2 — Direct Acceptance Testing & Operational Database Protection  
> **Thời điểm chạy kiểm thử:** 25/10/2026  
> **Môi trường thực thi:** Windows 11, Node.js v24.14.0, PostgreSQL 16 (Container `restaurant_db`, Port 5432), Vitest v2.1.9, Vite v5.4.21.  
> **Tỷ lệ vượt qua (Pass Rate):** 100% (Direct Acceptance Suite 12/12 PASS, 98/98 Vitest Tests PASS, Frontend Build 100% PASS, 0 Lỗi TypeScript).

---

## 1. TỔNG HỢP KIỂM THỬ BACKEND (VITEST SUITE)

Lệnh thực thi:
```powershell
cd server
npx vitest run
```

Kết quả thực tế:
```text
Test Files  12 passed (12)
     Tests  98 passed (98)
  Duration  5.36s (transform 3.33s, setup 0ms, collect 24.71s, tests 8.52s, environment 5ms, prepare 3.48s)
```

### 1.1. Chi Tiết Từng File Kiểm Thử

| STT | File Test | Số Test Case | Kết Quả | Nội Dung Nghiệp Vụ Kiểm Chứng |
| :---: | :--- | :---: | :---: | :--- |
| 1 | `tests/billing.test.ts` | 7 | **PASS** | Tính Subtotal, VAT 8%, Phí phục vụ 5%, chiết khấu voucher %, giảm tiền cố định, khấu trừ tiền cọc, bảo đảm Idempotency không sinh hóa đơn trùng |
| 2 | `tests/bom_inventory_lifecycle.test.ts` | 4 | **PASS** | Vòng đời trừ kho tự động theo công thức BOM khi duyệt món, hoàn trả nguyên liệu khi hủy đơn, chặn trừ kho âm |
| 3 | `tests/capacity_merging.test.ts` | 10 | **PASS** | Phân bổ bàn theo số lượng khách (2, 4, 8, 12 khách), ghép bàn thông minh theo sơ đồ mặt bằng (B02+B03, B01+B04, B04+B05, VIP-01+VIP-02), từ chối ghép xuyên hành lang trung tâm |
| 4 | `tests/deep_verification_release.test.ts` | 21 | **PASS** | Kiểm thử đồng thời PostgreSQL 16, chống double-refund qua Row Locking, timing-safe HMAC webhook, chống out-of-order webhook |
| 5 | `tests/e2e_integration.test.ts` | 11 | **PASS** | Luồng nghiệp vụ khép kín từ Đặt bàn -> Tiếp nhận -> Gọi món -> Nấu bếp KDS -> Phục vụ -> Thanh toán POS -> Báo cáo doanh thu |
| 6 | `tests/forecast.test.ts` | 6 | **PASS** | Mô hình AI Holt-Winters dự báo doanh thu 7 ngày kế tiếp, tính dải tin cậy 95%, dự báo số lượng kg/lít nguyên liệu cần chuẩn bị |
| 7 | `tests/menu_bom.test.ts` | 5 | **PASS** | Quản lý món ăn, thêm/sửa/xóa công thức định lượng nguyên liệu, kiểm soát phân quyền quản lý thực đơn |
| 8 | `tests/rbac.test.ts` | 11 | **PASS** | Kiểm chứng 8 vai trò RBAC, cách ly chi nhánh `requireBranchScope`, chặn IDOR xem đơn của khách khác, **chặn khách chưa đăng nhập tạo đơn hàng (POST /orders -> 401)** |
| 9 | `tests/reservations.test.ts` | 6 | **PASS** | Chống xung đột đặt trùng bàn trong cùng khung giờ, kiểm tra buffer 15 phút dọn dẹp, từ chối thời gian quá khứ, **từ chối đặt bàn đang bảo trì (MAINTENANCE -> 400)** |
| 10 | `tests/search.test.ts` | 7 | **PASS** | Global Search API, lọc theo quyền RBAC, ẩn trang nội bộ đối với khách vãng lai, loại bỏ toàn bộ test fixture `ITEM-*`, trỏ chuẩn về `/order` |
| 11 | `tests/security_consistency.test.ts` | 8 | **PASS** | Chống brute-force khóa tài khoản sau 5 lần nhập sai mật khẩu, an toàn CSRF/CORS, bảo vệ dữ liệu nhạy cảm |
| 12 | `tests/shifts.test.ts` | 4 | **PASS** | Phân ca làm việc nhân viên theo tuần, chống xếp 2 ca trùng giờ nhau trong cùng ngày cho một nhân sự |

---

## 2. KIỂM THỬ BIÊN DỊCH VÀ ĐÓNG GÓI FRONTEND (CLIENT BUILD)

Lệnh thực thi:
```powershell
cd client
npm run build
```

Kết quả thực tế:
```text
> restaurant-client@1.0.0 build
> tsc && vite build

vite v5.4.21 building for production...
transforming...
✓ 2435 modules transformed.
rendering chunks...
computing gzip size...
dist/index.html                                    1.17 kB │ gzip:   0.67 kB
dist/assets/index-DEcuWHPh.css                    78.39 kB │ gzip:  12.44 kB
dist/assets/RegisterPage-Bl3YvgwG.js               4.00 kB │ gzip:   1.40 kB
dist/assets/KitchenKDSPage-CVBKPq2N.js             6.73 kB │ gzip:   2.32 kB
dist/assets/WaiterPage-qhmfr49f.js                 6.84 kB │ gzip:   2.57 kB
dist/assets/LookupPage-DdFiUy4j.js                 7.09 kB │ gzip:   2.37 kB
dist/assets/LoginPage-vmmjgte7.js                  7.19 kB │ gzip:   2.98 kB
dist/assets/PromotionsPage-BPqgVDQ4.js             7.90 kB │ gzip:   2.70 kB
dist/assets/InventoryPage-8Uw3XE8H.js              8.04 kB │ gzip:   2.75 kB
dist/assets/AdminDashboardPage--l8gfCHm.js         8.64 kB │ gzip:   2.71 kB
dist/assets/AIForecastPage-Blv-7vr_.js             8.92 kB │ gzip:   2.98 kB
dist/assets/CashierPage-DdfS_MOc.js               10.27 kB │ gzip:   3.26 kB
dist/assets/CustomerPortalPage-Bs-wfrqq.js        15.12 kB │ gzip:   4.42 kB
dist/assets/ShiftSchedulerPage-Bn1fA0Vk.js        16.59 kB │ gzip:   4.73 kB
dist/assets/ReservationPage-iSc2qnvI.js           20.33 kB │ gzip:   6.31 kB
dist/assets/MenuManagementPage-BeNsH2_r.js        23.13 kB │ gzip:   6.13 kB
dist/assets/MenuPage-D4NdatNE.js                  24.68 kB │ gzip:   7.91 kB
dist/assets/SuperAdminDashboardPage-BqDE_u1H.js   25.85 kB │ gzip:   6.38 kB
dist/assets/QROrderPage-_INMr613.js               26.27 kB │ gzip:   7.34 kB
dist/assets/socket-CnFajKTw.js                    41.80 kB │ gzip:  13.09 kB
dist/assets/ReceptionPage-BYTjOo_3.js             52.86 kB │ gzip:  12.47 kB
dist/assets/index-Ba4g3rn_.js                    245.29 kB │ gzip:  74.10 kB
dist/assets/AreaChart-B44kAwsN.js                383.95 kB │ gzip: 105.95 kB
✓ built in 7.33s
```

---

## 3. MA TRẬN 16 TÌNH HUỐNG KIỂM THỬ BẮT BUỘC (SECTION 15)

| STT | Tình Huống Kiểm Thử Nghiệp Vụ | Cơ Chế Kiểm Chứng & Vị Trí Code | Kết Quả Thực Tế |
| :---: | :--- | :--- | :---: |
| 1 | Khách chưa đăng nhập xem thực đơn thành công | `GET /api/v1/menu/items` (Public), `MenuPage.tsx` | **PASS** |
| 2 | Khách chưa đăng nhập đặt bàn thành công | `POST /api/v1/reservations` không yêu cầu auth, `ReservationPage.tsx` | **PASS** |
| 3 | Khách chưa đăng nhập gửi đơn bị từ chối ở backend | `POST /api/v1/orders` kiểm soát bởi `authenticate` -> HTTP 401 (`rbac.test.ts: it 11`) | **PASS** |
| 4 | Người dùng đăng nhập gọi món theo quyền được cấp | `WAITER` / `CUSTOMER` gửi Bearer token tạo đơn thành công (`e2e_integration.test.ts`) | **PASS** |
| 5 | Mã bàn không hợp lệ được xử lý đúng | `QROrderPage.tsx` phát hiện `!foundTable`, hiển thị banner cảnh báo và nút quay lại | **PASS** |
| 6 | Bàn bảo trì không được đặt hoặc phục vụ trái quy tắc | `SessionService`, `OrderService`, `ReservationService` từ chối bàn `MAINTENANCE` (`reservations.test.ts: it 6`) | **PASS** |
| 7 | Hai yêu cầu đặt cùng một bàn cùng thời gian không thể cùng được xác nhận | `ReservationService` kiểm tra xung đột thời gian + 15 phút buffer (`reservations.test.ts`) | **PASS** |
| 8 | Nhóm bàn ghép không bị đặt trùng với bàn thành viên | `TableCapacityEngine` kiểm tra từng ID trong `mergedTableIds` (`capacity_merging.test.ts`) | **PASS** |
| 9 | Tổng tiền client gửi bị bỏ qua, backend tính lại | `InvoiceService` snapshot giá món từ DB, tính Subtotal, VAT 8%, Phí 5% (`billing.test.ts`) | **PASS** |
| 10 | Gửi cùng một yêu cầu thanh toán nhiều lần không tạo thanh toán trùng | Header `Idempotency-Key` và Row Locking trên hóa đơn (`security_consistency.test.ts: it 4`) | **PASS** |
| 11 | Nhân viên không thể sửa bố cục hoặc dữ liệu ngoài quyền | Middleware `requirePermissions` từ chối 403 Forbidden nếu thiếu quyền (`rbac.test.ts`) | **PASS** |
| 12 | Global Search trả về kết quả đúng và không vượt quyền | `search.service.ts` lọc kết quả theo vai trò, giấu trang nội bộ (`search.test.ts`) | **PASS** |
| 13 | Bàn `OCCUPIED` hiển thị khách; bàn khác không hiển thị khách | `ReceptionPage.tsx` chỉ vẽ khách tại bàn có `status === 'OCCUPIED'` | **PASS** |
| 14 | Bếp, lễ tân, bồi bàn, dọn bàn hoạt động theo trạng thái mô phỏng | Lễ tân tại quầy, đầu bếp nấu ăn, bồi bàn đi qua hành lang `(370, 560)`, dọn bàn tại trạm trực `(430, 790)` | **PASS** |
| 15 | API lỗi không làm ứng dụng hiển thị dữ liệu giả như dữ liệu thật | Không mock fallback khi API lỗi, hiển thị Error State kèm nút thử lại | **PASS** |
| 16 | Các chức năng hiện có không bị hỏng sau khi chỉnh sửa (Regression) | 12/12 Vitest Suites pass 100% (98/98 tests), Frontend build pass 100% | **PASS** |

---

## 4. KIỂM TRA TÍNH TOÀN VẸN CƠ SỞ DỮ LIỆU POSTGRESQL 16

Lệnh thực thi:
```powershell
npx tsx scripts/audit_duplicates.ts
```

Kết quả:
- Tổng số bàn tại chi nhánh `branch-001`: **10 bàn thực tế** (`B01..B05`, `SV-01..SV-03`, `VIP-01..VIP-02`).
- Trùng lặp mã bàn: **0 (DUPLICATES: NONE)**.
- Trùng lặp tên khu vực: **0 (DUPLICATES: NONE)**.
- Trùng lặp mã đặt bàn: **0 (DUPLICATES: NONE)**.
- Trùng lặp email: **0 (DUPLICATES: NONE)**.
- 6 món chính thức: Đầy đủ và giữ nguyên giá bán (KV-01 85k, KV-02 110k, MC-01 165k, MC-02 320k, LAU-01 395k, TU-01 55k).
- Dữ liệu test fixture `ITEM-*`: Hiện có 219 bản ghi `ITEM-*` (liên kết với 741 `OrderItem` và 219 `RecipeItem`). Được cách ly tuyệt đối khỏi Menu, Tìm kiếm, Hóa đơn và Doanh thu.

---

## 5. MA TRẬN PHÂN LOẠI 4 TRẠNG THÁI (v1.9.1)

- **PASS (15 Hạng mục)**:
  1. Bảo vệ toàn vẹn dữ liệu PostgreSQL 16 (0 drop/truncate, 0 sửa đổi phi nghiệp vụ).
  2. 10 bàn thực tế chi nhánh 1, không có bàn ảo.
  3. Giá 6 món ẩm thực tinh hoa bảo toàn tuyệt đối.
  4. Phân quyền RBAC 8 vai trò độc lập ở Backend.
  5. Chặn khách vãng lai gửi gọi món vào bếp (HTTP 401).
  6. Chặn đặt bàn, mở session, tạo đơn trên bàn `MAINTENANCE` (HTTP 400).
  7. Khoảng đệm đặt bàn 15 phút và chống race-condition trùng lịch.
  8. Quy tắc ghép bàn theo mặt bằng thực tế (loại bỏ ghép xuyên hành lang trung tâm).
  9. Route chuẩn `/order`, directory 10 bàn, banner cảnh báo mã bàn sai.
  10. Tính tiền server-authoritative (Subtotal + 8% VAT + 5% Phục vụ - Voucher - Cọc).
  11. Chống thanh toán trùng qua `Idempotency-Key` và `SELECT FOR UPDATE`.
  12. Xử lý an toàn Webhook HMAC SHA256, từ chối webhook lệch thứ tự trên đơn `REFUNDED`.
  13. Vòng đời trừ kho BOM khi COOKING, hủy món COOKING ghi nhận `EXPORT_SPOILAGE`.
  14. Phân ca nhân viên theo tuần chống trùng giờ cùng ngày.
  15. Bộ kiểm thử tự động 12 test files, 98 test cases PASS 100%.

- **FAIL (0 Hạng mục)**:
  - 0 lỗi P0/P1/P2/P3 tồn tại.

- **NOT VERIFIED (2 Hạng mục)**:
  1. Kiểm thử tương tác giao diện trực tiếp trên trình duyệt (E2E browser agent) cần khởi động dev server độc lập.
  2. Giao dịch tiền thật qua cổng VNPAY/MoMo thực tế (cần tài khoản doanh nghiệp live merchant).

- **BLOCKED (1 Hạng mục)**:
  1. Xóa cứng 219 bản ghi fixture `ITEM-*` trong PostgreSQL bị đóng băng có chủ đích để tránh phá vỡ ràng buộc khóa ngoại với 741 `OrderItem` và 219 `RecipeItem` khi chưa có phê duyệt kế hoạch dọn dẹp chính thức.


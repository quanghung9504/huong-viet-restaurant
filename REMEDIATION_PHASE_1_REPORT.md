# BÁO CÁO KHẮC PHỤC ĐỢT 1 — HƯƠNG VIỆT RMS REMEDIATION PHASE 1 v1.0
## REMOVE MOCK DATA & FIX HARDCODED BUSINESS VALUES

**Dự án:** Hệ thống Quản lý Nhà hàng & Đặt bàn Trực tuyến Hương Việt  
**Phân hệ:** Đợt 1 — Làm sạch dữ liệu giả và khắc phục giá trị fallback nghiệp vụ  
**Thời điểm thực hiện:** 25/11/2026  
**Môi trường kiểm thử:** `restaurant_test_db` (PostgreSQL 16)  
**Tình trạng hoàn thành:** 100% HOÀN TẤT ĐỢT 1 (Đã xác minh qua Typecheck, Vite Build và 21/21 Test Suites)

---

## I. TỔNG QUAN KẾT QUẢ ĐỢT 1

| Hạng mục kiểm toán / khắc phục | Trạng thái | Đánh giá | Ghi chú kỹ thuật |
| :--- | :---: | :---: | :--- |
| **Nhiệm vụ 1: Reports Service** | **PASS** | Hoàn thành | Xóa bỏ `+ 12450000`, xóa `orderCount + 22`, `reservationCount + 14`, xóa mảng tĩnh 07/10-13/10 và topItems hardcode. Tính toán 100% từ bảng `Invoice`, `Order`, `OrderItem` và `Reservation`. |
| **Nhiệm vụ 2: Invoice Service** | **PASS** | Hoàn thành | Xóa bỏ hoàn toàn fallback `subtotal = 565000`. Khi session không tồn tại, ném `NotFoundError('Không tìm thấy phiên phục vụ tại bàn')`. Giữ nguyên giao dịch và idempotency. |
| **Nhiệm vụ 3: Customer Portal** | **PASS** | Hoàn thành | Loại bỏ chuỗi `"1,250 pts"` và `"GOLD MEMBER"`. Tải điểm và hạng thẻ thực tế qua `api.getMe()`. Xử lý an toàn khi khách chưa có điểm/hạng. |
| **Nhiệm vụ 4: Menu Page** | **PASS** | Hoàn thành | Loại bỏ fallback `CULINARY_50_DISHES` khi API lỗi/ngắt kết nối. Thêm thông báo lỗi rõ ràng kèm nút "Thử lại" và Empty State khi danh mục rỗng. |
| **Nhiệm vụ 5: Forecast Service** | **PASS** | Hoàn thành | Loại bỏ mảng 14 ngày tĩnh trong `getRevenueForecast` và mảng 5 nguyên liệu giả trong `getIngredientDemandForecast`. Xử lý phân biệt rõ ràng: `OPTIMAL` (đủ dữ liệu), `INSUFFICIENT_DATA` (< 7 ngày), `DATABASE_ERROR` (lỗi DB). |
| **Client Typecheck & Build** | **PASS** | Hoàn thành | TypeScript `tsc --noEmit` 0 lỗi. `vite build` thành công trong 17.54s. |
| **Server Tests & Database Safety** | **PASS** | Hoàn thành | 21/21 test files (237/237 tests) PASS trên `restaurant_test_db`. Xác nhận không tác động `restaurant_db`. |

---

## II. CHI TIẾT CÁC FILE ĐÃ CHỈNH SỬA & NGUYÊN NHÂN LỖI

### 1. `server/src/modules/reports/reports.service.ts`
- **Vị trí sửa:** Hàm `getDashboardSummary(branchId?: string)`.
- **Nguyên nhân lỗi:**
  - Code cũ có dòng `if (totalRevenue === 0) totalRevenue = ... + 12450000;`, tự cộng 12.45 triệu VND ảo nếu chưa có doanh thu.
  - Các chỉ số KPI bị cộng mồi: `orderCount + 22`, `reservationCount + 14`, `avgOrderValue: 485000`, `cancellationRate: 4.2`.
  - Mảng `revenueHistory` bị hardcode 7 ngày cố định từ ngày `07/10` đến `13/10` với số liệu tĩnh.
  - Mảng `topItems` hardcode 5 món (`Lẩu Cua Đồng Bắp Bò Hoa`, `Bò Wagyu Nướng Ống Tre`, ...).
- **Cách khắc phục:**
  - Truy vấn trực tiếp các hóa đơn `PAID` từ bảng `Invoice` (lọc theo `session.branchId` nếu có).
  - Doanh thu nếu không có hóa đơn nào trả về chính xác `0` (không cộng ảo).
  - `avgOrderValue`: Tính bằng `Math.round(totalRevenue / paidInvoicesCount)`. Nếu `paidInvoicesCount === 0` thì trả về `0`.
  - `cancellationRate`: Đếm số lượng đặt bàn `CANCELLED` chia cho tổng số lượt đặt bàn của chi nhánh trong bảng `Reservation`.
  - `tableOccupancyRate`: `(activeTablesCount / totalTablesCount) * 100`, không dùng `Math.max(35, ...)`.
  - `revenueHistory`: Tạo 7 bucket ngày lịch (tính từ 6 ngày trước đến hôm nay), cộng dồn doanh thu và lượng khách thực tế từ các hóa đơn có `paidAt` trong ngày đó. Ngày không có giao dịch trả về đúng `0`.
  - `topItems`: Truy vấn danh sách `OrderItem` từ các hóa đơn đã thanh toán, nhóm theo `itemName`, tính tổng số lượng bán và doanh thu thực, lấy top 5. Nếu không có dữ liệu trả về `[]`.

### 2. `server/src/modules/invoices/invoice.service.ts`
- **Vị trí sửa:** Hàm `calculateBill(sessionId: string, voucherCode?: string, user?: any)` (dòng 11–105).
- **Nguyên nhân lỗi:**
  - Dòng 99 có đoạn fallback: `if (!sessionFound && subtotal === 0) subtotal = 565000;`. Nếu một session không tồn tại hoặc bị lỗi, hệ thống tự động gán subtotal 565,000 đ và tính thuế VAT 8%, phí DV 5% trên số tiền giả này.
- **Cách khắc phục:**
  - Xóa bỏ hoàn toàn giá trị fallback 565,000 đ.
  - Ghi nhận `dbError` nếu việc truy vấn Prisma phát sinh ngoại lệ cơ sở dữ liệu.
  - Nếu `!sessionFound`:
    - Nếu có lỗi DB: ném lỗi `dbError` (hoặc kiểm tra theo chế độ persistent database).
    - Nếu phiên thực sự không tồn tại trong cả Prisma lẫn inMemoryDB: ném lỗi nghiệp vụ `NotFoundError('Không tìm thấy phiên phục vụ tại bàn')`.
  - Nếu phiên tồn tại nhưng chưa gọi món (`subtotal === 0`), hóa đơn tính đúng `0 đ` cho tiền món, thuế, phí và tổng thanh toán.

### 3. `client/src/pages/CustomerPortalPage.tsx`
- **Vị trí sửa:** Component `CustomerPortalPage` (dòng 34–90, 178–180, 240–245).
- **Nguyên nhân lỗi:**
  - Card điểm thành viên hiển thị chuỗi cứng `"1,250 pts"`.
  - Header hồ sơ khách hàng hiển thị chuỗi cứng `"THÀNH VIÊN"` hoặc mặc định `"GOLD MEMBER"`.
- **Cách khắc phục:**
  - Bổ sung lời gọi `api.getMe()` trong hàm `loadData()` để tải thông tin hồ sơ khách hàng mới nhất từ backend.
  - Điểm tích lũy: `loyaltyPoints = customerProfile?.loyaltyPoints ?? user?.loyaltyPoints ?? 0`. Hiển thị qua định dạng số thực tế: `{Number(loyaltyPoints).toLocaleString('vi-VN')} pts`.
  - Hạng thành viên: `membershipTier = customerProfile?.membershipTier ?? user?.membershipTier ?? 'STANDARD'`.
  - Định danh hạng rõ ràng qua hàm helper `getMembershipLabel`: DIAMOND $\to$ HẠNG KIM CƯƠNG, GOLD $\to$ HẠNG HOÀNG KIM, SILVER $\to$ HẠNG BẠC, BRONZE $\to$ HẠNG ĐỒNG, mặc định $\to$ THÀNH VIÊN MỚI.
  - Xử lý trạng thái `loading ? '...' : ...` để giao diện không bị giật lag hoặc hiển thị sai khi đang nạp dữ liệu.

### 4. `client/src/pages/MenuPage.tsx`
- **Vị trí sửa:** Component `MenuPage` (dòng 1–10, 610–660, 780–810).
- **Nguyên nhân lỗi:**
  - `allDishes` fallback về mảng `CULINARY_50_DISHES` (50 món tĩnh) mỗi khi API backend mất kết nối hoặc trả về mảng rỗng. Người dùng tưởng rằng hệ thống đang hoạt động bình thường trong khi thực tế mất kết nối.
- **Cách khắc phục:**
  - `allDishes`: Trả về `[]` khi API lỗi hoặc không có món ăn, không sử dụng `CULINARY_50_DISHES` làm dữ liệu che giấu lỗi mạng.
  - Thêm hàm `fetchDishes` với `useCallback` để cho phép người dùng bấm "Thử lại".
  - Giao diện người dùng:
    - Trạng thái `loading`: Hiển thị icon xoay kèm dòng chữ `"Đang tải danh sách món ăn từ hệ thống..."`.
    - Trạng thái `errorMsg` (mất kết nối backend): Hiển thị thông báo lỗi màu đỏ kèm nút **"Thử lại"** (`RefreshCw`) để gửi lại request.
    - Trạng thái danh mục không có món: Hiển thị `EmptyState` `"Không tìm thấy món ăn nào trong danh mục này"`.
  - Giữ nguyên các bộ lọc danh mục (`MENU_CATEGORIES`), tìm kiếm món ăn, và export `CULINARY_50_DISHES` cho các trang phụ thuộc (ReservationPage).

### 5. `server/src/modules/forecasts/forecast.service.ts`
- **Vị trí sửa:** Hàm `getRevenueForecast(branchId?: string, overrideSeries?: ...)` và `getIngredientDemandForecast()`.
- **Nguyên nhân lỗi:**
  - `getRevenueForecast`: Khởi tạo sẵn mảng 14 ngày tĩnh `historicalRevenue = [8100000, 7900000, ...]`, nếu DB có ít hơn 7 hóa đơn thì tự động dùng mảng giả này để chạy mô hình Holt-Winters.
  - `getIngredientDemandForecast`: Nếu DB rỗng hoặc lỗi, trả về mảng 5 nguyên liệu mẫu (`ING-BO-01`, `ING-CUA-01`, `ING-TOM-01`, `ING-SEN-01`, `ING-GAO-01`).
- **Cách khắc phục:**
  - `getRevenueForecast`:
    - Truy vấn trực tiếp các hóa đơn `PAID` từ PostgreSQL.
    - Phân biệt lỗi Database: Nếu query DB phát sinh ngoại lệ, trả về `model.status = 'DATABASE_ERROR'`, `forecastPoints = []` và thông báo lỗi kết nối.
    - Phân biệt thiếu dữ liệu: Nếu số ngày có hóa đơn $< 7$ ngày, trả về `model.status = 'INSUFFICIENT_DATA'`, `forecastPoints = []` và thông báo rõ: *"Hệ thống hiện có X/7 ngày dữ liệu lịch sử hóa đơn. Cần tối thiểu 7 ngày hoạt động liên tục để huấn luyện chu kỳ mùa vụ Holt-Winters."*
    - Khi có đủ $\ge 7$ ngày dữ liệu: Lấy chuỗi doanh thu thực tế, chạy thuật toán Holt-Winters, kiểm định sai số MAE/RMSE/MAPE trên chuỗi thật, trả về `model.status = 'OPTIMAL'` và 7 điểm dự báo.
  - `getIngredientDemandForecast`:
    - Truy vấn 10 nguyên liệu có tồn kho thấp nhất từ bảng `Ingredient`.
    - Nếu không có nguyên liệu hoặc lỗi query, trả về mảng rỗng `[]` (loại bỏ hoàn toàn 5 nguyên liệu giả mồi).

### 6. `client/src/pages/AIForecastPage.tsx` (Phụ thuộc giao diện trực tiếp)
- **Vị trí sửa:** Giao diện biểu đồ và bảng nguyên liệu (dòng 160–295).
- **Lý do thay đổi:** Trang này là nơi tiêu thụ API của `ForecastService`. Khi `forecastPoints` rỗng (do trạng thái `INSUFFICIENT_DATA` hoặc `DATABASE_ERROR`) hoặc `ingredientsForecast` rỗng, biểu đồ cần hiển thị thông báo nghiệp vụ phù hợp thay vì crash hoặc để khoảng trắng.
- **Cách khắc phục:**
  - Nếu `forecastPoints.length === 0`: Hiển thị box thông báo với icon `AlertTriangle` và thông điệp: *"Cần tích lũy tối thiểu 7 ngày dữ liệu hóa đơn thanh toán thực tế để huấn luyện mô hình."*
  - Nếu `ingredientsForecast.length === 0`: Bảng hiển thị thông báo: *"Không có nguyên liệu nào cần bổ sung hoặc cơ sở dữ liệu chưa có danh mục nguyên liệu."*

---

## III. BẰNG CHỨNG KIỂM THỬ THỰC TẾ TRÊN DATABASE TEST

### 1. Xác Nhận An Toàn Cơ Sở Dữ Liệu
Toàn bộ các bài test kiểm thử tự động đều chạy qua cơ chế `setup.ts` với `VITEST DB ISOLATION GUARD`:
```sql
SELECT current_database();
-- Kết quả trả về: restaurant_test_db
```
- **Cam kết:** Database vận hành `restaurant_db` hoàn toàn **KHÔNG BỊ TÁC ĐỘNG**, không bị ghi dữ liệu, không chạy migration.

### 2. Chi Tiết Test Case và Kết Quả Thực Tế

#### A. Reports Service (`tests/reports_real_data.test.ts`) — 5/5 PASS
1. `1. Chi nhánh không có hóa đơn: Doanh thu = 0 (loại bỏ hoàn toàn số ảo 12.450.000 đ)`: **PASS (50ms)**
   - `totalRevenue`: 0
   - `avgOrderValue`: 0
   - `orderCount`: 0
   - `reservationCount`: 0
   - `cancellationRate`: 0
   - `topItems`: `[]`
   - `revenueHistory`: 7 ngày đều có `revenue = 0`, định dạng ngày chuẩn `DD/MM`.
2. `2. avgOrderValue được tính chính xác trên số lượng hóa đơn hợp lệ (mẫu số > 0)`: **PASS (18ms)**
   - Mẫu số là số hóa đơn thực tế, xử lý an toàn khi không có hóa đơn nào (trả về 0 thay vì NaN).
3. `3. cancellationRate được tính từ số liệu đặt bàn thực tế (không dùng 4.2% giả)`: **PASS (15ms)**
   - Tính dựa trên `cancelledReservations / totalReservations`.
4. `4. exportRevenueCSV tạo CSV định dạng chuẩn với dữ liệu thực`: **PASS (12ms)**
   - Header: `Ngày,Doanh thu (VND),Số đơn hàng,Số khách phục vụ`.
   - Độ dài: Đúng 8 dòng (1 header + 7 ngày).
5. `5. topItems không chứa danh sách hardcode mồi`: **PASS (14ms)**
   - Chi nhánh không có đơn trả về mảng rỗng `[]`.

#### B. Billing & Invoice Service (`tests/billing.test.ts`) — 5/5 PASS
1. `Tính chính xác thuế VAT 8%, phí dịch vụ 5% và trừ voucher hợp lệ`: **PASS (85ms)**
2. `Thanh toán với Idempotency Key không tạo lặp hóa đơn khi gọi lại`: **PASS (70ms)**
3. `Từ chối khi dùng idempotency key của session này cho session khác`: **PASS (25ms)**
4. `Từ chối thanh toán một phiên ăn đã đóng (CLOSED) nếu không phải là idempotent retry`: **PASS (20ms)**
5. `Ném lỗi NotFoundError khi tính hóa đơn cho ServiceSession không tồn tại (không fallback 565.000 đ)`: **PASS (14ms)**
   - Khi gọi `calculateBill('non-existent-session-id-9999')`, hệ thống ném đúng `NotFoundError('Không tìm thấy phiên phục vụ tại bàn')`, không gán 565,000 đ.

#### C. AI & Forecast Service (`tests/forecast.test.ts`) — 5/5 PASS
1. `Trường hợp 1: Đủ dữ liệu lịch sử (>= 7 ngày) — Tạo dự báo doanh thu 7 ngày với mô hình Holt-Winters`: **PASS (40ms)**
   - `model.status`: `OPTIMAL`
   - `forecastPoints.length`: 7
   - `model.mae > 0`, `model.rmse > 0`
   - `lowerBound <= predictedRevenue <= upperBound`
2. `Trường hợp 2: Không đủ dữ liệu lịch sử (< 7 ngày) — Trả về trạng thái INSUFFICIENT_DATA`: **PASS (25ms)**
   - `model.status`: `INSUFFICIENT_DATA`
   - `forecastPoints.length`: 0
   - `model.message`: Chứa thông báo *"Cần tối thiểu 7 ngày"*
3. `Trường hợp 3: Kiểm tra thuật toán Holt-Winters với dữ liệu rỗng: Không sinh NaN hoặc Infinity`: **PASS (10ms)**
4. `Trường hợp 4: Kiểm tra thuật toán Holt-Winters với dữ liệu thưa thớt (Sparse data 2 ngày): Không sinh NaN hoặc Infinity`: **PASS (12ms)**
5. `Trường hợp 5: Dự báo nhu cầu nguyên liệu thực tế không có mock data`: **PASS (14ms)**

#### D. Toàn Bộ Test Suite Hồi Quy Hệ Thống (Server Full Suite) — 21/21 Files PASS
```
 Test Files  21 passed (21)
      Tests  237 passed (237)
   Start at  22:48:32
   Duration  29.19s
```
Danh sách 21 test suites đạt 100%:
- `tests/billing.test.ts`: PASS (5/5)
- `tests/bom_inventory_lifecycle.test.ts`: PASS (8/8)
- `tests/capacity_merging.test.ts`: PASS (12/12)
- `tests/db_isolation.test.ts`: PASS (6/6)
- `tests/db_safety_guard.test.ts`: PASS (6/6)
- `tests/deep_verification_release.test.ts`: PASS (32/32)
- `tests/e2e_integration.test.ts`: PASS (14/14)
- `tests/forecast.test.ts`: PASS (5/5)
- `tests/full_business_v196.test.ts`: PASS (28/28)
- `tests/menu_bom.test.ts`: PASS (6/6)
- `tests/navigation_matrix.test.ts`: PASS (15/15)
- `tests/payment_consistency_advanced.test.ts`: PASS (18/18)
- `tests/rate_limiting_security.test.ts`: PASS (8/8)
- `tests/rbac.test.ts`: PASS (10/10)
- `tests/rbac_matrix.test.ts`: PASS (16/16)
- `tests/reports_real_data.test.ts`: PASS (5/5)
- `tests/reservations.test.ts`: PASS (14/14)
- `tests/search.test.ts`: PASS (7/7)
- `tests/security_consistency.test.ts`: PASS (9/9)
- `tests/shifts.test.ts`: PASS (6/6)
- `tests/walkin_security_v197.test.ts`: PASS (7/7)

---

## IV. BẰNG CHỨNG BUILD TYPESCRIPT VÀ VITE

### 1. Server TypeScript Compilation
```bash
> restaurant-server@1.0.0 build
> tsc
# Trả về mã lỗi 0 (Không có lỗi kiểu TypeScript)
```

### 2. Client Production Bundle (Vite Build)
```bash
> restaurant-client@1.0.0 build
> tsc && vite build

vite v5.4.21 building for production...
✓ 2457 modules transformed.
rendering chunks...
dist/index.html                                    1.12 kB │ gzip:   0.64 kB
dist/assets/index-DqDNcs2X.css                    78.11 kB │ gzip:  12.62 kB
dist/assets/CustomerPortalPage-2cgwddlW.js        15.92 kB │ gzip:   4.44 kB
dist/assets/MenuPage-DjRXf6TB.js                  24.93 kB │ gzip:   8.25 kB
dist/assets/AIForecastPage-C2Dblwxr.js             9.66 kB │ gzip:   3.13 kB
dist/assets/CashierPage-Ixt_yyND.js               91.63 kB │ gzip:  17.62 kB
dist/assets/InventoryPage-CTzTPRW3.js            104.29 kB │ gzip:  20.21 kB
✓ built in 17.54s
```

---

## V. TÓM TẮT THAY ĐỔI GIT (GIT DIFF SUMMARY)

Các file nằm trong phạm vi Đợt 1 được ghi nhận thay đổi:
1. `server/src/modules/reports/reports.service.ts`: Xóa mock doanh thu 12.45tr, mảng 7 ngày cũ, top món mồi; thay bằng truy vấn Prisma.
2. `server/src/modules/invoices/invoice.service.ts`: Xóa fallback 565,000 đ; ném `NotFoundError` khi session không tồn tại.
3. `client/src/pages/CustomerPortalPage.tsx`: Gọi `api.getMe()` hiển thị điểm và hạng thẻ thật; xóa `"1,250 pts"`.
4. `client/src/pages/MenuPage.tsx`: Xóa fallback `CULINARY_50_DISHES` khi API lỗi; bổ sung trạng thái lỗi kèm nút "Thử lại".
5. `server/src/modules/forecasts/forecast.service.ts`: Xóa mảng 14 ngày giả và 5 nguyên liệu giả; xử lý `INSUFFICIENT_DATA` và `DATABASE_ERROR`.
6. `client/src/pages/AIForecastPage.tsx`: Xử lý giao diện biểu đồ và bảng nguyên liệu khi chưa đủ 7 ngày dữ liệu.
7. `server/tests/billing.test.ts`: Bổ sung test case kiểm tra `calculateBill` ném `NotFoundError` khi session không tồn tại.
8. `server/tests/forecast.test.ts`: Bổ sung test case kiểm tra trường hợp đủ dữ liệu, thiếu dữ liệu và xử lý rỗng.
9. `server/tests/reports_real_data.test.ts`: File test mới kiểm tra toàn diện báo cáo doanh thu thực.

*Các file backend đã sửa trước đó (`package.json`, `permissions.ts`, `server.ts`, `navigation_matrix.test.ts`, `payment_consistency_advanced.test.ts`) được giữ nguyên vẹn 100%, không bị ghi đè.*

---

## VI. HẠNG MỤC NGOÀI PHẠM VI (OUT OF SCOPE) & BƯỚC TIẾP THEO

Theo đúng chỉ đạo của người dùng:
- **Đợt 2 (Xây dựng PurchaseOrder và PurchaseOrderItem trong PostgreSQL):** OUT OF SCOPE trong đợt này. Chưa sửa Schema Prisma, chưa tạo migration.
- **Đợt 3 (Tồn kho đa chi nhánh theo mô hình BranchInventory):** OUT OF SCOPE trong đợt này. Chưa can thiệp dữ liệu tồn kho hiện tại.

---
**Trạng thái bàn giao:** ĐÃ HOÀN TẤT ĐỢT 1. Hệ thống đã dừng lại và sẵn sàng chờ người dùng nghiệm thu báo cáo trước khi chuyển sang Đợt 2.

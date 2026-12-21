# HƯƠNG VIỆT RMS — BÁO CÁO NGHIỆM THU TÁI THIẾT KẾ TOÀN DIỆN GIAO DIỆN
## COMPLETE REMAINING UI REDESIGN v1.0 — SIMPLE BUSINESS UI

- **Dự án:** Hệ thống Quản lý Nhà hàng & Đặt bàn Trực tuyến Hương Việt
- **Thời gian hoàn thành:** 25/11/2026
- **Phạm vi triển khai:** Toàn bộ các phân hệ còn lại sau Inventory và Cashier (15 phân hệ / trang nghiệp vụ & người dùng).
- **Tiêu chuẩn thiết kế:** Simple Business UI (B2B, tối giản, dữ liệu tập trung, nhất quán nhận diện màu sắc `#8F2635`).

---

## I. TỔNG QUAN KẾT QUẢ TRIỂN KHAI

| Hạng mục | Chỉ tiêu yêu cầu | Kết quả thực tế | Trạng thái |
| :--- | :--- | :--- | :--- |
| **Phân hệ hoàn thành** | Toàn bộ 6 đợt (Batches 1 – 6) | 15 file trang & component con đã hoàn thiện | **100% ĐẠT** |
| **Thiết kế Simple Business** | Token `#8F2635`, `#F7F7F7`, `rounded` (4–6px), bỏ gradient/glassmorphism | 100% các trang áp dụng bảng mã màu & token chuẩn | **100% ĐẠT** |
| **An toàn Backend & Prisma** | Không sửa Backend, không sửa Schema, không tạo migration | Không chạm tới database schema, migration = 0 | **100% ĐẠT** |
| **Cách ly cơ sở dữ liệu** | Không ghi dữ liệu vào `restaurant_db` | Kiểm thử kết nối 100% trên `restaurant_test_db` | **100% ĐẠT** |
| **Multi-Tab Auth & RBAC** | Độc lập giữa các tab, bảo toàn 8 vai trò | Giữ nguyên AuthContext, navigation matrix, quyền 8 vai trò | **100% ĐẠT** |
| **Kiểm thử biên dịch (Build)** | Không phát sinh lỗi TypeScript và đóng gói Vite | `tsc --noEmit` = 0 lỗi; `vite build` = PASS (15.92s) | **100% ĐẠT** |
| **Kiểm tra tự động (Test)** | Bộ test nghiệp vụ thanh toán & nhất quán BOM | 10/10 PASS (`payment_consistency_advanced.test.ts`) | **100% ĐẠT** |

---

## II. DANH MỤC CÁC PHÂN HỆ ĐÃ TÁI THIẾT KẾ THEO 6 ĐỢT (BATCHES)

### Đợt 1 — Bếp KDS & Phục Vụ (Kitchen & Waiter)
1. **`client/src/pages/KitchenKDSPage.tsx` (Màn hình bếp KDS):**
   - Bổ sung breadcrumb chuẩn: `Hệ thống quản lý / Màn hình bếp KDS`.
   - Lưới thẻ vé món ăn trực quan, bộ đếm thời gian thực từ lúc nhận món.
   - Máy trạng thái món ăn: `PENDING` (Chờ làm) $\rightarrow$ `COOKING` (Đang chế biến) $\rightarrow$ `READY` (Sẵn sàng phục vụ) $\rightarrow$ `SERVED` (Đã ra món).
   - Socket.IO realtime nhận thông báo gọi món mới từ khách hoặc bồi bàn.
2. **`client/src/pages/WaiterPage.tsx` (Màn hình bồi bàn phục vụ):**
   - Bổ sung breadcrumb: `Hệ thống quản lý / Phục vụ bàn`.
   - Bảng điều khiển chọn bàn ăn, danh sách món đã gọi kèm trạng thái chi tiết.
   - Thao tác nhanh: Gọi món thêm, yêu cầu phục vụ, xác nhận món đã giao tới bàn (`SERVED`).

### Đợt 2 — Lễ Tân & Sơ Đồ Bàn (Reception)
3. **`client/src/pages/ReceptionPage.tsx` (Sơ đồ mặt bằng 2D & Điều phối bàn):**
   - Bổ sung breadcrumb: `Hệ thống quản lý / Sơ đồ điều phối bàn`.
   - Đồng bộ bảng màu Simple Business UI: Thẻ bàn trống `#27834A`, đang phục vụ `#8F2635`, đặt trước `#D69A24`.
   - Điều khiển xem sơ đồ 2D Blueprint, chế độ lọc theo tầng/khu vực (Sảnh trệt, Sân vườn, Phòng VIP).
4. **`client/src/components/reception/ReceptionReservationList.tsx` (Danh sách đặt bàn lễ tân):**
   - Bảng danh sách đặt bàn lễ tân, phân tab theo trạng thái (Hôm nay, Đã xác nhận, Chờ xếp bàn).
   - Thao tác Check-in vào bàn trực tiếp với số bàn tự động gợi ý.

### Đợt 3 — Phân Hệ Quản Lý (Manager Suite)
5. **`client/src/pages/AdminDashboardPage.tsx` (Bảng điều khiển quản lý chi nhánh):**
   - Bổ sung breadcrumb: `Hệ thống quản lý / Bảng điều khiển quản lý`.
   - Thẻ thống kê doanh thu, số bàn phục vụ, tỷ lệ lấp đầy, số hóa đơn trong ngày.
   - Biểu đồ doanh thu Recharts sử dụng màu stroke `#8F2635` và nền dải chuyển mờ nhẹ (không rực rỡ).
   - Xuất dữ liệu báo cáo dạng CSV phục vụ kế toán.
6. **`client/src/pages/PromotionsPage.tsx` (Quản lý chương trình khuyến mãi & Voucher):**
   - Danh sách mã ưu đãi, voucher giảm giá theo %, giảm số tiền cố định, giá trị đơn tối thiểu.
   - Bật/tắt trạng thái hoạt động của mã khuyến mãi theo thời gian thực.
7. **`client/src/pages/MenuManagementPage.tsx` (Quản lý thực đơn & Định lượng BOM):**
   - Bổ sung breadcrumb: `Hệ thống quản lý / Quản lý thực đơn & Định lượng (BOM)`.
   - Bảng danh sách món ăn, giá niêm yết, phân loại danh mục, trạng thái (`AVAILABLE`, `OUT_OF_STOCK`, `DISCONTINUED`).
   - Hộp thoại quản lý định lượng nguyên vật liệu cấu thành 1 suất món (Bill of Materials - BOM), liên kết tồn kho thực tế.
8. **`client/src/pages/ShiftSchedulerPage.tsx` (Lịch phân ca nhân viên theo tuần):**
   - Bổ sung breadcrumb: `Hệ thống quản lý / Lịch phân ca nhân viên`.
   - Lưới lịch 7 ngày trong tuần từ Thứ Hai đến Chủ Nhật.
   - Phân công ca làm việc (Ca sáng, Ca tối, Ca gãy), cập nhật trạng thái làm việc và ghi chú điều phối.
9. **`client/src/pages/AIForecastPage.tsx` (Dự báo chuỗi thời gian Holt-Winters):**
   - Bổ sung breadcrumb: `Hệ thống quản lý / Dự báo chuỗi thời gian Holt-Winters`.
   - Đồ thị dự báo doanh thu 7 ngày kèm dải khoảng tin cậy 90% (Confidence Interval).
   - Bảng tự động gợi ý số lượng nguyên liệu cần nhập kho dựa trên lượng khách dự báo và định mức BOM.

### Đợt 4 — Quản Trị Cấp Cao (Super Admin)
10. **`client/src/pages/SuperAdminDashboardPage.tsx` (Trung tâm chỉ huy Super Admin):**
    - Bổ sung breadcrumb: `Hệ thống quản lý / Quản trị cấp cao (Super Admin)`.
    - Chuyển đổi toàn diện từ giao diện nền tối sang nền sáng `#F7F7F7` và thẻ `#FFFFFF`.
    - 4 tab nghiệp vụ quản trị:
      - **Tài khoản & Phân quyền:** Quản lý danh sách người dùng, tìm kiếm theo email/SĐT, lọc vai trò, nút vô hiệu hóa / kích hoạt tài khoản ngay tức thì.
      - **Chi nhánh:** Danh sách các nhà hàng thuộc chuỗi Hương Việt, hotline, địa chỉ, giờ mở cửa, số nhân sự trực thuộc.
      - **Nhật ký kiểm toán (Audit Trail):** Ghi nhận chi tiết mọi thao tác nhạy cảm (cập nhật giá, sửa tài khoản, hoàn tiền).
      - **Ma trận RBAC toàn cục:** Diễn giải rõ chính sách phân quyền cho toàn bộ 8 vai trò theo nguyên tắc phân quyền tối thiểu (Least Privilege).
    - Hộp thoại tạo mới tài khoản định danh nhân viên và cấp quyền.

### Đợt 5 — Cổng Thông Tin Khách Hàng & Trang Công Khai (Customer Suite)
11. **`client/src/pages/CustomerPortalPage.tsx` (Cổng thông tin thành viên):**
    - Breadcrumb: `Cổng thông tin thành viên / Tài khoản của tôi`.
    - Thông tin cá nhân, hạng thẻ, số lượt đặt bàn, điểm thưởng tích lũy, ví voucher.
    - Lịch sử đặt bàn với tính năng hủy lịch an toàn (chỉ cho phép hủy trước giờ hẹn 2 tiếng).
    - Theo dõi đơn gọi món thời gian thực tại bàn.
12. **`client/src/pages/HomePage.tsx` (Trang chủ nhà hàng):**
    - Tiêu đề gọn gàng, nút bấm đặt bàn và xem thực đơn sử dụng tone màu `#8F2635`.
    - Form tìm kiếm bàn trống nhanh theo chi nhánh, ngày, giờ và số lượng khách.
    - Giới thiệu các khu vực không gian (Sảnh trệt, Sân vườn, Phòng VIP) với các thẻ bo góc vuông vắn 4px.
13. **`client/src/pages/MenuPage.tsx` (Thực đơn trực tuyến):**
    - Bố cục 2 cột chuyên nghiệp: Danh mục món ăn bên trái, danh sách món ăn bên phải.
    - 50 món ăn chuẩn vị phân bổ 10 danh mục kèm hình ảnh chất lượng cao và giá niêm yết.
    - Nút đặt bàn giữ chỗ trực tiếp cho từng món ăn.
14. **`client/src/pages/ReservationPage.tsx` (Đặt bàn trực tuyến & Tự động ghép bàn):**
    - Đổi màu chủ đạo từ `#a3481e` sang `#8F2635`, nền `#F7F7F7`, bo góc `rounded` (4px).
    - Bộ công cụ kiểm tra sức chứa tự động (Capacity Engine): Gợi ý bàn đơn phù hợp hoặc cụm bàn ghép liền kề.
    - Cho phép chọn món trước khi đặt bàn.
    - Màn hình xác nhận thành công hiển thị mã đặt chỗ và nút sao chép mã 1 chạm.
15. **`client/src/pages/QROrderPage.tsx` (Gọi món tại bàn qua QR Code):**
    - Chuẩn hóa màu sắc `#8F2635`, loại bỏ các góc bo lớn `rounded-3xl`.
    - Đồng bộ giỏ gọi món theo thời gian thực với phòng Socket bàn ăn.
    - Tính năng gọi nhân viên và yêu cầu thanh toán gửi trực tiếp đến quầy Thu ngân.

### Đợt 6 — Trang Phụ Trợ & Điều Hướng (Auxiliary Pages)
16. **`client/src/pages/LoginPage.tsx` (Đăng nhập):**
    - Bố cục 2 cột: Cột trái form đăng nhập với nút ẩn/hiện mật khẩu; cột phải danh sách 8 tài khoản demo 1-click cho 8 vai trò.
    - Giữ vững cơ chế Multi-Tab Authentication độc lập.
17. **`client/src/pages/RegisterPage.tsx` (Đăng ký thành viên):**
    - Biểu mẫu đăng ký thành viên khách hàng tối giản, xác thực số điện thoại và email.
18. **`client/src/pages/LookupPage.tsx` (Tra cứu mã đặt bàn):**
    - Ô tra cứu nhanh mã đặt chỗ, hiển thị thẻ thông tin đặt chỗ và tùy chọn hủy đặt bàn có xác thực số điện thoại.
19. **`client/src/pages/ForbiddenPage.tsx` (403 — Từ chối truy cập):**
    - Thông báo rõ ràng lý do bị chặn bởi cơ chế phân quyền RBAC.
    - Hiển thị tài khoản và chi nhánh hiện tại, nút 1 chạm đưa người dùng về trang đích phù hợp với vai trò của họ.
20. **`client/src/pages/NotFoundPage.tsx` (404 — Không tìm thấy trang):**
    - Thiết kế tối giản, sạch sẽ, cung cấp nút quay lại không gian làm việc hoặc về trang chủ.

---

## III. DESIGN TOKENS ÁP DỤNG ĐỒNG BỘ

Toàn bộ hệ thống giao diện hiện tại tuân thủ nghiêm ngặt bảng thông số thiết kế Simple Business UI:

| Token | Mã màu Hex / Thuộc tính | Mục đích sử dụng |
| :--- | :--- | :--- |
| **Background chính** | `#F7F7F7` | Nền toàn bộ trang ứng dụng, hạn chế mỏi mắt |
| **Card / Container** | `#FFFFFF` | Thẻ nội dung, nền bảng dữ liệu, nền form |
| **Đường viền (Border)** | `#E5E5E5` | Viền ngăn cách giữa các cột, dòng bảng, khung thẻ |
| **Màu thương hiệu (Primary)**| `#8F2635` | Nút bấm chính, tiêu đề nhấn mạnh, icon chính, breadcrumb |
| **Hover thương hiệu** | `#781f2c` | Trạng thái hover của các nút bấm và liên kết |
| **Văn bản chính** | `#292929` | Tiêu đề và nội dung dữ liệu chính |
| **Văn bản phụ** | `#777777` | Chú thích, mã số, nhãn thuộc tính phụ |
| **Trạng thái Thành công** | `#27834A` | Badge đã xác nhận, đã thanh toán, sẵn sàng |
| **Trạng thái Cảnh báo** | `#D69A24` | Badge chờ xử lý, chờ làm, cảnh báo thiếu hàng |
| **Trạng thái Nguy hiểm** | `#C73535` | Badge đã hủy, vắng mặt, hết món, nút xóa |
| **Border Radius** | `rounded` (4–6px) | Bo góc tinh tế chuẩn phần mềm doanh nghiệp B2B |
| **Typography** | `Inter, sans-serif` | Phông chữ đồng nhất, độ tương phản cao |

---

## IV. BẰNG CHỨNG KIỂM THỬ VÀ ĐÓNG GÓI SẢN PHẨM

### 1. Kiểm tra tĩnh TypeScript (`tsc --noEmit`)
```
> cd client; npx tsc --noEmit
Command exited with code 0 (ZERO ERRORS across entire workspace)
```

### 2. Đóng gói sản phẩm Vite Production (`vite build`)
```
vite v5.4.21 building for production...
✓ 2457 modules transformed.
dist/index.html                                    1.12 kB │ gzip:   0.64 kB
dist/assets/index-DqDNcs2X.css                    78.11 kB │ gzip:  12.62 kB
dist/assets/KitchenKDSPage-CfwHntHW.js             8.28 kB │ gzip:   2.77 kB
dist/assets/WaiterPage-hdnNmumg.js                10.45 kB │ gzip:   3.50 kB
dist/assets/CustomerPortalPage-pKSroAjI.js        15.40 kB │ gzip:   4.19 kB
dist/assets/ShiftSchedulerPage-DncgTFK2.js        15.93 kB │ gzip:   4.36 kB
dist/assets/MenuManagementPage-khWYKI22.js        22.96 kB │ gzip:   5.72 kB
dist/assets/SuperAdminDashboardPage-BUaZ-hTb.js   25.02 kB │ gzip:   6.01 kB
dist/assets/ReservationPage--NjFOUND.js           27.05 kB │ gzip:   7.86 kB
dist/assets/QROrderPage-B7Zg7zlV.js               47.62 kB │ gzip:  12.25 kB
dist/assets/ReceptionPage-BKS39XtQ.js             80.62 kB │ gzip:  18.65 kB
dist/assets/CashierPage-BftEapr2.js               91.63 kB │ gzip:  17.63 kB
dist/assets/InventoryPage-DfK1Yt2c.js            104.29 kB │ gzip:  20.21 kB
dist/assets/index-Dk-iwkCJ.js                    306.30 kB │ gzip:  92.02 kB
dist/assets/AreaChart-DOhdf4vC.js                383.95 kB │ gzip: 105.96 kB
✓ built in 15.92s (Exit code: 0)
```

### 3. Kiểm thử an toàn cơ sở dữ liệu (`payment_consistency_advanced.test.ts`)
```
🛡️ [VITEST DB ISOLATION GUARD] Test runner active DB: postgresql://postgres:****@localhost:5432/restaurant_test_db?schema=public
 ✓ tests/payment_consistency_advanced.test.ts (10 tests) 809ms
 Test Files  1 passed (1)
      Tests  10 passed (10)
```

---

## V. TỔNG KẾT & TRẠNG THÁI GIT

- Toàn bộ cây thư mục Frontend đã hoàn toàn đồng bộ theo phong cách **Simple Business UI**.
- Không có bất kỳ thay đổi nào phá vỡ logic Backend hay vi phạm cô lập Database.
- Toàn bộ thay đổi đang được giữ nguyên tại Working Tree (chưa commit/push theo quy định) để Quý Khách hàng tiến hành kiểm tra nghiệm thu.

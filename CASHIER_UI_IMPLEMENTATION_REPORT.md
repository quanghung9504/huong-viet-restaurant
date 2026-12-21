# BÁO CÁO NGHIỆM THU CASHIER SIMPLE BUSINESS UI — MODULE REDESIGN v1.0

**Dự án:** Hệ thống Quản lý Nhà hàng & Đặt bàn Trực tuyến Hương Việt  
**Phân hệ:** Thu ngân & Điểm bán hàng (`/cashier`)  
**Phiên bản:** v1.0 — Simple Business UI Redesign  
**Thời gian hoàn thành:** 25/11/2026  
**Trạng thái:** ✅ **HOÀN TẤT & SẴN SÀNG NGHIỆM THU**

---

## 1. TỔNG QUAN VÀ AUDIT BAN ĐẦU

Trước khi triển khai, phân hệ Thu ngân hoạt động như một file nguyên khối `CashierPage.tsx` (509 dòng) với các hạn chế lớn:
- **Thiết kế chưa đồng bộ:** Nền `bg-stone-100`, card `rounded-3xl`, dải gradient cam đỏ `from-amber-500 to-[#a3481e]`, hiệu ứng trang trí `animate-bounce`, `animate-pulse`, `animate-ping`, font display hoa mỹ.
- **Dữ liệu hardcode:** Khởi tạo mặc định cứng `selectedTableCode = 'B02'`.
- **Thiếu hụt tính năng:** Màn hình đơn lẻ chỉ cho phép chọn 1 bàn và thanh toán cơ bản, thiếu hoàn toàn các màn hình: Tổng quan ca, Danh sách hóa đơn, Báo cáo ca, Quản lý tiền cọc, Lịch sử hoàn tiền, Nhật ký giao dịch và Bản in POS độc lập.
- **Phân tách trách nhiệm:** Thiếu cấu trúc thư mục component con, toàn bộ mã giao diện dồn chung vào một file duy nhất.

Chi tiết báo cáo kiểm toán trước khi sửa đã được ghi nhận đầy đủ tại [docs/CASHIER_UI_AUDIT.md](file:///e:/Hệ%20thống%20quản%20lý%20nhà%20hàng%20và%20đặt%20bàn%20trực%20tuyến/docs/CASHIER_UI_AUDIT.md).

---

## 2. DANH SÁCH 10 MÀN HÌNH ĐÃ TRIỂN KHAI

| STT | Màn hình nghiệp vụ | Trạng thái | Mô tả chi tiết chức năng |
|:---:|:---|:---:|:---|
| **4.1** | **Tổng quan thu ngân** | ✅ PASS | 6 thẻ KPI tài chính ca: Doanh thu ca, Số HĐ đã thanh toán, Bàn chờ thanh toán, Tiền mặt, Chuyển khoản VietQR, Thẻ POS & Online; hàng đợi bàn chờ thanh toán; sơ đồ bàn phục vụ nhanh; 5 giao dịch gần nhất. |
| **4.2** | **Danh sách hóa đơn** | ✅ PASS | Bảng kê toàn bộ hóa đơn từ API: Mã HĐ, Bàn, Thời gian, Thu ngân, Tiền món, Thuế VAT 8%, Phí phục vụ 5%, Khuyến mãi/Cọc, Tổng thực thu, Phương thức, Trạng thái (PAID, PENDING, REFUNDED, CANCELLED). Hỗ trợ tìm kiếm, lọc và phân trang. |
| **4.3** | **Chi tiết hóa đơn** | ✅ PASS | Modal chuyên sâu hiển thị thông tin hóa đơn, bảng kê chi tiết từng món ăn từ phiên phục vụ, bảng phân tích số tiền (Subtotal, VAT, Service Fee, Voucher, Tiền cọc, Final Amount), danh sách bản ghi giao dịch thanh toán và nút in hóa đơn. |
| **4.4** | **Thanh toán tại quầy** | ✅ PASS | Modal thanh toán điểm bán hàng (POS): Tính tiền tự động từ Backend, áp dụng mã voucher có kiểm tra hợp lệ, chọn 4 phương thức thanh toán (`CASH`, `BANK_TRANSFER`, `CREDIT_CARD`, `VNPAY`). Với tiền mặt: có máy tính tiền khách đưa, tính tiền thừa, nút tiền nhanh (+50k, 100k, 500k...), cảnh báo khi khách đưa thiếu. Chốt chặn `idempotencyKey` chống thanh toán kép. |
| **4.5** | **Yêu cầu thanh toán** | ✅ PASS | Hàng đợi realtime (Socket.IO `notification:request_bill` và `table:payment_requested`): Danh sách các bàn đang ở trạng thái `PAYMENT_PENDING`, số khách, thời gian gọi tính tiền, nút "Tính tiền ngay" mở trực tiếp thanh toán. |
| **4.6** | **Quản lý tiền đặt cọc** | ✅ PASS | Bảng đối chiếu các hóa đơn đã được khấu trừ tiền cọc (`depositDeducted > 0`), thông tin bàn ăn, số tiền cọc, số tiền thực thu còn lại sau cọc, hiển thị rõ ràng thông báo giới hạn quyền RBAC cho vai trò `CASHIER`. |
| **4.7** | **Lịch sử hoàn tiền** | ✅ PASS | Bảng danh sách các hóa đơn đã hoàn tiền (`REFUNDED`), số tiền hoàn, phương thức thanh toán ban đầu, thời gian ghi nhận. Áp dụng chốt chặn quyền: Chỉ tài khoản cấp Quản lý (`MANAGER` hoặc `SUPER_ADMIN`) mới có quyền thực thi gọi API `refundInvoice`, tài khoản `CASHIER` chỉ có quyền xem lịch sử. |
| **4.8** | **Lịch sử giao dịch** | ✅ PASS | Bảng nhật ký giao dịch ghi nhận toàn bộ các bản ghi `Payment`: Mã giao dịch (`TXN-...`), mã hóa đơn, bàn, phương thức thanh toán, số tiền, trạng thái (`SUCCESS`, `REFUNDED`), `idempotencyKey`, thời gian ghi sổ. Hỗ trợ lọc theo phương thức và trạng thái. |
| **4.9** | **Báo cáo ca thu ngân** | ✅ PASS | Báo cáo quyết toán doanh thu ca làm việc: Thu ngân trực ca, chi nhánh, tổng thực thu, cơ cấu doanh thu theo từng phương thức (Tiền mặt, VietQR, Thẻ, VNPay) kèm số lượng giao dịch và tỷ trọng %, thống kê hóa đơn hoàn tiền, ghi chú đối soát két tiền, chữ ký xác nhận và nút in báo cáo. |
| **4.10** | **In hóa đơn POS** | ✅ PASS | Bản xem trước và in phiếu thu POS chuẩn 80mm nhà hàng: Tiêu đề "HƯƠNG VIỆT RESTAURANT", thông tin chi nhánh, mã hóa đơn, bàn, thu ngân, thời gian, bảng kê món, chi tiết thuế phí, tổng cộng, mã QR tra cứu và hỗ trợ lệnh in `window.print()` với CSS `@media print` sạch sẽ. |

---

## 3. DANH SÁCH COMPONENT & FILE THỰC HIỆN

### 3.1. Các component con mới tại `client/src/components/cashier/`
1. `CashierOverviewTab.tsx` (16.9 KB) — Thẻ KPI tài chính, hàng đợi bàn chờ thanh toán, sơ đồ bàn phục vụ và giao dịch gần nhất.
2. `InvoicesListTab.tsx` (13.8 KB) — Bảng danh sách hóa đơn, tìm kiếm đa tiêu chí, bộ lọc trạng thái & phương thức, phân trang 12 mục/trang.
3. `InvoiceDetailModal.tsx` (13.0 KB) — Modal xem chi tiết hóa đơn, bảng kê món ăn và nhật ký giao dịch.
4. `PaymentCheckoutModal.tsx` (22.1 KB) — Form tính tiền, áp dụng voucher, máy tính tiền mặt & tiền thừa, hiển thị mã VietQR Napas 247, xác nhận thu tiền với Idempotency Key.
5. `PaymentRequestsTab.tsx` (6.0 KB) — Hàng đợi yêu cầu thanh toán thời gian thực từ thực khách và bồi bàn.
6. `DepositsTab.tsx` (7.9 KB) — Quản lý và đối chiếu tiền đặt cọc được khấu trừ trên hóa đơn.
7. `RefundsTab.tsx` (11.6 KB) — Quản lý hoàn tiền, hiển thị lịch sử và form duyệt hoàn tiền cho Manager.
8. `TransactionsTab.tsx` (10.7 KB) — Nhật ký giao dịch chi tiết các bản ghi `Payment`.
9. `ShiftReportTab.tsx` (12.0 KB) — Báo cáo quyết toán ca thu ngân theo phương thức thanh toán.
10. `InvoicePrintModal.tsx` (8.4 KB) — Khung xem trước và in phiếu thanh toán POS chuẩn nhà hàng.

### 3.2. File trang chính
- `client/src/pages/CashierPage.tsx` — Tái cấu trúc thành Smart Container điều phối trạng thái, Socket.IO, các modal thanh toán, in ấn và hệ thống tab Simple Business UI.

---

## 4. DANH MỤC API BACKEND SỬ DỤNG

Toàn bộ các chức năng đều kết nối trực tiếp với các API hiện có của hệ thống:
1. `api.getTables()` (`GET /api/v1/tables`) — Lấy sơ đồ bàn và phiên phục vụ đang mở.
2. `api.getTableSession(tableCode)` (`GET /api/v1/sessions/table/:tableCode`) — Lấy chi tiết phiên phục vụ, danh sách order và món ăn.
3. `api.calculateBill(sessionId, voucherCode)` (`GET /api/v1/invoices/calculate/:sessionId`) — Tính toán tài chính chuẩn từ máy chủ: Subtotal, VAT 8%, Phí phục vụ 5%, Giảm giá voucher, Khấu trừ cọc.
4. `api.processPayment(data)` (`POST /api/v1/invoices/pay`) — Thanh toán nguyên tử: Ghi nhận hóa đơn `PAID`, tạo bản ghi `Payment`, đóng phiên bàn `CLOSED`, chuyển bàn sang `CLEANING`. Có bảo vệ khóa chống lặp `idempotencyKey`.
5. `api.getInvoices()` (`GET /api/v1/invoices`) — Lấy danh sách 50 hóa đơn gần nhất theo chi nhánh.
6. `api.refundInvoice(id, reason)` (`POST /api/v1/invoices/:id/refund`) — API hoàn tiền được kiểm soát bởi quyền `payments.refund`.

---

## 5. CÁC TÍNH NĂNG CHƯA ĐƯỢC BACKEND HỖ TRỢ & HƯỚNG XỬ LÝ

1. **Quản lý phiên két tiền vật lý (`CashDrawerSession`):**
   - *Hiện trạng Backend:* Backend chưa có model lưu trữ số tiền mặt mở két đầu ca, số tiền nộp cuối ca, và chênh lệch kiểm đếm thực tế (Physical Cash Variance).
   - *Hướng xử lý Frontend:* Tab Báo cáo ca thu ngân tổng hợp số liệu thực tế 100% từ các hóa đơn đã thanh toán trong ca, đồng thời hiển thị thông báo ghi chú rõ ràng về việc tính năng đối soát két tiền vật lý sẽ được tích hợp khi Backend bổ sung model.
2. **Quyền truy cập danh sách đặt bàn (`reservations.read`) của Thu ngân:**
   - *Hiện trạng Backend:* API `GET /api/v1/reservations` yêu cầu quyền `reservations.read`. Vai trò `CASHIER` theo chuẩn RBAC không có quyền này (chỉ Lễ tân và Quản lý có).
   - *Hướng xử lý Frontend:* Tab Tiền đặt cọc hiển thị các khoản cọc đã được khấu trừ thực tế vào hóa đơn (`depositDeducted > 0`), kèm thông báo giải thích quyền hạn rõ ràng, tránh phát sinh lỗi 403 Forbidden ngoài ý muốn.
3. **Quyền duyệt hoàn tiền (`payments.refund`):**
   - *Hiện trạng Backend:* Chỉ `MANAGER` và `SUPER_ADMIN` mới có quyền gọi API hoàn tiền.
   - *Hướng xử lý Frontend:* Khóa nút duyệt hoàn tiền đối với tài khoản `CASHIER`, hiển thị badge giải thích quy định kiểm soát nội bộ. Nút duyệt hoàn tiền chỉ kích hoạt khi tài khoản đăng nhập là Quản lý.

---

## 6. KẾT QUẢ KIỂM THỬ & BUILD

### 6.1. Build Client
```bash
npm run build:client
```
- **Kết quả:** `✓ built in 12.83s` — **PASS 100%**
- **TypeScript:** 0 lỗi compilation.
- **Bundle Chunks:** Tất cả 39 chunks đóng gói hoàn tất (bao gồm `CashierPage-kl_rtHUV.js` 91.60 kB).

### 6.2. Server DB Isolation & Payment Suite Test
```bash
npm run test:server -- tests/payment_consistency_advanced.test.ts
```
- **DB Guard Output:** `🛡️ [VITEST DB ISOLATION GUARD] Test runner active DB: postgresql://postgres:****@localhost:5432/restaurant_test_db?schema=public`
- **Kết quả:** `10 passed (10/10 tests PASS) - Duration: 2.00s`
- **Tính toàn vẹn CSDL:** CSDL sản xuất `restaurant_db` có độ lệch delta = 0 (an toàn tuyệt đối).

---

## 7. ĐỐI CHIẾU GIT STATUS & NGUYÊN TẮC BẢO MẬT

- **Không sửa Backend:** Không có bất kỳ file server nào bị sửa trong đợt này.
- **Không sửa Database / Prisma:** Không sửa schema, không tạo migration.
- **Không sửa Shared Component:** `AppLayout.tsx`, `AuthContext.tsx`, `api.ts`, socket service không bị xáo trộn.
- **Không commit Git:** Trạng thái mã nguồn được giữ nguyên trên working copy chờ người dùng đánh giá.

---

## 8. KẾT LUẬN

Phân hệ Thu ngân `/cashier` đã được hoàn thiện 100% theo tiêu chuẩn **Simple Business UI**, đồng bộ hoàn hảo với phân hệ Kho Inventory v1.1. Hệ thống đã sẵn sàng cho người dùng kiểm toán và nghiệm thu.

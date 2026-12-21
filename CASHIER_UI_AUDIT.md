# BÁO CÁO KIỂM TOÁN GIAO DIỆN & NGHIỆP VỤ PHÂN HỆ THU NGÂN (CASHIER UI AUDIT)

**Dự án:** Hệ thống Quản lý Nhà hàng & Đặt bàn Trực tuyến Hương Việt  
**Phân hệ:** Thu ngân & Điểm bán hàng (`/cashier`)  
**Phiên bản kiểm toán:** v1.0 — Read-Only Audit  
**Thời gian thực hiện:** 25/11/2026  
**Phương pháp:** Kiểm toán tĩnh mã nguồn (Static Code Analysis), đối chiếu luồng dữ liệu Backend, Prisma Schema và RBAC Matrix.

---

## 1. TỔNG QUAN HIỆN TRẠNG PHÂN HỆ THU NGÂN

Phân hệ Thu ngân hiện tại được triển khai tập trung trong một file đơn lẻ:
- **File chính:** `client/src/pages/CashierPage.tsx` (509 dòng).
- **Thư mục component con:** `client/src/components/cashier/` hiện tại **chưa tồn tại** (toàn bộ logic giao diện, bảng, modal, biên lai và form thanh toán dồn chung vào một file).
- **Route:** `/cashier` được khai báo trong `client/src/App.tsx`, bảo vệ bởi `ProtectedRoute` với danh sách quyền: `['SUPER_ADMIN', 'MANAGER', 'ADMIN', 'RESTAURANT_MANAGER', 'CASHIER']`.
- **Thanh điều hướng Sidebar:** Khai báo tại `client/src/config/navigationConfig.ts` mục `cashier_hub`, chỉ hiển thị cho người dùng có vai trò `CASHIER` (hoặc vai trò quản trị qua RBAC).

---

## 2. KIỂM TOÁN GIAO DIỆN HIỆN CÓ VS. TIÊU CHUẨN SIMPLE BUSINESS UI

| Yếu tố thiết kế | Hiện trạng tại `CashierPage.tsx` | Tiêu chuẩn Simple Business UI v1.0 | Đánh giá |
|:---|:---|:---|:---:|
| **Màu nền trang** | `bg-stone-100` (`#F5F5F4`) | Nền `#F7F7F7` | ❌ Lệch token |
| **Card & Container** | `rounded-3xl`, `shadow-sm`, `shadow-xl`, `border-stone-200` | Nền `#FFFFFF`, viền `#E5E5E5`, bo góc `rounded` (4–6px) | ❌ Quá bo tròn (3xl) |
| **Hệ màu chủ đạo** | Gradient cam đỏ `from-amber-500 to-[#a3481e]`, nút gradient `shadow-[#a3481e]/30` | Đỏ đô `#8F2635` (Primary), Chữ `#292929`, Phụ `#777777` | ❌ Lệch màu, dùng gradient |
| **Font chữ** | `font-display` kết hợp Tailwind mặc định | `Inter`, sans-serif, tiêu đề 20–22px, nội dung 13–14px | ❌ Font display không đồng bộ |
| **Biểu tượng** | Dùng icon Lucide nhưng kèm hiệu ứng `animate-bounce`, `animate-ping`, `animate-pulse` | Icon Lucide đơn sắc, kích thước 14–16px, không animation trang trí | ❌ Có animation trang trí |
| **Cấu trúc màn hình** | Giao diện thu ngân 1 màn hình đơn giản chỉ gồm chọn bàn và thanh toán | Đầy đủ 10 màn hình nghiệp vụ qua hệ thống tab nghiệp vụ rõ ràng | ❌ Thiếu 8/10 màn hình |

---

## 3. KIỂM TOÁN CÁC API BACKEND & KHẢ NĂNG ĐÁP ỨNG

### 3.1. Danh mục API hiện có trong hệ thống

| Tên hàm API trong `client/src/services/api.ts` | Endpoint Backend | Quyền hạn yêu cầu | Mục đích nghiệp vụ |
|:---|:---|:---|:---|
| `api.getTables(branchId?)` | `GET /api/v1/tables` | `tables.read` | Lấy danh sách bàn và trạng thái phục vụ |
| `api.getTableSession(tableCode)` | `GET /api/v1/sessions/table/:tableCode` | Công khai / Nhân viên | Lấy phiên phục vụ, danh sách order, món ăn |
| `api.calculateBill(sessionId, voucherCode?)` | `GET /api/v1/invoices/calculate/:sessionId` | Tùy chọn xác thực | Tính toán Subtotal, VAT (8%), Service Fee (5%), Voucher, Tiền cọc |
| `api.processPayment(data)` | `POST /api/v1/invoices/pay` | `payments.create` | Thanh toán hóa đơn, ghi nhận payment, đóng session, chuyển bàn sang `CLEANING` |
| `api.getInvoices()` | `GET /api/v1/invoices` | `invoices.read` | Lấy lịch sử 50 hóa đơn gần nhất theo chi nhánh |
| `api.refundInvoice(id, reason)` | `POST /api/v1/invoices/:id/refund` | `payments.refund` | Hoàn tiền hóa đơn (**Chỉ Manager/SuperAdmin**) |
| `api.requestPayment(sessionId)` | `POST /api/v1/sessions/:id/request-payment` | Khách/Nhân viên | Đổi trạng thái phiên sang `PAYMENT_PENDING` |
| `reconcilePayment(txCode)` *(backend có)* | `GET /api/v1/invoices/reconcile/:txCode` | `payments.read` | Đối soát giao dịch trực tuyến |

### 3.2. Đánh giá tính sẵn sàng của 10 màn hình

1. **Tổng quan thu ngân (Overview):**
   - *Khả năng đáp ứng:* **ĐẦY ĐỦ**.
   - *Nguồn dữ liệu:* Tính toán từ `api.getInvoices()` (doanh thu hôm nay, tiền mặt, chuyển khoản, số HĐ đã thanh toán) và `api.getTables()` (các bàn có phiên `PAYMENT_PENDING`).
2. **Danh sách hóa đơn (Invoices List):**
   - *Khả năng đáp ứng:* **ĐẦY ĐỦ**.
   - *Nguồn dữ liệu:* `api.getInvoices()`. Có đầy đủ `invoiceNumber`, `sessionId`, `subtotal`, `taxAmount`, `serviceFeeAmount`, `discountAmount`, `depositDeducted`, `finalAmount`, `status`, `paymentMethod`, `paidAt`, `createdAt`, `cashier`, `session.table`.
3. **Chi tiết hóa đơn (Invoice Detail):**
   - *Khả năng đáp ứng:* **ĐẦY ĐỦ**.
   - *Nguồn dữ liệu:* Xem từ hóa đơn đã tạo hoặc gọi `api.calculateBill(sessionId)` đối với bàn đang mở.
4. **Thanh toán (Payment / Checkout):**
   - *Khả năng đáp ứng:* **ĐẦY ĐỦ**.
   - *Nguồn dữ liệu:* `api.processPayment(...)` hỗ trợ `CASH`, `BANK_TRANSFER` (VietQR), `VNPAY`, `MOMO`, `CREDIT_CARD`, cùng khóa chống lặp `idempotencyKey`. Hỗ trợ tính tiền khách đưa và tiền thừa cho tiền mặt.
5. **Yêu cầu thanh toán (Payment Requests):**
   - *Khả năng đáp ứng:* **ĐẦY ĐỦ**.
   - *Nguồn dữ liệu:* Lọc từ `api.getTables()` các bàn có `session.status === 'PAYMENT_PENDING'`, cập nhật qua Socket.IO `table:payment_requested` và `notification:request_bill`.
6. **Quản lý tiền đặt cọc (Deposits):**
   - *Khả năng đáp ứng:* **ĐÁP ỨNG MỘT PHẦN (RBAC-AWARE)**.
   - *Nguồn dữ liệu:* 
     - Hóa đơn có trừ tiền cọc: Trường `depositDeducted > 0` trong `api.getInvoices()`.
     - Danh sách đặt bàn có đặt cọc: `api.getReservations()` yêu cầu quyền `reservations.read`. Tài khoản `CASHIER` đơn thuần **không có quyền** `reservations.read` (chỉ `MANAGER` và `SUPER_ADMIN` mới có). 
     - *Giải pháp:* Tab Đặt cọc sẽ ưu tiên hiển thị các khoản cọc đã đối chiếu và khấu trừ trên hóa đơn; nếu tài khoản có quyền Quản lý sẽ hiển thị thêm sổ cọc đặt bàn.
7. **Hoàn tiền (Refunds):**
   - *Khả năng đáp ứng:* **ĐÁP ỨNG MỘT PHẦN (RBAC-AWARE)**.
   - *Nguồn dữ liệu:* Hóa đơn có trạng thái `REFUNDED` trong `api.getInvoices()`. 
   - *Cơ chế phân quyền:* Backend chặn ở middleware `requirePermissions('payments.refund')`. Vai trò `CASHIER` không có quyền bấm duyệt hoàn tiền; chỉ `MANAGER` hoặc `SUPER_ADMIN` mới có quyền thực hiện. Frontend phải hiển thị rõ trạng thái quyền hạn, không cho phép Cashier tự tiện kích hoạt hành động ngoài quyền.
8. **Lịch sử giao dịch (Transactions):**
   - *Khả năng đáp ứng:* **ĐẦY ĐỦ**.
   - *Nguồn dữ liệu:* Mảng `payments` nhúng trong từng hóa đơn từ `api.getInvoices()`, bao gồm `transactionCode`, `amount`, `paymentMethod`, `status`, `idempotencyKey`, `createdAt`.
9. **Báo cáo ca thu ngân (Shift Report):**
   - *Khả năng đáp ứng:* **ĐÁP ỨNG TỔNG HỢP (AGGREGATED)**.
   - *Nguồn dữ liệu:* Tổng hợp chính xác từ các hóa đơn thực tế được lập trong ngày/ca của thu ngân.
   - *Điểm còn thiếu ở Backend:* Backend chưa có bảng lưu trữ phiên mở/đóng két tiền (`CashDrawerSession` với số dư đầu ca, số tiền kiểm đếm thực tế, độ chênh lệch tiền mặt). Frontend sẽ trình bày báo cáo doanh thu theo ca dựa trên số liệu thực tế, và ghi chú rõ chức năng kiểm đếm két tiền vật lý đang chờ backend hỗ trợ.
10. **In hóa đơn (Invoice Print):**
    - *Khả năng đáp ứng:* **ĐẦY ĐỦ**.
    - *Nguồn dữ liệu:* Bản in hóa đơn chuẩn mực theo thông tin nhà hàng, hóa đơn, món ăn, thuế VAT 8%, phí dịch vụ 5%, voucher và tiền cọc.

---

## 4. KIỂM TOÁN DỮ LIỆU MOCK, HARDCODE & LOCALSTORAGE

1. **Hardcode bàn mặc định:**
   - Dòng 24: `const [selectedTableCode, setSelectedTableCode] = useState('B02');` — Cần đổi thành chọn bàn đầu tiên có yêu cầu thanh toán hoặc bàn có khách mở phiên, tránh gán cứng `'B02'`.
2. **Dữ liệu giả trong Backend fallback:**
   - Trong `invoice.service.ts` dòng 99: `subtotal = 565000` (dùng cho demo fallback nếu phiên rỗng). Phía Frontend không phụ thuộc vào giá trị này nếu bàn chưa có món.
3. **Tránh lưu trữ nhạy cảm vào `localStorage`:**
   - Hệ thống xác thực đã chuyển hoàn toàn sang `sessionStorage` để bảo vệ đa tab độc lập. Giao diện thu ngân mới sẽ không ghi bất kỳ token hoặc dữ liệu hóa đơn nhạy cảm nào vào `localStorage`.

---

## 5. KẾ HOẠCH TỔ CHỨC CẤU TRÚC COMPONENT (`client/src/components/cashier/`)

Nhằm bảo đảm tính module hóa, sạch sẽ và dễ bảo trì, phân hệ Thu ngân sẽ được chia thành các component chuyên trách:

```
client/src/components/cashier/
├── CashierOverviewTab.tsx       # 4.1 Tổng quan chỉ số ca, doanh thu, thanh toán nhanh
├── InvoicesListTab.tsx          # 4.2 Danh sách hóa đơn, tìm kiếm, lọc trạng thái, phân trang
├── InvoiceDetailModal.tsx       # 4.3 Xem chi tiết hóa đơn, bảng kê món, thuế phí
├── PaymentCheckoutModal.tsx     # 4.4 Form thanh toán: Tiền mặt, VietQR, Thẻ, VNPay, tính tiền thừa
├── PaymentRequestsTab.tsx       # 4.5 Quản lý yêu cầu thanh toán từ bàn/nhân viên (Live Socket)
├── DepositsTab.tsx              # 4.6 Quản lý tiền cọc và đối chiếu hóa đơn
├── RefundsTab.tsx               # 4.7 Lịch sử hoàn tiền & kiểm soát quyền duyệt
├── TransactionsTab.tsx          # 4.8 Sổ nhật ký giao dịch thanh toán
├── ShiftReportTab.tsx           # 4.9 Báo cáo tổng kết ca thu ngân theo phương thức
└── InvoicePrintModal.tsx        # 4.10 Bản in hóa đơn thanh toán chuẩn POS
```

Trang cha `client/src/pages/CashierPage.tsx` sẽ đóng vai trò **Smart Container**:
- Quản lý state dữ liệu từ API (`tables`, `invoices`, `activeTab`, `selectedTable`).
- Quản lý Socket.IO realtime thông báo yêu cầu thanh toán.
- Điều phối mở các modal (Thanh toán, Chi tiết, Bản in).

---

## 6. KẾT LUẬN & ĐỀ XUẤT HÀNH ĐỘNG

- Kiểm toán cho thấy hệ thống API hiện tại **đáp ứng tốt** cho việc thiết kế lại toàn diện giao diện Thu ngân.
- Việc triển khai giao diện theo tiêu chuẩn **Simple Business UI** hoàn toàn nằm trong phạm vi frontend:
  - 10 component mới tại `client/src/components/cashier/`.
  - Thiết kế lại `client/src/pages/CashierPage.tsx`.
  - **Không can thiệp Backend**, **không sửa Database**, **không sửa Shared Layout**.
- Sẵn sàng tiến hành Giai đoạn Triển khai (Phase B).

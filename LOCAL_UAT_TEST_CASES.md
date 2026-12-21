# HƯƠNG VIỆT RMS — BỘ KỊCH BẢN KIỂM THỬ LOCAL UAT (TEST CASES)

Bộ kịch bản dưới đây bao phủ **8 vai trò chính thức**, **10 luồng nghiệp vụ end-to-end**, **bảo mật thanh toán Sandbox**, **Realtime Socket.IO**, và **cô lập đa chi nhánh (`HV-Q1` / `HV-Q3`)**.

---

## 1. Ma trận kiểm thử RBAC & Giao diện trình duyệt (8 vai trò + Khách công khai)

| ID | Vai trò / Tài khoản | Bước thực hiện trên trình duyệt (`http://localhost:5173`) | Kết quả kỳ vọng |
|---|---|---|---|
| `BR-00` | Public Guest (Chưa đăng nhập) | Mở `/`, `/menu`, `/reservation`, `/lookup` | Tải thực đơn thật từ PostgreSQL (`Bò Wagyu`, ...), 0 lỗi console/5xx. |
| `BR-01` | `SUPER_ADMIN` (`superadmin@huongviet.vn`) | Đăng nhập `/login` → kiểm tra trang đích `/super-admin` → điều hướng `/admin` | Vào đúng `/super-admin`, truy cập được `/admin`, 0 lỗi runtime/5xx. |
| `BR-02` | `MANAGER` (`manager.q1@huongviet.vn`) | Đăng nhập → `/admin` → `/inventory` → thử vào `/super-admin` | Vào `/admin`, `/inventory`; bị chặn chuyển hướng `/forbidden` khi vào `/super-admin`. |
| `BR-03` | `RECEPTIONIST` (`reception.q1@huongviet.vn`) | Đăng nhập → `/reception` → thử vào `/cashier` | Hiển thị sơ đồ bàn 2D & sổ đặt bàn; bị chặn `/cashier` (403). |
| `BR-04` | `WAITER` (`waiter.q1@huongviet.vn`) | Đăng nhập → `/waiter` → `/reception` → thử vào `/cashier` | Xem đơn & sơ đồ bàn; bị chặn `/cashier` (403). |
| `BR-05` | `CHEF` (`chef.q1@huongviet.vn`) | Đăng nhập → `/kitchen` → thử vào `/inventory` | Hiển thị màn hình Bếp KDS; bị chặn `/inventory` (403). |
| `BR-06` | `CASHIER` (`cashier.q1@huongviet.vn`) | Đăng nhập → `/cashier` → thử vào `/inventory` | Hiển thị POS & danh sách hóa đơn; bị chặn `/inventory` (403). |
| `BR-07` | `INVENTORY_MANAGER` (`inventory.q1@huongviet.vn`) | Đăng nhập → `/inventory` → `/admin/forecast` → thử vào `/cashier` | Quản lý kho, PO, kiểm kê, dự báo AI; bị chặn `/cashier` (403). |
| `BR-08` | `CUSTOMER` (`customer1@huongviet.vn`) | Đăng nhập → `/customer` → `/menu` → thử vào `/admin` | Vào cổng thành viên (GOLD, 250 điểm); bị chặn `/admin` (403). |

---

## 2. Kịch bản 10 luồng nghiệp vụ End-to-End + Bảo mật thanh toán & Realtime

| ID | Luồng nghiệp vụ | Các bước chính & Điều kiện biên | Xác minh PostgreSQL (`restaurant_local_db`) |
|---|---|---|---|
| `WF01` | Đặt bàn → Tra cứu → Xác nhận → Check-in | Khách tạo đặt bàn `VIP-02` → tra cứu `/lookup/:code` → thử hủy bằng 4 số cuối (`4567`) bị chặn (`DEF-SEC-05`) → Lễ tân Q1 xác nhận `CONFIRMED` & `check-in`. | `Reservation.status = CHECKED_IN`, sinh `ServiceSession` mới liên kết `reservationId`. |
| `WF02` | Walk-in → Mở phiên → Gọi món | Phục vụ Q1 mở bàn trống `B05` → tạo đơn hàng món `MNU-002` (Bò Wagyu). | `ServiceSession` OPEN + `Order` + `OrderItem(PENDING)` lưu bền vững. |
| `WF03` | QR Ordering tại bàn | Khách hàng sở hữu phiên (`customer2`) tra cứu phiên bàn `B02` → gửi gọi món bổ sung `MNU-011`. | `Order` mới gắn đúng `sessionId = sess-uat-q1-active`. |
| `WF04` | Bếp KDS & Trừ kho BOM đúng 1 lần | Bếp trưởng Q1 chuyển `PENDING -> COOKING -> READY`; Phục vụ Q1 chuyển `READY -> SERVED`. | `BranchInventory(HV-Q1, ING-001)` giảm **chính xác 0.2500 kg** (trừ đúng 1 lần duy nhất, `DEF-INV-01`). |
| `WF05` | Thu ngân POS & Kiểm soát Checkout | (1) Thanh toán phiên còn món `PENDING` bị chặn `400` (`DEF-POS-01`); (2) Voucher hết lượt `EXHAUSTED100` bị chặn `400`; (3) Thanh toán `sess-uat-q1-ready-pay` với `WELCOME50K` thành công. | `Invoice.status = PAID`, `ServiceSession = CLOSED`, `RestaurantTable(SV-02) = CLEANING`, `VoucherUsage` được ghi nhận. |
| `WF06` | Hoàn tiền & AuditLog nguyên tử | Thu ngân Q1 gọi `/refund` bị chặn `403`; Quản lý Q1 hoàn tiền `INV-UAT-Q1-PAID` thành công `200`. | `Invoice.status = REFUNDED`, `Payment.status = REFUNDED`, bản ghi `AuditLog(REFUND_INVOICE)` tồn tại. |
| `WF07` | Phiếu mua hàng (PO) Four-Eyes & Nhập kho nhiều đợt | Thủ kho Q1 tự duyệt `PO-UAT-Q1-SUBMITTED` bị chặn `403` (`DEF-SEC-06`) → Quản lý Q1 duyệt `APPROVED` → Thủ kho nhận đợt 1 (`4kg`) & đợt 2 (`6kg`). | `PurchaseOrder.status = COMPLETED`, `BranchInventory` tăng đủ `+10kg`, `InventoryMovement(IMPORT)` ghi đầy đủ. |
| `WF08` | Kiểm kê kho (Stocktake) Four-Eyes L1 & L2 | Thủ kho nộp `STK-UAT-Q1-COUNTING` → Quản lý Q1 duyệt L1 → Quản lý Q1 tự finalize bị chặn (`400`) → Super Admin finalize L2 thành công. | `StocktakeSession.status = FINALIZED`, gỡ Operational Freeze chi nhánh Q1. |
| `WF09` | Cô lập đa chi nhánh (`HV-Q1` vs `HV-Q3`) | Quản lý Q1 thử duyệt `PO-UAT-Q3-SUBMITTED` (`403`), duyệt `STK-UAT-Q3-SUBMITTED` (`403`); Lễ tân Q1 query `?branchId=branch-002` không trả về bản ghi Q3. | Không có bản ghi nào của `branch-002` bị sửa đổi hay rò rỉ. |
| `WF10` | Báo cáo, Dự báo AI & Xuất CSV | Quản lý Q1 gọi `/reports/summary`, `/forecasts/revenue`, `/reports/export-csv?type=revenue`. | Trả về `200 OK` với dữ liệu tổng hợp trực tiếp từ `restaurant_local_db`. |
| `WF11` | Bảo mật Thanh toán Sandbox (Wave 1) | (1) Webhook sai chữ ký HMAC bị chặn `400`; (2) Webhook hợp lệ thử hồi sinh `TXN-UAT-Q1-FAILED` bị chặn `400` (`C-2`); (3) Quản lý Q3 reconcile giao dịch Q1 bị chặn `403` (`E-2`). | `Payment(TXN-UAT-Q1-FAILED)` vẫn nguyên trạng `FAILED`, `Invoice` không đổi trạng thái. |
| `WF12` | Realtime Socket.IO Auth | (1) Handshake với JWT giả bị từ chối (`DEF-SEC-09`); (2) Bếp trưởng Q1 kết nối thành công với JWT thật. | Kết nối hợp lệ hoạt động ổn định tại `http://localhost:5000`. |

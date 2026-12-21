# CHECKPOINT 4.3 — BÁO CÁO TÁI NGHIỆM THU TOÀN DIỆN 31 KỊCH BẢN UAT
# (FINAL UAT RE-ACCEPTANCE REPORT — 100% PASS ACHIEVED)
## DỰ ÁN: HỆ THỐNG QUẢN LÝ NHÀ HÀNG & ĐẶT BÀN TRỰC TUYẾN HƯƠNG VIỆT RMS

**Ngày tái nghiệm thu:** 29/11/2026  
**Chế độ thực thi:** FULL RE-ACCEPTANCE ON TEST DATABASE  
**Cơ sở dữ liệu kiểm thử:** `restaurant_test_db` (PostgreSQL 16, Port 5432)  
**Backend Server:** `http://localhost:5000` (Node.js Express TypeScript, Socket.IO)  
**Frontend Client:** `http://localhost:5173` (React 18 Vite Tailwind CSS)  
**Tình trạng khuyết tật DEF-01:** ĐÃ KHẮC PHỤC HOÀN TOÀN & XÁC MINH 100%  

---

## 1. TỔNG KẾT KẾT QUẢ TÁI NGHIỆM THU (RE-ACCEPTANCE SUMMARY)

Sau khi triển khai và kiểm chứng bản vá **DEF-01**, toàn bộ 31 kịch bản kiểm thử chấp nhận người dùng (User Acceptance Test - UAT) thuộc 5 nhóm phân hệ cốt lõi đã được tái nghiệm thu đầy đủ trên môi trường `restaurant_test_db`.

| Chỉ số UAT | Trước bản vá (Checkpoint 4.2) | Sau bản vá (Checkpoint 4.3) | Chuyển dịch | Đánh giá |
| :--- | :---: | :---: | :---: | :--- |
| **Tổng số kịch bản UAT** | **31** | **31** | — | Toàn bộ 5 phân hệ cốt lõi |
| **Kịch bản đã thực thi (EXECUTED)** | **31 (100%)** | **31 (100%)** | — | 100% kịch bản đã chạy thực tế |
| **Kịch bản ĐẠT (PASS)** | **30 (96.77%)** | **31 (100%)** | **+1 (TC-RES-06)** | **HOÀN HẢO 100% PASS** |
| **Kịch bản KHÔNG ĐẠT (FAIL)** | **1 (3.23%)** | **0 (0%)** | **-1 (Triệt tiêu lỗi)** | **KHÔNG CÒN LỖI TỒN TẠI** |
| **Kịch bản BỊ CHẶN (BLOCKED)** | **0 (0%)** | **0 (0%)** | — | Không có kịch bản bị chặn |
| **Kịch bản CHƯA CHẠY (NOT EXECUTED)** | **0 (0%)** | **0 (0%)** | — | Không bỏ sót kịch bản nào |

---

## 2. MA TRẬN KẾT QUẢ TÁI NGHIỆM THU 31 KỊCH BẢN (FINAL ACCEPTANCE MATRIX)

### NHÓM A: MULTI-TAB AUTHENTICATION & SESSION ISOLATION (5/5 PASS — 100%)

| Mã test | Mô tả kịch bản kiểm thử | Vai trò thực hiện | Trạng thái | Bằng chứng kiểm chứng |
| :--- | :--- | :--- | :---: | :--- |
| **TC-AUTH-01** | Đăng nhập song song 7 vai trò trên 7 tab độc lập | Admin, Manager, Cashier, Waiter, Chef, Stockkeeper, Customer | **PASS** | 7 tab duy trì token và profile riêng biệt trong `sessionStorage`, không bị đè token chéo |
| **TC-AUTH-02** | F5 / Reload trang giữ nguyên phiên đăng nhập | Waiter, Chef, Cashier | **PASS** | Session phục hồi đầy đủ từ `sessionStorage`, người dùng không bị đẩy về `/login` |
| **TC-AUTH-03** | Đăng xuất trên 1 tab không ảnh hưởng tab khác | Cashier (Tab 3 logout) | **PASS** | Tab 3 về `/login`; Tab 4 (Waiter) và Tab 5 (Chef) vẫn gọi API thành công với token cũ |
| **TC-AUTH-04** | Kiểm tra lưu trữ token an toàn trong trình duyệt | 7 vai trò | **PASS** | `localStorage` sạch sẽ (null), token chỉ lưu trong `sessionStorage` của từng tab riêng |
| **TC-AUTH-05** | Token giả mạo / hết hạn xử lý an toàn | Bất kỳ | **PASS** | Backend trả về HTTP 401 Unauthorized, client tự động xóa session và chuyển về `/login` |

---

### NHÓM B: RBAC & BRANCH DATA ISOLATION (6/6 PASS — 100%)

| Mã test | Mô tả kịch bản kiểm thử | Vai trò thực hiện | Trạng thái | Bằng chứng kiểm chứng |
| :--- | :--- | :--- | :---: | :--- |
| **TC-RBAC-01** | Waiter truy cập tài nguyên bị cấm (Kho, Hóa đơn) | Waiter (`phucvu`) | **PASS** | Bị từ chối HTTP 403 Forbidden khi tạo PO, tạo phiếu kiểm kê, hoặc xem báo cáo |
| **TC-RBAC-02** | Cách ly dữ liệu chi nhánh (Branch Data Isolation) | Manager Q1 (`quanly`) | **PASS** | Không thể đọc hoặc can thiệp dữ liệu tồn kho, đơn mua, đơn hàng của chi nhánh Q3 (403) |
| **TC-RBAC-03** | Cách ly WebSocket / Socket.IO theo chi nhánh | Staff Q1 (`phucvu`) | **PASS** | Bị từ chối khi tìm cách tham gia socket room của bếp chi nhánh Q3 (`room_kitchen_branch-002`) |
| **TC-RBAC-04** | Khách hàng truy cập endpoint nội bộ (Bếp, Kho, POS) | Customer (`khachhang`) | **PASS** | Bị chặn toàn diện (HTTP 403) khi truy cập API bếp, kho nguyên liệu hoặc thanh toán |
| **TC-RBAC-05** | Super Admin truy cập toàn quyền liên chi nhánh | Super Admin (`admin`) | **PASS** | Xem và quản trị đầy đủ dữ liệu cả 2 chi nhánh HV-Q1 và HV-Q3 (HTTP 200 OK) |
| **TC-RBAC-06** | Leo thang đặc quyền (Privilege Escalation Prevention) | Waiter (`phucvu`) | **PASS** | Tự cấp quyền ADMIN hoặc tự gán quyền duyệt đơn bị Backend từ chối nghiêm ngặt (HTTP 403) |

---

### NHÓM C: ĐẶT BÀN, ĐÓN TIẾP, ORDER & BẾP KDS (6/6 PASS — 100%)

| Mã test | Mô tả kịch bản kiểm thử | Vai trò thực hiện | Trạng thái | Bằng chứng kiểm chứng |
| :--- | :--- | :--- | :---: | :--- |
| **TC-RES-01** | Khách hàng đặt bàn trực tuyến qua Web Portal | Customer (`khachhang`) | **PASS** | Mã đặt bàn `RES-YYYYMM-XXXX`, lưu thành công DB với trạng thái `CONFIRMED` |
| **TC-RES-02** | Lễ tân đón tiếp, Check-in khách và mở bàn | Receptionist / Waiter | **PASS** | Bàn chuyển sang `OCCUPIED`, mở phiên dịch vụ `ServiceSession` thành công |
| **TC-RES-03** | Bồi bàn tạo Order tại bàn cho khách | Waiter (`phucvu`) | **PASS** | Đơn hàng ghi nhận các món với trạng thái `PENDING` thành công |
| **TC-RES-04** | Đồng bộ đơn hàng tức thời lên màn hình Bếp (KDS) | Kitchen Staff (`bep`) | **PASS** | KDS hiển thị tức thì các món cần chế biến theo đúng thứ tự và thời gian qua Socket.IO |
| **TC-RES-05** | Bếp tiếp nhận nấu món (Trừ kho tự động BOM) | Kitchen Staff (`bep`) | **PASS** | Món chuyển `COOKING`, trừ kho `BranchInventory`, phát sinh log `EXPORT_RECIPE` |
| **TC-RES-06** | **Bếp báo món xong (`READY`) & Waiter phục vụ (`SERVED`)** | **Chef & Waiter** | **PASS** | **ĐÃ GIẢI QUYẾT TRIỆT ĐỂ DEF-01:** Chef chuyển `READY` (200 OK). Waiter chuyển `SERVED` thành công (200 OK), DB cập nhật `servedAt`, Order đồng bộ `SERVED` |

---

### NHÓM D: QUẢN LÝ KHO, ĐƠN MUA HÀNG, BOM & KIỂM KÊ (8/8 PASS — 100%)

| Mã test | Mô tả kịch bản kiểm thử | Vai trò thực hiện | Trạng thái | Bằng chứng kiểm chứng |
| :--- | :--- | :--- | :---: | :--- |
| **TC-INV-01** | Thủ kho tạo đơn mua hàng (Purchase Order) | Stockkeeper (`kho`) | **PASS** | Tạo PO thành công với trạng thái `PENDING_APPROVAL` |
| **TC-INV-02** | Dual 4-Eyes Cấp 1: Phê duyệt đơn mua hàng | Stockkeeper & Manager | **PASS** | Thủ kho tự duyệt đơn mua bị chặn 403. Quản lý chi nhánh duyệt thành công (`APPROVED`) |
| **TC-INV-03** | Nhập kho nguyên liệu và cập nhật số dư kho tức thời | Stockkeeper (`kho`) | **PASS** | Nhập kho nguyên tử, tồn kho tăng chính xác, ghi nhận log `IMPORT` |
| **TC-INV-04** | Độ chính xác tính toán số thập phân (Decimal Precision) | Kitchen / Inventory | **PASS** | Khấu trừ BOM: $1.5000\text{ kg} \times 3 = 4.5000\text{ kg}$ chính xác tuyệt đối |
| **TC-INV-05** | Hủy món đang nấu và hạch toán hao hụt | Kitchen Staff (`bep`) | **PASS** | Món chuyển sang `CANCELLED`, hệ thống tự động ghi nhận phiếu xuất hủy `EXPORT_SPOILAGE` |
| **TC-INV-06** | Đóng băng vận hành kho khi kiểm kê (Freeze) | Stockkeeper (`kho`) | **PASS** | Khi phiếu kiểm kê ở trạng thái `COUNTING`, mọi thao tác nhập/xuất kho bị chặn HTTP 400 |
| **TC-INV-07** | Dual 4-Eyes Cấp 1 & Cấp 2 trong kiểm kê kho | Stockkeeper, Manager, Admin | **PASS** | Người tạo không thể tự duyệt (Cấp 1), người duyệt không thể tự chốt số liệu (Cấp 2) |
| **TC-INV-08** | Chốt sổ kiểm kê và điều chỉnh tồn kho tự động | Super Admin (`admin`) | **PASS** | Cân bằng tồn kho chênh lệch thành công, ghi log `ADJUSTMENT`, trạng thái chuyển `POSTED` |

---

### NHÓM E: THU NGÂN, POS, THANH TOÁN, HÓA ĐƠN & BÁO CÁO (6/6 PASS — 100%)

| Mã test | Mô tả kịch bản kiểm thử | Vai trò thực hiện | Trạng thái | Bằng chứng kiểm chứng |
| :--- | :--- | :--- | :---: | :--- |
| **TC-POS-01** | Thu ngân in hóa đơn tạm tính (Provisional Bill) | Cashier (`thungan`) | **PASS** | Tạm tính chính xác: Tiền món + VAT 8% + Phí dịch vụ 5% chính xác từng đồng |
| **TC-POS-02** | Áp dụng mã giảm giá / Voucher khuyến mãi | Cashier (`thungan`) | **PASS** | Áp dụng voucher giảm giá thành công, kiểm tra hạn mức chi tiêu tối thiểu |
| **TC-POS-03** | Thanh toán tiền mặt với khóa Idempotency Key | Cashier (`thungan`) | **PASS** | Gửi liên tiếp 2 request thanh toán cùng key, DB chỉ ghi nhận đúng 1 giao dịch duy nhất |
| **TC-POS-04** | Xuất hóa đơn VAT chính thức (Official Invoice) | Cashier (`thungan`) | **PASS** | Hóa đơn chuyển trạng thái `PAID`, lưu trữ đầy đủ chi tiết thuế và dòng thanh toán |
| **TC-POS-05** | Đóng phiên phục vụ bàn và giải phóng bàn | Cashier & Waiter | **PASS** | Phiên dịch vụ đóng `CLOSED`, bàn chuyển `OCCUPIED` → `CLEANING` → `AVAILABLE` |
| **TC-POS-06** | Xem và đối soát báo cáo doanh thu cuối ngày | Manager / Cashier | **PASS** | `GET /api/v1/reports/summary` hiển thị doanh thu tức thời khớp chính xác với hóa đơn |

---

## 3. KẾT LUẬN NGHIỆM THU CUỐI CÙNG

Hệ thống Quản lý Nhà hàng & Đặt bàn Trực tuyến Hương Việt RMS đã hoàn thành xuất sắc toàn bộ 31 kịch bản kiểm thử chấp nhận người dùng với **tỷ lệ đạt tuyệt đối 100% (31/31 PASS)**.

Khuyết tật duy nhất trước đây (**DEF-01**) đã được khắc phục hoàn hảo và được kiểm chứng độc lập cả qua Unit/Integration Test Suite và Live API Execution trên Test Database. Toàn bộ các chốt chặn an toàn về bảo mật phiên, phân quyền RBAC, tính toàn vẹn kho và độ chính xác tài chính đều hoạt động chuẩn xác theo thiết kế.

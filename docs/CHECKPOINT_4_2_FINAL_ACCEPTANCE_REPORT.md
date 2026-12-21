# CHECKPOINT 4.2 — BÁO CÁO NGHIỆM THU TỔNG THỂ TOÀN DIỆN
# (FINAL ACCEPTANCE REPORT)
## DỰ ÁN: HỆ THỐNG QUẢN LÝ NHÀ HÀNG & ĐẶT BÀN TRỰC TUYẾN HƯƠNG VIỆT RMS

**Phiên bản kiểm thử:** Checkpoint 4.2  
**Môi trường thực thi:** `restaurant_test_db` (PostgreSQL 16, Port 5432)  
**Base Git Commit:** `6a0d1aaf520f82e7ece20022e77027ae47aad694`  
**Ngày thực hiện:** 28/11/2026  
**Chế độ:** Controlled Acceptance Execution — Strict Physical DB Guard

---

## 1. TỔNG QUAN KẾT QUẢ NGHIỆM THU

Trong khuôn khổ Checkpoint 4.2, toàn bộ 31 kịch bản kiểm thử chấp nhận người dùng (User Acceptance Test - UAT) thuộc 5 phân hệ cốt lõi đã được thực thi đầy đủ 100% trên môi trường cô lập tuyệt đối `restaurant_test_db`.

### 1.1 Thống kê kết quả

| Chỉ số | Số lượng | Tỷ lệ (%) | Ghi chú |
| :--- | :--- | :--- | :--- |
| **Tổng số kịch bản UAT** | **31** | **100%** | Theo danh mục `CHECKPOINT_4_1_MANUAL_TEST_CASES.md` |
| **Kịch bản đã thực thi (EXECUTED)** | **31** | **100%** | Đã chạy thực tế qua Edge/Playwright Core & Backend Test API |
| **Kịch bản ĐẠT (PASS)** | **30** | **96.77%** | Đáp ứng đúng quy chuẩn logic nghiệp vụ và ràng buộc DB |
| **Kịch bản KHÔNG ĐẠT (FAIL)** | **1** | **3.23%** | Mã lỗi **DEF-01** (TC-RES-06: Phân quyền Waiter phục vụ món) |
| **Kịch bản BỊ CHẶN (BLOCKED)** | **0** | **0%** | Không có kịch bản nào bị gián đoạn hoặc không thể chạy |
| **Kịch bản CHƯA CHẠY (NOT EXECUTED)** | **0** | **0%** | 100% kịch bản đã hoàn tất thực thi |

---

## 2. BẢNG MA TRẬN KẾT QUẢ CHI TIẾT 31 KỊCH BẢN (ACCEPTANCE MATRIX)

### NHÓM A: MULTI-TAB AUTHENTICATION & SESSION ISOLATION (5 Kịch bản)

| Mã test | Mô tả kịch bản | Vai trò tham gia | Trạng thái | Ghi chú & Bằng chứng |
| :--- | :--- | :--- | :--- | :--- |
| **TC-AUTH-01** | Đăng nhập song song 7 vai trò trên 7 tab trình duyệt độc lập | Admin, Manager, Cashier, Waiter, Chef, Stockkeeper, Customer | **PASS** | 7 tab giữ nguyên token/user riêng trong `sessionStorage`, không bị ghi đè chéo profile |
| **TC-AUTH-02** | F5 / Reload trang giữ nguyên phiên đăng nhập trên từng tab | Waiter, Chef, Cashier | **PASS** | Session phục hồi đầy đủ từ `sessionStorage`, không bị đẩy về trang `/login` |
| **TC-AUTH-03** | Đăng xuất trên 1 tab không làm mất phiên của các tab khác | Cashier (Tab 3 logout) | **PASS** | Tab 3 về `/login`; Tab 4 (Waiter) và Tab 5 (Chef) vẫn gọi API thành công với token cũ |
| **TC-AUTH-04** | Kiểm tra lưu trữ token an toàn trong trình duyệt | 7 vai trò | **PASS** | `localStorage` sạch sẽ (null), token chỉ lưu trong `sessionStorage` của từng tab riêng |
| **TC-AUTH-05** | Token giả mạo / hết hạn xử lý an toàn | Bất kỳ | **PASS** | Backend trả về HTTP 401 Unauthorized, client tự động xóa session và chuyển hướng về `/login` |

---

### NHÓM B: RBAC & BRANCH ISOLATION (6 Kịch bản)

| Mã test | Mô tả kịch bản | Vai trò tham gia | Trạng thái | Ghi chú & Bằng chứng |
| :--- | :--- | :--- | :--- | :--- |
| **TC-RBAC-01** | Waiter truy cập tài nguyên bị cấm (Kho, Hóa đơn) | Waiter (`waiter.q1`) | **PASS** | Bị từ chối HTTP 403 Forbidden khi tạo PO, tạo phiếu kiểm kê, hoặc xem báo cáo doanh thu |
| **TC-RBAC-02** | Cách ly dữ liệu chi nhánh (Branch Data Isolation) | Manager Q1 (`manager.q1`) | **PASS** | Không thể đọc hoặc can thiệp dữ liệu tồn kho, đơn mua, đơn hàng của chi nhánh HV-Q3 (403) |
| **TC-RBAC-03** | Cách ly WebSocket / Socket.IO theo chi nhánh | Staff Q1 (`waiter.q1`) | **PASS** | Bị từ chối khi tìm cách tham gia socket room của bếp chi nhánh HV-Q3 (`room_kitchen_branch-002`) |
| **TC-RBAC-04** | Khách hàng vãng lai / Customer truy cập endpoint nội bộ | Customer (`customer1`) | **PASS** | Bị chặn toàn diện (HTTP 403) khi truy cập API bếp, kho nguyên liệu hoặc thanh toán POS |
| **TC-RBAC-05** | Super Admin truy cập toàn quyền liên chi nhánh | Super Admin (`admin`) | **PASS** | Xem và quản trị đầy đủ dữ liệu cả 2 chi nhánh HV-Q1 và HV-Q3 (HTTP 200 OK) |
| **TC-RBAC-06** | Leo thang đặc quyền (Privilege Escalation Prevention) | Waiter (`waiter.q1`) | **PASS** | Tự cấp quyền ADMIN hoặc tự gán quyền duyệt đơn bị Backend từ chối nghiêm ngặt (HTTP 403) |

---

### NHÓM C: ĐẶT BÀN, ĐÓN TIẾP, ORDER & BẾP KDS (6 Kịch bản)

| Mã test | Mô tả kịch bản | Vai trò tham gia | Trạng thái | Ghi chú & Bằng chứng |
| :--- | :--- | :--- | :--- | :--- |
| **TC-RES-01** | Khách hàng đặt bàn trực tuyến qua Web Portal | Customer (`customer1`) | **PASS** | Mã đặt bàn `RES-202611-6067`, lưu thành công DB với trạng thái `PENDING`/`CONFIRMED` |
| **TC-RES-02** | Lễ tân đón tiếp, Check-in khách và mở bàn phục vụ | Receptionist / Waiter | **PASS** | Bàn B04 chuyển sang `OCCUPIED`, phiên dịch vụ `f36dded0-0467-4c88-a100-72e5668b268a` |
| **TC-RES-03** | Bồi bàn tạo Order tại bàn cho khách (3 món) | Waiter (`waiter.q1`) | **PASS** | Đơn hàng `ORD-172224` ghi nhận 3 món với trạng thái `PENDING` thành công |
| **TC-RES-04** | Đồng bộ đơn hàng tức thời lên màn hình Bếp (KDS) | Kitchen Staff (`chef.q1`) | **PASS** | KDS hiển thị tức thì 3 món cần chế biến theo đúng thứ tự và thời gian |
| **TC-RES-05** | Bếp tiếp nhận và nấu món (Trừ tồn kho tự động theo Định lượng BOM) | Kitchen Staff (`chef.q1`) | **PASS** | Trạng thái món `COOKING`, kích hoạt trừ kho tự động, phát sinh `InventoryMovement` loại `EXPORT_RECIPE` |
| **TC-RES-06** | Bếp báo món xong (`READY`) & Bồi bàn phục vụ món (`SERVED`) | Chef & Waiter | **FAIL** | **Mã lỗi DEF-01:** Chef đổi món sang `READY` thành công (200 OK). Tuy nhiên, Waiter đổi sang `SERVED` bị chặn 403 Forbidden do thiếu permission `kitchen.update_status` |

---

### NHÓM D: QUẢN LÝ KHO, ĐƠN MUA HÀNG, ĐỊNH LƯỢNG BOM & KIỂM KÊ (8 Kịch bản)

| Mã test | Mô tả kịch bản | Vai trò tham gia | Trạng thái | Ghi chú & Bằng chứng |
| :--- | :--- | :--- | :--- | :--- |
| **TC-INV-01** | Thủ kho tạo đơn mua hàng (Purchase Order) | Stockkeeper (`stock.q1`) | **PASS** | Tạo PO `PO-202611-0128` thành công với trạng thái `PENDING_APPROVAL` |
| **TC-INV-02** | Quy tắc kiểm soát Dual 4-Eyes: Phê duyệt đơn mua hàng | Stockkeeper & Manager | **PASS** | Thủ kho tự duyệt đơn mua bị chặn 403. Quản lý chi nhánh Q1 duyệt thành công (`APPROVED`) |
| **TC-INV-03** | Nhập kho nguyên liệu và cập nhật số dư kho tức thời | Stockkeeper (`stock.q1`) | **PASS** | Nhập kho nguyên tử 20 đơn vị, tồn kho tăng từ 30 lên 50, ghi log `IMPORT` |
| **TC-INV-04** | Độ chính xác tính toán số thập phân (Decimal Precision) | Kitchen / Inventory | **PASS** | Khấu trừ BOM: 1.5 kg x 3 phần = 4.500 kg chính xác tuyệt đối, không có sai số dấu phẩy động |
| **TC-INV-05** | Hủy món đang nấu / Món hỏng và hạch toán hao hụt | Kitchen Staff (`chef.q1`) | **PASS** | Món chuyển sang `CANCELLED`, hệ thống tự động ghi nhận phiếu xuất hủy hao hụt `EXPORT_SPOILAGE` |
| **TC-INV-06** | Đóng băng vận hành kho khi kiểm kê (Operational Freeze) | Stockkeeper (`stock.q1`) | **PASS** | Khi phiếu kiểm kê ở trạng thái `COUNTING`, mọi thao tác nhập/xuất kho tại chi nhánh bị chặn HTTP 400 |
| **TC-INV-07** | Dual 4-Eyes Cấp 1 & Cấp 2 trong kiểm kê kho | Stockkeeper, Manager, Admin | **PASS** | Người tạo phiếu không thể tự duyệt (Cấp 1), người duyệt không thể tự chốt số liệu (Cấp 2) |
| **TC-INV-08** | Chốt sổ kiểm kê và điều chỉnh tồn kho tự động | Super Admin (`admin`) | **PASS** | Cân bằng tồn kho chênh lệch thành công, ghi log `ADJUSTMENT`, trạng thái chuyển `POSTED` |

---

### NHÓM E: THU NGÂN, POS, THANH TOÁN, HÓA ĐƠN & BÁO CÁO (6 Kịch bản)

| Mã test | Mô tả kịch bản | Vai trò tham gia | Trạng thái | Ghi chú & Bằng chứng |
| :--- | :--- | :--- | :--- | :--- |
| **TC-POS-01** | Thu ngân in hóa đơn tạm tính (Provisional Bill) | Cashier (`cashier.q1`) | **PASS** | Tạm tính chính xác: Tiền món 360,000đ, VAT 8% (28,800đ), Phí dịch vụ 5% (18,000đ) |
| **TC-POS-02** | Áp dụng mã giảm giá / Voucher khuyến mãi | Cashier (`cashier.q1`) | **PASS** | Áp dụng voucher `HVCHAOBAN` giảm 50,000đ, tổng tiền thanh toán tính lại chính xác |
| **TC-POS-03** | Xử lý thanh toán tiền mặt với khóa Idempotency Key | Cashier (`cashier.q1`) | **PASS** | Gửi liên tiếp 2 request thanh toán cùng key, DB chỉ ghi nhận đúng 1 bản ghi giao dịch duy nhất |
| **TC-POS-04** | Xuất hóa đơn VAT chính thức (Official Invoice) | Cashier (`cashier.q1`) | **PASS** | Hóa đơn `INV-565888` chuyển trạng thái `PAID`, lưu trữ đầy đủ chi tiết thuế và dòng thanh toán |
| **TC-POS-05** | Đóng phiên phục vụ bàn và hoàn tất quy trình bàn | Cashier & Waiter | **PASS** | Phiên dịch vụ đóng `CLOSED`, bàn B04 chuyển `OCCUPIED` → `CLEANING` → `AVAILABLE` |
| **TC-POS-06** | Xem và đối soát báo cáo doanh thu cuối ngày | Manager / Cashier | **PASS** | `GET /api/v1/reports/summary` hiển thị doanh thu tức thời khớp chính xác với hóa đơn đã thanh toán |

---

## 3. ĐÁNH GIÁ CHẤT LƯỢNG CÁC PHÂN HỆ

### 3.1 Cơ chế xác thực và bảo mật phiên (Multi-Tab Authentication) — ĐẠT XUẤT SẮC (5/5 PASS)
- Hệ thống giải quyết triệt để lỗi ghi đè token giữa các tab trong cùng một trình duyệt bằng cách sử dụng `sessionStorage` thay thế hoàn toàn cho `localStorage`.
- Khả năng sống sót khi F5 (reload) hoạt động hoàn hảo.
- Việc đăng xuất tại một tab không gây ảnh hưởng đến luồng làm việc của các nhân sự khác trên các tab còn lại.
- Dữ liệu rò rỉ token qua storage toàn cục bằng 0.

### 3.2 Phân quyền RBAC và Cách ly chi nhánh (Branch Isolation) — ĐẠT XUẤT SẮC (6/6 PASS)
- Bộ lọc `branchId` được kiểm tra chặt chẽ ở tầng Prisma Middleware / Service. Nhân sự chi nhánh Quận 1 hoàn toàn không thể truy cập tài nguyên của Quận 3.
- Socket.IO kiểm tra xác thực và phân quyền trước khi cho phép client join vào room, ngăn chặn nghe trộm thông báo nghiệp vụ liên chi nhánh.
- Ngăn chặn triệt để hành vi cố tình leo thang quyền hạn bằng cách can thiệp payload gửi lên server.

### 3.3 Quy trình Bàn, Đặt chỗ & Bếp KDS — ĐẠT 83.3% (5 PASS, 1 FAIL)
- Toàn bộ luồng nghiệp vụ khách đặt bàn, lễ tân tiếp nhận mở bàn, bồi bàn lên món và bếp KDS đồng bộ thời gian thực diễn ra trơn tru.
- Việc trừ kho tự động khi bếp nấu món (`COOKING`) phát sinh chính xác bản ghi `EXPORT_RECIPE`.
- **Điểm nghẽn duy nhất:** Kịch bản **TC-RES-06** bị lỗi **DEF-01** do cấu hình quyền RBAC tại route `PATCH /api/v1/orders/items/:itemId/status` yêu cầu `kitchen.update_status`, trong khi nhân sự Bồi bàn (Waiter) chỉ sở hữu quyền `orders.update`.

### 3.4 Quản trị kho, Đơn mua & Kiểm kê vật lý — ĐẠT XUẤT SẮC (8/8 PASS)
- Ràng buộc **Dual 4-Eyes Cấp 1 & Cấp 2** vận hành hoàn hảo cả trên PO và Phiếu kiểm kê: người tạo không thể duyệt, người duyệt không thể tự chốt.
- Tính năng **Operational Freeze** chặn đứng toàn bộ các giao dịch nhập/xuất phát sinh tại chi nhánh khi đang có phiếu kiểm kê ở trạng thái `COUNTING`.
- Độ chính xác số học Decimal được đảm bảo, không phát sinh sai số làm tròn.

### 3.5 Thu ngân, Thanh toán POS & Báo cáo tài chính — ĐẠT XUẤT SẮC (6/6 PASS)
- Tính toán thuế VAT, phí dịch vụ và khấu trừ Voucher khuyến mãi chính xác từng đồng.
- Cơ chế **Idempotency Key** bảo vệ hệ thống tuyệt đối trước lỗi thanh toán lặp (double charge).
- Chu trình giải phóng bàn sau thanh toán (`OCCUPIED` → `CLEANING` → `AVAILABLE`) diễn ra đúng quy chuẩn vận hành nhà hàng.

---

## 4. TỔNG HỢP KHUYẾT TẬT PHÁT HIỆN TRONG KIỂM THỬ

| Mã lỗi | Mức độ | Phân hệ | Mô tả hiện tượng | Nguyên nhân gốc rễ | Hướng khắc phục |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **DEF-01** | **MEDIUM** | Order / POS / KDS | Bồi bàn không thể chuyển trạng thái món sang `SERVED` (bị 403) | Route dùng middleware `requirePermissions('kitchen.update_status')`, Waiter chỉ có `orders.update` | Bổ sung helper `requireAnyPermission('kitchen.update_status', 'orders.update')` hoặc mở rộng role Waiter |

---

## 5. KẾT LUẬN & ĐỀ XUẤT HÀNH ĐỘNG

Hệ thống Hương Việt RMS đã chứng minh độ ổn định, tính toàn vẹn dữ liệu và độ an toàn bảo mật ở mức rất cao qua đợt nghiệm thu 31 kịch bản toàn diện này. Tỷ lệ đạt **96.77%** khẳng định các kiến trúc cốt lõi (Multi-Tab Auth, RBAC, Dual 4-Eyes, Branch Isolation, Decimal Precision, Idempotency) đã sẵn sàng hoạt động.

Khuyết tật **DEF-01** là một lỗi phân quyền cục bộ ở tầng Route Middleware, không ảnh hưởng đến kiến trúc dữ liệu và có thể khắc phục nhanh chóng bằng một bản Hotfix độc lập.

**Chi tiết điều kiện phát hành xem tại:** [docs/CHECKPOINT_4_2_GO_NO_GO.md](file:///E:/H%E1%BB%87%20th%E1%BB%91ng%20qu%E1%BA%A3n%20l%C3%BD%20nh%C3%A0%20h%C3%A0ng%20v%C3%A0%20%C4%91%E1%BA%B7t%20b%C3%A0n%20tr%E1%BB%B1c%20tuy%E1%BA%BFn/docs/CHECKPOINT_4_2_GO_NO_GO.md)

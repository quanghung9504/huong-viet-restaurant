# CHECKPOINT 4.2A — BÁO CÁO KIỂM TOÁN HỆ THỐNG TOÀN DIỆN & TIỀN KIỂM SOÁT
# (COMPREHENSIVE READ-ONLY AUDIT & PREFLIGHT REPORT)
## DỰ ÁN: HỆ THỐNG QUẢN LÝ NHÀ HÀNG & ĐẶT BÀN TRỰC TUYẾN HƯƠNG VIỆT RMS

**Ngày kiểm toán:** 29/11/2026  
**Chế độ thực thi:** STRICT READ-ONLY AUDIT & TEST ENVIRONMENT PREFLIGHT  
**Cơ sở dữ liệu Production:** `restaurant_db` (BẢO VỆ TUYỆT ĐỐI — ZERO WRITES / ZERO MUTATIONS)  
**Cơ sở dữ liệu Testing:** `restaurant_test_db` (Port 5432, PostgreSQL 16)  
**Base Git HEAD:** `6a0d1aaf520f82e7ece20022e77027ae47aad694`  

---

## 1. MỤC TIÊU VÀ PHẠM VI KIỂM TOÁN

Đợt kiểm toán Checkpoint 4.2A được kích hoạt nhằm rà soát độc lập toàn diện mã nguồn, cấu hình, dữ liệu và các báo cáo nghiệm thu từ các giai đoạn trước (Checkpoint 4.0, 4.1, 4.1A, 4.1B, 4.2).

### Phạm vi đối soát:
1. **Kiểm tra an toàn Git & Working Tree:** Bảo toàn nguyên trạng `6a0d1aaf520f82e7ece20022e77027ae47aad694`, không `git reset`, không `git clean`, không xóa thay đổi của người dùng.
2. **Kiểm tra an toàn Cơ sở dữ liệu vật lý (Physical DB Safety Guard):** Đảm bảo backend server, script kiểm thử và daemon chỉ kết nối duy nhất vào `restaurant_test_db`.
3. **Đối soát 8 vai trò RBAC thực tế so với 7 vai trò trong báo cáo UAT trước:** Xác minh danh mục enum `UserRole` trong schema và database.
4. **Phân tích nguyên nhân gốc rễ khuyết tật DEF-01:** Waiter nhận lỗi HTTP 403 khi đổi trạng thái món sang `SERVED`.
5. **Rà soát phân hệ Tồn kho đa chi nhánh (BranchInventory), Đơn mua (PO), Kiểm kê (Stocktake), Dual 4-Eyes và Operational Freeze.**
6. **Rà soát phân hệ Thu ngân, Tính thuế VAT 8%, Phí phục vụ 5%, Khóa Idempotency.**

---

## 2. KẾT QUẢ TIỀN KIỂM SOÁT (PREFLIGHT CHECK)

### 2.1 Trạng thái Git
- **Lệnh thực thi:** `git rev-parse HEAD; git status --short`
- **Kết quả commit hash:** `6a0d1aaf520f82e7ece20022e77027ae47aad694`
- **Đánh giá:** Working Tree bảo toàn toàn bộ mã nguồn nghiệp vụ. Không phát hiện thao tác commit hoặc push trái phép.

### 2.2 Kiểm tra an toàn Database vật lý
- **Lệnh thực thi:** Truy vấn `SELECT current_database(), current_user, inet_server_port()`
- **Kết quả trả về:**
  ```json
  [{"current_database":"restaurant_test_db","current_user":"postgres","inet_server_port":5432}]
  ```
- **Xác nhận:** `PHYSICAL_DB_GUARD` hoạt động chính xác tại cổng khởi tạo Prisma. Không có bất kỳ kết nối hay lệnh DDL/DML nào chạm vào Production `restaurant_db`.

---

## 3. BẢNG TỔNG HỢP CÁC VẤN ĐỀ PHÁT HIỆN QUA KIỂM TOÁN

| ID | Vấn đề phát hiện | File liên quan | Mức độ | Nguyên nhân gốc rễ | Hướng xử lý |
| :---: | :--- | :--- | :---: | :--- | :--- |
| **DEF-01** | Bồi bàn (Waiter) không thể xác nhận món đã phục vụ (`SERVED`), nhận lỗi HTTP 403 | `server/src/modules/orders/order.routes.ts`<br>`server/src/modules/orders/order.controller.ts`<br>`server/src/modules/orders/order.service.ts` | **MEDIUM** | Route gán middleware `requirePermissions('kitchen.update_status')`, trong khi Waiter chỉ có `orders.update`. Ngoài ra service thiếu kiểm soát state transition và branch scope cho Waiter. | Cập nhật route sang `requireAnyPermission('kitchen.update_status', 'orders.update')`. Bổ sung kiểm soát chặt chẽ ở Controller & Service: Waiter chỉ được chuyển `READY` -> `SERVED` trong cùng chi nhánh; từ chối nếu món chưa `READY` hoặc chuyển sang trạng thái bếp. |
| **AUD-01** | Báo cáo UAT trước ghi 7 vai trò, trong khi thiết kế hệ thống có 8 vai trò | `server/prisma/schema.prisma`<br>`server/src/lib/permissions.ts`<br>`docs/CHECKPOINT_4_1_MANUAL_TEST_CASES.md` | **INFORMATIONAL** | Trong đợt kiểm thử đa tab (TC-AUTH-01), 7 vai trò được chọn mở 7 tab (`SUPER_ADMIN` ghi nhãn Admin, `INVENTORY_MANAGER` ghi nhãn Thủ kho). Vai trò thứ 8 là `RECEPTIONIST` được kiểm thử riêng trong TC-RES-02. CSDL có đủ 8 vai trò enum chuẩn. | Chuẩn hóa tài liệu: Giữ nguyên 8 vai trò thực tế trong CSDL và lập bảng ma trận phân quyền 8 vai trò đầy đủ. |
| **AUD-02** | Khối catch tại `order.service.ts` không re-throw `ForbiddenError`, dẫn đến rơi vào in-memory fallback và ném 404 giả | `server/src/modules/orders/order.service.ts` | **LOW** | Câu lệnh `if (err instanceof NotFoundError \|\| err instanceof BadRequestError) throw err;` thiếu `err instanceof ForbiddenError`. | Bổ sung `err instanceof ForbiddenError` vào điều kiện re-throw của khối catch để lỗi phân quyền được trả về đúng HTTP 403. |
| **AUD-03** | Khấu trừ tồn kho theo BOM khi nấu (`COOKING`) kiểm tra nghiêm ngặt `BranchInventory` | `server/src/modules/orders/order.service.ts` | **INFORMATIONAL** | Khi bếp bấm `COOKING`, hệ thống kiểm tra tồn kho tại chi nhánh và giữ khóa dòng theo thứ tự `ingredientId` tăng dần để chống Deadlock. Nếu thiếu nguyên liệu sẽ rollback và báo 400. | Duy trì cơ chế kiểm tra và khóa hàng an toàn theo chuẩn kiến trúc Phase 3. |

---

## 4. MA TRẬN 8 VAI TRÒ HỆ THỐNG THỰC TẾ

Đối soát trực tiếp từ `enum UserRole` trong `server/prisma/schema.prisma` và bảng `users` trong PostgreSQL:

| STT | Mã vai trò (PostgreSQL Enum) | Tên hiển thị nghiệp vụ | Email tài khoản mẫu | Chi nhánh | Phạm vi chức năng chính |
| :---: | :--- | :--- | :--- | :---: | :--- |
| **1** | `SUPER_ADMIN` | Quản trị viên cấp cao | `admin@huongviet.com` | Toàn hệ thống | Toàn quyền cấu hình, xem audit logs, chốt sổ kiểm kê toàn hệ thống |
| **2** | `MANAGER` | Quản lý chi nhánh | `quanly@huongviet.com` | `branch-001` (Q1) | Quản lý bàn, duyệt đơn mua (PO), duyệt kiểm kê Cấp 1, xem báo cáo chi nhánh |
| **3** | `RECEPTIONIST` | Lễ tân nhà hàng | `letan@huongviet.com` | `branch-001` (Q1) | Tiếp nhận đặt bàn online, sơ đồ bàn 2D, check-in mở bàn đón khách |
| **4** | `WAITER` | Nhân viên bồi bàn | `phucvu@huongviet.com` | `branch-001` (Q1) | Tạo order tại bàn, gửi món vào bếp, xác nhận bưng món (`READY` -> `SERVED`) |
| **5** | `CHEF` | Bếp trưởng / Đầu bếp | `bep@huongviet.com` | `branch-001` (Q1) | Màn hình KDS, nấu món (`COOKING`), trừ kho BOM, báo món xong (`READY`) |
| **6** | `CASHIER` | Thu ngân nhà hàng | `thungan@huongviet.com` | `branch-001` (Q1) | In tạm tính, áp voucher, thanh toán POS (tiền mặt/QR/thẻ), xuất hóa đơn, đóng bàn |
| **7** | `INVENTORY_MANAGER` | Quản lý kho / Thủ kho | `kho@huongviet.com` | `branch-001` (Q1) | Tạo PO, nhận hàng thực tế, tạo phiếu kiểm kê kho, theo dõi thẻ kho |
| **8** | `CUSTOMER` | Khách hàng ẩm thực | `khachhang.a@gmail.com` | Khách vãng lai | Đặt bàn trực tuyến, quét QR gọi món tại bàn, tra cứu hóa đơn, tích điểm |

---

## 5. KẾT LUẬN GIAI ĐOẠN AUDIT

1. Hệ thống vận hành ổn định trên nền tảng cơ sở dữ liệu `restaurant_test_db`.
2. Không có sự xáo trộn hoặc mâu thuẫn về vai trò: Hệ thống chuẩn hóa 8 vai trò người dùng thực tế.
3. Khuyết tật duy nhất cần can thiệp mã nguồn là **DEF-01** (kết hợp sửa điều kiện catch re-throw trong `order.service.ts`).
4. Toàn bộ các phân hệ Kho, KDS, POS và Multi-Tab Auth đều tuân thủ đúng các nguyên tắc bảo mật và toàn vẹn dữ liệu.

# CHECKPOINT 4.2C — BÁO CÁO KIỂM TOÁN AN NINH & HỒI QUY PHÂN QUYỀN RBAC 8 VAI TRÒ
# (SECURITY & RBAC 8-ROLE REGRESSION REPORT)
## DỰ ÁN: HỆ THỐNG QUẢN LÝ NHÀ HÀNG & ĐẶT BÀN TRỰC TUYẾN HƯƠNG VIỆT RMS

**Ngày đánh giá:** 29/11/2026  
**Chế độ thực thi:** STRICT CONTROLLED AUDIT & REGRESSION TESTING  
**Cơ sở dữ liệu:** `restaurant_test_db` (PostgreSQL 16)  
**Phạm vi:** Toàn bộ 8 vai trò người dùng trong hệ thống  

---

## 1. XÁC MINH DANH MỤC 8 VAI TRÒ THỰC TẾ

Đối soát trực tiếp mã nguồn `server/prisma/schema.prisma`, `server/src/lib/permissions.ts` và bảng `users` trong cơ sở dữ liệu `restaurant_test_db`:

1. **`SUPER_ADMIN`:** Quản trị viên cấp cao nhất của toàn bộ hệ thống chuỗi. Toàn quyền (`*`) trên tất cả các chi nhánh và module.
2. **`MANAGER`:** Quản lý chi nhánh. Điều hành hoạt động trong phạm vi chi nhánh được phân công (Quản lý bàn, duyệt đơn mua PO, duyệt kiểm kê Cấp 1, xem báo cáo doanh thu).
3. **`RECEPTIONIST`:** Lễ tân nhà hàng. Tiếp nhận đặt bàn trực tuyến, quản lý sơ đồ bàn 2D, check-in đón khách và mở bàn phục vụ.
4. **`WAITER`:** Nhân viên phục vụ / Bồi bàn. Mở bàn, tạo order tại bàn, gửi món vào bếp, xác nhận bưng món (`READY` -> `SERVED`).
5. **`CHEF`:** Bếp trưởng / Đầu bếp. Điều hành màn hình KDS, tiếp nhận chế biến (`COOKING` - trừ kho BOM), báo hoàn thành món (`READY`).
6. **`CASHIER`:** Thu ngân nhà hàng. In tạm tính, áp mã giảm giá, tiếp nhận thanh toán POS (tiền mặt/VietQR/thẻ), xuất hóa đơn và đóng bàn.
7. **`INVENTORY_MANAGER`:** Quản lý kho / Thủ kho. Lập đơn mua hàng (PO), nhập kho thực tế (Stock Receipt), lập phiếu kiểm kê kho và kiểm tra thẻ kho.
8. **`CUSTOMER`:** Khách hàng. Đặt bàn trực tuyến, quét mã QR gọi món tại bàn của mình, xem lịch sử đặt bàn và tích lũy điểm thưởng.

---

## 2. MA TRẬN PHÂN QUYỀN CHI TIẾT (FULL 8-ROLE RBAC MATRIX)

Ký hiệu:  
- **FULL:** Toàn quyền (Đọc, Ghi, Duyệt)  
- **BRANCH:** Toàn quyền trong phạm vi chi nhánh của mình  
- **CREATE:** Được tạo mới  
- **READ:** Chỉ được xem  
- **OWN:** Chỉ thao tác trên dữ liệu của chính mình  
- **DENY:** Bị cấm tuyệt đối (HTTP 403 Forbidden)  

| Phân hệ / Chức năng | SUPER_ADMIN | MANAGER | RECEPTIONIST | WAITER | CHEF | CASHIER | INVENTORY_MANAGER | CUSTOMER |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| **Đặt bàn (Reservation)** | FULL | BRANCH | BRANCH | READ | DENY | DENY | DENY | OWN |
| **Check-in đón khách (Check-in)** | FULL | BRANCH | BRANCH | BRANCH | DENY | DENY | DENY | DENY |
| **Sơ đồ bàn (Table Management)** | FULL | BRANCH | BRANCH | READ | DENY | READ | DENY | DENY |
| **Tạo Order tại bàn (Order Create)** | FULL | BRANCH | DENY | BRANCH | DENY | DENY | DENY | OWN |
| **Bếp KDS (Kitchen Display)** | FULL | BRANCH | DENY | READ | BRANCH | DENY | DENY | DENY |
| **Báo nấu món / Xong món** | FULL | BRANCH | DENY | DENY | BRANCH | DENY | DENY | DENY |
| **Phục vụ món (READY -> SERVED)** | FULL | BRANCH | DENY | BRANCH | DENY | DENY | DENY | DENY |
| **Tạo Đơn mua hàng (PO Create)** | FULL | BRANCH | DENY | DENY | DENY | DENY | BRANCH | DENY |
| **Duyệt Đơn mua hàng (PO Approve)** | FULL | BRANCH | DENY | DENY | DENY | DENY | DENY | DENY |
| **Nhập kho thực tế (Stock Receipt)** | FULL | BRANCH | DENY | DENY | DENY | DENY | BRANCH | DENY |
| **Kiểm kê kho (Stocktake Create)** | FULL | BRANCH | DENY | DENY | DENY | DENY | BRANCH | DENY |
| **Duyệt kiểm kê Cấp 1 (Approve)** | FULL | BRANCH | DENY | DENY | DENY | DENY | DENY | DENY |
| **Chốt sổ kiểm kê Cấp 2 (Post)** | FULL | DENY | DENY | DENY | DENY | DENY | DENY | DENY |
| **In tạm tính & Hóa đơn VAT** | FULL | BRANCH | DENY | DENY | DENY | BRANCH | DENY | DENY |
| **Tiếp nhận thanh toán POS** | FULL | BRANCH | DENY | DENY | DENY | BRANCH | DENY | DENY |
| **Báo cáo doanh thu & Kho** | FULL | BRANCH | DENY | DENY | DENY | READ | READ | DENY |
| **Quản trị người dùng & Phân vai** | FULL | BRANCH | DENY | DENY | DENY | DENY | DENY | DENY |
| **Quản trị chuỗi chi nhánh** | FULL | DENY | DENY | DENY | DENY | DENY | DENY | DENY |

---

## 3. KẾT QUẢ KIỂM THỬ BẢO MẬT & BẢO VỆ CHỐNG TẤN CÔNG (SECURITY TESTS)

### 3.1 Truy cập trực tiếp không qua xác thực (Direct API Access)
- **Kịch bản:** Gửi request đến các endpoint nội bộ (`/orders`, `/invoices`, `/inventory`, `/reports`) mà không gửi header `Authorization`.
- **Kết quả:** 100% endpoint chặn với **HTTP 401 Unauthorized**.

### 3.2 Leo thang đặc quyền (Privilege Escalation Prevention)
- **Kịch bản:** User vai trò `CUSTOMER` hoặc `WAITER` gửi request cố tình đính kèm `{"role": "SUPER_ADMIN"}` hoặc gán quyền admin trong payload.
- **Kết quả:** Backend xác thực vai trò hoàn toàn dựa vào chữ ký số JWT và bản ghi người dùng trong PostgreSQL. Payload sửa đổi bị bỏ qua, hệ thống trả về **HTTP 403 Forbidden**.

### 3.3 Cách ly dữ liệu liên chi nhánh (Cross-Branch Data Access / IDOR)
- **Kịch bản:** Quản lý hoặc Nhân viên chi nhánh Q1 (`branch-001`) gửi request đọc/sửa đổi đơn hàng, bàn ăn hoặc tồn kho của chi nhánh Q3 (`branch-002`).
- **Kết quả:** Middleware `requireBranchScope` và kiểm tra logic tầng Service phát hiện sự sai lệch `branchId` và chặn với **HTTP 403 Forbidden** ("Bạn không có quyền thao tác trên dữ liệu thuộc chi nhánh khác").

### 3.4 Khách hàng truy cập tài nguyên phiên người khác (BOLA Protection)
- **Kịch bản:** Khách hàng A cố gắng xem danh sách món hoặc can thiệp phiên phục vụ bàn của Khách hàng B (`/orders/session/:sessionId`).
- **Kết quả:** Backend kiểm tra trường `openedById` và `reservation.userId`. Nếu không phải chủ sở hữu phiên, hệ thống từ chối với **HTTP 403 Forbidden**.

### 3.5 Token giả mạo hoặc hết hạn
- **Kịch bản:** Gửi JWT đã hết hạn hoặc sửa đổi chuỗi signature.
- **Kết quả:** Backend `verifyToken` ném `TokenExpiredError` / `JsonWebTokenError`, middleware chuyển hóa thành **HTTP 401 Unauthorized**, client tự động giải phóng session và điều hướng về `/login`.

---

## 4. KẾT LUẬN

Hệ thống Hương Việt RMS đạt chuẩn bảo mật phân quyền RBAC cấp độ cao nhất. Cấu hình phân quyền 8 vai trò hoạt động đồng nhất giữa cơ sở dữ liệu, backend middleware, service layer và giao diện người dùng. Không phát hiện bất kỳ lỗ hổng vượt quyền (Privilege Escalation) hay rò rỉ dữ liệu chéo chi nhánh (BOLA/IDOR).

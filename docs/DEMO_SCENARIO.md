# KỊCH BẢN TRÌNH DIỄN BẢO VỆ ĐỒ ÁN TỐT NGHIỆP
## (Academic Defense & Demonstration Runbook)

> **Dự án:** Hệ thống quản lý nhà hàng và đặt bàn trực tuyến  
> **Thời lượng khuyến nghị:** 15 – 20 phút  
> **Tính chất:** Vận hành khép kín (Self-contained), độc lập không phụ thuộc Internet hoặc bên thứ ba.  
> **Phiên bản tài liệu:** Giai đoạn 7 — Final Acceptance & Academic Demo Readiness

---

## 1. THIẾT LẬP MÔI TRƯỜNG TRƯỚC BUỔI BẢO VỆ (PRE-DEMO CHECKLIST)

Trước khi bắt đầu buổi trình diễn trước Hội đồng chấm đồ án:
1. **Khởi động Cơ sở dữ liệu:** PostgreSQL 16 đang chạy trên cổng `5432`.
2. **Khởi động Ứng dụng:**
   - Mở Terminal 1: `npm run dev:server` (Kiểm tra hiển thị `[Database] PostgreSQL connected`).
   - Mở Terminal 2: `npm run dev:client` (Kiểm tra hiển thị `Local: http://localhost:5173`).
3. **Mở trình duyệt:**
   - Cửa sổ 1 (Chế độ thường): `http://localhost:5173` (Dành cho Khách hàng & Vận hành).
   - Cửa sổ 2 (Ẩn danh Incognito): `http://localhost:5173/login` (Dành cho việc hoán đổi vai trò nhanh).
4. **Kiểm tra sức khỏe hệ thống:**
   - Truy cập `http://localhost:5000/api/v1/health` -> Phải nhận được HTTP 200 `{"status": "UP", "database": "CONNECTED"}`.

---

## 2. KỊCH BẢN TRÌNH DIỄN XUYÊN SUỐT 10 BƯỚC NGHIỆP VỤ (END-TO-END FLOW)

```
[BƯỚC 1: Khách đặt bàn] ──> [BƯỚC 2: Lễ tân Check-in] ──> [BƯỚC 3: QR Gọi món]
                                                                    │
[BƯỚC 6: Trừ kho BOM]   <── [BƯỚC 5: Thu ngân POS]   <── [BƯỚC 4: Bếp KDS]
       │
[BƯỚC 7: AI Dự Báo]     ──> [BƯỚC 8: Trình diễn Bảo mật & Tính nhất quán]
```

---

### BƯỚC 1: KHÁCH HÀNG XEM THỰC ĐƠN & ĐẶT BÀN TRỰC TUYẾN
- **Vai trò:** `CUSTOMER` (Khách vãng lai / Khách thành viên)
- **Đường dẫn (Route):** `/dat-ban` (hoặc nhấn nút "Đặt bàn ngay" tại `/`)
- **Dữ liệu chuẩn bị:**
  - Tên: `Trần Thị Mai` | SĐT: `0912345678`
  - Chi nhánh: `Hương Việt Quận 1`
  - Ngày: Ngày mai (hoặc hôm nay) lúc `19:00` | Số khách: `4 người`
  - Ghi chú: `Bàn gần cửa sổ, tổ chức kỷ niệm ngày cưới`
- **Thao tác:**
  1. Điền form đặt bàn. Nhấn nút "Xác nhận đặt bàn".
  2. Màn hình hiển thị thông báo thành công kèm Mã Đặt Bàn (VD: `RES-202610-8472`).
  3. Khách chuyển sang trang `/tra-cuu`, nhập Mã và SĐT để xem lại chi tiết đặt chỗ.
- **Kết quả mong đợi:**
  - Đơn đặt bàn được lưu vào PostgreSQL với trạng thái `CONFIRMED`.
  - Bàn phù hợp tự động được gán và khóa thời gian đệm 15 phút.
- **Phương án dự phòng nếu lỗi:** Nếu mạng chập chờn, sử dụng mã đặt bàn mẫu có sẵn trong database (`RES-DEMO-001`).

---

### BƯỚC 2: LỄ TÂN TIẾP ĐÓN & CHECK-IN VÀO BÀN
- **Vai trò:** `RECEPTIONIST` (Tài khoản: `letan@huongviet.com` / `Admin@123456`)
- **Đường dẫn (Route):** `/reception`
- **Thao tác:**
  1. Đăng nhập 1-click vào tài khoản Lễ tân.
  2. Quan sát Sơ đồ bàn 2D: Bàn được đặt hiển thị màu vàng cam (`RESERVED`).
  3. Tìm tên khách `Trần Thị Mai` trong danh sách đặt bàn hôm nay.
  4. Bấm nút **"Check-in khách"**.
- **Kết quả mong đợi:**
  - Trạng thái bàn trên sơ đồ 2D lập tức chuyển sang màu xanh dương (`OCCUPIED`).
  - Hệ thống tự động khởi tạo Phiên phục vụ (`ServiceSession`) và sinh mã QR Token duy nhất cho bàn đó.
- **Phương án dự phòng nếu lỗi:** Nếu bàn chưa chuyển màu, bấm nút "Làm mới sơ đồ bàn" ở góc phải.

---

### BƯỚC 3: GỌI MÓN TẠI BÀN QUA MÃ QR HOẶC BỒI BÀN GỌI MÓN
- **Vai trò:** `WAITER` (Bồi bàn: `phucvu@huongviet.com`) hoặc Khách quét QR (`/qr-order?token=...`)
- **Đường dẫn (Route):** `/waiter` (Trạm phục vụ bàn)
- **Dữ liệu chuẩn bị:**
  - 02 phần `Phở Bò Tái Lăn` (75,000 VND/phần)
  - 01 phần `Gỏi Cuốn Tôm Thịt` (45,000 VND/phần)
  - 02 ly `Trà Đào Cam Sả` (35,000 VND/ly)
- **Thao tác:**
  1. Chọn bàn vừa check-in trên giao diện Phục vụ.
  2. Thêm các món ăn vào đơn, thêm ghi chú "Ít hành" cho Phở Bò.
  3. Bấm **"Gửi Bếp Chế Biến"**.
- **Kết quả mong đợi:**
  - Đơn hàng được tạo thành công trong DB với trạng thái `PENDING`.
  - Socket.IO phát sự kiện `kitchen:new_item` tới phòng bếp.

---

### BƯỚC 4: MÀN HÌNH BẾP KDS REALTIME CHẾ BIẾN MÓN
- **Vai trò:** `CHEF` (Bếp trưởng: `bep@huongviet.com`)
- **Đường dẫn (Route):** `/kitchen` (Màn hình KDS)
- **Thao tác:**
  1. Đăng nhập tài khoản Đầu bếp trên tab trình duyệt khác.
  2. Món ăn mới xuất hiện tức thì mà **không cần bấm F5 tải lại trang**.
  3. Bếp bấm nút **"Bắt đầu nấu"** -> Thẻ món chuyển sang màu cam (`COOKING`) kèm bộ đếm thời gian.
  4. Sau khi nấu xong, bấm **"Hoàn thành"** -> Thẻ món chuyển sang màu xanh lá (`READY`).
- **Kết quả mong đợi:**
  - Màn hình bồi bàn nhận tín hiệu chuông báo món đã sẵn sàng để bưng ra cho khách (`SERVED`).

---

### BƯỚC 5: THU NGÂN POS TÍNH TIỀN & XUẤT HÓA ĐƠN
- **Vai trò:** `CASHIER` (Thu ngân: `thungan@huongviet.com`)
- **Đường dẫn (Route):** `/cashier` (Điểm bán hàng POS)
- **Thao tác:**
  1. Đăng nhập tài khoản Thu ngân. Chọn bàn của khách `Trần Thị Mai`.
  2. Bấm "Tạm tính hóa đơn":
     - Tiền món ăn: `265,000 VND`
     - Thuế VAT (8%): `21,200 VND`
     - Phí phục vụ (5%): `13,250 VND`
     - Nhập mã giảm giá: `HUONGVIET10` (Giảm 10% tiền món: `-26,500 VND`)
     - Tổng thanh toán: `272,950 VND`
  3. Chọn phương thức thanh toán: `Tiền mặt` (Khách đưa 300,000 VND -> Tiền thừa: 27,050 VND).
  4. Bấm **"Thanh toán & In hóa đơn"**.
- **Kết quả mong đợi:**
  - Hóa đơn chuyển trạng thái `PAID`.
  - Phiên phục vụ đóng (`CLOSED`).
  - Trạng thái bàn trên sơ đồ chuyển sang màu xám/vàng (`CLEANING` - Đang dọn bàn).
  - Tự động kích hoạt cơ chế trừ nguyên liệu tồn kho theo công thức (BOM).

---

### BƯỚC 6: XÁC MINH TRỪ KHO THEO ĐỊNH LƯỢNG (BOM AUDIT)
- **Vai trò:** `INVENTORY_MANAGER` (Thủ kho: `kho@huongviet.com`)
- **Đường dẫn (Route):** `/inventory`
- **Thao tác:**
  1. Đăng nhập tài khoản Thủ kho.
  2. Mở tab **"Thẻ kho & Lịch sử biến động"**.
  3. Quan sát các dòng xuất kho tự động mới nhất có loại `AUTO_EXPORT_SALE`:
     - Bánh phở: `-0.4 kg`
     - Thịt bò tái: `-0.3 kg`
     - Nước dùng bò: `-1.0 lít`
- **Kết quả mong đợi:**
  - Số lượng tồn kho thực tế (`currentStock`) giảm chính xác theo công thức BOM.
  - Số liệu khớp 100% không phát sinh sai lệch.

---

### BƯỚC 7: QUẢN LÝ XEM BÁO CÁO DOANH THU & AI DỰ BÁO
- **Vai trò:** `MANAGER` (Quản lý chi nhánh: `quanly@huongviet.com`)
- **Đường dẫn (Route):** `/admin` và `/admin/forecast`
- **Thao tác:**
  1. Xem Dashboard tổng quan: Doanh thu ngày hôm nay tăng lên tương ứng với hóa đơn vừa thanh toán.
  2. Chuyển sang trang **"AI Dự Báo Chuỗi Thời Gian"**:
     - Biểu đồ Recharts hiển thị đường doanh thu lịch sử thực tế.
     - Đường dự báo 7 ngày tới (Holt-Winters) có xét đến tính mùa vụ cuối tuần.
     - Bảng đánh giá độ chính xác thuật toán: Sai số tuyệt đối trung bình `MAE` và căn bậc hai sai số trung bình `RMSE`.
     - Danh sách AI gợi ý số lượng nguyên liệu cần đặt mua trước cho tuần tới.

---

## 3. TÌNH HUỐNG MINH HỌA BẢO MẬT & TÍNH NHẤT QUÁN (SECURITY SHOWCASE)

Hội đồng chấm thi đánh giá rất cao việc sinh viên chứng minh được tính an toàn của hệ thống khi có tấn công hoặc hành vi gian lận:

### Tình huống A: Ngăn chặn Truy cập Trái quyền (RBAC Protection)
- **Thao tác:** Đăng nhập tài khoản Bồi bàn (`phucvu@huongviet.com`).
- **Hành vi kiểm tra:**
  1. Cố tình gõ trực tiếp URL quản trị trên trình duyệt: `http://localhost:5173/admin` hoặc `http://localhost:5173/super-admin`.
  2. Gửi request API thanh toán bằng Postman/Curl: `POST /api/v1/invoices/pay`.
- **Kết quả:**
  - Frontend: Ngay lập tức bị `<ProtectedRoute>` chặn và điều hướng sang trang `403 Forbidden - Bạn không có quyền truy cập trang này`.
  - Backend: Middleware `requirePermissions` trả về HTTP `403 Forbidden: "Bạn không có quyền thực hiện thao tác này"`.

### Tình huống B: Ngăn chặn Hoàn tiền Trùng bằng Khóa Dòng (Row-Level Lock)
- **Thao tác:** Hai quản lý cùng mở một hóa đơn đã thanh toán và đồng thời bấm nút "Hoàn tiền".
- **Hành vi kiểm tra:** Backend thực thi khóa dòng `SELECT ... FOR UPDATE`.
- **Kết quả:**
  - Request 1 xử lý hoàn tiền thành công, đổi trạng thái sang `REFUNDED`.
  - Request 2 nhận được mã lỗi `400 Bad Request: "Hóa đơn này đã được hoàn tiền trước đó"`.
  - Không xảy ra thất thoát tiền bạc hoặc lỗi lặp dữ liệu.

### Tình huống C: Ngăn chặn Gọi món khi Phiên bàn đã Đóng
- **Thao tác:** Sau khi bàn đã thanh toán ở Bước 5, thử dùng mã QR cũ gửi thêm món ăn mới.
- **Kết quả:**
  - Backend kiểm tra trạng thái phiên và trả về HTTP `400 Bad Request: "Phiên bàn đã kết thúc, vui lòng liên hệ nhân viên để mở bàn mới"`.

---

## 4. BẢNG TỔNG HỢP TÀI KHOẢN TRÌNH DIỄN (DEMO ACCOUNTS)

Mọi tài khoản đều có thể bấm chọn nhanh 1-click tại trang `/login`:

| STT | Vai trò | Email đăng nhập | Mật khẩu mẫu | Trang nghiệp vụ chính |
|:---:|:--------|:----------------|:-------------|:----------------------|
| 1 | **SUPER_ADMIN** | `admin@huongviet.com` | `Admin@123456` | `/super-admin` |
| 2 | **MANAGER** | `quanly@huongviet.com` | `Admin@123456` | `/admin` |
| 3 | **RECEPTIONIST** | `letan@huongviet.com` | `Admin@123456` | `/reception` |
| 4 | **WAITER** | `phucvu@huongviet.com` | `Admin@123456` | `/waiter` |
| 5 | **CHEF** | `bep@huongviet.com` | `Admin@123456` | `/kitchen` |
| 6 | **CASHIER** | `thungan@huongviet.com` | `Admin@123456` | `/cashier` |
| 7 | **INVENTORY_MANAGER** | `kho@huongviet.com` | `Admin@123456` | `/inventory` |
| 8 | **CUSTOMER** | `khachhang@gmail.com` | `Admin@123456` | `/customer` |

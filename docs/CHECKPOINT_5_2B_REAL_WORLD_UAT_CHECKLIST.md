# CHECKPOINT 5.2B — REAL-WORLD ACCEPTANCE TEST CHECKLIST (UAT)
## HƯƠNG VIỆT RESTAURANT MANAGEMENT SYSTEM (RMS)

**Project:** Hệ thống Quản lý Nhà hàng & Đặt bàn Trực tuyến Hương Việt RMS  
**Environment:** Test Environment (PostgreSQL 16 `restaurant_test_db`)  
**Backend Daemon:** `http://localhost:5000` (`NODE_ENV=test`, `REQUIRE_PERSISTENT_DB=true`)  
**Frontend Client:** `http://localhost:5173` (Vite SPA)  
**Authentication Storage:** `sessionStorage` (Hỗ trợ mở đồng thời nhiều vai trò trên nhiều tab trình duyệt)  
**Default Password:** `Admin@123456`  
**Date:** 2026-11-30  
**Phase:** CHECKPOINT 5.2B — MANUAL ACCEPTANCE READINESS  

---

### 1. DANH BẠ TÀI KHOẢN NGHIỆM THU (TEST ACCOUNTS)

| STT | Vai trò (Role) | Email đăng nhập | Chi nhánh gắn kết | Chức danh hiển thị | Trang đích mặc định (Landing Route) |
| :---: | :--- | :--- | :---: | :--- | :--- |
| 1 | **SUPER_ADMIN** | `admin@huongviet.com` | Toàn chuỗi | Giám đốc / Quản trị tối cao | `/super-admin` |
| 2 | **MANAGER (Q1)** | `quanly@huongviet.com` | HV-Q1 | Quản lý Chi nhánh Q1 | `/admin` |
| 3 | **RECEPTIONIST** | `letan@huongviet.com` | HV-Q1 | Lễ tân tiếp đón | `/reception` |
| 4 | **WAITER** | `phucvu@huongviet.com` | HV-Q1 | Bồi bàn phục vụ | `/waiter` |
| 5 | **CHEF** | `bep@huongviet.com` | HV-Q1 | Bếp trưởng điều hành | `/kitchen` |
| 6 | **CASHIER** | `thungan@huongviet.com` | HV-Q1 | Thu ngân POS | `/cashier` |
| 7 | **INVENTORY_MGR**| `kho@huongviet.com` | HV-Q1 | Thủ kho nguyên liệu | `/inventory` |
| 8 | **MANAGER (Q3)** | `quanly.q3@huongviet.com`| HV-Q3 | Quản lý Chi nhánh Q3 | `/admin` |
| 9 | **CUSTOMER** | `khachhang@gmail.com` | Cổng khách | Khách hàng thành viên | `/customer` |

---

### 2. HƯỚNG DẪN MỞ NHIỀU TAB ĐỒNG THỜI (MULTI-TAB TESTING)

Hệ thống đã chuyển toàn bộ cơ chế lưu trữ JWT token và thông tin người dùng từ `localStorage` sang `sessionStorage`:
1. **Mở song song nhiều vai trò:**
   - Bạn có thể mở 8 Tab trình duyệt khác nhau trong cùng một cửa sổ Chrome/Edge:
     * Tab 1: Đăng nhập `letan@huongviet.com` (Lễ tân)
     * Tab 2: Đăng nhập `phucvu@huongviet.com` (Bồi bàn)
     * Tab 3: Đăng nhập `bep@huongviet.com` (Bếp KDS)
     * Tab 4: Đăng nhập `thungan@huongviet.com` (Thu ngân)
     * Tab 5: Đăng nhập `kho@huongviet.com` (Thủ kho)
     * Tab 6: Đăng nhập `quanly@huongviet.com` (Quản lý Q1)
     * Tab 7: Đăng nhập `quanly.q3@huongviet.com` (Quản lý Q3)
     * Tab 8: Đăng nhập `admin@huongviet.com` (Super Admin)
2. **Tính cô lập:** Thao tác đăng xuất hoặc hết hạn trên Tab này không làm mất phiên làm việc của các Tab khác.
3. **Realtime Socket.IO:** Mỗi Tab tự động tham gia đúng room chi nhánh (`branch:branch-001` hoặc `branch:branch-002`) và room vai trò tương ứng.

---

### 3. MA TRẬN 15 KỊCH BẢN NGHIỆM THU THỰC TẾ (SCENARIOS A $\rightarrow$ O)

```mermaid
flowchart TD
    A["Kịch bản A: Multi-Tab Authentication"] --> B["Kịch bản B: RBAC & Branch Isolation"]
    B --> C["Kịch bản C: Đặt bàn & Check-in (Reception)"]
    C --> D["Kịch bản D: Khách vãng lai Walk-in"]
    D --> E["Kịch bản E: Đặt món QR & Bồi bàn gọi món"]
    E --> F["Kịch bản F: Chế biến Bếp KDS"]
    F --> G["Kịch bản G: DEF-01 Waiter Served"]
    G --> H["Kịch bản H: Khấu trừ tồn kho BOM"]
    H --> I["Kịch bản I: Chuyển bàn & Gộp bàn"]
    I --> J["Kịch bản J: Thu ngân POS & Voucher"]
    J --> K["Kịch bản K: Mua hàng PO & 4-Eyes Level 1"]
    K --> L["Kịch bản L: Kiểm kê kho & Operational Freeze"]
    L --> M["Kịch bản M: 4-Eyes Level 2 Finalize/Post"]
    M --> N["Kịch bản N: Phân ca làm việc Shifts"]
    N --> O["Kịch bản O: Báo cáo Doanh thu & AI Forecast"]
```

---

#### Kịch bản A: Xác thực đa Tab (Multi-Tab Authentication)
- **Mục tiêu:** Chứng minh 8 vai trò đăng nhập đồng thời không ghi đè phiên của nhau.
- **Thực hiện:** Mở 8 tab trên cùng trình duyệt, đăng nhập 8 tài khoản. Tải lại trang (F5) trên từng tab.
- **Tiêu chí chấp nhận:** Mỗi tab giữ nguyên vai trò, thông tin họ tên, quyền hạn; không bị văng ra trang Login; không bị ghi đè token chéo.

#### Kịch bản B: Kiểm soát phân quyền & Cô lập Chi nhánh (RBAC & Isolation)
- **Mục tiêu:** Ngăn chặn nhân viên truy cập trái thẩm quyền và can thiệp chi nhánh khác.
- **Thực hiện:**
  * Lấy tài khoản Waiter hoặc Cashier truy cập `/inventory` hoặc `/admin` hoặc `/super-admin` $\rightarrow$ Hệ thống lập tức chặn và điều hướng về trang `/forbidden`.
  * Lấy tài khoản Manager Q3 (`quanly.q3@huongviet.com`) truy cập xem bàn hoặc kho của Q1 $\rightarrow$ Backend trả về 403 Forbidden.
- **Tiêu chí chấp nhận:** 100% route được bảo vệ bởi `ProtectedRoute`, thông báo lỗi phân quyền rõ ràng tại `/forbidden`.

#### Kịch bản C: Đặt bàn Trực tuyến & Check-in (Reservation Flow)
- **Mục tiêu:** Khách đặt bàn trên Web, Lễ tân nhận bàn thời gian thực.
- **Thực hiện:**
  1. Trên Tab Khách hàng, vào `/reservation`, chọn chi nhánh HV-Q1, ngày giờ, số khách (4 người), bấm Đặt bàn.
  2. Trên Tab Lễ tân (`/reception`), danh sách đặt bàn lập tức cập nhật yêu cầu mới qua WebSocket (không cần F5).
  3. Lễ tân bấm "Xác nhận" $\rightarrow$ Bấm "Gán bàn & Check-in" chọn bàn `B02` (sau khi đã dọn bàn về `AVAILABLE`).
- **Tiêu chí chấp nhận:** Bàn `B02` đổi màu từ Xanh lá (Trống) sang Đỏ/Cam (Đang phục vụ), tạo phiên `ServiceSession OPEN`.

#### Kịch bản D: Khách vãng lai (Walk-in Flow)
- **Mục tiêu:** Xếp bàn nhanh cho khách đến trực tiếp không đặt trước.
- **Thực hiện:** Lễ tân tại `/reception` chọn bàn `B03` đang trống, bấm "Mở bàn nhanh (Walk-in)", nhập số lượng khách 2 người.
- **Tiêu chí chấp nhận:** Trạng thái bàn lập tức chuyển thành `OCCUPIED`, sinh mã QR bàn cho khách.

#### Kịch bản E: Gọi món tại bàn & Đặt món QR (Ordering Flow)
- **Mục tiêu:** Bồi bàn hoặc khách quét mã QR gọi món vào bàn.
- **Thực hiện:**
  1. Bồi bàn tại `/waiter` chọn bàn `B02`, thêm 2 phần "Gỏi Cuốn Tôm Thịt Cung Đình" và 1 "Lẩu Hương Vị Việt".
  2. Bấm "Gửi đơn xuống Bếp".
- **Tiêu chí chấp nhận:** Backend tạo `Order` với trạng thái `PENDING`, các món ăn có trạng thái `PENDING`.

#### Kịch bản F: Chế biến món ăn tại Bếp (Kitchen KDS Display)
- **Mục tiêu:** Màn hình Bếp tiếp nhận và luân chuyển chế biến.
- **Thực hiện:**
  1. Trên Tab Bếp KDS (`/kitchen`), đơn bàn `B02` xuất hiện tức thì kèm chuông thông báo.
  2. Bếp trưởng bấm "Bắt đầu nấu" $\rightarrow$ Món chuyển sang `COOKING`.
  3. Khi nấu xong, Bếp trưởng bấm "Hoàn thành" $\rightarrow$ Món chuyển sang `READY` (Màu xanh biển, báo bồi bàn ra lấy).
- **Tiêu chí chấp nhận:** Màn hình Bếp cập nhật thời gian thực, hiển thị đầy đủ ghi chú món.

#### Kịch bản G: Tái thẩm định bảo mật DEF-01 (Waiter Served)
- **Mục tiêu:** Chỉ Bồi bàn hoặc Quản lý được bấm "Đã phục vụ ra bàn".
- **Thực hiện:**
  1. Bếp trưởng tại `/kitchen` cố tình tìm nút xác nhận "Đã phục vụ" $\rightarrow$ Không có nút bấm trên UI Bếp. Nếu cố tình giả lập API PATCH $\rightarrow$ Backend trả về 403 Forbidden.
  2. Bồi bàn tại `/waiter` nhận thấy món `READY`, bấm "Đã ra món" $\rightarrow$ Trạng thái chuyển thành `SERVED`.
- **Tiêu chí chấp nhận:** Đúng người đúng việc, ngăn chặn gian lận thời gian phục vụ món.

#### Kịch bản H: Tự động khấu trừ kho theo công thức định lượng (BOM Inventory Lifecycle)
- **Mục tiêu:** Kiểm tra tồn kho nguyên liệu tự động giảm chính xác theo công thức BOM.
- **Thực hiện:**
  1. Thủ kho tại `/inventory` ghi nhận số lượng tồn kho của "Tôm sông tươi" và "Thịt ba chỉ".
  2. Sau khi đơn hàng hoàn tất chế biến/phục vụ, kiểm tra lại số dư kho.
- **Tiêu chí chấp nhận:** Tồn kho giảm đúng tỷ lệ BOM (ví dụ 0.1500 kg tôm cho 2 phần gỏi), ghi sổ bút toán `EXPORT_RECIPE`.

#### Kịch bản I: Chuyển bàn & Gộp bàn (Table Merging & Moving)
- **Mục tiêu:** Khách yêu cầu đổi chỗ hoặc gộp 2 bàn đi chung.
- **Thực hiện:** Lễ tân tại `/reception` chọn bàn `B02`, bấm "Chuyển bàn" sang `B04` đang trống (hoặc chọn gộp bàn `B02` + `B03`).
- **Tiêu chí chấp nhận:** Toàn bộ đơn hàng và phiên phục vụ được chuyển mượt mà sang bàn mới, bàn cũ trả về trạng thái `AVAILABLE`.

#### Kịch bản J: Tính tiền POS, Voucher & Thanh toán (Cashier Billing)
- **Mục tiêu:** Thu ngân kiểm tra hóa đơn, áp mã giảm giá và thu tiền.
- **Thực hiện:**
  1. Thu ngân tại `/cashier` chọn bàn `B04` đang chờ thanh toán.
  2. Xem bảng kê chi tiết món, thuế VAT 8%, nhập mã voucher giảm giá (nếu có).
  3. Chọn phương thức thanh toán: "Tiền mặt" hoặc "Chuyển khoản QR".
  4. Bấm "Xác nhận thanh toán & In hóa đơn".
- **Tiêu chí chấp nhận:** Hóa đơn được xuất với mã duy nhất, bàn `B04` chuyển sang trạng thái `CLEANING` rồi `AVAILABLE`, phiên phục vụ đóng (`CLOSED`).

#### Kịch bản K: Mua hàng PO & Kiểm soát 4 mắt Level 1 (Purchase Order 4-Eyes)
- **Mục tiêu:** Thủ kho lập phiếu nhập, Quản lý chi nhánh phê duyệt.
- **Thực hiện:**
  1. Thủ kho vào `/inventory` (chọn tab **Đơn mua hàng / PO**) tạo đơn đặt hàng nhà cung cấp, tổng tiền 2,500,000 VNĐ $\rightarrow$ Đơn ở trạng thái `DRAFT` / `SUBMITTED`.
  2. Thủ kho không thể tự duyệt đơn của mình.
  3. Quản lý Q1 vào `/inventory` (hoặc điều hướng từ `/admin`) kiểm tra và bấm "Phê duyệt (Approve)".
  4. Thủ kho bấm "Nhập kho thực tế" $\rightarrow$ Tồn kho tự động tăng, giá vốn bình quân gia quyền (WAC) được cập nhật lại.
- **Tiêu chí chấp nhận:** Tuân thủ kiểm soát 4 mắt, cập nhật sổ cái kho chính xác.

#### Kịch bản L: Bắt đầu kiểm kê kho & Đóng băng hoạt động (Stocktake Freeze)
- **Mục tiêu:** Xác minh tính năng mới Checkpoint 5.2B: Chụp snapshot tức thì và Freeze kho.
- **Thực hiện:**
  1. Thủ kho vào `/inventory` (chọn tab **Kiểm kê kho / Stocktake**) tạo phiên kiểm kê mới $\rightarrow$ Trạng thái `DRAFT`.
  2. Bấm "Bắt đầu kiểm đếm (Start Counting)" $\rightarrow$ Phiên chuyển sang `COUNTING`, hệ thống tự động chụp snapshot tồn kho tại đúng giây đó.
  3. Trong khi phiên đang `COUNTING`, bồi bàn hoặc thu ngân thử tạo đơn hàng mới tại Q1 $\rightarrow$ Hệ thống báo lỗi chặn: `Chi nhánh đang thực hiện kiểm kê kho, tạm dừng xuất kho`.
  4. Tại chi nhánh Q3, hoạt động bán hàng vẫn diễn ra bình thường (Cô lập đóng băng theo chi nhánh).
- **Tiêu chí chấp nhận:** Snapshot tươi mới, freeze hoạt động 100%.

#### Kịch bản M: Hoàn tất kiểm kê & Chốt số dư Level 2 (Stocktake Finalize)
- **Mục tiêu:** Kiểm soát 4 mắt Cấp độ 2 khi ghi sổ kế toán.
- **Thực hiện:**
  1. Thủ kho nhập số lượng đếm thực tế, bấm "Nộp duyệt (Submit)".
  2. Quản lý Q1 bấm "Phê duyệt kết quả (Approve)".
  3. Quản lý Q1 không được phép tự chốt sổ vào sổ cái chung.
  4. Super Admin (`admin@huongviet.com`) đăng nhập (vào `/inventory` từ `/super-admin`), kiểm tra mức chênh lệch và bấm "Chốt số dư vào Sổ cái (Finalize/Post)".
- **Tiêu chí chấp nhận:** Hệ thống tự động tạo bút toán điều chỉnh `ADJUSTMENT`, giải phóng trạng thái Freeze của kho.

#### Kịch bản N: Quản lý Ca làm việc Nhân viên (Shift Scheduling)
- **Mục tiêu:** Lập lịch ca sáng/chiều/tối, chống phân ca trùng lặp.
- **Thực hiện:** Quản lý vào `/admin/shifts` phân ca làm việc cho nhân viên trong tuần, thử xếp 1 nhân viên vào 2 ca trùng giờ $\rightarrow$ Hệ thống cảnh báo xung đột lịch.
- **Tiêu chí chấp nhận:** Lịch làm việc trực quan, phân ca không bị chồng chéo.

#### Kịch bản O: Báo cáo Doanh thu Thực & Dự báo Trí tuệ Nhân tạo (Reports & AI Forecast)
- **Mục tiêu:** Xem thống kê doanh thu và phân tích tồn kho AI.
- **Thực hiện:**
  1. Quản lý hoặc Super Admin vào `/admin/reports` (hoặc `/admin`) xem biểu đồ doanh thu theo giờ, theo món bán chạy, tỷ suất lợi nhuận.
  2. Vào `/admin/forecast` xem dự báo tiêu thụ nguyên liệu trong 7 ngày tới dựa trên mô hình dữ liệu thực.
- **Tiêu chí chấp nhận:** Biểu đồ hiển thị sắc nét, dữ liệu tính toán từ hóa đơn thật trong cơ sở dữ liệu.

---

### 4. BIÊN BẢN KÝ NHẬN NGHIỆM THU UAT

| Người Thực Hiện | Vai Trò Kiểm Thử | Chữ Ký / Xác Nhận | Ngày Nghiệm Thu |
| :--- | :--- | :---: | :---: |
| Đại diện Ban Vận hành F&B | Trưởng ban Nghiệp vụ Nhà hàng | `[Chờ UAT]` | ... / 12 / 2026 |
| Đại diện Đội ngũ Công nghệ | Lead QA / Test Coordinator | `[Chờ UAT]` | ... / 12 / 2026 |
| Giám đốc Dự án RMS | Project Director | `[Chờ UAT]` | ... / 12 / 2026 |

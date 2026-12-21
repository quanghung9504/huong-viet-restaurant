# CHECKPOINT 4.0 — REMAINING ISSUES & OPERATIONAL RECOMMENDATIONS
## HƯƠNG VIỆT RESTAURANT MANAGEMENT SYSTEM (RMS)
### DANH MỤC CÁC ĐIỂM CẦN LƯU Ý, GIỚI HẠN & KHUYẾN NGHỊ VẬN HÀNH

**Dự án:** Hương Việt RMS  
**Giai đoạn:** Checkpoint 4.0 — Full System Audit & Verification  
**Ngày lập:** 27/11/2026  

---

## 1. TỔNG QUAN

Sau khi hoàn thành đợt rà soát toàn diện và khắc phục triệt để các lỗi kỹ thuật trong Checkpoint 4.0:
- **Lỗi Blocking / Critical:** **0 lỗi** (Không còn lỗi nào cản trở kiểm thử nghiệm thu thực tế).
- **Lỗi Giao diện / Dead Button:** **0 lỗi** (Toàn bộ 21 trang giao diện đã wire-up API và build thành công 100%).
- **Lỗi Hồi quy / Broken Tests:** **0 lỗi** (Toàn bộ 294/294 tests PASS).

Báo cáo này lập danh mục các điểm đặc thù kiến trúc, giới hạn vận hành có chủ đích và các khuyến nghị thực hành tốt cho người dùng khi tiến hành kiểm thử thực tế (Manual Acceptance Testing).

---

## 2. DANH MỤC CÁC ĐIỂM ĐẶC THÙ & LƯU Ý VẬN HÀNH

### 2.1. Đóng băng vận hành khi Kiểm kê Kho (Operational Freeze)
- **Hành vi hệ thống:** Khi một chi nhánh bắt đầu kiểm đếm thực tế (phiên kiểm kê chuyển sang trạng thái `COUNTING`), toàn bộ các thao tác ghi kho (như Bếp bấm nấu trừ kho BOM, xuất hủy phế phẩm, nhập hàng) tại chi nhánh đó sẽ bị chặn lại và trả về thông báo lỗi:  
  `"Chi nhánh đang trong thời gian đóng băng để kiểm kê kho (STK-xxxx - COUNTING)..."`
- **Lưu ý kiểm thử:** Đây là tính năng an toàn cốt lõi được thiết kế có chủ đích (By-Design) nhằm chống sai lệch số liệu kiểm đếm vật lý. Khi người dùng muốn tiếp tục gọi món và nấu ăn tại chi nhánh đó trong buổi test, cần hoàn thành phiên kiểm kê (chuyển sang `SUBMITTED`/`APPROVED`/`POSTED`) hoặc bấm Hủy phiên (`CANCELLED`).
- **Phạm vi ảnh hưởng:** Chỉ ảnh hưởng đúng chi nhánh đang kiểm kê; các chi nhánh khác vẫn nấu nướng và trừ kho bình thường.

### 2.2. Nguyên tắc Kiểm soát 4 mắt 2 Cấp độ trong Kiểm kê (Four-Eyes Principle)
- **Cấp độ 1:** Thủ kho (`INVENTORY_MANAGER`) sau khi lập và nộp phiếu kiểm đếm (`SUBMITTED`) **KHÔNG ĐƯỢC PHÉP** tự bấm Duyệt (`APPROVE`). Phải dùng tài khoản Quản lý chi nhánh (`MANAGER`) hoặc Quản trị viên (`SUPER_ADMIN`) để duyệt.
- **Cấp độ 2:** Quản lý đã bấm Duyệt (`APPROVE`) **KHÔNG ĐƯỢC PHÉP** tự bấm Chốt sổ ghi sổ cái (`POSTED`/`FINALIZED`). Phải do Quản lý khác hoặc Quản trị viên cấp cao thực hiện chốt sổ.
- **Lưu ý kiểm thử:** Khi test luồng kiểm kê, người kiểm thử cần sử dụng 2 tài khoản khác nhau trên 2 tab trình duyệt riêng biệt để thực hiện đúng quy trình 4 mắt.

### 2.3. Cô lập Phiên làm việc Đa Tab (Multi-Tab Auth)
- Mã thông báo JWT được lưu tại `sessionStorage` của từng tab:
  - Nếu mở Tab 1 đăng nhập Lễ tân và Tab 2 đăng nhập Bếp trưởng: Cả 2 tab hoạt động độc lập, không bị đè quyền.
  - Nếu tắt tab và mở lại tab mới hoàn toàn: Cần đăng nhập lại để lấy token mới vào `sessionStorage` của tab mới đó.

### 2.4. Khóa chống thử mật khẩu (Brute-force Lockout)
- Nếu nhập sai mật khẩu 5 lần liên tiếp trên cùng một tài khoản: Tài khoản sẽ bị tạm khóa trong vòng 15 phút.
- **Lưu ý kiểm thử:** Sử dụng mật khẩu chuẩn `Admin@123456` khi đăng nhập kiểm thử để tránh kích hoạt cơ chế khóa tài khoản.

### 2.5. Hủy món đã vào bếp (Cooking Spoilage)
- Món ăn đã chuyển sang trạng thái `COOKING` (Bếp đang nấu) nếu bị hủy sẽ **KHÔNG ĐƯỢC HOÀN LẠI VÀO TỒN KHO SỐNG**.
- Hệ thống tự động ghi nhận biến động phế phẩm `EXPORT_SPOILAGE` kèm lý do hủy món để nhà hàng kiểm soát hao hụt.

---

## 3. KHUYẾN NGHỊ VẬN HÀNH THỰC TẾ CHO BUỔI TEST THỦ CÔNG

1. **Chuẩn bị trình duyệt:** Khuyến nghị sử dụng trình duyệt Google Chrome hoặc Microsoft Edge phiên bản mới nhất. Mở nhiều tab ẩn danh hoặc tab thường để kiểm thử tương tác đồng thời giữa Lễ tân, Khách hàng, Bồi bàn, Bếp trưởng, Thu ngân và Thủ kho.
2. **Sử dụng đúng 8 tài khoản mẫu:** Sử dụng danh sách tài khoản đã chuẩn hóa với mật khẩu `Admin@123456`.
3. **Môi trường thực thi an toàn:** Kiểm thử trên môi trường Staging/Test (`restaurant_test_db`). Cơ sở dữ liệu Production (`restaurant_db`) tiếp tục được bảo vệ ở chế độ READ-ONLY tuyệt đối.

# CHECKPOINT 4.1 — TEST DATA SETUP & CATALOG REFERENCE
## HƯƠNG VIỆT RMS — PRE-SEEDED TEST DATA IN RESTAURANT_TEST_DB

**Dự án:** Hệ thống Quản lý Nhà hàng & Đặt bàn Trực tuyến Hương Việt RMS  
**Mục tiêu:** Cung cấp danh mục dữ liệu thực nghiệm đã được nạp sẵn trên cơ sở dữ liệu kiểm thử `restaurant_test_db`, giúp người kiểm thử tra cứu nhanh mã bàn, mã món, mã nguyên liệu, voucher và nhà cung cấp khi thực hiện kiểm thử thủ công.  
**Database tham chiếu:** `restaurant_test_db` (Port 5432)  
**Ngày rà soát:** 28/11/2026  

---

## 1. DANH MỤC CHI NHÁNH & KHU VỰC (BRANCHES & AREAS)

Hệ thống đã cấu hình sẵn 2 chi nhánh hoạt động với các khu vực phục vụ cụ thể:

### A. Chi nhánh Quận 1 (HV-Q1) — Mã định danh: `branch-001`
- **Địa chỉ:** 136 Nguyễn Du, Phường Bến Thành, Quận 1, TP. Hồ Chí Minh
- **Trạng thái:** Hoạt động (`isActive: true`)
- **Các khu vực phục vụ:**
  1. `area-001`: **Sảnh Trệt (Trong nhà)** — Khu vực bàn B01 đến B05
  2. `area-002`: **Sân Vườn Sinh Thái** — Khu vực bàn SV-01 đến SV-03
  3. `area-003`: **Phòng VIP Hoàng Gia** — Khu vực phòng VIP-01 và VIP-02

### B. Chi nhánh Quận 3 (HV-Q3) — Mã định danh: `branch-002`
- **Địa chỉ:** 242 Võ Thị Sáu, Phường Võ Thị Sáu, Quận 3, TP. Hồ Chí Minh
- **Trạng thái:** Hoạt động (`isActive: true`)
- **Khu vực phục vụ:** `d1f66bf1-7a8d-4c7f-a745-729c511ddd52` (**Khu A Q3**)

---

## 2. DANH MỤC BÀN ĂN CHI NHÁNH HV-Q1 (RESTAURANT TABLES)

Chi nhánh HV-Q1 có 10 bàn ăn phục vụ đa dạng các nhóm khách:

| Mã bàn (Code) | UUID Bàn ăn | Khu vực (Area) | Sức chứa (Khách) | Trạng thái ban đầu | Phù hợp cho Test Case |
| :---: | :--- | :--- | :---: | :---: | :--- |
| **B01** | `99494e09-e019-42ea-8fb3-1103a64c19df` | Sảnh Trệt | 2 | CLEANING / AVAILABLE | TC-RES-03 (Walk-in), TC-POS-04 |
| **B02** | `17dd54de-ca90-4d38-94cc-9aa85a1f8d9b` | Sảnh Trệt | 4 | CLEANING / AVAILABLE | Phục vụ nhóm 4 người |
| **B03** | `d77ac1c7-206e-46b1-8335-c038c1a9f054` | Sảnh Trệt | 4 | CLEANING / AVAILABLE | Phục vụ nhóm 4 người |
| **B04** | `4dddc2b8-4f1d-4ff1-b41d-903f14a4fee6` | Sảnh Trệt | 6 | **AVAILABLE** | **TC-RES-01, TC-RES-02, TC-POS-01, TC-POS-02** |
| **B05** | `f2e9c39a-2b04-4bbc-a1b1-d64dcaf870c3` | Sảnh Trệt | 8 | CLEANING / AVAILABLE | Nhóm đông người |
| **SV-01** | `5b48cb73-4f96-4857-9d3c-92902e880bb7` | Sân Vườn | 4 | CLEANING / AVAILABLE | Khách ngoài trời |
| **SV-02** | `36100458-e9cc-47de-bc2a-14c00f81591e` | Sân Vườn | 4 | CLEANING / AVAILABLE | Khách ngoài trời |
| **SV-03** | `934fb458-a202-49f3-9817-06bdd4f56b55` | Sân Vườn | 6 | CLEANING / AVAILABLE | Khách ngoài trời |
| **VIP-01** | `a4b17406-3a4c-43ec-b7cf-1f34251caaf8` | VIP | 8 | CLEANING / AVAILABLE | Tiệc riêng tư |
| **VIP-02** | `dfd390cd-f2e0-49a6-a604-a09495d9a3ca` | VIP | 12 | CLEANING / AVAILABLE | Tiệc gia đình lớn |

> [!TIP]
> **HƯỚNG DẪN DỌN BÀN NHANH:**  
> Nếu các bàn đang ở trạng thái `CLEANING` từ các đợt chạy test tự động trước, đăng nhập tài khoản Phục vụ (`phucvu@huongviet.com`), bấm vào bàn và chọn **"Hoàn tất dọn bàn"** để đưa bàn về màu xanh `AVAILABLE` sẵn sàng phục vụ. Riêng bàn **`B04`** hiện tại đang ở trạng thái `AVAILABLE`.

---

## 3. DANH MỤC MÓN ĂN & ĐỊNH MỨC NGUYÊN LIỆU (MENU & BOM)

Cơ sở dữ liệu kiểm thử có 309 món ăn. Dưới đây là các món tiêu biểu phục vụ kịch bản kiểm thử:

### A. Món ăn thông thường (Standard Dishes):
1. **Cơm Chiên Hải Sản Trái Thơm**
   - Mã món: `CM-01`
   - Đơn giá: 145,000 VND
   - Trạng thái: Sẵn sàng phục vụ (`AVAILABLE`)
2. **Món Hải Sản Rang Muối**
   - Mã món: `ITEM-SHARED-1795791043343`
   - Đơn giá: 200,000 VND

### B. Món ăn có Định mức BOM (BOM Consumption Dishes):
1. **Món Bò Lúc Lắc Test v1.9.6** (Dùng cho TC-RES-04, TC-INV-04)
   - Mã món: `ITEM-V196-PAY`
   - UUID: `fb54c2b5-f1fb-4fa2-830d-927a7d1fddd6`
   - Đơn giá: 200,000 VND
   - **Định mức tiêu hao (Recipe):** 0.5 kg nguyên liệu `ING-V196-PAY-BOM` (`Nguyên Liệu Test BOM v1.9.6`)
2. **Món Rau Xào Test Phế Phẩm** (Dùng cho TC-INV-05)
   - Mã món: `ITEM-SPOIL-1793711712780`
   - Đơn giá: 60,000 VND
   - **Định mức tiêu hao (Recipe):** 1.0 kg nguyên liệu `ING-SPOIL-1793711712777` (`Rau Tươi Chế Biến Nhiệt`)

---

## 4. DANH MỤC MÃ KHUYẾN MÃI / VOUCHER HOẠT ĐỘNG

Có 6 mã voucher đang kích hoạt trong hệ thống, phù hợp cho kiểm thử thanh toán POS:

| Mã Voucher (Code) | Loại chiết khấu | Giá trị giảm | Đơn hàng tối thiểu | Trạng thái | Ghi chú áp dụng |
| :---: | :---: | :---: | :---: | :---: | :--- |
| **`HVCHAOBAN`** | Số tiền cố định | **50,000 VND** | 200,000 VND | Kích hoạt | Khách hàng mới (Dùng cho TC-POS-02) |
| **`GIAM50K`** | Số tiền cố định | **50,000 VND** | 300,000 VND | Kích hoạt | Đơn hàng trên 300k |
| **`HUONGVIET10`** | Phần trăm (%) | **10%** | 200,000 VND | Kích hoạt | Giảm 10% tổng bill |
| **`HVVIP100`** | Số tiền cố định | **100,000 VND** | 500,000 VND | Kích hoạt | Khách hàng VIP |
| **`V196TEST10`** | Phần trăm (%) | **10%** | 200,000 VND | Kích hoạt | Voucher kiểm thử v1.9.6 |

---

## 5. DANH MỤC NHÀ CUNG CẤP & TỒN KHO NGUYÊN LIỆU (SUPPLIERS & INVENTORY)

### A. Nhà cung cấp (Suppliers):
1. **Công Ty Nông Sản Sạch Đà Lạt Organic**
   - Mã ID: `sup-001`
   - Số điện thoại: `0263 382 1234`
   - Trạng thái: Đang hợp tác (`isActive: true`)
2. **Hợp Tác Xã Thủy Hải Sản Tươi Sống Vũng Tàu**
   - Mã ID: `sup-002`
   - Số điện thoại: `0254 385 5678`
   - Trạng thái: Đang hợp tác (`isActive: true`)

### B. Tồn kho Chi nhánh (BranchInventory Baseline):
- **Kho HV-Q1 (`branch-001`):** 745 bản ghi tồn kho chi nhánh, đầy đủ số lượng nguyên liệu chuẩn.
- **Kho HV-Q3 (`branch-002`):** 378 bản ghi tồn kho chi nhánh.
- **Trạng thái Đóng băng vận hành (Operational Freeze):**
  - Đã kiểm tra bảng `StocktakeSession`: Tất cả các phiên kiểm kê trong quá khứ đều ở trạng thái `CANCELLED` hoặc `POSTED`.
  - **Hiện tại không có phiên kiểm kê nào ở trạng thái `COUNTING`**.
  - Kho của HV-Q1 và HV-Q3 hoàn toàn mở, sẵn sàng cho các thao tác xuất/nhập kho và bán hàng.

---

## 6. HƯỚNG DẪN BẢO TOÀN DỮ LIỆU KHI KIỂM THỬ THỦ CÔNG

1. **Chỉ ghi nhận vào `restaurant_test_db`:**  
   Người kiểm thử luôn xác nhận Backend đang chạy với biến môi trường `$env:NODE_ENV="test"`.
2. **Ghi lại các mã phát sinh khi thực hiện:**  
   Khi tạo mới đơn đặt bàn, đơn gọi món, đơn mua hàng PO hay hóa đơn, người kiểm thử nên ghi lại mã phát sinh (ví dụ: `PO-202611-0005`, `INV-202611-0012`) vào phần `Actual Result` của kịch bản kiểm thử để tiện đối soát chéo.
3. **Không tự ý chạy script reset dữ liệu trong lúc người khác đang test:**  
   Tránh chạy các script seed hoặc reset cơ sở dữ liệu làm gián đoạn luồng kiểm thử thủ công đang diễn ra.

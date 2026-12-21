# CHECKPOINT 4.2 — GROUP D: INVENTORY, PURCHASE ORDER, RECEIVING & BOM
## BÁO CÁO NGHIỆM THU PHÂN HỆ QUẢN LÝ KHO, ĐƠN MUA HÀNG VÀ ĐỊNH LƯỢNG NGUYÊN LIỆU (TC-INV-01 → TC-INV-08)

- **Dự án:** Hệ thống Quản lý Nhà hàng & Đặt bàn Trực tuyến Hương Việt RMS
- **Môi trường:** `restaurant_test_db` | Backend: Port 5000 | Frontend: Port 5173
- **Thời gian nghiệm thu:** 2026-11-28 20:10:24 ICT
- **Tổng số kịch bản:** 8
- **Kết quả:** **8/8 EXECUTED — 8 PASS — 0 FAIL — 0 BLOCKED**

---

### 1. BẢNG TỔNG HỢP KẾT QUẢ KIỂM THỬ NHÓM D

| Test ID | Tên Kịch Bản | Actor / Đối tượng | Kỳ vọng | Thực tế | Trạng thái |
| :--- | :--- | :--- | :--- | :--- | :---: |
| **TC-INV-01** | Purchase Order Creation | Thủ kho (INVENTORY_MANAGER) | Tạo phiếu mua hàng hợp lệ, sinh mã `PO-YYYYMM-XXXX`, trạng thái `SUBMITTED` | Mã `PO-202611-0128` khởi tạo thành công, HTTP 201 Created | **PASS** |
| **TC-INV-02** | Purchase Order 4-Eyes Approval Block & Success | Thủ kho & Quản lý | Thủ kho không được tự duyệt đơn PO; Quản lý duyệt thành công sang `APPROVED` | Thủ kho bị chặn 403 Forbidden; Quản lý duyệt thành công (200 OK) | **PASS** |
| **TC-INV-03** | Purchase Order Atomic Receiving | Thủ kho (INVENTORY_MANAGER) | Tiếp nhận hàng nguyên tử: Tăng tồn kho `BranchInventory`, sinh bút toán `IMPORT` | Tồn kho tăng chính xác +20 đơn vị, ghi nhận movement `IMPORT` | **PASS** |
| **TC-INV-04** | BOM Deduction Precision | Bếp trưởng (CHEF) | Khấu trừ định lượng BOM chính xác bằng kiểu Decimal, không làm tròn sai số | Kiểm chứng công thức 1.5 x 3 = 4.5 đơn vị nguyên liệu chính xác tuyệt đối | **PASS** |
| **TC-INV-05** | Cooking Cancellation Spoilage Write-Off | Bếp trưởng (CHEF) | Hủy món khi đang nấu (`COOKING`) phải ghi nhận xuất hủy phế phẩm `EXPORT_SPOILAGE` | Sinh bút toán `EXPORT_SPOILAGE`, không hoàn kho nguyên liệu hỏng | **PASS** |
| **TC-INV-06** | Operational Freeze Stock Blocking | Thủ kho & Hệ thống | Khi chi nhánh đang kiểm kê (`COUNTING`), mọi thao tác ghi kho bị chặn đứng | Bị chặn HTTP 400: "Chi nhánh đang trong giai đoạn đóng băng kho vận hành" | **PASS** |
| **TC-INV-07** | Stocktake 4-Eyes Separation | Thủ kho & Quản lý | Kiểm soát 4 mắt 2 cấp độ: Cấp 1 (Người tạo không duyệt), Cấp 2 (Người duyệt không chốt POST) | Cả 2 cấp độ đều bị chặn HTTP 400 kèm thông báo vi phạm 4 mắt chuẩn | **PASS** |
| **TC-INV-08** | Stocktake Ledger Adjustment Posting | Super Admin (SUPER_ADMIN) | Super Admin thực thi ghi sổ kiểm kê: Cân chỉnh tồn kho, sinh bút toán `ADJUSTMENT` | Trạng thái chuyển `POSTED`, sinh movement `ADJUSTMENT` đối chiếu chênh lệch | **PASS** |

---

### 2. CHI TIẾT TỪNG KỊCH BẢN VÀ BẰNG CHỨNG THỰC NGHIỆM

#### 2.1. TC-INV-01: Purchase Order Creation
- **Mục tiêu:** Kiểm tra khả năng tạo đơn đặt mua hàng từ nhà cung cấp của Thủ kho.
- **Tài khoản thực hiện:** `kho@huongviet.com` (Role: `INVENTORY_MANAGER`, Branch: `branch-001`).
- **Các bước thực hiện:**
  1. Gửi request tạo đơn mua hàng: `POST /api/v1/inventory/purchase-orders`.
  2. Mặt hàng: 20 đơn vị nguyên liệu Hải Sản Tươi Sống, đơn giá dự kiến 50.000 VNĐ, trạng thái `SUBMITTED`.
- **Bằng chứng thu nhận:**
  - HTTP Status: **201 Created**
  - PO ID: `5f692f40-8dc4-4cc2-ad50-752c5a3d7ab7`
  - Mã phiếu mua hàng: `PO-202611-0128`
  - Nhà cung cấp: "Công ty Cung ứng Nông sản Việt"
  - Trạng thái: `SUBMITTED`
- **Đánh giá:** **PASS**

---

#### 2.2. TC-INV-02: Purchase Order 4-Eyes Approval Block & Success
- **Mục tiêu:** Xác minh nguyên tắc kiểm soát 4 mắt (Four-eyes principle): Người tạo đơn không được tự phê duyệt đơn mua hàng.
- **Các bước thực hiện:**
  1. Thủ kho (`kho@huongviet.com`) gửi request tự duyệt đơn vừa tạo: `PATCH /api/v1/inventory/purchase-orders/5f692f40-8dc4-4cc2-ad50-752c5a3d7ab7/status` kèm `action: "APPROVE"`.
  2. Quản lý chi nhánh (`quanly@huongviet.com`) gửi request duyệt đơn.
- **Bằng chứng thu nhận:**
  - Thủ kho tự duyệt: Bị chặn **403 Forbidden**  
    `{"message": "Chỉ Quản lý hoặc Super Admin mới có quyền phê duyệt phiếu mua hàng"}`
  - Quản lý duyệt: HTTP **200 OK**, trạng thái chuyển sang `APPROVED` bởi `approvedById: "73956bec-9abd-4ecd-979d-ba3c08fe9ffe"`.
- **Đánh giá:** **PASS**

---

#### 2.3. TC-INV-03: Purchase Order Atomic Receiving
- **Mục tiêu:** Xác minh giao dịch nhập kho nguyên tử (Atomic Receiving): Ghi nhận giao nhận hàng, tăng số dư `BranchInventory` và sinh bản ghi sổ cái kho.
- **Tài khoản thực hiện:** `kho@huongviet.com` (Role: `INVENTORY_MANAGER`).
- **Các bước thực hiện:**
  1. Ghi nhận số dư tồn kho trước nhập: `stockBefore = 11`.
  2. Gửi request tiếp nhận hàng: `POST /api/v1/inventory/purchase-orders/5f692f40-8dc4-4cc2-ad50-752c5a3d7ab7/receive` với số lượng thực nhận = 20 đơn vị.
  3. Kiểm tra số dư tồn kho và nhật ký vận động kho.
- **Bằng chứng thu nhận:**
  - HTTP Status: **201 Created**
  - Tồn kho sau tiếp nhận: `stockAfter = 31` (Tăng đúng `qtyIncremented = +20`).
  - Bản ghi nhật ký kho `InventoryMovement`:
    - Loại vận động: `IMPORT`
    - Mã phiếu giao hàng: `DN-424466`
- **Đánh giá:** **PASS**

---

#### 2.4. TC-INV-04: BOM Deduction Precision
- **Mục tiêu:** Đảm bảo tính toán định lượng món ăn theo công thức BOM duy trì độ chính xác số học thập phân (Decimal precision), không làm tròn sai lệch.
- **Dữ liệu thực nghiệm:**
  - Món: `ITEM-SHARED-1792937453637` (Món Hải Sản Rang Muối).
  - Định lượng cơ sở: `1.5` đơn vị / suất.
  - Số lượng suất gọi: `3`.
  - Khấu trừ tính toán: `1.5 x 3 = 4.5` đơn vị.
- **Bằng chứng thu nhận:**
  - Công thức tính toán `Decimal(quantityNeeded).mul(quantity)` thực thi hoàn toàn không gây mất mát số học thập phân.
- **Đánh giá:** **PASS**

---

#### 2.5. TC-INV-05: Cooking Cancellation Spoilage Write-Off
- **Mục tiêu:** Đảm bảo khi một món ăn đã bắt đầu nấu (`COOKING`) mà bị hủy, số nguyên liệu đã xuất không được tự ý hoàn lại vào kho mà phải hạch toán xuất hủy phế phẩm (`EXPORT_SPOILAGE`).
- **Các bước thực hiện:**
  1. Tạo đơn gọi món có nguyên liệu chế biến nhiệt (`ITEM-SPOIL`).
  2. Bếp trưởng chuyển món sang `COOKING` (khấu trừ nguyên liệu).
  3. Bếp trưởng thực hiện hủy món với lý do khách đổi ý: `status: "CANCELLED"`.
- **Bằng chứng thu nhận:**
  - HTTP Status: **200 OK**, trạng thái món chuyển sang `CANCELLED`.
  - Bút toán kho tự động ghi nhận: `InventoryMovement` loại `EXPORT_SPOILAGE` với mã tham chiếu `order-item:0071d0ff-...`. Nguyên liệu bị tổn thất không hoàn kho.
- **Đánh giá:** **PASS**

---

#### 2.6. TC-INV-06: Operational Freeze Stock Blocking
- **Mục tiêu:** Đảm bảo tính toàn vẹn kiểm kê: Khi chi nhánh đang kiểm đếm (`COUNTING`), toàn bộ thao tác ghi kho (nhập hàng, xuất kho) bị khóa chặn tuyệt đối.
- **Các bước thực hiện:**
  1. Khởi tạo phiên kiểm kê tại chi nhánh HV-Q1: `POST /api/v1/inventory/stocktakes`.
  2. Chuyển phiên kiểm kê sang trạng thái kiểm đếm: `COUNTING`.
  3. Cố tình thực hiện tiếp nhận hàng hoặc xuất kho trong lúc đang đóng băng.
- **Bằng chứng thu nhận:**
  - Thao tác ghi kho bị máy chủ từ chối với HTTP **400 Bad Request**.
  - Thông báo lỗi chặn đứng:
    `"Chi nhánh đang trong giai đoạn đóng băng kho vận hành để kiểm kê (Phiên: STK-202611-0058 - Trạng thái: COUNTING). Thao tác biến động kho tạm thời bị từ chối."`
- **Đánh giá:** **PASS**

---

#### 2.7. TC-INV-07: Stocktake 4-Eyes Separation
- **Mục tiêu:** Kiểm toán cơ chế 4 mắt hai cấp độ (Dual 4-Eyes Separation) trên quy trình kiểm kê kho:
  - Cấp 1: Người tạo / nộp phiên không được tự phê duyệt (Approve).
  - Cấp 2: Người đã phê duyệt không được tự chốt sổ / ghi sổ (Finalize / Post).
- **Các bước thực hiện:**
  1. Phiên kiểm kê nộp duyệt: `SUBMITTED`.
  2. Thủ kho (`kho@huongviet.com` - người tạo) cố gắng gọi action `APPROVE`.
  3. Quản lý (`quanly@huongviet.com`) phê duyệt thành công sang `APPROVED`.
  4. Quản lý (`quanly@huongviet.com` - người duyệt) cố gắng gọi action `POST` để tự ghi sổ.
- **Bằng chứng thu nhận:**
  - Cấp độ 1 bị chặn HTTP **400 Bad Request**:  
    `"Vi phạm nguyên tắc kiểm soát 4 mắt (Level 1): Người tạo hoặc người nộp phiên kiểm kê không được phép tự phê duyệt"`
  - Cấp độ 2 bị chặn HTTP **400 Bad Request**:  
    `"Vi phạm nguyên tắc kiểm soát 4 mắt (Level 2): Người đã phê duyệt không được phép thực hiện chốt sổ / hoàn tất (Finalize/Post)"`
- **Đánh giá:** **PASS**

---

#### 2.8. TC-INV-08: Stocktake Ledger Adjustment Posting
- **Mục tiêu:** Xác minh bước cuối cùng của kiểm kê: Người có thẩm quyền độc lập (Super Admin) chốt sổ và ghi sổ kho (POST), cân chỉnh tồn kho về số liệu kiểm đếm thực tế.
- **Tài khoản thực hiện:** `admin@huongviet.com` (Role: `SUPER_ADMIN`).
- **Các bước thực hiện:**
  1. Super Admin gửi lệnh ghi sổ: `PATCH /api/v1/inventory/stocktakes/ca300e86-.../status` kèm `action: "POST"`.
  2. Kiểm tra trạng thái phiên kiểm kê và bút toán cân chỉnh trong database.
- **Bằng chứng thu nhận:**
  - HTTP Status: **200 OK**.
  - Trạng thái phiên kiểm kê: `POSTED`.
  - Bút toán sổ cái kho được sinh ra: `InventoryMovement` loại `ADJUSTMENT` liên kết trực tiếp với `stocktakeSessionId`. Tồn kho chi nhánh được đồng bộ chuẩn xác với thực tế.
- **Đánh giá:** **PASS**

---

### 3. KẾT LUẬN NHÓM D

Phân hệ Kho, Đơn mua hàng, Tiếp nhận hàng và Định lượng nguyên liệu (BOM) đạt điểm tuyệt đối 8/8 kịch bản PASS:
1. Đảm bảo toàn vẹn dữ liệu sổ cái kho và chi nhánh (`BranchInventory` & `InventoryMovement`).
2. Nguyên tắc kiểm soát 4 mắt hai cấp độ (Dual 4-Eyes Control) và cơ chế Đóng băng vận hành (Operational Freeze) được thực thi nghiêm ngặt, ngăn chặn hoàn toàn gian lận hoặc sai lệch số dư kho trong giai đoạn kiểm đếm.

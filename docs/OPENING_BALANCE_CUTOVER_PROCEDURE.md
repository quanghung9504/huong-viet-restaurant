# QUY TRÌNH CHỐT SỐ LIỆU & CHUYỂN ĐỔI SỐ DƯ ĐẦU KỲ
## (OPENING BALANCE CUTOVER OPERATIONAL PROCEDURE)
### HỆ THỐNG QUẢN LÝ NHÀ HÀNG & ĐẶT BÀN TRỰC TUYẾN HƯƠNG VIỆT RMS
**Mã tài liệu:** SOP-INV-CUTOVER-202611  
**Phiên bản:** v1.0 — Chuẩn hoá quy trình kiểm kê & chuyển giao số dư  
**Đối tượng áp dụng:** Ban Giám đốc, Kế toán trưởng, Quản lý chi nhánh (HV-Q1 & HV-Q3), Tổ kiểm kê, Đội ngũ DBA & Kỹ thuật hệ thống.

---

## 1. MỤC TIÊU VÀ NGUYÊN TẮC CỐT LÕI

1. **Khắc phục triệt để tồn kho ảo:** Không tự động phân bổ hoặc sao chép tồn kho tổng hiện có trên Production sang các chi nhánh. Mọi số liệu khởi tạo phải phản ánh chính xác số lượng hàng hoá vật lý tại từng kho.
2. **Đóng băng hoạt động ghi kho (Operational Freeze):** Đảm bảo tại thời điểm kiểm kê và cutover, không có bất kỳ giao dịch kho nào (bán hàng, hủy hàng, nhập hàng) xảy ra ngầm dẫn đến sai lệch snapshot.
3. **Nguyên tắc bốn mắt (Four-Eyes Principle):** Mọi số liệu đếm thực tế phải được xác nhận chéo bởi 2 tổ độc lập và ký duyệt bởi Kế toán trưởng trước khi ghi vào cơ sở dữ liệu.
4. **Không tái sử dụng dữ liệu kiểm kê trôi nổi:** Dữ liệu kiểm kê chỉ có giá trị hiệu lực trong khung giờ cutover được xác định trước. Tuyệt đối không sử dụng kết quả kiểm kê cũ cho một thời điểm cutover khác mà không thực hiện đối soát lại từ đầu.

---

## 2. DÒNG THỜI GIAN CUTOVER (CUTOVER TIMELINE & MILESTONES)

Khung giờ thực hiện khuyến nghị: **01:30 AM – 06:00 AM** (Sau khi nhà hàng đóng cửa ca tối và trước khi ca sáng bắt đầu nhận đơn mới).

```
01:30 AM                02:00 AM                      03:30 AM             04:30 AM              05:00 AM          06:00 AM
   |-----------------------|-----------------------------|--------------------|---------------------|-----------------|
Giai đoạn 1             Giai đoạn 2                   Giai đoạn 3          Giai đoạn 4           Giai đoạn 5       Giai đoạn 6
Xử lý dở dang           Dừng ghi kho & Freeze         Kiểm kê vật lý       Đối soát & Ký duyệt   Ghi Opening Bal.  Unfreeze & Go-Live
(Clean In-flight)       (Cutoff Snapshot)             (Dual Counting)      (Exception Report)    (DB Injection)    (KDS / POS mở)
```

---

## 3. CHI TIẾT CÁC GIAI ĐOẠN THỰC HIỆN

### GIAI ĐOẠN 1: XỬ LÝ GIAO DỊCH DỞ DANG (01:30 AM – 02:00 AM)
Trước khi đóng băng hệ thống, các quản lý ca và thu ngân phải giải phóng toàn bộ nghiệp vụ treo:

1. **Đơn món đang chế biến tại bếp (In-flight KDS Orders):**
   * Tất cả các bàn đang phục vụ phải hoàn tất thanh toán hoặc hủy món dở dang.
   * KDS của bếp B01, B02 tại `HV-Q1` và `HV-Q3` phải đưa về trạng thái `COMPLETED` (Hết món chờ).
   * Không để bất kỳ `OrderItem` nào ở trạng thái `PREPARING` hoặc `PENDING`.
2. **Phiếu nhập hàng đang nhận dở (In-flight Purchase Orders):**
   * Các lô hàng từ nhà cung cấp giao trong ngày phải được nhận kho dứt điểm (`COMPLETED`) hoặc lập biên bản lưu kho riêng biệt (không đưa vào khu vực kiểm kê).
   * Phiếu nhập kho dở dang phải được chuyển thành `RECEIVED` hoặc `CANCELLED` trước 02:00 AM.
3. **Phiếu xuất kho & Cân chỉnh kho chờ duyệt:**
   * Tất cả các yêu cầu xuất hủy (`EXPORT_SPOILAGE`), xuất bếp định lượng phải được duyệt hoàn tất.
   * Đảm bảo hàng đợi giao dịch kho trong Redis/Socket.IO bằng 0.

---

### GIAI ĐOẠN 2: THIẾT LẬP OPERATIONAL FREEZE & CUTOFF (02:00 AM)
1. **Khóa chức năng ghi kho trên ứng dụng:**
   * Bật cờ hệ thống `MAINTENANCE_MODE = true` trên API Gateway.
   * Thu ngân và phục vụ chỉ có quyền tra cứu (Read-Only).
   * Vô hiệu hoá các API tạo đơn, hoàn tiền, nhận hàng nhà cung cấp.
2. **Thiết lập mốc thời gian chốt số liệu (Cutoff Timestamp):**
   * Ghi nhận thời điểm chính thức: `2026-11-28 02:00:00`.
   * Tất cả các biên bản kiểm kê vật lý đều đối chiếu căn cứ theo mốc thời gian này.

---

### GIAI ĐOẠN 3: KIỂM KÊ VẬT LÝ TẠI TỪNG CHI NHÁNH (02:00 AM – 03:30 AM)
1. **Phân bổ nhân sự kiểm kê:**
   * Mỗi chi nhánh thành lập 2 Tổ kiểm đếm độc lập:
     * **Tổ 1:** Nhân viên thủ kho + Quản lý quầy bar/bếp.
     * **Tổ 2:** Nhân viên kế toán chi nhánh + Giám sát chất lượng.
2. **Quy tắc kiểm đếm thực tế:**
   * Sử dụng biểu mẫu chuẩn [OPENING_STOCKTAKE_HV_Q1.xlsx](file:///e:/Hệ%20thống%20quản%20lý%20nhà%20hàng%20và%20đặt%20bàn%20trực%20tuyến/docs/OPENING_STOCKTAKE_HV_Q1.xlsx) và [OPENING_STOCKTAKE_HV_Q3.xlsx](file:///e:/Hệ%20thống%20quản%20lý%20nhà%20hàng%20và%20đặt%20bàn%20trực%20tuyến/docs/OPENING_STOCKTAKE_HV_Q3.xlsx).
   * Đếm tuần tự từ nguyên liệu 1 đến 376 theo phân khu (Kho lạnh, Kho mát, Kho đồ khô, Quầy bar).
   * Cột số lượng thực tế được điền độc lập:
     * `physicalCount` (Cột F): Số đếm được thực tế tại kho.
     * `damagedQuantity` (Cột G): Hàng hỏng, ôi thiu, hết hạn phải cách ly loại bỏ.
     * `pendingReceiptQuantity` (Cột H): Hàng đã thực tế nhập vào kho nhưng chưa lên hóa đơn/phiếu nhập.
     * `reservedOrUnprocessedQuantity` (Cột I): Hàng đang sơ chế sẵn cho ca sáng.
   * Số lượng tồn chốt đầu kỳ được tính tự động theo công thức:
     $$\text{acceptedOpeningQuantity} = \text{physicalCount} - \text{damagedQuantity} + \text{pendingReceiptQuantity} - \text{reservedOrUnprocessedQuantity}$$
3. **Cảnh báo lỗi nhập liệu:**
   * Nếu $\text{acceptedOpeningQuantity} < 0$, bảng tính lập tức hiển thị `CẢNH BÁO: ÂM`.
   * Các ô chưa đếm hiển thị `CHƯA KIỂM ĐẾM`.

---

### GIAI ĐOẠN 4: ĐỐI SOÁT DỮ LIỆU & PHÊ DUYỆT BỐN MẮT (03:30 AM – 04:30 AM)
Sau khi hai tổ hoàn tất nhập liệu vào file Excel, Tổ trưởng kiểm kê chuyển file về Ban Kiểm toán Trung tâm để thực hiện quy trình kiểm toán tự động.

#### Quy trình 8 bước kiểm toán dữ liệu đầu vào:
1. **Kiểm tra tính toàn vẹn danh mục:** Phải đủ chính xác 376 nguyên liệu, không thừa, không thiếu.
2. **Kiểm tra trùng lặp:** Không có trùng lặp `ingredientId` hoặc `ingredientCode`.
3. **Kiểm tra số lượng âm:** Số lượng `acceptedOpeningQuantity` $\ge 0$ cho tất cả các dòng.
4. **Kiểm tra đơn vị tính:** Khớp 100% với `baseUnit` hệ thống (`kg`, `gói`, `g`).
5. **Kiểm tra đơn giá vốn (`actualUnitCost`):** Đảm bảo giá vốn $> 0$ đối với các mặt hàng có giá trị thương mại.
6. **Kiểm tra sai lệch giữa 2 tổ đếm:** Nếu sai lệch vượt ngưỡng $1\%$ hoặc vượt quá $50.000$ VNĐ, bắt buộc phải đếm lại ngay tại chỗ (Blind recount).
7. **Kiểm tra các nguyên liệu không có số liệu:** Xác nhận mặt hàng đó thực sự có tồn kho bằng $0$ (hết hàng) hay bị bỏ sót.
8. **Tổng hợp giá trị:** Tính toán tổng tồn kho và tổng giá trị tồn kho của từng chi nhánh.

#### Ký duyệt biên bản:
* Trưởng chi nhánh, Trưởng 2 tổ kiểm kê, Kế toán kho và Kế toán trưởng ký biên bản giấy và chốt chữ ký số trên file Excel.
* File Excel được khoá chỉnh sửa (Protect Sheet với mật khẩu cấp quản lý).

---

### GIAI ĐOẠN 5: THỰC THI GHI SỔ OPENING BALANCE (04:30 AM – 05:00 AM)
1. **Thực thi bởi DBA:**
   * DBA chạy script nạp số liệu theo thiết kế trong [OPENING_BALANCE_LEDGER_DESIGN.md](file:///e:/Hệ%20thống%20quản%20lý%20nhà%20hàng%20và%20đặt%20bàn%20trực%20tuyến/docs/OPENING_BALANCE_LEDGER_DESIGN.md).
   * Toàn bộ thao tác ghi vào `BranchInventory` và `InventoryMovement` diễn ra trong một giao dịch `BEGIN ... COMMIT` nguyên tử.
2. **Kiểm tra đối soát tự động:**
   * Script kiểm tra số lượng bản ghi tạo ra tại mỗi chi nhánh phải đúng bằng 376.
   * Nếu có bất kỳ lỗi nào, giao dịch `ROLLBACK` toàn bộ, không để lại dữ liệu dở dang.

---

### GIAI ĐOẠN 6: DỠ BỎ ĐÓNG BĂNG & MỞ LẠI HỆ THỐNG (05:00 AM – 06:00 AM)
1. **Điều kiện mở lại hệ thống (Unfreeze Criteria):**
   * Cả 2 chi nhánh `HV-Q1` và `HV-Q3` đều đã nạp đủ 376 nguyên liệu trong `BranchInventory`.
   * Số lượng tồn kho phản ánh đúng biên bản đã ký.
   * Kiểm thử Smoke Test tạo đơn và xuất kho theo BOM thành công trên môi trường Production với tài khoản test.
2. **Mở cổng hệ thống:**
   * Tắt cờ `MAINTENANCE_MODE = false`.
   * Cho phép nhân viên ca sáng đăng nhập, KDS nhận đơn và quầy thu ngân hoạt động bình thường.

---

## 4. XỬ LÝ SỰ CỐ & NGOẠI LỆ (EXCEPTION HANDLING)

| Tình huống ngoại lệ | Hướng xử lý bắt buộc |
| :--- | :--- |
| **Quá giờ bảo trì (vượt 05:00 AM) mà chưa đếm xong** | Kế toán trưởng có quyền quyết định: Hoặc hoãn cutover (hệ thống giữ nguyên trạng thái cũ không ghi số dư mới), hoặc tăng cường nhân sự từ tổ ca sáng hỗ trợ đếm nốt. Tuyệt đối không tự ý điền bừa số liệu để kịp giờ. |
| **Phát hiện sai sót sau khi đã mở hệ thống** | Không được sửa đổi số dư đầu kỳ trong DB. Lập phiên kiểm kê cân chỉnh (`StocktakeSession`) với loại `ADJUSTMENT` để bù trừ. |
| **Dữ liệu kiểm kê bị hoãn quá 24h** | Nếu đợt cutover bị hủy vì lý do kỹ thuật, file kiểm kê của ngày hôm nay **KHÔNG ĐƯỢC** sử dụng cho ngày mai. Phải thực hiện kiểm kê lại tại thời điểm cutover mới. |

---

## 5. KẾT LUẬN & TRÁCH NHIỆM

Quy trình này là căn cứ pháp lý và kỹ thuật duy nhất để tiến hành khởi tạo số dư đầu kỳ cho Hương Việt RMS. Mọi hành vi làm sai quy trình, tự động sao chép số liệu hoặc bỏ qua bước ký duyệt kiểm toán sẽ bị xử lý kỷ luật theo quy định vận hành của công ty.

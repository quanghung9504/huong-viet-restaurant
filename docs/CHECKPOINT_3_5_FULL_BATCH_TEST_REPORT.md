# BÁO CÁO KIỂM THỬ TOÀN LÔ 376 NGUYÊN LIỆU (FULL BATCH TEST REPORT)
## CHECKPOINT 3.5 — FULL BATCH VALIDATION & OPERATIONAL FREEZE AUDIT
### HỆ THỐNG QUẢN LÝ NHÀ HÀNG & ĐẶT BÀN TRỰC TUYẾN HƯƠNG VIỆT RMS

**Mã tài liệu:** REP-BATCH-3.5-202611  
**Thời gian thực thi:** 2026-11-27 19:59:55 (GMT+7)  
**Môi trường thực hiện:** `restaurant_test_db` (PostgreSQL 16, Port 5432)  
**Trạng thái Production Database (`restaurant_db`):** 100% Nguyên vẹn (27 bảng gốc, 376 nguyên liệu, 720 biến động lịch sử không bị can thiệp).  
**Kết quả chung:** 🟢 **PASSED 100% — ĐỐI SOÁT TOÀN DIỆN 376/376 NGUYÊN LIỆU TRÊN CẢ 2 CHI NHÁNH**

---

## 1. MỤC TIÊU VÀ NGUYÊN TẮC THỰC HIỆN

1. Kiểm thử tải và tính toàn vẹn khi nạp trọn bộ danh mục **376 nguyên liệu thực tế** vào phân hệ quản lý kho độc lập theo chi nhánh (`BranchInventory`).
2. Thực hiện độc lập trên 2 chi nhánh: **HV-Q1** (`branch-001`) và **HV-Q3** (`branch-002`).
3. Xác minh tính nhất quán giữa số dư tức thời `BranchInventory.currentStock` và sổ cái biến động `InventoryMovement.balanceAfter`.
4. Bảo đảm 100% các phép tính số lượng và tiền tệ sử dụng `NUMERIC(14,4)` và `NUMERIC(14,2)` qua `Prisma.Decimal`, loại trừ hoàn toàn sai số trôi nổi của JavaScript `Number`.

> [!WARNING]
> Toàn bộ số lượng và đơn giá sử dụng trong đợt Full Batch Test này là dữ liệu kiểm thử giả định (deterministic rehearsal dataset) để kiểm chứng khả năng chịu tải và tính đúng đắn của logic tính toán. Số liệu này **tuyệt đối không được xem là số tồn kho thực tế** của nhà hàng.

---

## 2. KẾT QUẢ KIỂM THỬ TOÀN LÔ TỪNG CHI NHÁNH

### 2.1. Chi nhánh Hương Việt Quận 1 (`HV-Q1`)
* **Mã tham chiếu giao dịch (`referenceId`):** `OPB-FULLBATCH-HV-Q1-20261128`
* **Hệ số số lượng thử nghiệm:** `(index + 1) * 0.5000` (Tăng dần từ $0.5000$ đến $188.0000$)
* **Thời gian nạp giao dịch (Transaction Execution Time):** **1.109 mili-giây** ($\approx 1.11$ giây)
* **Tốc độ xử lý (Throughput):** **339,0 nguyên liệu / giây**
* **Kết quả đối soát:**
  * Số lượng bản ghi `BranchInventory` tạo mới / cập nhật: **376 / 376**
  * Số lượng bản ghi `InventoryMovement` tạo mới: **376 / 376**
  * Tổng số lượng tồn kho nạp (`totalQuantity`): **35.438,0000** (Khớp kỳ vọng 100%)
  * Tổng giá trị tồn kho nạp (`totalValuation`): **3.963.120.000 VNĐ** (Khớp kỳ vọng 100%)
  * Số dòng có `balanceBefore != 0`: **0 dòng (0%)**
  * Số dòng có sai lệch `BranchInventory.currentStock` so với `balanceAfter`: **0 dòng (0%)**
  * Số dòng phát hiện số lượng âm: **0 dòng (0%)**
  * Số dòng lỗi phát hiện (Line Errors): **0 lỗi**
* **Đánh giá:** 🟢 **PASSED 100%**

---

### 2.2. Chi nhánh Hương Việt Quận 3 (`HV-Q3`)
* **Mã tham chiếu giao dịch (`referenceId`):** `OPB-FULLBATCH-HV-Q3-20261128`
* **Hệ số số lượng thử nghiệm:** `(index + 1) * 0.2500` (Tăng dần từ $0.2500$ đến $94.0000$)
* **Thời gian nạp giao dịch (Transaction Execution Time):** **1.106 mili-giây** ($\approx 1.11$ giây)
* **Tốc độ xử lý (Throughput):** **340,0 nguyên liệu / giây**
* **Kết quả đối soát:**
  * Số lượng bản ghi `BranchInventory` tạo mới / cập nhật: **376 / 376**
  * Số lượng bản ghi `InventoryMovement` tạo mới: **376 / 376**
  * Tổng số lượng tồn kho nạp (`totalQuantity`): **17.719,0000** (Khớp kỳ vọng 100%)
  * Tổng giá trị tồn kho nạp (`totalValuation`): **1.981.560.000 VNĐ** (Khớp kỳ vọng 100%)
  * Số dòng có `balanceBefore != 0`: **0 dòng (0%)**
  * Số dòng có sai lệch `BranchInventory.currentStock` so with `balanceAfter`: **0 dòng (0%)**
  * Số dòng phát hiện số lượng âm: **0 dòng (0%)**
  * Số dòng lỗi phát hiện (Line Errors): **0 lỗi**
* **Đánh giá:** 🟢 **PASSED 100%**

---

## 3. BẢNG TỔNG HỢP SO SÁNH ĐỐI SOÁT TOÀN DIỆN

| Chỉ số kiểm thử lô | Chi nhánh HV-Q1 | Chi nhánh HV-Q3 | Toàn hệ thống diễn tập |
| :--- | :---: | :---: | :---: |
| **Tổng số nguyên liệu yêu cầu** | 376 | 376 | 376 |
| **Tổng số nguyên liệu đã nạp thực tế** | **376 (100%)** | **376 (100%)** | **752 lượt bản ghi** |
| **Số lượng nguyên liệu bị thiếu** | **0** | **0** | **0** |
| **Số lượng nguyên liệu bị thừa / trùng** | **0** | **0** | **0** |
| **Thời gian khóa và commit transaction** | **1,11 giây** | **1,11 giây** | **Tổng thời gian: 2,22 giây** |
| **Khớp `balanceBefore == 0.0000`** | 376 / 376 | 376 / 376 | 100% |
| **Khớp `balanceAfter == quantity`** | 376 / 376 | 376 / 376 | 100% |
| **Khớp `currentStock == balanceAfter`**| 376 / 376 | 376 / 376 | 100% |
| **Khớp đơn giá vốn (`unitCost`)** | 376 / 376 | 376 / 376 | 100% |
| **Tính hợp lệ kiểu dữ liệu Decimal(14,4)** | 100% | 100% | Không lỗi làm tròn IEEE 754 |

---

## 4. KẾT LUẬN KIỂM THỬ TOÀN LÔ 376 NGUYÊN LIỆU

1. Hệ thống đã chứng minh khả năng nạp và đối soát hoàn hảo **376 nguyên liệu trong một giao dịch nguyên tử duy nhất**, thời gian thực thi chỉ mất $\approx 1,1$ giây cho mỗi chi nhánh.
2. Không có bất kỳ sai lệch nào giữa bảng tồn kho tức thời và sổ cái lịch sử biến động.
3. Không phát sinh tình trạng nghẽn hàng đợi (bottleneck) hay timeout transaction (giới hạn timeout $30$ giây).
4. Phân hệ sẵn sàng tiếp nhận số liệu kiểm kê thực tế của cả 2 chi nhánh ngay khi hoàn tất kiểm đếm tại kho.

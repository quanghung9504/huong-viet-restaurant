# BÁO CÁO ĐỐI SOÁT DỮ LIỆU TỒN KHO LỊCH SỬ (INVENTORY DATA RECONCILIATION REPORT)
## HƯƠNG VIỆT RMS — ENTERPRISE INVENTORY HISTORICAL RECONCILIATION
### Chế độ: STRICT AUDIT — ZERO ASSUMPTION — ZERO ARBITRARY DATA ALLOCATION

**Dự án:** Hệ thống Quản lý Nhà hàng & Đặt bàn Trực tuyến Hương Việt RMS  
**Phiên bản:** v1.0 Production Readiness  
**Thời điểm thực thi:** 2026-11-26  
**Chi nhánh liên quan:**
- `HV-Q1`: Chi nhánh Quận 1 (Mã: `HV-Q1`, ID: `branch-001`)
- `HV-Q3`: Chi nhánh Quận 3 (Mã: `HV-Q3`, ID: `branch-002`)

---

## 1. NGUYÊN TẮC BẢO TOÀN DỮ LIỆU LỊCH SỬ

Hệ thống Hương Việt RMS trước giai đoạn Checkpoint 3.1 lưu trữ số dư kho tại cột toàn cục `Ingredient.currentStock` và các biến động tại `InventoryMovement` chưa có trường `branchId`.

> [!CAUTION]
> **QUY TẮC AN TOÀN BẮT BUỘC:**
> 1. **TUYỆT ĐỐI KHÔNG** chia đôi số dư (50/50) giữa HV-Q1 và HV-Q3.
> 2. **TUYỆT ĐỐI KHÔNG** gán ngẫu nhiên `branchId` cho các giao dịch lịch sử.
> 3. **TUYỆT ĐỐI KHÔNG** tự động sao chép số dư cũ để tạo Opening Balance cho cả hai chi nhánh.
> 4. **TUYỆT ĐỐI KHÔNG** cộng dồn tồn kho lịch sử vào số dư mới một lần nữa.
> 5. Mọi dữ liệu không thể chứng minh chi nhánh bằng vết giao dịch liên kết bắt buộc phải được đánh dấu: **`WAITING FOR PHYSICAL STOCKTAKE` (Chờ kiểm kê thực địa)**.

---

## 2. PHÂN LOẠI & MA TRẬN ĐỐI SOÁT DỮ LIỆU HIỆN HỮU

Dữ liệu trên cơ sở dữ liệu Production `restaurant_db` được phân loại thành 6 nhóm cụ thể:

| Nhóm dữ liệu | Số lượng bản ghi | Khả năng xác định chi nhánh (Branch Identifiability) | Phương pháp đối soát & Xử lý |
|---|---|---|---|
| **Nhóm 1: Biến động xuất bếp (EXPORT_RECIPE)** | 521 bản ghi | **Xác định chính xác 100%** qua `referenceId`: `order-item:xxx:yyy` $\to$ `OrderItem` $\to$ `Order` $\to$ `ServiceSession.branchId`. | Có thể hồi quy vết chi nhánh phục vụ báo cáo lịch sử. Giữ nguyên trên sổ cái cũ. |
| **Nhóm 2: Biến động nhập kho / điều chỉnh cũ** | 199 bản ghi | **Không thể xác định chi nhánh** (Dữ liệu seed/nhập thủ công ban đầu không có mã chi nhánh trong `reason`). | Đóng băng lịch sử, giữ `branchId = NULL`. Đánh dấu `referenceType = 'LEGACY'`. |
| **Nhóm 3: Tồn kho toàn cục `Ingredient.currentStock`** | 376 mặt hàng | **Không phản ánh đúng thực tế chi nhánh**. Giá trị là tổng cộng dồn lịch sử toàn hệ thống. | **ĐÓNG BĂNG HOÀN TOÀN**. Chuyển sang chế độ Read-Only để đối chiếu lịch sử. Không dùng làm nguồn tồn kho vận hành mới. |
| **Nhóm 4: Bảng tồn kho chi nhánh `BranchInventory`** | 0 bản ghi trên Production | **Chưa có dữ liệu**. | Sẽ được khởi tạo số dư chuẩn xác thông qua **Biên bản kiểm kê đầu kỳ (Opening Balance Stocktake)** của từng chi nhánh. |
| **Nhóm 5: Phiếu mua hàng cũ (PO)** | 0 bản ghi DB (chỉ có draft trên localStorage) | **Không có dữ liệu DB**. | Chuyển sang lưu trữ bền vững tại bảng `PurchaseOrder` với `branchId` bắt buộc khi lập phiếu mới. Không tạo movement trùng. |
| **Nhóm 6: Dữ liệu bất thường / Chênh lệch** | 0 bản ghi âm | Không có số dư âm trên dữ liệu gốc. | Kiểm soát triệt tiêu số dư âm tại tầng dịch vụ. |

---

## 3. QUY TRÌNH NẠP SỐ DƯ BAN ĐẦU THEO CHI NHÁNH (OPENING BALANCE PROTOCOL)

Để chuyển đổi sang hệ thống tồn kho độc lập theo chi nhánh mà không gây thất thoát hoặc sai lệch kế toán, quy trình 6 bước sau đây bắt buộc phải được áp dụng tại ca chuyển giao (Cutover Shift):

```mermaid
sequenceDiagram
    autonumber
    actor BM as Quản lý chi nhánh (Manager)
    actor IM as Thủ kho (Inventory Manager)
    participant SYS as Hệ thống Hương Việt RMS
    participant DB as BranchInventory & Ledger
    
    Note over BM,IM: Bắt đầu ca chuyển giao (Cutover Window)
    BM->>SYS: Tạo phiên kiểm kê đầu kỳ (STK-OPENING-HVQ1)
    SYS->>DB: Kích hoạt Operational Freeze cho Chi nhánh
    IM->>SYS: Kiểm đếm thực tế 100% nguyên liệu tại kho chi nhánh
    IM->>SYS: Nộp biên bản số lượng thực tế (SUBMIT)
    BM->>SYS: Thẩm định & Phê duyệt biên bản (APPROVE - L1)
    actor SA as Quản trị viên cấp cao / Kế toán
    SA->>SYS: Ghi sổ số dư đầu kỳ (POST - L2)
    SYS->>DB: Cập nhật BranchInventory.currentStock = actualQty
    SYS->>DB: Tạo InventoryMovement loại OPENING_BALANCE
    SYS->>DB: Giải phóng Operational Freeze
    Note over BM,SA: Chi nhánh chính thức vận hành trên BranchInventory độc lập
```

### Các ràng buộc bắt buộc cho từng bản ghi Opening Balance:
1. `branchId`: Bắt buộc chính xác (`HV-Q1` hoặc `HV-Q3`).
2. `type`: Bắt buộc là `'OPENING_BALANCE'`.
3. `quantity`: Giá trị dương (`+actualQty`).
4. `balanceBefore`: Bằng `0.0000`.
5. `balanceAfter`: Bằng `actualQty`.
6. `unitCost`: Giá vốn thực tế tại thời điểm kiểm đếm.
7. `referenceType`: `'STOCKTAKE_OPENING'`.
8. `referenceId`: ID của phiên kiểm kê chốt số dư đầu kỳ.
9. `createdById`: ID của người ghi sổ (Four-Eyes L2).
10. `idempotencyKey`: Định dạng duy nhất `opening-bal-${branchId}-${ingredientId}` nhằm ngăn chặn tuyệt đối việc nạp số dư hai lần.

---

## 4. KẾT LUẬN & ĐỀ NGHỊ

- **Tồn kho toàn cục cũ:** Được bảo toàn nguyên vẹn 100%, không bị xóa hay ghi đè, đóng vai trò là chứng từ lịch sử trước thời điểm chuyển đổi.
- **Tồn kho chi nhánh mới:** Vận hành hoàn toàn độc lập trên `BranchInventory`, có sổ cái riêng biệt và được quản lý chặt chẽ qua Four-Eyes & Operational Freeze.

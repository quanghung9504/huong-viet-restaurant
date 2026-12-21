# KẾ HOẠCH CHUYỂN ĐỔI SỐ DƯ ĐẦU KỲ KHO CHI NHÁNH CÓ KIỂM SOÁT
## OPENING BALANCE PHYSICAL STOCKTAKE & CUTOVER OPERATIONAL PLAN
### DỰ ÁN: HỆ THỐNG QUẢN LÝ NHÀ HÀNG & ĐẶT BÀN TRỰC TUYẾN HƯƠNG VIỆT RMS

**Mã kế hoạch:** `CUTOVER-OPENING-BALANCE-v2.0`  
**Chi nhánh áp dụng:** `HV-Q1` (Quận 1) và `HV-Q3` (Quận 3)  
**Mục tiêu cốt lõi:** Thay thế hoàn toàn kịch bản sao chép tồn kho tự động nguy hiểm bằng quy trình kiểm kê vật lý thực tế tại chỗ, bảo đảm tính xác thực của số dư đầu kỳ từng chi nhánh và tuân thủ chuẩn mực kế toán hàng tồn kho.

---

## I. TẠI SAO PHẢI KIỂM KÊ VẬT LÝ TRƯỚC KHI CUTOVER?

1. **Hiện trạng dữ liệu lịch sử:**
   Bảng `Ingredient.currentStock` trên Production hiện có tổng cộng **10.611 đơn vị** trên 376 mặt hàng, nhưng **KHÔNG CÓ CỘT CHI NHÁNH**. Toàn bộ 720 bút toán xuất nhập trước đây đều trừ vào một bể tồn kho chung.
2. **Không thể tự suy đoán:**
   Không một thuật toán nào có thể biết trong 35.5 kg "Bò Bắp Hoa Thượng Hạng", chi nhánh Quận 1 đang giữ bao nhiêu kg và chi nhánh Quận 3 đang giữ bao nhiêu kg.
3. **Ngăn chặn rủi ro tài chính:**
   Nếu chia đều hoặc nhân đôi số lượng, nhà hàng sẽ đối mặt với tình trạng:
   - KDS báo hết nguyên liệu ảo làm từ chối phục vụ khách.
   - Hoặc ghi khống tài sản doanh nghiệp, vi phạm chế độ kế toán doanh nghiệp (VAS 02 / Thông tư 200/2014/TT-BTC).

---

## II. LỊCH TRÌNH VÀ CÁC MỐC THỜI GIAN THỰC HIỆN

```mermaid
timeline
    title Lịch trình Chuyển đổi Số dư Đầu kỳ Kho Chi nhánh
    22:00 (Ngày D) : Đóng ca bếp KDS & Chốt ca thu ngân
    22:30 (Ngày D) : Khóa hệ thống (Operational Freeze toàn phần)
    23:00 - 01:30 : Đội kiểm kê đếm thực tế tại kho Q1 & Q3
    01:30 - 02:00 : Đối soát số liệu & Kế toán trưởng ký duyệt
    02:00 - 02:30 : DBA chạy Migration DDL & Nạp Opening Balance
    02:30 - 03:00 : Kiểm toán số liệu trong DB & Mở hệ thống đón ngày mới
```

---

## III. TỔ CHỨC NHÂN SỰ & QUY TẮC BỐN MẮT (FOUR-EYES PRINCIPLE)

Mỗi chi nhánh thành lập **01 Tổ Kiểm Kê Độc Lập** gồm 2 thành viên độc lập:
1. **Người kiểm đếm 1 (Vận hành):** Thủ kho hoặc Bếp trưởng chi nhánh (trực tiếp kiểm đếm, cân đo từng bao bì, khay chứa).
2. **Người kiểm đếm 2 (Giám sát độc lập):** Đại diện Phòng Kế toán hoặc Thanh tra nội bộ (chứng kiến, ghi chép vào Biên bản kiểm kê độc lập).
3. **Cấp phê duyệt:** Kế toán trưởng và Trưởng ban Chuyển đổi số ký biên bản nghiệm thu trước khi DBA được phép nạp số liệu vào database.

---

## IV. QUY TRÌNH THỰC HIỆN 5 GIAI ĐOẠN

```mermaid
flowchart TD
    G1["1. Đóng băng nghiệp vụ (Operational Freeze)"] --> G2["2. Kiểm đếm vật lý tại kho Q1 & Q3"]
    G2 --> G3["3. Đối soát & Lập bảng chênh lệch Variance"]
    G3 --> G4["4. Phê duyệt & Nạp số dư đầu kỳ (Idempotent Script)"]
    G4 --> G5["5. Khóa chốt Opening Balance & Mở hệ thống"]
```

### Giai đoạn 1: Đóng băng nghiệp vụ (Operational Freeze)
- Ngừng tiếp nhận đặt bàn và gọi món mới từ 22:00.
- Hoàn tất và thanh toán toàn bộ hóa đơn đang phục vụ dở dang.
- Cấm toàn bộ hoạt động xuất nhập kho nội bộ giữa các chi nhánh trong suốt thời gian kiểm kê.

### Giai đoạn 2: Kiểm đếm vật lý tại kho từng chi nhánh
- Sử dụng mẫu Phiếu kiểm kê in sẵn danh mục 376 nguyên liệu.
- Cân, đo, đếm chính xác số lượng thực tế tại kho lạnh, kho mát và kho khô của từng chi nhánh.
- Ghi nhận đơn vị tính chuẩn (kg, lít, hộp, chai) với độ chính xác đến 4 chữ số thập phân (`DECIMAL(14, 4)`).

### Giai đoạn 3: Đối soát số liệu & Lập bảng chênh lệch
So sánh tổng thực tế 2 chi nhánh với số dư sổ sách cũ:

$$\text{Chênh lệch (Variance)} = (\text{Thực tế}_{HV-Q1} + \text{Thực tế}_{HV-Q3}) - \text{Tồn sổ sách cũ}_{\text{Ingredient}}$$

- **Nếu chênh lệch âm (Hao hụt):** Lập biên bản hao hụt rã đông, rơi vỡ hoặc hết hạn.
- **Nếu chênh lệch dương (Thừa):** Ghi nhận nguyên nhân dôi dư do chưa cân bù.

### Giai đoạn 4: Nạp số dư đầu kỳ qua Script Idempotent an toàn
Sau khi có chữ ký phê duyệt của Kế toán trưởng, DBA thực thi script chuyên dụng nạp số dư vào bảng `BranchInventory` và sinh bút toán `InventoryMovement`.

**Kịch bản SQL nạp Opening Balance an toàn (`inject_opening_balance.sql`):**

```sql
-- SCRIPT NẠP SỐ DƯ ĐẦU KỲ CÓ KIỂM SOÁT — CHỈ CHẠY MỘT LẦN DUY NHẤT
BEGIN;

-- 1. Bảng tạm chứa số liệu kiểm kê thực tế đã được kế toán phê duyệt
CREATE TEMPORARY TABLE "TempOpeningBalance" (
    branch_code TEXT NOT NULL,
    ingredient_code TEXT NOT NULL,
    actual_qty NUMERIC(14, 4) NOT NULL,
    unit_cost NUMERIC(14, 2) NOT NULL
);

-- Dữ liệu thực tế đưa vào từ biên bản kiểm kê (Ví dụ minh họa cho đợt Cutover)
INSERT INTO "TempOpeningBalance" (branch_code, ingredient_code, actual_qty, unit_cost) VALUES
('HV-Q1', 'ING-BO-01', 20.5000, 240000.00),
('HV-Q3', 'ING-BO-01', 15.0000, 240000.00),
('HV-Q1', 'ING-CUA-01', 12.0000, 150000.00),
('HV-Q3', 'ING-CUA-01', 10.0000, 150000.00);
-- (Bổ sung đầy đủ 376 mặt hàng theo file số liệu thực tế được duyệt)

-- 2. Chèn vào BranchInventory có cờ Idempotent (ON CONFLICT DO NOTHING)
INSERT INTO "BranchInventory" (
    id,
    "branchId",
    "ingredientId",
    "currentStock",
    "minStockAlert",
    "averageCost",
    "lastPurchasePrice",
    "createdAt",
    "updatedAt"
)
SELECT 
    gen_random_uuid(),
    b.id,
    i.id,
    t.actual_qty,
    5.0000,
    t.unit_cost,
    t.unit_cost,
    NOW(),
    NOW()
FROM "TempOpeningBalance" t
JOIN "Branch" b ON b.code = t.branch_code
JOIN "Ingredient" i ON i.code = t.ingredient_code
ON CONFLICT ("branchId", "ingredientId") DO UPDATE 
SET "currentStock" = EXCLUDED."currentStock",
    "averageCost" = EXCLUDED."averageCost",
    "updatedAt" = NOW();

-- 3. Tạo bút toán nhật ký kiểm toán InventoryMovement (Loại IMPORT - Ghi rõ Opening Balance)
INSERT INTO "InventoryMovement" (
    id,
    "ingredientId",
    "branchId",
    type,
    quantity,
    "balanceBefore",
    "balanceAfter",
    "unitPrice",
    "unitCost",
    reason,
    "referenceType",
    "referenceId",
    "createdAt"
)
SELECT
    gen_random_uuid(),
    i.id,
    b.id,
    'IMPORT',
    t.actual_qty,
    0.0000,
    t.actual_qty,
    t.unit_cost,
    t.unit_cost,
    'Khởi tạo số dư đầu kỳ chuyển đổi kho chi nhánh ngày 27/11/2026',
    'OPENING_BALANCE',
    'OB-20261127-' || b.code,
    NOW()
FROM "TempOpeningBalance" t
JOIN "Branch" b ON b.code = t.branch_code
JOIN "Ingredient" i ON i.code = t.ingredient_code
ON CONFLICT ("referenceType", "referenceId", "ingredientId") DO NOTHING;

DROP TABLE "TempOpeningBalance";

COMMIT;
```

### Giai đoạn 5: Đối soát kiểm toán trong Database & Bàn giao
DBA chạy câu lệnh xác minh tổng giá trị tồn kho:

```sql
-- Kiểm toán tổng giá trị tồn kho theo từng chi nhánh
SELECT 
    b.name AS branch_name,
    count(bi.id) AS total_items,
    sum(bi."currentStock") AS total_qty,
    sum(bi."currentStock" * bi."averageCost") AS total_inventory_value
FROM "BranchInventory" bi
JOIN "Branch" b ON b.id = bi."branchId"
GROUP BY b.name;
```

Kế toán trưởng đối chiếu con số `total_inventory_value` với Bảng cân đối tài sản. Nếu sai lệch trong ngưỡng cho phép ($\pm 0$), ký Biên bản nghiệm thu Chuyển đổi Số dư Đầu kỳ.

---

## V. BIÊN BẢN NGHIỆM THU CHUYỂN ĐỔI SỐ DƯ ĐẦU KỲ

| Đại diện các bên | Họ và tên | Chức danh | Chữ ký xác nhận |
| :--- | :--- | :--- | :--- |
| **Đội kiểm kê Chi nhánh Q1** | ................................... | Trưởng kho Q1 | .......................... |
| **Đội kiểm kê Chi nhánh Q3** | ................................... | Trưởng kho Q3 | .......................... |
| **Giám sát kiểm toán** | ................................... | Kiểm toán viên nội bộ | .......................... |
| **Đại diện Kế toán tài chính** | ................................... | Kế toán trưởng | .......................... |
| **Đại diện Ban Vận hành / DBA** | ................................... | Database Administrator | .......................... |

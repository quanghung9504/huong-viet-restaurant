# CHECKPOINT 5.2C — PHASE 3 (REVISED 2B): UAT FIXTURE DESIGN SPECIFICATION
## THIẾT KẾ BỘ DỮ LIỆU FIXTURE KIỂM THỬ THỰC TẾ (CHỈ THIẾT KẾ — CHƯA THỰC THI)

**Dự án:** Hệ thống Quản lý Nhà hàng & Đặt bàn Trực tuyến Hương Việt RMS  
**Checkpoint:** 5.2C — Phase 3 Revision 2B (Design Only — Chờ phê duyệt Phase 2 mới được phép thực thi)  
**Database mục tiêu duy nhất khi được duyệt:** `restaurant_test_db`  
**Production `restaurant_db`:** `STRICT READ-ONLY / ZERO WRITE`  

---

## 1. QUY TẮC IDEMPOTENCY & CHỐNG CỘNG TỒN KHO TRÙNG (MỤC F)

1. **Mã định danh phiên bản ổn định (KHÔNG chứa ngày hiện tại):**
   - Chi nhánh Quận 1 (`HV-Q1`): **`UAT-FIX-52C-V1-HV-Q1`**
   - Chi nhánh Quận 3 (`HV-Q3`): **`UAT-FIX-52C-V1-HV-Q3`**
   - Cột ghi nhận trong `InventoryMovement`: `referenceType = 'UAT_TEST_FIXTURE'`, `referenceId = 'UAT-FIX-52C-V1-HV-Q1'` (hoặc `'UAT-FIX-52C-V1-HV-Q3'`).
   - Kết hợp ràng buộc duy nhất có sẵn của PostgreSQL: `@@unique([referenceType, referenceId, ingredientId])`.
2. **Rerun cùng phiên bản tuyệt đối không cộng tồn kho lần thứ 2:**
   - Trước khi ghi, script truy vấn toàn bộ bản ghi `InventoryMovement` có `(referenceType = 'UAT_TEST_FIXTURE', referenceId = 'UAT-FIX-52C-V1-HV-Q1')`.
   - Nếu toàn bộ danh mục nguyên liệu của phiên bản `V1` đã tồn tại **VÀ khớp hoàn toàn** (`ingredientId`, `quantity`, `branchId`, `type = 'ADJUSTMENT'`): script kết thúc an toàn với trạng thái `NO-OP (IDEMPOTENT ALREADY APPLIED)` — **0 lệnh ghi, 0 cộng dồn tồn kho**.
3. **Fail-Fast khi phát hiện sai lệch dữ liệu (Drift Detection):**
   - Nếu `referenceId` đã tồn tại **nhưng** số lượng nguyên liệu thiếu/thừa một phần, hoặc `quantity` / `branchId` / `type` trong DB khác với đặc tả phiên bản `V1`: script **PHẢI FAIL-FAST (`process.exit(1)`)**, in rõ danh sách sai lệch và yêu cầu kiểm tra thủ công — tuyệt đối không âm thầm ghi đè hay cộng bù.
   - Khi cần thay đổi bộ fixture trong tương lai, bắt buộc tăng phiên bản (`V2`) và xin phê duyệt mới; không sửa đè `V1`.
4. **Physical DB Guard & Lock Protocol bắt buộc:**
   - Kiểm tra `SELECT current_database()` $\rightarrow$ abort ngay nếu khác `restaurant_test_db`.
   - Không bao giờ chạy tự động khi khởi động Production.
   - Thực thi trong `prisma.$transaction` tuân thủ chặt chẽ chuỗi khóa 6 bước:
     **`acquireBranchAdvisoryLock(tx, branchId)` $\rightarrow$ `assertBranchNotFrozen(tx, branchId)` $\rightarrow$ `lockBranchInventoryRows(tx, branchId, sortedIngredientIds ASC)` $\rightarrow$ ghi `BranchInventory` & `InventoryMovement` với `Prisma.Decimal(14, 4)`.**

---

## 2. CHUẨN HÓA KHU VỰC & BÀN CHO `HV-Q1` VÀ `HV-Q3` (MỤC G — ĐÃ SỬA ĐỒNG NHẤT)

### 2.1. Chi nhánh Quận 1 (`HV-Q1` / `branch-001`) — Giữ nguyên **3 khu vực, 10 bàn** hiện có
*(Chỉ thiết lập trạng thái bàn mục tiêu SAU KHI chủ dự án phê duyệt & hoàn tất đối soát dọn session/order/invoice/reservation theo Phase 2B.)*

| Mã khu vực (ID thực tế) | Tên khu vực | Tầng | Danh sách bàn & Trạng thái mục tiêu UAT |
| :--- | :--- | :---: | :--- |
| `area-001` *(hiện có)* | Sảnh Trệt (Trong nhà) | 1 | `B01` (2 chỗ, `AVAILABLE`), `B02` (4 chỗ, `AVAILABLE`), `B03` (4 chỗ, `AVAILABLE`), `B04` (6 chỗ, `AVAILABLE`), `B05` (8 chỗ, `CLEANING` — kiểm thử chuyển trạng thái dọn bàn) |
| `area-002` *(hiện có)* | Sân Vườn Sinh Thái | 1 | `SV-01` (4 chỗ, `AVAILABLE`), `SV-02` (4 chỗ, `AVAILABLE`), `SV-03` (6 chỗ, `RESERVED` — gắn 1 đặt bàn mẫu `UAT-FIX-52C-V1-RES-Q1`) |
| `area-003` *(hiện có)* | Phòng VIP Hoàng Gia | 2 | `VIP-01` (8 chỗ, `AVAILABLE`), `VIP-02` (12 chỗ, `AVAILABLE`) |

### 2.2. Chi nhánh Quận 3 (`HV-Q3` / `branch-002`) — Chuẩn hóa chính xác **2 khu vực, 6 bàn** (KHÔNG trùng khu vực)

Đã rà soát trực tiếp bảng `Area` và `RestaurantTable` trên `restaurant_test_db`: hiện `HV-Q3` có **1 khu vực duy nhất** (`id: d1f66bf1-7a8d-4c7f-a745-729c511ddd52`, tên `Khu A Q3`, Tầng 1) chứa 1 bàn (`E2E-T3`, `id: 7d6b2bbd-337e-4862-b255-3b96951693d7`, 4 chỗ).

Thiết kế thống nhất chính xác **2 khu vực** (giữ nguyên khu vực hiện có, chỉ tạo mới đúng 1 khu vực VIP, không tạo trùng `Sảnh Trệt Q3`):

| STT | Mã khu vực (`Area.id`) | Tên khu vực | Tầng | Nguồn | Bàn thuộc khu vực (Tổng: 6 bàn) |
| :---: | :--- | :--- | :---: | :---: | :--- |
| 1 | `d1f66bf1-7a8d-4c7f-a745-729c511ddd52` | `Khu A Q3` | 1 | Giữ nguyên hiện có | `E2E-T3` (4 chỗ, hiện có), `Q3-B01` (2 chỗ, fixture mới), `Q3-B02` (4 chỗ, fixture mới), `Q3-B03` (6 chỗ, fixture mới) |
| 2 | `area-q3-vip-v1` | `Phòng VIP Q3 (UAT Fixture)` | 2 | Tạo mới (1 khu vực duy nhất, idempotent `upsert`) | `Q3-VIP1` (8 chỗ, fixture mới), `Q3-VIP2` (10 chỗ, fixture mới) |

- Toàn bộ bàn mới tại `HV-Q3` dùng cặp unique `(branchId: 'branch-002', code)` để `upsert` an toàn, không bao giờ trùng lặp.
- Không dùng chung tồn kho và **không sao chép số lượng tồn kho** từ `HV-Q1` sang `HV-Q3`.

---

## 3. BOM & TỒN KHO `BranchInventory` FIXTURE (MỤC H)

### 3.1. Giữ nguyên BOM hiện có trong DB (KHÔNG tạo BOM cho `KV-01`)
- Sử dụng trực tiếp 3 món chủ lực đã có BOM thật sẵn trong bảng `RecipeItem`: **`LAU-01`**, **`LAU-02`**, **`LAU-06`** (và giữ nguyên BOM của `LAU-03`, `LAU-04`, `LAU-05`).
- **Tuyệt đối không tạo BOM cho `KV-01`**.
- **Tuyệt đối không sửa `Ingredient.currentStock`** (chỉ cập nhật `BranchInventory` theo từng chi nhánh).

| Món UAT sử dụng BOM thật | Nguyên liệu thành phần (`Ingredient.code`) | Tên nguyên liệu | Đơn vị | Định mức / 1 phần (`Decimal(14,4)`) |
| :---: | :---: | :--- | :---: | :---: |
| **`LAU-01`** (*Lẩu Cua Đồng Bắp Bò Hoa*) | `ING-THIT-01` | Bắp hoa bò Úc nhập khẩu | `kg` | `0.3000` |
| **`LAU-01`** | `ING-CUA-01` | Cua đồng giã tay tươi nguyên chất | `kg` | `0.4000` |
| **`LAU-01`** | `ING-RAU-01` | Rau ghém & rau thơm hữu cơ | `kg` | `0.5000` |
| **`LAU-02`** (*Lẩu riêu cua hải sản*) | `ING-TOM-01` | Tôm sú sông tươi loại 1 | `kg` | `0.2000` |
| **`LAU-02`** | `ING-MUC-01` | Mực lá tươi Côn Đảo | `kg` | `0.2000` |
| **`LAU-02`** | `ING-CUA-01` | Cua đồng giã tay tươi nguyên chất | `kg` | `0.3000` |
| **`LAU-02`** | `ING-RAU-01` | Rau ghém & rau thơm hữu cơ | `kg` | `0.4000` |
| **`LAU-06`** (*Lẩu Thái chua cay tôm càng xanh*) | `ING-TOM-01` | Tôm sú sông tươi loại 1 | `kg` | `0.4000` |
| **`LAU-06`** | `ING-DUA-01` | Dừa xiêm ngọt Bến Tre | `quả` | `1.0000` |
| **`LAU-06`** | `ING-RAU-01` | Rau ghém & rau thơm hữu cơ | `kg` | `0.3000` |

### 3.2. Đặc tả tồn kho `BranchInventory` Test Fixture (6 nguyên liệu lõi của `LAU-01`, `LAU-02`, `LAU-06`)

Mỗi dòng ghi sổ một bút toán `InventoryMovement`:
- `type`: **`ADJUSTMENT`** (KHÔNG dùng `PURCHASE_RECEIPT`, KHÔNG dùng `OPENING_BALANCE`).
- `referenceType`: **`UAT_TEST_FIXTURE`**
- `referenceId`: **`UAT-FIX-52C-V1-HV-Q1`** (cho `branch-001`) / **`UAT-FIX-52C-V1-HV-Q3`** (cho `branch-002`).
- `reason`: **`[TEST FIXTURE — KHÔNG PHẢI SỐ DƯ THỰC TẾ] Nạp tồn kho kiểm thử UAT 5.2C V1 cho nhóm món LAU-01/02/06`**.
- Độ chính xác: **`Prisma.Decimal(14, 4)`**; cập nhật `BranchInventory.currentStock` theo từng chi nhánh; **KHÔNG sửa `Ingredient.currentStock`**.

| Mã nguyên liệu | Tên nguyên liệu | Đơn vị | Mức tồn Fixture `HV-Q1` (`UAT-FIX-52C-V1-HV-Q1`) | Mức tồn Fixture `HV-Q3` (`UAT-FIX-52C-V1-HV-Q3`) |
| :---: | :--- | :---: | :---: | :---: |
| `ING-CUA-01` | Cua đồng giã tay tươi nguyên chất | `kg` | `20.0000` | `12.0000` |
| `ING-DUA-01` | Dừa xiêm ngọt Bến Tre | `quả` | `50.0000` | `35.0000` |
| `ING-MUC-01` | Mực lá tươi Côn Đảo | `kg` | `18.0000` | `10.0000` |
| `ING-RAU-01` | Rau ghém & rau thơm hữu cơ | `kg` | `40.0000` | `22.0000` |
| `ING-THIT-01` | Bắp hoa bò Úc nhập khẩu | `kg` | `25.0000` | `15.5000` |
| `ING-TOM-01` | Tôm sú sông tươi loại 1 | `kg` | `30.0000` | `18.5000` |

*(Sắp xếp đúng thứ tự `code` / `ingredientId ASC` khi thực hiện khóa dòng `BranchInventory FOR UPDATE`.)*

---

## 4. CHÍNH SÁCH `Shift` FIXTURE (MỤC I)

- **Đề xuất chính thức: GIỮ BẢNG `Shift` RỖNG (`0` dòng).**
- **Lý do:**
  1. Sau Phase 1, `shiftsService.getShifts()` đã trả về danh sách rỗng `[]` chuẩn xác từ PostgreSQL mà không rơi sang `inMemoryDB`.
  2. Không có lý do nghiệp vụ bắt buộc phải tạo sẵn ca làm việc giả; việc giữ `Shift` rỗng giúp chủ dự án trực tiếp kiểm chứng đầy đủ vòng đời Kịch bản UAT N (tạo ca mới, kiểm tra phát hiện xung đột ca trùng giờ, cập nhật trạng thái và xóa ca) trên màn hình `/admin/shifts` sạch sẽ.
  3. **Tuyệt đối không tự tạo `Shift` chỉ để làm cho danh sách có dữ liệu.**

---

**Trạng thái Phase 3 (Revised 2B):** Hoàn tất thiết kế. **Chưa thực thi ghi vào `restaurant_test_db` — chờ phê duyệt Phase 2B.**

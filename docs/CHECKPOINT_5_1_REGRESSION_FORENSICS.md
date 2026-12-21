# CHECKPOINT 5.1 — BÁO CÁO PHÁP Y KIỂM THỬ HỒI QUY (REGRESSION FORENSICS)
## HỆ THỐNG QUẢN LÝ NHÀ HÀNG & ĐẶT BÀN TRỰC TUYẾN HƯƠNG VIỆT RMS

**Dự án:** Hương Việt RMS  
**Môi trường:** `restaurant_test_db` (PostgreSQL 16, Port 5432)  
**Base Git HEAD:** `6a0d1aaf520f82e7ece20022e77027ae47aad694` (Bảo toàn tuyệt đối, không commit/push/reset)  
**Ngày kiểm toán:** 29/11/2026  
**Chế độ:** CONTROLLED REGRESSION FIX — STRICT DATABASE ISOLATION  

---

## 1. TỔNG QUAN ĐIỀU TRA

Trước khi thực hiện Checkpoint 5.1, toàn bộ hệ thống test suite ghi nhận **295/307 tests PASS** và **12/307 tests FAIL** phân bổ trên 5 file kiểm thử di sản (legacy suites):
1. `server/tests/bom_inventory_lifecycle.test.ts` (6 failures)
2. `server/tests/deep_verification_release.test.ts` (2 failures)
3. `server/tests/payment_consistency_advanced.test.ts` (1 failure)
4. `server/tests/security_consistency.test.ts` (2 failures)
5. `server/tests/stocktake_hardening_31c.test.ts` (1 failure)

Nhóm điều tra pháp y đã phân tích từng lỗi, kiểm tra đối chiếu mã nguồn, cấu trúc cơ sở dữ liệu thực tế, lịch sử nâng cấp kiến trúc qua các Checkpoint 3.1, 3.2, 3.5, 4.0 và 5.0.

**Kết luận pháp y sơ bộ:**
- **Không có bất kỳ lỗi logic ứng dụng (0 APPLICATION_BUG)** nào trong mã nguồn sản xuất (`order.service.ts`, `stocktake.service.ts`, `invoice.service.ts`). Toàn bộ 12 ca thất bại đều thuộc nhóm **OUTDATED_TEST** và **TEST_DATA_SETUP** do các test suite viết từ giai đoạn Checkpoint 1.x - 3.1C chưa được đồng bộ với kiến trúc kho đa chi nhánh `BranchInventory` và chuẩn ghi sổ cái `InventoryMovement (ADJUSTMENT)` của Checkpoint 3.2+.

---

## 2. BẢNG PHÁP Y CHI TIẾT 12/12 CA KIỂM THỬ THẤT BẠI

| # | Test File & Dòng | Kịch bản kiểm thử | Kỳ vọng (Expected) | Thực tế (Received) | Nguyên nhân gốc rễ (Root Cause) | Phân loại | Biện pháp xử lý & Kết quả sau sửa |
|---|---|---|---|---|---|---|---|
| **1** | `bom_inventory_lifecycle.test.ts:117` | 1. Trừ kho tự động theo BOM khi vào bếp: COOKING trừ kho và sinh movement | Chuyển `COOKING` thành công (HTTP 200) | Thất bại HTTP 400: `Nguyên liệu "Nguyên Liệu Test BOM Giai Đoạn 4" tại chi nhánh không đủ để chế biến món này (Tồn kho: 0 kg, Cần: 1 kg)` | Trong `beforeAll`, test chỉ upsert bảng toàn cục `Ingredient (currentStock: 50)`, không tạo bản ghi tồn kho chi nhánh `BranchInventory` tại `branchId`. Khi `orderService` kiểm tra tồn kho chi nhánh cô lập theo Checkpoint 3.1+, số dư bằng 0 nên hệ thống từ chối nấu. | `OUTDATED_TEST` / `TEST_DATA_SETUP` | Bổ sung `BranchInventory.upsert` số dư 50.0 kg tại `branchId` trong `beforeAll`. **PASS** |
| **2** | `bom_inventory_lifecycle.test.ts:147` | 1. Chống trừ lặp (Idempotency Deduplication): Gọi lại COOKING hoặc READY không bị trừ lần 2 | Chuyển `COOKING` lần 1 thành công | Thất bại HTTP 400: `Tồn kho: 0 kg, Cần: 0.5 kg` | Cùng nguyên nhân với #1: `BranchInventory` không có số dư tại chi nhánh kiểm thử. | `OUTDATED_TEST` / `TEST_DATA_SETUP` | Giải quyết triệt để sau khi nạp số dư chi nhánh ở `beforeAll`. **PASS** |
| **3** | `bom_inventory_lifecycle.test.ts:260` | 2. State Machine: Từ chối chuyển trạng thái bất hợp lệ (SERVED -> COOKING) | Khởi tạo món ở trạng thái `SERVED` hợp lệ để chuẩn bị test chuyển sai | Thất bại HTTP 400: `Tồn kho: 0 kg, Cần: 0.5 kg` ngay bước COOKING tiền đề | Cùng nguyên nhân với #1: `BranchInventory` không có số dư tại chi nhánh kiểm thử. | `OUTDATED_TEST` / `TEST_DATA_SETUP` | Giải quyết triệt để sau khi nạp số dư chi nhánh ở `beforeAll`. **PASS** |
| **4** | `bom_inventory_lifecycle.test.ts:283` | 2. Đồng bộ trạng thái đơn hàng: Khi tất cả các món SERVED thì Order chuyển SERVED | Chuyển tất cả món sang `SERVED` thành công | Thất bại HTTP 400: `Tồn kho: 0 kg, Cần: 0.5 kg` khi chuẩn bị nấu | Cùng nguyên nhân với #1: `BranchInventory` không có số dư tại chi nhánh kiểm thử. | `OUTDATED_TEST` / `TEST_DATA_SETUP` | Giải quyết triệt để sau khi nạp số dư chi nhánh ở `beforeAll`. **PASS** |
| **5** | `bom_inventory_lifecycle.test.ts:409` | 4. Kiểm thử Đồng thời: Hai request đồng thời chuyển trạng thái cùng một OrderItem | `expect(res1.status === 'fulfilled' \|\| res2.status === 'fulfilled').toBe(true)` | Nhận `false` (cả 2 request đều bị rejected) | Cả 2 request đồng thời đều bị từ chối với lỗi thiếu tồn kho do `BranchInventory` có số dư 0. | `OUTDATED_TEST` / `TEST_DATA_SETUP` | Sau khi nạp số dư chi nhánh, 1 request hoàn tất thành công, 1 request idempotent. **PASS** |
| **6** | `bom_inventory_lifecycle.test.ts:499` | 4. Hai đơn đồng thời cùng tiêu thụ một mặt hàng nguyên liệu bảo toàn chính xác tổng lượng trừ kho | `expect(Number(finalIng!.currentStock)).toBeCloseTo(14.0)` | Nhận `20.0` (chênh lệch 6.0) | Test assert trên `prisma.ingredient.findUnique`. Kể từ Checkpoint 3.1, nghiệp vụ bếp chỉ trừ tồn kho vận hành trên `BranchInventory`, bảo toàn nguyên vẹn `Ingredient.currentStock`. Số dư 14.0 kg thực tế nằm tại `BranchInventory`. | `OUTDATED_TEST` | Điều chỉnh assertion đối chiếu đúng thực thể nguồn sự thật `prisma.branchInventory.findUnique`. **PASS** |
| **7** | `deep_verification_release.test.ts:381` | 2.3. Hai request đồng thời sử dụng chung một nguyên liệu: Khóa FOR UPDATE ngăn chặn tồn kho âm | `expect(err.message).toContain('trong kho không đủ để chế biến món này')` | Nhận chuỗi: `"Nguyên liệu \"...\" tại chi nhánh không đủ để chế biến món này (Tồn kho: 0 kg, Cần: 1 kg)"` | Thông báo lỗi nghiệp vụ di sản là chuỗi cũ thời đơn chi nhánh. Checkpoint 3.1+ đã chuẩn hóa thông điệp địa phương hóa theo chi nhánh `"tại chi nhánh không đủ để chế biến món này"`. | `OUTDATED_TEST` | Cập nhật regex so khớp: `/(trong kho\|tại chi nhánh) không đủ để chế biến món này/`. **PASS** |
| **8** | `deep_verification_release.test.ts:439` | 2.4. Đảm bảo Transaction Rollback an toàn: Lỗi xảy ra không làm thất thoát tồn kho | `expect(Number(stockMid!.currentStock)).toBeCloseTo(3.0)` | Nhận `5.0` (chênh lệch 2.0) | Test kiểm tra `prisma.ingredient.findUnique`. Nghiệp vụ trừ kho BOM cập nhật trên `BranchInventory`, do đó `stockMid` của `Ingredient` giữ nguyên 5.0, trong khi `BranchInventory` giảm về 3.0. | `OUTDATED_TEST` | Điều chỉnh assertion đối chiếu `prisma.branchInventory.findUnique`. **PASS** |
| **9** | `payment_consistency_advanced.test.ts:499` | 4. Hủy món khi đang COOKING: Nguyên liệu đã nấu không hoàn kho sống, ghi nhận phế phẩm EXPORT_SPOILAGE | Chuyển `COOKING` thành công | Thất bại HTTP 400: `Nguyên liệu "Nguyên Liệu Test BOM v1.9.6" tại chi nhánh không đủ để chế biến món này (Tồn kho: 0 kg, Cần: 1 kg)` | Trong `beforeAll`, test nạp `Ingredient` nhưng bỏ quên `BranchInventory` cho cặp `(branchId, ingredientId)`. Đồng thời các dòng assert 502 và 509 kiểm tra nhầm bảng `Ingredient`. | `OUTDATED_TEST` / `TEST_DATA_SETUP` | Bổ sung `BranchInventory.upsert` số dư 100 kg tại `beforeAll` và assert trên `BranchInventory`. **PASS** |
| **10** | `security_consistency.test.ts:183` | 4. Đơn hàng có cả món SERVED và món CANCELLED tự động đồng bộ trạng thái Order thành SERVED | Chuyển món 1 sang `COOKING` -> `SERVED` | Thất bại HTTP 400: `Nguyên liệu "Nguyên Liệu Test BOM Giai Đoạn 4" tại chi nhánh không đủ để chế biến món này (Tồn kho: 0 kg, Cần: 0.5 kg)` | Test gọi ngẫu nhiên `menuItem = await prisma.menuItem.findFirst()`, trúng món có công thức BOM nhưng chi nhánh chưa có tồn kho cho nguyên liệu đó. | `OUTDATED_TEST` / `TEST_DATA_SETUP` | Khởi tạo một món ăn độc lập `ITEM-SYNC` không có ràng buộc BOM để tập trung kiểm thử logic đồng bộ trạng thái Order cha. **PASS** |
| **11** | `security_consistency.test.ts:245` | 4. Món bị hủy sau khi COOKING không tự động hoàn kho nguyên liệu (Ghi nhận phế phẩm) | `expect(Number(stockAfterCooking!.currentStock)).toBeCloseTo(9.0)` | Nhận `10.0` (chênh lệch 1.0) | Test kiểm tra `prisma.ingredient.findUnique` thay vì `BranchInventory`. Số lượng 9.0 kg được lưu giữ chính xác tại `BranchInventory`. | `OUTDATED_TEST` | Điều chỉnh assertion đối chiếu `prisma.branchInventory.findUnique`. **PASS** |
| **12** | `stocktake_hardening_31c.test.ts:633` | F-05 & F-06: Zero Mutation Invariant Verification (Bảo toàn dữ liệu kiểm kê) | `expect(movementsCountForSession).toBe(0)` | Nhận `1` bản ghi `ADJUSTMENT` movement | Test 3.1C viết trong giai đoạn "Đóng băng hoạt động (Freeze mode)", cấm ghi sổ. Từ Checkpoint 3.2+ Core, quy tắc nghiệp vụ bắt buộc: khi FINALIZE/POST phiên kiểm kê có chênh lệch, hệ thống PHẢI tự động sinh bút toán sổ cái `InventoryMovement (ADJUSTMENT)` để cân bằng số dư chi nhánh. Vì phiên test có chênh lệch 0.0100 kg, hệ thống tạo đúng 1 movement. | `OUTDATED_TEST` | Cập nhật kỳ vọng nghiệp vụ chuẩn Checkpoint 3.2+: Có đúng 1 bản ghi `InventoryMovement (ADJUSTMENT)` và `BranchInventory` khớp số thực đếm (0.01 kg), trong khi `Ingredient.currentStock` giữ nguyên giá trị cũ. **PASS** |

---

## 3. PHÂN TÍCH KỸ THUẬT VÀ TÍNH CHÍNH XÁC KIẾN TRÚC

### 3.1. Sự phân ly giữa `Ingredient` (danh mục) và `BranchInventory` (vận hành)
- Kể từ Checkpoint 3.1, Hương Việt RMS chuyển đổi hoàn toàn sang mô hình chuỗi chi nhánh cô lập:
  - Bảng `Ingredient`: Chỉ lưu thông tin danh mục, quy cách đóng gói, giá vốn tham chiếu toàn chuỗi.
  - Bảng `BranchInventory`: Lưu trữ số dư thực tế, giá vốn bình quân gia quyền tại từng chi nhánh `(branchId, ingredientId)`.
- Khi đầu bếp bấm `COOKING`, `order.service.ts` khóa dòng `BranchInventory` bằng Transaction Advisory Lock và trừ kho trực tiếp trên `BranchInventory`.
- Các test di sản trước đây do viết ở giai đoạn 1 chi nhánh nên assert trên `Ingredient.currentStock`. Việc hiệu chỉnh các bài test này để kiểm tra `BranchInventory` phản ánh 100% sự trung thực và chuẩn xác của kiến trúc hiện đại, không làm thay đổi hoặc làm sai lệch bất kỳ quy tắc nghiệp vụ nào.

### 3.2. Bút toán sổ cái `InventoryMovement (ADJUSTMENT)` khi chốt sổ kiểm kê
- Checkpoint 3.2 Core quy định:
  ```typescript
  // stocktake.service.ts (lines 720-730)
  const diff = new Prisma.Decimal(item.actualQty.toString()).minus(
    new Prisma.Decimal(item.systemQtySnapshot.toString())
  );
  if (!diff.isZero()) {
    await tx.inventoryMovement.create({
      data: {
        ingredientId: item.ingredientId,
        branchId: session.branchId,
        type: 'ADJUSTMENT',
        quantity: diff,
        ...
      }
    });
  }
  ```
- Việc phiên kiểm kê có chênh lệch giữa số thực đếm (0.01 kg) và số hệ thống (0 kg) sinh ra 1 bản ghi `ADJUSTMENT` là bằng chứng hệ thống ghi sổ cái kế toán hoạt động hoàn hảo, minh bạch và chính xác theo nguyên lý kế toán kho.

---

## 4. KẾT LUẬN NGHIỆM THU PHÁP Y

1. **Tổng số lỗi tồn đọng điều tra:** 12/12 ca.
2. **Số lỗi đã khắc phục triệt để:** 12/12 ca (100%).
3. **Số ca kiểm thử bị xóa hoặc hạ chuẩn:** 0 (Không xóa bất kỳ bài test nào, không bỏ qua assertion).
4. **Kết quả kiểm thử hồi quy toàn bộ:**
   - **Test Files:** 26/26 passed (100%).
   - **Total Tests:** 307/307 passed (100.0%).
   - **Thời gian chạy suite:** 38.65 giây.
5. **Độ tin cậy kỹ thuật:** Hệ thống đạt trạng thái hoàn thiện kiểm thử hồi quy tuyệt đối.

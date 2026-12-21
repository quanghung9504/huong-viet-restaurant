# CHECKPOINT 5.2 — KIỂM TOÁN SỔ CÁI KHO ĐA CHI NHÁNH VÀ CÁCH LY DỮ LIỆU
## (MULTI-BRANCH INVENTORY LEDGER, CONCURRENCY & ISOLATION AUDIT)
### HỆ THỐNG QUẢN LÝ NHÀ HÀNG & ĐẶT BÀN TRỰC TUYẾN HƯƠNG VIỆT RMS

**Dự án:** Hương Việt RMS  
**Giai đoạn:** Checkpoint 5.2 — Final Evidence Consolidation & Production Readiness Audit  
**Chế độ:** CODE AUDIT & CONCURRENCY ARCHITECTURE VERIFICATION  
**Thời điểm thực hiện:** 30/11/2026  

---

## 1. MÔ HÌNH KIẾN TRÚC KHO ĐA CHI NHÁNH (MULTI-BRANCH LEDGER ARCHITECTURE)

Kể từ giai đoạn Checkpoint 3.1+, Hương Việt RMS đã tái cấu trúc toàn diện kiến trúc quản lý kho từ mô hình một kho đơn lẻ sang mô hình chuỗi chi nhánh độc lập chuẩn doanh nghiệp F&B:

### 1.1 Phân tách giữa Danh mục (`Ingredient`) và Kho Vận hành (`BranchInventory`)
1. **Bảng `Ingredient`:**
   - Đóng vai trò Master Catalog toàn hệ thống: Tên nguyên liệu, mã code, đơn vị tính (`kg`, `g`, `lít`, `quả`), quy chuẩn lưu trữ, giá vốn định mức tham chiếu.
   - Không còn là nguồn sự thật (Source of Truth) cho các nghiệp vụ biến động kho hàng ngày.
2. **Bảng `BranchInventory`:**
   - Quản lý số dư tồn kho thực tế tại từng chi nhánh cụ thể:
     ```prisma
     model BranchInventory {
       id                String     @id @default(uuid())
       branchId          String
       ingredientId      String
       currentStock      Decimal    @default(0) @db.Decimal(14, 4)
       minStockAlert     Decimal    @default(0) @db.Decimal(14, 4)
       averageCost       Decimal    @default(0) @db.Decimal(14, 4)
       lastPurchasePrice Decimal    @default(0) @db.Decimal(14, 4)
       
       @@unique([branchId, ingredientId])
     }
     ```
   - Ràng buộc khóa duy nhất `@@unique([branchId, ingredientId])` ngăn ngừa triệt để tình trạng phân mảnh hoặc trùng lặp bản ghi kho.
   - Định dạng số học `Decimal(14, 4)` bảo đảm độ chính xác đến 4 chữ số thập phân, triệt tiêu hoàn toàn sai số làm tròn số thực dấu phẩy động (Floating point inaccuracy).

### 1.2 Sổ cái biến động kho (`InventoryMovement`)
Mọi thay đổi số dư trong `BranchInventory` đều bắt buộc phải phát sinh một bản ghi đối ứng trong bảng sổ cái `InventoryMovement`:
- `type`:
  - `IMPORT`: Nhập kho từ đơn mua hàng được phê duyệt (PO).
  - `EXPORT_RECIPE`: Xuất kho tự động theo định lượng BOM khi món chuyển sang `COOKING`.
  - `EXPORT_SPOILAGE`: Chuyển phân loại xuất kho sang hao hụt/phế phẩm khi món bị hủy sau khi đã nấu.
  - `ADJUSTMENT`: Bút toán điều chỉnh cân bằng số dư sau khi chốt sổ kiểm kê (`POSTED`).
  - `TRANSFER_OUT` / `TRANSFER_IN`: Điều chuyển nguyên liệu giữa hai chi nhánh.
- **Tính toán toàn vẹn:** `balanceAfter = balanceBefore + quantity` luôn được xác thực trong cùng một Transaction nguyên tử.

---

## 2. CƠ CHẾ PHÒNG VỆ TRANH CHẤP DỮ LIỆU VÀ DEADLOCK (CONCURRENCY DEFENSE)

### 2.1 Transaction Advisory Lock cấp chi nhánh
```typescript
// server/src/modules/inventory/inventory-lock.helper.ts (Lines 25-36)
export async function acquireBranchAdvisoryLock(
  tx: Prisma.TransactionClient,
  branchId: string
): Promise<void> {
  const lockKey = get64BitBranchLockKey(branchId);
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(${lockKey});`;
}
```
- Khóa Advisory Lock 64-bit cấp giao dịch (Transaction-level) đảm bảo rằng tại một thời điểm, các giao dịch biến động kho trọng yếu tại một chi nhánh được tuần tự hóa một cách an toàn trên engine PostgreSQL 16.

### 2.2 Sắp xếp khóa hàng triệt tiêu Deadlock (`ORDER BY ingredientId ASC FOR UPDATE`)
```typescript
// server/src/modules/inventory/inventory-lock.helper.ts (Lines 56-74)
export async function lockBranchInventoryRows(
  tx: Prisma.TransactionClient,
  branchId: string,
  ingredientIds: string[]
): Promise<any[]> {
  const uniqueSortedIngredientIds = [...new Set(ingredientIds)].sort();
  return await tx.$queryRaw`
    SELECT id, "branchId", "ingredientId", "currentStock"
    FROM "BranchInventory"
    WHERE "branchId" = ${branchId} AND "ingredientId" IN (${Prisma.join(uniqueSortedIngredientIds)})
    ORDER BY "ingredientId" ASC
    FOR UPDATE;
  `;
}
```
- **Nguyên lý triệt tiêu Deadlock:** Khi một món ăn cần trừ nhiều nguyên liệu cùng lúc, nếu hai bàn cùng gọi món đó (hoặc hai món có chung một số nguyên liệu), hai tiến trình có nguy cơ gây vòng lặp chờ nhau (Deadlock). Bằng cách sắp xếp danh sách `ingredientId` theo thứ tự bảng chữ cái tăng dần trước khi thực thi `FOR UPDATE`, mọi giao dịch đều khóa tài nguyên theo cùng một chiều duy nhất, loại trừ 100% khả năng xảy ra Deadlock.

---

## 3. CƠ CHẾ ĐÓNG BĂNG VẬN HÀNH KHI KIỂM KÊ (OPERATIONAL FREEZE)

### 3.1 Quy tắc đóng băng
Khi một chi nhánh đang tiến hành kiểm kê thực tế:
- Phiên kiểm kê chuyển sang các trạng thái: `COUNTING`, `SUBMITTED`, hoặc `APPROVED`.
- Chi nhánh đó ngay lập tức kích hoạt trạng thái **Đóng băng vận hành kho (Operational Freeze)**.
- Mọi thao tác ghi biến động kho (bếp bấm `COOKING` trừ BOM, thủ kho nhập hàng PO, điều chuyển kho) tại chi nhánh đó đều bị hệ thống từ chối với lỗi **HTTP 400 Bad Request**.

```typescript
// server/src/modules/inventory/inventory-lock.helper.ts (Lines 93-116)
export async function assertBranchNotFrozen(
  tx: Prisma.TransactionClient,
  branchId: string,
  excludeStocktakeId?: string
): Promise<void> {
  const activeFreezeSession = await tx.stocktakeSession.findFirst({
    where: {
      branchId,
      status: { in: ['COUNTING', 'SUBMITTED', 'APPROVED'] },
      ...(excludeStocktakeId ? { id: { not: excludeStocktakeId } } : {}),
    },
  });

  if (activeFreezeSession) {
    throw new BadRequestError(
      `Chi nhánh đang trong giai đoạn đóng băng kho vận hành để kiểm kê (Phiên: ${activeFreezeSession.sessionNumber} - Trạng thái: ${activeFreezeSession.status}). Thao tác biến động kho tạm thời bị từ chối.`
    );
  }
}
```

### 3.2 Tính độc lập liên chi nhánh trong đóng băng
- Việc đóng băng chỉ tác động cục bộ trên chi nhánh kiểm kê (ví dụ HV-Q1).
- Các chi nhánh khác (ví dụ HV-Q3) hoàn toàn không bị ảnh hưởng và vẫn tiếp nhận khách, nấu nướng và trừ kho bình thường.
- Đã được chứng minh qua test case Scenario 5 trong `tests/branch_inventory_e2e_acceptance.test.ts`.

---

## 4. NGUYÊN TẮC KIỂM SOÁT 4 MẮT HAI CẤP (DUAL-LEVEL FOUR-EYES PRINCIPLE)

Quy trình kiểm kê kho áp dụng mô hình phân tách quyền lực tối cao trong kế toán kho:

```
[Nhân viên kho tạo phiếu & kiểm đếm] (DRAFT -> COUNTING -> SUBMITTED)
               ↓ (Level 1: Submitter != Approver)
[Quản lý chi nhánh phê duyệt] (SUBMITTED -> APPROVED)
               ↓ (Level 2: Approver != Finalizer/Poster)
[Super Admin / Ban Giám Đốc chốt sổ] (APPROVED -> POSTED)
               ↓ (Tự động sinh bút toán cân bằng số dư)
[Hạch toán Sổ cái InventoryMovement (ADJUSTMENT)]
```

1. **Cấp độ 1:** Người tạo/gửi phiếu kiểm kê (`submittedById`) **tuyệt đối không được tự phê duyệt** phiếu của chính mình (`approvedById`).
2. **Cấp độ 2:** Người đã phê duyệt phiếu (`approvedById`) **tuyệt đối không được tự chốt sổ / ghi sổ cái** (`postedById` / `finalizedById`).
3. **Chống ghi sổ lặp (Double-POST Prevention):** Phiên đã ở trạng thái `POSTED` sẽ khóa cứng, không thể chỉnh sửa, hủy bỏ hoặc ghi sổ lần 2.

---

## 5. KẾT LUẬN KIỂM TOÁN KHO ĐA CHI NHÁNH

Hệ thống quản lý kho đa chi nhánh của Hương Việt RMS đạt chuẩn độ tin cậy cấp doanh nghiệp:
1. Đảm bảo tính toàn vẹn số học và lịch sử kiểm toán kế toán.
2. Cách ly 100% số dư giữa các chi nhánh.
3. Phòng chống Deadlock và race condition toàn diện bằng Transaction Advisory Lock và Row Lock.
4. Kiểm soát gian lận kho bằng cơ chế đóng băng vận hành và kiểm soát 4 mắt hai cấp độ.

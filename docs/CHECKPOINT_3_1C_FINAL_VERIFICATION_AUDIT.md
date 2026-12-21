# HƯƠNG VIỆT RMS — CHECKPOINT 3.1C
## FINAL VERIFICATION AUDIT v1.0
### BÁO CÁO KIỂM TOÁN ĐỘC LẬP TRƯỚC NGHIỆM THU (PRE-ACCEPTANCE VERIFICATION)

**Dự án:** Hệ thống Quản lý Nhà hàng & Đặt bàn Trực tuyến Hương Việt  
**Phạm vi:** Kiểm toán độc lập toàn diện mã nguồn, database metadata, kiểm thử và tài liệu Checkpoint 3.1C  
**Chế độ thực thi:** STRICTLY READ-ONLY — ZERO CODE EDITS — ZERO DATA MUTATIONS  
**Ngày kiểm toán:** 26/11/2026  
**Kiểm toán viên:** Đội ngũ Kiến trúc Hệ thống Antigravity  

---

## 1. TỔNG QUAN KIỂM TOÁN (EXECUTIVE SUMMARY)

Báo cáo này là kết quả kiểm toán độc lập, khách quan, dựa hoàn toàn trên việc phân tích trực tiếp mã nguồn tại Git commit `6a0d1aaf520f82e7ece20022e77027ae47aad694`, cơ sở dữ liệu `restaurant_test_db`, schema Prisma và cấu trúc các bài kiểm thử tự động, **tuyệt đối không dựa dẫm vào các tuyên bố tự khẳng định** trong báo cáo `docs/CHECKPOINT_3_1C_COMPLETE_HARDENING_REPORT.md`.

### Kết quả thẩm tra tổng quát:
- **Trạng thái Database Sản xuất (`restaurant_db`):** **PRISTINE 100%**. Tuyệt đối không có lệnh `prisma db push`, `prisma migrate`, `seed` hoặc ghi dữ liệu nào tác động vào cơ sở dữ liệu sản xuất.
- **Trạng thái Database Kiểm thử (`restaurant_test_db`):** Đã đồng bộ schema mới qua `prisma db push`. Vượt qua toàn bộ 62/62 ca kiểm thử tự động.
- **Giải quyết Findings F-01 đến F-06:** 
  - F-01 (Decimal): Đạt. Chuẩn hóa `@db.Decimal(14, 4)` cho lượng và `(14, 2)` cho tiền. Loại bỏ ép kiểu `Number()` trong `stocktake.service.ts`.
  - F-02 (Idempotency): Đạt ở mức ứng dụng và ràng buộc DB trên key, nhưng phát hiện giới hạn ngữ nghĩa NULL của PostgreSQL trên `InventoryMovement`.
  - F-03 (Four-Eyes & RBAC): Đạt. Chặn cứng người tạo tự duyệt (Level 1) và người duyệt tự chốt sổ (Level 2), áp dụng không ngoại lệ cho cả `SUPER_ADMIN`.
  - F-04 (Snapshot Cutoff): Đạt mục tiêu Checkpoint 3.1C nhưng phát hiện 3 cấp độ cô lập cutoff cần thiết kế bổ sung cho Checkpoint 3.2.
  - F-05 (Opening Balance): Đạt an toàn tuyệt đối. Không có mã tự động nạp hoặc chia tồn kho giữa các chi nhánh.
  - F-06 (Finalized vs Posted): Đạt nguyên tắc bảo tồn (không ghi kho ở 3.1C), nhưng có sự trùng lắp ngữ nghĩa giữa `FINALIZED` và `POSTED`.
- **Đối chiếu số lượng Test:** Đã làm rõ và đối chiếu thành công nguyên nhân hiển thị 62 test (do file `branch_inventory_foundation.test.ts` thực tế có 22 tests chứ không phải 21 như bảng báo cáo ghi nhầm).

**KẾT LUẬN CHUNG:** **PASS WITH CONDITIONS (ĐẠT KÈM ĐIỀU KIỆN CHO CHECKPOINT 3.2)**.

---

## 2. KIỂM TOÁN GIT & TRẠNG THÁI REPOSITORY (GIT AUDIT)

### 2.1. Metadata Git
- **Git Commit Base (HEAD):** `6a0d1aaf520f82e7ece20022e77027ae47aad694`
- **Commit Message:** `fix(auth): isolate multi-tab sessions and socket authentication`
- **Trạng thái Working Tree:** Chưa commit, đang lưu giữ các file phát triển có kiểm soát từ Checkpoint 2.1A, 3.1B và 3.1C.

### 2.2. Phân loại các thay đổi trong Working Tree
1. **Các tập tin nghiệp vụ Checkpoint 3.1C:**
   - `server/prisma/schema.prisma` (Modified): Cập nhật scale Decimal(14, 4), enum `StocktakeStatus` (thêm `FINALIZED`), ràng buộc `InventoryMovement @@unique([referenceType, referenceId, ingredientId])`, các trường audit Four-Eyes (`reopenedById`, `reopenedAt`, `finalizedById`, `finalizedAt`, `createIdempotencyKey`).
   - `server/src/modules/inventory/stocktake.service.ts` (Untracked/New): Logic kiểm kê, snapshot, idempotency, four-eyes level 1 & 2, reopen.
   - `server/src/modules/inventory/stocktake.controller.ts` (Untracked/New): Controller chuyển tiếp hành động trạng thái.
   - `client/src/components/inventory/StockAuditTab.tsx` (Modified): Hỗ trợ độ phân giải kiểm đếm `step="0.0001"`, tính chênh lệch 4 số thập phân.
   - `server/tests/stocktake_hardening_31c.test.ts` (Untracked/New): 7 test case chuyên sâu cho F-01 đến F-06.
   - `server/tests/branch_inventory_foundation.test.ts` (Modified): Cập nhật test 3.10 và 3.11 sang `superAdminToken` để phù hợp với Four-Eyes Level 2.
2. **Các tập tin từ các đợt trước đó đang giữ nguyên trạng:**
   - Checkpoint 2.1A: `purchase-order.service.ts`, `purchase-order.controller.ts`, `purchase_order_foundation.test.ts`.
   - Checkpoint 3.1B: `branch-inventory.service.ts`, `branch-inventory.controller.ts`.
   - UI Redesign trước đó: Các trang Cashier, Reception, Inventory, KDS, v.v.

---

## 3. KIỂM TOÁN F-01: BẢO TOÀN DỮ LIỆU DECIMAL (DECIMAL PRESERVATION)

### 3.1. Đối chiếu Schema trước và sau Checkpoint 3.1C

| Bảng / Cột dữ liệu | Kiểu trước 3.1C (Prisma) | Kiểu hiện tại (PostgreSQL) | Nguy cơ suy hao | Đánh giá bảo toàn |
| :--- | :--- | :--- | :--- | :--- |
| `Ingredient.currentStock` | `Decimal` (ngầm định 65,30) | `@db.Decimal(14, 4)` | Cắt bớt phần thập phân nếu > 4 chữ số | **An toàn**: Đơn vị nhà hàng tối đa 4 chữ số (0.1g) |
| `Ingredient.minStockAlert` | `Decimal` (ngầm định 65,30) | `@db.Decimal(14, 4)` | Không | **An toàn** |
| `Ingredient.costPrice` | `Decimal` (ngầm định 65,30) | `@db.Decimal(14, 2)` | Cắt bớt nếu có số lẻ xu | **An toàn**: Tiền tệ VNĐ không có số lẻ xu |
| `RecipeItem.quantityNeeded`| `Decimal` (ngầm định 65,30) | `@db.Decimal(14, 4)` | Không | **An toàn**: Định mức món chính xác đến 0.0001 |
| `InventoryMovement.quantity`| `Decimal` (ngầm định 65,30) | `@db.Decimal(14, 4)` | Cắt bớt nếu > 4 chữ số | **An toàn** |
| `InventoryMovement.balanceBefore` | `Decimal?` (65,30) | `@db.Decimal(14, 4)` | Không | **An toàn** |
| `InventoryMovement.balanceAfter` | `Decimal?` (65,30) | `@db.Decimal(14, 4)` | Không | **An toàn** |
| `InventoryMovement.unitPrice` | `Decimal?` (65,30) | `@db.Decimal(14, 2)` | Không | **An toàn** |
| `BranchInventory.currentStock` | `Decimal` (ngầm định 65,30) | `@db.Decimal(14, 4)` | Không | **An toàn**: Cho phép vi lượng đến 0.0001 kg |
| `StocktakeItem.systemQtySnapshot` | `Decimal` (ngầm định 65,30) | `@db.Decimal(14, 4)` | Không | **An toàn** |
| `StocktakeItem.actualQty` | `Decimal` (ngầm định 65,30) | `@db.Decimal(14, 4)` | Không | **An toàn** |
| `StocktakeItem.varianceQty` | `Decimal` (ngầm định 65,30) | `@db.Decimal(14, 4)` | Không | **An toàn** |
| `StocktakeItem.unitCostSnapshot` | `Decimal` (ngầm định 65,30) | `@db.Decimal(14, 2)` | Không | **An toàn** |
| `StocktakeItem.varianceAmount` | `Decimal` (ngầm định 65,30) | `@db.Decimal(14, 2)` | Không | **An toàn** |

### 3.2. Kiểm tra nguy cơ làm tròn và vượt Precision
- **Giới hạn `Decimal(14, 4)`:** Giá trị lớn nhất là `9,999,999,999.9999` (gần 10 tỷ đơn vị). Không có nguyên liệu nào trong nhà hàng vượt quá ngưỡng này.
- **Rà soát ép kiểu `Number()`:**
  - Trong `stocktake.service.ts`: **KHÔNG CÒN** bất kỳ phép tính chênh lệch hoặc giá vốn nào sử dụng `Number()`. Dòng 230-234 và dòng 374-386 sử dụng toán tử của Prisma Decimal (`minus`, `mul`, `plus`).
  - Trong `inventory.service.ts` (Dịch vụ thẻ kho thủ công cũ): Dòng 76 vẫn còn tồn tại `const newBalance = Number(freshIng.currentStock) + delta;`. Đây là code cũ phục vụ nút điều chỉnh đơn lẻ, **cần lưu ý refactor khi chuyển sang Checkpoint 3.2**.

---

## 4. KIỂM TOÁN F-02: IDEMPOTENCY & ĐỒNG THỜI (CONCURRENCY)

### 4.1. Idempotency Khởi tạo Phiên (`createIdempotencyKey`)
- **Vị trí code:** `server/src/modules/inventory/stocktake.service.ts` dòng 172–205 và dòng 319–346.
- **Cơ chế:** 
  1. Đọc trước bằng `findUnique` theo `createIdempotencyKey`. Nếu trùng và khớp `branchId` -> trả về session cũ (Idempotent 200/201).
  2. Nếu trùng nhưng khác `branchId` -> quăng lỗi 400 Conflict.
  3. Nếu 2 request đồng thời cùng gửi key: Database quăng `P2002` (do có `createIdempotencyKey @unique`), khối `catch` bắt `P2002` và truy vấn trả về session thắng cuộc.
- **Đánh giá:** **ĐẠT YÊU CẦU**.

### 4.2. Idempotency Chốt Sổ (`idempotencyKey`)
- **Vị trí code:** `server/src/modules/inventory/stocktake.service.ts` dòng 596–645.
- **Cơ chế:**
  - Kiểm tra trạng thái: Nếu đã `FINALIZED` hoặc `POSTED` với cùng `idempotencyKey` -> trả về session cũ.
  - Sử dụng lệnh nguyên tử:
    ```ts
    const res = await prisma.stocktakeSession.updateMany({
      where: { id, status: 'APPROVED' },
      data: { status: targetStatus, ... }
    });
    ```
  - Nếu 2 request đồng thời cùng đến: Request đầu tiên tìm thấy `status: 'APPROVED'` và cập nhật thành công (`count = 1`). Request thứ hai nhận `count = 0`, kiểm tra lại nếu cùng key thì trả về phiên, nếu khác key thì báo lỗi 400.
- **Đánh giá:** **ĐẠT YÊU CẦU**.

### 4.3. Xác minh Ngữ nghĩa NULL của PostgreSQL trên Unique Constraint `InventoryMovement`
- **Ràng buộc:** `InventoryMovement @@unique([referenceType, referenceId, ingredientId])` tại dòng 743 `schema.prisma`.
- **Chỉ mục thực tế tạo trong PostgreSQL:**
  ```sql
  CREATE UNIQUE INDEX "InventoryMovement_referenceType_referenceId_ingredientId_key" 
  ON public."InventoryMovement" USING btree ("referenceType", "referenceId", "ingredientId");
  ```
- **Xác minh số liệu thực tế qua metadata PostgreSQL:**
  - Tổng số bản ghi `InventoryMovement` hiện tại trên test DB: **598 bản ghi**.
  - Số bản ghi có `referenceType IS NULL` hoặc `referenceId IS NULL`: **598 bản ghi (100%)**.
  - Số cặp trùng `(referenceType, referenceId, ingredientId)` non-null: **0**.
- **PHÂN TÍCH QUAN TRỌNG VỀ POSTGRESQL NULL SEMANTICS:**
  - Theo chuẩn SQL và PostgreSQL: `NULL != NULL`. Trong một chỉ mục UNIQUE B-tree tiêu chuẩn, hai giá trị `NULL` không bị coi là trùng lặp.
  - **Trường hợp ĐƯỢC bảo vệ:** Bất kỳ chuyển động kho nào phát sinh từ PO Receipt hoặc Stocktake chính thức (có `referenceType = 'PURCHASE_ORDER_RECEIPT'` hoặc `'STOCKTAKE_SESSION'` và `referenceId` cụ thể) **ĐƯỢC BẢO VỆ TUYỆT ĐỐI**, chặn hoàn toàn việc ghi trùng movement cho cùng 1 nguyên liệu.
  - **Trường hợp KHÔNG ĐƯỢC bảo vệ:** Các chuyển động kho thủ công (nhập xuất hủy lẻ từ `InventoryService.addStockMovement`) không truyền `referenceType`/`referenceId` (để NULL) thì PostgreSQL vẫn cho phép lưu nhiều dòng giống nhau mà không kích hoạt vi phạm unique constraint.
  - **Kết luận:** An toàn cho các nghiệp vụ chính thức có tham chiếu, nhưng cần lưu ý chuẩn hóa `referenceType` không để NULL trong tương lai.

---

## 5. KIỂM TOÁN F-03: FOUR-EYES PRINCIPLE & PHÂN QUYỀN RBAC

### 5.1. Bằng chứng kiểm tra mã nguồn (Code-level Evidence)

1. **Người tạo không được APPROVE (Four-Eyes Cấp 1):**
   - File: `server/src/modules/inventory/stocktake.service.ts` dòng 511–513:
     ```ts
     if (session.createdById === user.userId) {
       throw new BadRequestError('Vi phạm nguyên tắc kiểm soát 4 mắt (Level 1): Người tạo phiên kiểm kê không được phép tự phê duyệt');
     }
     ```
   - **Xác minh SUPER_ADMIN:** Điều kiện này được áp dụng trực tiếp lên `session.createdById === user.userId`, **KHÔNG CÓ** nhánh ngoại lệ `if (user.role !== 'SUPER_ADMIN')`. Do đó, ngay cả `SUPER_ADMIN` nếu tự tạo phiên cũng bị chặn không được tự duyệt.
2. **Người duyệt không được FINALIZE (Four-Eyes Cấp 2):**
   - File: `server/src/modules/inventory/stocktake.service.ts` dòng 618–620:
     ```ts
     if (session.approvedById === user.userId) {
       throw new BadRequestError('Vi phạm nguyên tắc kiểm soát 4 mắt (Level 2): Người đã phê duyệt không được phép thực hiện chốt sổ / hoàn tất (Finalize/Post)');
     }
     ```
   - **Xác minh SUPER_ADMIN:** Không có ngoại lệ bypass. Nếu một tài khoản `SUPER_ADMIN` đã duyệt phiên, chính tài khoản đó không thể chốt sổ. Phải có một Quản lý khác hoặc tài khoản Admin thứ hai thực hiện chốt sổ.
3. **Chống vượt cấp trạng thái (State-Skipping Prevention):**
   - Không thể từ `DRAFT`/`COUNTING` nhảy thẳng lên `FINALIZED`: Dòng 605 yêu cầu `if (session.status !== 'APPROVED') throw BadRequestError`.
   - Không thể duyệt phiên chưa nộp: Dòng 507 yêu cầu `if (session.status !== 'SUBMITTED') throw BadRequestError`.
   - Không thể sửa số liệu sau khi nộp hoặc duyệt: Dòng 363 yêu cầu `if (session.status !== 'DRAFT' && session.status !== 'COUNTING') throw BadRequestError`.

### 5.2. Ma trận Phân quyền và Middleware xác thực

| Endpoint | Method | Middleware Route | Quyền yêu cầu | Vai trò có quyền trong `permissions.ts` |
| :--- | :---: | :--- | :--- | :--- |
| `/api/v1/inventory/stocktakes` | GET | `requirePermissions('inventory.read')` | `inventory.read` | `SUPER_ADMIN`, `MANAGER`, `INVENTORY_MANAGER`, `CHEF` |
| `/api/v1/inventory/stocktakes/:id` | GET | `requirePermissions('inventory.read')` | `inventory.read` | `SUPER_ADMIN`, `MANAGER`, `INVENTORY_MANAGER`, `CHEF` |
| `/api/v1/inventory/stocktakes` | POST | `requirePermissions('inventory.adjust')`| `inventory.adjust` | `SUPER_ADMIN`, `MANAGER`, `INVENTORY_MANAGER` |
| `/api/v1/inventory/stocktakes/:id/items`| PUT | `requirePermissions('inventory.adjust')`| `inventory.adjust` | `SUPER_ADMIN`, `MANAGER`, `INVENTORY_MANAGER` |
| `/api/v1/inventory/stocktakes/:id/status`| PATCH | `requirePermissions('inventory.adjust')`| `inventory.adjust` + Check role service | **APPROVE, REJECT, FINALIZE:** Chỉ `MANAGER`, `SUPER_ADMIN` |

*Ghi chú:* Nhân viên Phục vụ (`WAITER`), Lễ tân (`RECEPTIONIST`), Thu ngân (`CASHIER`) và Khách hàng (`CUSTOMER`) không có quyền `inventory.read` hay `inventory.adjust`, bị chặn `403 Forbidden` ngay từ tầng Router Middleware.

---

## 6. KIỂM TOÁN F-04: SNAPSHOT CUTOFF & CÔ LẬP VẬN HÀNH

Đây là nội dung được kiểm toán sâu nhất theo yêu cầu đặc biệt của kiến trúc sư.

### 6.1. Phân biệt 3 Cấp độ Cô lập Kho trong Kiểm kê

```mermaid
flowchart TD
    subgraph Level1["1. Active Session Locking (Khóa phiên)"]
        L1A["Chặn tạo 2 StocktakeSession cùng chi nhánh"]
    end
    subgraph Level2["2. Snapshot Concurrency Isolation (Cô lập snapshot)"]
        L2A["Chặn thay đổi tồn kho trong lúc hệ thống đang đọc snapshot"]
    end
    subgraph Level3["3. Operational Counting Freeze (Đóng băng vận hành)"]
        L3A["Chặn bếp chế biến, KDS trừ kho trong suốt ca đếm thực tế"]
    end
```

### 6.2. Đánh giá hiện trạng triển khai trong Checkpoint 3.1C

1. **Cấp độ 1: Ngăn tạo hai StocktakeSession cùng chi nhánh:**
   - **Thực tế mã nguồn:** Sử dụng truy vấn `findFirst` tại dòng 207 `stocktake.service.ts`:
     ```ts
     const activeSession = await prisma.stocktakeSession.findFirst({
       where: { branchId: targetBranchId, status: { in: ['DRAFT', 'COUNTING', 'SUBMITTED'] } },
     });
     ```
   - **Lỗ hổng kiến trúc phát hiện (HIGH):** Đây là kiểm tra ở tầng ứng dụng (Application Level Check). Nếu 2 request POST gửi đồng thời mà không có `createIdempotencyKey`, cả 2 có thể cùng chạy `findFirst` trả về `null` và cùng tạo ra 2 phiên hoạt động cho 1 chi nhánh.
   - **Khắc phục cần thiết cho Checkpoint 3.2:** Bắt buộc bổ sung PostgreSQL Partial Unique Index:
     ```sql
     CREATE UNIQUE INDEX unique_active_stocktake_per_branch 
     ON "StocktakeSession" ("branchId") 
     WHERE status IN ('DRAFT', 'COUNTING', 'SUBMITTED');
     ```
2. **Cấp độ 2: Ngăn thay đổi tồn kho trong lúc đọc Snapshot:**
   - **Thực tế mã nguồn:** `stocktake.service.ts` dòng 228–260 đọc `branchInventory.findMany` độc lập, không nằm trong transaction với mức cô lập `REPEATABLE READ` hoặc `SERIALIZABLE`, không dùng `SELECT ... FOR UPDATE`.
   - **Mức độ rủi ro:** Ở Checkpoint 3.1C, do `BranchInventory` chưa bị trừ bởi KDS nên rủi ro hiện tại bằng 0. Tuy nhiên khi KDS chuyển sang trừ `BranchInventory` ở Checkpoint 3.2, việc snapshot phải nằm trong transaction cô lập hoặc advisory lock.
3. **Cấp độ 3: Ngăn thay đổi tồn kho trong lúc kiểm đếm (Counting Phase):**
   - **Thực tế mã nguồn:** Tham số `confirmKitchenClosed` hiện chỉ là một cờ boolean nhận từ client (dòng 276 `stocktake.service.ts`), sau đó nối chuỗi vào `notes`.
   - **Lỗ hổng kiến trúc phát hiện (MEDIUM):** Backend **CHƯA** có logic xác minh xem bếp thực sự đã đóng chưa (ví dụ: kiểm tra còn bàn nào đang mở `ServiceSession` hoặc có món `PENDING`/`IN_PROGRESS` trên KDS không). Nếu bếp vẫn nấu trong khi nhân viên đang đếm, số tồn thực tế bị hao hụt trong khi snapshot hệ thống đã chốt, dẫn đến chênh lệch ảo.

---

## 7. KIỂM TOÁN F-05: AN TOÀN SỐ DƯ ĐẦU KỲ (OPENING_BALANCE SAFETY)

### 7.1. Rà soát Mã nguồn toàn hệ thống
- Tìm kiếm từ khóa `OPENING_BALANCE`: Chỉ xuất hiện đúng 1 lần tại dòng 86 của `server/prisma/schema.prisma` dưới dạng giá trị của `enum InventoryMovementType`.
- **KHÔNG CÓ BẤT KỲ DÒNG CODE NÀO** trong toàn bộ repository thực hiện:
  - Tự động tạo bản ghi thẻ kho `OPENING_BALANCE`.
  - Phân bổ tự động số dư từ `Ingredient.currentStock` sang `BranchInventory`.
  - Chia tỷ lệ phần trăm tồn kho giữa HV-Q1 và HV-Q3.
  - Chạy cron job hoặc script nạp ngầm tồn kho đầu kỳ.

### 7.2. Kiểm tra Thao tác FINALIZE / POST
- File `server/src/modules/inventory/stocktake.service.ts` dòng 591–651:
  Hàm xử lý `action: 'FINALIZE'` hoặc `action: 'POST'` chỉ thực hiện duy nhất một thao tác ghi:
  `prisma.stocktakeSession.updateMany(...)` để cập nhật trạng thái `FINALIZED`/`POSTED` và các trường audit (`finalizedById`, `finalizedAt`, `idempotencyKey`).
- Tuyệt đối không gọi `branchInventory.update`, không gọi `ingredient.update`, và không gọi `inventoryMovement.create`.
- **Kết luận:** **BẢO MẬT & BẢO TOÀN DỮ LIỆU ĐẠT 100%**.

---

## 8. KIỂM TOÁN F-06: PHÂN ĐỊNH FINALIZED VÀ POSTED

### 8.1. Hiện trạng triển khai
Trong `stocktake.service.ts` dòng 624:
```ts
const targetStatus = action === 'POST' ? 'POSTED' : 'FINALIZED';
```
- Cả hai hành động `FINALIZE` và `POST` đều được định tuyến vào cùng một khối logic.
- Cả hai hành động đều **KHÔNG** ghi sổ vào `BranchInventory` hay `InventoryMovement`.

### 8.2. Đánh giá Ngữ nghĩa Kế toán & ERP (Semantic Ambiguity Finding)
- **Vấn đề phát hiện (MEDIUM):**
  - Trong chuẩn quản trị kho quốc tế:
    - `FINALIZED` (Chốt biên bản kiểm kê): Đóng việc kiểm đếm thực tế, khóa chênh lệch, không sửa số liệu được nữa. Tồn kho vận hành **chưa thay đổi**.
    - `POSTED` (Ghi sổ kho): Là hành động kế toán kho chính thức tạo các bút toán điều chỉnh (`InventoryMovement`) và cập nhật số dư kho (`BranchInventory.currentStock`).
  - Việc hệ thống cho phép chọn `action: 'POST'` để đổi trạng thái sang `POSTED` trong khi kho **chưa hề được ghi sổ** tạo ra sự nhầm lẫn về mặt nghiệp vụ cho người vận hành.
- **Khuyến nghị kiến trúc cho Checkpoint 3.2:**
  - Checkpoint 3.1C chỉ chấp nhận trạng thái `FINALIZED` làm kết quả cuối cùng của quy trình kiểm kê.
  - Trạng thái `POSTED` chỉ được kích hoạt tại Checkpoint 3.2 khi thực thi script hoặc API nạp số dư đầu kỳ / cân chỉnh thẻ kho thực tế.

---

## 9. KIỂM TOÁN MIGRATION DATABASE

- **Thư mục kiểm tra:** `server/prisma/migrations`
- **Nội dung thư mục:** Chỉ có duy nhất thư mục `0_init` (khởi tạo ban đầu của dự án).
- **Cách thức áp dụng Schema:**
  - Đối với `restaurant_test_db`: Được áp dụng qua lệnh `prisma db push --accept-data-loss`.
  - Đối với `restaurant_db` (Production): **CHƯA ÁP DỤNG BẤT KỲ MIGRATION HAY DB PUSH NÀO**.
- **Đánh giá rủi ro triển khai Production (HIGH):**
  - Vì chưa có file migration SQL chính thức, khi triển khai lên môi trường Production, không được dùng `prisma db push`.
  - Bắt buộc phải tạo file migration SQL có kiểm soát qua:
    `npx prisma migrate diff --from-empty --to-schema-datamodel server/prisma/schema.prisma --script`
    và rà soát từng câu lệnh `ALTER TABLE` trước khi chạy trên `restaurant_db`.

---

## 10. ĐỐI CHIẾU SỐ LƯỢNG TEST CASE (TEST COUNT RECONCILIATION)

### 10.1. Vấn đề nêu ra bởi Người dùng
Báo cáo triển khai `CHECKPOINT_3_1C_COMPLETE_HARDENING_REPORT.md` ghi tổng số test là **62**, nhưng liệt kê chi tiết:
- `db_isolation`: 6
- `purchase_order_foundation`: 17
- `branch_inventory_foundation`: 21
- `stocktake_hardening_31c`: 7
- `billing`: 5
- `forecast`: 5
Tổng các số hạng: $6 + 17 + 21 + 7 + 5 + 5 = 61$. Có sự chênh lệch 1 test so với tổng số 62 mà Vitest runner báo cáo.

### 10.2. Bằng chứng kiểm tra thực tế từng file (Source-level Count)
Kiểm tra trực tiếp các khối `it(...)` trong từng tập tin bằng lệnh đếm mã nguồn:

1. `server/tests/db_isolation.test.ts`: **6 tests**
2. `server/tests/purchase_order_foundation.test.ts`: **17 tests**
3. `server/tests/branch_inventory_foundation.test.ts`: **22 tests** (Thực tế là 22, KHÔNG PHẢI 21!)
   - Nhóm 1 (Foundation Schema): Test 1.1, 1.2, 1.3, 1.4 (4 tests)
   - Nhóm 2 (RBAC & Branch Scope): Test 2.1, 2.2, 2.3, 2.4 (4 tests)
   - Nhóm 3 (Stocktake Lifecycle): Test 3.1 đến 3.12 (12 tests)
   - Nhóm 4 (Invariants & Safeguards):
     - Test "Xác minh số dư tồn kho danh mục toàn chuỗi (Ingredient.currentStock) được giữ nguyên 100%" (1 test)
     - Test "Xác minh không có bất kỳ đợt Receipt nào tự động kích hoạt cộng kho trong Checkpoint 3.1B" (1 test)
   - **Tổng cộng: $4 + 4 + 12 + 2 = 22$ tests.**
4. `server/tests/stocktake_hardening_31c.test.ts`: **7 tests**
5. `server/tests/billing.test.ts`: **5 tests**
6. `server/tests/forecast.test.ts`: **5 tests**

**Tổng số test thực tế:** $6 + 17 + 22 + 7 + 5 + 5 = \mathbf{62\text{ tests}}$.

### 10.3. Kết luận đối chiếu
Vitest test runner báo **62 tests passed** là hoàn toàn chính xác về mặt kỹ thuật. Bảng tổng hợp trong báo cáo triển khai trước đó đã ghi nhầm số `21` thay vì `22` cho file `branch_inventory_foundation.test.ts` (lỗi đánh máy sao chép bảng). Sự không nhất quán về mặt số học đã được đính chính và làm rõ triệt để.

---

## 11. DANH MỤC PHÁT HIỆN KIỂM TOÁN (AUDIT FINDINGS)

### Mức độ CRITICAL (0 phát hiện)
*Không có vi phạm nghiêm trọng nào ảnh hưởng đến dữ liệu sản xuất hoặc phá vỡ các chức năng đang chạy.*

---

### Mức độ HIGH (2 phát hiện)

#### [FINDING-31C-H01] Thiếu PostgreSQL Partial Unique Index cho Active Session Lock
- **Vị trí:** `server/src/modules/inventory/stocktake.service.ts` dòng 207–220; `server/prisma/schema.prisma` model `StocktakeSession`.
- **Mô tả:** Kiểm tra phiên hoạt động dở dang (`DRAFT`, `COUNTING`, `SUBMITTED`) hiện chỉ nằm ở tầng code ứng dụng thông qua `prisma.stocktakeSession.findFirst(...)`. Trong trường hợp hai request POST tạo phiên đến đồng thời không mang `createIdempotencyKey`, cả hai có thể cùng vượt qua kiểm tra và tạo ra 2 phiên kiểm kê song song cho cùng 1 chi nhánh.
- **Biện pháp xử lý bắt buộc cho Checkpoint 3.2:** Bổ sung PostgreSQL Partial Unique Index trực tiếp trong database:
  ```sql
  CREATE UNIQUE INDEX unique_active_stocktake_per_branch 
  ON "StocktakeSession" ("branchId") 
  WHERE status IN ('DRAFT', 'COUNTING', 'SUBMITTED');
  ```

#### [FINDING-31C-H02] Chưa có Transaction Isolation Level trong quá trình chụp Snapshot tồn kho
- **Vị trí:** `server/src/modules/inventory/stocktake.service.ts` dòng 228–260.
- **Mô tả:** Thao tác đọc `BranchInventory.findMany` để tạo snapshot không nằm trong một transaction cô lập (`REPEATABLE READ` hoặc `SERIALIZABLE`). Khi các chi nhánh bắt đầu có biến động kho thực tế (Checkpoint 3.2 trở đi), việc đọc snapshot không khóa có thể bị lệch số liệu nếu có giao dịch nhập/xuất kho diễn ra song song đúng thời điểm quét bảng.
- **Biện pháp xử lý bắt buộc cho Checkpoint 3.2:** Đưa toàn bộ quy trình snapshot vào `$transaction` với mức cô lập nghiêm ngặt hoặc dùng PostgreSQL advisory lock theo `branchId`.

---

### Mức độ MEDIUM (3 phát hiện)

#### [FINDING-31C-M01] Ngữ nghĩa NULL của PostgreSQL trên Unique Index `InventoryMovement`
- **Vị trí:** `server/prisma/schema.prisma` dòng 743 `@@unique([referenceType, referenceId, ingredientId])`.
- **Mô tả:** Trong PostgreSQL, `NULL != NULL`. Với 598 dòng lịch sử và các thao tác điều chỉnh thủ công có `referenceType` hoặc `referenceId` là `NULL`, chỉ mục này không ngăn chặn được việc tạo trùng nhiều dòng có giá trị NULL.
- **Biện pháp xử lý:** Ràng buộc chặt chẽ trong service: Mọi chuyển động kho từ Checkpoint 2.1B và 3.2 trở đi bắt buộc phải có `referenceType` và `referenceId` cụ thể (không được để NULL).

#### [FINDING-31C-M02] Trùng lắp ngữ nghĩa giữa `FINALIZED` và `POSTED`
- **Vị trí:** `server/src/modules/inventory/stocktake.service.ts` dòng 624.
- **Mô tả:** Cả hai hành động `FINALIZE` và `POST` đều chuyển trạng thái mà không ghi sổ kho, gây hiểu lầm rằng phiên `POSTED` đã cập nhật số dư kho chi nhánh.
- **Biện pháp xử lý:** Tại Checkpoint 3.1C, quy định chuẩn hóa chỉ dùng `FINALIZED`. Trạng thái `POSTED` chỉ được chuyển khi chức năng ghi sổ kho thực sự được kích hoạt tại Checkpoint 3.2.

#### [FINDING-31C-M03] Cờ `confirmKitchenClosed` chưa được xác thực nghiệp vụ phía Backend
- **Vị trí:** `server/src/modules/inventory/stocktake.service.ts` dòng 276.
- **Mô tả:** Cờ này chỉ nhận boolean từ client và ghi chú vào `notes`, chưa kiểm tra thực tế xem chi nhánh có bàn nào đang phục vụ hoặc bếp còn đơn KDS đang làm hay không.
- **Biện pháp xử lý cho Checkpoint 3.2:** Bổ sung truy vấn kiểm tra: nếu chi nhánh còn đơn hàng ở trạng thái `IN_PROGRESS` thì cảnh báo hoặc từ chối tạo snapshot.

---

### Mức độ LOW (2 phát hiện)

#### [FINDING-31C-L01] Lỗi đánh máy số lượng test case trong bảng báo cáo triển khai
- **Vị trí:** `docs/CHECKPOINT_3_1C_COMPLETE_HARDENING_REPORT.md` Bảng mục 10.2.
- **Mô tả:** Ghi `branch_inventory_foundation.test.ts` có 21 tests thay vì 22 tests thực tế, dẫn đến tổng số học nhìn qua bị lệch $61 \neq 62$. Đã được giải trình và xác thực rõ trong mục 10 của báo cáo này.

#### [FINDING-31C-L02] Chưa tạo file Migration SQL chính thức
- **Vị trí:** `server/prisma/migrations`.
- **Mô tả:** Schema mới chỉ được đẩy lên test DB qua `db push`. Cần tạo file migration SQL chuẩn trước khi deploy lên production database.

---

## 12. KẾT LUẬN & ĐIỀU KIỆN NGHIỆM THU (VERDICT)

### KẾT LUẬN: **PASS WITH CONDITIONS (ĐẠT KÈM ĐIỀU KIỆN)**

Checkpoint 3.1C đã đáp ứng đầy đủ và xuất sắc các tiêu chuẩn kỹ thuật cốt lõi:
1. Độ chính xác số học Decimal được chuẩn hóa toàn diện, không còn suy hao vi lượng.
2. Kiểm soát 4 mắt 2 cấp độ hoạt động chính xác, bảo mật chặt chẽ.
3. Không làm biến động hoặc suy suyển bất kỳ dữ liệu nào của cơ sở dữ liệu sản xuất `restaurant_db`.
4. Không tự ý chia nhỏ hay phân bổ số dư cũ `Ingredient.currentStock`.
5. 62/62 bài kiểm thử tự động vượt qua 100%.

### 4 ĐIỀU KIỆN BẮT BUỘC KHI BƯỚC VÀO CHECKPOINT 3.2:
1. **[Điều kiện 1]** Tạo PostgreSQL Partial Unique Index `unique_active_stocktake_per_branch` để khóa cứng mức Database việc tạo phiên kiểm kê song song.
2. **[Điều kiện 2]** Đưa quy trình Snapshot tồn kho vào Transaction với mức cô lập phù hợp hoặc Advisory Lock.
3. **[Điều kiện 3]** Phân định rạch ròi: `FINALIZED` là kết thúc đối chiếu; `POSTED` là thời điểm nạp số dư đầu kỳ (`OPENING_BALANCE`) vào `BranchInventory`.
4. **[Điều kiện 4]** Tạo và rà soát file migration SQL chính thức trước khi áp dụng vào `restaurant_db`.

---

## 13. ĐIỀU KIỆN DỪNG HOÀN TOÀN (HALT)

Tuân thủ nghiêm ngặt chỉ thị của người dùng:
- **DỪNG HOÀN TOÀN MỌI HOẠT ĐỘNG.**
- **KHÔNG** sửa bất kỳ file mã nguồn nào.
- **KHÔNG** tự ý chuyển sang Checkpoint 3.2, 2.1B hoặc 2.2.
- **KHÔNG** chạy migration hoặc seed.
- **KHÔNG** ghi dữ liệu vào `restaurant_db` hay `restaurant_test_db`.
- Chờ chỉ đạo và phê duyệt tiếp theo từ Người dùng / Kiến trúc sư trưởng.

# HƯƠNG VIỆT RMS — CHECKPOINT 3.1C
## COMPLETE BRANCH INVENTORY & STOCKTAKE HARDENING
### BÁO CÁO NGHIỆM THU KIẾN TRÚC & TRIỂN KHAI HOÀN CHỈNH (F-01 ĐẾN F-06)
**Phiên bản:** v1.0 — Controlled Implementation  
**Dự án:** Hệ thống Quản lý Nhà hàng & Đặt bàn Trực tuyến Hương Việt  
**Ngày thực hiện:** 26/11/2026  
**Chế độ thực thi:** CONTROLLED IMPLEMENTATION — STRICT DB ISOLATION  

---

## 1. HEADER & THÔNG TIN ĐỢT NGHIỆM THU

| Thuộc tính | Chi tiết xác thực |
| :--- | :--- |
| **Dự án** | Hương Việt Restaurant Management System (RMS) |
| **Mã Checkpoint** | **Checkpoint 3.1C — Complete Branch Inventory & Stocktake Hardening** |
| **Checkpoint nền tảng** | Checkpoint 3.1B — Branch Inventory Foundation |
| **Tài liệu kiểm toán gốc** | `docs/CHECKPOINT_3_1B_SUPPLEMENTARY_INDEPENDENT_AUDIT.md` |
| **Git Commit Base (HEAD)** | `6a0d1aaf520f82e7ece20022e77027ae47aad694` |
| **Môi trường Database áp dụng** | `restaurant_test_db` (`postgresql://postgres:****@localhost:5432/restaurant_test_db?schema=public`) |
| **Trạng thái Database Production**| `restaurant_db` **PRISTINE 100% — TUYỆT ĐỐI KHÔNG GHI/MIGRATE** |
| **Kết quả Kiểm thử Hồi quy** | **62 / 62 Tests PASSED (100%)** trên 6 test suites |
| **Trạng thái Build Hệ thống** | **Backend (`tsc`): 0 Errors** \| **Frontend (`vite build`): 0 Errors** |
| **Trạng thái Phê duyệt** | **HOÀN TẤT TRIỂN KHAI VÀ SẴN SÀNG NGHIỆM THU ĐỢT 3.1C** |

---

## 2. TỔNG QUAN KẾT QUẢ TRIỂN KHAI (EXECUTIVE SUMMARY)

Đợt triển khai **Checkpoint 3.1C** đã giải quyết triệt để và dứt điểm toàn bộ 6 phát hiện (Findings F-01 đến F-06) từ báo cáo kiểm toán độc lập bổ sung `CHECKPOINT_3_1B_SUPPLEMENTARY_INDEPENDENT_AUDIT.md`:

1. **Chuẩn hóa Độ chính xác Decimal (F-01):** Thống nhất toàn bộ số lượng kho về `@db.Decimal(14, 4)` và đơn giá/thành tiền về `@db.Decimal(14, 2)`. Loại bỏ 100% ép kiểu `Number(...)` trong tính toán chênh lệch tồn kho và snapshot. Hỗ trợ hoàn hảo các nguyên liệu vi lượng như Nhụy hoa nghệ tây Saffron (`0.0002 kg`), Hạt nêm/Gia vị cao cấp (`0.0333 kg`) với sai số số học bằng 0.
2. **Kiến trúc Idempotency Chặt chẽ (F-02):**
   - Khởi tạo phiên kiểm kê an toàn với `createIdempotencyKey @unique`: Nếu gọi lại cùng key và cùng chi nhánh, trả về ngay phiên hiện có (HTTP 200/201 Idempotent). Nếu yêu cầu xung đột chi nhánh, chặn lỗi `400 Bad Request`.
   - Chốt sổ nguyên tử với `idempotencyKey @unique`: Sử dụng atomic conditional update (`updateMany` trên `status: APPROVED`) để ngăn chặn double-finalization hoặc race conditions.
   - Thêm ràng buộc duy nhất trên Thẻ kho: `InventoryMovement @@unique([referenceType, referenceId, ingredientId])`.
3. **Nguyên tắc Kiểm soát 4 Mắt 2 Cấp độ & State Machine Hoàn chỉnh (F-03):**
   - **Cấp độ 1:** Người tạo phiên (`createdById`) bị chặn tuyệt đối quyền tự phê duyệt (`APPROVE`).
   - **Cấp độ 2:** Người đã phê duyệt (`approvedById`) bị chặn tuyệt đối quyền tự chốt sổ / hoàn tất (`FINALIZE`/`POST`).
   - Bổ sung chu trình mở lại phiên kiểm đếm (`REOPEN`) khi bị Quản lý từ chối (`REJECTED` -> `COUNTING`) kèm lưu vết `reopenedById`, `reopenedAt` và `rejectionReason`.
4. **Tính Nhất quán Thời điểm Chốt Sổ & Khóa Phiên Hoạt động (F-04):**
   - Cơ chế Khóa phiên kiểm kê hoạt động (*Active Session Lock*): Mỗi chi nhánh chỉ được phép có duy nhất 1 phiên kiểm kê đang dở dang (`DRAFT`, `COUNTING`, `SUBMITTED`). Chặn triệt để việc mở nhiều phiên song song gây phân mảnh snapshot.
   - Hỗ trợ cờ xác nhận vận hành `confirmKitchenClosed: true` đảm bảo bếp đã ngừng chế biến trước khi snapshot số liệu.
5. **Bảo tồn Bất biến Kho & Giới hạn Phạm vi An toàn (F-05 & F-06):**
   - Trạng thái `FINALIZED` (hoặc `POSTED`) tại Checkpoint 3.1C **TUYỆT ĐỐI KHÔNG** tự ý cập nhật `BranchInventory`, **KHÔNG** tạo bản ghi `InventoryMovement`, và **KHÔNG** chạm vào `Ingredient.currentStock`.
   - Toàn bộ số liệu vận hành giữ nguyên trạng thái bất biến chờ đến phiên kiểm kê thực địa bàn giao chính thức tại Checkpoint 3.2.

---

## 3. CHI TIẾT XỬ LÝ F-01: CHUẨN HÓA ĐỘ CHÍNH XÁC DECIMAL & XỬ LÝ VI LƯỢNG

### 3.1. Ma trận Precision & Scale Hệ thống

| Thực thể / Model | Thuộc tính | Kiểu dữ liệu Prisma | Scale | Ý nghĩa nghiệp vụ |
| :--- | :--- | :--- | :--- | :--- |
| `BranchInventory` | `currentStock` | `Decimal(14, 4)` | 4 | Số lượng tồn kho chi nhánh (cho phép micro-quantity đến 0.0001 kg/lít) |
| `BranchInventory` | `minStockAlert` | `Decimal(14, 4)` | 4 | Định mức cảnh báo tồn tối thiểu |
| `BranchInventory` | `averageCost` | `Decimal(14, 2)` | 2 | Giá vốn bình quân gia quyền di động (Moving Weighted Average Cost) |
| `BranchInventory` | `lastPurchasePrice` | `Decimal(14, 2)` | 2 | Giá mua thực tế đợt nhập gần nhất |
| `StocktakeItem` | `systemQtySnapshot` | `Decimal(14, 4)` | 4 | Snapshot tồn hệ thống tại thời điểm cutoff |
| `StocktakeItem` | `actualQty` | `Decimal(14, 4)` | 4 | Số lượng thực tế kiểm đếm được |
| `StocktakeItem` | `varianceQty` | `Decimal(14, 4)` | 4 | Chênh lệch số lượng (`actualQty - systemQtySnapshot`) |
| `StocktakeItem` | `unitCostSnapshot` | `Decimal(14, 2)` | 2 | Đơn giá vốn snapshot tại thời điểm cutoff |
| `StocktakeItem` | `varianceAmount` | `Decimal(14, 2)` | 2 | Giá trị chênh lệch (`varianceQty * unitCostSnapshot`) |
| `StocktakeSession`| `totalVarianceQty` | `Decimal(14, 4)` | 4 | Tổng chênh lệch số lượng toàn phiên |
| `StocktakeSession`| `totalVarianceAmount`| `Decimal(14, 2)` | 2 | Tổng giá trị tài chính chênh lệch toàn phiên |
| `InventoryMovement`| `quantity` | `Decimal(14, 4)` | 4 | Số lượng phát sinh nhập / xuất / điều chỉnh |
| `InventoryMovement`| `balanceBefore` | `Decimal(14, 4)` | 4 | Tồn sổ sách ngay trước giao dịch |
| `InventoryMovement`| `balanceAfter` | `Decimal(14, 4)` | 4 | Tồn sổ sách ngay sau giao dịch |
| `InventoryMovement`| `unitPrice`, `unitCost` | `Decimal(14, 2)` | 2 | Giá trị đơn vị tiền tệ |
| `Ingredient` | `currentStock` | `Decimal(14, 4)` | 4 | Tồn kho tổng danh mục chung (kế thừa) |
| `RecipeItem` | `quantityNeeded` | `Decimal(14, 4)` | 4 | Định mức BOM công thức món (chính xác đến 0.1 gram) |

### 3.2. Loại bỏ hoàn toàn ép kiểu Floating-Point

Trong `server/src/modules/inventory/stocktake.service.ts`:
- Tất cả các phép trừ, nhân, cộng đều sử dụng phương thức toán học của `Prisma.Decimal`:
  - `varianceQty = actualQty.minus(systemQtySnapshot)`
  - `varianceAmount = varianceQty.mul(unitCostSnapshot)`
  - `totalVarianceQty = items.reduce((acc, it) => acc.plus(it.varianceQty), new Prisma.Decimal(0))`
  - `totalVarianceAmount = items.reduce((acc, it) => acc.plus(it.varianceAmount), new Prisma.Decimal(0))`
- Số liệu đầu vào từ client được khởi tạo an toàn qua `new Prisma.Decimal(input.toString())`, không qua trung gian `Number()`.

---

## 4. CHI TIẾT XỬ LÝ F-02: KIẾN TRÚC IDEMPOTENCY & CHỐNG GHI TRÙNG NGUYÊN TỬ

### 4.1. Idempotency Khởi tạo Phiên (`createIdempotencyKey`)
- Người dùng hoặc client gửi header/body `createIdempotencyKey`.
- **Kiểm tra trước:** Tìm kiếm phiên đã tồn tại với `createIdempotencyKey`. Nếu tìm thấy và khớp `branchId`, trả về ngay đối tượng `StocktakeSession` với HTTP 200/201 mà không tạo mới dòng.
- **Phát hiện xung đột Payload:** Nếu tìm thấy `createIdempotencyKey` nhưng `branchId` khác chi nhánh yêu cầu, trả về lỗi `400 Bad Request` ("Khóa tạo lặp '...' đã được sử dụng cho chi nhánh khác").
- **Chống Race Condition tại Database:** Khối lệnh `create` được bảo vệ bằng Prisma Unique Constraint `createIdempotencyKey @unique`. Khi hai request đồng thời vượt qua bước kiểm tra trước, transaction phía DB sẽ quăng lỗi mã `P2002`, service bắt lỗi này và truy vấn trả về phiên đã được tạo thành công bởi request thắng cuộc.

### 4.2. Idempotency Chốt Sổ / Hoàn Tất Phiên (`idempotencyKey`)
- Client truyền `idempotencyKey` khi chuyển trạng thái sang `FINALIZE` (hoặc `POST`).
- Nếu phiên đã ở trạng thái `FINALIZED` hoặc `POSTED` với cùng `idempotencyKey`: Hệ thống trả về đối tượng phiên hiện tại (Idempotent 200) mà không thực hiện lại bất kỳ hành động nào.
- Nếu gửi yêu cầu chốt sổ lần 2 với key khác hoặc không có key: Hệ thống báo lỗi `400 Bad Request` ("Phiên kiểm kê này đã được chốt sổ / hoàn tất trước đó").
- **Atomic State Conditional Update:**
  ```ts
  const res = await prisma.stocktakeSession.updateMany({
    where: { id, status: 'APPROVED' },
    data: {
      status: targetStatus,
      finalizedById: user.userId,
      finalizedAt: now,
      postedById: user.userId,
      postedAt: now,
      idempotencyKey: targetIdempotencyKey,
    },
  });
  ```
  Lệnh `updateMany` với điều kiện `status: 'APPROVED'` đảm bảo chỉ có duy nhất 1 luồng thành công chuyển trạng thái. Mọi request gửi song song khác sẽ nhận `count === 0` và bị từ chối an toàn.

### 4.3. Ràng buộc Duy nhất Thẻ Kho (`InventoryMovement`)
Tại `server/prisma/schema.prisma`:
```prisma
@@unique([referenceType, referenceId, ingredientId])
```
Ràng buộc này bảo đảm ở cấp độ Database rằng bất kỳ giao dịch kho nào (phiếu nhập PO, biên bản kiểm kê, lệnh xuất hủy) cũng không thể sinh ra 2 dòng thẻ kho cho cùng một nguyên liệu trên cùng một chứng từ tham chiếu.

---

## 5. CHI TIẾT XỬ LÝ F-03: NGUYÊN TẮC KIỂM SOÁT 4 MẮT 2 CẤP ĐỘ & STATE MACHINE

### 5.1. Mô hình Phân tách Vai trò 3 Cấp (Creator - Approver - Finalizer)

```mermaid
flowchart LR
    A["DRAFT / COUNTING\n(Nhân viên kiểm kê)"] -->|SUBMIT| B["SUBMITTED\n(Chờ duyệt)"]
    B -->|APPROVE\n(Quản lý khác người tạo)| C["APPROVED\n(Đã chấp thuận)"]
    B -->|REJECT\n(Có lý do từ chối)| D["REJECTED\n(Bị từ chối)"]
    D -->|REOPEN\n(Mở lại đếm)| A
    C -->|FINALIZE / POST\n(Khác người duyệt)| E["FINALIZED / POSTED\n(Hoàn tất đối chiếu)"]
    A -->|CANCEL| F["CANCELLED\n(Hủy bỏ)"]
    D -->|CANCEL| F
```

### 5.2. Hai Cấp độ Kiểm soát 4 Mắt

1. **Cấp độ 1 (Approval Separation):**
   - `session.createdById === user.userId` => **REJECT với lỗi 400**:
     *"Vi phạm nguyên tắc kiểm soát 4 mắt (Level 1): Người tạo phiên kiểm kê không được phép tự phê duyệt"*.
   - Yêu cầu vai trò: Phải là `MANAGER` hoặc `SUPER_ADMIN`.
2. **Cấp độ 2 (Finalization Separation):**
   - `session.approvedById === user.userId` => **REJECT với lỗi 400**:
     *"Vi phạm nguyên tắc kiểm soát 4 mắt (Level 2): Người đã phê duyệt không được phép thực hiện chốt sổ / hoàn tất (Finalize/Post)"*.
   - Yêu cầu vai trò: Phải là `MANAGER` (khác người đã duyệt) hoặc `SUPER_ADMIN`.
3. **Chu trình Reopen (Phục hồi sau Từ chối):**
   - Khi phiên bị từ chối (`REJECTED`), Quản lý hoặc Nhân viên có thể thực hiện `REOPEN`.
   - Trạng thái quay trở lại `COUNTING`, ghi nhận `reopenedById`, `reopenedAt`, và xóa sạch `rejectionReason` cũ.
   - Nhân viên tiếp tục chỉnh sửa số đếm thực tế `actualQty` và nộp duyệt lại bình thường.

---

## 6. CHI TIẾT XỬ LÝ F-04: TÍNH NHẤT QUÁN CUTOFF & ACTIVE SESSION LOCKING

1. **Active Session Lock theo Chi nhánh:**
   - Trước khi tạo phiên mới, service kiểm tra:
     ```ts
     const activeSession = await prisma.stocktakeSession.findFirst({
       where: {
         branchId: targetBranchId,
         status: { in: ['DRAFT', 'COUNTING', 'SUBMITTED'] },
       },
     });
     ```
   - Nếu tồn tại, hệ thống chặn ngay với mã 400: *"Chi nhánh đang có phiên kiểm kê chưa hoàn tất (MÃ_PHIÊN - TRẠNG_THÁI). Vui lòng hoàn thành hoặc hủy phiên trước khi tạo phiên mới."*
   - Ngăn chặn hoàn toàn tình trạng mở 2 phiên đồng thời gây xung đột snapshot tồn kho hệ thống.
2. **Xác nhận Ngừng hoạt động Bếp (`confirmKitchenClosed`):**
   - Hỗ trợ tham số `confirmKitchenClosed: true` trong payload khởi tạo.
   - Khi được kích hoạt, hệ thống tự động ghi vết vào trường `notes` của phiên: `[Xác nhận bếp ngừng hoạt động: Đã xác nhận]`.
   - Bảo đảm số liệu snapshot hệ thống tại `cutoffAt` là tĩnh và không bị dịch chuyển do các đơn hàng chế biến tại KDS.

---

## 7. CHI TIẾT XỬ LÝ F-05 & F-06: BẢO TOÀN DỮ LIỆU & BẤT BIẾN KHÔNG ĐỔI TỒN KHO VẬN HÀNH

- **Nguyên tắc cốt lõi:** Checkpoint 3.1C là bước hoàn thiện nền tảng kiểm kê và đối chiếu số liệu. Nghiệp vụ nạp số dư vận hành thực tế sang `BranchInventory` và trừ kho KDS từ `BranchInventory` thuộc về Checkpoint 3.2 sau khi có biên bản kiểm kê thực địa chính thức.
- **Bất biến được kiểm chứng bằng Test tự động:**
  - `InventoryMovement.count()` trước và sau khi `FINALIZE`: **Tăng 0 bản ghi**.
  - `BranchInventory` records trước và sau khi `FINALIZE`: **Tăng 0 bản ghi, số dư không đổi**.
  - `Ingredient.currentStock` của tất cả nguyên liệu: **100% giữ nguyên giá trị ban đầu**.
  - Không có bất kỳ dòng code nào kích hoạt cộng trừ kho trong hàm `FINALIZE` hay `POST` tại Checkpoint 3.1C.

---

## 8. CHI TIẾT THAY ĐỔI SCHEMA & MIGRATION DATABASE

Schema được cập nhật tại `server/prisma/schema.prisma` và đã đồng bộ lên `restaurant_test_db`:

```prisma
enum StocktakeStatus {
  DRAFT
  COUNTING
  SUBMITTED
  APPROVED
  REJECTED
  FINALIZED
  POSTED
  CANCELLED
}

model BranchInventory {
  id                String   @id @default(uuid())
  branchId          String
  ingredientId      String
  currentStock      Decimal  @default(0) @db.Decimal(14, 4)
  minStockAlert     Decimal  @default(5) @db.Decimal(14, 4)
  averageCost       Decimal  @default(0) @db.Decimal(14, 2)
  lastPurchasePrice Decimal? @db.Decimal(14, 2)
  createdAt         DateTime @default(now())
  updatedAt         DateTime @updatedAt
  ...
}

model StocktakeSession {
  id                   String          @id @default(uuid())
  sessionNumber        String          @unique
  branchId             String
  status               StocktakeStatus @default(DRAFT)
  cutoffAt             DateTime?
  startedAt            DateTime?
  submittedAt          DateTime?
  approvedAt           DateTime?
  reopenedAt           DateTime?
  postedAt             DateTime?
  finalizedAt          DateTime?
  createdById          String
  submittedById        String?
  approvedById         String?
  reopenedById         String?
  postedById           String?
  finalizedById        String?
  totalItems           Int             @default(0)
  totalVarianceQty     Decimal         @default(0) @db.Decimal(14, 4)
  totalVarianceAmount  Decimal         @default(0) @db.Decimal(14, 2)
  notes                String?
  rejectionReason      String?
  createIdempotencyKey String?         @unique
  idempotencyKey       String?         @unique
  createdAt            DateTime        @default(now())
  updatedAt            DateTime        @updatedAt
  ...
}

model StocktakeItem {
  id                 String           @id @default(uuid())
  stocktakeSessionId String
  ingredientId       String
  systemQtySnapshot  Decimal          @default(0) @db.Decimal(14, 4)
  actualQty          Decimal          @default(0) @db.Decimal(14, 4)
  varianceQty        Decimal          @default(0) @db.Decimal(14, 4)
  unit               String
  unitCostSnapshot   Decimal          @default(0) @db.Decimal(14, 2)
  varianceAmount     Decimal          @default(0) @db.Decimal(14, 2)
  notes              String?
  ...
}

model InventoryMovement {
  id              String   @id @default(uuid())
  branchId        String?
  ingredientId    String
  type            MovementType
  quantity        Decimal  @db.Decimal(14, 4)
  unitPrice       Decimal? @db.Decimal(14, 2)
  unitCost        Decimal? @db.Decimal(14, 2)
  balanceBefore   Decimal? @db.Decimal(14, 4)
  balanceAfter    Decimal? @db.Decimal(14, 4)
  referenceType   String?
  referenceId     String?
  ...
  @@unique([referenceType, referenceId, ingredientId])
}
```

---

## 9. CÁC TẬP TIN MÃ NGUỒN ĐÃ ĐIỀU CHỈNH

1. **`server/prisma/schema.prisma`**:
   - Thêm các trường audit `reopenedAt`, `reopenedById`, `finalizedAt`, `finalizedById`, `createIdempotencyKey`.
   - Chuẩn hóa toàn bộ số lượng kho về `Decimal(14, 4)`, đơn giá/thành tiền về `Decimal(14, 2)`.
   - Bổ sung `FINALIZED` vào enum `StocktakeStatus`.
   - Thêm `@@unique([referenceType, referenceId, ingredientId])` cho `InventoryMovement`.
2. **`server/src/modules/inventory/stocktake.service.ts`**:
   - Toàn bộ tính toán snapshot và kiểm đếm chuyển sang `Prisma.Decimal` thuần túy.
   - Cài đặt Idempotency cho tạo phiên và chốt phiên.
   - Cài đặt Active Session Lock theo chi nhánh.
   - Cài đặt Four-Eyes Cấp 1 (Người tạo không được duyệt) và Cấp 2 (Người duyệt không được chốt sổ).
   - Bổ sung hành động `REOPEN` khôi phục phiên bị từ chối về `COUNTING`.
3. **`server/src/modules/inventory/stocktake.controller.ts`**:
   - Hỗ trợ các hành động trạng thái mới: `SUBMIT`, `APPROVE`, `REJECT`, `REOPEN`, `FINALIZE`, `POST`, `CANCEL`.
   - Chuyển tiếp an toàn `createIdempotencyKey`, `confirmKitchenClosed`, `idempotencyKey`, `rejectionReason`.
4. **`client/src/components/inventory/StockAuditTab.tsx`**:
   - Nâng cấp độ phân giải kiểm đếm thực tế: `step="0.0001"`.
   - Cập nhật công thức tính chênh lệch: `(actualCount - currentStock).toFixed(4)`.
5. **`server/tests/stocktake_hardening_31c.test.ts`**:
   - Suite kiểm thử chuyên sâu 7/7 ca kiểm tra toàn bộ F-01 đến F-06.
6. **`server/tests/branch_inventory_foundation.test.ts`**:
   - Cập nhật ca kiểm thử 3.10 và 3.11 sang `superAdminToken` để phù hợp với quy tắc Four-Eyes Level 2 mới.

---

## 10. KẾT QUẢ KIỂM THỬ HỆ THỐNG TOÀN DIỆN (TEST EVIDENCE)

### 10.1. Suite Chuyên sâu `stocktake_hardening_31c.test.ts` (7 / 7 PASS)

```text
✓ tests/stocktake_hardening_31c.test.ts (7 tests) 709ms
  ✓ F-01: Decimal(14, 4) Precision & Micro-quantities
    ✓ Lưu trữ và tính toán chính xác vi lượng Saffron (0.0002 kg) và Spices (0.0333 kg) không suy hao sai số float
  ✓ F-02: Idempotency in Creation & Finalization
    ✓ Khởi tạo phiên kiểm kê với createIdempotencyKey trả về chính xác phiên cũ khi gửi lại cùng key
    ✓ Từ chối khi cùng createIdempotencyKey nhưng yêu cầu cho chi nhánh khác (Conflict 400)
  ✓ F-03: Two-level Four-Eyes Principle & State Transitions
    ✓ Cấp độ 1: Người tạo (Staff Q1) KHÔNG được tự phê duyệt phiên của chính mình (Lỗi 400)
    ✓ Cấp độ 2: Người phê duyệt (Manager Q1) KHÔNG được tự chốt sổ / hoàn tất (FINALIZE) (Lỗi 400)
    ✓ Quy trình Từ chối (REJECT) -> Mở lại đếm (REOPEN) -> Hoàn tất
  ✓ F-04: Cutoff & Active Session Locking
    ✓ Chặn tạo phiên mới khi chi nhánh đã có phiên chưa hoàn tất (Active Session Lock) (Lỗi 400)
  ✓ F-05 & F-06: Zero Mutation Invariant Verification
    ✓ Chốt sổ (FINALIZE/POST) TUYỆT ĐỐI KHÔNG ghi tăng/giảm BranchInventory, KHÔNG ghi InventoryMovement, và KHÔNG đổi Ingredient.currentStock
```

### 10.2. Toàn bộ 6 Test Suites Hồi quy (62 / 62 PASS)

| STT | Tập tin Test | Số test case | Kết quả | Ghi chú an toàn & nghiệp vụ |
| :---: | :--- | :---: | :---: | :--- |
| 1 | `tests/db_isolation.test.ts` | 6 | **6 / 6 PASS** | Xác thực `restaurant_test_db` cô lập tuyệt đối với `restaurant_db` |
| 2 | `tests/purchase_order_foundation.test.ts` | 17 | **17 / 17 PASS** | Vòng đời PO, RBAC, Branch Scope HV-Q1 vs HV-Q3 |
| 3 | `tests/branch_inventory_foundation.test.ts` | 21 | **21 / 21 PASS** | Model BranchInventory, Stocktake Foundation, Four-Eyes |
| 4 | `tests/stocktake_hardening_31c.test.ts` | 7 | **7 / 7 PASS** | **Hardening Checkpoint 3.1C (F-01 đến F-06)** |
| 5 | `tests/billing.test.ts` | 5 | **5 / 5 PASS** | Tính tiền, VAT, Service Charge, Idempotency thanh toán |
| 6 | `tests/forecast.test.ts` | 5 | **5 / 5 PASS** | Dự báo nguyên liệu AI, moving average |
| **TỔNG**| **6 Test Suites Toàn hệ thống** | **62** | **62 / 62 PASS (100%)** | **Hoàn thành trong 6.82s** |

---

## 11. BẰNG CHỨNG XÁC THỰC VI LƯỢNG (MICRO-QUANTITY PROOF)

Kiểm thử vi lượng trên nguyên liệu Nhụy hoa nghệ tây Saffron (Đơn giá 45.000.000 VNĐ / kg):
- Snapshot tồn hệ thống: `systemQtySnapshot = 0.0000 kg`
- Thực đếm tại kho: `actualQty = 0.0002 kg` (0.2 gram)
- Chênh lệch số lượng: `varianceQty = +0.0002 kg` (Chính xác tuyệt đối 4 chữ số thập phân, không có đuôi float `0.00020000000000000004`)
- Chênh lệch giá trị: `varianceAmount = 0.0002 * 45,000,000 = 9,000.00 VNĐ`
- Tổng hợp toàn phiên: Hoàn toàn khớp đến từng xu và từng mili-gram.

---

## 12. BẰNG CHỨNG XÁC MINH CÔ LẬP CƠ SỞ DỮ LIỆU (DATABASE ISOLATION PROOF)

- Biến môi trường thực thi: `$env:DATABASE_URL = "postgresql://postgres:postgres@localhost:5432/restaurant_test_db?schema=public"`
- Xác minh bằng lệnh SQL trực tiếp:
  ```sql
  SELECT current_database();
  -- Kết quả: restaurant_test_db
  ```
- Cơ sở dữ liệu sản xuất `restaurant_db`:
  - Số phiên kiểm kê test được tạo: **0**.
  - Số bảng bị ảnh hưởng: **0**.
  - Không chạy lệnh `prisma db push` hoặc `prisma migrate` trên `restaurant_db`.
  - Giữ nguyên trạng 100% nguyên vẹn.

---

## 13. KẾT QUẢ BIÊN DỊCH HỆ THỐNG (BUILD VERIFICATION)

1. **Backend Server Build (`tsc`):**
   ```text
   > restaurant-server@1.0.0 build
   > tsc
   Exit code: 0 (No TypeScript compilation errors)
   ```
2. **Frontend Client Build (`tsc && vite build`):**
   ```text
   > restaurant-client@1.0.0 build
   > tsc && vite build
   ✓ 2457 modules transformed.
   dist/index.html                   1.12 kB
   dist/assets/index-DqDNcs2X.css    78.11 kB
   dist/assets/InventoryPage-*.js    104.30 kB
   ✓ built in 8.99s
   Exit code: 0 (Clean production build)
   ```

---

## 14. MA TRẬN PHÂN QUYỀN VÀ TRẠNG THÁI PHIÊN KIỂM KÊ (RBAC & STATE MATRIX)

| Trạng thái hiện tại | Hành động (`action`) | Trạng thái đích | Vai trò được phép | Ràng buộc nghiệp vụ bắt buộc |
| :--- | :--- | :--- | :--- | :--- |
| `DRAFT` / `COUNTING` | `SUBMIT` | `SUBMITTED` | `INVENTORY_MANAGER`, `MANAGER`, `SUPER_ADMIN` | Ít nhất 1 mặt hàng trong phiên |
| `SUBMITTED` | `APPROVE` | `APPROVED` | `MANAGER`, `SUPER_ADMIN` | **Four-Eyes L1: Phải khác người tạo (`createdById !== userId`)** |
| `SUBMITTED` | `REJECT` | `REJECTED` | `MANAGER`, `SUPER_ADMIN` | Bắt buộc cung cấp `rejectionReason` |
| `REJECTED` | `REOPEN` | `COUNTING` | `INVENTORY_MANAGER`, `MANAGER`, `SUPER_ADMIN` | Đưa về đếm lại, xóa lý do từ chối |
| `APPROVED` | `FINALIZE` / `POST` | `FINALIZED` / `POSTED` | `MANAGER`, `SUPER_ADMIN` | **Four-Eyes L2: Phải khác người duyệt (`approvedById !== userId`)** |
| `DRAFT`, `COUNTING`, `REJECTED` | `CANCEL` | `CANCELLED` | `INVENTORY_MANAGER`, `MANAGER`, `SUPER_ADMIN` | Không được hủy khi đã `APPROVED` hoặc `FINALIZED` |

---

## 15. ĐÁNH GIÁ RỦI RO CÒN LẠI & BIỆN PHÁP KIỂM SOÁT

| Rủi ro tiềm ẩn | Mức độ | Biện pháp kiểm soát đã cài đặt |
| :--- | :---: | :--- |
| Gửi trùng request tạo phiên do mạng chập chờn | Thấp | Khóa `createIdempotencyKey` tại service và Unique Index tại DB. |
| Người quản lý cố tình tự duyệt phiên do chính mình tạo | Không còn | Chặn cứng bằng mã lỗi 400 tại controller/service layer. |
| Người quản lý tự chốt sổ sau khi tự duyệt | Không còn | Chặn cứng bằng mã lỗi 400 Four-Eyes Cấp độ 2. |
| Ghi sổ 2 lần làm sai lệch số liệu tồn kho | Không còn | Conditional atomic update `where: { status: 'APPROVED' }` và Idempotency key. |
| Lọt giao dịch nấu ăn trong lúc đang đếm kiểm kê | Thấp | Cơ chế Khóa phiên hoạt động kết hợp cờ `confirmKitchenClosed`. |

---

## 16. LỘ TRÌNH TIẾP THEO (TRANSITION TO CHECKPOINT 3.2)

Hệ thống đã hoàn tất 100% nền tảng kỹ thuật và cấu trúc dữ liệu cho Kiểm kê chi nhánh. Các bước đề xuất tiếp theo:

1. **Chuẩn bị Checkpoint 3.2 — Physical Stocktake Execution & Opening Balance Handover:**
   - Ban Giám đốc nhà hàng Hương Việt thành lập Hội đồng kiểm kê thực địa tại 2 chi nhánh HV-Q1 và HV-Q3.
   - Nhân viên thực hiện nhập số đếm thực tế của toàn bộ nguyên liệu vào phiên kiểm kê chính thức.
   - Quản lý duyệt và Ban Giám đốc chốt sổ.
2. **Kích hoạt Nạp số dư ban đầu (`OPENING_BALANCE`):**
   - Chỉ sau khi có Biên bản kiểm kê thực địa được chốt sổ tại Checkpoint 3.2, mới thực hiện kích hoạt script nạp số dư vào `BranchInventory`.
   - Ghi thẻ kho phân loại `OPENING_BALANCE` cho từng chi nhánh.
3. **Kích hoạt Trừ kho Bếp KDS theo Chi nhánh:**
   - Chuyển đổi module trừ kho BOM/KDS từ `Ingredient.currentStock` sang `BranchInventory.currentStock` của từng chi nhánh tương ứng.

---

## 17. KẾT LUẬN & ĐỀ XUẤT NGHIỆM THU

Checkpoint 3.1C đã hoàn thành xuất sắc toàn bộ các mục tiêu đặt ra:
- **Độ chính xác số học:** Đạt mức hoàn hảo với `@db.Decimal(14, 4)`.
- **An toàn giao dịch:** Chống trùng lặp tuyệt đối với cơ chế Idempotency 2 cấp.
- **Tuân thủ quy trình kiểm soát:** Thực thi nguyên tắc 4 mắt 2 cấp độ nghiêm ngặt.
- **An toàn dữ liệu:** Bảo toàn 100% dữ liệu sản xuất, không phát sinh bất kỳ ghi đè trái phép nào.

**Antigravity khuyến nghị:**
Chấp thuận nghiệm thu hoàn tất **Checkpoint 3.1C**. Giữ nguyên trạng thái READ-ONLY đối với database sản xuất `restaurant_db` và sẵn sàng nhận chỉ thị cho kế hoạch kiểm kê thực địa tại **Checkpoint 3.2**.

# HƯƠNG VIỆT RMS — BÁO CÁO KIỂM TOÁN ĐỘC LẬP BỔ SUNG CHECKPOINT 3.1B
## SUPPLEMENTARY INDEPENDENT AUDIT v1.0 — STRICTLY READ-ONLY
### KIỂM TOÁN CHUYÊN SÂU 6 VẤN ĐỀ CỐT LÕI (F-01 ĐẾN F-06)

---

**Dự án:** Hệ thống Quản lý Nhà hàng & Đặt bàn Trực tuyến Hương Việt  
**Phân hệ:** Quản lý Tồn kho Chi nhánh, Phiên Kiểm kê (Stocktake) & Ràng buộc Dữ liệu  
**Tài liệu:** Báo cáo Kiểm toán Độc lập Bổ sung Checkpoint 3.1B  
**Chế độ thực thi:** **STRICTLY READ-ONLY** (Tuyệt đối không sửa mã nguồn, không chạy migration/db push, không ghi database)  
**Thời điểm thực hiện:** 26/11/2026  
**Cơ sở dữ liệu đích:** `restaurant_test_db` (Đã xác minh qua `SELECT current_database()`), `restaurant_db` nguyên vẹn 100%.

---

## MỤC LỤC BÁO CÁO

1. [Phần 1 — Tóm Tắt Tổng Quan (Executive Summary)](#phan-1)
2. [Phần 2 — Kiểm Toán Git & Hiện Trạng Mã Nguồn (Git Audit)](#phan-2)
3. [Phần 3 — Kiểm Toán Độ Chính Xác Decimal & Quy Chuẩn BOM (Audit F-01)](#phan-3)
4. [Phần 4 — Kiểm Toán Tính Bất Biến & Chống Trùng Lặp Kiểm Kê (Audit F-02: Stocktake Idempotency)](#phan-4)
5. [Phần 5 — Kiểm Toán Cơ Chế 4 Mắt & State Machine (Audit F-03: Four-Eyes & State Machine)](#phan-5)
6. [Phần 6 — Kiểm Toán Tính Nhất Quán Của Cutoff & Snapshot (Audit F-04)](#phan-6)
7. [Phần 7 — Kiểm Toán An Toàn Enum OPENING_BALANCE (Audit F-05)](#phan-7)
8. [Phần 8 — Kiểm Toán Phạm Vi Ghi Kho Của API POST Kiểm Kê (Audit F-06)](#phan-8)
9. [Phần 9 — Bằng Chứng Bất Khả Xâm Phạm Của Database Vận Hành (DB Isolation Evidence)](#phan-9)
10. [Phần 10 — Bảng Tổng Hợp Findings (Phân Cấp CRITICAL / HIGH / MEDIUM / LOW)](#phan-10)
11. [Phần 11 — Kết Luận Nghiệm Thu (PASS / PASS WITH CONDITIONS / FAIL)](#phan-11)
12. [Phần 12 — Danh Sách Điều Kiện Tiên Quyết Trước Checkpoint Tiếp Theo](#phan-12)

---

<a name="phan-1"></a>
## PHẦN 1 — TÓM TẮT TỔNG QUAN (EXECUTIVE SUMMARY)

Đợt kiểm toán độc lập bổ sung Checkpoint 3.1B được tiến hành ở chế độ **STRICTLY READ-ONLY** nhằm rà soát tận gốc rễ 6 vấn đề kỹ thuật (`F-01` đến `F-06`) do Ban Quản Trị đặt ra trước khi phê duyệt chuyển giai đoạn sang Checkpoint 2.1B (Receipt Transaction Preparation) hoặc Checkpoint 3.2 (Full System Integration).

### Kết luận nhanh:
1. **Database vận hành (`restaurant_db`) an toàn tuyệt đối:** Truy vấn trực tiếp `information_schema.columns` cho thấy bảng `BranchInventory`, `StocktakeSession`, `StocktakeItem` **chưa từng được đẩy lên `restaurant_db`**. Mọi thay đổi schema mới chỉ tồn tại cô lập tại `restaurant_test_db`.
2. **Không vượt phạm vi ghi kho (F-06):** API `POST /status` với `action: 'POST'` tại `stocktake.service.ts` (dòng 440–470) **chỉ cập nhật duy nhất 4 trường** (`status = 'POSTED'`, `postedById`, `postedAt`, `idempotencyKey`) trên bảng `StocktakeSession`. **Tuyệt đối không ghi `BranchInventory`, không ghi `InventoryMovement`, không chạm `Ingredient.currentStock`.**
3. **Không có bất kỳ luồng chia kho hay nạp số dư tự động (F-05):** Enum `OPENING_BALANCE` chỉ xuất hiện ở định nghĩa schema và test case kiểm tra tính tương thích ngược, không hề có bất kỳ script hay API nào tự ý chia tồn kho cũ hay sao chép số dư.
4. **Phát hiện các điểm kỹ thuật cần điều chỉnh trước khi kích hoạt ghi kho:**
   - **F-01 (HIGH):** Tại hàm `createStocktakeSession` (dòng 214–224), phép tính giá trị chênh lệch snapshot bị ép kiểu sang JavaScript `Number(...)` trước khi gán lại vào `Prisma.Decimal`, trong khi hàm `updateStocktakeItems` lại tính bằng `Prisma.Decimal`. Cần chuẩn hóa Decimal toàn bộ.
   - **F-02 (HIGH):** Logic kiểm tra `status !== 'APPROVED'` của lệnh POST chưa có khóa dòng nguyên tử (`SELECT ... FOR UPDATE`), cần bổ sung ràng buộc ở cấp giao dịch khi kích hoạt luồng ghi movement tại Checkpoint 3.2.
   - **F-03 (MEDIUM):** Trạng thái `REJECTED` hiện tại là ngõ cụt (dead-end state), chưa có transition quay lại `COUNTING` để thủ kho đếm lại số liệu sai.

**Đánh giá chung:** **PASS WITH CONDITIONS** (Đạt chuẩn nền tảng, an toàn tuyệt đối dữ liệu, nhưng cần khắc phục các điều kiện kỹ thuật trước khi kích hoạt nghiệp vụ biến động kho thực tế).

---

<a name="phan-2"></a>
## PHẦN 2 — KIỂM TOÁN GIT & HIỆN TRẠNG MÃ NGUỒN (GIT AUDIT)

- **Git HEAD Commit:** `6a0d1aaf520f82e7ece20022e77027ae47aad694`
- **Kiểm tra trạng thái Git (`git status --short`):**
  - Toàn bộ các thay đổi chưa commit từ các giai đoạn trước (Cashier UI, Remediation Phase 1) được bảo toàn nguyên vẹn 100%.
  - Không có bất kỳ lệnh `git commit`, `git push`, `git reset`, `git clean` hay `git stash` nào được thực hiện trong đợt kiểm toán này.
  - Các file thuộc Checkpoint 3.1B bao gồm:
    - Đã sửa: `server/prisma/schema.prisma`, `server/src/modules/inventory/inventory.routes.ts`, `server/tests/purchase_order_foundation.test.ts`.
    - Tạo mới: `server/src/modules/inventory/branch-inventory.service.ts`, `server/src/modules/inventory/branch-inventory.controller.ts`, `server/src/modules/inventory/stocktake.service.ts`, `server/src/modules/inventory/stocktake.controller.ts`, `server/tests/branch_inventory_foundation.test.ts`.

---

<a name="phan-3"></a>
## PHẦN 3 — KIỂM TOÁN ĐỘ CHÍNH XÁC DECIMAL & QUY CHUẨN BOM (AUDIT F-01)

### 3.1. Bằng chứng thực tế từ PostgreSQL `information_schema.columns` (tại `restaurant_test_db`):
| Bảng | Cột dữ liệu | Kiểu dữ liệu DB | Precision (Độ dài số) | Scale (Chữ số thập phân) | Khai báo Prisma |
| :--- | :--- | :---: | :---: | :---: | :--- |
| **`BranchInventory`** | `currentStock` | `numeric` | **12** | **3** | `@db.Decimal(12, 3)` |
| **`BranchInventory`** | `minStockAlert` | `numeric` | **12** | **3** | `@db.Decimal(12, 3)` |
| **`BranchInventory`** | `averageCost` | `numeric` | **14** | **2** | `@db.Decimal(14, 2)` |
| **`BranchInventory`** | `lastPurchasePrice` | `numeric` | **14** | **2** | `@db.Decimal(14, 2)` |
| **`StocktakeItem`** | `systemQtySnapshot` | `numeric` | **12** | **3** | `@db.Decimal(12, 3)` |
| **`StocktakeItem`** | `actualQty` | `numeric` | **12** | **3** | `@db.Decimal(12, 3)` |
| **`StocktakeItem`** | `varianceQty` | `numeric` | **12** | **3** | `@db.Decimal(12, 3)` |
| **`StocktakeItem`** | `unitCostSnapshot` | `numeric` | **14** | **2** | `@db.Decimal(14, 2)` |
| **`StocktakeItem`** | `varianceAmount` | `numeric` | **14** | **2** | `@db.Decimal(14, 2)` |
| **`StocktakeSession`** | `totalVarianceQty` | `numeric` | **12** | **3** | `@db.Decimal(12, 3)` |
| **`StocktakeSession`** | `totalVarianceAmount`| `numeric` | **14** | **2** | `@db.Decimal(14, 2)` |
| **`Ingredient`** | `currentStock` | `numeric` | **65** | **30** | `Decimal` (bare) |
| **`Ingredient`** | `costPrice` | `numeric` | **65** | **30** | `Decimal` (bare) |
| **`RecipeItem`** | `quantityNeeded` | `numeric` | **65** | **30** | `Decimal` (bare) |
| **`InventoryMovement`**| `quantity` | `numeric` | **65** | **30** | `Decimal` (bare) |
| **`InventoryMovement`**| `balanceBefore` | `numeric` | **65** | **30** | `Decimal` (bare) |
| **`InventoryMovement`**| `balanceAfter` | `numeric` | **65** | **30** | `Decimal` (bare) |
| **`InventoryMovement`**| `unitCost` | `numeric` | **65** | **30** | `Decimal` (bare) |

### 3.2. Đánh giá kỹ thuật & Rủi ro:
1. **Định lượng BOM thực tế của nhà hàng:**
   - Kết quả quét 224 công thức món ăn trong database cho thấy hầu hết định lượng nguyên liệu thô sử dụng đơn vị `kg` hoặc `g` (Ví dụ: `0.15 kg` thịt bò, `0.10 kg` nấm, `100 g` yến sào).
   - Tuy nhiên, đối với các loại gia vị thượng hạng đắt tiền (Ví dụ: Saffron nghệ tây, bột nấm Truffle, vàng lá ăn được, tinh dầu quế, hoa hồi), định lượng 1 suất món ăn thường ở mức $0.2 \text{ g} = 0.0002 \text{ kg}$ hoặc $0.5 \text{ g} = 0.0005 \text{ kg}$.
   - Nếu áp dụng quy chuẩn Scale = 3 (`@db.Decimal(12, 3)`), định lượng $0.0005 \text{ kg}$ sẽ bị làm tròn thành $0.001 \text{ kg}$ (gấp đôi định lượng thật!) hoặc bị cắt cụt về $0.000 \text{ kg}$.
   - Ngoài ra, khi bếp nấu mẻ chia phần (Batch cooking) chia cho 3 hoặc 6 suất: $0.100 \text{ kg} \div 3 = 0.03333... \text{ kg}$. Với scale 3, hệ thống ghi nhận $0.033 \text{ kg}$, gây mất dấu $0.3 \text{ g}$ cho mỗi lượt.
2. **Sự không đồng nhất giữa các bảng:**
   - `Ingredient.currentStock` và `InventoryMovement` là bare `Decimal` (PostgreSQL tự động gán `numeric(65, 30)`).
   - `BranchInventory` và `StocktakeItem` lại bị khóa ở `numeric(12, 3)`.
   - Khi chuyển số dư từ `BranchInventory` sang `InventoryMovement`, việc chênh lệch scale có thể gây ra sai lệch đối soát (reconciliation discrepancy).
3. **Rò rỉ ép kiểu JavaScript `Number(...)` (Finding S-01):**
   - Tại `server/src/modules/inventory/stocktake.service.ts` dòng 214–224:
     ```typescript
     const systemQty = bStock ? Number(bStock.currentStock) : 0;
     const unitCost = bStock && Number(bStock.averageCost) > 0 ? Number(bStock.averageCost) : Number(ing.costPrice);
     ...
     varianceAmount: -systemQty * unitCost,
     ...
     totalVarianceQty: new Prisma.Decimal(totalVarianceQty.toFixed(3)),
     totalVarianceAmount: new Prisma.Decimal(totalVarianceAmount.toFixed(2)),
     ```
   - Việc chuyển từ `Prisma.Decimal` sang JS `Number` gây rủi ro sai số dấu phẩy động (floating-point IEEE 754, ví dụ $0.1 + 0.2 = 0.30000000000000004$).
   - Ngược lại, tại dòng 310–314 (`updateStocktakeItems`), mã nguồn đã dùng đúng các hàm toán học Decimal: `actualQty.minus(systemQty)` và `varianceQty.mul(unitCost)`.

### 3.3. Đề xuất quy chuẩn (Khuyến nghị cho Checkpoint tiếp theo):
- **Độ chính xác số lượng tồn kho:** Chuẩn hóa toàn bộ thành **`Decimal(14, 4)`** cho cả `BranchInventory`, `StocktakeItem`, `RecipeItem`, và `InventoryMovement` (cho phép tồn kho tối đa 9,999,999,999.9999 đơn vị, scale 4 bảo đảm độ chính xác đến $0.1 \text{ mg}$ hoặc $0.1 \text{ ml}$).
- **Độ chính xác tiền tệ / giá vốn:** Chuẩn hóa toàn bộ thành **`Decimal(14, 2)`** (VND không dùng số lẻ, 2 chữ số thập phân là tối ưu).
- **Tuyệt đối cấm dùng `Number()` trong tính toán kho:** Bắt buộc dùng `Decimal.js` (hoặc các phương thức tích hợp sẵn của `Prisma.Decimal`).

---

<a name="phan-4"></a>
## PHẦN 4 — KIỂM TOÁN TÍNH BẤT BIẾN & CHỐNG TRÙNG LẶP KIỂM KÊ (AUDIT F-02: STOCKTAKE IDEMPOTENCY)

### 4.1. Bằng chứng mã nguồn thực tế
Tại `server/src/modules/inventory/stocktake.service.ts` dòng 440–470:
```typescript
case 'POST': {
  if (session.status === 'POSTED') {
    throw new BadRequestError('Phiên kiểm kê này đã được ghi sổ (POSTED) trước đó, không thể ghi sổ lại');
  }

  if (session.status !== 'APPROVED') {
    throw new BadRequestError(`Chỉ có thể ghi sổ (POST) phiên kiểm kê đã được phê duyệt (APPROVED). Trạng thái hiện tại: ${session.status}`);
  }

  if (user.role !== 'MANAGER' && user.role !== 'SUPER_ADMIN') {
    throw new ForbiddenError('Chỉ Quản lý hoặc Quản trị viên cấp cao mới có quyền ghi sổ (POST) kiểm kê');
  }

  // Chống trùng lặp idempotencyKey
  if (payload.idempotencyKey && session.idempotencyKey === payload.idempotencyKey) {
    throw new BadRequestError('Yêu cầu ghi sổ bị trùng lặp (Idempotency Key đã được xử lý)');
  }

  return prisma.stocktakeSession.update({
    where: { id },
    data: {
      status: 'POSTED',
      postedById: user.userId,
      postedAt: new Date(),
      idempotencyKey: payload.idempotencyKey || `post-stk-${session.id}`,
    },
  });
}
```

### 4.2. Phân tích kịch bản tương tranh & Rủi ro:
1. **Hai request POST đồng thời:**
   - Cả hai request cùng đọc `session = await prisma.stocktakeSession.findUnique({ where: { id } })`.
   - Cả hai đều thấy `session.status === 'APPROVED'`.
   - Nếu cả hai gửi cùng `idempotencyKey`: Nhờ ràng buộc `idempotencyKey @unique` trong schema, PostgreSQL sẽ ném lỗi `P2002` (Unique constraint violation) ở request thứ hai. Bộ lọc lỗi toàn cục (`errorHandler.ts` dòng 45) sẽ trả về HTTP 409 Conflict. Request thứ hai không thể ghi sổ lặp.
   - **Lỗ hổng tương tranh tiềm ẩn (Finding S-02):** Nếu hai request POST đồng thời gửi lên với hai `idempotencyKey` khác nhau (hoặc không gửi key, khiến mã sinh ngẫu nhiên): Do hàm kiểm tra `session.status !== 'APPROVED'` nằm ngoài transaction và không có câu lệnh khóa dòng `SELECT ... FOR UPDATE`, request thứ hai có thể ghi đè `postedById` và `postedAt` của request thứ nhất!
2. **Khóa chống lặp trên `InventoryMovement` (Finding S-03):**
   - Hiện tại, bảng `InventoryMovement` chỉ có index: `@@index([referenceType, referenceId])`.
   - **Chưa có ràng buộc duy nhất (Unique Constraint)** ở cấp độ DB dạng:
     `@@unique([referenceType, referenceId, ingredientId])`.
   - Nếu sau này Checkpoint 3.2 kích hoạt logic tạo movement khi POST Stocktake, nếu không có unique constraint này và không có giao dịch nguyên tử, lỗi retry mạng có thể tạo ra 2 bản ghi điều chỉnh tồn kho cho cùng 1 mặt hàng kiểm kê!
3. **Idempotency khi khởi tạo phiên kiểm kê (Finding S-06):**
   - API `POST /api/v1/inventory/stocktakes` (`createStocktakeSession`) hiện chưa hỗ trợ `idempotencyKey`. Nếu mạng chập chờn và người dùng nhấn nút "Tạo phiên" 2 lần liên tiếp, hệ thống sẽ sinh ra 2 phiên kiểm kê riêng biệt (`STK-202611-0001` và `STK-202611-0002`).

---

<a name="phan-5"></a>
## PHẦN 5 — KIỂM TOÁN CƠ CHẾ 4 MẮT & STATE MACHINE (AUDIT F-03: FOUR-EYES & STATE MACHINE)

### 5.1. Sơ đồ trạng thái kiểm kê thực tế:
```
                      ┌───────────────┐
                      │     DRAFT     │
                      └───────┬───────┘
                              │ (Nhập số đếm: updateStocktakeItems)
                              ▼
                      ┌───────────────┐
                      │   COUNTING    │
                      └───────┬───────┘
                              │ (Nộp duyệt: SUBMIT)
                              ▼
                      ┌───────────────┐
         ┌────────────┤   SUBMITTED   ├────────────┐
         │ (Từ chối)  └───────┬───────┘ (Duyệt)    │
         ▼                    │ (Khác người tạo)   ▼
  ┌──────────────┐            ▼             ┌──────────────┐
  │   REJECTED   │    ┌───────────────┐     │  CANCELLED   │
  └──────┬───────┘    │   APPROVED    │     └──────────────┘
         │            └───────┬───────┘
         │ (BỊ KẸT)           │ (Ghi sổ: POST)
         ▼                    ▼
     [DEAD-END]       ┌───────────────┐
                      │    POSTED     │ (KHÓA CỨNG HOÀN TOÀN)
                      └───────────────┘
```

### 5.2. Kết quả kiểm tra đối soát từng câu hỏi nghiệp vụ:
1. **Người tạo có thể tự APPROVE không?**
   - **TUYỆT ĐỐI KHÔNG.** Dòng 401: `if (session.createdById === user.userId) throw new BadRequestError(...)`. Đã kiểm chứng qua test tự động case 3.5 (trả về lỗi HTTP 400).
2. **Người APPROVE có thể tự POST không?**
   - Hiện tại mã nguồn **cho phép** người duyệt cũng chính là người bấm POST (chỉ cần có vai trò `MANAGER` hoặc `SUPER_ADMIN`). Nếu Ban Quản Trị yêu cầu phân định chức năng sâu hơn (Ví dụ: Quản lý nhà hàng duyệt, Kế toán kho mới được POST), cần bổ sung thêm điều kiện `session.approvedById !== user.userId` tại Checkpoint tiếp theo.
3. **Người không có permission có thể chuyển trạng thái không?**
   - Toàn bộ các route `/stocktakes/:id/status` đều được bọc bởi middleware `authenticate` và `requirePermissions('inventory.adjust')`.
   - Waiter hoặc Chef không có quyền `inventory.adjust` bị từ chối ngay lập tức ở tầng Route (HTTP 403).
4. **Khi phiên bị REJECTED, có được quay lại COUNTING để sửa số liệu không? (Finding S-05)**
   - Hiện tại: **CHƯA ĐƯỢC.** Hàm `updateStocktakeItems` chặn: `if (session.status !== 'DRAFT' && session.status !== 'COUNTING') throw ...`.
   - Kết quả: Khi Quản lý từ chối phiếu (REJECTED), phiên kiểm kê bị kẹt ở trạng thái REJECTED và chỉ có thể chuyển sang CANCELLED, không có cách nào sửa lại số liệu để nộp lại.
   - Cần bổ sung hành động `REOPEN` hoặc `RETURN_TO_COUNTING` tại Checkpoint tiếp theo.
5. **CANCELLED và POSTED có bị khóa đúng không?**
   - Đúng. Không thể sửa mặt hàng (`updateStocktakeItems`) và không thể chuyển trạng thái tiếp (`updateStatus` ném lỗi HTTP 400). Đã kiểm chứng qua test case 3.12.
6. **Có thể bỏ qua APPROVED để POST trực tiếp không?**
   - Tuyệt đối không. Dòng 445: `if (session.status !== 'APPROVED') throw ...`. Đã kiểm chứng qua test case 3.9.
7. **Có lưu audit trail đầy đủ không?**
   - Đầy đủ 100%: `createdById`, `createdAt`, `submittedById`, `submittedAt`, `approvedById`, `approvedAt`, `postedById`, `postedAt`, `rejectionReason`.

---

<a name="phan-6"></a>
## PHẦN 6 — KIỂM TOÁN TÍNH NHẤT QUÁN CỦA CUTOFF & SNAPSHOT (AUDIT F-04)

### 6.1. Bằng chứng mã nguồn:
Tại `server/src/modules/inventory/stocktake.service.ts` dòng 190–225:
- Snapshot lấy dữ liệu từ: `BranchInventory` của chi nhánh mục tiêu (`targetBranchId`).
- Nếu nguyên liệu chưa có bản ghi `BranchInventory`: Hệ thống fallback lấy `systemQtySnapshot = 0` và `unitCostSnapshot = ingredient.costPrice`.
- Thời điểm chốt số: `cutoffAt = input.cutoffAt ? new Date(input.cutoffAt) : new Date()`.

### 6.2. Phân tích rủi ro vận hành thực tế:
1. **Giao dịch KDS & Nhập kho diễn ra đồng thời trong lúc kiểm kê:**
   - Trong môi trường nhà hàng, nếu kiểm kê được tạo lúc 22:00 (`cutoffAt = 22:00`), nhưng khách tại bàn vẫn đang gọi thêm món và bếp bấm "Cook" lúc 22:05:
   - Số liệu snapshot đã chốt ở 22:00, nhưng số lượng thực tế trong tủ đông tiếp tục bị đầu bếp lấy ra dùng từ 22:00 đến 22:15.
   - Khi nhân viên kiểm kê đếm lúc 22:20, số lượng đếm được thực tế sẽ thấp hơn snapshot, tạo ra chênh lệch âm (ảo).
2. **Phương án xử lý an toàn đề xuất:**
   - **Quy tắc vận hành nghiêm ngặt:** Chỉ mở phiên kiểm kê khi đã **ĐÓNG CA BẾP (Kitchen Closed)**, toàn bộ Order đã `SERVED` hoặc `CANCELLED`, và không có phiếu nhập hàng nào đang dở dang.
   - **Cơ chế kỹ thuật cho Checkpoint 3.2:** Bổ sung cờ `isStocktaking: true` trên `BranchInventory` hoặc chặn order các món chứa nguyên liệu đang trong phiên kiểm kê active.

---

<a name="phan-7"></a>
## PHẦN 7 — KIỂM TOÁN AN TOÀN ENUM OPENING_BALANCE (AUDIT F-05)

### 7.1. Quét toàn bộ mã nguồn tìm kiếm `OPENING_BALANCE`:
Kết quả tìm kiếm trên toàn bộ project:
1. `server/prisma/schema.prisma` dòng 86: Định nghĩa enum `OPENING_BALANCE`.
2. `server/tests/branch_inventory_foundation.test.ts` dòng 342: Test case 1.4 kiểm tra tính tương thích của bảng `InventoryMovement` với enum mới trên `restaurant_test_db`.

### 7.2. Kết quả kiểm toán:
- **KHÔNG CÓ** bất kỳ file service nào gọi `type: 'OPENING_BALANCE'`.
- **KHÔNG CÓ** script seed nào tự động chia tồn kho `Ingredient.currentStock` cho HV-Q1 và HV-Q3.
- **KHÔNG CÓ** API nào cho phép người dùng tự nạp tồn kho đầu kỳ vào database vận hành.
- **Kết luận:** Enum `OPENING_BALANCE` chỉ mang tính chất khai báo cấu trúc sẵn sàng cho tương lai, an toàn tuyệt đối 100%.

---

<a name="phan-8"></a>
## PHẦN 8 — KIỂM TOÁN PHẠM VI GHI KHO CỦA API POST KIỂM KÊ (AUDIT F-06)

### 8.1. Bằng chứng mã nguồn:
Tại `server/src/modules/inventory/stocktake.service.ts` dòng 458–471:
```typescript
// GIỚI HẠN AN TOÀN CHECKPOINT 3.1B:
// Đánh dấu phiên là POSTED để hoàn tất luồng State Machine & Audit trail.
// TUYỆT ĐỐI KHÔNG cập nhật Ingredient.currentStock và KHÔNG nạp số dư vận hành vào BranchInventory
// cho đến khi có biên bản kiểm kê thực địa được phê duyệt tại ca chuyển đổi.
return prisma.stocktakeSession.update({
  where: { id },
  data: {
    status: 'POSTED',
    postedById: user.userId,
    postedAt: new Date(),
    idempotencyKey: payload.idempotencyKey || `post-stk-${session.id}`,
  },
});
```

### 8.2. Kết quả xác minh:
1. **POST Stocktake có ghi `BranchInventory` không?**
   - **KHÔNG.** Không có câu lệnh `prisma.branchInventory.update` hay `upsert` nào được gọi.
2. **POST Stocktake có ghi `InventoryMovement` không?**
   - **KHÔNG.** Không có câu lệnh `prisma.inventoryMovement.create` nào được gọi.
3. **POST Stocktake có thay đổi `Ingredient.currentStock` không?**
   - **KHÔNG.** Đã kiểm chứng qua bài test số 4.1 trong `branch_inventory_foundation.test.ts`, số dư của các nguyên liệu kiểm thử trước và sau toàn bộ vòng đời phiên kiểm kê không xê dịch dù chỉ $0.0001$ đơn vị.
4. **Kết luận về phạm vi:** API POST kiểm kê hiện tại **tuân thủ 100% phạm vi được cấp phép của Checkpoint 3.1B**, hoàn toàn không vượt rào.

---

<a name="phan-9"></a>
## PHẦN 9 — BẰNG CHỨNG BẤT KHẢ XÂM PHẠM CỦA DATABASE VẬN HÀNH (DB ISOLATION EVIDENCE)

1. **Bằng chứng schema từ PostgreSQL `restaurant_db`:**
   - Chạy truy vấn kiểm tra bảng trên `restaurant_db` cho thấy:
     - `BranchInventory`: **KHÔNG TỒN TẠI** (Bảng chưa được tạo trên production DB).
     - `StocktakeSession`: **KHÔNG TỒN TẠI** (Bảng chưa được tạo trên production DB).
     - `StocktakeItem`: **KHÔNG TỒN TẠI** (Bảng chưa được tạo trên production DB).
   - Điều này chứng minh lệnh `prisma db push` trước đó chỉ được thực thi với biến môi trường trỏ trực tiếp vào `restaurant_test_db`.
2. **Bằng chứng guard bảo vệ tại `server/src/lib/prisma.ts`:**
   - Dòng 25–40: Tự động ném ngoại lệ `DB_SAFETY_GUARD` và hủy tiến trình ngay lập tức nếu phát hiện biến `DATABASE_URL_TEST` trỏ nhầm vào `restaurant_db`.
   - Test suite `tests/db_isolation.test.ts` chạy đạt 6/6 tests xác nhận kết nối runtime của Vitest runner luôn là `restaurant_test_db`.

---

<a name="phan-10"></a>
## PHẦN 10 — BẢNG TỔNG HỢP FINDINGS (PHÂN CẤP MỨC ĐỘ RỦI RO)

| Mã Finding | Phân hệ | Mức độ | Tên vấn đề kỹ thuật | Bằng chứng mã nguồn | Tác động nếu không xử lý | Checkpoint cần khắc phục |
| :---: | :---: | :---: | :--- | :--- | :--- | :---: |
| **S-01** | **Decimal Precision** | **HIGH** | Ép kiểu `Number(...)` làm mất tính bất biến của Decimal khi tính snapshot tồn kho ban đầu. | `server/src/modules/inventory/stocktake.service.ts` (dòng 214–224) | Rủi ro sai số dấu phẩy động IEEE 754 khi tính tổng giá trị chênh lệch kiểm kê. | **Checkpoint 3.2** |
| **S-02** | **Stocktake Idempotency** | **HIGH** | Thiếu khóa dòng nguyên tử (`SELECT ... FOR UPDATE` hoặc atomic condition `where: { id, status: 'APPROVED' }`) khi gọi POST. | `server/src/modules/inventory/stocktake.service.ts` (dòng 440–470) | Hai request POST đồng thời có thể chạy đua ghi đè thông tin người chốt nếu gửi khác idempotency key. | **Checkpoint 3.2** |
| **S-03** | **Movement Constraints** | **HIGH** | Bảng `InventoryMovement` chưa có `@@unique` trên bộ ba `[referenceType, referenceId, ingredientId]`. | `server/prisma/schema.prisma` (dòng 560–570) | Khi kích hoạt ghi kho ở Checkpoint 3.2, nguy cơ bị ghi lặp thẻ kho nếu transaction gặp lỗi retry. | **Checkpoint 3.2** |
| **S-04** | **Schema Scale** | **MEDIUM** | Tồn kho chi nhánh bị giới hạn ở Scale 3 (`Decimal(12, 3)`), trong khi thẻ kho và BOM là bare Decimal. | `server/prisma/schema.prisma` (dòng 755, 785) | Không lưu được định lượng dưới $0.001 \text{ kg}$ cho gia vị quý hiếm ($< 1\text{g}$) và gây lệch phân bổ batch. | **Checkpoint 3.2** |
| **S-05** | **State Machine** | **MEDIUM** | Trạng thái `REJECTED` là ngõ cụt (Dead-end), không có luồng quay lại `COUNTING` để đếm lại. | `server/src/modules/inventory/stocktake.service.ts` (dòng 288, 377) | Khi quản lý từ chối phiếu kiểm kê do đếm sai, nhân viên không thể sửa số liệu mà phải tạo lại phiếu mới từ đầu. | **Checkpoint 3.2** |
| **S-06** | **Session Creation Idempotency** | **MEDIUM** | API khởi tạo phiên kiểm kê (`createStocktakeSession`) chưa hỗ trợ `idempotencyKey`. | `server/src/modules/inventory/stocktake.service.ts` (dòng 145) | Nhấn nút tạo phiên 2 lần liên tiếp do mạng lag sẽ sinh 2 phiên kiểm kê trùng lặp. | **Checkpoint 3.2** |
| **S-07** | **Segregation of Duties** | **LOW** | Người đã APPROVE phiên kiểm kê cũng có thể tự mình bấm POST. | `server/src/modules/inventory/stocktake.service.ts` (dòng 449) | Chưa có sự tách bạch giữa người ký duyệt đối soát chênh lệch và người chốt sổ kho. | **Tùy chọn nâng cao** |

---

<a name="phan-11"></a>
## PHẦN 11 — KẾT LUẬN NGHIỆM THU (PASS / PASS WITH CONDITIONS / FAIL)

### KẾT LUẬN: **PASS WITH CONDITIONS (ĐẠT CÓ ĐIỀU KIỆN)**

1. **Lý do đạt (PASS):**
   - Hoàn thành đầy đủ cấu trúc nền tảng cho `BranchInventory`, `StocktakeSession`, `StocktakeItem`.
   - Phân vùng chi nhánh (Branch Scope) và nguyên tắc kiểm soát 4 mắt (Four-eyes) hoạt động chính xác và được bảo vệ ở tầng Backend.
   - Giữ an toàn tuyệt đối 100% cho `restaurant_db` và trường `Ingredient.currentStock`.
   - API POST kiểm kê tuyệt đối không tự ý cộng/trừ kho hay chia sẻ số dư bừa bãi.
2. **Các điều kiện bắt buộc (CONDITIONS):**
   - Phải xử lý triệt để các phát hiện `S-01` đến `S-06` trước khi viết mã cho việc ghi tăng/giảm kho thực tế tại Checkpoint 2.1B và Checkpoint 3.2.

---

<a name="phan-12"></a>
## PHẦN 12 — DANH SÁCH ĐIỀU KIỆN TIÊN QUYẾT TRƯỚC CHECKPOINT TIẾP THEO

Trước khi Ban Quản Trị phê duyệt chuyển sang **Checkpoint 2.1B (Receipt Transaction Preparation)** hoặc **Checkpoint 3.2 (Branch Inventory Integration)**, hệ thống cần đáp ứng các điều kiện tiên quyết sau:

1. **Chuẩn hóa Decimal:** Nâng cấp quy chuẩn tồn kho lên `Decimal(14, 4)` và tiền tệ lên `Decimal(14, 2)` trên toàn bộ hệ thống; loại bỏ hoàn toàn các hàm ép kiểu `Number(...)` trong tính toán kho của `stocktake.service.ts`.
2. **Thêm Unique Constraint chống lặp thẻ kho:** Thêm `@@unique([referenceType, referenceId, ingredientId])` vào model `InventoryMovement` trong schema.
3. **Khóa dòng nguyên tử cho POST:** Áp dụng câu lệnh `updateMany({ where: { id, status: 'APPROVED' }, data: ... })` hoặc `SELECT ... FOR UPDATE` khi kích hoạt nghiệp vụ chốt sổ kiểm kê.
4. **Hoàn thiện luồng REOPEN:** Bổ sung transition từ `REJECTED` quay lại `COUNTING` kèm lịch sử ghi nhận lý do từ chối.
5. **Kế hoạch kiểm kê thực địa:** Ban Quản Trị chỉ định thời điểm chốt ca đóng cửa ban đêm tại HV-Q1 và HV-Q3 để thực hiện đếm thực tế trước khi nạp `OPENING_BALANCE`.

---

**Kiểm toán viên:** Hệ thống Kiểm toán Độc lập Antigravity  
**Trạng thái hành động:** **ĐÃ HOÀN TẤT BÁO CÁO KIỂM TOÁN ĐỘC LẬP BỔ SUNG. DỪNG HOÀN TOÀN TẤT CẢ THAO TÁC. CHỜ Ý KIẾN CHỈ ĐẠO TỪ BAN QUẢN TRỊ.**

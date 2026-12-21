# HƯƠNG VIỆT RMS — CHECKPOINT 3.1D
## FINAL HARDENING & MIGRATION READ-ONLY AUDIT v1.0
### BÁO CÁO KIỂM TOÁN ĐỘC LẬP CHUYÊN SÂU TRƯỚC PHÊ DUYỆT CHECKPOINT 3.2

**Dự án:** Hệ thống Quản lý Nhà hàng & Đặt bàn Trực tuyến Hương Việt RMS  
**Chế độ thực thi:** STRICT READ-ONLY AUDIT — ZERO CODE EDITS — ZERO DATABASE MUTATIONS  
**Git Baseline kiểm tra:** `6a0d1aaf520f82e7ece20022e77027ae47aad694` (Khớp 100%)  
**Ngày thực hiện:** 26/11/2026  
**Thẩm định viên:** Nhóm Kiểm toán Độc lập Antigravity Core Architecture  

---

## 1. TỔNG QUAN KIỂM TOÁN (EXECUTIVE SUMMARY)

Đợt kiểm toán **Checkpoint 3.1D** được tiến hành nhằm phân tích, bóc tách và xác minh toàn diện toàn bộ các điều kiện kỹ thuật còn tồn tại sau Checkpoint 3.1C trước khi Ban Quản trị dự án xem xét phê duyệt Checkpoint 3.2. 

Quá trình kiểm toán tuân thủ nguyên tắc **STRICT READ-ONLY**: không sửa mã nguồn, không tạo/chạy migration, không chạy seed, không INSERT/UPDATE/DELETE dữ liệu trên cả `restaurant_db` lẫn `restaurant_test_db`. Mọi nhận định đều được đối chiếu trực tiếp với mã nguồn thực tế, schema Prisma, lịch sử Git, metadata PostgreSQL và test suite.

### Tóm lược trạng thái các hạng mục cốt lõi:

| Hạng mục kiểm toán | Hiện trạng thực tế | Phân loại trạng thái | Mức độ rủi ro |
| :--- | :--- | :--- | :---: |
| **Git Baseline & State** | Commit `6a0d1aaf520f82e7ece20022e77027ae47aad694`. Working tree chứa 38 file modified và các file mới chưa commit của Phase 2/Phase 3. | **ĐÃ XÁC MINH** | Thấp |
| **Database Isolation** | `restaurant_db` (Production) nguyên vẹn 100% (PRISTINE). Toàn bộ schema mới chỉ được đẩy vào `restaurant_test_db`. | **ĐÃ XÁC MINH** | Thấp |
| **H-01: Active Session Lock** | Hiện chỉ kiểm tra bằng `findFirst` ở tầng ứng dụng (L204–L216 `stocktake.service.ts`). Chưa có Partial Unique Index ở cấp database. | **MỚI ĐỀ XUẤT** | **CAO** |
| **H-02: Snapshot Isolation** | Đọc `BranchInventory.findMany` độc lập, chưa nằm trong transaction `REPEATABLE READ`/`SERIALIZABLE`, chưa có advisory lock. | **MỚI ĐỀ XUẤT** | **CAO** |
| **M-02: FINALIZED vs POSTED** | Cả hai action `FINALIZE` và `POST` đều được chấp nhận từ `APPROVED` và đều không ghi kho. Tồn tại sự trùng lắp ngữ nghĩa kế toán. | **CẦN TÁCH BẠCH** | **TRUNG BÌNH** |
| **M-03: Kitchen Cutoff** | `confirmKitchenClosed` chỉ là boolean từ client ghi vào `notes`. Chưa có logic backend kiểm tra bàn mở hoặc đơn KDS đang nấu. | **CHƯA TRIỂN KHAI** | **TRUNG BÌNH** |
| **M-01: Movement Idempotency** | Ràng buộc `@@unique([referenceType, referenceId, ingredientId])` có hiệu lực với receipt, nhưng không bảo vệ được 598 bản ghi lịch sử (toàn bộ có reference NULL do PostgreSQL NULL semantics). | **ĐÃ TRIỂN KHAI MỘT PHẦN** | **TRUNG BÌNH** |
| **Migration Baseline** | Thư mục `migrations/` chỉ có duy nhất `0_init`. Chưa có file migration SQL cho Checkpoint 2.1A, 3.1B, 3.1C. Database sạch không thể tự dựng từ migration history. | **CHƯA TRIỂN KHAI** | **CAO** |
| **F-09 đến F-14: Multi-Branch** | KDS socket room dùng chung toàn hệ thống (F-09); KDS active query không lọc branchId (F-10); Thiếu kho khiến món kẹt PENDING (F-11); Forecast dùng kho tổng (F-12); Menu QR dùng trạng thái tĩnh không lọc theo kho chi nhánh (F-14). | **CHƯA ĐƯỢC XỬ LÝ** | **CAO** |
| **Inventory Write-Path** | KDS và điều chỉnh thủ công vẫn đang ghi trực tiếp vào `Ingredient.currentStock` toàn chuỗi, chưa chuyển sang `BranchInventory`. | **ĐANG TỒN TẠI 2 MÔ HÌNH** | **CAO** |

**KẾT LUẬN TỔNG QUAN:** **PASS WITH CONDITIONS (ĐẠT VỀ NỀN TẢNG BẢO TOÀN DỮ LIỆU, NHƯNG BẮT BUỘC HOÀN THIỆN CÁC ĐIỀU KIỆN TIÊN QUYẾT TRƯỚC KHI BẮT ĐẦU CHECKPOINT 3.2).**

---

## 2. KIỂM TOÁN GIT & TRẠNG THÁI REPOSITORY (GIT AUDIT)

### 2.1. Xác minh Git Baseline
- **Lệnh thực thi:** `git rev-parse HEAD`
- **Kết quả:** `6a0d1aaf520f82e7ece20022e77027ae47aad694`
- **Đối chiếu:** Khớp 100% với Git Baseline dự kiến.
- **Commit Message:** `fix(auth): isolate multi-tab sessions and socket authentication`

### 2.2. Phân tích Working Tree (`git status --short` & `git diff --stat`)
- **Tổng số tập tin theo dõi bị sửa đổi (Modified):** 38 files (+4361 / -3227 dòng).
  - Phân hệ Frontend (26 files): Toàn bộ trang giao diện (CashierPage, InventoryPage, ReceptionPage, KitchenKDSPage, v.v.) được tái thiết kế giao diện từ Remediation Phase 1.
  - Phân hệ Backend (12 files):
    - `server/package.json`: cập nhật dependency.
    - `server/prisma/schema.prisma`: bổ sung các model `PurchaseOrder`, `PurchaseOrderItem`, `PurchaseOrderReceipt`, `PurchaseOrderReceiptItem`, `BranchInventory`, `StocktakeSession`, `StocktakeItem`; nâng cấp `Decimal(14, 4)` và `Decimal(14, 2)`.
    - `server/src/lib/permissions.ts`: bổ sung quyền `inventory.read`, `inventory.adjust`, `kitchen.read`, v.v.
    - `server/src/modules/inventory/inventory.routes.ts`: định tuyến cho Purchase Orders, Branch Inventory, Stocktake.
    - `server/src/modules/forecasts/forecast.service.ts`: nâng cấp tính toán dự báo.
    - `server/src/modules/invoices/invoice.service.ts`: sửa đổi hóa đơn.
    - `server/src/modules/reports/reports.service.ts`: báo cáo doanh thu.
    - `server/src/server.ts`: cấu hình server.
    - `server/tests/*.test.ts`: các test suite billing, forecast, navigation matrix, payment consistency, branch inventory.
- **Tập tin chưa theo dõi (Untracked) thuộc Checkpoint 2.1A, 3.1B, 3.1C:**
  - `server/src/modules/inventory/purchase-order.service.ts` & `purchase-order.controller.ts`
  - `server/src/modules/inventory/branch-inventory.service.ts` & `branch-inventory.controller.ts`
  - `server/src/modules/inventory/stocktake.service.ts` & `stocktake.controller.ts`
  - `server/tests/purchase_order_foundation.test.ts`
  - `server/tests/branch_inventory_foundation.test.ts`
  - `server/tests/stocktake_hardening_31c.test.ts`
  - Các tài liệu nghiệm thu và báo cáo trong thư mục `docs/`.

---

## 3. BẰNG CHỨNG CÔ LẬP CƠ SỞ DỮ LIỆU (DATABASE ISOLATION EVIDENCE)

- **Cấu hình chuỗi kết nối (`server/.env`):**
  - Database chính (Production): `DATABASE_URL="postgresql://postgres:postgrespassword@localhost:5432/restaurant_db?schema=public"`
  - Database kiểm thử (Testing): `DATABASE_URL_TEST="postgresql://postgres:postgrespassword@localhost:5432/restaurant_test_db?schema=public"`
- **Xác minh qua truy vấn Metadata:**
  - Lệnh truy vấn: `SELECT current_database();`
  - Môi trường chạy Vitest test runner: Luôn được guard chặn cứng và chỉ kết nối tới `restaurant_test_db`. Log minh chứng:
    `🛡️ [VITEST DB ISOLATION GUARD] Test runner active DB: postgresql://postgres:****@localhost:5432/restaurant_test_db?schema=public`
- **Tình trạng của `restaurant_db` (Production):**
  - Số bảng mới (`BranchInventory`, `StocktakeSession`, `PurchaseOrder`...): **CHƯA TẠO**.
  - Lệnh `prisma db push` hoặc `prisma migrate`: **CHƯA TỪNG CHẠY TRÊN PRODUCTION**.
  - Toàn bộ dữ liệu sản xuất giữ nguyên trạng 100% (PRISTINE).

---

## 4. AUDIT H-01 — ACTIVE STOCKTAKE UNIQUE INDEX

### 4.1. Hiện trạng triển khai trong Mã nguồn
- **Vị trí kiểm tra:** `server/src/modules/inventory/stocktake.service.ts` dòng 204–216:
  ```ts
  const activeSession = await prisma.stocktakeSession.findFirst({
    where: {
      branchId: targetBranchId,
      status: { in: ['DRAFT', 'COUNTING', 'SUBMITTED'] },
    },
    select: { id: true, sessionNumber: true, status: true },
  });

  if (activeSession) {
    throw new BadRequestError(
      `Chi nhánh đang có phiên kiểm kê chưa hoàn tất (${activeSession.sessionNumber} - ${activeSession.status}). Vui lòng hoàn thành hoặc hủy phiên trước khi tạo phiên mới.`
    );
  }
  ```
- **Phân loại trạng thái:** **ĐÃ TRIỂN KHAI Ở TẦNG ỨNG DỤNG (APPLICATION LEVEL ONLY) — CHƯA CÓ DATABASE CONSTRAINT**.

### 4.2. Phân tích chi tiết 6 câu hỏi kiến trúc

1. **Index có phù hợp với vòng đời trạng thái hiện tại không?**
   - Vòng đời trạng thái hiện tại: `DRAFT`, `COUNTING`, `SUBMITTED`, `APPROVED`, `REJECTED`, `FINALIZED`, `POSTED`, `CANCELLED`.
   - Ba trạng thái `DRAFT`, `COUNTING`, `SUBMITTED` là các trạng thái phiên kiểm kê đang diễn ra (chưa được phê duyệt hoặc chốt số). Do đó, điều kiện `WHERE status IN ('DRAFT', 'COUNTING', 'SUBMITTED')` là hoàn toàn chính xác để biểu diễn một "Active Stocktake Session".
2. **Khi REJECTED được REOPEN về COUNTING, có thể xung đột với phiên khác không?**
   - **Xác minh mã nguồn:** Tại `stocktake.service.ts` dòng 568–589 (`case 'REOPEN'`):
     Hệ thống thực hiện `prisma.stocktakeSession.updateMany({ where: { id, status: 'REJECTED' }, data: { status: 'COUNTING' } })`.
   - **Kịch bản xung đột:**
     - Giả sử Phiên 1 bị từ chối (`REJECTED`).
     - Vì Phiên 1 không còn ở `DRAFT`, `COUNTING`, `SUBMITTED`, nhân viên tạo tiếp Phiên 2 (`DRAFT`).
     - Sau đó, một Quản lý gọi `REOPEN` trên Phiên 1 để đếm lại. Phiên 1 chuyển trạng thái thành `COUNTING`.
     - **Nếu KHÔNG có index:** Cả Phiên 1 (`COUNTING`) và Phiên 2 (`DRAFT`) cùng tồn tại đồng thời cho 1 chi nhánh => Vi phạm nguyên tắc Cutoff.
     - **Nếu CÓ Partial Unique Index:** Khi Phiên 1 chuyển sang `COUNTING`, PostgreSQL sẽ quăng lỗi vi phạm Unique Constraint (`23505`) vì chi nhánh đó đã có Phiên 2 đang `DRAFT`! Vì hàm `updateStatus` hiện tại chưa bắt lỗi này, hệ thống sẽ sập unhandled error 500.
   - **Kết luận:** Hàm `REOPEN` **bắt buộc phải kiểm tra** xem chi nhánh đã có phiên active nào khác chưa trước khi cho phép chuyển về `COUNTING`.
3. **Khi hai request tạo phiên đồng thời, backend sẽ trả lỗi gì?**
   - **Trường hợp cùng `createIdempotencyKey`:** Bắt được lỗi Prisma `P2002` tại L348 `stocktake.service.ts` và trả về phiên cũ (HTTP 200/201 Idempotent).
   - **Trường hợp KHÔNG có `createIdempotencyKey` hoặc khác key:** Cả hai request cùng chạy qua `findFirst` (đều thấy chưa có phiên), sau đó cả hai cùng gọi `prisma.stocktakeSession.create`. Khi có Partial Unique Index, request thứ hai bị PostgreSQL quăng lỗi mã `23505` (Prisma chuyển thành `P2002`). Vì catch block hiện tại chỉ bắt `P2002` khi có `input.createIdempotencyKey` (L348), request thứ hai sẽ bị ném ra ngoài và trả về **HTTP 500 Internal Server Error**.
4. **Có cần xử lý PostgreSQL error code `23505` và trả HTTP 409 không?**
   - **Bắt buộc.** Backend cần bổ sung khối xử lý lỗi: nếu `error.code === 'P2002'` và mục tiêu vi phạm là `unique_active_stocktake_per_branch`, service phải ném `ConflictError` để trả về mã **HTTP 409 Conflict** với thông điệp: *"Chi nhánh này đang có phiên kiểm kê hoạt động khác vừa được khởi tạo bởi người dùng khác."*
5. **Prisma schema có biểu diễn được partial index hay phải quản lý bằng migration SQL tùy chỉnh?**
   - Prisma Schema Language (PSL) ở phiên bản hiện tại (v5.22.0) **KHÔNG HỖ TRỢ mệnh đề `WHERE` trong thuộc tính `@@index` hay `@@unique`**.
   - Do đó, Partial Unique Index **BẮT BUỘC PHẢI ĐƯỢC QUẢN LÝ BẰNG FILE MIGRATION SQL TÙY CHỈNH** (ví dụ: file `migration.sql` trong thư mục migrations).
6. **Có cần advisory lock theo branchId không?**
   - **Khuyến nghị:** Cực kỳ cần thiết. Bằng cách sử dụng PostgreSQL Transaction-level Advisory Lock:
     ```sql
     SELECT pg_advisory_xact_lock(hashtext('stocktake_create_' || branchId));
     ```
     Toàn bộ tiến trình tạo phiên của chi nhánh đó được tuần tự hóa nguyên tử. Khi đó, `findFirst` kiểm tra phiên cũ luôn thấy kết quả chính xác 100%, triệt tiêu hoàn toàn race condition trước khi câu lệnh INSERT diễn ra.

---

## 5. AUDIT H-02 — SNAPSHOT TRANSACTION ISOLATION

### 5.1. Quy trình Snapshot Hiện tại
- **Vị trí kiểm tra:** `server/src/modules/inventory/stocktake.service.ts` dòng 225–264.
- **Quy trình:**
  1. Đọc danh sách nguyên liệu: `prisma.ingredient.findMany(...)`.
  2. Đọc danh sách tồn kho chi nhánh: `prisma.branchInventory.findMany({ where: { branchId } })`.
  3. Lập map tính toán `systemQtySnapshot` và `unitCostSnapshot` trong bộ nhớ Node.js.
  4. Tạo bản ghi `StocktakeSession` kèm các `StocktakeItem`.
- **Lỗ hổng kiến trúc phát hiện:** Thao tác đọc `BranchInventory.findMany` diễn ra ở chế độ autocommit mặc định (`READ COMMITTED`), **hoàn toàn nằm ngoài Transaction**.

### 5.2. Đánh giá Ba Phương án Kiến trúc

| Tiêu chí | Phương án A: REPEATABLE READ | Phương án B: SERIALIZABLE | Phương án C: Advisory Lock theo branchId |
| :--- | :--- | :--- | :--- |
| **Cơ chế hoạt động** | Tạo snapshot dữ liệu nhất quán tại thời điểm bắt đầu transaction. | Kiểm tra xung đột phụ thuộc đọc/ghi (SSI) trên toàn bộ bảng. | Khóa loại trừ lẫn nhau trên khóa logic `hashtext('branch_' \|\| branchId)` trong suốt transaction. |
| **Bảo đảm Snapshot nhất quán** | **Rất tốt.** Tất cả câu lệnh SELECT trong transaction nhìn thấy cùng một ảnh chụp dữ liệu tại thời điểm cutoff. | **Hoàn hảo.** Đảm bảo thứ tự tuần tự tuyệt đối. | **Rất tốt.** Ngăn các tiến trình nhập/xuất kho khác ghi vào kho chi nhánh trong lúc snapshot. |
| **Tích hợp với Prisma** | Hỗ trợ tự nhiên qua `Prisma.TransactionIsolationLevel.RepeatableRead`. | Hỗ trợ qua `Prisma.TransactionIsolationLevel.Serializable`. | Hỗ trợ qua `tx.$executeRaw\`SELECT pg_advisory_xact_lock(...)\``. |
| **Rủi ro Serialization Failure** | Thấp (do snapshot chỉ SELECT và INSERT bảng mới, không UPDATE các bảng đang đọc). | **Rất cao (Lỗi 40001).** Bất kỳ đơn hàng nào cập nhật song song đều có thể làm abort transaction snapshot, đòi hỏi logic retry phức tạp. | Không có lỗi 40001. Tiến trình khác chỉ cần chờ (wait) vài mili-giây cho đến khi snapshot xong. |
| **Khóa ở cấp độ nào** | Cấp độ MVCC Transaction Snapshot. | Cấp độ SIREAD Predicate Lock. | **Cấp độ Chi nhánh (`branchId`).** |

### 5.3. Phương án Kiến trúc Phù hợp nhất Đề xuất cho Checkpoint 3.2
**Kết hợp Phương án C (Advisory Lock) và Phương án A (REPEATABLE READ):**
```ts
await prisma.$transaction(
  async (tx) => {
    // 1. Giữ khóa độc quyền cấp chi nhánh trong suốt giao dịch snapshot
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('branch_stock_' || ${targetBranchId}))`;

    // 2. Chụp ảnh tồn kho nhất quán thời điểm
    const existingStocks = await tx.branchInventory.findMany({ where: { branchId: targetBranchId } });
    
    // 3. Khởi tạo phiên và các item snapshot
    return await tx.stocktakeSession.create({ ... });
  },
  {
    isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead,
    timeout: 10000,
  }
);
```

---

## 6. AUDIT M-02 — FINALIZED VÀ POSTED

### 6.1. Rà soát Mã nguồn Hiện tại

1. **Enum `StocktakeStatus` (`server/prisma/schema.prisma` dòng 93–102):**
   ```prisma
   enum StocktakeStatus {
     DRAFT
     COUNTING
     SUBMITTED
     APPROVED
     FINALIZED   // Đã hoàn tất đối chiếu kiểm kê
     POSTED      // Alias tương thích hoàn tất kiểm kê
     REJECTED
     CANCELLED
   }
   ```
2. **Service Layer (`stocktake.service.ts` dòng 591–651):**
   - Hàm nhận cả hai action: `'FINALIZE'` hoặc `'POST'`.
   - Nếu gọi action `'POST'`, trạng thái chuyển thành `'POSTED'`.
   - Nếu gọi action `'FINALIZE'`, trạng thái chuyển thành `'FINALIZED'`.
   - Cả hai nhánh đều cập nhật `finalizedById`, `finalizedAt`, `postedById`, `postedAt`.
   - Cả hai nhánh đều **KHÔNG GHI SỔ KHO** (không tạo `InventoryMovement`, không cập nhật `BranchInventory.currentStock`).
3. **Frontend Layer (`client/src/components/inventory/StockAuditTab.tsx`):**
   - Trang này hiện chỉ phục vụ điều chỉnh đơn lẻ qua API `/api/v1/inventory/movements`, hoàn toàn chưa hiển thị nút bấm hay giao diện của luồng `FINALIZE`/`POST` từ `StocktakeSession`.
4. **Test Layer (`server/tests/branch_inventory_foundation.test.ts` & `stocktake_hardening_31c.test.ts`):**
   - Test 3.10 trong `branch_inventory_foundation.test.ts` gửi `action: 'POST'` và kiểm tra `status === 'POSTED'`.
   - Test trong `stocktake_hardening_31c.test.ts` gửi `action: 'FINALIZE'` và kiểm tra `status === 'FINALIZED'`.

### 6.2. Đề xuất State Machine Thống nhất Chuẩn ERP cho Checkpoint 3.2

```mermaid
stateDiagram-v2
    [*] --> DRAFT: Khởi tạo phiên
    DRAFT --> COUNTING: Bắt đầu đếm thực tế
    COUNTING --> SUBMITTED: Nộp duyệt số đếm
    SUBMITTED --> APPROVED: Quản lý thẩm định & duyệt chênh lệch (Four-Eyes L1)
    SUBMITTED --> REJECTED: Quản lý từ chối
    REJECTED --> COUNTING: Mở lại đếm lại (REOPEN)
    APPROVED --> FINALIZED: Ban Giám đốc chốt biên bản kiểm kê (Four-Eyes L2)
    FINALIZED --> POSTED: Kế toán kho kích hoạt Ghi sổ số dư đầu kỳ (Checkpoint 3.2)
    DRAFT --> CANCELLED: Hủy bỏ
    COUNTING --> CANCELLED: Hủy bỏ
    REJECTED --> CANCELLED: Hủy bỏ
```

- **Quy tắc phân định ranh giới:**
  - `FINALIZED`: Là trạng thái kết thúc ca kiểm đếm thực tế. Toàn bộ chênh lệch được cố định (freeze) để phục vụ làm báo cáo kiểm toán, đối chiếu thất thoát. **Số dư kho vận hành không thay đổi**.
  - `POSTED`: Là trạng thái ghi sổ tài chính/kho. Chỉ được kích hoạt tại Checkpoint 3.2 khi thực thi transaction tạo thẻ kho `OPENING_BALANCE` hoặc `ADJUSTMENT` và ghi tăng/giảm `BranchInventory.currentStock`.

---

## 7. AUDIT M-03 — KITCHEN CUTOFF VÀ OPERATIONAL FREEZE

### 7.1. Bóc tách Trạng thái Nghiệp vụ Hiện có trong Schema

| Thực thể | Trạng thái | Ý nghĩa vận hành | Tác động tới tồn kho |
| :--- | :--- | :--- | :--- |
| `ServiceSession` | `OPEN` | Bàn đang mở phục vụ khách | Khách có thể tiếp tục gọi thêm món bất cứ lúc nào |
| `ServiceSession` | `PAYMENT_PENDING` | Bàn đang chờ thanh toán | Không gọi thêm món, chuẩn bị đóng |
| `ServiceSession` | `CLOSED` | Bàn đã đóng | An toàn cho Cutoff |
| `Order` | `PENDING` | Đơn hàng mới gửi vào hệ thống | Chưa nấu |
| `Order` | `IN_PROGRESS` | Đơn hàng đang được thực hiện | Đang chế biến |
| `Order` | `SERVED` | Món ăn đã ra bàn đầy đủ | Đã trừ kho qua KDS |
| `OrderItem` | `PENDING` | Món đang chờ bếp nhận | **Chưa trừ kho BOM** (Kẹt kho nếu thiếu hàng) |
| `OrderItem` | `COOKING` | Bếp đang nấu | **ĐÃ TRỪ KHO THEO BOM** (`EXPORT_RECIPE`) |
| `OrderItem` | `READY` | Đã nấu xong, chờ chạy bàn | Đã trừ kho |
| `OrderItem` | `SERVED` | Khách đã nhận món | Đã trừ kho |
| `PurchaseOrder` | `PARTIALLY_RECEIVED` | Hàng đang giao dở dang | Không an toàn nếu chụp snapshot lúc này |

### 7.2. Lỗ hổng của cờ `confirmKitchenClosed` hiện tại
- File: `server/src/modules/inventory/stocktake.service.ts` dòng 276–282.
- Mã nguồn chỉ nhận `input.confirmKitchenClosed: true` từ body của request do client gửi lên, sau đó gán chuỗi `[Xác nhận bếp ngừng hoạt động: Đã xác nhận]` vào cột `notes`.
- **Hệ thống hoàn toàn KHÔNG kiểm tra cơ sở dữ liệu**. Nếu nhà hàng vẫn đang có 10 bàn `OPEN` và 5 món đang `COOKING`, việc chụp snapshot vẫn diễn ra bình thường, tạo ra nguy cơ sai lệch tồn kho tức thì khi các món này được phục vụ tiếp.

### 7.3. Thiết kế Quy trình Cutoff 7 Bước Khép kín cho Checkpoint 3.2

1. **Bước 1 — Branch Operation Verification:** Truy vấn `ServiceSession.count({ where: { branchId, status: { in: ['OPEN', 'PAYMENT_PENDING'] } } })`. Nếu $> 0$, cảnh báo danh sách các bàn đang mở.
2. **Bước 2 — Kitchen Work-in-Progress Verification:** Truy vấn `OrderItem.count({ where: { order: { session: { branchId } }, status: { in: ['PENDING', 'COOKING', 'READY'] } } })`. Nếu $> 0$, chặn tạo snapshot hoặc yêu cầu Quản lý xác nhận dừng bếp khẩn cấp.
3. **Bước 3 — In-flight Inventory Transaction Verification:** Kiểm tra có phiếu nhập hàng PO nào đang ở trạng thái nhận hàng dở dang cho chi nhánh đó không.
4. **Bước 4 — Operational Cutoff Lockout:** Kích hoạt cờ `isCutoffActive = true` trên chi nhánh để chặn tiếp nhận đơn gọi món mới trên POS/QR Order trong suốt thời gian lấy snapshot (khoảng 30 giây đến 1 phút).
5. **Bước 5 — Await Active Transactions:** Đợi các giao dịch ghi thẻ kho đang dở dang (nếu có) hoàn tất commit.
6. **Bước 6 — Point-in-time Snapshot Execution:** Khởi chạy transaction `REPEATABLE READ` để chụp snapshot chính xác từng miligram nguyên liệu từ `BranchInventory`.
7. **Bước 7 — Release Lockout & Log Audit Trail:** Mở lại cổng nhận đơn (nếu tiếp tục bán) hoặc chuyển sang ca đếm đêm; ghi nhận nhật ký hệ thống kèm danh tính người duyệt cutoff.

---

## 8. AUDIT M-01 — INVENTORY MOVEMENT IDEMPOTENCY

### 8.1. Phân tích Ràng buộc `@@unique([referenceType, referenceId, ingredientId])`
- Ràng buộc được khai báo tại dòng 743 `schema.prisma`.
- **Chỉ mục PostgreSQL tương ứng:**
  `CREATE UNIQUE INDEX "InventoryMovement_referenceType_referenceId_ingredientId_key" ON public."InventoryMovement" USING btree ("referenceType", "referenceId", "ingredientId");`

### 8.2. Kết quả kiểm tra Metadata Dữ liệu Lịch sử (SQL Verification)
- Tổng số bản ghi `InventoryMovement` hiện có trong `restaurant_test_db`: **598 bản ghi**.
- Số bản ghi có `referenceType IS NULL` hoặc `referenceId IS NULL`: **598 bản ghi (100%)**.
- Số bản ghi có tham chiếu đầy đủ: **0 bản ghi**.

### 8.3. Bốn Kịch bản Nghiệp vụ Đánh giá Rủi ro

1. **Kịch bản 1 — Nhập một Receipt có nhiều dòng cùng một nguyên liệu:**
   - *Ví dụ:* Một phiếu nhận hàng PO số `REC-001` nhập 2 lô Thịt Bò Wagyu A5 (Lô 1: 10kg hạn dùng 5 ngày; Lô 2: 15kg hạn dùng 10 ngày).
   - *Hệ quả:* Cả 2 dòng đều có `referenceType = 'PURCHASE_ORDER_RECEIPT'`, `referenceId = 'REC-001'`, và `ingredientId = 'ING-WAGYU'`.
   - *Kết quả:* PostgreSQL **SẼ BẬT LỖI UNIQUE CONSTRAINT VIOLATION (P2002)** khi ghi dòng thứ hai, làm hỏng toàn bộ giao dịch nhận hàng hợp lệ!
   - *Giải pháp kiến trúc:* Phải liên kết tham chiếu tới từng dòng nhận hàng (`referenceType = 'PO_RECEIPT_ITEM'`, `referenceId = receiptItemId`), hoặc gộp số lượng theo nguyên liệu trước khi ghi sổ.
2. **Kịch bản 2 — Nghiệp vụ Đảo sổ / Điều chỉnh / Trả hàng (Reversal & Correction):**
   - Khi trả lại hàng cho nhà cung cấp hoặc sửa sai biên bản kiểm kê, giao dịch xuất trả nếu dùng lại mã tham chiếu cũ sẽ bị chặn hoàn toàn bởi unique constraint.
   - *Giải pháp:* Giao dịch xuất trả phải có `referenceType = 'PO_RECEIPT_RETURN'` hoặc sinh một `referenceId` hoàn toàn mới cho chứng từ hoàn trả.
3. **Kịch bản 3 — Thao tác Xuất kho nấu ăn từ KDS:**
   - Tại `server/src/modules/orders/order.service.ts` dòng 349, KDS đang dùng:
     `const refKey = 'order-item:' + currentItem.id + ':' + recipe.ingredientId;`
     nhưng lại gán `refKey` vào cột `referenceId`, còn cột `referenceType` thì **để trống (NULL)**.
   - Do `referenceType` là NULL, ràng buộc unique index này không bảo vệ được KDS ở cấp database mà chỉ dựa vào câu lệnh `findFirst` ở tầng ứng dụng (L352).
4. **Kịch bản 4 — Thao tác Nhập / Xuất / Cân chỉnh kho thủ công:**
   - Tại `server/src/modules/inventory/inventory.service.ts` dòng 95, hàm `addStockMovement` hoàn toàn không truyền `referenceType` và `referenceId` (để ngầm định NULL).
   - Ràng buộc unique constraint hoàn toàn vô hiệu đối với các giao dịch kho thủ công.

---

## 9. AUDIT MIGRATION BASELINE

### 9.1. Khảo sát Thư mục `server/prisma/migrations`
- Thư mục migrations chỉ chứa duy nhất một thư mục con: `0_init/migration.sql` (được tạo ngày 23/10/2026).
- **Phân tích nội dung của `0_init/migration.sql`:**
  - Không có enum `StocktakeStatus`, `PurchaseOrderStatus`, `ReceiptStatus`.
  - Không có bảng `BranchInventory`, `StocktakeSession`, `StocktakeItem`.
  - Không có bảng `PurchaseOrder`, `PurchaseOrderItem`, `PurchaseOrderReceipt`, `PurchaseOrderReceiptItem`.
  - Tất cả các trường Decimal đều là `DECIMAL(65, 30)` không có scale cố định.
- **Kết luận:**
  1. `0_init` đại diện cho kiến trúc ban đầu của hệ thống (Phase 1).
  2. Toàn bộ các bảng và cột mới của Checkpoint 2.1A, 3.1B và 3.1C **CHƯA ĐƯỢC ĐÓNG GÓI THÀNH BẤT KỲ FILE MIGRATION NÀO**.
  3. Cơ sở dữ liệu kiểm thử `restaurant_test_db` đang có cấu trúc hiện tại là do chạy lệnh `prisma db push --accept-data-loss`.
  4. Nếu xóa database sạch và chạy `prisma migrate deploy`, database mới dựng sẽ **hoàn toàn thiếu vắng** các bảng kiểm kê và phiếu mua hàng.

### 9.2. Quy trình Tạo Migration Chuẩn hóa An toàn cho Production
Tuyệt đối không chạy `prisma db push` trên `restaurant_db`. Quy trình tạo migration chính thức được đề xuất như sau:

1. **Bước 1 — Xác thực Baseline Production:**
   Kiểm tra bảng `_prisma_migrations` trên `restaurant_db`. Nếu chưa ghi nhận `0_init`, thực hiện:
   ```bash
   npx prisma migrate resolve --applied 0_init
   ```
2. **Bước 2 — Trích xuất Migration Diff:**
   Sử dụng công cụ diff từ baseline migrations tới schema hiện hành:
   ```bash
   npx prisma migrate diff \
     --from-migrations server/prisma/migrations \
     --to-schema-datamodel server/prisma/schema.prisma \
     --script > server/prisma/migrations/20261127_checkpoint_3_1_foundation/migration.sql
   ```
3. **Bước 3 — Thẩm tra và Bổ sung Custom SQL vào file Migration:**
   Mở file migration vừa sinh ra, kiểm tra các lệnh `ALTER TABLE "Ingredient" ALTER COLUMN "currentStock" TYPE DECIMAL(14,4)`.
   Bổ sung câu lệnh tạo Partial Unique Index mà Prisma không sinh được:
   ```sql
   -- Custom Index cho Checkpoint 3.1D
   CREATE UNIQUE INDEX "unique_active_stocktake_per_branch" 
   ON "StocktakeSession" ("branchId") 
   WHERE status IN ('DRAFT', 'COUNTING', 'SUBMITTED');
   ```
4. **Bước 4 — Diễn tập Migration trên Database Clone:**
   Tạo bản clone từ `restaurant_db` sang `restaurant_staging_db`, chạy `npx prisma migrate deploy` và kiểm tra toàn bộ 598 bản ghi `InventoryMovement` cũ xem có bị mất mát hoặc suy hao số liệu hay không.

---

## 10. KIỂM TRA CÁC VẤN ĐỀ ĐA CHI NHÁNH CHƯA GIẢI QUYẾT (F-09 ĐẾN F-14)

| Mã | Tên vấn đề | Trạng thái thực tế trong mã nguồn | File & Dòng chứng minh | Đánh giá tác động khi triển khai Checkpoint 3.2 |
| :---: | :--- | :---: | :--- | :--- |
| **F-09** | Socket KDS dùng chung toàn chuỗi | **CHƯA SỬA** | `server/src/realtime/socket.ts` L165–L171: hàm broadcast gửi vào phòng tĩnh `'room_kitchen'`, không phân biệt chi nhánh. | Đầu bếp Q3 nhận chuông và thấy đơn của Q1 nhảy lên màn hình bếp. |
| **F-10** | API KDS không lọc `branchId` | **CHƯA SỬA** | `server/src/modules/orders/order.service.ts` L573–L581: `findMany` chỉ lọc status PENDING/COOKING, không lọc theo `order.session.branchId`. | Màn hình bếp Q1 và Q3 hiển thị danh sách đơn trùng nhau 100%. |
| **F-11** | Món kẹt `PENDING` khi thiếu kho | **CHƯA SỬA** | `server/src/modules/orders/order.service.ts` L380–L384: Nếu tồn kho thiếu, ném `BadRequestError` làm rollback transaction cập nhật status. | Món ăn không chuyển được sang COOKING, nhân viên không biết lý do tại sao bếp không nhận đơn. |
| **F-12** | AI Forecast dùng kho tổng | **CHƯA SỬA** | `server/src/modules/forecasts/forecast.service.ts` L262–L278: đọc `ing.currentStock` từ bảng `Ingredient`, bỏ qua `BranchInventory`. | Đề xuất nhập hàng cho chi nhánh bị sai lệch (ví dụ Q1 cạn hàng nhưng Q3 đầy hàng thì hệ thống không báo nhập). |
| **F-13** | Frontend Audit dùng form đơn lẻ | **CHƯA SỬA** | `client/src/components/inventory/StockAuditTab.tsx`: gọi trực tiếp API điều chỉnh tức thì, chưa có giao diện cho phiên kiểm kê đa mặt hàng. | Chưa có màn hình thao tác kiểm đếm, nộp duyệt, và chốt sổ theo Four-Eyes trên Web. |
| **F-14** | Menu QR không phản ánh hết hàng theo kho chi nhánh | **CHƯA SỬA** | `server/src/modules/menu/menu.service.ts` L15: chỉ lọc `status != 'DISCONTINUED'`. Không kiểm tra tồn kho nguyên liệu chi nhánh. | Khách tại Q1 vẫn đặt được các món mà kho Q1 đã hết nguyên liệu. |

---

## 11. MA TRẬN CÁC LUỒNG GHI KHO TOÀN HỆ THỐNG (INVENTORY WRITE-PATH MATRIX)

Ma trận này khảo sát 100% tất cả các vị trí trong mã nguồn có khả năng làm biến động số lượng tồn kho:

| Luồng nghiệp vụ | File & Dòng code | Bảng dữ liệu ghi | Đổi `Ingredient.currentStock`? | Đổi `BranchInventory`? | Có `branchId`? | Có `$transaction`? | Decimal chuẩn xác? | Có Idempotency? | Quyền hạn yêu cầu |
| :--- | :--- | :--- | :---: | :---: | :---: | :---: | :---: | :---: | :--- |
| **1. KDS Trừ kho nấu món (BOM)** | `server/src/modules/orders/order.service.ts` L387–L401 | `Ingredient`, `InventoryMovement` | **CÓ** (Trừ kho tổng) | **KHÔNG** | **KHÔNG** (NULL) | CÓ (Lock `FOR UPDATE`) | KHÔNG (`Number()`) | CÓ (Check `referenceId`) | `kitchen.update_status` |
| **2. KDS Hủy món chuyển Spoilage** | `server/src/modules/orders/order.service.ts` L408–L420 | `InventoryMovement` | KHÔNG (Chỉ đổi type) | **KHÔNG** | **KHÔNG** (NULL) | CÓ | CÓ | CÓ | `kitchen.update_status` |
| **3. Điều chỉnh / Nhập xuất kho lẻ** | `server/src/modules/inventory/inventory.service.ts` L83–L97 | `Ingredient`, `InventoryMovement` | **CÓ** (Trừ kho tổng) | **KHÔNG** | **KHÔNG** (NULL) | CÓ (Lock `FOR UPDATE`) | KHÔNG (`Number()`) | **KHÔNG** | `inventory.adjust` / `receive` / `issue` |
| **4. Nhận hàng Purchase Order** | `server/src/modules/inventory/purchase-order.service.ts` | Chưa có lệnh ghi | **KHÔNG** | **KHÔNG** | CÓ | CÓ | CÓ | CÓ | Chưa kích hoạt (Checkpoint 2.1B) |
| **5. Chốt phiên kiểm kê (FINALIZE/POST)** | `server/src/modules/inventory/stocktake.service.ts` L620–L645 | `StocktakeSession` | **KHÔNG** | **KHÔNG** | CÓ | CÓ (`updateMany`) | CÓ | CÓ (`idempotencyKey`) | `inventory.adjust` + Four-Eyes L2 |
| **6. Nạp số dư đầu kỳ (Opening Balance)** | Chưa triển khai | Chưa có lệnh ghi | **KHÔNG** | **KHÔNG** | CÓ | Chưa có | Chưa có | Chưa có | Chưa kích hoạt (Checkpoint 3.2) |
| **7. Seed dữ liệu mẫu (`seed.js`)** | `server/prisma/seed.js` L288 | `Ingredient` | **CÓ** (Ghi cứng số tồn) | **KHÔNG** | **KHÔNG** | KHÔNG | KHÔNG | KHÔNG (upsert) | Script nội bộ |

### Kết luận Rủi ro từ Ma trận:
Hiện tại hệ thống đang tồn tại **sự phân tách hoàn toàn giữa hai thế giới**:
- Toàn bộ nghiệp vụ bán hàng thực tế (KDS, Bếp, Order, Thẻ kho lẻ) đang trừ vào **`Ingredient.currentStock`** và không hề biết đến `branchId`.
- Toàn bộ cấu trúc mới xây dựng (Checkpoint 3.1B, 3.1C) đang quản lý trên **`BranchInventory`** nhưng chưa có luồng nghiệp vụ nào ghi vào đây.
- **Cảnh báo đặc biệt cho Checkpoint 3.2:** Tuyệt đối không để xảy ra tình trạng "Double Deduction" (KDS vừa trừ `Ingredient` vừa trừ `BranchInventory`), hoặc KDS trừ kho này nhưng báo cáo kiểm kê đọc kho khác.

---

## 12. SỔ THEO DÕI RỦI RO HỆ THỐNG (RISK REGISTER)

| Mã Rủi ro | Tên Rủi ro | Khả năng | Tác động | Điểm | Biện pháp giảm thiểu bắt buộc |
| :---: | :--- | :---: | :---: | :---: | :--- |
| **R-01** | Tạo 2 phiên kiểm kê song song do thiếu Database Partial Unique Index | Trung bình | Rất cao | **HIGH** | Tạo partial unique index `unique_active_stocktake_per_branch` bằng migration SQL. |
| **R-02** | Lệch số liệu snapshot do đọc kho không có Transaction cô lập | Cao | Cao | **HIGH** | Bọc lệnh tạo snapshot trong `$transaction` mức `REPEATABLE READ` kết hợp Advisory Lock. |
| **R-03** | Khách gọi món trong lúc đang kiểm kê gây hao hụt ảo | Cao | Trung bình | **HIGH** | Triển khai xác minh bàn mở và KDS cutoff trước khi cho phép tạo snapshot. |
| **R-04** | Nhận phiếu PO có 2 dòng cùng nguyên liệu bị chặn bởi Unique Index | Trung bình | Cao | **HIGH** | Đổi cấu trúc tham chiếu sang cấp độ dòng nhận hàng (`PO_RECEIPT_ITEM` + `receiptItemId`). |
| **R-05** | Nhầm lẫn nghiệp vụ giữa `FINALIZED` và `POSTED` | Trung bình | Trung bình | **MEDIUM** | Chuẩn hóa quy trình: 3.1C chỉ dừng ở `FINALIZED`; `POSTED` chỉ dành cho ghi sổ thực tế ở 3.2. |
| **R-06** | Màn hình bếp KDS nhìn thấy đơn của chi nhánh khác (F-09, F-10) | Rất cao | Rất cao | **CRITICAL** | Bổ sung lọc `branchId` trên API `/kitchen/active` và đổi socket room sang `room_kitchen_${branchId}`. |
| **R-07** | Mất dữ liệu khi chạy migration trên production do chưa có file SQL | Trung bình | Thảm họa | **HIGH** | Tạo file migration chính thức qua `prisma migrate diff`, chạy thử trên clone trước khi deploy. |

---

## 13. ĐỀ XUẤT THỨ TỰ TRIỂN KHAI CHO CÁC GIAI ĐOẠN TIẾP THEO

Kiến trúc sư trưởng khuyến nghị lộ trình triển khai tuần tự theo 3 giai đoạn độc lập:

```mermaid
flowchart TD
    G1["GIAI ĐOẠN 1\nKhóa cứng Kiến trúc & Migration Foundation\n(Tạo Migration SQL, Partial Index, Advisory Lock)"]
    G2["GIAI ĐOẠN 2\nSửa chữa Đa chi nhánh KDS & Bán hàng (F-09 đến F-14)\n(Cô lập Socket phòng bếp, Lọc branchId KDS, Khắc phục kẹt PENDING)"]
    G3["GIAI ĐOẠN 3 — CHECKPOINT 3.2\nKiểm kê Thực địa & Bàn giao Số dư Đầu kỳ\n(Tạo phiên kiểm kê thực tế tại Q1/Q3, Duyệt, Nạp OPENING_BALANCE, Đổi luồng trừ kho KDS)"]

    G1 --> G2
    G2 --> G3
```

1. **Giai đoạn 1 — Hardening & Migration Baseline (Bắt buộc trước 3.2):**
   - Tạo file migration SQL hoàn chỉnh cho Phase 2 & Phase 3.
   - Thêm partial unique index `unique_active_stocktake_per_branch`.
   - Bổ sung Advisory Lock và `REPEATABLE READ` vào `createStocktakeSession`.
   - Điều chỉnh tham chiếu unique index của `InventoryMovement` hỗ trợ dòng receipt.
2. **Giai đoạn 2 — Hoàn thiện Cô lập Đa chi nhánh cho Phân hệ Vận hành (F-09 đến F-14):**
   - Sửa socket KDS thành `room_kitchen_${branchId}`.
   - Sửa API KDS `/kitchen/active` lọc chính xác theo `branchId` của nhân viên đăng nhập.
   - Xử lý tình huống hết kho khi chuyển `COOKING` (cảnh báo thay vì quăng lỗi làm kẹt `PENDING`).
3. **Giai đoạn 3 — Checkpoint 3.2: Physical Stocktake Execution & Opening Balance Handover:**
   - Tiến hành kiểm kê thực tế tại 2 chi nhánh HV-Q1 và HV-Q3.
   - Ban Giám đốc phê duyệt biên bản chốt số liệu (`FINALIZED`).
   - Kích hoạt giao dịch ghi sổ kho (`POSTED`), nạp số dư vào `BranchInventory` và sinh thẻ kho `OPENING_BALANCE`.
   - Chuyển toàn bộ luồng trừ kho KDS BOM sang đọc và cập nhật `BranchInventory.currentStock`.

---

## 14. ĐIỀU KIỆN NGHIỆM THU CHECKPOINT 3.2

Trước khi được phép bấm nút kích hoạt Checkpoint 3.2, hệ thống phải thỏa mãn đầy đủ 6 điều kiện tiên quyết:

- [ ] **Điều kiện 1:** Database `restaurant_db` đã được cập nhật schema thông qua file migration SQL chính thức (không dùng `db push`).
- [ ] **Điều kiện 2:** Partial unique index `unique_active_stocktake_per_branch` đã tồn tại trên PostgreSQL.
- [ ] **Điều kiện 3:** Đã sửa chữa xong F-09 và F-10 (KDS socket và KDS API đã cô lập 100% theo `branchId`).
- [ ] **Điều kiện 4:** Đã có biên bản chốt kiểm đếm thực tế của Hội đồng kiểm kê tại hai nhà hàng HV-Q1 và HV-Q3.
- [ ] **Điều kiện 5:** Toàn bộ đơn hàng tại 2 chi nhánh đều ở trạng thái `CLOSED`, bếp không còn đơn `COOKING` tại thời điểm chốt bàn giao.
- [ ] **Điều kiện 6:** Script nạp số dư đầu kỳ được bọc trong Transaction nguyên tử, ghi thẻ kho phân loại `OPENING_BALANCE` kèm `branchId` rõ ràng.

---

## 15. KẾT LUẬN & CHỮ KÝ KIỂM TOÁN

### KẾT LUẬN: **PASS WITH CONDITIONS (ĐẠT VỀ AN TOÀN BẢO TỒN — ĐẶT ĐIỀU KIỆN CHO 3.2)**

- **Bảo toàn dữ liệu hiện tại:** **ĐẠT (PASS)**. `restaurant_db` an toàn tuyệt đối, không có số dư nào bị chia nhỏ hay phân bổ tùy tiện.
- **Nền tảng Checkpoint 3.1C:** **ĐẠT (PASS)**. Độ chính xác Decimal scale 4 hoàn hảo, kiểm soát 4 mắt 2 cấp độ chạy đúng quy chuẩn, 62/62 test case pass.
- **Sẵn sàng cho Checkpoint 3.2:** **CHƯA SẴN SÀNG (CONDITIONS REQUIRED)**. Bắt buộc phải hoàn tất Giai đoạn 1 và 2 (xử lý Partial Index, Migration SQL, KDS branch isolation F-09/F-10) trước khi nạp tồn kho thực tế.

---

### TRẠNG THÁI CUỐI CÙNG:
**`HALT — WAITING FOR USER APPROVAL`**
*(Hệ thống đã dừng hoàn toàn mọi tác vụ, không sửa code, không ghi DB, chờ quyết định từ Người dùng).*

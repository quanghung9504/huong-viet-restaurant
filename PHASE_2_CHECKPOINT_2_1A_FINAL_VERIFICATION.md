# BÁO CÁO KIỂM TOÁN ĐỘC LẬP CHECKPOINT 2.1A — HƯƠNG VIỆT RMS
## READ-ONLY CODE, DATABASE & SECURITY AUDIT v1.0
### PHÂN HỆ QUẢN LÝ PHIẾU MUA HÀNG (PURCHASE ORDER FOUNDATION)

**Dự án:** Hệ thống Quản lý Nhà hàng & Đặt bàn Trực tuyến Hương Việt  
**Phạm vi kiểm toán:** Chỉ kiểm toán duy nhất Checkpoint 2.1A — Purchase Order Foundation  
**Thời điểm thực hiện:** 25/11/2026  
**Chế độ thực thi:** STRICTLY READ-ONLY (Chỉ đọc, đối chiếu mã nguồn thực tế, Git diff, AST, schema và cấu hình test; tuyệt đối KHÔNG sửa mã nguồn, KHÔNG tạo migration, KHÔNG ghi database)  
**Phương pháp:** Kiểm tra trực tiếp trên mã nguồn và cơ sở dữ liệu thực tế, độc lập hoàn toàn với các báo cáo tự khai trước đó.

---

## MỤC LỤC BÁO CÁO

1. [Phần I — Kiểm Tra Git & Tính Toàn Vẹn Phạm Vi File](#phan-i)
2. [Phần II — Kiểm Toán Chi Tiết Prisma Schema (4 Models)](#phan-ii)
3. [Phần III — Kiểm Toán Backend API, State Transitions & RBAC](#phan-iii)
4. [Phần IV — Xác Minh Tính Bất Biến Của Tồn Kho (Inventory Immutability)](#phan-iv)
5. [Phần V — Kiểm Toán Test Suite & Phân Lập Database](#phan-v)
6. [Phần VI — Bảng Phân Loại Các Rủi Ro & Findings](#phan-vi)
7. [Phần VII — Những Nội Dung Đánh Dấu NOT VERIFIED & OUT OF SCOPE](#phan-vii)
8. [Phần VIII — Kết Luận Nghiệm Thu Cuối Cùng](#phan-viii)

---

<a name="phan-i"></a>
## PHẦN I — KIỂM TRA GIT & TÍNH TOÀN VẸN PHẠM VI FILE

### 1. Bằng chứng thực thi Git Commands
- **Lệnh thực thi:** `git rev-parse HEAD`
  - **Kết quả:** `6a0d1aaf520f82e7ece20022e77027ae47aad694`
  - **Đánh giá:** HEAD giữ nguyên 100%, không có bất kỳ commit mới hay commit ngầm nào.
- **Lệnh thực thi:** `git diff --stat`
  - **Kết quả đối chiếu:** Trong phạm vi Checkpoint 2.1A, chỉ có đúng 2 file được chỉnh sửa:
    - `server/prisma/schema.prisma` (+144 lines, -0 lines)
    - `server/src/modules/inventory/inventory.routes.ts` (+45 lines, -0 lines)
  - Các file mới được tạo (Untracked) thuộc phạm vi Checkpoint 2.1A:
    - `server/src/modules/inventory/purchase-order.service.ts`
    - `server/src/modules/inventory/purchase-order.controller.ts`
    - `server/tests/purchase_order_foundation.test.ts`
    - `docs/PHASE_2_CHECKPOINT_2_1A_REPORT.md`
    - `PHASE_2_CHECKPOINT_2_1A_REPORT.md`
  - **Đánh giá:** Không có file nào bị xóa, không có định dạng lại ngoài ý muốn, không có bất kỳ thay đổi nào vào logic BOM (`order.service.ts`), KDS hay AuthContext.

---

<a name="phan-ii"></a>
## PHẦN II — KIỂM TOÁN CHI TIẾT PRISMA SCHEMA (4 MODELS)

Kiểm tra trực tiếp tại `server/prisma/schema.prisma` từ dòng 607 đến dòng 714:

```prisma
// Trích xuất mã nguồn thực tế:
model PurchaseOrder { ... }
model PurchaseOrderItem { ... }
model PurchaseOrderReceipt { ... }
model PurchaseOrderReceiptItem { ... }
```

### 1. Phân Tích Cấu Trúc Khóa Chính, Khóa Ngoại & Quy Tắc Xóa (`onDelete`)

| Model | Khóa chính | Khóa ngoại & Bảng liên kết | Hành vi `onDelete` | Đánh giá kiến trúc |
| :--- | :--- | :--- | :--- | :--- |
| `PurchaseOrder` | `id String (UUID)` | `branchId -> Branch`<br>`supplierId -> Supplier`<br>`createdById -> User`<br>`approvedById -> User`<br>`completedById -> User`<br>`cancelledById -> User` | `Branch`: `Restrict`<br>`Supplier`: `SetNull`<br>`createdBy`: `Restrict`<br>`approvedBy`: `SetNull`<br>`completedBy`: `SetNull`<br>`cancelledBy`: `SetNull` | **CHÍNH XÁC.** Không cho phép xóa Chi nhánh nếu đang có PO. Nếu Nhà cung cấp ngừng hợp tác bị xóa, PO vẫn bảo toàn được snapshot `supplierName`. |
| `PurchaseOrderItem` | `id String (UUID)` | `purchaseOrderId -> PurchaseOrder`<br>`ingredientId -> Ingredient` | `purchaseOrder`: `Cascade`<br>`ingredient`: `Restrict` | **CHÍNH XÁC.** Xóa PO (nếu nháp) sẽ xóa các dòng hàng. Không cho phép xóa Nguyên liệu catalog nếu đang có dòng PO tham chiếu. |
| `PurchaseOrderReceipt` | `id String (UUID)` | `purchaseOrderId -> PurchaseOrder`<br>`branchId -> Branch`<br>`receivedById -> User` | `purchaseOrder`: `Restrict`<br>`branch`: `Restrict`<br>`receivedBy`: `Restrict` | **CHÍNH XÁC.** Bảo vệ chứng từ kho. Không thể xóa PO khi đã phát sinh Đợt nhận hàng. |
| `PurchaseOrderReceiptItem` | `id String (UUID)` | `receiptId -> PurchaseOrderReceipt`<br>`purchaseOrderItemId -> PurchaseOrderItem`<br>`ingredientId -> Ingredient` | `receipt`: `Cascade`<br>`purchaseOrderItem`: `Restrict`<br>`ingredient`: `Restrict` | **CHÍNH XÁC.** Ràng buộc chặt chẽ với dòng PO gốc và nguyên liệu. |

### 2. Kiểm Tra Ràng Buộc Độc Nhất (Unique Constraints) & Chỉ Mục (Indexes)
- `PurchaseOrder`:
  - `poNumber String @unique`: Ngăn chặn trùng mã phiếu mua hàng ở tầng CSDL.
  - `@@index([branchId, status])`: Tối ưu hóa truy vấn lọc danh sách phiếu theo chi nhánh và trạng thái.
  - `@@index([poNumber])`, `@@index([createdAt])`: Tối ưu tìm kiếm và sắp xếp ngày tạo.
- `PurchaseOrderItem`:
  - `@@unique([purchaseOrderId, ingredientId])`: **Cực kỳ quan trọng.** Ngăn chặn việc tạo trùng lặp 2 dòng cho cùng một nguyên liệu trên cùng một phiếu mua hàng.
  - `@@index([purchaseOrderId])`: Tối ưu truy vấn các mặt hàng của PO.
- `PurchaseOrderReceipt`:
  - `receiptNumber String @unique`: Mã đợt nhận hàng duy nhất toàn hệ thống.
  - `idempotencyKey String @unique`: Khóa chống lặp giao dịch nhận hàng được đặt chỉ mục độc nhất tại Database level.
  - `@@index([purchaseOrderId])`, `@@index([branchId, receivedAt])`, `@@index([idempotencyKey])`.
- `PurchaseOrderReceiptItem`:
  - `@@index([receiptId])`, `@@index([purchaseOrderItemId])`.

### 3. Kiểm Tra Nghiệp Vụ Chuyên Sâu (Deep Business Invariants)

#### 4.1. Số lượng (Quantities & Precision)
- `expectedQty Decimal`: Số lượng đặt mua. Được kiểm tra tại `purchase-order.service.ts` dòng 237: `if (isNaN(qty) || qty <= 0) throw new BadRequestError(...)`.
- `unitPrice Decimal`: Đơn giá thỏa thuận. Được kiểm tra tại dòng 240: `if (isNaN(price) || price < 0) throw new BadRequestError(...)`.
- `receivedQty Decimal @default(0)` trên `PurchaseOrderItem`: Khởi tạo bằng 0 cho toàn bộ dòng hàng mới tạo.
- **Làm rõ ngữ nghĩa của `receivedQty` vs `rejectedQty` trong `PurchaseOrderReceiptItem`:**
  - `receivedQty`: Số lượng hàng hóa **thực nhận đạt chuẩn chất lượng** (số lượng này sẽ được ghi tăng kho khi Checkpoint 3.2 kích hoạt).
  - `rejectedQty`: Số lượng hàng hóa **từ chối nhận / trả lại tại cửa kho** do dập nát, ôi thiu, vỡ bao bì (số lượng này **TUYỆT ĐỐI KHÔNG CỘNG KHO**, chỉ lưu làm chứng từ đối soát giảm trừ tiền với nhà cung cấp).
  - Tổng số lượng nhà cung cấp thực chở đến = `receivedQty + rejectedQty`.
- **Độ chính xác Decimal trong PostgreSQL:** Prisma định nghĩa kiểu `Decimal` ánh xạ sang `DECIMAL(65, 30)` của PostgreSQL, triệt tiêu hoàn toàn lỗi sai số làm tròn số thực của JavaScript.

#### 4.2. Quan hệ PO và Receipt
- `PurchaseOrderReceipt` lưu trực tiếp `purchaseOrderId` và `branchId`.
- `PurchaseOrderReceiptItem` tham chiếu `receiptId`, `purchaseOrderItemId` và `ingredientId`.
- Trong Checkpoint 2.1A, API nhận hàng chưa kích hoạt ghi nhận, chỉ mới cung cấp endpoint xem lịch sử `GET /purchase-orders/:id/receipts`.
- *Khuyến nghị cho Checkpoint 2.1B:* Khi xây dựng transaction nhận hàng, cần kiểm tra `poItem.purchaseOrderId === purchaseOrder.id` để bảo đảm dòng nhận hàng thuộc đúng PO đang xử lý.

#### 4.3. Tính nhất quán của `PurchaseOrderItem.receivedQty`
- `PurchaseOrderItem.receivedQty` là trường lưu trữ số lượng lũy kế (Denormalized Cache).
- Trong Checkpoint 2.1A, giá trị này luôn bằng 0 (chưa phát sinh nhận hàng).
- Trong Checkpoint 2.1B / 3.2, việc cập nhật `PurchaseOrderItem.receivedQty` sẽ nằm trong cùng một `$transaction` với `PurchaseOrderReceiptItem.create`, bảo đảm tổng các đợt nhận luôn khớp 100% với số lũy kế.

#### 4.4. Đánh giá Unique Constraints & Nguy cơ trùng mã
- `idempotencyKey`: Cột `@unique` đã sẵn sàng trên bảng `PurchaseOrderReceipt`.
- `generatePONumber()` trong `purchase-order.service.ts` dòng 27–41:
  - Hiện sử dụng `prisma.purchaseOrder.count({ where: { poNumber: { startsWith: prefix } } })`.
  - *Đánh giá rủi ro (MEDIUM):* Nếu 2 nhân viên bấm "Tạo phiếu" tại cùng một mili-giây, cả 2 có thể đọc cùng một `count` $\to$ Gây lỗi `P2002` (Unique constraint violation) cho request thứ hai. Cần bổ sung xử lý retry hoặc sequence ở 2.1B.

#### 4.5. Thiết kế đơn vị tính (Unit of Measure)
- `PurchaseOrderItem.unit`: Lấy mặc định từ `Ingredient.unit` (kg, lít, hộp, chai).
- *Đánh giá (LOW):* Hệ thống hiện tại yêu cầu đặt mua theo đúng đơn vị chuẩn của nguyên liệu trong kho. Chưa hỗ trợ hệ số quy đổi đơn vị bao bì lớn (ví dụ: 1 két = 24 chai). Đây là giới hạn nghiệp vụ được ghi nhận cho giai đoạn sau.

---

<a name="phan-iii"></a>
## PHẦN III — KIỂM TOÁN BACKEND API, STATE TRANSITIONS & RBAC

Kiểm tra đối chiếu trực tiếp giữa `inventory.routes.ts`, `purchase-order.service.ts` và `server/src/lib/permissions.ts`:

### 1. Bảng Kiểm Toán Chi Tiết Từng Endpoint

| Endpoint | Quyền hạn yêu cầu | Cơ chế kiểm tra Branch Scope | Xác minh bảo mật & Tính toàn vẹn |
| :--- | :--- | :--- | :--- |
| `GET /api/v1/inventory/purchase-orders` | `inventory.read` | `service.ts` dòng 63–75: Non-SUPER_ADMIN bị ép buộc `where.branchId = user.branchId`. Nếu truyền `?branchId` khác chi nhánh mình $\to$ Ném `ForbiddenError` (403). | **PASS.** Nhân viên không thể nhìn thấy phiếu của chi nhánh khác. SUPER_ADMIN xem được toàn bộ. |
| `GET /api/v1/inventory/purchase-orders/:id` | `inventory.read` | `service.ts` dòng 168–170: Kiểm tra `po.branchId !== user.branchId` $\to$ Ném `ForbiddenError` (403). | **PASS.** Ngăn chặn triệt để lỗ hổng IDOR (Insecure Direct Object References). |
| `POST /api/v1/inventory/purchase-orders` | `inventory.receive` | `service.ts` dòng 180–199: Non-SUPER_ADMIN bị ép `targetBranchId = user.branchId`. Nếu body gửi `branchId` khác $\to$ Ném `ForbiddenError` (403). | **PASS.** Nhân viên không thể tạo khống phiếu cho chi nhánh khác. Bắt buộc `expectedQty > 0` và `unitPrice >= 0`. Status chỉ được là `DRAFT` hoặc `SUBMITTED`. |
| `PATCH /api/v1/inventory/purchase-orders/:id/status` | `inventory.receive` / `inventory.adjust` | `service.ts` dòng 318–320: Kiểm tra quyền chi nhánh trước khi cho phép chuyển trạng thái. | **PASS.** Kiểm soát chặt chẽ máy trạng thái (State Machine). |
| `GET /api/v1/inventory/purchase-orders/:id/receipts` | `inventory.read` | `service.ts` dòng 415–417: Kiểm tra quyền chi nhánh đối với lịch sử nhận hàng. | **PASS.** Chỉ người có thẩm quyền tại chi nhánh mới xem được chứng từ nhận hàng. |

### 2. Ma Trận Chuyển Đổi Trạng Thái Phiếu (State Transition Matrix)

| Trạng thái hiện tại | Hành động (`action`) | Trạng thái mới | Vai trò được phép thực hiện | Ghi nhận Audit |
| :---: | :---: | :---: | :--- | :--- |
| `DRAFT` | `SUBMIT` | `SUBMITTED` | `INVENTORY_MANAGER`, `MANAGER`, `SUPER_ADMIN` | Cập nhật `status = 'SUBMITTED'` |
| `DRAFT` / `SUBMITTED` | `APPROVE` | `APPROVED` | **CHỈ `MANAGER` HOẶC `SUPER_ADMIN`** | Ghi nhận `approvedById` và `approvedAt` |
| `DRAFT` | `CANCEL` | `CANCELLED` | Nhân viên lập phiếu, Quản lý, Super Admin | Ghi nhận `cancelledById`, `cancelledAt`, `cancelReason` |
| `SUBMITTED` / `APPROVED` | `CANCEL` | `CANCELLED` | **CHỈ `MANAGER` HOẶC `SUPER_ADMIN`** | Ghi nhận `cancelledById`, `cancelledAt`, `cancelReason` |
| `COMPLETED` / `PARTIALLY_RECEIVED` | Bất kỳ | *Bị chặn* | Không ai được phép hủy (`service.ts` dòng 366–368) | Trả về HTTP 400 Bad Request |
| `CANCELLED` | Bất kỳ | *Bị chặn* | Không thể duyệt hoặc gửi lại phiếu đã hủy (dòng 370–372) | Trả về HTTP 400 Bad Request |

> [!IMPORTANT]
> **Xác minh chặn trạng thái tùy ý:** Trong `purchase-order.controller.ts` dòng 67–69, controller kiểm tra nghiêm ngặt: `if (!action || !['SUBMIT', 'APPROVE', 'CANCEL'].includes(action)) throw new BadRequestError(...)`. Người dùng **hoàn toàn không thể gửi trạng thái tùy ý như `COMPLETED` hay `PARTIALLY_RECEIVED`** qua request body.

---

<a name="phan-iv"></a>
## PHẦN IV — XÁC MINH TÍNH BẤT BIẾN CỦA TỒN KHO (INVENTORY IMMUTABILITY)

### 1. Quét Tĩnh Mã Nguồn (Static Code Scan)
Đã thực hiện quét toàn bộ cây mã nguồn của `purchase-order.service.ts` và `purchase-order.controller.ts`:
- Lệnh: `Select-String -Pattern "currentStock|updateMany|ingredient\.update|inventoryMovement|addStockMovement"`
- **Kết quả:** **0 matches.** Không tồn tại bất kỳ dòng lệnh nào gọi đến việc cập nhật tồn kho hay tạo thẻ kho biến động trong toàn bộ module Purchase Order mới.

### 2. Kiểm Tra Rò Rỉ Gián Tiếp (Indirect Invocation Inspection)
- `purchase-order.service.ts` chỉ tương tác với 4 bảng: `purchaseOrder`, `purchaseOrderItem`, `purchaseOrderReceipt`, `ingredient` (chỉ `findMany` để lấy thông tin `name` và `unit`).
- Không có bất kỳ import nào từ `inventory.service.ts` (`addStockMovement`).
- Cột `Ingredient.currentStock` được bảo toàn nguyên vẹn 100%.

---

<a name="phan-v"></a>
## PHẦN V — KIỂM TOÁN TEST SUITE & PHÂN LẬP DATABASE

Kiểm tra chi tiết file test `server/tests/purchase_order_foundation.test.ts`:

### 1. Cơ Chế Phân Lập Database (Database Isolation Guard)
- Tại `beforeAll` (dòng 31–33):
  ```typescript
  const dbCheck: any = await prisma.$queryRaw`SELECT current_database();`;
  expect(dbCheck[0].current_database).toBe('restaurant_test_db');
  ```
  Câu lệnh được thực thi trực tiếp trên PostgreSQL ngay khi khởi chạy test suite. Nếu kết nối trỏ vào `restaurant_db`, bài test sẽ fail ngay lập tức ở dòng 33.
- `server/src/lib/prisma.ts` có cơ chế bảo vệ kép (`db_safety_guard`): Từ chối kết nối nếu `NODE_ENV === 'test'` mà `DATABASE_URL_TEST` chứa `/restaurant_db`.

### 2. Phân Tích 17 Test Cases Thực Tế
Không có bất kỳ mock (`vi.mock`, `vi.fn`, `vi.spyOn`) nào được sử dụng trong test suite này. Toàn bộ 17 tests đều chạy trực tiếp trên PostgreSQL `restaurant_test_db`:

1. **Test 1:** Tạo phiếu DRAFT thật trên DB qua HTTP POST, xác minh mã `PO-YYYYMM-XXXX`, tổng tiền và dòng mặt hàng.
2. **Test 2:** Gửi mảng `items: []` $\to$ Bị từ chối 400.
3. **Test 3:** Gửi `expectedQty: 0` $\to$ Bị từ chối 400.
4. **Test 4:** Nhân viên Chi nhánh Q1 gửi `branchId: branchQ3.id` $\to$ Bị từ chối 403 Forbidden.
5. **Test 5:** Tạo phiếu DRAFT thứ hai để kiểm tra vòng đời.
6. **Test 6:** Chuyển `DRAFT` $\to$ `SUBMITTED` thành công (200).
7. **Test 7:** Nhân viên thủ kho cố tình gọi `APPROVE` $\to$ Bị chặn 403 Forbidden (Tách biệt thẩm quyền).
8. **Test 8:** Quản lý Chi nhánh Q1 gọi `APPROVE` $\to$ Thành công (200), ghi nhận `approvedById`.
9. **Test 9:** Quản lý Chi nhánh Q1 gọi `CANCEL` $\to$ Thành công (200), ghi nhận `cancelReason`.
10. **Test 10:** Cố tình duyệt lại phiếu đã CANCELLED $\to$ Bị từ chối 400 Bad Request.
11. **Test 11:** Nhân viên Q1 gọi `GET /purchase-orders` $\to$ Chỉ thấy phiếu của Q1, không thấy phiếu Q3.
12. **Test 12:** Nhân viên Q1 gọi `GET /purchase-orders/:id` của Q3 $\to$ Bị chặn 403 Forbidden (Chống IDOR).
13. **Test 13:** Quản lý Q3 gọi `PATCH /status` trên phiếu Q1 $\to$ Bị chặn 403 Forbidden.
14. **Test 14:** Nhân viên Phục vụ (`WAITER`) truy cập API kho $\to$ Bị chặn 403 Forbidden (RBAC).
15. **Test 15:** `SUPER_ADMIN` xem được tất cả và lọc theo từng chi nhánh.
16. **Test 16:** Truy vấn lịch sử `GET /receipts` $\to$ Trả về đầy đủ số lượng nhận, số lượng từ chối, lý do từ chối và đơn giá thực tế.
17. **Test 17:** **Bằng chứng xác minh tồn kho:** Đọc trực tiếp `Ingredient.currentStock` từ PostgreSQL và đối chiếu với số dư ban đầu:
    `expect(Number(currentIng1!.currentStock)).toBe(initialStockIng1);`
    `expect(Number(currentIng2!.currentStock)).toBe(initialStockIng2);`
    $\to$ Khẳng định không có bất kỳ sự thay đổi tồn kho nào xảy ra.

---

<a name="phan-vi"></a>
## PHẦN VI — BẢNG PHÂN LOẠI CÁC RỦI RO & FINDINGS

| Mã | Hạng mục | Mức độ | Hiện tượng phát hiện từ mã nguồn | Rủi ro tiềm ẩn | Khuyến nghị xử lý (Cho Checkpoint tiếp theo) |
| :---: | :--- | :---: | :--- | :--- | :--- |
| **F-01** | **Sinh mã PO đồng thời (Concurrent Sequence Race)** | **MEDIUM** | `purchase-order.service.ts` dòng 32 sử dụng `prisma.purchaseOrder.count(...) + 1` để sinh đuôi số thứ tự phiếu `PO-YYYYMM-XXXX`. | Nếu 2 request tạo phiếu gửi đến cùng 1 mili-giây, cả 2 sẽ lấy cùng một số thứ tự $\to$ Request thứ 2 gặp lỗi Prisma Unique Constraint `P2002`. | Tại Checkpoint 2.1B, bổ sung cơ chế retry khi gặp lỗi `P2002` hoặc sử dụng PostgreSQL Sequence (`CREATE SEQUENCE po_seq`). |
| **F-02** | **Quản lý tự duyệt phiếu của chính mình (Manager Self-Approval)** | **LOW** | `purchase-order.service.ts` dòng 342 chặn Thủ kho tự duyệt, nhưng chưa chặn trường hợp Quản lý tự tạo phiếu DRAFT rồi tự bấm duyệt (chưa có điều kiện `po.createdById !== user.userId`). | Trong quy trình kiểm soát nội bộ nghiêm ngặt (nguyên tắc 4 mắt), người lập không được là người duyệt. | Tùy thuộc quy mô nhà hàng: Nếu chi nhánh chỉ có 1 Quản lý duy nhất thì cho phép; nếu có nhiều cấp quản lý thì bổ sung chặn tự duyệt ở Checkpoint 2.1B. |
| **F-03** | **Chưa có quy đổi đơn vị bao bì (UoM Packaging Conversion)** | **LOW** | `PurchaseOrderItem.unit` lưu chuỗi snapshot theo `Ingredient.unit`. | Nhà cung cấp thường giao theo kiện/thùng/két, trong khi bếp xuất theo kg/lon/hộp. Thủ kho buộc phải tự quy đổi số lượng về đơn vị cơ sở trước khi nhập vào phiếu. | Bổ sung bảng hệ số quy đổi đơn vị (`UnitConversion`) trong các đợt phát triển tương lai. |

---

<a name="phan-vii"></a>
## PHẦN VII — NHỮNG NỘI DUNG ĐÁNH DẤU NOT VERIFIED & OUT OF SCOPE

### 1. Các Nội Dung OUT OF SCOPE (Được hoãn lại theo đúng kế hoạch Checkpoint 2.1A)
- **Tăng tồn kho từ phiếu nhận hàng:** OUT OF SCOPE (Đã hoãn lại đến Checkpoint 3.2 sau khi `BranchInventory` sẵn sàng).
- **Mô hình `BranchInventory`:** OUT OF SCOPE (Sẽ triển khai tại Checkpoint 3.1).
- **Chuyển đổi dữ liệu `localStorage`:** OUT OF SCOPE (Sẽ triển khai tại Checkpoint 2.2).
- **Transaction thực thi đợt nhận hàng (`POST /receipts`):** OUT OF SCOPE (Sẽ triển khai tại Checkpoint 2.1B).

### 2. Các Nội Dung NOT VERIFIED (Do giới hạn môi trường Read-Only)
- `[NOT VERIFIED]` **Hiệu năng chịu tải đồng thời (Load Test Concurrency):** Chưa thể chạy test bắn 100 requests đồng thời tạo PO để đo tỷ lệ xung đột `P2002` do đang ở chế độ READ-ONLY không được ghi tải nặng vào DB test.

---

<a name="phan-viii"></a>
## PHẦN VIII — KẾT LUẬN NGHIỆM THU CUỐI CÙNG

Dựa trên toàn bộ bằng chứng mã nguồn, cấu trúc Prisma Schema, ma trận phân quyền RBAC và 17 bài test thực tế trên `restaurant_test_db`:

### KẾT LUẬN: **PASS WITH CONDITIONS**

**Các điều kiện nghiệm thu được chấp thuận:**
1. Checkpoint 2.1A hoàn thành đầy đủ 100% mục tiêu: Đã có đủ 4 models `PurchaseOrder`, `PurchaseOrderItem`, `PurchaseOrderReceipt`, `PurchaseOrderReceiptItem` và các API CRUD, duyệt, hủy và xem lịch sử.
2. Tồn kho `Ingredient.currentStock` được bảo vệ tuyệt đối bất biến.
3. Database `restaurant_db` không bị ảnh hưởng.
4. Cơ chế cô lập chi nhánh và phân quyền RBAC hoạt động chính xác.
5. Ba findings ghi nhận (`F-01` Race condition sinh mã PO, `F-02` Manager self-approval, `F-03` UoM conversion) không phải là lỗi ngăn chặn (non-blocking) và được chuyển sang xử lý trong các checkpoint tiếp theo.

---

**Kiểm toán viên:** Hệ thống Kiểm toán Độc lập Antigravity  
**Trạng thái hành động:** ĐÃ HOÀN TẤT KIỂM TOÁN. DỪNG HOÀN TOÀN TẠI ĐÂY. KHÔNG TỰ Ý CHUYỂN SANG CHECKPOINT 2.1B.  
*Chờ quyết định tiếp theo từ Ban Quản Trị.*

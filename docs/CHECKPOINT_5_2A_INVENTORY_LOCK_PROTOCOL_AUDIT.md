# CHECKPOINT 5.2A — KIỂM TOÁN GIAO THỨC KHÓA TỒN KHO VÀ NGUY CƠ TRANH CHẤP
## (INVENTORY LOCKING PROTOCOL, RACE CONDITIONS & DEADLOCK DEFENSE AUDIT)
### HỆ THỐNG QUẢN LÝ NHÀ HÀNG & ĐẶT BÀN TRỰC TUYẾN HƯƠNG VIỆT RMS

**Dự án:** Hương Việt RMS  
**Giai đoạn:** Checkpoint 5.2A — Final Technical Evidence Clarification & Audit Closure  
**Chế độ:** READ-ONLY CODE AUDIT & PROTOCOL VERIFICATION  
**Thời điểm thực hiện:** 30/11/2026  

---

## 1. PHẠM VI RÀ SOÁT CÁC ĐƯỜNG GHI TỒN KHO (WRITE PATHS)

Kiểm toán đã phân tích toàn bộ 6 đường ghi dữ liệu biến động kho trong hệ thống:
1. **Luồng Trừ kho theo BOM (Kitchen Cook Deduction):** `server/src/modules/orders/order.service.ts` (`updateOrderItemStatus`).
2. **Luồng Nhập kho từ Đơn mua hàng (PO Receipt):** `server/src/modules/inventory/purchase-order.service.ts` (`receiveItems`).
3. **Luồng Điều chỉnh thủ công (Manual Movement):** `server/src/modules/inventory/inventory.service.ts` (`createManualMovement`).
4. **Luồng Hủy món nấu dở sang Phế phẩm (Spoilage):** `server/src/modules/orders/order.service.ts` (`updateOrderItemStatus`).
5. **Luồng Chốt sổ kiểm kê (Stocktake Posting):** `server/src/modules/inventory/stocktake.service.ts` (`updateStatus` action `POST`).
6. **Luồng Nạp số dư đầu kỳ (Opening Balance):** File SQL di chuyển dữ liệu (`scripts/`).

---

## 2. KẾT QUẢ ĐỐI SOÁT 7 CÂU HỎI KỸ THUẬT VỀ GIAO THỨC KHÓA

### 2.1. Tất cả luồng ghi có dùng chung Advisory Lock protocol không?
- **KẾT QUẢ: PHẦN LỚN DÙNG CHUNG, NGOẠI TRỪ SCRIPT SQL NGOÀI.**
  - **4 luồng nghiệp vụ ứng dụng:** Trừ BOM (`order.service.ts`), Nhập PO (`purchase-order.service.ts`), Điều chỉnh kho (`inventory.service.ts`), và Chốt sổ kiểm kê (`stocktake.service.ts`) đều gọi hàm:
    ```typescript
    await acquireBranchAdvisoryLock(tx, branchId);
    ```
  - **Luồng Opening Balance (SQL Script):** Chạy trực tiếp qua công cụ dòng lệnh SQL trong khung giờ bảo trì riêng biệt (Maintenance Window), không chạy qua tiến trình Node.js nên không giữ Advisory Lock của ứng dụng.

### 2.2. Lock key có được tạo ổn định theo branch không?
- **KẾT QUẢ: CÓ — KHÓA ĐƯỢC TẠO XÁC ĐỊNH (STABLE 64-BIT BIGINT).**
  - Hàm `get64BitBranchLockKey(branchId)` trong `inventory-lock.helper.ts`:
    ```typescript
    const hash = crypto.createHash('md5').update(`branch_inventory:${branchId}`).digest('hex');
    const hex = hash.substring(0, 16);
    let val = BigInt('0x' + hex);
    if (val >= 0x8000000000000000n) val = val - 0x10000000000000000n;
    return val;
    ```
  - Thuật toán băm MD5 chuỗi tiền tố `branch_inventory:${branchId}` và chuyển 16 ký tự đầu thành số nguyên 64-bit có dấu tương thích kiểu `bigint` của PostgreSQL `pg_advisory_xact_lock(bigint)`. Với cùng một `branchId`, hàm luôn trả về cùng một giá trị số học duy nhất.

### 2.3. Có nguy cơ xung đột (Hash Collision) hoặc bỏ qua khóa không?
- **Nguy cơ va chạm băm (Hash Collision):** Xác suất hai mã `branchId` khác nhau va chạm trên không gian 64-bit là $\approx 1 / 2^{64}$, cực kỳ nhỏ. Nếu xảy ra va chạm, hậu quả chỉ là hai chi nhánh phải chờ khóa lẫn nhau một cách bảo thủ (False serialization), không làm hỏng tính toàn vẹn dữ liệu.
- **Nguy cơ bỏ qua khóa (Lock Bypassing):**
  - Quá trình tạo phiên kiểm kê `createStocktakeSession` (khi đọc snapshot tồn kho) **hoàn toàn không giữ Advisory Lock**.
  - Các thao tác chuyển trạng thái kiểm kê `SUBMIT`, `APPROVE` chỉ sử dụng `updateMany`, không giữ Advisory Lock.

### 2.4. Tất cả dòng BranchInventory có được khóa theo thứ tự thống nhất không?
- **KẾT QUẢ: CÓ — ÁP DỤNG THỨ TỰ BẢNG CHỮ CÁI TĂNG DẦN CỦA INGREDIENT ID.**
  - Hàm `lockBranchInventoryRows` trong `inventory-lock.helper.ts`:
    ```typescript
    const uniqueSortedIngredientIds = [...new Set(ingredientIds)].sort();
    // SELECT ... FOR UPDATE ORDER BY "ingredientId" ASC
    ```
  - Cả luồng nấu ăn BOM (`order.service.ts`) và luồng kiểm kê (`stocktake.service.ts`) đều sắp xếp danh sách mã nguyên liệu tăng dần trước khi khóa hàng.

### 2.5. Có luồng nào khóa nhiều bảng theo thứ tự ngược nhau không?
- **KẾT QUẢ: PHÁT HIỆN SỰ BẤT ĐỐI XỨNG KIẾN TRÚC (ASYMMETRIC LOCK ORDERING).**
  - Trong `server/src/modules/inventory/inventory.service.ts` (`createManualMovement`, dòng 105-128):
    1. Tiến trình thực thi `SELECT ... FROM "Ingredient" WHERE id = ... FOR UPDATE` (Khóa bảng danh mục `Ingredient` trước).
    2. Sau đó mới gọi `acquireBranchAdvisoryLock(tx, targetBranchId)`.
    3. Cuối cùng mới gọi `lockBranchInventoryRows` (Khóa bảng `BranchInventory`).
  - Trong khi đó, các luồng khác (`order.service.ts`, `purchase-order.service.ts`):
    1. Thu giữ Advisory Lock trước.
    2. Khóa trực tiếp `BranchInventory`.
    3. Không khóa `Ingredient`.
  - **Đánh giá rủi ro:** Dù hiện tại chưa có luồng nào khóa `BranchInventory` rồi mới khóa `Ingredient` (chưa tạo thành chu trình Deadlock trực tiếp), việc khóa bảng `Ingredient` trước khi thu giữ Advisory Lock tại `inventory.service.ts` là một điểm bất đối xứng cấu trúc cần được chuẩn hóa.

### 2.6. Operational Freeze có được kiểm tra bên trong transaction không?
- **KẾT QUẢ: CÓ (VERIFIED INSIDE TRANSACTION).**
  - Trong `order.service.ts` (dòng 393), `purchase-order.service.ts` (dòng 518), và `inventory.service.ts` (dòng 125):
    ```typescript
    await assertBranchNotFrozen(tx, branchId);
    ```
  - Lệnh kiểm tra được đặt ngay sau lệnh thu giữ Advisory Lock và cùng nằm trong khối `prisma.$transaction`. Điều này đảm bảo trạng thái đóng băng được đọc ở mức độ nhất quán `READ COMMITTED` dưới sự bảo vệ của khóa chi nhánh.

### 2.7. Có khả năng ghi tồn kho trong lúc phiên kiểm kê được tạo hoặc chuyển trạng thái không?
- **KẾT QUẢ: CÓ — TỒN TẠI KHOẢNG TRỐNG THỜI GIAN (TIME-OF-CHECK TO TIME-OF-USE GAP).**
  1. **Khi phiên ở trạng thái `DRAFT`:**
     - Hàm `createStocktakeSession` chụp snapshot số dư `systemQtySnapshot` bằng `prisma.branchInventory.findMany` (không có khóa FOR UPDATE).
     - Phiên được tạo với trạng thái ban đầu là `DRAFT`.
     - Hàm `assertBranchNotFrozen` chỉ chặn biến động kho khi phiên ở trạng thái `['COUNTING', 'SUBMITTED', 'APPROVED']`. Trạng thái `DRAFT` **không kích hoạt đóng băng**.
     - Do đó, trong khoảng thời gian từ khi tạo `DRAFT` đến khi nhân viên bắt đầu đếm (`COUNTING`), các đơn hàng nấu nướng hoặc nhập hàng vẫn được phép ghi vào kho, dẫn đến số dư thực tế có thể thay đổi so với `systemQtySnapshot` đã chụp.
  2. **Khi chuyển trạng thái `DRAFT` $\rightarrow$ `COUNTING`:**
     - Hàm `updateStocktakeItems` chuyển trạng thái sang `COUNTING` không giữ Advisory Lock chi nhánh. Nếu một đơn hàng bếp đang thực thi đồng thời ngay trước khoảnh khắc trạng thái được update trong DB, đơn hàng đó vẫn có thể lọt qua trước khi cờ Freeze bật lên.

---

## 3. ĐÁNH GIÁ KHOA HỌC VỀ TUYÊN BỐ "DEADLOCK DEFENSE"

### 3.1 Bằng chứng kiểm thử hiện có
- Test case `Scenario 1` trong `branch_inventory_e2e_acceptance.test.ts` và test case `2.3` trong `deep_verification_release.test.ts` đã kiểm thử 2 request đồng thời cạnh tranh cùng một mặt hàng nguyên liệu trên môi trường PostgreSQL 16 và xác nhận tính toàn vẹn (không âm kho, một request thành công, một request bị từ chối an toàn).
- Thử nghiệm trên đã chứng minh thuật toán sắp xếp `ingredientId` tăng dần phòng ngừa được Deadlock giữa các dòng trong cùng bảng `BranchInventory`.

### 3.2 Các trường hợp chưa được kiểm chứng (NOT VERIFIED)
- **Tình huống tương tranh đa chi nhánh (Cross-branch Transfer):** Chưa có kịch bản kiểm thử tải cao (Stress / Benchmark Test) cho trường hợp 2 chi nhánh đồng thời điều chuyển hàng qua lại cho nhau.
- **Tương tranh giữa Điều chỉnh thủ công và Đơn hàng Bếp:** Chưa có bài kiểm thử đồng thời giữa `inventory.service.ts` (khóa `Ingredient`) và `order.service.ts` (chỉ khóa `BranchInventory`).
- **KẾT LUẬN TUYÊN BỐ:** **TUYỆT ĐỐI KHÔNG TUYÊN BỐ DEADLOCK ĐƯỢC LOẠI TRỪ 100%.**
  - Hệ thống chỉ đạt trạng thái: **"Đã thiết kế cơ chế phòng vệ Deadlock cấp hàng bằng việc sắp xếp thứ tự khóa và Advisory Lock, nhưng việc loại trừ Deadlock toàn cục chưa được kiểm chứng đầy đủ trong mọi kịch bản tương tranh phức tạp (DEADLOCK ELIMINATION: PARTIALLY VERIFIED / NOT GLOBALLY PROVEN)".**

---

## 4. BẢNG TỔNG KẾT GIAO THỨC KHÓA TỒN KHO

| Tiêu chí giao thức | Trạng thái kỹ thuật | Đánh giá an toàn |
| :--- | :---: | :--- |
| Advisory Lock 64-bit cấp chi nhánh | **ÁP DỤNG TRÊN 4 DỊCH VỤ CHÍNH** | **ĐẠT** |
| Tính ổn định của Lock Key | **HASH MD5 DETERMINISTIC** | **ĐẠT** |
| Khóa dòng `BranchInventory` theo thứ tự | **ORDER BY ingredientId ASC** | **ĐẠT (Phòng vệ Deadlock cấp hàng)** |
| Kiểm tra Operational Freeze trong Transaction | **assertBranchNotFrozen(tx, ...)** | **ĐẠT** |
| Khoảng trống ghi kho lúc tạo DRAFT kiểm kê | **CÓ THỂ GHI TRONG DRAFT** | **CẢNH BÁO QUY TRÌNH** (Yêu cầu ngưng bếp trước khi tạo phiên) |
| Độc lập khóa giữa `Ingredient` và `BranchInventory`| **BẤT ĐỐI XỨNG TẠI INVENTORY.SERVICE** | **CẦN TỐI ƯU HÓA** |
| Kiểm chứng loại trừ Deadlock toàn cục | **CHƯA CHẠY BENCHMARK ĐA TIẾN TRÌNH** | **NOT VERIFIED (Chưa chứng minh 100%)** |

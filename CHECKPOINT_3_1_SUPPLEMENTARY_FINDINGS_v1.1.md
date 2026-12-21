# BÁO CÁO BỔ SUNG KIỂM TOÁN KIẾN TRÚC CHECKPOINT 3.1 (v1.1)
## SUPPLEMENTARY ARCHITECTURAL FINDINGS (F-09 ĐẾN F-14) & REVISED ROADMAP
### HƯƠNG VIỆT RMS — STRICTLY READ-ONLY ARCHITECTURAL AUDIT

**Dự án:** Hệ thống Quản lý Nhà hàng & Đặt bàn Trực tuyến Hương Việt  
**Phân hệ:** Quản lý Tồn kho Chi nhánh, Điều phối Bếp (KDS), Kiểm kê (Stocktake) & Báo cáo Dự báo (Forecast)  
**Tài liệu:** Báo cáo bổ sung độc lập giải quyết chuyên sâu các lỗ hổng kiến trúc từ `F-09` đến `F-14`  
**Thời điểm thực hiện:** 26/11/2026  
**Chế độ thực thi:** STRICTLY READ-ONLY (Không sửa code, không thay đổi schema, không chạy migration, không ghi database)  
**Mục tiêu tối thượng:** **Sửa tận gốc rễ kiến trúc tồn kho đa chi nhánh**, bảo đảm khi kích hoạt chức năng nhập hàng sẽ không làm phát sinh lỗi vỡ dây chuyền tại Bếp KDS, phân hệ kiểm kê, thực đơn khách hàng hay báo cáo tài chính.

---

## MỤC LỤC BÁO CÁO

1. [Phần I — Tóm Tắt Hiện Trạng & Sự Cần Thiết Của Báo Cáo Bổ Sung](#phan-i)
2. [Phần II — Bảng Tổng Hợp Lỗ Hổng Kiến Trúc Chuyên Sâu (F-09 Đến F-14)](#phan-ii)
3. [Phần III — Chi Tiết Bằng Chứng Mã Nguồn & Giải Pháp Dứt Điểm Từng Finding](#phan-iii)
   - [F-09: Rò Rỉ Kênh Realtime KDS Giữa Các Chi Nhánh (`room_kitchen`)](#f-09)
   - [F-10: Truy Vấn Món Bếp Không Phân Vùng Chi Nhánh (`getKitchenActiveItems`)](#f-10)
   - [F-11: Cơ Chế Bắt Lỗi Hết Hàng KDS Làm Treo Quy Trình Món Ăn](#f-11)
   - [F-12: Dự Báo Nhu Cầu AI Tính Trên Tồn Gộp Làm Ẩn Hiện Tượng Đứt Hàng Cục Bộ](#f-12)
   - [F-13: Thiếu Thực Thể Phiên Kiểm Kê Dẫn Đến Biến Động Kho Tự Do Mất Dấu Vết](#f-13)
   - [F-14: Thực Đơn QR & Khách Hàng Thiếu Cơ Chế Tự Động Hết Món Theo Chi Nhánh](#f-14)
4. [Phần IV — Lộ Trình Triển Khai Cập Nhật (Phân Tách Rõ Ràng Các Giai Đoạn)](#phan-iv)
5. [Phần V — Điều Kiện Cần & Đủ Trước Khi Phê Duyệt Checkpoint 3.1B](#phan-v)

---

<a name="phan-i"></a>
## PHẦN I — TÓM TẮT HIỆN TRẠNG & SỰ CẦN THIẾT CỦA BÁO CÁO BỔ SUNG

Trong báo cáo trước (`CHECKPOINT_3_1_BRANCH_INVENTORY_DESIGN_AUDIT.md`), chúng ta đã nhận diện 8 vấn đề nền tảng (từ `F-01` đến `F-08`), trong đó có 2 lỗi nghiêm trọng (`CRITICAL`):
- `F-04`: Màn hình kiểm kê lấy số đếm thực tế của 1 quán trừ đi tồn kho gộp toàn chuỗi.
- `F-05`: Bếp KDS nấu món tại Chi nhánh Quận 3 làm trừ tồn kho của Chi nhánh Quận 1.

Tuy nhiên, nếu chỉ dừng lại ở việc tạo bảng `BranchInventory` và sửa chức năng nhập hàng, hệ thống vẫn sẽ **sụp đổ dây chuyền trong vận hành thực tế** do 6 mắt xích kiến trúc còn lại (từ `F-09` đến `F-14`):
1. Bếp trưởng Chi nhánh Quận 1 vẫn sẽ nhìn thấy vé món và nhận chuông báo của Chi nhánh Quận 3 do kênh Socket.IO dùng chung một phòng `room_kitchen`.
2. Khi một chi nhánh hết hàng cục bộ, KDS ném ngoại lệ làm kẹt món ăn ở trạng thái chờ nấu vĩnh viễn mà phục vụ và khách hàng không hề hay biết.
3. Thuật toán dự báo AI tính trên tồn gộp sẽ báo "Kho an toàn" trong khi thực tế một chi nhánh đã cạn kiệt nguyên liệu.
4. Kiểm kê kho chỉ là thao tác chỉnh sửa delta tự do, không có biên bản lưu vết phiên kiểm kê.

Báo cáo này trích xuất chính xác từng dòng mã nguồn thực tế và đề xuất giải pháp kỹ thuật triệt để trước khi viết mã cho Checkpoint 3.1B.

---

<a name="phan-ii"></a>
## PHẦN II — BẢNG TỔNG HỢP LỖ HỔNG KIẾN TRÚC CHUYÊN SÂU (F-09 ĐẾN F-14)

| Mã | Phân hệ | Mức độ | Tên lỗ hổng kiến trúc | File & Dòng mã nguồn thực tế | Tác động vận hành | Checkpoint xử lý |
| :---: | :---: | :---: | :--- | :--- | :--- | :---: |
| **F-09** | **Realtime KDS** | **CRITICAL** | Kênh Socket.IO Bếp phát sóng chung toàn chuỗi (`room_kitchen`) không phân chia chi nhánh. | `server/src/realtime/socket.ts` (dòng 9, 166, 169)<br>`client/src/pages/KitchenKDSPage.tsx` (dòng 43) | Bếp Q1 nhận chuông và tải lại vé khi Q3 có đơn món mới; làm nhiễu loạn điều phối bếp. | **Checkpoint 3.2** |
| **F-10** | **Backend KDS** | **CRITICAL** | Truy vấn lấy danh sách món đang chế biến bỏ quên điều kiện lọc `branchId`. | `server/src/modules/orders/order.service.ts` (dòng 571–593) | Đầu bếp Q1 nhìn thấy và có thể bấm "Nấu/Xong" trên đơn món của khách đang ngồi tại Q3! | **Checkpoint 3.2** |
| **F-11** | **BOM / KDS** | **HIGH** | Ném lỗi `BadRequestError` khi hết hàng làm giao dịch KDS bị rollback cứng, treo vé món vô hạn. | `server/src/modules/orders/order.service.ts` (dòng 379–385)<br>`client/src/pages/KitchenKDSPage.tsx` (dòng 69–71) | Bếp không thể bấm chuyển món sang COOKING; phục vụ và khách không biết lý do; tắc nghẽn quầy bếp. | **Checkpoint 3.2** |
| **F-12** | **AI Forecast** | **HIGH** | Dự báo nhu cầu nguyên liệu và gợi ý mua hàng tính toán trên tồn gộp toàn chuỗi. | `server/src/modules/forecasts/forecast.service.ts` (dòng 258–284) | "Bù trừ ảo": Q3 dư thừa làm thuật toán kết luận không cần mua, trong khi Q1 đã đứt hàng hoàn toàn. | **Checkpoint 3.2** |
| **F-13** | **Stock Audit** | **HIGH** | Thiếu thực thể Phiên kiểm kê (`StocktakeSession`), chỉ có các lệnh điều chỉnh thẻ kho lẻ tẻ. | `client/src/components/inventory/StockAuditTab.tsx` (dòng 85–90)<br>`server/prisma/schema.prisma` | Không có biên bản kiểm kê chốt số dư; nhân viên có quyền tự do chỉnh sửa tồn kho không qua đối soát 4 mắt. | **Checkpoint 3.1B** |
| **F-14** | **Menu / QR** | **MEDIUM** | Thực đơn QR và đặt món online không có cơ chế tự động báo "Hết món" theo tồn kho chi nhánh. | `server/src/modules/menu/menu.service.ts` (dòng 13–35)<br>`client/src/pages/MenuPage.tsx` | Khách vẫn gọi được món dù tủ đông của chi nhánh đó đã hết sạch nguyên liệu chính. | **Checkpoint 3.2** |

---

<a name="phan-iii"></a>
## PHẦN III — CHI TIẾT BẰNG CHỨNG MÃ NGUỒN & GIẢI PHÁP DỨT ĐIỂM TỪNG FINDING

---

<a name="f-09"></a>
### 1. Finding F-09 (CRITICAL) — Rò Rỉ Kênh Realtime KDS Giữa Các Chi Nhánh

#### A. Bằng chứng mã nguồn thực tế
Tại `server/src/realtime/socket.ts`:
- Dòng 9: Khởi tạo danh sách phòng mặc định:
  ```typescript
  room_kitchen: ['CHEF', 'MANAGER', 'SUPER_ADMIN'],
  ```
- Dòng 165–170: Hàm phát sóng sự kiện bếp:
  ```typescript
  notifyNewKitchenItem(orderData: any) {
    io?.to('room_kitchen').emit('kitchen:new_item', orderData);
  }
  notifyKitchenItemUpdated(itemData: any) {
    io?.to('room_kitchen').emit('kitchen:item_updated', itemData);
  }
  ```
Tại `client/src/pages/KitchenKDSPage.tsx`:
- Dòng 42–44:
  ```typescript
  const socket = getSocket();
  socket.emit('join:room', 'room_kitchen');
  ```

#### B. Phân tích tác động nghiệp vụ
Hiện tại, cả Chi nhánh Quận 1 và Chi nhánh Quận 3 đều cùng tham gia vào một room Socket.IO duy nhất có tên `room_kitchen`. Khi một khách hàng tại Bàn B01 ở Quận 1 đặt thêm 1 đĩa "Bò Kho Tiêu", server phát sự kiện `kitchen:new_item` vào `room_kitchen`. Cả màn hình Bếp tại Quận 3 cũng phát chuông thông báo và kích hoạt gọi lại API `loadKitchenTickets()`.

#### C. Giải pháp triệt để tại Checkpoint 3.2
- Phân đoạn phòng Realtime theo mã chi nhánh:
  $$\text{Room Name} = \text{"room\_kitchen\_"} + \text{branchId}$$
- Khi client KDS kết nối: `socket.emit('join:room', \`room_kitchen_${user.branchId}\`);`
- Khi server bắn sự kiện:
  ```typescript
  notifyNewKitchenItem(branchId: string, orderData: any) {
    io?.to(`room_kitchen_${branchId}`).emit('kitchen:new_item', orderData);
  }
  notifyKitchenItemUpdated(branchId: string, itemData: any) {
    io?.to(`room_kitchen_${branchId}`).emit('kitchen:item_updated', itemData);
  }
  ```
  *(Super Admin có thể lắng nghe đồng thời cả 2 phòng).*

---

<a name="f-10"></a>
### 2. Finding F-10 (CRITICAL) — Truy Vấn Món Bếp Không Phân Vùng Chi Nhánh

#### A. Bằng chứng mã nguồn thực tế
Tại `server/src/modules/orders/order.service.ts` dòng 571–589:
```typescript
async getKitchenActiveItems() {
  try {
    const items = await prisma.orderItem.findMany({
      where: {
        status: { in: ['PENDING', 'COOKING', 'READY'] },
        order: {
          session: {
            status: { in: ['OPEN', 'PAYMENT_PENDING'] },
          },
        },
      },
      include: {
        order: {
          include: { session: { include: { table: true } } },
        },
        menuItem: true,
      },
      orderBy: { createdAt: 'asc' },
    });
    if (items.length > 0) return items;
...
```

#### B. Phân tích tác động nghiệp vụ
Hàm `getKitchenActiveItems()` hoàn toàn **không nhận tham số `branchId`** và câu lệnh Prisma `findMany` không có mệnh đề lọc theo `session.branchId`. 
Kết quả: Trên giao diện KDS, đầu bếp Quận 1 nhìn thấy toàn bộ danh sách vé món của cả Chi nhánh Quận 3. Nguy hiểm hơn, khi đầu bếp Q1 bấm nút "Bắt đầu nấu" hoặc "Hoàn tất món", hệ thống sẽ cập nhật trạng thái đơn hàng của khách đang ăn tại Quận 3 và trừ nhầm tồn kho!

#### C. Giải pháp triệt để tại Checkpoint 3.2
Nâng cấp hàm nhận bắt buộc `branchId` từ phiên đăng nhập của nhân viên bếp:
```typescript
async getKitchenActiveItems(branchId: string, userRole?: string) {
  const whereBranch = userRole === 'SUPER_ADMIN' && !branchId 
    ? {} 
    : { order: { session: { branchId } } };

  return await prisma.orderItem.findMany({
    where: {
      status: { in: ['PENDING', 'COOKING', 'READY'] },
      ...whereBranch,
      order: {
        session: {
          status: { in: ['OPEN', 'PAYMENT_PENDING'] },
          ...(branchId && { branchId }),
        },
      },
    },
    ...
  });
}
```

---

<a name="f-11"></a>
### 3. Finding F-11 (HIGH) — Cơ Chế Bắt Lỗi Hết Hàng KDS Làm Treo Vé Món

#### A. Bằng chứng mã nguồn thực tế
Tại `server/src/modules/orders/order.service.ts` dòng 379–385:
```typescript
// Ngăn chặn tồn kho âm (Kiểm tra lại sau khi đã giữ khóa hàng độc quyền)
if (Number(freshIng.currentStock) < neededQty) {
  throw new BadRequestError(
    `Nguyên liệu "${freshIng.name}" trong kho không đủ để chế biến món này (Tồn kho: ${freshIng.currentStock} ${freshIng.unit}, Cần: ${neededQty} ${freshIng.unit})`
  );
}
```
Tại `client/src/pages/KitchenKDSPage.tsx` dòng 69–71:
```typescript
} catch (err: any) {
  alert(err.message || 'Lỗi cập nhật trạng thái món ăn');
}
```

#### B. Phân tích tác động nghiệp vụ
Khi số tồn kho trên hệ thống nhỏ hơn lượng định lượng BOM cần thiết (có thể do thủ kho chậm ghi nhận phiếu nhận hàng, hoặc do sai lệch thực tế):
- Transaction bị `ROLLBACK` 100%.
- Trạng thái của món ăn **bị kẹt ở `PENDING`**, không thể chuyển sang `COOKING`.
- Phía giao diện KDS chỉ hiển thị một popup trình duyệt `alert()`. Vé món vẫn nằm nguyên trên màn hình bếp.
- Nhân viên phục vụ không hề nhận được tín hiệu cảnh báo để báo khách đổi món; đầu bếp cũng không thể bấm hoàn tất để giải phóng vé món.

#### C. Giải pháp triệt để tại Checkpoint 3.2
Thiết lập cơ chế xử lý 2 cấp độ (Policy Handling):
1. **Chế độ Nghiêm ngặt (Strict Policy - Mặc định):** Nếu không đủ nguyên liệu, hệ thống tự động gắn cờ món ăn `OUT_OF_STOCK_ALERT`, phát socket `kitchen:item_stock_depleted` về quầy Lễ tân / Thu ngân / Phục vụ bàn để nhân viên đến xin lỗi khách và hủy món có lý do chính đáng.
2. **Chế độ Ghi nhận Khẩn cấp (Emergency Kitchen Override):** Cho phép Quản lý Bếp bấm nút "Xác nhận nấu thực tế (Tồn kho thực còn hàng)". Hệ thống vẫn cho phép nấu, ghi nhận tồn kho âm tạm thời và tự động sinh bản ghi cảnh báo khẩn cấp `URGENT_STOCKTAKE_REQUIRED` yêu cầu kiểm kê ngay trong ca.

---

<a name="f-12"></a>
### 4. Finding F-12 (HIGH) — Dự Báo Nhu Cầu AI Tính Trên Tồn Gộp Toàn Chuỗi

#### A. Bằng chứng mã nguồn thực tế
Tại `server/src/modules/forecasts/forecast.service.ts` dòng 260–273:
```typescript
const realIngredients = await prisma.ingredient.findMany({
  take: 10,
  orderBy: { currentStock: 'asc' },
});

if (realIngredients.length > 0) {
  return realIngredients.map((ing) => {
    const stock = Number(ing.currentStock) || 0;
    const minStock = Number(ing.minStockAlert) || 10;
    const predictedNeed7Days = Math.round((minStock * 2.5) * 10) / 10;
    const suggestedPurchase = Math.max(0, Math.round((predictedNeed7Days - stock + minStock) * 10) / 10);
...
```

#### B. Phân tích tác động nghiệp vụ
Hàm `getIngredientDemandForecast` đọc thẳng từ bảng `Ingredient.currentStock`.
- **Hiện tượng "Bù trừ ảo" (Virtual Offset Fallacy):**
  - Giả sử Chi nhánh Quận 1 có tồn kho Thịt Bò = **0 kg** (đã đứt hàng).
  - Chi nhánh Quận 3 có tồn kho Thịt Bò = **40 kg** (rất dồi dào).
  - Tồn kho gộp trên `Ingredient.currentStock` = **40 kg**.
  - Ngưỡng cảnh báo `minStock` = 10 kg, nhu cầu 7 ngày = 25 kg.
  - Thuật toán AI tính: `suggestedPurchase = max(0, 25 - 40 + 10) = 0 kg`!
  - Kết quả: Báo cáo AI kết luận hệ thống đang ở mức an toàn tuyệt đối ("OPTIMAL"), đề xuất mua 0 kg! Thủ kho Quận 1 không hề biết để đặt hàng, khiến ngày hôm sau nhà hàng Quận 1 phải từ chối phục vụ toàn bộ các món bò.

#### C. Giải pháp triệt để tại Checkpoint 3.2
Tái cấu trúc module Forecast nhận tham số `branchId`:
- Đọc số liệu từ `BranchInventory` của chi nhánh đó.
- Tính toán gợi ý nhập hàng `suggestedPurchase` riêng biệt cho từng cơ sở.

---

<a name="f-13"></a>
### 5. Finding F-13 (HIGH) — Thiếu Thực Thể Phiên Kiểm Kê (`StocktakeSession`)

#### A. Bằng chứng mã nguồn thực tế
Tại `client/src/components/inventory/StockAuditTab.tsx` dòng 85–90:
```typescript
await onExecuteAdjustment({
  ingredientId: selectedIng.id,
  type: 'ADJUSTMENT',
  quantity: difference,
  reason: `[Biên bản kiểm kê] ${reason.trim()} (Tồn cũ: ${currentStock}, Thực tế: ${actualCount}) [${branchName}]`,
});
```
Trong `server/prisma/schema.prisma`: **Hoàn toàn không có bảng nào lưu trữ biên bản hoặc phiên kiểm kê kho.**

#### B. Phân tích tác động nghiệp vụ
Hiện tại, "Kiểm kê" chỉ là một form đơn giản trên giao diện Web, khi bấm lưu thì gọi ngay API `addStockMovement` sinh ra một dòng thẻ kho `ADJUSTMENT` đơn lẻ.
- Không có biên bản kiểm kê tập trung để chốt số liệu toàn bộ kho tại một thời điểm.
- Không có quy trình phê duyệt 4 mắt (Thủ kho kiểm đếm $\to$ Quản lý thẩm tra và ký duyệt).
- Bất kỳ ai có quyền `inventory.adjust` đều có thể tự ý gõ số lượng và bấm điều chỉnh từng nguyên liệu tùy ý mà không thể kiểm toán lại danh sách nguyên liệu đã đếm trong ca đó.

#### C. Giải pháp triệt để tại Checkpoint 3.1B
Bổ sung mô hình thực thể Kiểm kê chuẩn mực vào `schema.prisma`:
```prisma
enum StocktakeStatus {
  DRAFT               // Đang kiểm đếm
  SUBMITTED           // Đã nộp chờ quản lý duyệt
  APPROVED            // Quản lý đã duyệt và chốt số dư
  CANCELLED           // Hủy phiên kiểm kê
}

model StocktakeSession {
  id           String          @id @default(uuid())
  code         String          @unique // KK-HVQ1-202611-001
  branchId     String
  status       StocktakeStatus @default(DRAFT)
  notes        String?
  startedAt    DateTime        @default(now())
  completedAt  DateTime?
  createdById  String
  approvedById String?
  approvedAt   DateTime?

  branch       Branch          @relation(fields: [branchId], references: [id], onDelete: Restrict)
  createdBy    User            @relation("StocktakeCreatedBy", fields: [createdById], references: [id], onDelete: Restrict)
  approvedBy   User?           @relation("StocktakeApprovedBy", fields: [approvedById], references: [id], onDelete: SetNull)
  items        StocktakeItem[]

  @@index([branchId, status])
}

model StocktakeItem {
  id             String           @id @default(uuid())
  stocktakeId    String
  ingredientId   String
  systemStock    Decimal          @db.Decimal(14, 4) // Tồn hệ thống tại thời điểm kiểm kê
  actualStock    Decimal          @db.Decimal(14, 4) // Số thực đếm tại kho
  difference     Decimal          @db.Decimal(14, 4) // actualStock - systemStock
  costPrice      Decimal          @db.Decimal(14, 2) // Giá vốn tại thời điểm kiểm kê
  varianceAmount Decimal          @db.Decimal(14, 2) // difference * costPrice
  reason         String?

  stocktake      StocktakeSession @relation(fields: [stocktakeId], references: [id], onDelete: Cascade)
  ingredient     Ingredient       @relation(fields: [ingredientId], references: [id], onDelete: Restrict)

  @@unique([stocktakeId, ingredientId])
}
```

---

<a name="f-14"></a>
### 6. Finding F-14 (MEDIUM) — Thực Đơn QR Thiếu Cơ Chế Tự Động Hết Món Theo Chi Nhánh

#### A. Bằng chứng mã nguồn thực tế
Tại `server/src/modules/menu/menu.service.ts` dòng 13–35 và `server/prisma/schema.prisma` dòng 320:
- Bảng `MenuItem` chỉ có trường cờ tĩnh: `isAvailable Boolean @default(true)`.
- Hàm `getItems()` chỉ lọc: `where: { isActive: true, isAvailable: true }`.

#### B. Phân tích tác động nghiệp vụ
Cờ `isAvailable` là trạng thái thủ công toàn chuỗi. Nếu quản lý tắt món thì tắt cả 2 cơ sở.
Ngược lại, nếu nguyên liệu "Tôm Sú" tại Chi nhánh Quận 1 đã hết sạch (`BranchInventory.currentStock = 0`), nhưng món "Tôm Sú Nướng Muối Ớt" vẫn bật `isAvailable: true` trên thực đơn QR. Khách ngồi tại bàn Quận 1 quét mã đặt món thành công $\to$ Đơn gửi vào Bếp $\to$ Bếp bấm nấu bị vướng lỗi `F-11` (Hết hàng). Nhân viên phải ra tận bàn giải thích và xin lỗi khách.

#### C. Giải pháp triệt để tại Checkpoint 3.2
Xây dựng hàm tính toán độ khả dụng động theo chi nhánh:
$$\text{Món khả dụng tại Chi nhánh} \iff \forall \text{RecipeItem}: \text{BranchInventory.currentStock} \ge \text{quantityNeeded}$$
Khi khách truy cập thực đơn tại bàn của Chi nhánh nào, hệ thống tự động gán nhãn `Tạm ngưng phục vụ tại chi nhánh này` nếu thiếu nguyên liệu cấu thành.

---

<a name="phan-iv"></a>
## PHẦN IV — LỘ TRÌNH TRIỂN KHAI CẬP NHẬT (REVISED ROADMAP)

Để bảo đảm khắc phục tận gốc rễ kiến trúc tồn kho mà không gây gián đoạn hệ thống và không phát sinh lỗi ở KDS hay Báo cáo, lộ trình chuẩn hóa gồm 5 giai đoạn:

```
┌────────────────────────────────────────────────────────────────────────┐
│ GIAI ĐOẠN 1: FOUNDATION (ĐÃ HOÀN TẤT 100% VÀ KIỂM TOÁN PASS)          │
│ • Checkpoint 2.1A: Schema PO/Receipt, CRUD, State Machine, 0 stock diff│
│ • Checkpoint 3.1: Kiểm toán kiến trúc & Bổ sung F-09 đến F-14          │
└──────────────────────────────────┬─────────────────────────────────────┘
                                   │
                                   ▼
┌────────────────────────────────────────────────────────────────────────┐
│ GIAI ĐOẠN 2: BRANCH INVENTORY FOUNDATION (CHECKPOINT 3.1B)             │
│ • Thêm model BranchInventory vào schema.prisma                         │
│ • Nâng cấp InventoryMovement (thêm branchId nullable)                  │
│ • Thêm thực thể StocktakeSession & StocktakeItem (Khắc phục F-13)      │
│ • Thực hiện kiểm kê ban đêm tại HV-Q1 và HV-Q3                         │
│ • Ghi nhận số dư đầu kỳ OPENING_BALANCE độc lập từng quán             │
└──────────────────────────────────┬─────────────────────────────────────┘
                                   │
                                   ▼
┌────────────────────────────────────────────────────────────────────────┐
│ GIAI ĐOẠN 3: RECEIPT TRANSACTION & CONCURRENCY (CHECKPOINT 2.1B)       │
│ • Xây dựng Idempotency Key chống lặp đợt nhận hàng                     │
│ • Khóa độc quyền SELECT ... FOR UPDATE trên BranchInventory            │
│ • Sắp xếp thứ tự khóa hàng tăng dần triệt tiêu Deadlock                │
│ • Chặn tuyệt đối over-delivery (receivedQty <= expectedQty)            │
│ • Tính giá vốn bình quân gia quyền di động (MAC) theo từng chi nhánh   │
└──────────────────────────────────┬─────────────────────────────────────┘
                                   │
                                   ▼
┌────────────────────────────────────────────────────────────────────────┐
│ GIAI ĐOẠN 4: FULL SYSTEM INTEGRATION (CHECKPOINT 3.2)                  │
│ • Chuyển trừ kho BOM sang BranchInventory theo order.session.branchId  │
│ • Cô lập phòng Socket.IO KDS theo chi nhánh: room_kitchen_{branchId}   │
│   (Khắc phục F-09)                                                     │
│ • Lọc danh sách vé bếp active theo branchId (Khắc phục F-10)          │
│ • Xử lý chính sách hết hàng KDS không làm treo vé (Khắc phục F-11)    │
│ • Dự báo AI tính toán theo từng chi nhánh (Khắc phục F-12)             │
│ • Tự động gắn nhãn hết món trên thực đơn QR (Khắc phục F-14)           │
│ • Kích hoạt nhận hàng từ PO Receipt ghi tăng BranchInventory           │
└──────────────────────────────────┬─────────────────────────────────────┘
                                   │
                                   ▼
┌────────────────────────────────────────────────────────────────────────┐
│ GIAI ĐOẠN 5: FRONTEND MIGRATION & LOCALSTORAGE CLEANUP (CHECKPOINT 2.2)│
│ • Chuyển giao diện PurchaseOrdersTab từ localStorage sang gọi API DB   │
│ • Chạy Migration Wizard 5 bước (PO COMPLETED cũ chỉ nạp chứng từ)     │
│ • Sao lưu an toàn JSON cũ trước khi xóa key hoạt động                  │
└────────────────────────────────────────────────────────────────────────┘
```

---

<a name="phan-v"></a>
## PHẦN V — ĐIỀU KIỆN CẦN & ĐỦ TRƯỚC KHI PHÊ DUYỆT CHECKPOINT 3.1B

Trước khi viết mã triển khai Checkpoint 3.1B, Ban Quản Trị cần chuẩn bị và phê duyệt:
1. **Chấp thuận bổ sung mô hình `StocktakeSession`:** Đồng ý đưa `StocktakeSession` và `StocktakeItem` vào `schema.prisma` để có chứng từ kiểm kê chính thống thay vì form điều chỉnh delta tự do.
2. **Kế hoạch nhân sự kiểm đếm thực địa:** Chỉ định Thủ kho và Quản lý cơ sở tại HV-Q1 và HV-Q3 sẵn sàng thực hiện đếm thực tế sau ca tối để nạp số dư đầu kỳ.
3. **Giữ nguyên trạng thái READ-ONLY:** Tiếp tục bảo vệ nguyên vẹn mã nguồn và database cho đến khi nhận được lệnh triển khai Checkpoint 3.1B.

---
**Kiểm toán viên:** Hệ thống Kiểm toán Độc lập Antigravity  
**Trạng thái hành động:** HOÀN TẤT BÁO CÁO BỔ SUNG CHECKPOINT 3.1 (v1.1). DỪNG LẠI HOÀN TOÀN.  
*Sẵn sàng chờ Ban Quản Trị xem xét và phê duyệt Checkpoint 3.1B.*

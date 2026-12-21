# BÁO CÁO NGHIỆM THU BẢN VÁ INVENTORY BUGFIX v1.1 — FRONTEND CLEANUP

**Dự án:** Hệ thống Quản lý Nhà hàng & Đặt bàn Trực tuyến Hương Việt  
**Phân hệ:** Quản lý kho nguyên liệu (`/inventory`)  
**Phiên bản:** v1.1 — Frontend Cleanup  
**Thời gian hoàn thành:** 25/11/2026  
**Trạng thái:** ✅ **HOÀN TẤT & SẴN SÀNG NGHIỆM THU**

---

## 1. TÓM TẮT ĐIỀU HÀNH

Sau đợt kiểm toán độc lập [INVENTORY_FINAL_ACCEPTANCE_AUDIT.md](file:///e:/Hệ%20thống%20quản%20lý%20nhà%20hàng%20và%20đặt%20bàn%20trực%20tuyến/docs/INVENTORY_FINAL_ACCEPTANCE_AUDIT.md), toàn bộ 4 lỗi dữ liệu frontend và 1 thiếu sót chốt chặn kiểm thực số lượng nhận hàng đã được xử lý triệt để trong bản vá **v1.1**:

1. **Loại bỏ hoàn toàn phiếu nhập mẫu hardcode (`po-sample-01`)**: Khởi tạo mảng rỗng `[]` khi chưa có phiếu nhập; tự động dọn sạch bản ghi mẫu cũ nếu có trong cache, không xóa tùy tiện dữ liệu người dùng tạo thật.
2. **Khắc phục số đếm phiếu nhập chờ xử lý**: Thay thế giá trị tĩnh `'0'` bằng biến tính toán thực tế `pendingOrdersCount` từ danh sách các phiếu có trạng thái `DRAFT`, `SUBMITTED`, hoặc `APPROVED`.
3. **Loại bỏ giới hạn tra cứu BOM (`slice(0, 30)`)**: Duyệt toàn bộ 100% món ăn trong thực đơn bằng cơ chế chunking `Promise.all` (batch size = 10) để bảo đảm không bỏ sót bất kỳ công thức nào dùng nguyên liệu đang tra cứu, đồng thời giữ tốc độ phản hồi nhanh.
4. **Loại bỏ giới hạn bộ lọc thẻ kho (`slice(0, 50)`)**: Hiển thị toàn bộ danh sách nguyên liệu trong dropdown lọc thẻ kho thay vì giới hạn 50 mục.
5. **Chặn số lượng thực nhận vượt quá số lượng đặt hàng (`0 <= receivedQty <= expectedQty`)**: Bổ sung validation cả ở giao diện (input `max`, cảnh báo chữ đỏ trực quan inline) và hàm xử lý ghi sổ `handleConfirmReceive` (chặn submit, vô hiệu hóa nút bấm khi số lượng không hợp lệ).

Toàn bộ quá trình tuân thủ nghiêm ngặt nguyên tắc: **Chỉ sửa 5 file frontend được chỉ định**, không thay đổi backend, không đổi database schema, không chạy migration, không tác động tới `restaurant_db`.

---

## 2. ĐỐI CHIẾU CHI TIẾT 5 LỖI ĐÃ KHẮC PHỤC

### B1. Loại bỏ dữ liệu mẫu `po-sample-01` (`PO-202611-001`)
- **File thực hiện:** [client/src/pages/InventoryPage.tsx](file:///e:/Hệ%20thống%20quản%20lý%20nhà%20hàng%20và%20đặt%20bàn%20trực%20tuyến/client/src/pages/InventoryPage.tsx#L52-L66)
- **Hiện trạng trước sửa:** State `purchaseOrders` trả về mảng cứng chứa `po-sample-01` khi `localStorage` rỗng.
- **Giải pháp xử lý:**
  - Khởi tạo fallback mặc định là `[]`.
  - Nếu `localStorage` đã tồn tại dữ liệu trước đó, lọc bỏ bản ghi `po-sample-01` tự động và giữ lại 100% phiếu nhập do người dùng lập.
  - Khi chưa có phiếu nào, hiển thị giao diện trạng thái rỗng tự nhiên (`Empty State`) với hướng dẫn "Bấm 'Tạo phiếu nhập mới' để bắt đầu quy trình nhập nguyên liệu cho kho".

```tsx
// client/src/pages/InventoryPage.tsx
const [purchaseOrders, setPurchaseOrders] = useState<PurchaseOrderRecord[]>(() => {
  try {
    const saved = localStorage.getItem('hv_purchase_orders');
    if (saved) {
      const parsed = JSON.parse(saved);
      if (Array.isArray(parsed)) {
        return parsed.filter((p: any) => p.id !== 'po-sample-01');
      }
    }
  } catch {
    // Ignore parse error
  }
  return [];
});
```

---

### B2. Khắc phục số đếm phiếu nhập chờ xử lý tại Tab Tổng quan
- **File thực hiện:** 
  - [client/src/components/inventory/InventoryOverviewTab.tsx](file:///e:/Hệ%20thống%20quản%20lý%20nhà%20hàng%20và%20đặt%20bàn%20trực%20tuyến/client/src/components/inventory/InventoryOverviewTab.tsx#L15-L45)
  - [client/src/pages/InventoryPage.tsx](file:///e:/Hệ%20thống%20quản%20lý%20nhà%20hàng%20và%20đặt%20bàn%20trực%20tuyến/client/src/pages/InventoryPage.tsx#L389-L398)
- **Hiện trạng trước sửa:** Thẻ KPI "Phiếu nhập chờ xử lý" hiển thị hardcode `{loading ? '...' : '0'}`.
- **Giải pháp xử lý:**
  - Bổ sung prop `purchaseOrders?: PurchaseOrderRecord[]` vào `InventoryOverviewTabProps`.
  - Tính toán động:
    ```tsx
    const pendingOrdersCount = purchaseOrders.filter((o) =>
      ['DRAFT', 'SUBMITTED', 'APPROVED'].includes(o.status)
    ).length;
    ```
  - Hiển thị `{loading ? '...' : pendingOrdersCount}` trên thẻ KPI.
  - Truyền `purchaseOrders={purchaseOrders}` từ `InventoryPage.tsx`.

---

### B3. Loại bỏ giới hạn tra cứu BOM (`slice(0, 30)`)
- **File thực hiện:** [client/src/components/inventory/IngredientDetailModal.tsx](file:///e:/Hệ%20thống%20quản%20lý%20nhà%20hàng%20và%20đặt%20bàn%20trực%20tuyến/client/src/components/inventory/IngredientDetailModal.tsx#L55-L87)
- **Hiện trạng trước sửa:** Vòng lặp chỉ duyệt `allItems.slice(0, 30)`, bỏ rơi hơn 20 món ăn sau đó.
- **Giải pháp xử lý:**
  - Loại bỏ hoàn toàn `.slice(0, 30)`.
  - Áp dụng kỹ thuật batching với `batchSize = 10` chạy qua `Promise.all` để kiểm tra toàn bộ 100% món ăn trong thực đơn mà không làm nghẽn kết nối mạng hay chậm giao diện.

```tsx
// client/src/components/inventory/IngredientDetailModal.tsx
const batchSize = 10;
for (let i = 0; i < allItems.length; i += batchSize) {
  const chunk = allItems.slice(i, i + batchSize);
  await Promise.all(
    chunk.map(async (item) => {
      try {
        const recipes = await api.getMenuItemRecipes(item.id);
        const found = recipes.find(
          (r: any) => r.ingredientId === ingredient.id || r.ingredientCode === ingredient.code
        );
        if (found) {
          matches.push({
            id: item.id,
            name: item.name,
            code: item.code,
            quantityNeeded: Number(found.quantityNeeded || 0),
            unit: found.unit || ingredient.unit,
          });
        }
      } catch {
        // Ignore recipe fetch errors per item
      }
    })
  );
}
```

---

### B4. Loại bỏ giới hạn 50 nguyên liệu trong bộ lọc Thẻ kho
- **File thực hiện:** [client/src/components/inventory/InventoryMovementsTab.tsx](file:///e:/Hệ%20thống%20quản%20lý%20nhà%20hàng%20và%20đặt%20bàn%20trực%20tuyến/client/src/components/inventory/InventoryMovementsTab.tsx#L123-L129)
- **Hiện trạng trước sửa:** Dropdown lọc nguyên liệu dùng `{ingredients.slice(0, 50).map(...)}`, chỉ cho phép lọc 50/376 nguyên liệu.
- **Giải pháp xử lý:**
  - Loại bỏ `.slice(0, 50)`.
  - Hiển thị đầy đủ `{ingredients.map((ing) => (...))}`, đảm bảo mọi nguyên liệu trong kho đều có thể được chọn để tra cứu sổ thẻ kho chi tiết.

---

### C. Chặn số lượng thực nhận vượt quá số lượng đặt hàng
- **File thực hiện:** [client/src/components/inventory/PurchaseOrdersTab.tsx](file:///e:/Hệ%20thống%20quản%20lý%20nhà%20hàng%20và%20đặt%20bàn%20trực%20tuyến/client/src/components/inventory/PurchaseOrdersTab.tsx#L93-L135)
- **Hiện trạng trước sửa:** Ô nhập số lượng thực nhận không có chặn trần `max`, hàm `handleConfirmReceive` không kiểm tra điều kiện `receivedQty <= expectedQty`.
- **Giải pháp xử lý:**
  1. **Chặn trên giao diện (UI Guard):**
     - Thêm thuộc tính `min="0"` và `max={item.expectedQty}` vào thẻ `<input>`.
     - Cảnh báo viền đỏ `#C73535` và thông báo inline màu đỏ ngay dưới ô nhập:
       - `Vượt quá SL đặt ({item.expectedQty})` nếu `curReceived > item.expectedQty`.
       - `Không được < 0` nếu `curReceived < 0`.
  2. **Chặn logic xác nhận (Logic Guard):**
     - Thêm `hasInvalidReceivedQty` memoized để vô hiệu hóa nút bấm **"Xác nhận nhận hàng & Ghi tăng tồn kho"** (`disabled={hasInvalidReceivedQty}`).
     - Thêm vòng lặp kiểm toán chặt chẽ trong `handleConfirmReceive`:
       ```tsx
       for (const item of order.items) {
         const rec = Number(receivedQtyMap[item.ingredientId] ?? item.expectedQty);
         if (isNaN(rec) || rec < 0) {
           setActionError(`Số lượng thực nhận của "${item.name}" không hợp lệ (không được nhỏ hơn 0).`);
           return;
         }
         if (rec > item.expectedQty) {
           setActionError(
             `Số lượng thực nhận của "${item.name}" (${rec} ${item.unit}) không được vượt quá số lượng đặt (${item.expectedQty} ${item.unit}).`
           );
           return;
         }
       }
       ```

---

## 3. ĐỐI CHIẾU DANH SÁCH FILE SỬA ĐỔI (STRICT SCOPE AUDIT)

| STT | Đường dẫn File | Phạm vi thay đổi | Trạng thái |
|:---:|:---|:---|:---:|
| 1 | `client/src/pages/InventoryPage.tsx` | Xóa fallback `po-sample-01`, truyền `purchaseOrders` cho tab Tổng quan | ✅ ĐÚNG PHẠM VI |
| 2 | `client/src/components/inventory/InventoryOverviewTab.tsx` | Đếm động `pendingOrdersCount` (`DRAFT`, `SUBMITTED`, `APPROVED`) | ✅ ĐÚNG PHẠM VI |
| 3 | `client/src/components/inventory/IngredientDetailModal.tsx` | Xóa `slice(0, 30)`, duyệt 100% menu items qua batching | ✅ ĐÚNG PHẠM VI |
| 4 | `client/src/components/inventory/InventoryMovementsTab.tsx` | Xóa `slice(0, 50)`, hiển thị đủ 376 nguyên liệu trong bộ lọc | ✅ ĐÚNG PHẠM VI |
| 5 | `client/src/components/inventory/PurchaseOrdersTab.tsx` | Ràng buộc `0 <= receivedQty <= expectedQty`, cảnh báo inline, chặn submit | ✅ ĐÚNG PHẠM VI |

**Kiểm tra tính nguyên vẹn hệ thống:**
- ❌ **Không có bất kỳ file Backend nào bị sửa đổi** trong đợt này.
- ❌ **Không có file Prisma schema hoặc Migration nào được tạo ra**.
- ❌ **Không có lệnh Git commit, push, reset hay clean nào được thực thi**.

---

## 4. KẾT QUẢ BUILD & KIỂM THỬ

### 4.1. TypeScript & Client Build
```bash
npm run build:client
```
- **Kết quả:** `✓ built in 15.59s` — **PASS 100%**
- **TypeScript:** 0 lỗi compilation.
- **Bundle Chunks:** Tất cả 37 chunks (bao gồm `InventoryPage-C9t9cuD3.js` 104.70 kB) biên dịch thành công hoàn hảo.

### 4.2. Database & Server Isolation Test
```bash
npm run test:server -- tests/bom_inventory_lifecycle.test.ts
```
- **DB Guard output:** `🛡️ [VITEST DB ISOLATION GUARD] Test runner active DB: postgresql://postgres:****@localhost:5432/restaurant_test_db?schema=public`
- **Kết quả:** `12 passed (12/12 tests PASS) - Duration: 2.01s`
- **An toàn CSDL:** CSDL sản xuất `restaurant_db` có độ lệch delta = 0 (an toàn tuyệt đối).

---

## 5. KẾT LUẬN & KIẾN NGHỊ BƯỚC TIẾP THEO

Bản vá **INVENTORY BUGFIX v1.1 — FRONTEND CLEANUP** đã giải quyết dứt điểm các lỗi hiển thị, lọc dữ liệu và chốt chặn an toàn số lượng nhập kho phía client. 

### Bước tiếp theo đề xuất:
Chuyển sang **GIAI ĐOẠN 2: THIẾT KẾ & LƯU TRỮ BACKEND / POSTGRESQL CHO PHIẾU NHẬP KHO & ĐA CHI NHÁNH**:
1. Thiết kế model `PurchaseOrder` & `PurchaseOrderItem` trong Prisma schema và áp dụng migration có kiểm soát.
2. Xây dựng API giao dịch nguyên tử (`$transaction`) cho thao tác nhận hàng: cập nhật trạng thái phiếu nhập + ghi tăng tồn kho + tạo bản ghi `InventoryMovement` loại `IMPORT` trong cùng một transaction.
3. Đánh giá và bổ sung `branchId` cho `Ingredient` & `InventoryMovement` để phân định kho độc lập giữa các chi nhánh nhà hàng.

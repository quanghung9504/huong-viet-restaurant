# CHECKPOINT 4.2 — DATABASE EVIDENCE REPORT
## BẰNG CHỨNG DỮ LIỆU THỰC NGHIỆM TRÍCH XUẤT TỪ CƠ SỞ DỮ LIỆU VẬT LÝ

- **Dự án:** Hệ thống Quản lý Nhà hàng & Đặt bàn Trực tuyến Hương Việt RMS
- **Cơ sở dữ liệu vật lý:** `restaurant_test_db` (PostgreSQL 5432)
- **Thời gian trích xuất:** 2026-11-28 20:14:00 ICT
- **Trạng thái an toàn:** **STRICT READ-ONLY ON PRODUCTION — DỮ LIỆU ĐƯỢC LƯU HOÀN TOÀN TRÊN TEST DB**

---

### 1. BẢNG TỔNG HỢP CÁC BẢN GHI DỮ LIỆU NGHIỆM THU

| Thực thể dữ liệu | Mã / ID Bản ghi | Trạng thái vật lý | Ghi chú nghiệp vụ |
| :--- | :--- | :--- | :--- |
| **Reservation** | `RES-202611-6067` | `CHECKED_IN` | Khách đặt bàn trực tuyến, đã tiếp đón tại quầy |
| **RestaurantTable** | Bàn `B04` (`4dddc2b8-...`) | `AVAILABLE` | Vòng đời: `AVAILABLE` → `OCCUPIED` → `CLEANING` → `AVAILABLE` |
| **ServiceSession** | `f36dded0-0467-4c88-a100-72e5668b268a` | `CLOSED` | Phiên phục vụ mở lúc 13:06, đóng lúc 13:12 sau thanh toán |
| **Order & Items** | `ORD-172224` | `SERVED` (3 món) | Món ăn chế biến tại bếp và phục vụ lên bàn |
| **PurchaseOrder** | `PO-202611-0128` | `COMPLETED` | Phiên nhập hàng 20 đơn vị từ NCC, Quản lý duyệt |
| **PO Receipt** | `REC-PO-202611-0128-01` | `DELIVERED` | Phiếu giao hàng `DN-424466`, tăng kho +20 đơn vị |
| **StocktakeSession** | `STK-202611-0058` | `POSTED` | Phiên kiểm kê kho, kiểm soát 4 mắt hai cấp độ, Super Admin chốt sổ |
| **Invoice** | `INV-565888` | `PAID` | Tiền món 360k, VAT 8% (28.8k), giảm voucher 50k, tổng thu 356.8k |
| **Payment** | `pay-idem-1795871565875` | `COMPLETED` | Thanh toán tiền mặt (CASH), cơ chế Idempotency chống trừ trùng |

---

### 2. CHI TIẾT BẰNG CHỨNG DỮ LIỆU TỪNG PHÂN HỆ

#### 2.1. Đặt bàn & Phiên phục vụ (Reservation & Service Session)
- **Bản ghi Đặt bàn (`Reservation`):**
  ```json
  {
    "id": "1ea6fc46-4079-4d8b-9102-fbd2361b5115",
    "reservationCode": "RES-202611-6067",
    "branchId": "branch-001",
    "tableId": "4dddc2b8-4f1d-4ff1-b41d-903f14a4fee6",
    "guestName": "Nguyễn Văn Khách",
    "guestPhone": "0901000008",
    "guestCount": 4,
    "reservationTime": "2026-12-09T12:00:00.000Z",
    "status": "CHECKED_IN",
    "checkedInAt": "2026-11-28T13:06:12.203Z"
  }
  ```

- **Bản ghi Phiên phục vụ (`ServiceSession`):**
  ```json
  {
    "id": "f36dded0-0467-4c88-a100-72e5668b268a",
    "branchId": "branch-001",
    "tableId": "4dddc2b8-4f1d-4ff1-b41d-903f14a4fee6",
    "reservationId": "1ea6fc46-4079-4d8b-9102-fbd2361b5115",
    "openedById": "113da38c-b0e4-40cf-af01-688e84371e95",
    "status": "CLOSED",
    "guestCount": 4,
    "openedAt": "2026-11-28T13:06:12.208Z",
    "closedAt": "2026-11-28T13:12:45.913Z"
  }
  ```

- **Trạng thái bàn B04 (`RestaurantTable`):**
  ```json
  {
    "id": "4dddc2b8-4f1d-4ff1-b41d-903f14a4fee6",
    "code": "B04",
    "branchId": "branch-001",
    "capacity": 6,
    "status": "AVAILABLE",
    "updatedAt": "2026-11-28T13:12:45.945Z"
  }
  ```

---

#### 2.2. Đơn gọi món & Món ăn (Order & OrderItems)
```json
{
  "id": "38025a7b-c522-480e-816f-e6de2467420d",
  "orderNumber": "ORD-172224",
  "sessionId": "f36dded0-0467-4c88-a100-72e5668b268a",
  "status": "SERVED",
  "totalEstimatedAmount": "360000",
  "orderItems": [
    {
      "id": "8a13be20-4655-483e-b19a-ec33e884cddb",
      "itemName": "Món Rau Xào Test Phế Phẩm",
      "itemPrice": "60000",
      "quantity": 1,
      "status": "SERVED",
      "cookingStartedAt": "2026-11-28T13:06:12.375Z",
      "readyAt": "2026-11-28T13:06:12.405Z",
      "servedAt": "2026-11-28T13:06:12.423Z"
    },
    {
      "id": "a42c69bd-12c4-4db5-9a8b-49196731c413",
      "itemName": "Món Hải Sản Rang Muối Test Concurrency",
      "itemPrice": "200000",
      "quantity": 1,
      "status": "SERVED",
      "cookingStartedAt": "2026-11-28T13:06:12.437Z",
      "readyAt": "2026-11-28T13:06:12.460Z",
      "servedAt": "2026-11-28T13:06:12.472Z"
    },
    {
      "id": "7da1c792-42e6-4d5a-ab65-8680790b6d6d",
      "itemName": "Món Thử Nghiệm Rollback",
      "itemPrice": "100000",
      "quantity": 1,
      "status": "SERVED",
      "readyAt": "2026-11-28T13:06:12.506Z",
      "servedAt": "2026-11-28T13:06:12.518Z"
    }
  ]
}
```

---

#### 2.3. Quản lý kho & Bút toán sổ cái (Inventory & Movements)
1. **Bút toán khấu trừ kho nấu bếp (`EXPORT_RECIPE`):**
   ```json
   {
     "id": "192b1ac4-c30c-432c-bbd3-ee307252b922",
     "ingredientId": "f76887c5-112e-46be-9752-c48cd1e1cd91",
     "branchId": "branch-001",
     "type": "EXPORT_RECIPE",
     "quantity": "-1",
     "balanceBefore": "7",
     "balanceAfter": "6",
     "reason": "Xuất kho chế biến món Món Rau Xào Test Phế Phẩm (x1) cho đơn ORD-172224",
     "referenceType": "ORDER_BOM",
     "referenceId": "order-item:8a13be20-4655-483e-b19a-ec33e884cddb:f76887c5-112e-46be-9752-c48cd1e1cd91",
     "createdAt": "2026-11-28T13:06:12.384Z"
   }
   ```

2. **Bút toán tiếp nhận hàng mua (`IMPORT`):**
   ```json
   {
     "id": "e5be754d-edb4-4ec4-b3be-a9b871765b75",
     "ingredientId": "21fdaf87-94c3-45f1-af30-719b11917a74",
     "branchId": "branch-001",
     "type": "IMPORT",
     "quantity": "20",
     "balanceBefore": "11",
     "balanceAfter": "31",
     "unitPrice": "50000",
     "reason": "Nhập kho từ phiếu mua hàng PO-202611-0128 [Đợt REC-PO-202611-0128-01]",
     "referenceType": "PURCHASE_RECEIPT",
     "referenceId": "f148dc1e-83f5-4464-a2bb-47f60f8644fa",
     "createdAt": "2026-11-28T13:10:24.509Z"
   }
   ```

3. **Bút toán cân chỉnh kiểm kê (`ADJUSTMENT`):**
   ```json
   {
     "id": "060d4da1-081e-450f-9f76-cba7b301c272",
     "ingredientId": "21fdaf87-94c3-45f1-af30-719b11917a74",
     "branchId": "branch-001",
     "type": "ADJUSTMENT",
     "quantity": "-21",
     "balanceBefore": "31",
     "balanceAfter": "10",
     "reason": "Điều chỉnh kiểm kê phiên STK-202611-0058 [-21 kg]",
     "referenceType": "STOCKTAKE",
     "referenceId": "ca300e86-a7c2-40f1-ae6a-785ff194a9b4",
     "createdAt": "2026-11-28T13:10:24.707Z"
   }
   ```

---

#### 2.4. Hóa đơn thanh toán & Idempotency (Invoice & Payment)
1. **Hóa đơn tài chính (`Invoice`):**
   ```json
   {
     "id": "14caaf4e-b3f9-4785-94ce-bb7d7f6ba139",
     "invoiceNumber": "INV-565888",
     "sessionId": "f36dded0-0467-4c88-a100-72e5668b268a",
     "status": "PAID",
     "subtotal": "360000",
     "taxAmount": "28800",
     "serviceFeeAmount": "18000",
     "discountAmount": "50000",
     "finalAmount": "356800",
     "paidAt": "2026-11-28T13:12:45.913Z"
   }
   ```

2. **Giao dịch thanh toán tiền mặt (`Payment`):**
   ```json
   {
     "id": "cb1c7270-d790-449e-b2bb-76f595e19728",
     "invoiceId": "14caaf4e-b3f9-4785-94ce-bb7d7f6ba139",
     "paymentMethod": "CASH",
     "amount": "356800",
     "status": "COMPLETED",
     "idempotencyKey": "pay-idem-1795871565875",
     "createdAt": "2026-11-28T13:12:45.913Z"
   }
   ```

---

### 3. KẾT LUẬN

Tất cả các bản ghi trên đều được lưu trữ kiên cố, quan hệ khóa ngoại (Foreign Keys) toàn vẹn trên `restaurant_test_db`. Không xuất hiện bản ghi mồ côi (orphaned records), không có hiện tượng mất mát số liệu hay sai lệch số học kế toán.

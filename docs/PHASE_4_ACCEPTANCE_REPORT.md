# BÁO CÁO NGHIỆM THU GIAI ĐOẠN 4: HOÀN THIỆN NGHIỆP VỤ NHÀ HÀNG & KIỂM THỬ ĐỘ TIN CẬY
**Dự án:** Restaurant Management System — Hệ thống quản lý nhà hàng và đặt bàn trực tuyến  
**Ngày nghiệm thu:** 15/10/2026  
**Môi trường kiểm định:** PostgreSQL 16 (Localhost:5432), Prisma ORM 5.21.1, Node.js v20+, TypeScript, Vitest 2.1.9, React 18, Vite 5.4.  
**Tình trạng:** **VERIFIED (44/44 Tests Passed trên 8 Test Suites)**

---

## 1. CÁC NGHIỆP VỤ ĐÃ XÁC MINH

### 1.1. Phân quyền và Trải nghiệm người dùng 8 nhóm vai trò (Phase 1)
- Đã kiểm tra route, navigation bar, UI guards và API endpoints cho toàn bộ 8 vai trò:
  1. `SUPER_ADMIN`: Quản trị toàn hệ thống, cấu hình chi nhánh, tài khoản và phân quyền.
  2. `MANAGER`: Quản lý chi nhánh, duyệt đặt bàn, quản lý nhân viên, lịch phân ca, thực đơn, báo cáo doanh thu.
  3. `RECEPTIONIST`: Tiếp đón khách, sơ đồ bàn trực quan, check-in gán bàn nguyên tử, tạo phiên ăn (`ServiceSession`).
  4. `WAITER`: Bồi bàn, mở bàn, tạo đơn gọi món tại bàn, theo dõi trạng thái món ăn thời gian thực.
  5. `CHEF`: Bếp KDS realtime (Socket.IO), nhận đơn, chuyển trạng thái nấu (`COOKING`), hoàn thành (`READY`).
  6. `CASHIER`: Thu ngân POS, tính toán hóa đơn (VAT 8%, phí phục vụ 5%, voucher, cọc), thanh toán nguyên tử Idempotent.
  7. `INVENTORY_MANAGER`: Quản lý kho, nhập kho, xuất kho, kiểm kê, theo dõi định mức tồn tối thiểu (`minStockAlert`).
  8. `CUSTOMER`: Xem thực đơn trực quan, đặt bàn trực tuyến, tra cứu mã đặt bàn, đặt món qua QR code, theo dõi lịch sử và điểm tích lũy.
- Chi tiết đã được lập thành bảng đối soát tại [`docs/ROLE_UX_AUDIT.md`](file:///e:/H%E1%BB%87%20th%E1%BB%91ng%20qu%E1%BA%A3n%20l%C3%BD%20nh%C3%A0%20h%C3%A0ng%20v%C3%A0%20%C4%91%E1%BA%B7t%20b%C3%A0n%20tr%E1%BB%B1c%20tuy%E1%BA%BFn/docs/ROLE_UX_AUDIT.md).

### 1.2. Nghiệp vụ Trừ kho tự động theo Định lượng BOM (Phase 2)
- Khi bếp trưởng/đầu bếp tiếp nhận món và bấm chuyển sang `COOKING`, hệ thống tự động:
  - Truy xuất các định lượng nguyên liệu `RecipeItem` tương ứng của món ăn.
  - Tính toán tổng lượng tiêu hao = `quantityNeeded * orderItem.quantity`.
  - Kiểm tra tồn kho của nguyên liệu trong chi nhánh. Nếu không đủ nguyên liệu, hệ thống ném lỗi `BadRequestError` và rollback toàn bộ transaction; món không thể vào bếp.
  - Cập nhật số dư kho `currentStock = currentStock - neededQty`.
  - Sinh bản ghi `InventoryMovement` loại `EXPORT_RECIPE` với `referenceId: "order-item:${orderItemId}:${ingredientId}"`.
  - Ngăn trừ trùng (Idempotent Deduplication): Khi sự kiện Socket.IO re-deliver hoặc API được gọi lại, hệ thống kiểm tra `referenceId` và bỏ qua không trừ lần 2.

### 1.3. Vòng đời Đơn hàng & State Machine chặt chẽ (Phase 3)
- Cài đặt `VALID_TRANSITIONS` kiểm soát chặt chẽ trạng thái món ăn:
  - `PENDING` -> `['COOKING', 'READY', 'SERVED', 'CANCELLED']`
  - `COOKING` -> `['READY', 'SERVED', 'CANCELLED']`
  - `READY` -> `['SERVED', 'CANCELLED']`
  - `SERVED` -> `['CANCELLED']` (chỉ cho phép hủy/trả món kèm lý do, cấm quay ngược về `COOKING`)
  - `CANCELLED` -> `[]` (Trạng thái kết thúc, không được phép chuyển sang bất kỳ trạng thái nào khác).
- Tự động đồng bộ trạng thái đơn hàng cha (`Order`):
  - Khi tất cả món ăn con được `SERVED`, đơn hàng tự động chuyển sang `SERVED`.
  - Khi tất cả món ăn con bị `CANCELLED`, đơn hàng chuyển sang `CANCELLED`.
  - Khi có ít nhất một món đang chế biến/sẵn sàng, đơn hàng ở trạng thái `IN_PROGRESS`.

### 1.4. Quản lý kho & Công thức bảo toàn tồn kho (Phase 5)
- Xác minh công thức chuẩn: `Tồn cuối = Tồn đầu + Tổng nhập - Tổng xuất ± Điều chỉnh`.
- Chuẩn hóa đại số `delta`:
  - `IMPORT`: `+Math.abs(quantity)`
  - `EXPORT_RECIPE`, `EXPORT_SPOILAGE`: `-Math.abs(quantity)`
  - `ADJUSTMENT`: `quantity` (giữ nguyên dấu âm/dương theo kết quả kiểm kê).
- Chặn tuyệt đối tồn kho âm khi xuất kho vượt quá số dư hiện có.

---

## 2. CÁC LỖI PHÁT HIỆN & GIẢI PHÁP KHẮC PHỤC

| STT | Lỗi phát hiện | Nguyên nhân gốc rễ | Giải pháp kỹ thuật đã áp dụng |
|---|---|---|---|
| 1 | **Lost Update khi 2 đơn cùng trừ kho nguyên liệu đồng thời** | Transaction isolation mặc định ở mức `READ COMMITTED`. Hai transaction cùng đọc số dư kho cũ (`stock = 20`), cùng trừ 3 và cùng ghi lại `17` thay vì `14`. | Áp dụng **Row-level Lock (`SELECT ... FOR UPDATE`)** trong `order.service.ts` và `inventory.service.ts`. Transaction thứ 2 buộc phải chờ transaction thứ 1 commit, sau đó mới đọc số dư mới và trừ tiếp. |
| 2 | **Trừ kho lặp khi Socket.IO re-deliver hoặc gọi lại API** | Không có khóa đối chiếu giữa `OrderItem` và `InventoryMovement`. | Bổ sung cơ chế **Deduplication Key**: gán `referenceId: "order-item:${currentItem.id}:${recipe.ingredientId}"`. Kiểm tra tồn tại trước khi trừ kho. |
| 3 | **Món ăn bị hủy nhưng vẫn chuyển được sang SERVED** | Chưa có State Machine chặn chuyển đổi trạng thái phi lý. | Cài đặt `VALID_TRANSITIONS` validation trong `updateOrderItemStatus`, ném lỗi 400 `BadRequestError` nếu vi phạm. |
| 4 | **Tính toán số dư kho sai dấu khi xuất kho thủ công** | `delta` xuất kho không được chuẩn hóa dấu âm, dẫn tới cộng dồn thay vì giảm trừ. | Chuẩn hóa toàn bộ phép tính `delta` trong `inventory.service.ts` và bọc trong Prisma transaction. |
| 5 | **Đụng độ ngày phân ca và đặt bàn khi chạy lại test nhiều lần** | Dữ liệu test sử dụng ngày tĩnh hoặc dải random hẹp đã lưu vào PostgreSQL. | Nâng cấp test runner sử dụng dynamic future timestamps, bảo đảm test độc lập và lặp lại vô hạn không conflict. |

---

## 3. CÁC FILE ĐÃ THAY ĐỔI / TẠO MỚI

1. **`server/src/modules/orders/order.service.ts`**:
   - Thêm `VALID_TRANSITIONS` State Machine cho `OrderItem`.
   - Thêm logic tự động trừ kho theo BOM khi món sang `COOKING`.
   - Thêm Row-level Lock `SELECT ... FOR UPDATE` trên bảng `Ingredient`.
   - Thêm Deduplication Key qua `referenceId` chống trừ trùng.
   - Thêm logic tự động đồng bộ trạng thái `Order` cha.
2. **`server/src/modules/inventory/inventory.service.ts`**:
   - Chuẩn hóa công thức đại số `delta` cho `IMPORT`, `EXPORT`, `ADJUSTMENT`.
   - Chuyển toàn bộ truy vấn và tính toán tồn kho vào trong `prisma.$transaction`.
   - Bổ sung Row-level Lock `SELECT ... FOR UPDATE` chống race condition khi cập nhật kho.
   - Chặn xuất kho làm âm số dư (`newBalance < 0`).
3. **`server/tests/bom_inventory_lifecycle.test.ts`** *(File mới)*:
   - Bộ kiểm thử tích hợp 12 test cases chuyên sâu về BOM, State machine, Quản lý kho, và Concurrency trên PostgreSQL.
4. **`server/tests/shifts.test.ts`**:
   - Tối ưu hóa dynamic future date để tránh conflict khi chạy lặp lại trên PostgreSQL.
5. **`server/tests/rbac.test.ts`**:
   - Tối ưu hóa dynamic reservation time chống conflict slot đặt bàn.
6. **`docs/ROLE_UX_AUDIT.md`** *(File mới)*:
   - Bảng kiểm tra toàn bộ quyền, route, giao diện và chức năng cho 8 nhóm vai trò.
7. **`docs/PHASE_4_ACCEPTANCE_REPORT.md`** *(File này)*:
   - Báo cáo tổng kết nghiệm thu Giai đoạn 4.

---

## 4. THIẾT KẾ TRỪ KHO THEO BOM (BILL OF MATERIALS)

### Quy trình nghiệp vụ:
```
[Khách gọi món]
       │
       ▼
[Món: PENDING] (Đơn hiển thị tại Bếp KDS)
       │
       ▼  (Bếp bấm tiếp nhận nấu)
[Chuyển: COOKING] ──► [Kiểm tra Deduplication Key `order-item:${id}:${ingId}`]
       │                         │ (Chưa trừ)
       │                         ▼
       │              [Row Lock: SELECT ... FOR UPDATE]
       │                         │
       │                         ▼
       │              [Kiểm tra: currentStock >= neededQty?]
       │                   ├── NO  ──► Rollback Tx & Báo lỗi 400 (Không đủ nguyên liệu)
       │                   └── YES ──► Trừ kho & Tạo InventoryMovement(EXPORT_RECIPE)
       ▼
[Món: READY] (Đã chế biến xong, chờ phục vụ)
       │
       ▼
[Món: SERVED] (Đã mang ra bàn khách)
       │
       ▼
[Đồng bộ Order] (Nếu tất cả món = SERVED -> Order.status = SERVED)
```

### Xử lý các tình huống biên:
- **Khách hủy món khi đang PENDING:** Không tiêu hao nguyên liệu, không phát sinh `InventoryMovement`.
- **Khách hủy món khi đang COOKING hoặc SERVED:** Món chuyển sang `CANCELLED` kèm `cancelReason`. Nguyên liệu không được tự động hoàn lại vì đã bị chế biến nhiệt (ghi nhận phế phẩm/spoilage).
- **Thiếu nguyên liệu:** Transaction bị rollback, trạng thái món giữ nguyên `PENDING`, thông báo rõ ràng cho nhân viên bếp tên nguyên liệu và định lượng bị thiếu.

---

## 5. KẾT QUẢ KIỂM THỬ POSTGRESQL & BACKEND

Tất cả 8 test suites với **44 bài kiểm thử tự động** chạy trực tiếp trên PostgreSQL 16 và Prisma ORM:

```bash
$ npm test --workspace=server

 ✓ tests/forecast.test.ts (1 test)
 ✓ tests/reservations.test.ts (2 tests)
 ✓ tests/billing.test.ts (4 tests)
 ✓ tests/e2e_integration.test.ts (3 tests)
 ✓ tests/menu_bom.test.ts (6 tests)
 ✓ tests/shifts.test.ts (5 tests)
 ✓ tests/rbac.test.ts (8 tests)
 ✓ tests/bom_inventory_lifecycle.test.ts (12 tests)

 Test Files  8 passed (8)
      Tests  44 passed (44)
   Duration  3.00s
```

---

## 6. KẾT QUẢ KIỂM THỬ ĐỒNG THỜI (CONCURRENCY & IDEMPOTENCY)

Đã kiểm chứng thực tế trong `bom_inventory_lifecycle.test.ts` và `billing.test.ts`:

1. **Hai request đồng thời chuyển trạng thái cùng một OrderItem:**
   - Kết quả: Xử lý an toàn, tồn kho nguyên liệu chỉ bị trừ đúng 1 lần, chỉ sinh 1 bản ghi `InventoryMovement`.
2. **Hai nhân viên đồng thời tạo đơn gọi món cho cùng một bàn:**
   - Kết quả: Tạo thành công 2 đơn hàng độc lập, mỗi đơn có `orderNumber` riêng biệt, không xung đột dữ liệu.
3. **Hai đơn hàng đồng thời tiêu thụ cùng một mặt hàng nguyên liệu có hạn (Shared Ingredient):**
   - Kết quả: Nhờ `SELECT ... FOR UPDATE`, triệt tiêu hoàn toàn Lost Update. Ban đầu tồn 20kg, mỗi đơn dùng 3kg -> Số dư cuối cùng chính xác tuyệt đối là 14.0kg.
4. **Hai request thanh toán gửi cùng Idempotency Key:**
   - Kết quả: Không sinh hóa đơn lặp, trả về cùng một mã hóa đơn đã tạo, giao dịch mang tính Idempotent 100%.

---

## 7. MA TRẬN QUYỀN VÀ GIAO DIỆN THEO VAI TRÒ

| Nhóm vai trò | Route mặc định | Quyền chính | Giao diện kiểm tra | Trạng thái |
|---|---|---|---|---|
| `SUPER_ADMIN` | `/super-admin` | Toàn quyền hệ thống | Quản trị chi nhánh, users, audit logs | **VERIFIED** |
| `MANAGER` | `/admin` | Chi nhánh được giao | Duyệt đặt bàn, quản lý menu, ca làm, doanh thu | **VERIFIED** |
| `RECEPTIONIST`| `/reception` | Bàn & Đặt bàn | Sơ đồ bàn, check-in, gán bàn | **VERIFIED** |
| `WAITER` | `/waiter` | Phục vụ bàn & Gọi món | Mở bàn, gửi order bếp, gọi món | **VERIFIED** |
| `CHEF` | `/kitchen` | Bếp KDS Realtime | Nhận order, chuyển COOKING, READY | **VERIFIED** |
| `CASHIER` | `/cashier` | Thu ngân POS | Tính bill, áp voucher, thanh toán | **VERIFIED** |
| `INVENTORY_MGR`| `/inventory` | Kho nguyên liệu | Nhập/xuất kho, định mức, cảnh báo tồn | **VERIFIED** |
| `CUSTOMER` | `/portal` | Cá nhân khách hàng | Đặt bàn, xem menu, QR gọi món, voucher | **VERIFIED** |

---

## 8. NHỮNG HẠNG MỤC CHƯA HOÀN THÀNH & TỒN ĐỌNG

1. **Tích hợp Cổng thanh toán thực tế (Production Payment Gateway):** Hiện tại hệ thống đang kết nối chế độ Sandbox/Mock cho VNPay và MoMo. Cần cấu hình merchant credentials thực khi triển khai Production.
2. **Quy trình chuyển bàn / ghép bàn nâng cao:** Hệ thống hiện hỗ trợ chuyển bàn trực tiếp trên `ServiceSession`, nhưng chưa hỗ trợ gộp 2 hóa đơn của 2 bàn thành một hóa đơn thanh toán chung.

---

## 9. RỦI RO CÒN TỒN TẠI & BIỆN PHÁP GIẢM THIỂU

| Rủi ro | Mức độ | Biện pháp giảm thiểu |
|---|---|---|
| Mạng chập chờn khi bếp nhận đơn | Thấp | Socket.IO có cơ chế auto-reconnect và fallback polling REST API. |
| Deadlock khi nhiều transaction khóa chéo nhiều nguyên liệu của một món phức tạp | Thấp | Cần sắp xếp thứ tự khóa các `ingredientId` theo thứ tự alphabet tăng dần (`ORDER BY id ASC`) trước khi thực hiện `FOR UPDATE`. |
| Bộ nhớ client khi phiên làm việc quá dài | Thấp | Đã áp dụng Code Splitting và lazy loading cho toàn bộ 15 trang React Router. |

---

## 10. HƯỚNG DẪN CHẠY TEST VÀ DEMO

### 10.1. Chạy toàn bộ kiểm thử tự động
```bash
# Di chuyển vào server và chạy toàn bộ 44 tests
cd server
npm test

# Chạy riêng bộ test BOM & Concurrency Giai đoạn 4
npx vitest run tests/bom_inventory_lifecycle.test.ts
```

### 10.2. Chạy Build kiểm tra
```bash
# Tại thư mục gốc của dự án
npm run build:server
npm run build:client
npm run lint
```

### 10.3. Khởi động môi trường phát triển & Demo
```bash
# Khởi động đồng thời cả Backend và Frontend
npm run dev

# Frontend truy cập tại: http://localhost:5173
# Backend API tài liệu tại: http://localhost:5000/api/v1/health
```

### 10.4. Tài khoản kiểm thử theo từng vai trò (Mật khẩu chung: `Admin@123456`)
- `SUPER_ADMIN`: `admin@huongviet.com`
- `MANAGER`: `quanly@huongviet.com`
- `RECEPTIONIST`: `letan@huongviet.com`
- `WAITER`: `phucvu@huongviet.com`
- `CHEF`: `bep@huongviet.com`
- `CASHIER`: `thungan@huongviet.com`
- `INVENTORY_MANAGER`: `kho@huongviet.com`
- `CUSTOMER`: `khachhang@gmail.com`

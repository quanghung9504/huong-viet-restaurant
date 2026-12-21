# CHECKPOINT 5.2 — KIỂM TOÁN AN NINH VÀ PHÂN QUYỀN KHUYẾT TẬT DEF-01
## (DEF-01 SECURITY, AUTHORIZATION & STATE TRANSITION AUDIT)
### HỆ THỐNG QUẢN LÝ NHÀ HÀNG & ĐẶT BÀN TRỰC TUYẾN HƯƠNG VIỆT RMS

**Dự án:** Hương Việt RMS  
**Giai đoạn:** Checkpoint 5.2 — Final Evidence Consolidation & Production Readiness Audit  
**Mục tiêu kiểm toán:** Thẩm tra toàn diện bản vá DEF-01, cơ chế phân tách nhiệm vụ Bếp - Bồi bàn và ma trận chuyển đổi trạng thái món ăn  
**Thời điểm thực hiện:** 30/11/2026  

---

## 1. BỐI CẢNH LỊCH SỬ VÀ NGUYÊN NHÂN GỐC RỄ CỦA DEF-01

### 1.1 Khuyết tật DEF-01 tại Checkpoint 4.2
Trong quá trình nghiệm thu 31 kịch bản UAT tại Checkpoint 4.2:
- Kịch bản **TC-RES-06** (*"Bếp báo món xong READY & Bồi bàn phục vụ món SERVED"*) đã bị **FAIL**.
- **Hiện tượng:** Đầu bếp (CHEF) chuyển món sang `READY` thành công (HTTP 200 OK). Tuy nhiên, khi Bồi bàn (WAITER) mang món đến bàn và nhấn nút xác nhận "Đã phục vụ" (`SERVED`), hệ thống trả về mã lỗi **HTTP 403 Forbidden**.

### 1.2 Nguyên nhân gốc rễ (Root Cause Analysis)
Khi rà soát mã nguồn tại thời điểm Checkpoint 4.2:
1. **Lớp Routing (`order.routes.ts`):** Endpoint cập nhật trạng thái món ăn `PATCH /api/v1/orders/items/:itemId/status` được bảo vệ bởi middleware:
   ```typescript
   requirePermissions('kitchen.update_status')
   ```
2. **Lớp RBAC (`permissions.ts`):** Quyền `kitchen.update_status` chỉ được cấp cho vai trò `CHEF` và `MANAGER`. Vai trò `WAITER` chỉ có quyền `orders.update`. Do đó, request của Bồi bàn bị từ chối ngay tại tầng middleware trước khi kịp vào Controller hay Service.
3. **Nguy cơ an ninh tiềm ẩn nếu sửa sai:** Nếu chỉ đơn giản cấp thêm quyền `kitchen.update_status` cho Bồi bàn, Bồi bàn sẽ có quyền can thiệp vào quy trình nấu nướng của Bếp (tự ý bấm `COOKING` hoặc `READY`), làm đảo lộn quy trình vận hành và thất thoát kiểm soát nguyên liệu.

---

## 2. KIỂM TOÁN MÃ NGUỒN BẢN VÁ TỔNG THỂ (THREE-TIER AUDIT)

### 2.1 Tầng Routing (`server/src/modules/orders/order.routes.ts`)
Tầng định tuyến đã được cập nhật áp dụng toán tử phân quyền linh hoạt `requireAnyPermission`:
```typescript
// server/src/modules/orders/order.routes.ts (Lines 39-44)
router.patch(
  '/items/:itemId/status',
  authenticate,
  requireAnyPermission('kitchen.update_status', 'orders.update'),
  orderController.updateItemStatus
);
```
- **Phân tích:** Cả `CHEF` (sở hữu `kitchen.update_status`) và `WAITER` (sở hữu `orders.update`) đều được phép đi qua cổng kiểm soát của router.
- Các vai trò khác (`CASHIER`, `CUSTOMER`, `INVENTORY_MANAGER`) không sở hữu bất kỳ quyền nào trong hai quyền trên $\rightarrow$ Bị chặn ngay lập tức với mã **HTTP 403 Forbidden**.

### 2.2 Tầng Controller (`server/src/modules/orders/order.controller.ts`)
```typescript
// server/src/modules/orders/order.controller.ts (Lines 49-56)
const authUser = (req as AuthenticatedRequest).user;
const updated = await orderService.updateOrderItemStatus(
  itemId,
  status,
  cancelReason,
  authUser
);
```
- **Phân tích:** Controller trích xuất đối tượng `authUser` (chứa `userId`, `role`, `branchId`) từ token xác thực và chuyển giao toàn bộ ngữ cảnh vào Service để thẩm định quyền hạn theo nghiệp vụ chi tiết.

### 2.3 Tầng Service (`server/src/modules/orders/order.service.ts`)
Tại tầng dịch vụ, `updateOrderItemStatus` thực hiện 4 lớp kiểm tra nghiêm ngặt trước khi cập nhật dữ liệu:

```typescript
// 1. Kiểm tra cách ly chi nhánh (Branch Isolation)
if (authUser && authUser.role !== 'SUPER_ADMIN' && authUser.branchId) {
  const itemBranchId = currentItem.order?.session?.branchId;
  if (itemBranchId && authUser.branchId !== itemBranchId) {
    throw new ForbiddenError('Bạn không có quyền thao tác trên đơn hàng thuộc chi nhánh khác');
  }
}

// 2. Kiểm tra trạng thái phiên phục vụ
if (currentItem.order?.session?.status === 'CLOSED') {
  throw new BadRequestError('Không thể thay đổi trạng thái món ăn trong phiên phục vụ đã đóng');
}

// 3. Phân quyền chuyển đổi trạng thái chuyên sâu (Role-Based State Machine)
if (authUser) {
  const role = authUser.role;
  if (role === 'WAITER') {
    if (status === 'COOKING' || status === 'READY') {
      throw new ForbiddenError(
        'Nhân viên bồi bàn không có quyền cập nhật trạng thái chế biến của bếp (yêu cầu Đầu bếp hoặc Quản lý)'
      );
    }
    if (status === 'SERVED' && currentItem.status !== 'READY') {
      throw new BadRequestError(
        `Không thể phục vụ món khi món chưa được bếp chế biến xong ở trạng thái READY (Trạng thái hiện tại: "${currentItem.status}")`
      );
    }
  } else if (role === 'CHEF') {
    if (status === 'SERVED') {
      throw new ForbiddenError(
        'Đầu bếp không có quyền xác nhận phục vụ món tại bàn (yêu cầu Bồi bàn hoặc Quản lý)'
      );
    }
  }
}

// 4. Kiểm tra máy trạng thái hợp lệ (Finite State Machine)
const VALID_TRANSITIONS: Record<string, string[]> = {
  PENDING: ['COOKING', 'READY', 'SERVED', 'CANCELLED'],
  COOKING: ['READY', 'SERVED', 'CANCELLED'],
  READY: ['SERVED', 'CANCELLED'],
  SERVED: ['CANCELLED'],
  CANCELLED: [],
};
```

---

## 3. MA TRẬN CHUYỂN TRẠNG THÁI VÀ PHÂN QUYỀN (STATE & ROLE MATRIX)

| Trạng thái hiện tại | Trạng thái yêu cầu | Vai trò người dùng | Kết quả nghiệp vụ | Mã phản hồi HTTP | Lý do an toàn & nghiệp vụ |
| :---: | :---: | :---: | :---: | :---: | :--- |
| `PENDING` | `COOKING` | **CHEF** | **CHO PHÉP** | **HTTP 200 OK** | Bếp bắt đầu nấu, trừ tồn kho `BranchInventory` theo BOM |
| `PENDING` | `COOKING` | **WAITER** | **TỪ CHỐI** | **HTTP 403 Forbidden** | Bồi bàn không được can thiệp vào chế biến của bếp |
| `COOKING` | `READY` | **CHEF** | **CHO PHÉP** | **HTTP 200 OK** | Bếp nấu xong, gửi Socket thông báo bàn gọi món |
| `COOKING` | `READY` | **WAITER** | **TỪ CHỐI** | **HTTP 403 Forbidden** | Bồi bàn không được tự xác nhận bếp nấu xong |
| `READY` | `SERVED` | **WAITER** | **CHO PHÉP** | **HTTP 200 OK** | **Bản vá DEF-01: Bồi bàn phục vụ món, ghi nhận `servedAt`** |
| `READY` | `SERVED` | **CHEF** | **TỪ CHỐI** | **HTTP 403 Forbidden** | Đầu bếp không phục vụ bàn (Bảo toàn phân tách nhiệm vụ) |
| `PENDING` | `SERVED` | **WAITER** | **TỪ CHỐI** | **HTTP 400 Bad Request** | Món chưa được bếp nấu xong (chưa đạt `READY`) |
| `COOKING` | `SERVED` | **WAITER** | **TỪ CHỐI** | **HTTP 400 Bad Request** | Món đang nấu dở, không được đưa ra cho khách |
| `READY` | `SERVED` | **MANAGER** | **CHO PHÉP** | **HTTP 200 OK** | Quản lý có toàn quyền can thiệp vận hành |
| Bất kỳ | Bất kỳ | **CASHIER** | **TỪ CHỐI** | **HTTP 403 Forbidden** | Thu ngân không có quyền can thiệp bếp hoặc món ăn |
| Bất kỳ | Bất kỳ | **CUSTOMER** | **TỪ CHỐI** | **HTTP 403 Forbidden** | Khách hàng không được thay đổi trạng thái món |
| Bất kỳ (Chi nhánh khác) | Bất kỳ | Bất kỳ | **TỪ CHỐI** | **HTTP 403 Forbidden** | Cách ly chi nhánh tuyệt đối (Branch Data Isolation) |

---

## 4. KẾT QUẢ KIỂM THỬ THỰC TẾ SUITE `def01_waiter_served.test.ts`

Suite kiểm thử chuyên sâu gồm 13 kịch bản tại file `server/tests/def01_waiter_served.test.ts` đã được chạy độc lập trên môi trường `restaurant_test_db`:

```
 RUN  v2.1.9 E:/Hệ thống quản lý nhà hàng và đặt bàn trực tuyến/server

 ✓ tests/def01_waiter_served.test.ts (13 tests) 358ms
   ✓ 1. User không đăng nhập (Anonymous) gửi request -> HTTP 401 Unauthorized
   ✓ 2. Gửi itemId không tồn tại -> HTTP 404 Not Found
   ✓ 3. Cashier cập nhật trạng thái món -> HTTP 403 Forbidden
   ✓ 4. Customer cập nhật trạng thái món -> HTTP 403 Forbidden
   ✓ 5. Waiter Q1 cập nhật món thuộc chi nhánh Q3 -> HTTP 403 Forbidden (Branch Isolation)
   ✓ 6. Waiter cập nhật món từ PENDING sang SERVED -> HTTP 400 Bad Request (chưa READY)
   ✓ 7. Waiter cố tình tự chuyển COOKING hoặc READY (vượt quyền Bếp) -> HTTP 403 Forbidden
   ✓ 8. Chef tiếp nhận và nấu món: PENDING -> COOKING -> HTTP 200 OK
   ✓ 9. Waiter cập nhật COOKING sang SERVED -> HTTP 400 Bad Request (chưa READY)
   ✓ 10. Chef hoàn thành nấu món: COOKING -> READY -> HTTP 200 OK
   ✓ 11. Chef cố tình chuyển READY sang SERVED -> HTTP 403 Forbidden (Chef không phục vụ bàn)
   ✓ 12. [DEF-01 RESOLUTION] Waiter cập nhật READY -> SERVED hợp lệ -> HTTP 200 OK
   ✓ 13. Manager có quyền điều hành trọn vẹn cả Bếp lẫn Phục vụ (READY -> SERVED)

 Test Files  1 passed (1)
      Tests  13 passed (13)
   Duration  2.23s
```

---

## 5. KẾT LUẬN KIỂM TOÁN AN NINH DEF-01

1. **Khuyết tật DEF-01 đã được giải quyết triệt để 100%.**
2. **Không gây xói mòn bảo mật (Zero Security Erosion):** Bồi bàn có quyền xác nhận `SERVED` khi món đã `READY`, nhưng tuyệt đối bị chặn không thể tự ý chuyển món sang `COOKING` hoặc `READY`.
3. **Phân tách trách nhiệm (Separation of Duties):** Đầu bếp chịu trách nhiệm nấu (`COOKING`, `READY`), Bồi bàn chịu trách nhiệm phục vụ (`SERVED`), Quản lý giám sát toàn diện.
4. **Bảo toàn cách ly chi nhánh (Branch Isolation):** Mọi hành vi cập nhật món ăn của chi nhánh khác đều bị Backend trả về HTTP 403 Forbidden.

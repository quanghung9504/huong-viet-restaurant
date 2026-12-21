# CHECKPOINT 5.1 — TÁI XÁC MINH BẢO MẬT & MA TRẬN PHÂN QUYỀN DEF-01
## HỆ THỐNG QUẢN LÝ NHÀ HÀNG & ĐẶT BÀN TRỰC TUYẾN HƯƠNG VIỆT RMS

**Dự án:** Hương Việt RMS  
**Môi trường:** `restaurant_test_db` (PostgreSQL 16, Port 5432)  
**Base Git HEAD:** `6a0d1aaf520f82e7ece20022e77027ae47aad694`  
**Ngày kiểm toán:** 29/11/2026  
**Chuyên đề:** KHẮC PHỤC DEF-01, PHÂN QUYỀN BỒI BÀN (WAITER) VÀ TÁCH BIỆT TRÁCH NHIỆM BẾP (CHEF)  

---

## 1. BỐI CẢNH VÀ BẢN CHẤT LỖI DEF-01

### 1.1. Triệu chứng ban đầu
Trong đợt nghiệm thu Checkpoint 4.2, nhân viên bồi bàn (`WAITER`) thao tác trên giao diện Waiter UI không thể chuyển trạng thái món ăn sang `SERVED` khi món đã được bếp nấu xong (`READY`).
Lỗi trả về từ API là HTTP 403 Forbidden hoặc HTTP 404 Not Found.

### 1.2. Phân tích nguyên nhân gốc rễ (Root Cause Analysis)
1. **Thiếu quyền tại Route Middleware:**
   Tại `server/src/modules/orders/order.routes.ts`, endpoint `PATCH /items/:itemId/status` ban đầu chỉ cấu hình:
   ```typescript
   // Mã cũ trước khi sửa:
   router.patch('/items/:itemId/status', requirePermissions('kitchen.update_status'), updateItemStatus);
   ```
   Trong ma trận RBAC, quyền `kitchen.update_status` chỉ được cấp cho `CHEF` và `MANAGER`. Vai trò `WAITER` chỉ sở hữu quyền `orders.update`. Do đó, request của Waiter bị chặn ngay tại tầng router với mã HTTP 403.

2. **Nuốt lỗi `ForbiddenError` trong khối catch của Service:**
   Tại `server/src/modules/orders/order.service.ts`:
   ```typescript
   // Mã cũ trước khi sửa:
   catch (err) {
     if (err instanceof NotFoundError || err instanceof BadRequestError) {
       throw err;
     }
     // ForbiddenError bị lọt xuống dưới và fallback sang in-memory mock store không tìm thấy món, dẫn đến 404!
   }
   ```
   Điều này khiến lỗi phân quyền 403 bị che giấu thành 404 Not Found, gây hiểu lầm là không tìm thấy bản ghi.

3. **Chưa có ràng buộc State Machine phân tách trách nhiệm giữa Waiter và Chef:**
   Cần đảm bảo chặt chẽ:
   - Waiter chỉ được phục vụ món (`READY` -> `SERVED`).
   - Waiter không được tự ý can thiệp vào quy trình nấu bếp (`COOKING`, `READY`).
   - Chef chỉ nấu bếp (`PENDING` -> `COOKING` -> `READY`), không được phục vụ bàn (`SERVED`).

---

## 2. GIẢI PHÁP TRIỂN KHAI & CƠ CHẾ BẢO MẬT ĐÃ ÁP DỤNG

### 2.1. Nâng cấp Route Middleware
File: `server/src/modules/orders/order.routes.ts`
```typescript
router.patch(
  '/items/:itemId/status',
  requireAnyPermission('kitchen.update_status', 'orders.update'),
  updateItemStatus
);
```
Cho phép cả nhân viên có quyền bếp (`kitchen.update_status`) lẫn nhân viên quản lý đơn (`orders.update`) gửi request tới controller. Việc phân tách hành vi cụ thể được đẩy xuống Service tầng nghiệp vụ.

### 2.2. Kiểm soát chuyển trạng thái dựa trên Role tại Service
File: `server/src/modules/orders/order.service.ts`
```typescript
// 3. Kiểm tra phân quyền chuyển trạng thái theo vai trò (Role-based state transition)
if (authUser) {
  const role = authUser.role;
  if (role === 'WAITER') {
    // Waiter TUYỆT ĐỐI KHÔNG được can thiệp vào quy trình nấu bếp
    if (status === 'COOKING' || status === 'READY') {
      throw new ForbiddenError(
        'Nhân viên bồi bàn không có quyền cập nhật trạng thái chế biến của bếp (yêu cầu Đầu bếp hoặc Quản lý)'
      );
    }
    // Waiter CHỈ ĐƯỢC phục vụ khi món đã READY
    if (status === 'SERVED' && currentItem.status !== 'READY') {
      throw new BadRequestError(
        `Không thể phục vụ món khi món chưa được bếp chế biến xong ở trạng thái READY (Trạng thái hiện tại: "${currentItem.status}")`
      );
    }
  } else if (role === 'CHEF') {
    // Đầu bếp KHÔNG CÓ QUYỀN xác nhận phục vụ món tại bàn
    if (status === 'SERVED') {
      throw new ForbiddenError(
        'Đầu bếp không có quyền xác nhận phục vụ món tại bàn (yêu cầu Bồi bàn hoặc Quản lý)'
      );
    }
  }
}
```

### 2.3. Bắt buộc ném lại (Re-throw) toàn diện các lỗi nghiệp vụ & bảo mật
```typescript
catch (err) {
  if (
    err instanceof NotFoundError ||
    err instanceof BadRequestError ||
    err instanceof ForbiddenError ||
    err instanceof UnauthorizedError
  ) {
    throw err;
  }
  // Tuyệt đối không fallback âm thầm khi gặp lỗi xác thực hoặc phân quyền
}
```

---

## 3. KẾT QUẢ TÁI XÁC MINH TEST SUITE RIÊNG BIỆT (13/13 TESTS PASS)

Bộ kiểm thử chuyên sâu `server/tests/def01_waiter_served.test.ts` được chạy độc lập trên môi trường `restaurant_test_db` với kết quả xác minh 100%:

| Test Case | Kịch bản kiểm thử bảo mật | HTTP Status Kỳ vọng | HTTP Status Thực tế | Kết quả |
|---|---|---|---|---|
| **TC-DEF01-01** | Anonymous user (không có token) gửi request | 401 Unauthorized | 401 Unauthorized | **PASS** |
| **TC-DEF01-02** | Gửi ID món ăn không tồn tại | 404 Not Found | 404 Not Found | **PASS** |
| **TC-DEF01-03** | Cashier cố tình đổi trạng thái món ăn | 403 Forbidden | 403 Forbidden | **PASS** |
| **TC-DEF01-04** | Receptionist cố tình đổi trạng thái món ăn | 403 Forbidden | 403 Forbidden | **PASS** |
| **TC-DEF01-05** | Waiter chi nhánh Q3 cố sửa món chi nhánh Q1 | 403 Forbidden | 403 Forbidden | **PASS** |
| **TC-DEF01-06** | Waiter chuyển món `PENDING` -> `SERVED` (chưa nấu) | 400 Bad Request | 400 Bad Request | **PASS** |
| **TC-DEF01-07** | Waiter cố tình tự chuyển `COOKING` hoặc `READY` | 403 Forbidden | 403 Forbidden | **PASS** |
| **TC-DEF01-08** | Chef chuyển món `PENDING` -> `COOKING` | 200 OK | 200 OK | **PASS** |
| **TC-DEF01-09** | Waiter chuyển món `COOKING` -> `SERVED` (chưa xong) | 400 Bad Request | 400 Bad Request | **PASS** |
| **TC-DEF01-10** | Chef chuyển món `COOKING` -> `READY` | 200 OK | 200 OK | **PASS** |
| **TC-DEF01-11** | Chef cố tình chuyển món `READY` -> `SERVED` | 403 Forbidden | 403 Forbidden | **PASS** |
| **TC-DEF01-12** | Waiter chuyển món `READY` -> `SERVED` tại bàn | 200 OK | 200 OK | **PASS** |
| **TC-DEF01-13** | Manager chuyển món `READY` -> `SERVED` (quyền quản trị) | 200 OK | 200 OK | **PASS** |

---

## 4. BẰNG CHỨNG THỰC THI SCENARIO TC-RES-06 (UAT NGHIỆM THU)

Kịch bản UAT thực tế `TC-RES-06: Phục vụ chuyển trạng thái món sang SERVED` được chạy đối soát trực tiếp qua HTTP Client (`scratch/reaccept_tc_res_06.ts`) kết nối tới backend đang hoạt động tại cổng 5000:
1. Đăng nhập Waiter Q1 (`phucvu.q1@huongviet.com`) -> Nhận JWT Token hợp lệ với vai trò `WAITER`.
2. Tạo đơn bàn, đưa món vào KDS bếp.
3. Đầu bếp chuyển món sang `READY`.
4. Bồi bàn thực hiện gọi `PATCH /api/v1/orders/items/:id/status` với payload `{"status": "SERVED"}`.
5. **Kết quả nhận được:**
   - Mã HTTP trả về: **200 OK**.
   - Body response:
     ```json
     {
       "success": true,
       "data": {
         "id": "order-item-uuid",
         "status": "SERVED",
         "menuItemId": "...",
         "servedAt": "2026-11-29T..."
       }
     }
     ```
   - Sự kiện Socket.IO phát tán đồng thời tới kênh `orders` và `kitchen`.
   - Màn hình POS Thu ngân và KDS Bếp lập tức nhận diện trạng thái món ăn là `SERVED`.

---

## 5. KẾT LUẬN DEF-01

- Lỗi DEF-01 đã được giải quyết dứt điểm 100% từ kiến trúc DB, quyền hạn RBAC, tầng Middleware đến Service Logic.
- Đảm bảo tính phân tách nhiệm vụ rõ ràng (Separation of Duties): Đầu bếp tập trung chế biến, Bồi bàn đảm nhận phục vụ khách hàng, không vai trò nào có thể lấn sân hoặc thao túng sai chu trình vận hành.
- **Trạng thái:** **CLOSED & VERIFIED (ĐÃ ĐÓNG VÀ NGHIỆM THU THÀNH CÔNG)**.

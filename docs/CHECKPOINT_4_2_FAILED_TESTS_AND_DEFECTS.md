# CHECKPOINT 4.2 — FAILED TESTS & DEFECT LOG
## DANH MỤC LỖI VÀ BÁO CÁO PHÂN TÍCH KỊCH BẢN THẤT BẠI

- **Dự án:** Hệ thống Quản lý Nhà hàng & Đặt bàn Trực tuyến Hương Việt RMS
- **Môi trường:** `restaurant_test_db`
- **Thời gian lập báo cáo:** 2026-11-28 20:13:30 ICT
- **Tổng số kịch bản thực thi:** 31
- **Số kịch bản đạt (PASS):** 30 (96.77%)
- **Số kịch bản không đạt (FAIL):** 1 (3.23%)
- **Số kịch bản bị chặn (BLOCKED):** 0 (0%)

---

### 1. BẢNG TỔNG HỢP KHIẾM KHUYẾT (DEFECT REGISTER)

| Defect ID | Test Case Liên quan | Mức độ nghiêm trọng | Phân hệ ảnh hưởng | Trạng thái |
| :--- | :--- | :--- | :--- | :---: |
| **DEF-01** | `TC-RES-06` (Chef Ready & Waiter Served Flow) | **Medium** (Chức năng vận hành phục vụ bàn) | Phân hệ Gọi món / Phân quyền API (`order.routes.ts`) | **OPEN** |

---

### 2. CHI TIẾT KHIẾM KHUYẾT DEF-01

#### 2.1. Tóm tắt sự cố (Summary)
Nhân viên phục vụ bàn (`WAITER` - `phucvu@huongviet.com`) bị máy chủ Backend chặn với mã lỗi **HTTP 403 Forbidden** khi thực hiện thao tác chuyển trạng thái món ăn sang đã phục vụ (`SERVED`) tại endpoint `PATCH /api/v1/orders/items/:itemId/status`.

#### 2.2. Dữ liệu thực nghiệm (Empirical Evidence)
- **Request gửi đi:**
  ```http
  PATCH /api/v1/orders/items/8a13be20-4655-483e-b19a-ec33e884cddb/status HTTP/1.1
  Host: localhost:5000
  Authorization: Bearer <WAITER_TOKEN>
  Content-Type: application/json

  {
    "status": "SERVED"
  }
  ```
- **Response nhận được:**
  ```http
  HTTP/1.1 403 Forbidden
  Content-Type: application/json

  {
    "success": false,
    "message": "Bạn không có quyền thực hiện thao tác này (Yêu cầu quyền: kitchen.update_status)"
  }
  ```

#### 2.3. Phân tích nguyên nhân gốc rễ (Root Cause Analysis - RCA)
1. **Tại tầng Router (`server/src/modules/orders/order.routes.ts`):**
   ```typescript
   // Lines 39-44
   router.patch(
     '/items/:itemId/status',
     authenticate,
     requirePermissions('kitchen.update_status'),
     orderController.updateItemStatus
   );
   ```
   Router yêu cầu cứng quyền duy nhất là `kitchen.update_status`.

2. **Tại ma trận phân quyền (`server/src/lib/permissions.ts`):**
   ```typescript
   // Lines 129-140
   WAITER: [
     'branches.read',
     'tables.read',
     'tables.update_status',
     'reservations.read',
     'orders.read',
     'orders.create',
     'orders.update',
     'kitchen.read',
     'profile.read_own',
     'profile.update_own',
   ],
   ```
   Vai trò `WAITER` sở hữu quyền `orders.update` và `kitchen.read`, nhưng **không** được cấp quyền `kitchen.update_status` (vốn chỉ dành cho `CHEF`, `MANAGER`, `SUPER_ADMIN`).

3. **Mâu thuẫn thiết kế (Design Mismatch):**
   Nghiệp vụ "Phục vụ bưng món lên bàn cho khách" là hành vi nghiệp vụ của nhân viên phục vụ bàn (`WAITER`). Tuy nhiên, do dùng chung một endpoint đổi trạng thái cho cả Bếp lẫn Phục vụ mà chỉ cấu hình quyền của Bếp (`kitchen.update_status`), hệ thống đã vô tình tước quyền chuyển trạng thái `SERVED` của Waiter.

#### 2.4. Đánh giá mức độ ảnh hưởng (Impact Assessment)
- **Ảnh hưởng kinh doanh:** Ở môi trường thực tế, nếu nhân viên phục vụ sử dụng tài khoản Waiter trên ứng dụng điện thoại / tablet tại bàn, họ sẽ không thể bấm nút "Đã bưng món" (màn hình sẽ báo lỗi không có quyền).
- **Mức độ nghiêm trọng:** **Medium**. Không gây rò rỉ dữ liệu, không làm sập hệ thống hay sai lệch tài chính.
- **Biện pháp tạm thời (Workaround):** Bếp trưởng (`CHEF`) hoặc Quản lý ca (`MANAGER`) có quyền đổi món sang `SERVED` từ màn hình KDS Bếp hoặc màn hình Quản lý.

#### 2.5. Phương án khắc phục đề xuất (Proposed Remediation Plan)
Tuân thủ nguyên tắc an toàn Checkpoint 4.2: **Không tự ý sửa mã nguồn trong giai đoạn nghiệm thu.** Phương án sửa chữa được đề xuất cho bản phát hành vá lỗi (Patch Release):

1. **Cập nhật `order.routes.ts`:**
   Cho phép người có quyền `orders.update` (Waiter) HOẶC `kitchen.update_status` (Chef) gọi endpoint:
   ```typescript
   router.patch(
     '/items/:itemId/status',
     authenticate,
     requireAnyPermission('kitchen.update_status', 'orders.update'),
     orderController.updateItemStatus
   );
   ```

2. **Kiểm soát phân quyền theo trạng thái (Fine-grained State-based RBAC) trong `order.service.ts`:**
   - Nếu `status === 'COOKING'` hoặc `status === 'READY'`: Chỉ cho phép người có quyền `kitchen.update_status`.
   - Nếu `status === 'SERVED'`: Cho phép người có quyền `orders.update` hoặc `kitchen.update_status`.
   - Nếu `status === 'CANCELLED'`: Cho phép người có quyền `orders.cancel` hoặc `kitchen.update_status`.

---

### 3. KẾT LUẬN

Ngoại trừ lỗi DEF-01 thuộc kịch bản TC-RES-06, không phát hiện thêm bất kỳ lỗi crash, deadlock, sai số tài chính, rò rỉ dữ liệu hay vi phạm an toàn phiên nào khác trên toàn bộ 30 kịch bản còn lại.

# CHECKPOINT 4.2B — BÁO CÁO KHẮC PHỤC KHUYẾT TẬT DEF-01
# (DEF-01 HOTFIX REPORT: WAITER SERVED STATUS & STATE MACHINE GOVERNANCE)
## DỰ ÁN: HỆ THỐNG QUẢN LÝ NHÀ HÀNG & ĐẶT BÀN TRỰC TUYẾN HƯƠNG VIỆT RMS

**Mã lỗi:** `DEF-01`  
**Mức độ nghiêm trọng:** `MEDIUM`  
**Phân hệ:** Orders / Service / Kitchen KDS  
**Kịch bản phát hiện:** TC-RES-06 (Checkpoint 4.2)  
**Ngày khắc phục & nghiệm thu:** 29/11/2026  
**Môi trường thực thi:** `restaurant_test_db` (PostgreSQL 16)  

---

## 1. MÔ TẢ VẤN ĐỀ VÀ ĐIỀU TRA NGUYÊN NHÂN GỐC RỄ

### 1.1 Hiện tượng phát hiện tại Checkpoint 4.2
Tại kịch bản nghiệm thu **TC-RES-06**, Đầu bếp đổi trạng thái món ăn sang `READY` thành công (HTTP 200). Tuy nhiên, khi nhân viên Bồi bàn (`WAITER`) gửi request xác nhận đã phục vụ món cho khách:
- **Endpoint:** `PATCH /api/v1/orders/items/:itemId/status`
- **Request Body:** `{"status": "SERVED"}`
- **Kết quả thực tế:** Hệ thống trả về **HTTP 403 Forbidden**.

### 1.2 Nguyên nhân gốc rễ
1. **Ở tầng Route Middleware (`order.routes.ts`):**  
   Route được bảo vệ bởi middleware `requirePermissions('kitchen.update_status')`.  
   Trong ma trận phân quyền (`permissions.ts`), vai trò `WAITER` được cấp quyền `orders.update` nhưng **không** có quyền `kitchen.update_status` (vốn chỉ dành cho `CHEF` và `MANAGER`). Do đó, request của Waiter bị chặn ngay tại route middleware với mã lỗi 403.
2. **Ở tầng Controller & Service (`order.controller.ts` & `order.service.ts`):**  
   Hàm `updateItemStatus` không truyền thông tin người dùng đăng nhập (`authUser`) xuống service, khiến service không thể xác thực vai trò, không kiểm tra cách ly chi nhánh (`branchId`) và không kiểm soát được state machine theo từng vai trò cụ thể.
3. **Ở khối Catch Fallback (`order.service.ts`):**  
   Khối catch ban đầu chỉ re-throw `NotFoundError` và `BadRequestError`, thiếu `ForbiddenError`. Khi service ném lỗi `ForbiddenError`, lỗi bị nuốt và chuyển sang in-memory fallback, gây ra lỗi HTTP 404 giả lập.

---

## 2. QUY TẮC NGHIỆP VỤ & STATE MACHINE BẮT BUỘC ĐƯỢC THIẾT LẬP

Để giải quyết triệt để lỗi mà không làm suy yếu an ninh hệ thống, quy tắc phân quyền kết hợp chuyển trạng thái (Role-based State Machine) được thiết lập chặt chẽ như sau:

```mermaid
stateDiagram-v2
    [*] --> PENDING: Khách / Waiter đặt món
    PENDING --> COOKING: CHEF bấm tiếp nhận nấu (Trừ kho BOM)
    PENDING --> CANCELLED: Khách hủy khi chưa nấu
    COOKING --> READY: CHEF hoàn thành chế biến
    COOKING --> CANCELLED: Hủy món khi đang nấu (Hạch toán SPOILAGE)
    READY --> SERVED: WAITER bưng món phục vụ khách
    READY --> CANCELLED: Hủy món khi đã nấu xong (Hạch toán SPOILAGE)
    SERVED --> [*]: Hoàn tất món
```

### Các quy tắc thực thi:
1. **Vai trò Bồi bàn (`WAITER`):**
   - Chỉ được phép thực hiện chuyển trạng thái **`READY` → `SERVED`** khi món ăn đã được Bếp hoàn tất.
   - Bị cấm tuyệt đối chuyển món từ `PENDING` trực tiếp sang `SERVED` (HTTP 400 - Món chưa qua bếp).
   - Bị cấm tuyệt đối chuyển món từ `COOKING` trực tiếp sang `SERVED` (HTTP 400 - Món đang nấu chưa READY).
   - Bị cấm chuyển món sang `COOKING` hoặc `READY` (HTTP 403 - Waiter không có quyền can thiệp nghiệp vụ chế biến của bếp).
2. **Vai trò Đầu bếp (`CHEF`):**
   - Được cập nhật các trạng thái chế biến trong bếp: `PENDING` → `COOKING`, `COOKING` → `READY`, hoặc hủy món `CANCELLED`.
   - Bị cấm chuyển món sang `SERVED` (HTTP 403 - Đầu bếp không bưng món ra bàn phục vụ khách).
3. **Vai trò Thu ngân (`CASHIER`) và Khách hàng (`CUSTOMER`):**
   - Bị từ chối toàn diện tại route middleware (HTTP 403).
4. **Cách ly Chi nhánh (`Branch Isolation`):**
   - Waiter và Chef của Chi nhánh A bị cấm tuyệt đối cập nhật món thuộc phiên phục vụ của Chi nhánh B (HTTP 403).
5. **Phiên phục vụ đã đóng (`CLOSED`):**
   - Mọi thao tác cập nhật trạng thái món trong phiên đã đóng đều bị từ chối (HTTP 400).

---

## 3. CHI TIẾT CÁC THAY ĐỔI MÃ NGUỒN (FILES CHANGED & CODE DIFF)

### 3.1 `server/src/modules/orders/order.routes.ts`
Cho phép route tiếp nhận cả hai quyền `kitchen.update_status` (dành cho Chef/Manager) và `orders.update` (dành cho Waiter):

```diff
 router.patch(
   '/items/:itemId/status',
   authenticate,
-  requirePermissions('kitchen.update_status'),
+  requireAnyPermission('kitchen.update_status', 'orders.update'),
   orderController.updateItemStatus
 );
```

### 3.2 `server/src/modules/orders/order.controller.ts`
Truyền `authUser` từ `req.user` vào service để thực thi kiểm tra ngữ cảnh người dùng:

```diff
   async updateItemStatus(req: Request, res: Response, next: NextFunction) {
     try {
       const { itemId } = req.params;
-      const { status } = req.body;
-      const updated = await orderService.updateOrderItemStatus(itemId, status);
+      const { status, cancelReason } = req.body;
+      const authUser = (req as AuthenticatedRequest).user;
+      const updated = await orderService.updateOrderItemStatus(itemId, status, cancelReason, authUser);
       res.json({
         success: true,
         message: 'Cập nhật trạng thái món thành công',
```

### 3.3 `server/src/modules/orders/order.service.ts`
Bổ sung kiểm tra branch isolation, role-based transitions và sửa khối catch re-throw:

```diff
   async updateOrderItemStatus(
     itemId: string,
     status: 'COOKING' | 'READY' | 'SERVED' | 'CANCELLED',
-    cancelReason?: string
+    cancelReason?: string,
+    authUser?: TokenPayload
   ) {
+      // 1. Kiểm tra cách ly chi nhánh (Branch Isolation)
+      if (authUser && authUser.role !== 'SUPER_ADMIN' && authUser.branchId) {
+        const itemBranchId = currentItem.order?.session?.branchId;
+        if (itemBranchId && authUser.branchId !== itemBranchId) {
+          throw new ForbiddenError('Bạn không có quyền thao tác trên đơn hàng thuộc chi nhánh khác');
+        }
+      }
+
+      // 2. Kiểm tra trạng thái phiên phục vụ
+      if (currentItem.order?.session?.status === 'CLOSED') {
+        throw new BadRequestError('Không thể thay đổi trạng thái món ăn trong phiên phục vụ đã đóng');
+      }
+
+      // 3. Kiểm tra phân quyền chuyển trạng thái theo vai trò (Role-based state transition)
+      if (authUser) {
+        const role = authUser.role;
+        if (role === 'WAITER') {
+          if (status === 'COOKING' || status === 'READY') {
+            throw new ForbiddenError(
+              'Nhân viên bồi bàn không có quyền cập nhật trạng thái chế biến của bếp (yêu cầu Đầu bếp hoặc Quản lý)'
+            );
+          }
+          if (status === 'SERVED' && currentItem.status !== 'READY') {
+            throw new BadRequestError(
+              `Không thể phục vụ món khi món chưa được bếp chế biến xong ở trạng thái READY (Trạng thái hiện tại: "${currentItem.status}")`
+            );
+          }
+        } else if (role === 'CHEF') {
+          if (status === 'SERVED') {
+            throw new ForbiddenError(
+              'Đầu bếp không có quyền xác nhận phục vụ món tại bàn (yêu cầu Bồi bàn hoặc Quản lý)'
+            );
+          }
+        }
+      }
...
     } catch (err: any) {
-      if (err instanceof NotFoundError || err instanceof BadRequestError) throw err;
+      if (
+        err instanceof NotFoundError ||
+        err instanceof BadRequestError ||
+        err instanceof ForbiddenError
+      )
+        throw err;
```

---

## 4. KẾT QUẢ KIỂM THỬ XÁC MINH TOÀN DIỆN (13/13 PASS)

Đã tạo bộ kiểm thử tự động chuyên biệt tại `server/tests/def01_waiter_served.test.ts` bao gồm đầy đủ 13 tình huống kiểm thử bảo mật và phân quyền:

| STT | Kịch bản kiểm thử | Người thực hiện | Kết quả mong đợi | Kết quả thực tế | Trạng thái |
| :---: | :--- | :---: | :---: | :---: | :---: |
| **1** | Request không kèm Bearer Token | Anonymous | HTTP 401 Unauthorized | HTTP 401 Unauthorized | **PASS** |
| **2** | Gửi ID món ăn không tồn tại | Waiter | HTTP 404 Not Found | HTTP 404 Not Found | **PASS** |
| **3** | Thu ngân gọi cập nhật trạng thái món | Cashier | HTTP 403 Forbidden | HTTP 403 Forbidden | **PASS** |
| **4** | Khách hàng gọi cập nhật trạng thái món | Customer | HTTP 403 Forbidden | HTTP 403 Forbidden | **PASS** |
| **5** | Waiter Q1 cập nhật món chi nhánh Q3 | Waiter Q1 | HTTP 403 Forbidden (Branch scope) | HTTP 403 Forbidden | **PASS** |
| **6** | Waiter cập nhật PENDING → SERVED | Waiter | HTTP 400 Bad Request (chưa READY) | HTTP 400 Bad Request | **PASS** |
| **7** | Waiter tự chuyển món COOKING/READY | Waiter | HTTP 403 Forbidden (vượt quyền Bếp) | HTTP 403 Forbidden | **PASS** |
| **8** | Chef tiếp nhận nấu: PENDING → COOKING | Chef | HTTP 200 OK (Trừ kho theo BOM) | HTTP 200 OK | **PASS** |
| **9** | Waiter cập nhật COOKING → SERVED | Waiter | HTTP 400 Bad Request (chưa READY) | HTTP 400 Bad Request | **PASS** |
| **10** | Chef báo món xong: COOKING → READY | Chef | HTTP 200 OK | HTTP 200 OK | **PASS** |
| **11** | Chef cố tình chuyển món sang SERVED | Chef | HTTP 403 Forbidden (Chef không phục vụ) | HTTP 403 Forbidden | **PASS** |
| **12** | **Waiter cập nhật READY → SERVED** | **Waiter** | **HTTP 200 OK (Món đã phục vụ bàn)** | **HTTP 200 OK** | **PASS** |
| **13** | Manager chuyển món READY → SERVED | Manager | HTTP 200 OK (Toàn quyền điều hành) | HTTP 200 OK | **PASS** |

### Lệnh chạy kiểm thử:
```bash
npm run test --workspace=server tests/def01_waiter_served.test.ts
```
**Kết quả thực thi:**
```
 ✓ tests/def01_waiter_served.test.ts (13 tests) 379ms
 Test Files  1 passed (1)
      Tests  13 passed (13)
```

---

## 5. BẰNG CHỨNG THỰC THI TRỰC TIẾP TRÊN TEST DATABASE

Đã thực thi kịch bản luồng nghiệp vụ thực tế qua script `scratch/reaccept_tc_res_06.ts` kết nối trực tiếp vào `http://localhost:5000`:
- **Đơn hàng:** `ORD-005690`
- **Món ăn:** Món Bò Kho Tiêu Test BOM (ID: `daa8485b-3d6a-40d4-ad85-87572298c026`)
- **Luồng:** 
  1. Chef tiếp nhận COOKING: `HTTP 200`
  2. Chef hoàn thành READY: `HTTP 200`
  3. Waiter phục vụ SERVED: `HTTP 200`
- **Truy vấn kiểm chứng cơ sở dữ liệu vật lý PostgreSQL:**
  ```json
  {
    "id": "daa8485b-3d6a-40d4-ad85-87572298c026",
    "status": "SERVED",
    "servedAt": "2026-11-29T14:20:05.814Z",
    "itemName": "Món Bò Kho Tiêu Test BOM"
  }
  ```

---

## 6. KẾT LUẬN

Khuyết tật **DEF-01** đã được khắc phục hoàn toàn với đầy đủ các chốt chặn an ninh ở cả tầng Route, Controller và Service. Kịch bản nghiệm thu **TC-RES-06** chính thức chuyển trạng thái từ **FAIL sang PASS 100%**.

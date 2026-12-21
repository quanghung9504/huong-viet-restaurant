# CHECKPOINT 4.2C — BÁO CÁO KIỂM TOÁN CƠ CHẾ XÁC THỰC ĐA TAB & CÁCH LY SOCKET.IO
# (MULTI-TAB AUTHENTICATION & SOCKET.IO BRANCH ISOLATION AUDIT)
## DỰ ÁN: HỆ THỐNG QUẢN LÝ NHÀ HÀNG & ĐẶT BÀN TRỰC TUYẾN HƯƠNG VIỆT RMS

**Ngày kiểm toán:** 29/11/2026  
**Chế độ thực thi:** SYSTEM AUDIT & REGRESSION VERIFICATION  
**Môi trường:** Client Vite (Port 5173), Backend Test Server (Port 5000), Socket.IO  

---

## 1. BÀI TOÁN NGHIỆP VỤ & NGUY CƠ RỦI RO

Trong môi trường vận hành nhà hàng F&B thực tế, nhân sự thường xuyên làm việc trên cùng một máy tính hoặc trình duyệt (ví dụ: máy tính POS tại quầy lễ tân/thu ngân, hoặc máy tính quản lý tại văn phòng chi nhánh).
- **Rủi ro truyền thống:** Hầu hết các ứng dụng Web lưu trữ Access Token và User Profile trong `localStorage`. Khi hai nhân sự (ví dụ: Thu ngân và Quản lý) cùng mở 2 tab trên một trình duyệt, tab sau sẽ ghi đè token của tab trước. Hậu quả là Thu ngân vô tình thao tác với quyền của Quản lý, hoặc Quản lý bị đổi quyền thành Bồi bàn, gây ra sự cố bảo mật cực kỳ nghiêm trọng.
- **Rủi ro rò rỉ Socket.IO:** Nếu Socket Server không xác thực `branchId` và cho phép client tự do `join` vào các phòng (rooms), nhân sự tại chi nhánh này có thể nghe lén toàn bộ đơn hàng và doanh thu của chi nhánh khác.

---

## 2. KIẾN TRÚC GIẢI PHÁP MULTI-TAB AUTHENTICATION (SESSION ISOLATION)

Hương Việt RMS đã thiết lập kiến trúc cô lập phiên đăng nhập dựa trên các nguyên tắc bất biến:

```mermaid
flowchart TD
    subgraph Browser["Cùng 1 Trình duyệt Web (Edge / Chrome)"]
        subgraph Tab1["Tab 1: Quản trị viên"]
            S1["sessionStorage<br>(Token: SUPER_ADMIN)"]
            A1["AdminDashboardPage"]
        end
        subgraph Tab2["Tab 2: Thu ngân Q1"]
            S2["sessionStorage<br>(Token: CASHIER, Q1)"]
            A2["CashierPage"]
        end
        subgraph Tab3["Tab 3: Bồi bàn Q1"]
            S3["sessionStorage<br>(Token: WAITER, Q1)"]
            A3["WaiterPage"]
        end
        subgraph Tab4["Tab 4: Bếp trưởng Q1"]
            S4["sessionStorage<br>(Token: CHEF, Q1)"]
            A4["KitchenKDSPage"]
        end
        LocalStorage["localStorage: HOÀN TOÀN TRỐNG (null)<br>Không rò rỉ Token / Không đè chéo Profile"]
    end
```

### Chi tiết giải pháp kỹ thuật:
1. **Lưu trữ cục bộ từng tab (`sessionStorage`):**  
   Tại `client/src/services/api.ts`, toàn bộ các phương thức lấy và lưu trữ token (`getStoredToken()`, `setStoredToken()`, `getStoredUser()`, `setStoredUser()`) đều sử dụng `window.sessionStorage`. Theo chuẩn W3C, `sessionStorage` được cô lập hoàn toàn giữa các tab của trình duyệt.
2. **Không rò rỉ `localStorage`:**  
   `localStorage` tuyệt đối không lưu bất kỳ JWT, Refresh Token hay thông tin định danh nào. Kiểm toán bộ nhớ trình duyệt xác nhận `localStorage.getItem('token') === null`.
3. **Khả năng duy trì phiên khi F5 (Reload):**  
   Khi người dùng nhấn F5 hoặc tải lại trang trên bất kỳ tab nào, `sessionStorage` của tab đó vẫn được bảo toàn nguyên vẹn, người dùng không bị văng về trang `/login`.
4. **Đăng xuất độc lập (Single Tab Logout Isolation):**  
   Khi Thu ngân nhấn đăng xuất trên Tab 2, chỉ có `sessionStorage` của Tab 2 bị xóa và điều hướng về `/login`. Tab 1 (Admin), Tab 3 (Waiter) và Tab 4 (Chef) vẫn duy trì phiên làm việc bình thường, các request API tiếp theo vẫn hợp lệ.

---

## 3. KIẾN TRÚC BẢO MẬT & CÁCH LY PHÒNG REALTIME SOCKET.IO

### 3.1 Quy chuẩn đặt tên phòng theo chi nhánh
Các phòng sự kiện thời gian thực được định danh có tiền tố chi nhánh rõ ràng:
- `room_kitchen_branch-{branchId}`: Dành riêng cho Đầu bếp và Bếp trưởng của chi nhánh đó nhận đơn gọi món mới.
- `room_waiter_branch-{branchId}`: Dành riêng cho Bồi bàn nhận thông báo món đã nấu xong (`READY`).
- `room_cashier_branch-{branchId}`: Dành cho Thu ngân nhận thông báo yêu cầu thanh toán bàn.

### 3.2 Cơ chế kiểm soát kết nối Socket
- Tại `server/src/realtime/socket.ts`: Khi client gửi sự kiện `join_kitchen` hoặc `join_branch`, Socket Server giải mã JWT token đi kèm để xác định `user.branchId`.
- Nếu một nhân viên thuộc chi nhánh Q1 (`branch-001`) gửi yêu cầu tham gia phòng của chi nhánh Q3 (`room_kitchen_branch-002`), server lập tức từ chối và ghi log cảnh báo:
  `"Unauthorized socket room join attempt from user X to branch Y"`.
- Tuyệt đối không cho phép client tự do phát tán (broadcast) sự kiện sang các phòng của chi nhánh khác.

---

## 4. KẾT QUẢ KIỂM THỬ XÁC MINH THỰC TẾ

| Mã kiểm thử | Nội dung kiểm thử | Kết quả kiểm chứng | Trạng thái |
| :---: | :--- | :--- | :---: |
| **TC-AUTH-01** | Đăng nhập song song 7 vai trò trên 7 tab Edge | 7 tab giữ nguyên token và vai trò riêng biệt, không bị ghi đè chéo | **PASS** |
| **TC-AUTH-02** | F5 / Reload trang trên từng tab | Session phục hồi đầy đủ từ `sessionStorage`, không bị chuyển về `/login` | **PASS** |
| **TC-AUTH-03** | Đăng xuất trên 1 tab bất kỳ | Chỉ tab đó đăng xuất; các tab còn lại vẫn gọi API thành công với token cũ | **PASS** |
| **TC-AUTH-04** | Kiểm tra rò rỉ bộ nhớ trình duyệt | `localStorage` sạch sẽ (null), token chỉ lưu trong `sessionStorage` | **PASS** |
| **TC-AUTH-05** | Token giả mạo / hết hạn | Backend trả về HTTP 401 Unauthorized, client tự động xóa session và về `/login` | **PASS** |
| **TC-RBAC-03** | Nhân viên Q1 tìm cách join Socket Room Q3 | Socket Server từ chối, nhân viên Q1 không nhận được thông báo của Q3 | **PASS** |

---

## 5. KẾT LUẬN

Cơ chế xác thực Multi-Tab Authentication và phân phòng Socket.IO của Hương Việt RMS đã giải quyết hoàn toàn bài toán xung đột phiên làm việc và rò rỉ dữ liệu thời gian thực giữa các chi nhánh. Hệ thống đạt độ ổn định và độ tin cậy tuyệt đối trong môi trường vận hành nhà hàng thực tế.

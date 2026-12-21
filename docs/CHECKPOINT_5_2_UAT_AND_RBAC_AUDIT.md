# CHECKPOINT 5.2 — KIỂM TOÁN PHÂN QUYỀN RBAC, MULTI-TAB VÀ 31 KỊCH BẢN UAT
## (RBAC, MULTI-TAB AUTHENTICATION & FULL 31 UAT SCENARIOS AUDIT)
### HỆ THỐNG QUẢN LÝ NHÀ HÀNG & ĐẶT BÀN TRỰC TUYẾN HƯƠNG VIỆT RMS

**Dự án:** Hương Việt RMS  
**Giai đoạn:** Checkpoint 5.2 — Final Evidence Consolidation & Production Readiness Audit  
**Chế độ:** EVIDENCE VERIFICATION & UAT RECONCILIATION  
**Thời điểm thực hiện:** 30/11/2026  

---

## 1. KIỂM TOÁN KIẾN TRÚC XÁC THỰC NHIỀU TAB (MULTI-TAB AUTHENTICATION)

Trong vận hành nhà hàng thực tế, máy tính bảng hoặc máy tính trạm POS tại quầy thường mở nhiều tab song song cho các nhân sự khác nhau cùng làm việc (ví dụ: Tab 1 cho Thu ngân POS, Tab 2 cho Bồi bàn, Tab 3 cho Quản lý theo dõi KDS).

### 1.1 Cơ chế lưu trữ Token cô lập (`sessionStorage`)
Kiểm toán mã nguồn client tại `client/src/services/api.ts`:
- **Chính sách lưu trữ duy nhất:** Toàn bộ JWT Access Token và thông tin User Profile chỉ được phép ghi vào `sessionStorage`:
  ```typescript
  // client/src/services/api.ts (Lines 37-53)
  export const getToken = (): string | null => {
    return sessionStorage.getItem('token');
  };

  export const setAuthData = (token: string, user: any) => {
    sessionStorage.setItem('token', token);
    sessionStorage.setItem('user', JSON.stringify(user));
    // Dọn dẹp sạch sẽ localStorage để không bao giờ rò rỉ token sang tab khác
    localStorage.removeItem('token');
    localStorage.removeItem('user');
  };
  ```
- **Bảo mật tuyệt đối:**
  - `sessionStorage` của trình duyệt web được cô lập độc lập cho từng Tab.
  - Khi người dùng đăng nhập tài khoản Bồi bàn ở Tab 1 và tài khoản Thu ngân ở Tab 2, hai phiên đăng nhập hoàn toàn độc lập, không ghi đè dữ liệu lên nhau.
  - Lệnh dọn dẹp `localStorage.removeItem` xóa sạch mọi dữ liệu di sản cũ, loại trừ 100% rủi ro token leakage giữa các tab trình duyệt.

---

## 2. KIỂM TOÁN HỆ THỐNG PHÂN QUYỀN RBAC (ROLE-BASED ACCESS CONTROL)

Hệ thống Hương Việt RMS định nghĩa 8 vai trò người dùng cùng khách vãng lai, được bảo vệ đa tầng từ Giao diện Frontend, Định tuyến Router đến Tầng Dịch vụ Backend:

```
[Khách vãng lai (Guest)]   -> Chỉ thấy 5 mục Khám phá (Trang chủ, Thực đơn, Khuyến mãi, Tra cứu, Về chúng tôi)
[Khách hàng (CUSTOMER)]     -> Cổng thành viên, Đặt bàn trực tuyến, Lịch sử đặt bàn, Đơn hàng cá nhân
[Bồi bàn (WAITER)]          -> Sơ đồ bàn, Mở bàn, Gọi món, Xác nhận phục vụ món (SERVED)
[Đầu bếp (CHEF)]            -> Màn hình bếp KDS Realtime, Chuyển món COOKING (trừ BOM), Báo món READY
[Thu ngân (CASHIER)]        -> POS thanh toán, Áp dụng Voucher, In hóa đơn tạm/VAT, Đóng phiên phục vụ
[Thủ kho (INVENTORY_MGR)]   -> Quản lý tồn kho, Đơn mua hàng PO, Đóng băng & Kiểm kê kho, AI Dự báo
[Lễ tân (RECEPTIONIST)]     -> Sơ đồ bàn 2D, Tiếp nhận đặt bàn, Check-in khách đến
[Quản lý (MANAGER)]         -> Giám sát vận hành chi nhánh, Duyệt PO Cấp 1, Báo cáo doanh thu ca
[Super Admin (SUPER_ADMIN)] -> Quản trị toàn hệ thống, Quản lý tài khoản, Cấu hình chi nhánh, Chốt sổ kiểm kê Cấp 2
```

### 2.1 Ma trận điều hướng giao diện (Navigation Scoping Matrix)
- Suite kiểm thử `server/tests/navigation_matrix.test.ts` gồm đúng **31 tests** xác thực việc ẩn hoàn toàn các menu bị cấm theo từng vai trò.
- Ví dụ: Thu ngân không thể nhìn thấy menu Kho hoặc KDS; Bồi bàn không thể nhìn thấy menu Doanh thu hoặc Admin; Khách hàng không thể nhìn thấy bất kỳ menu vận hành nội bộ nào.

### 2.2 Cách ly dữ liệu chi nhánh (Branch Data Isolation)
- Ngoại trừ `SUPER_ADMIN` có quyền liên chi nhánh, tất cả các vai trò từ `MANAGER` trở xuống đều bị ràng buộc chặt chẽ bởi thuộc tính `branchId` gắn trong JWT Token.
- Khi truy cập tài nguyên của chi nhánh khác (đơn hàng, phiên phục vụ, tồn kho, báo cáo), hệ thống Backend chặn đứng với mã lỗi **HTTP 403 Forbidden**.

---

## 3. TỔNG HỢP NGHIỆM THU 31 KỊCH BẢN UAT (USER ACCEPTANCE TESTING)

Toàn bộ 31 kịch bản kiểm thử chấp nhận người dùng thuộc 5 phân hệ cốt lõi đã được kiểm toán đối chiếu với bằng chứng thực tế tại Checkpoint 4.2 và Checkpoint 4.3:

### Bảng Ma trận Nghiệm thu 31 Kịch bản

| Nhóm | Mã Kịch bản | Tên kịch bản kiểm thử | Vai trò | Kết quả C4.2 | Kết quả C4.3/C5.2 | Đánh giá kỹ thuật |
| :---: | :--- | :--- | :--- | :---: | :---: | :--- |
| **A** | **TC-AUTH-01** | Đăng nhập song song 7 vai trò trên 7 tab | 7 Roles | **PASS** | **PASS** | `sessionStorage` cô lập hoàn toàn |
| **A** | **TC-AUTH-02** | F5 Reload trang giữ nguyên phiên | Waiter, Chef | **PASS** | **PASS** | Khôi phục session mượt mà |
| **A** | **TC-AUTH-03** | Đăng xuất 1 tab không mất phiên tab khác | Cashier | **PASS** | **PASS** | Tab khác tiếp tục hoạt động |
| **A** | **TC-AUTH-04** | Kiểm tra lưu trữ token an toàn trong browser | 7 Roles | **PASS** | **PASS** | `localStorage` sạch (null) |
| **A** | **TC-AUTH-05** | Token giả mạo hoặc hết hạn | Bất kỳ | **PASS** | **PASS** | Trả 401, chuyển về `/login` |
| **B** | **TC-RBAC-01** | Waiter truy cập tài nguyên bị cấm (Kho, POS) | Waiter | **PASS** | **PASS** | Trả HTTP 403 Forbidden |
| **B** | **TC-RBAC-02** | Cách ly dữ liệu chi nhánh (HV-Q1 vs HV-Q3) | Manager Q1 | **PASS** | **PASS** | Không can thiệp chi nhánh khác |
| **B** | **TC-RBAC-03** | Cách ly WebSocket / Socket.IO theo chi nhánh | Staff Q1 | **PASS** | **PASS** | Chặn join room bếp khác |
| **B** | **TC-RBAC-04** | Khách hàng truy cập API nội bộ | Customer | **PASS** | **PASS** | Chặn toàn diện HTTP 403 |
| **B** | **TC-RBAC-05** | Super Admin truy cập toàn quyền liên chi nhánh | Admin | **PASS** | **PASS** | Đọc/quản trị 2 chi nhánh |
| **B** | **TC-RBAC-06** | Phòng chống leo thang đặc quyền | Waiter | **PASS** | **PASS** | Chặn tự cấp quyền Admin |
| **C** | **TC-RES-01** | Khách hàng đặt bàn trực tuyến qua Web | Customer | **PASS** | **PASS** | Mã RES, trạng thái CONFIRMED |
| **C** | **TC-RES-02** | Lễ tân check-in khách và mở bàn | Receptionist | **PASS** | **PASS** | Bàn OCCUPIED, mở ServiceSession |
| **C** | **TC-RES-03** | Bồi bàn tạo Order tại bàn cho khách | Waiter | **PASS** | **PASS** | Món ghi nhận trạng thái PENDING |
| **C** | **TC-RES-04** | Đồng bộ đơn hàng tức thời lên Bếp (KDS) | Chef | **PASS** | **PASS** | Socket.IO cập nhật ngay lập tức |
| **C** | **TC-RES-05** | Bếp nấu món (Trừ kho tự động theo BOM) | Chef | **PASS** | **PASS** | Món COOKING, sinh EXPORT_RECIPE |
| **C** | **TC-RES-06** | **Bếp báo READY & Bồi bàn phục vụ SERVED** | **Chef/Waiter** | **FAIL** | **PASS** | **DEF-01 Fixed: Waiter phục vụ thành công** |
| **D** | **TC-INV-01** | Thủ kho tạo đơn mua hàng (PO) | Stockkeeper | **PASS** | **PASS** | PO trạng thái PENDING_APPROVAL |
| **D** | **TC-INV-02** | Dual 4-Eyes Cấp 1: Phê duyệt đơn mua hàng | Stock/Manager | **PASS** | **PASS** | Tự duyệt 403, Quản lý duyệt 200 |
| **D** | **TC-INV-03** | Nhập kho nguyên liệu và cập nhật số dư | Stockkeeper | **PASS** | **PASS** | Tồn kho tăng, sinh log IMPORT |
| **D** | **TC-INV-04** | Độ chính xác tính toán số thập phân (14,4) | Kitchen/Stock | **PASS** | **PASS** | Trừ chính xác 4 chữ số thập phân |
| **D** | **TC-INV-05** | Hủy món đang nấu và hạch toán hao hụt | Chef | **PASS** | **PASS** | Chuyển EXPORT_SPOILAGE |
| **D** | **TC-INV-06** | Đóng băng vận hành kho khi kiểm kê (Freeze) | Stockkeeper | **PASS** | **PASS** | COUNTING chặn mọi biến động kho |
| **D** | **TC-INV-07** | Dual 4-Eyes Cấp 1 & Cấp 2 trong kiểm kê | Stock/Mgr/Adm | **PASS** | **PASS** | Phân tách người tạo/duyệt/chốt sổ |
| **D** | **TC-INV-08** | Chốt sổ kiểm kê và điều chỉnh tồn kho tự động | Super Admin | **PASS** | **PASS** | Tự động sinh ADJUSTMENT, POSTED |
| **E** | **TC-POS-01** | Thu ngân in hóa đơn tạm tính (Provisional) | Cashier | **PASS** | **PASS** | Tính đúng Tiền món + VAT + Phí |
| **E** | **TC-POS-02** | Áp dụng mã giảm giá / Voucher khuyến mãi | Cashier | **PASS** | **PASS** | Giảm đúng định mức voucher |
| **E** | **TC-POS-03** | Thanh toán tiền mặt với Idempotency Key | Cashier | **PASS** | **PASS** | Khóa Idempotent chống thu lặp |
| **E** | **TC-POS-04** | Xuất hóa đơn VAT chính thức (Official) | Cashier | **PASS** | **PASS** | Hóa đơn chuyển PAID, lưu DB |
| **E** | **TC-POS-05** | Đóng phiên phục vụ và giải phóng bàn | Cashier/Waiter| **PASS** | **PASS** | Session CLOSED, bàn AVAILABLE |
| **E** | **TC-POS-06** | Đối soát báo cáo doanh thu cuối ngày | Manager | **PASS** | **PASS** | Khớp chính xác với các hóa đơn |

---

## 4. KẾT LUẬN NGHIỆM THU UAT & RBAC

1. **Tỷ lệ đạt UAT:** **31/31 kịch bản ĐẠT (100.0% PASS)**.
2. **Khuyết tật DEF-01:** Đã khép lại hoàn toàn, kịch bản TC-RES-06 đã chuyển từ FAIL sang PASS.
3. **Tính độc lập nhiều tab:** Được chứng minh qua kịch bản kiểm thử thực tế và cơ chế `sessionStorage`.
4. **Phân quyền và bảo mật:** 8 vai trò hoạt động chuẩn xác, không xảy ra rò rỉ dữ liệu hoặc quyền hạn giữa các ca làm việc.

# CHECKPOINT 5.2C — PHASE 4: UAT ROUTE AUDIT & CHECKLIST CORRECTION
## ĐỐI CHIẾU TOÀN BỘ ROUTE THỰC TẾ TRONG `client/src/App.tsx` & RBAC

**Dự án:** Hương Việt RMS  
**Checkpoint:** 5.2C — Phase 4  
**File đối chiếu:** `client/src/App.tsx`, `client/src/components/ProtectedRoute.tsx`, `client/src/config/navigationConfig.ts`, `client/src/pages/LoginPage.tsx`  
**File đã cập nhật:** `docs/CHECKPOINT_5_2B_REAL_WORLD_UAT_CHECKLIST.md`  
**Không tạo route giả trong mã nguồn ứng dụng.**

---

## 1. BẢNG ĐỐI CHIẾU ROUTE CŨ vs ROUTE THỰC TẾ ĐÃ XÁC MINH

| Route cũ trong Checklist | Route thực tế xác minh trong `App.tsx` | Component đích | `ProtectedRoute` (`allowedRoles`) | Trạng thái |
| :--- | :--- | :--- | :--- | :---: |
| `/admin` (gán cho `SUPER_ADMIN` ở bảng cũ) | `/super-admin` (landing mặc định của `SUPER_ADMIN`; vẫn vào được `/admin`) | `SuperAdminDashboardPage` | `['SUPER_ADMIN']` | **ĐÃ SỬA** |
| `/manager` | `/admin` | `AdminDashboardPage` | `['SUPER_ADMIN', 'MANAGER', 'ADMIN', 'RESTAURANT_MANAGER']` | **ĐÃ SỬA** |
| `/booking` | `/reservation` | `ReservationPage` | Public (không bọc `ProtectedRoute`) | **ĐÃ SỬA** |
| `/inventory/po` | `/inventory` (Tab Đơn mua hàng PO) | `InventoryPage` | `['SUPER_ADMIN', 'MANAGER', 'ADMIN', 'RESTAURANT_MANAGER', 'INVENTORY_MANAGER', 'INVENTORY_STAFF']` | **ĐÃ SỬA** |
| `/inventory/stocktake` | `/inventory` (Tab Kiểm kê kho) | `InventoryPage` | `['SUPER_ADMIN', 'MANAGER', 'ADMIN', 'RESTAURANT_MANAGER', 'INVENTORY_MANAGER', 'INVENTORY_STAFF']` | **ĐÃ SỬA** |
| `/manager/shifts` | `/admin/shifts` | `ShiftSchedulerPage` | `['SUPER_ADMIN', 'MANAGER', 'ADMIN', 'RESTAURANT_MANAGER']` | **ĐÃ SỬA** |
| `/reports` | `/admin/reports` (và `/admin`) | `AdminDashboardPage` | `['SUPER_ADMIN', 'MANAGER', 'ADMIN', 'RESTAURANT_MANAGER']` | **ĐÃ SỬA** |
| `/forecast` | `/admin/forecast` | `AIForecastPage` | `['SUPER_ADMIN', 'MANAGER', 'ADMIN', 'RESTAURANT_MANAGER', 'INVENTORY_MANAGER']` | **ĐÃ SỬA** |
| `/403` hoặc `/unauthorized` | `/forbidden` | `ForbiddenPage` | Public (đích chuyển hướng khi sai vai trò) | **ĐÃ SỬA** |

---

## 2. XÁC MINH REDIRECT, DEEP LINK & CHỐNG VÒNG LẶP

- **Chưa đăng nhập truy cập route bảo vệ:** `ProtectedRoute` chuyển hướng `<Navigate to="/login" state={{ from: location }} replace />`. `/login` là route công khai $\rightarrow$ **0 vòng lặp redirect**.
- **Đã đăng nhập nhưng sai vai trò:** `ProtectedRoute` chuyển hướng `<Navigate to="/forbidden" replace />`. `/forbidden` là route công khai $\rightarrow$ **0 vòng lặp redirect**.
- **Tài khoản bị khóa (`isActive === false`):** `ProtectedRoute` chuyển hướng `/login` kèm thông báo state $\rightarrow$ **0 vòng lặp redirect**.
- **Bảo toàn Deep Link sau khi đăng nhập:** `LoginPage.tsx` đọc `redirect` query hoặc `location.state.from.pathname`; nếu `canRoleAccessRoute(user.role, targetPath)` hợp lệ thì chuyển thẳng tới `targetPath`, ngược lại chuyển về `getDefaultLandingPage(user.role)`.
- **Trang đích mặc định (`getDefaultLandingPage`):**
  - `SUPER_ADMIN` $\rightarrow$ `/super-admin`
  - `MANAGER` $\rightarrow$ `/admin`
  - `RECEPTIONIST` $\rightarrow$ `/reception`
  - `WAITER` $\rightarrow$ `/waiter`
  - `CHEF` $\rightarrow$ `/kitchen`
  - `CASHIER` $\rightarrow$ `/cashier`
  - `INVENTORY_MANAGER` $\rightarrow$ `/inventory`
  - `CUSTOMER` $\rightarrow$ `/customer`

---

**Phase 4 hoàn tất 100%. Toàn bộ đường dẫn trong `CHECKPOINT_5_2B_REAL_WORLD_UAT_CHECKLIST.md` đã khớp với router thực tế.**

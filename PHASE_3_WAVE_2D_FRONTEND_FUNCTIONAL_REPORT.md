# PHASE 3 — WAVE 2D: 8-ROLE FRONTEND FUNCTIONAL INTEGRITY REPORT

**Dự án:** Hệ thống Quản lý Nhà hàng & Đặt bàn Trực tuyến Hương Việt RMS  
**Base Git HEAD:** `6a0d1aaf520f82e7ece20022e77027ae47aad694` (preserved untouched)  
**Build Gate:** `npm run build --workspace=client` (`tsc && vite build`) — **Exit 0** (2,457 modules transformed, 0 TypeScript errors)  
**Simple Business UI Compliance:** Bảo toàn hệ màu phẳng (`#FFFFFF`, `#F7F7F7`, `#E5E5E5`, `#292929`, `#8F2635`, `#27834A`, `#D69A24`, `#C73535`), không thêm gradient/glassmorphism, không thêm dữ liệu mẫu giả.

---

## 1. Tóm tắt nghiệm thu Wave 2D (`DEF-FE-02` → `DEF-FE-14`)

| Mã DEF | Phân hệ / Vai trò | Mô tả khắc phục | Trạng thái |
| --- | --- | --- | --- |
| `DEF-FE-02` | Kitchen KDS (`CHEF` / `KITCHEN_STAFF`) | Ẩn nút `SERVED` với `CHEF`/`KITCHEN_STAFF`, thay bằng trạng thái `"Đã báo phục vụ bưng ra bàn"` (loại bỏ lỗi 403) | `FIXED_VERIFIED` |
| `DEF-FE-03` | Inventory / Stocktake (`INVENTORY_MANAGER`, `MANAGER`, `SUPER_ADMIN`) | Tích hợp đầy đủ giao diện phiên kiểm kê Stocktake (`DRAFT → START_COUNTING → COUNTING → SUBMIT → APPROVE/REJECT → REOPEN → POST`) kèm khóa Operational Freeze & kiểm soát 4 mắt Level 1/2 trong `StockAuditTab.tsx` | `FIXED_VERIFIED` |
| `DEF-FE-04` | Inventory API Client | Sửa đường dẫn `api.getBranchInventory` từ `/inventory/branch/${branchId}` (404) sang `/inventory/branches/${branchId}/stock` | `FIXED_VERIFIED` |
| `DEF-FE-05` | Cashier / Manager Refund UI | Ẩn nút hoàn tiền khỏi `CASHIER` ở `InvoicesListTab.tsx`; nối luồng mở modal & thực thi `api.refundInvoice` đầy đủ cho `MANAGER`/`SUPER_ADMIN` trên `CashierPage.tsx`, `InvoiceDetailModal.tsx` và `RefundsTab.tsx` | `FIXED_VERIFIED` |
| `DEF-FE-06` | Customer Portal (`CUSTOMER`) | Sửa cả 2 nút `"Đặt bàn mới"` / `"Đặt bàn ngay"` từ `navigate('/booking')` (404) sang `navigate('/reservation')` | `FIXED_VERIFIED` |
| `DEF-FE-07` | Register Page & AuthContext | Thêm `register()` trong `AuthContext.tsx` đồng bộ `token`, `user` và `reconnectSocket(token)`; `RegisterPage.tsx` dùng `useAuth().register()` | `FIXED_VERIFIED` |
| `DEF-FE-08` | Admin Dashboard CSV Export | Thay `window.open('/api/v1/reports/export-csv')` (401) bằng `api.exportReportCsv()` gửi `Authorization: Bearer` + Blob download kèm error banner | `FIXED_VERIFIED` |
| `DEF-FE-09` | Reception Page (`RECEPTIONIST`) | Xóa dữ liệu giả (`SV-1763`, `18:45 - Hiện tại`, `1.245.000đ`), sửa nút đóng `X` về `setSelectedCode('')`, nối nút Check-in với `api.checkInReservation`/`api.updateTableStatus`, thay nút no-op `"Chuyển bàn"` bằng điều hướng phục vụ bàn | `FIXED_VERIFIED` |
| `DEF-FE-10` | Admin Dashboard & AI Forecast | Tách điều kiện `loading` khỏi `error || !data`, hiển thị error state rõ ràng kèm nút `"Thử lại"` (không kẹt loading vô hạn) | `FIXED_VERIFIED` |
| `DEF-FE-11` | Multi-Branch Frontend (`SUPER_ADMIN`, Q1/Q3) | Bỏ hardcode `'branch-001'` và `area-001..003` Q1 tại `ReservationPage.tsx`, `HomePage.tsx`, `InventoryPage.tsx` (thêm bộ chọn chi nhánh cho `SUPER_ADMIN`), `CreatePurchaseOrderModal.tsx` | `FIXED_VERIFIED` |
| `DEF-FE-12` | Reservation Timezone | Sửa `` `${date}T${time}:00.000Z` `` thành `` `${date}T${time}:00+07:00` `` tại cả `checkCapacity` và `createReservation` trong `ReservationPage.tsx` (chấm dứt lệch `+7h`) | `FIXED_VERIFIED` |
| `DEF-FE-13` | Purchase Orders UI | Thêm nút `SUBMIT` cho PO ở trạng thái `DRAFT`, giữ nguyên trạng thái `PARTIALLY_RECEIVED` trong `InventoryPage.tsx` & `PurchaseOrdersTab.tsx`, tính đúng số lượng còn lại (`expectedQty - receivedQty`) cho các đợt nhận hàng tiếp theo | `FIXED_VERIFIED` |
| `DEF-FE-14` | SuperAdmin Audit Log & RBAC Route | Hiển thị đúng `oldValues`/`newValues` của AuditLog tại `SuperAdminDashboardPage.tsx`, thêm `required` cho chọn chi nhánh, bổ sung `'INVENTORY_STAFF'` vào route `/admin/forecast` trong `App.tsx` | `FIXED_VERIFIED` |

---

## 2. Danh sách file Frontend đã chỉnh sửa trong Wave 2D

- `client/src/pages/KitchenKDSPage.tsx` (`DEF-FE-02`)
- `client/src/components/inventory/StockAuditTab.tsx` (`DEF-FE-03`)
- `client/src/pages/InventoryPage.tsx` (`DEF-FE-03`, `DEF-FE-11`, `DEF-FE-13`, `DEF-FE-15` modal stack)
- `client/src/components/inventory/PurchaseOrdersTab.tsx` (`DEF-FE-13`)
- `client/src/components/inventory/CreatePurchaseOrderModal.tsx` (`DEF-FE-11`, `DEF-FE-13`, `DEF-FE-15` raw LaTeX)
- `client/src/services/api.ts` (`DEF-FE-04`, `DEF-FE-08`)
- `client/src/pages/CashierPage.tsx`, `client/src/components/cashier/InvoicesListTab.tsx`, `client/src/components/cashier/RefundsTab.tsx` (`DEF-FE-05`)
- `client/src/pages/CustomerPortalPage.tsx` (`DEF-FE-06`)
- `client/src/context/AuthContext.tsx`, `client/src/pages/RegisterPage.tsx` (`DEF-FE-07`)
- `client/src/pages/AdminDashboardPage.tsx`, `client/src/pages/AIForecastPage.tsx` (`DEF-FE-08`, `DEF-FE-10`)
- `client/src/pages/ReceptionPage.tsx` (`DEF-FE-09`)
- `client/src/pages/ReservationPage.tsx`, `client/src/pages/HomePage.tsx` (`DEF-FE-11`, `DEF-FE-12`, `DEF-UI-01`)
- `client/src/pages/SuperAdminDashboardPage.tsx`, `client/src/App.tsx` (`DEF-FE-14`)

---

## 3. Nghiệm thu Wave 2D

- `npm run build --workspace=client` (`tsc && vite build`): **Exit 0**.
- **Wave 2D Gate Decision:** **ACCEPTED — READY TO PROCEED TO WAVE 2E**.

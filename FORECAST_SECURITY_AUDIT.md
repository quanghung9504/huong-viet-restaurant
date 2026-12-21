# HƯƠNG VIỆT RMS — FORECAST SECURITY, RBAC & CACHE ISOLATION AUDIT

**Phạm vi:** `forecast.routes.ts`, `forecast.controller.ts`, `forecast.service.ts`, `AIForecastPage.tsx`  
**8 vai trò chính thức:** Bảo toàn 100% `UserRole` enum & `ROLE_PERMISSIONS` (không tạo role thứ 9, không đổi bảng quyền gốc).

---

## 1. Ma trận kiểm soát RBAC & Branch Scope

| Endpoint / Hành động | `SUPER_ADMIN` | `MANAGER` (Q1/Q3) | `INVENTORY_MANAGER` (Q1/Q3) | Các role khác (`CASHIER`, `WAITER`, `CHEF`, `RECEPTIONIST`, `CUSTOMER`) | Unauthenticated |
|---|---|---|---|---|---|
| `GET /api/v1/forecasts/revenue` | `200` (Toàn hệ thống hoặc 1 chi nhánh hợp lệ) | `200` (Chỉ chi nhánh của mình) | **`403 Forbidden`** (Không có `reports.read`) | **`403 Forbidden`** | **`401 Unauthorized`** |
| `GET /api/v1/forecasts/revenue?branchId=<khác>` | `200` (nếu tồn tại) / `400` (nếu không tồn tại) | **`403 Forbidden`** | **`403 Forbidden`** | **`403 Forbidden`** | **`401 Unauthorized`** |
| `GET /api/v1/forecasts/ingredients` | `200` | `200` (Chi nhánh của mình) | `200` (Chỉ chi nhánh của mình) | **`403 Forbidden`** | **`401 Unauthorized`** |
| `GET /api/v1/forecasts/ingredients?branchId=<khác>` | `200` / `400` | **`403 Forbidden`** | **`403 Forbidden`** | **`403 Forbidden`** | **`401 Unauthorized`** |
| `?days=99` hoặc `?days=abc` | **`400 BadRequest`** | **`400 BadRequest`** | **`400 BadRequest`** | `403` | `401` |

---

## 2. Cách ly Cache & Hiệu năng (Phase 7)

- **Cache Key cô lập chi nhánh:** `REV|<branchId hoặc ALL>|<horizonDays>|<FORECAST_MODEL_VERSION>|<invoiceCount>|<latestInvoiceTimestamp>` với TTL 60 giây.
- **Không rò rỉ xuyên chi nhánh:** Hai Manager ở Q1 và Q3 luôn dùng 2 khóa cache khác nhau (`branch-001` vs `branch-002`); khi có hóa đơn `PAID` mới, `invoiceCount` và `latestInvoiceTimestamp` thay đổi tự động làm mới cache (auto-invalidation).
- **Hiệu năng truy vấn:** Truy vấn Prisma chỉ `select` các cột cần thiết (`id`, `finalAmount`, `paidAt`, `createdAt`, `session.guestCount`), sử dụng `Promise.all` song song cho `Ingredient`, `InventoryMovement.groupBy`, và `PurchaseOrderItem` — không có N+1 query.

# CHECKPOINT 4.0 — BASELINE AUDIT REPORT
## HƯƠNG VIỆT RESTAURANT MANAGEMENT SYSTEM (RMS)
### FULL SYSTEM CODEBASE, INFRASTRUCTURE & REPOSITORY BASELINE

**Dự án:** Hệ thống Quản lý Nhà hàng & Đặt bàn Trực tuyến Hương Việt RMS  
**Môi trường:** Production (`restaurant_db` - READ-ONLY) | Staging/Test (`restaurant_test_db`)  
**Git Baseline Commit:** `6a0d1aaf520f82e7ece20022e77027ae47aad694`  
**Ngày kiểm toán:** 27/11/2026  
**Chế độ:** Controlled Full-System Audit & Implementation  

---

## 1. MỤC TIÊU KIỂM TOÁN BASELINE

Xác minh tính toàn vẹn của mã nguồn, hạ tầng cơ sở dữ liệu và cấu hình môi trường trước khi tiến hành hoàn thiện toàn diện hệ thống phục vụ nghiệm thu thực tế:
1. Xác thực tính bất biến của Git Baseline (`6a0d1aaf520f82e7ece20022e77027ae47aad694`).
2. Xác minh tính toàn vẹn và cô lập tuyệt đối của Production Database (`restaurant_db`).
3. Khảo sát 21 trang giao diện người dùng (Frontend Pages) và các thành phần định tuyến.
4. Kiểm toán 8 vai trò người dùng (Roles) và ma trận phân quyền (RBAC Matrix).
5. Đánh giá tính sẵn sàng của 25 bộ kiểm thử tự động (Vitest Suites).

---

## 2. KẾT QUẢ KIỂM TOÁN HẠ TẦNG & CƠ SỞ DỮ LIỆU

### 2.1. Git Metadata & Invariants
- **HEAD Commit:** `6a0d1aaf520f82e7ece20022e77027ae47aad694` (Merge branch 'feature/v1.9.6-realtime-pos-sync').
- **Quy tắc an toàn Git:** Không thực hiện bất kỳ lệnh `git commit`, `git push`, `git reset --hard` hay `git clean -fd`.

### 2.2. Kiểm toán Cơ sở Dữ liệu Production (`restaurant_db`)
- **Trạng thái:** READ-ONLY tuyệt đối.
- **Bảng cơ sở dữ liệu:** 27 bảng gốc nguyên vẹn.
- **Danh mục nguyên liệu:** 376 nguyên liệu catalog không thay đổi.
- **Lịch sử biến động kho:** 720 bản ghi `InventoryMovement` gốc được bảo tồn 100%. Không phát sinh bất kỳ thao tác DDL/DML, migration hay seed nào.

### 2.3. Kiểm toán Cơ sở Dữ liệu Test (`restaurant_test_db`)
- **Trạng thái:** Read-Write độc lập trên cổng PostgreSQL 5432.
- **Schema:** 34 bảng (đầy đủ bảng phục vụ Checkpoint 3.1 & 3.2 gồm `BranchInventory`, `PurchaseOrder`, `PurchaseOrderItem`, `PurchaseReceipt`, `PurchaseReceiptItem`, `StocktakeSession`, `StocktakeItem`).
- **Catalog đồng bộ:** 376 nguyên liệu catalog đầy đủ.
- **Isolation Guard:** Vitest Runner được bảo vệ tự động bởi `db-isolation.helper.ts`, lập tức ngắt tiến trình nếu phát hiện kết nối trỏ vào `restaurant_db`.

---

## 3. KHẢO SÁT TOÀN DIỆN 21 TRANG FRONTEND UI

| STT | File Giao diện | Đường dẫn Router | Vai trò được phép | Tình trạng trước Audit |
|:---:|:---|:---|:---|:---|
| 1 | `HomePage.tsx` | `/` | Tất cả (Public/Customer) | Hoàn thiện, gọi API thực |
| 2 | `MenuPage.tsx` | `/menu` | Tất cả | Hoàn thiện, lọc danh mục thực, không mock |
| 3 | `ReservationPage.tsx` | `/reservation` | Tất cả / Lễ tân | Hoàn thiện, đặt bàn realtime |
| 4 | `LookupPage.tsx` | `/lookup` | Tất cả | Hoàn thiện, tra cứu mã đặt bàn |
| 5 | `QROrderPage.tsx` | `/order` | Khách tại bàn / Phục vụ | Hoàn thiện, gọi món theo session token |
| 6 | `CustomerPortalPage.tsx`| `/customer` | CUSTOMER | Hoàn thiện, tích điểm & lịch sử đặt |
| 7 | `LoginPage.tsx` | `/login` | Public | Hoàn thiện, Multi-Tab Auth isolated |
| 8 | `RegisterPage.tsx` | `/register` | Public | Hoàn thiện, đăng ký tài khoản khách |
| 9 | `ReceptionPage.tsx` | `/reception` | RECEPTIONIST, MANAGER, ADMIN | Hoàn thiện, sơ đồ 2D bàn trực quan |
| 10 | `WaiterPage.tsx` | `/waiter` | WAITER, MANAGER, ADMIN | Hoàn thiện, nhận thông báo & phục vụ |
| 11 | `KitchenKDSPage.tsx` | `/kitchen` | CHEF, KITCHEN_STAFF, ADMIN | Hoàn thiện, KDS bếp realtime 3 cột |
| 12 | `CashierPage.tsx` | `/cashier` | CASHIER, MANAGER, ADMIN | Hoàn thiện, tính tiền & in hóa đơn POS |
| 13 | `InventoryPage.tsx` | `/inventory` | INVENTORY_MANAGER, MANAGER, ADMIN | **Tồn tại lỗi LocalStorage bypass** (F-01) |
| 14 | `AdminDashboardPage.tsx`| `/admin` | MANAGER, SUPER_ADMIN | Hoàn thiện, biểu đồ doanh thu thực tế |
| 15 | `AIForecastPage.tsx` | `/admin/forecast` | INVENTORY_MANAGER, MANAGER, ADMIN | Hoàn thiện, dự báo AI nguyên liệu |
| 16 | `MenuManagementPage.tsx`| `/admin/menu` | MANAGER, SUPER_ADMIN | Hoàn thiện, quản lý món ăn & BOM |
| 17 | `PromotionsPage.tsx` | `/admin/promotions` | MANAGER, SUPER_ADMIN | Hoàn thiện, mã giảm giá & voucher |
| 18 | `ShiftSchedulerPage.tsx` | `/admin/shifts` | MANAGER, SUPER_ADMIN | Hoàn thiện, phân ca làm việc tuần |
| 19 | `SuperAdminDashboardPage.tsx` | `/super-admin` | SUPER_ADMIN | Hoàn thiện, quản trị toàn hệ thống |
| 20 | `ForbiddenPage.tsx` | `/403` | Tất cả | Hoàn thiện, trang chặn quyền truy cập |
| 21 | `NotFoundPage.tsx` | `*` | Tất cả | Hoàn thiện, trang 404 chuẩn |

---

## 4. DANH SÁCH 8 TÀI KHOẢN MẪU XÁC THỰC TRÊN TEST DB

Mật khẩu chuẩn hóa đồng nhất: `Admin@123456`

1. **SUPER_ADMIN:** `admin@huongviet.com` — Quản trị viên cấp cao toàn quyền
2. **MANAGER:** `quanly@huongviet.com` — Quản lý Chi nhánh Quận 1 (`branch-001`)
3. **RECEPTIONIST:** `letan@huongviet.com` — Lễ tân đón khách và xếp bàn Q1
4. **WAITER:** `phucvu@huongviet.com` — Nhân viên phục vụ bàn Q1
5. **CHEF:** `bep@huongviet.com` — Bếp trưởng điều phối KDS Q1
6. **CASHIER:** `thungan@huongviet.com` — Thu ngân thanh toán POS Q1
7. **INVENTORY_MANAGER:** `kho@huongviet.com` — Thủ kho phụ trách tồn kho & kiểm kê Q1
8. **CUSTOMER:** `khachhang.a@gmail.com` — Khách hàng thành viên tích điểm

---

## 5. KẾT LUẬN BASELINE

Baseline hệ thống đã được xác lập ổn định, cô lập an toàn giữa Production và Test. Phát hiện điểm nghẽn chính nằm ở phân hệ `InventoryPage.tsx` sử dụng `localStorage` thay vì kết nối trực tiếp với backend API cho phiếu mua hàng. Phân hệ này đã được khoanh vùng xử lý ở Checkpoint 4.0.

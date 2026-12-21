# HƯƠNG VIỆT RMS — BÁO CÁO KIỂM THỬ LOCAL UAT E2E & PLAYWRIGHT

**Ngày thực thi:** 2026-12-03  
**Môi trường chạy thực tế:**
- **Frontend:** `http://localhost:5173` (Vite React + Proxy `/api`, `/socket.io`)
- **Backend API & Socket.IO:** `http://localhost:5000` (`npm run dev:local`, `REQUIRE_PERSISTENT_DB=true`, `REQUIRE_LOCAL_DB=true`)
- **Database:** `restaurant_local_db` (PostgreSQL 16, Port `5432`, Zero RAM fallback)
- **Trình duyệt E2E:** Google Chrome (Playwright-core headless)
- **Script kiểm thử:** [run_local_uat_e2e.ts](file:///e:/Hệ thống quản lý nhà hàng và đặt bàn trực tuyến/server/scripts/run_local_uat_e2e.ts)

---

## 1. Tổng hợp kết quả thực thi

| Hạng mục kiểm thử | Số ca thực thi | PASS | FAIL | Tỷ lệ |
|---|---:|---:|---:|---:|
| **Phần A — Browser E2E (Playwright, Public + 8 Official Roles)** | 9 | 9 | 0 | **100%** |
| **Phần B — 10 Business Workflows + Sandbox Payment + Realtime Socket.IO** | 12 | 12 | 0 | **100%** |
| **Tổng cộng Local UAT E2E** | **21** | **21** | **0** | **100%** |

---

## 2. Chi tiết Phần A — Browser E2E 8 Vai Trò Chính Thức (Playwright)

| ID | Vai trò | Tài khoản | Landing thực tế | Route hợp lệ khác | Route cấm (403) | Lỗi JS / 5xx | Kết quả |
|---|---|---|---|---|---|---|---|
| `BR-00` | Public Guest | — | `/`, `/menu`, `/reservation`, `/lookup` | Thực đơn có `Bò Wagyu` | — | 0 / 0 | **PASS** |
| `BR-01` | `SUPER_ADMIN` | `superadmin@huongviet.vn` | `/super-admin` | `/admin` (OK) | — | 0 / 0 | **PASS** |
| `BR-02` | `MANAGER` | `manager.q1@huongviet.vn` | `/admin` | `/inventory` (OK) | `/super-admin` (Blocked) | 0 / 0 | **PASS** |
| `BR-03` | `RECEPTIONIST` | `reception.q1@huongviet.vn` | `/reception` | — | `/cashier` (Blocked) | 0 / 0 | **PASS** |
| `BR-04` | `WAITER` | `waiter.q1@huongviet.vn` | `/waiter` | `/reception` (OK) | `/cashier` (Blocked) | 0 / 0 | **PASS** |
| `BR-05` | `CHEF` | `chef.q1@huongviet.vn` | `/kitchen` | — | `/inventory` (Blocked) | 0 / 0 | **PASS** |
| `BR-06` | `CASHIER` | `cashier.q1@huongviet.vn` | `/cashier` | — | `/inventory` (Blocked) | 0 / 0 | **PASS** |
| `BR-07` | `INVENTORY_MANAGER` | `inventory.q1@huongviet.vn` | `/inventory` | `/admin/forecast` (OK) | `/cashier` (Blocked) | 0 / 0 | **PASS** |
| `BR-08` | `CUSTOMER` | `customer1@huongviet.vn` | `/customer` | `/menu` (OK) | `/admin` (Blocked) | 0 / 0 | **PASS** |

---

## 3. Chi tiết Phần B — 10 Luồng Nghiệp Vụ + Sandbox Payment + Realtime

| ID | Luồng nghiệp vụ | Bằng chứng thực thi & Xác minh DB (`restaurant_local_db`) | Kết quả |
|---|---|---|---|
| `WF01` | Reservation → Lookup → Confirm → Check-in | `create=201`, `lookup=200`, `shortPhoneCancel=400` (`DEF-SEC-05`), `confirm=200`, `checkin=200`, `dbSession=true` | **PASS** |
| `WF02` | Walk-in → Mở phiên → Gọi món | `openSession=200`, `createOrder=201`, `dbOrder=true` | **PASS** |
| `WF03` | QR Table Session Lookup + Customer QR Order | `sessionByTable=200`, `qrOrder=201` (sở hữu phiên `B02`) | **PASS** |
| `WF04` | KDS Lifecycle & Trừ kho BOM đúng 1 lần | `cooking=200` (Chef), `ready=200` (Chef), `served=200` (Waiter), `wagyuDelta=0.25` (khớp chính xác `0.2500 kg`, `DEF-INV-01`) | **PASS** |
| `WF05` | POS Checkout + Chặn PENDING + Voucher | `pendingBlock=400` (`DEF-POS-01`), `exhaustedVoucher=400`, `validPaid=200`, `sess=CLOSED`, `tbl=CLEANING` | **PASS** |
| `WF06` | Refund RBAC & Atomic AuditLog | `cashierRefund=403`, `mgrRefund=200`, `dbInv=REFUNDED`, `auditLog=true` (`REFUND_INVOICE`) | **PASS** |
| `WF07` | PO Four-Eyes + Partial & Full Receiving | `selfApprove=403` (`DEF-SEC-06`), `mgrApprove=200`, `rec1=201` (4kg), `rec2=201` (6kg), `dbPo=COMPLETED` | **PASS** |
| `WF08` | Stocktake Lifecycle (L1 & L2 Four-Eyes) | `submit=200`, `approve=200`, `selfFin=400`, `fin=200` (Super Admin), `dbStk=FINALIZED` | **PASS** |
| `WF09` | Multi-Branch Isolation (`HV-Q1` vs `HV-Q3`) | `crossPo=403`, `crossStk=403`, `leakedQ3Reservations=false` | **PASS** |
| `WF10` | Reports, AI Forecast & CSV Export | `summary=200`, `forecast=200`, `csvExport=200` | **PASS** |
| `WF11` | Sandbox Payment Webhook & Reconcile Security | `badSig=400`, `resurrectFailed=400` (`C-2`), `crossReconcile=403` (`E-2`) | **PASS** |
| `WF12` | Realtime Socket.IO Auth | `invalidTokenRejected=true` (`DEF-SEC-09`), `q1Connected=true` | **PASS** |

---

## 4. Lỗi phát hiện & xử lý trong quá trình kiểm thử

1. **Làm sạch vai trò không thuộc Enum (`INVENTORY_STAFF`):** Phát hiện và loại bỏ toàn bộ tham chiếu `INVENTORY_STAFF` khỏi `client/src/App.tsx`, `client/src/config/navigationConfig.ts`, `client/src/components/Navbar.tsx`, `client/src/pages/ForbiddenPage.tsx`, `client/src/pages/NotFoundPage.tsx`, `client/src/pages/HomePage.tsx`, `client/src/pages/InventoryPage.tsx`, và `server/src/modules/search/search.service.ts` để đảm bảo chỉ dùng đúng **8 vai trò chính thức** trong `UserRole`.
2. **Đồng bộ schema trên `restaurant_local_db`:** Phát hiện 2 migration lịch sử thiếu cột `Reservation.mergedTableIds` và một số unique index của Wave 2B/2C; đã tích hợp bước đồng bộ SQL additive idempotent trong `server/scripts/migrate_local_db.ts` (giữ nguyên toàn bộ partial index).
3. **Ổn định test race-condition `walkin_security_v197.test.ts`:** Test #8 trước đây hardcode `customerBToken` ngay sau test #5 race-condition giữa `customerA` và `customerB`; đã sửa chọn động khách hàng không vướng active session (`freeCustomerToken`), đạt **18/18 PASS** ổn định.

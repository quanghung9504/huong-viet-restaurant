# HƯƠNG VIỆT RMS — BÁO CÁO NGHIỆM THU CUỐI CÙNG LOCALHOST UAT

**Dự án:** Hệ thống Quản lý Nhà hàng & Đặt bàn Trực tuyến Hương Việt RMS  
**Trạng thái nghiệm thu:** **`LOCAL_UAT_READY`**  
**Base Git HEAD (giữ nguyên 100%):** `6a0d1aaf520f82e7ece20022e77027ae47aad694`  
**Ngày nghiệm thu:** 2026-12-03

---

## 1. Bảng đối chiếu tiêu chí nghiệm thu (`LOCAL_UAT_READY`)

| Tiêu chí | Yêu cầu bắt buộc | Bằng chứng xác minh thực tế | Trạng thái |
|---|---|---|---|
| **A. Cô lập 3 Database & An toàn Production** | `restaurant_db` (Production) `STRICT READ-ONLY / ZERO WRITE`; `restaurant_local_db` tách biệt hoàn toàn với `restaurant_test_db` & `restaurant_db`, có physical SQL guard. | `pg_stat_database` của `restaurant_db`: `numbackends=0`, `tup_inserted=11829`, `tup_updated=7106`, `tup_deleted=2645` (khớp tuyệt đối baseline, **0 ghi**). `restaurant_local_db` xác minh qua `SELECT current_database()`. | **PASS** |
| **B. Localhost Full Stack Running** | Backend `:5000` (`dev:local`) + Frontend `:5173` (`dev:client`) + Proxy + Socket.IO hoạt động thật trên `restaurant_local_db` (`REQUIRE_PERSISTENT_DB=true`). | `/api/v1/health` → `UP / CONNECTED`; `/api/v1/ready` → `READY / CONNECTED`; `http://localhost:5173/api/v1/health` → `UP / CONNECTED`; Socket.IO live. | **PASS** |
| **C. Dữ liệu Local UAT Idempotent** | Seed chạy 2 lần không trùng lặp, có script reset có guard vật lý, bao phủ 2 chi nhánh, 8 vai trò, kho BOM, PO, Stocktake, POS, Voucher, Reservation. | `npm run db:seed:local` Run 1 = Run 2 (0 trùng lặp trên toàn bộ 21 bảng); `npm run db:reset:local` sạch 34 bảng & re-seed thành công. | **PASS** |
| **D. Đúng 8 vai trò chính thức & Browser E2E** | Không tạo vai trò thứ 9; toàn bộ 8 vai trò đăng nhập được trên trình duyệt, đúng trang đích, đúng RBAC 403, 0 lỗi JS/5xx. | Đã gỡ bỏ hoàn toàn `INVENTORY_STAFF`. Playwright Chrome: **9/9 PASS** (Public + 8 official roles), 0 pageError, 0 HTTP 5xx. | **PASS** |
| **E. 10 Luồng nghiệp vụ End-to-End & Realtime** | WF01–WF10 + Sandbox Payment Security + Socket.IO chạy thật & xác minh lưu PostgreSQL. | `run_local_uat_e2e.ts`: **21/21 PASS** (100%) trên `restaurant_local_db`. | **PASS** |
| **F. Build & Cross-Wave Regression** | Không làm vỡ Wave 1 (Payment Security) hay Wave 2A–2E. | `build:server` (`tsc`): **Exit 0**; `build:client` (`tsc && vite build`, 2,457 modules): **Exit 0**; Vitest backend regression trên `restaurant_test_db`: **36/36 files — 403/403 tests PASS** (sau khi ổn định race-condition test #8 trong `walkin_security_v197.test.ts`). | **PASS** |
| **G. Trung thực về giới hạn ngoài phạm vi** | Không gắn nhãn `FIXED_VERIFIED` giả cho VNPay Live (`DEF-POS-03`). | `DEF-POS-03` giữ nguyên trạng thái **`PARTIALLY_FIXED` / `NEEDS_EXTERNAL_CONFIRMATION`** (chỉ xác minh luồng Local Sandbox HMAC + chống hồi sinh `FAILED` + reconcile branch scope; chờ tài khoản Merchant VNPay 2.1.0 chính thức). | **PASS** |

---

## 2. Danh mục 6 tài liệu bàn giao đã hoàn thiện

1. [LOCALHOST_SETUP_GUIDE.md](file:///e:/Hệ thống quản lý nhà hàng và đặt bàn trực tuyến/LOCALHOST_SETUP_GUIDE.md) — Hướng dẫn cài đặt, cô lập 3 DB, lệnh chạy & reset an toàn.
2. [LOCAL_UAT_ACCOUNTS.md](file:///e:/Hệ thống quản lý nhà hàng và đặt bàn trực tuyến/LOCAL_UAT_ACCOUNTS.md) — 15 tài khoản UAT phủ đủ 8 vai trò × 2 chi nhánh (`HV-Q1`, `HV-Q3`) + hướng dẫn ghép cặp Four-Eyes.
3. [LOCAL_UAT_SEED_REPORT.md](file:///e:/Hệ thống quản lý nhà hàng và đặt bàn trực tuyến/LOCAL_UAT_SEED_REPORT.md) — Báo cáo đối chứng Idempotency (Run 1 = Run 2) và cấu trúc dữ liệu `LOCAL_UAT_SEED_V1`.
4. [LOCAL_UAT_TEST_CASES.md](file:///e:/Hệ thống quản lý nhà hàng và đặt bàn trực tuyến/LOCAL_UAT_TEST_CASES.md) — Bộ kịch bản kiểm thử thủ công & tự động cho 8 vai trò và 12 luồng nghiệp vụ.
5. [LOCAL_UAT_E2E_REPORT.md](file:///e:/Hệ thống quản lý nhà hàng và đặt bàn trực tuyến/LOCAL_UAT_E2E_REPORT.md) — Kết quả chạy thực tế Playwright + API + PostgreSQL (`21/21 PASS`).
6. [LOCAL_UAT_FINAL_ACCEPTANCE_REPORT.md](file:///e:/Hệ thống quản lý nhà hàng và đặt bàn trực tuyến/LOCAL_UAT_FINAL_ACCEPTANCE_REPORT.md) — Báo cáo nghiệm thu tổng thể (tài liệu này).

---

## 3. Trạng thái dịch vụ đang chạy sẵn sàng cho UAT thủ công ngay lập tức

- **Frontend Localhost:** `http://localhost:5173` (đang chạy)
- **Backend Localhost:** `http://localhost:5000` (đang chạy, trỏ trực tiếp vào `restaurant_local_db` ở trạng thái sạch `LOCAL_UAT_SEED_V1`)
- **Kết luận cuối cùng:** **`LOCAL_UAT_READY`** — Hệ thống sẵn sàng cho kiểm thử nghiệp vụ toàn diện trên localhost bằng trình duyệt với đầy đủ 8 vai trò, dữ liệu PostgreSQL bền vững và cô lập tuyệt đối khỏi cơ sở dữ liệu Production.

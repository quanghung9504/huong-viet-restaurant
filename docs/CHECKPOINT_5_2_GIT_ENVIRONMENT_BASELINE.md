# CHECKPOINT 5.2 — BÁO CÁO KIỂM TOÁN BASELINE HỆ THỐNG VÀ MÔI TRƯỜNG
## HỆ THỐNG QUẢN LÝ NHÀ HÀNG & ĐẶT BÀN TRỰC TUYẾN HƯƠNG VIỆT RMS

**Dự án:** Hương Việt RMS  
**Giai đoạn:** Checkpoint 5.2 — Final Evidence Consolidation & Production Readiness Audit  
**Chế độ thực thi:** READ-ONLY AUDIT — EVIDENCE VERIFICATION — FINAL GO/NO-GO REVIEW  
**Thời điểm thực hiện:** 30/11/2026  

---

## 1. THÔNG SỐ BASELINE HỆ THỐNG (GIT & REPOSITORY)

| Hạng mục kiểm tra | Giá trị ghi nhận thực tế | Trạng thái đối chiếu | Đánh giá an toàn |
| :--- | :--- | :---: | :--- |
| **Base Git HEAD** | `6a0d1aaf520f82e7ece20022e77027ae47aad694` | KHỚP 100% | BẢO TOÀN TUYỆT ĐỐI (Không commit/push/reset) |
| **Git Working Tree** | Có các file tracked hiệu chỉnh kiểm thử và tài liệu | HỢP LỆ | Không phát sinh commit mới ngoài tầm kiểm soát |
| **Mã nguồn Backend** | `server/src/` | BẢO TOÀN | Không bổ sung tính năng mới (Zero feature mutation) |
| **Mã nguồn Frontend** | `client/src/` | BẢO TOÀN | Giữ nguyên cấu trúc giao diện và định tuyến RBAC |
| **Prisma Schema** | `server/prisma/schema.prisma` | BẢO TOÀN | Giữ nguyên cấu trúc 27 bảng dữ liệu (PostgreSQL 16) |

---

## 2. PHÂN LOẠI DANH MỤC FILE TRONG WORKING TREE

### 2.1 Các file tracked đã hiệu chỉnh phục vụ kiểm thử và an toàn
- **Kiểm thử hồi quy Backend (`server/tests/`):**
  - `billing.test.ts`
  - `bom_inventory_lifecycle.test.ts`
  - `deep_verification_release.test.ts`
  - `e2e_integration.test.ts`
  - `forecast.test.ts`
  - `navigation_matrix.test.ts`
  - `payment_consistency_advanced.test.ts`
  - `security_consistency.test.ts`
- **Cơ chế an toàn khởi động:**
  - `server/src/lib/prisma.ts` (Tích hợp `PHYSICAL_DB_GUARD`, `REQUIRE_PERSISTENT_DB`)
  - `server/scripts/start_test_backend.ts` (Script khởi chạy test daemon an toàn)
  - `server/src/lib/envValidator.ts` (Xác thực cấu hình biến môi trường)
  - `package.json`, `server/package.json` (Bổ sung script `dev:test`)
- **Tài liệu theo dõi:**
  - `docs/TIEN_DO_THUC_HIEN_10_TUAN.md`

### 2.2 Các file tài liệu và kịch bản untracked phát sinh qua các đợt audit
- Các báo cáo nghiệm thu chuyên đề từ Checkpoint 1.0 đến Checkpoint 5.1 trong thư mục `docs/`.
- File kiểm thử bổ sung cho kiến trúc kho đa chi nhánh:
  - `server/tests/branch_inventory_e2e_acceptance.test.ts`
  - `server/tests/branch_inventory_foundation.test.ts`
  - `server/tests/def01_waiter_served.test.ts`
  - `server/tests/purchase_order_foundation.test.ts`
  - `server/tests/reports_real_data.test.ts`
  - `server/tests/stocktake_hardening_31c.test.ts`

---

## 3. THÔNG SỐ RUNTIME VÀ TIỆN ÍCH DỰ ÁN

| Công cụ / Nền tảng | Phiên bản thực tế | Yêu cầu chuẩn | Đánh giá |
| :--- | :--- | :--- | :---: |
| **Node.js** | `v24.14.0` | Node.js LTS (>= 18.x) | ĐẠT |
| **NPM** | `11.9.0` | NPM Workspaces (>= 9.x) | ĐẠT |
| **Prisma CLI & Client** | `5.22.0` | Prisma 5.x | ĐẠT |
| **PostgreSQL Engine** | PostgreSQL 16 (Port 5432) | PostgreSQL 16 | ĐẠT |
| **Vite** | `v5.4.21` | Vite 5.x | ĐẠT |
| **TypeScript** | `5.6.3` | TypeScript 5.x | ĐẠT |

---

## 4. TRẠNG THÁI TIẾN TRÌNH DAEMON VÀ CỔNG MẠNG

1. **Backend Server Daemon (Test Mode):**
   - **Task ID:** `c364ef8c-f182-4692-a3cc-ef0a9adb2f48/task-7183`
   - **Lệnh thực thi:** `npm run dev:test --workspace=server` (`scripts/start_test_backend.ts`)
   - **Cổng lắng nghe:** `http://localhost:5000`
   - **Database kết nối vật lý:** `restaurant_test_db` (`SELECT current_database()` xác nhận)
   - **Socket.IO:** Lắng nghe sẵn sàng trên cùng tiến trình.
   - **Healthcheck endpoint:** `GET http://localhost:5000/api/v1/health`
     ```json
     {
       "status": "UP",
       "database": "CONNECTED",
       "service": "Hệ thống Quản lý Nhà hàng & Đặt bàn Hương Việt",
       "environment": "test"
     }
     ```

2. **Frontend Client Daemon:**
   - **Task ID:** `c364ef8c-f182-4692-a3cc-ef0a9adb2f48/task-7185`
   - **Lệnh thực thi:** `npm run dev:client`
   - **Cổng lắng nghe:** `http://localhost:5173`
   - **Framework:** React 18 SPA với Vite dev server.

---

## 5. KẾT QUẢ BIÊN DỊCH VÀ ĐÓNG GÓI SẢN PHẨM (BUILD VERIFICATION)

| Phân hệ | Lệnh thực thi | Mã thoát (Exit Code) | Kết quả chi tiết | Đánh giá |
| :--- | :--- | :---: | :--- | :---: |
| **Backend TypeScript Compilation** | `npm run build --workspace=server` (`tsc`) | **0** | Hoàn tất biên dịch sạch sẽ, 0 lỗi TypeScript (0 type errors). | **PASS** |
| **Frontend Production Build** | `npm run build:client` (`tsc && vite build`) | **0** | Đóng gói thành công toàn bộ bundle, chuyển đổi 2,457 modules trong 8.73s. | **PASS** |

---

## 6. KẾT LUẬN BASELINE

Baseline mã nguồn và môi trường thực thi của Hương Việt RMS tại thời điểm Checkpoint 5.2 đạt trạng thái hoàn hảo:
1. Base Git HEAD `6a0d1aaf520f82e7ece20022e77027ae47aad694` được bảo toàn nguyên vẹn.
2. Không có bất kỳ thay đổi nào làm thay đổi cấu trúc mã nguồn sản xuất ngoài phạm vi kiểm thử.
3. Cả hai tiến trình Backend và Frontend đang hoạt động bình thường trên cổng 5000 và 5173.
4. Quá trình biên dịch TypeScript và đóng gói Vite hoàn tất với mã thoát 0.

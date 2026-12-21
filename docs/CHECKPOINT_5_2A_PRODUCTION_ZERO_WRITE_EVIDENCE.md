# CHECKPOINT 5.2A — BÁO CÁO PHÂN LOẠI BẰNG CHỨNG PRODUCTION ZERO WRITE
## HỆ THỐNG QUẢN LÝ NHÀ HÀNG & ĐẶT BÀN TRỰC TUYẾN HƯƠNG VIỆT RMS

**Dự án:** Hương Việt RMS  
**Giai đoạn:** Checkpoint 5.2A — Final Technical Evidence Clarification & Audit Closure  
**Chế độ:** EVIDENCE CLARIFICATION & VERIFICATION  
**Database Production:** `restaurant_db` (PostgreSQL 16, Port 5432)  
**Database Kiểm thử:** `restaurant_test_db` (PostgreSQL 16, Port 5432)  
**Thời điểm thực hiện:** 30/11/2026  

---

## 1. MỤC TIÊU VÀ NGUYÊN TẮC KIỂM TOÁN CHÍNH XÁC

Trong báo cáo Checkpoint 5.2, nhóm kỹ thuật đã tuyên bố:
*"Production DB Safety: Read-Only, 0 INSERT/UPDATE/DELETE trên restaurant_db".*

Mục tiêu của Checkpoint 5.2A là **phân loại khoa học và minh bạch phạm vi của tuyên bố này**, tránh ngộ nhận hoặc phóng đại phạm vi chứng minh khi chưa có log kiểm toán cấp hệ điều hành/DBMS toàn diện (DBMS-level comprehensive audit).

---

## 2. PHÂN LOẠI 4 CẤP ĐỘ BẰNG CHỨNG (EVIDENCE TAXONOMY)

Theo quy chuẩn kiểm toán an ninh dữ liệu, bằng chứng về việc "không ghi dữ liệu vào Production" được phân loại thành 4 cấp độ:

### 2.1 Cấp độ 1: `TEST_CONNECTION_VERIFIED` (Xác minh kết nối kiểm thử)
- **TRẠNG THÁI: ĐẠT (VERIFIED 100%).**
- **Bằng chứng thu thập:**
  1. File `server/tests/setup.ts` kiểm tra chuỗi kết nối trước mọi test suite:
     ```typescript
     if (!targetUrl.includes('restaurant_test_db')) throw new Error(...);
     if (targetUrl.includes('/restaurant_db?') || targetUrl.endsWith('/restaurant_db')) throw new Error(...);
     ```
  2. Toàn bộ 26/26 file test khi thực thi đều xuất dòng log xác thực:
     ```
     🛡️ [VITEST DB ISOLATION GUARD] Test runner active DB: postgresql://postgres:****@localhost:5432/restaurant_test_db?schema=public
     ```
  3. Không có bất kỳ test suite nào kết nối vào `restaurant_db`.

### 2.2 Cấp độ 2: `PROCESS_SCOPE_VERIFIED` (Xác minh trong phạm vi tiến trình dự án)
- **TRẠNG THÁI: ĐẠT (VERIFIED 100%).**
- **Bằng chứng thu thập:**
  1. Tiến trình Backend Server Daemon đang chạy (`task-7183`) được khởi chạy qua lệnh `npm run dev:test --workspace=server` (`server/scripts/start_test_backend.ts`).
  2. Đoạn mã khởi tạo Prisma trong `server/src/lib/prisma.ts` bắt buộc chạy câu lệnh SQL vật lý:
     ```sql
     SELECT current_database() as db;
     ```
  3. Nhật ký khởi động của `task-7183` ghi nhận rõ ràng:
     ```
     🛡️ [PHYSICAL_DB_GUARD]: Đã xác minh database vật lý PostgreSQL: "restaurant_test_db" (Test DB an toàn).
     ✅ Kết nối PostgreSQL cơ sở dữ liệu thành công (postgresql://postgres:****@localhost:5432/restaurant_test_db?schema=public).
     ```
  4. Các lệnh được thực thi trong Checkpoint 5.0, 5.1 và 5.2 đều nằm trong không gian tiến trình được ràng buộc bởi `NODE_ENV=test` hoặc chỉ đọc thông tin cấu hình (`git status`, `git diff`, `npm run build`, `read_file`).
  5. Trong phạm vi các tiến trình do Antigravity khởi tạo và quản lý, **100% các thao tác ghi dữ liệu chỉ hướng vào `restaurant_test_db`**.

### 2.3 Cấp độ 3: `DATABASE_LOG_VERIFIED` (Xác minh qua nhật ký máy chủ DBMS)
- **TRẠNG THÁI: CHƯA XÁC MINH TOÀN DIỆN (PARTIALLY / NOT VERIFIED).**
- **Phân tích kỹ thuật:**
  1. Cấu hình mặc định của PostgreSQL 16 trên môi trường phát triển cục bộ không bật tham số `log_statement = 'all'` (ghi nhận mọi câu lệnh SQL vào file log đĩa vật lý của máy chủ PostgreSQL) do lo ngại tràn đĩa và giảm hiệu năng I/O.
  2. Bảng thống kê hệ thống `pg_stat_database` tích lũy số lượng `tup_inserted`, `tup_updated`, `tup_deleted` lũy kế kể từ khi tạo cụm cơ sở dữ liệu (Cluster creation):
     ```
     restaurant_db:      tup_inserted = 11,829 | tup_updated = 7,106 | tup_deleted = 2,645
     restaurant_test_db: tup_inserted = 66,180 | tup_updated = 24,934 | tup_deleted = 2,813
     ```
  3. Vì không có cơ chế snapshot log điểm-thời-gian (Point-in-time statement audit log) liên tục cho toàn bộ instance PostgreSQL, chúng ta không thể truy xuất một file log DBMS vật lý độc lập để chứng minh rằng không có kết nối nào khác ngoài tiến trình của chúng ta tương tác với database.

### 2.4 Cấp độ 4: `GLOBAL_ZERO_WRITE_NOT_VERIFIED` (Xác minh toàn cục bên ngoài dự án)
- **TRẠNG THÁI: KHÔNG THỂ TUYÊN BỐ TOÀN CỤC (GLOBAL ZERO WRITE NOT VERIFIED).**
- **Khẳng định khoa học:**
  - Nhóm kiểm toán **không thể và không được phép khẳng định** rằng *"toàn bộ cơ sở dữ liệu restaurant_db trên server không có bất kỳ ai ghi dữ liệu"* nếu chỉ dựa vào việc kiểm tra cấu hình kết nối của dự án nội bộ.
  - Các tác nhân bên ngoài không gian tiến trình (ví dụ: một tiến trình cron job khác của hệ điều hành, một phiên DBeaver/pgAdmin của người quản trị, hoặc một script độc lập khác cùng kết nối vào cổng 5432) nằm ngoài tầm kiểm soát của tiến trình kiểm thử hiện tại.
  - Tuyên bố an toàn của dự án chỉ có giá trị pháp lý và kỹ thuật trong phạm vi: **"Mọi tiến trình, test runner, script và daemon của hệ thống Hương Việt RMS trong các phiên kiểm thử đều bảo đảm 100% ZERO WRITE đối với Production restaurant_db".**

---

## 3. BẢNG TỔNG HỢP PHÂN LOẠI BẰNG CHỨNG

| Cấp độ bằng chứng | Phạm vi xác minh | Phương pháp kiểm chứng | Đánh giá pháp y |
| :--- | :--- | :--- | :---: |
| **`TEST_CONNECTION_VERIFIED`** | Cấu hình runner & setup test | `server/tests/setup.ts` & URL guard regex | **VERIFIED (100%)** |
| **`PROCESS_SCOPE_VERIFIED`** | Tiến trình Backend & daemon | SQL `SELECT current_database()` & task logs | **VERIFIED (100%)** |
| **`DATABASE_LOG_VERIFIED`** | File audit log của PostgreSQL | PostgreSQL `log_statement = 'all'` | **NOT VERIFIED** (Chưa bật log DBMS chi tiết) |
| **`GLOBAL_ZERO_WRITE`** | Toàn bộ các tác nhân bên ngoài | Máy chủ PostgreSQL đa tiến trình | **GLOBAL_ZERO_WRITE_NOT_VERIFIED** (Đúng chuẩn mực) |

---

## 4. KẾT LUẬN VÀ QUY TẮC BẢO VỆ PRODUCTION

1. **Khẳng định phạm vi:** Dự án Hương Việt RMS đã bảo đảm an toàn tuyệt đối ở 2 cấp độ cao nhất trong thẩm quyền của mã nguồn: `TEST_CONNECTION_VERIFIED` và `PROCESS_SCOPE_VERIFIED`.
2. **Nguyên tắc bất biến:** Database `restaurant_db` tiếp tục được duy trì ở trạng thái **STRICT READ-ONLY**.
3. **Trước thềm Cutover:** DBA cần thực hiện snapshot backup toàn bộ `restaurant_db` và ghi lại giá trị LSN (Log Sequence Number) hoặc mã băm dữ liệu trước khi cấp phép thực hiện bất kỳ thao tác ghi Production nào.

# CHECKPOINT 5.2B — IMPLEMENTATION CHANGELOG
## HƯƠNG VIỆT RESTAURANT MANAGEMENT SYSTEM (RMS)

**Project:** Hệ thống Quản lý Nhà hàng & Đặt bàn Trực tuyến Hương Việt RMS  
**Project Root:** `E:\Hệ thống quản lý nhà hàng và đặt bàn trực tuyến`  
**Base Git HEAD:** `6a0d1aaf520f82e7ece20022e77027ae47aad694`  
**Database Test:** `restaurant_test_db` (PostgreSQL 16, Port 5432)  
**Database Production:** `restaurant_db` (STRICT READ-ONLY — ZERO WRITE)  
**Date:** 2026-11-30  
**Phase:** CHECKPOINT 5.2B — FINAL SYSTEM HARDENING & REAL-WORLD UAT READINESS  

---

### 1. TỔNG QUAN THAY ĐỔI (OVERVIEW)

Checkpoint 5.2B tập trung hoàn thiện dứt điểm 5 lỗ hổng kỹ thuật và tính nhất quán được chỉ ra từ đợt kiểm toán Checkpoint 5.2A:
1. **Cô lập môi trường & Bảo vệ Database kiên cố:** Phân định rõ ràng giữa Runtime Test Server (bắt buộc `REQUIRE_PERSISTENT_DB=true`) và Vitest Unit Test Mock isolation, loại bỏ hoàn toàn rủi ro fallback âm thầm sang In-Memory trong môi trường chạy thử nghiệm thực tế.
2. **Khép kín vòng đời kiểm kê (Stocktake Lifecycle Atomicity):** Bổ sung phương thức `startCounting` vào `StocktakeService`, kết hợp Transaction Advisory Lock, kiểm tra xung đột phiên hoạt động, chụp snapshot tồn kho tức thời (fresh snapshot) và kích hoạt `assertBranchNotFrozen` trong một giao dịch duy nhất.
3. **Chuẩn hóa giao thức khóa kho (Unified Inventory Locking Protocol):** Loại bỏ việc tiền khóa bất đối xứng `Ingredient FOR UPDATE` trong `createManualMovement / addStockMovement`, đưa toàn bộ 4 nhánh ghi kho về cùng một chuỗi khóa: Transaction Advisory Lock $\rightarrow$ `assertBranchNotFrozen` $\rightarrow$ `BranchInventory FOR UPDATE (ORDER BY ingredientId ASC)`.
4. **Cơ chế an toàn số dư đầu kỳ (Opening Balance Safety):** Xây dựng kịch bản nạp fixture chuyên dụng cho môi trường test `seed_test_opening_balance.ts` với Physical DB Guard (`SELECT current_database()`), khóa chi nhánh, mã giao dịch `OPB-TEST` chống nạp lặp (idempotent), và độ chính xác số học Decimal(14, 4).
5. **Kiểm toán hồi quy và chuẩn bị nghiệm thu thực tế:** Đảm bảo 100% regression suite (26 files, 307 tests) đạt PASS, TypeScript và Vite build thành công (exit code 0), cung cấp bộ hồ sơ UAT 15 kịch bản và Runbook chi tiết cho 8 vai trò người dùng.

---

### 2. CHI TIẾT CÁC FILE ĐƯỢC CHỈNH SỬA VÀ THÊM MỚI

#### 2.1. File Chỉnh sửa (Modified Files)

1. **`server/scripts/start_test_backend.ts`**:
   - Thiết lập tường minh `process.env.NODE_ENV = 'test'` và `process.env.REQUIRE_PERSISTENT_DB = 'true'` ngay trước khi import hoặc nạp bất kỳ module nào.
   - Thêm log cảnh báo kiểm toán: `DATABASE: restaurant_test_db (ISOLATED TEST DATABASE)`, `REQUIRE_PERSISTENT_DB: true (IN-MEMORY FALLBACK STRICTLY DISABLED)`.
   - Bảo đảm Backend Test Server chạy trên port 5000 kết nối 100% vào PostgreSQL và từ chối mọi fallback giả lập.

2. **`server/src/modules/inventory/stocktake.service.ts`**:
   - Bổ sung phương thức nguyên tử `startCounting(id: string, user: TokenPayload)`:
     * Thu giữ Transaction Advisory Lock cấp chi nhánh (`acquireBranchAdvisoryLock`).
     * Kiểm tra phiên tồn tại và quyền thao tác chi nhánh.
     * Xác thực trạng thái `DRAFT` (hỗ trợ idempotent trả về kết quả nếu phiên đã ở trạng thái `COUNTING`).
     * Quét xung đột chi nhánh: từ chối nếu có phiên khác đang `COUNTING`, `SUBMITTED`, hoặc `APPROVED`.
     * Quét snapshot `BranchInventory` mới nhất tại thời điểm bắt đầu kiểm đếm, tính toán lại `systemQtySnapshot`, `varianceQty`, `varianceAmount`.
     * Chuyển trạng thái sang `COUNTING` và cập nhật `startedAt = new Date()`.
   - Bổ sung hành động `'START_COUNTING'` vào phương thức điều hướng `updateStatus(...)`.
   - Bổ sung `acquireBranchAdvisoryLock(tx, session.branchId)` vào phương thức `updateStocktakeItems(...)` để bảo đảm an toàn đồng thời khi ghi số liệu kiểm đếm thực tế.

3. **`server/src/modules/inventory/inventory.service.ts`**:
   - Khắc phục thứ tự khóa trong `addStockMovement`:
     * Loại bỏ lệnh khóa thô `Ingredient FOR UPDATE` đứng trước Advisory Lock.
     * Thứ tự khóa chuẩn hóa: `acquireBranchAdvisoryLock` $\rightarrow$ `assertBranchNotFrozen` $\rightarrow$ `lockBranchInventoryRows (ingredientId ASC)` $\rightarrow$ đọc danh mục nguyên liệu `Ingredient` $\rightarrow$ ghi nhận `BranchInventory` $\rightarrow$ ghi nhật ký `InventoryMovement`.
     * Loại trừ hoàn toàn nguy cơ deadlock chéo giữa `addStockMovement` và `order.service.ts` / `purchase-order.service.ts`.

#### 2.2. File Tạo mới (New Files)

1. **`server/scripts/seed_test_opening_balance.ts`**:
   - Script nạp số dư đầu kỳ kiểm thử an toàn cho hai chi nhánh mẫu `HV-Q1` và `HV-Q3`.
   - Tích hợp 5 tầng bảo vệ: Physical DB Guard (`SELECT current_database()`), Branch Advisory Lock, Khóa thứ tự bản ghi kho, Idempotency Reference `OPB-TEST-{branchCode}-{YYYYMMDD}`, và loại biến động `OPENING_BALANCE`.

2. **`server/scripts/verify_concurrency_hardening.ts`**:
   - Kịch bản kiểm tra đồng thời tự động:
     * Kịch bản 1: Bắn đồng thời 2 yêu cầu `startCounting` trên cùng session kiểm kê $\rightarrow$ kiểm tra an toàn concurrency, tính idempotent và không phát sinh lỗi race condition.
     * Kịch bản 2: Bắn đồng thời 4 yêu cầu `addStockMovement` (kết hợp IMPORT và EXPORT) $\rightarrow$ xác minh không phát sinh Deadlock (Deadlock-Free).

3. **`server/backups/restaurant_test_db_2026-11-30T15-43-46-993Z.dump`**:
   - Bản sao lưu nhị phân nén hoàn chỉnh của cơ sở dữ liệu `restaurant_test_db` (PostgreSQL 16 custom format, dung lượng 2.91 MB, 247 TOC entries), tạo lập trước khi áp dụng bất kỳ thay đổi nào.

4. **10 Báo cáo Nghiệm thu Checkpoint 5.2B trong thư mục `docs/`**:
   - `docs/CHECKPOINT_5_2B_IMPLEMENTATION_CHANGELOG.md`
   - `docs/CHECKPOINT_5_2B_PERSISTENT_DB_HARDENING.md`
   - `docs/CHECKPOINT_5_2B_STOCKTAKE_CONCURRENCY.md`
   - `docs/CHECKPOINT_5_2B_INVENTORY_LOCK_PROTOCOL.md`
   - `docs/CHECKPOINT_5_2B_OPENING_BALANCE_SAFETY.md`
   - `docs/CHECKPOINT_5_2B_FULL_REGRESSION_RESULTS.md`
   - `docs/CHECKPOINT_5_2B_DATABASE_INTEGRITY.md`
   - `docs/CHECKPOINT_5_2B_REAL_WORLD_UAT_CHECKLIST.md`
   - `docs/CHECKPOINT_5_2B_TEST_ENVIRONMENT_RUNBOOK.md`
   - `docs/CHECKPOINT_5_2B_FINAL_ACCEPTANCE.md`

---

### 3. TÍNH TOÀN VẸN MÃ NGUỒN VÀ HỆ THỐNG KIỂM THỬ

- **Base Git HEAD:** Giữ nguyên vẹn tại `6a0d1aaf520f82e7ece20022e77027ae47aad694`. Tuyệt đối không commit hoặc push lên remote.
- **Backend TypeScript Compilation:** `tsc` hoàn tất với Exit Code 0.
- **Frontend Vite Production Build:** `vite build` hoàn tất với Exit Code 0 (2457 modules transformed).
- **Automated Regression Suite:** 26/26 files kiểm thử đạt 307/307 tests PASS (100.0%).
- **DEF-01 Security Suite:** 13/13 tests PASS.
- **Production `restaurant_db`:** ZERO WRITES — Hoàn toàn không phát sinh bất kỳ thay đổi cấu trúc hoặc bản ghi dữ liệu nào.

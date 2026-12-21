# CHECKPOINT 5.2B — OPENING BALANCE SAFETY AUDIT & FIXTURE RUNBOOK
## HƯƠNG VIỆT RESTAURANT MANAGEMENT SYSTEM (RMS)

**Project:** Hệ thống Quản lý Nhà hàng & Đặt bàn Trực tuyến Hương Việt RMS  
**Script Thực thi:** `server/scripts/seed_test_opening_balance.ts`  
**Database Test:** `restaurant_test_db` (PostgreSQL 16)  
**Database Production:** `restaurant_db` (STRICT READ-ONLY — ZERO WRITE)  
**Date:** 2026-11-30  
**Phase:** CHECKPOINT 5.2B — OPENING BALANCE SAFETY AUDIT  

---

### 1. PHÂN BIỆT RẠCH RÒI: TEST FIXTURE VS. PRODUCTION CUTOVER

Tại đợt kiểm toán Checkpoint 5.2A, Ban kiểm soát chất lượng đã nhấn mạnh nguyên tắc tối thượng về an toàn dữ liệu:
- **Tuyệt đối không chạy script nạp số dư đầu kỳ vào Production `restaurant_db`** khi chưa hoàn tất kiểm kê thực tế tại hai cơ sở `HV-Q1` và `HV-Q3` và chưa có sự phê duyệt bằng văn bản từ Giám đốc vận hành.
- **Để phục vụ kiểm thử chấp nhận người dùng (Manual UAT) trên `restaurant_test_db`**, hệ thống cần có bộ dữ liệu mẫu (Test Fixture) hợp lệ để nhân viên thu ngân, quản lý và bồi bàn có thể đặt món và trừ kho thực tế.

---

### 2. THIẾT KẾ 5 TẦNG BẢO VỆ CỦA `seed_test_opening_balance.ts`

Script `server/scripts/seed_test_opening_balance.ts` được xây dựng với cơ chế tự vệ 5 tầng độc lập:

#### Tầng 1: Physical Database Guard (`SELECT current_database()`)
Script không chỉ kiểm tra chuỗi URL kết nối mà trực tiếp truy vấn cơ sở dữ liệu vật lý đang kết nối:
```typescript
const rows = await prisma.$queryRawUnsafe<any[]>('SELECT current_database() as db');
const physicalDb = rows?.[0]?.db;

if (physicalDb !== 'restaurant_test_db') {
  console.error(`❌ [CRITICAL ABORT]: Database vật lý là "${physicalDb}", KHÔNG PHẢI "restaurant_test_db"!`);
  console.error('Lệnh bị hủy bỏ ngay lập tức để bảo vệ dữ liệu sản xuất.');
  process.exit(1);
}
```
**Bằng chứng kiểm chứng:** Khi cố tình chạy script với cấu hình mặc định trỏ vào `restaurant_db`, script đã dừng ngay lập tức tại millisecond đầu tiên với Exit Code 1 và không thực hiện bất kỳ lệnh ghi nào.

#### Tầng 2: Branch Advisory Lock
Thu giữ khóa Transaction Advisory Lock theo từng chi nhánh để bảo đảm tính cô lập, không xảy ra xung đột với bất kỳ tiến trình kiểm thử nào khác đang chạy đồng thời.

#### Tầng 3: Khóa thứ tự bản ghi (`ingredientId ASC`)
Toàn bộ danh mục nguyên liệu nạp đầu kỳ được sắp xếp theo thứ tự `id ASC` và khóa bằng `SELECT ... FOR UPDATE` trước khi thực hiện ghi dữ liệu.

#### Tầng 4: Cơ chế chống nạp trùng lặp (Idempotency Uniqueness)
Script sử dụng mã khóa giao dịch duy nhất theo ngày:
`refKey = OPB-TEST-${branchCode}-${dateStr}` (ví dụ: `OPB-TEST-HV-Q1-20261130`).
Trước khi ghi, script kiểm tra sự tồn tại của `referenceId` này trong bảng `InventoryMovement`. Nếu đã tồn tại, script bỏ qua và thông báo `Bỏ qua nạp lặp (Idempotent)` mà không gây lỗi hoặc cộng dồn tồn kho sai lệch.

#### Tầng 5: Loại giao dịch chuẩn hóa & Độ chính xác số học
- Giao dịch được gắn nhãn đúng chuẩn kế toán: `type: 'OPENING_BALANCE'`.
- Tuyệt đối không dùng `PURCHASE_RECEIPT` (tránh làm sai lệch báo cáo công nợ nhà cung cấp).
- Số lượng và đơn giá được tính toán bằng `Prisma.Decimal(14, 4)` để triệt tiêu sai số dấu phẩy động IEEE-754.

---

### 3. BẰNG CHỨNG THỰC THI THÀNH CÔNG TRÊN `restaurant_test_db`

#### Lần chạy 1 (Khởi tạo ban đầu):
```text
$env:NODE_ENV="test"; npx tsx server/scripts/seed_test_opening_balance.ts

🛡️ [OPENING BALANCE SAFETY]: Đang thẩm định môi trường an toàn...
✅ [PHYSICAL_DB_GUARD VERIFIED]: Database vật lý: "restaurant_test_db" (Test DB an toàn).

--- Bắt đầu nạp số dư đầu kỳ Test Fixture cho chi nhánh Hương Việt - Chi nhánh Quận 1 (HV-Q1) ---
✅ Nạp thành công Opening Balance Test Fixture cho 10 nguyên liệu tại HV-Q1.

--- Bắt đầu nạp số dư đầu kỳ Test Fixture cho chi nhánh Hương Việt - Chi nhánh Quận 3 (HV-Q3) ---
✅ Nạp thành công Opening Balance Test Fixture cho 10 nguyên liệu tại HV-Q3.

🎉 [HOÀN TẤT]: Quy trình Opening Balance Safety Seeder kết thúc an toàn 100%.
```

#### Lần chạy 2 (Kiểm tra tính Idempotent):
```text
$env:NODE_ENV="test"; npx tsx server/scripts/seed_test_opening_balance.ts

🛡️ [OPENING BALANCE SAFETY]: Đang thẩm định môi trường an toàn...
✅ [PHYSICAL_DB_GUARD VERIFIED]: Database vật lý: "restaurant_test_db" (Test DB an toàn).

--- Bắt đầu nạp số dư đầu kỳ Test Fixture cho chi nhánh Hương Việt - Chi nhánh Quận 1 (HV-Q1) ---
⚠️ Số dư đầu kỳ cho reference "OPB-TEST-HV-Q1-20261130" đã tồn tại trên chi nhánh HV-Q1. Bỏ qua nạp lặp (Idempotent).

--- Bắt đầu nạp số dư đầu kỳ Test Fixture cho chi nhánh Hương Việt - Chi nhánh Quận 3 (HV-Q3) ---
⚠️ Số dư đầu kỳ cho reference "OPB-TEST-HV-Q3-20261130" đã tồn tại trên chi nhánh HV-Q3. Bỏ qua nạp lặp (Idempotent).

🎉 [HOÀN TẤT]: Quy trình Opening Balance Safety Seeder kết thúc an toàn 100%.
```

---

### 4. TRẠNG THÁI PRODUCTION `restaurant_db`

- **Trạng thái ghi:** ZERO WRITE (0 bản ghi được thêm/sửa/xóa).
- **Quyết định:** GIỮ NGUYÊN TRẠNG THÁI CHỜ (HOLD).
- **Điều kiện mở khóa Production Cutover:**
  1. Tổ chức đợt kiểm kê thực tế tại cơ sở `HV-Q1` và `HV-Q3`.
  2. Xuất dữ liệu kiểm đếm vào hai file Excel `docs/OPENING_STOCKTAKE_HV_Q1.xlsx` và `docs/OPENING_STOCKTAKE_HV_Q3.xlsx`.
  3. Ký biên bản bàn giao kiểm kê kho thực tế giữa Thủ kho và Giám đốc vận hành.
  4. Thực thi cutover migration theo đúng Runbook `docs/PRODUCTION_MIGRATION_RUNBOOK_CORRECTED.md` trong khung giờ bảo trì ban đêm (00:00 - 04:00 AM).

# PHASE 3 — WAVE 2C: POS CHECKOUT, VOUCHER RACE, RESERVATION, WALK-IN & PERSISTENT DB REPORT

**Dự án:** Hệ thống Quản lý Nhà hàng & Đặt bàn Trực tuyến Hương Việt RMS  
**Base Git HEAD:** `6a0d1aaf520f82e7ece20022e77027ae47aad694` (preserved untouched)  
**Test DB:** `restaurant_test_db` (PostgreSQL 16.15, port 5432, `REQUIRE_PERSISTENT_DB=true`)  
**Production DB:** `restaurant_db` (`STRICT READ-ONLY / ZERO WRITE` — `numbackends: 0`, `tup_inserted: 11829`, `tup_updated: 7106`, `tup_deleted: 2645` unchanged)  
**Wave 1 Preservation:** 5/5 Wave 1 security suites (**62/62 tests PASS**, 0 regression)

---

## 1. Tóm tắt nghiệm thu Wave 2C

| Mã DEF / Hạng mục | Mô tả | Trạng thái | Kiểm chứng tự động |
| --- | --- | --- | --- |
| `DEF-POS-01` | `processPayment` tính bill ngoài khóa `FOR UPDATE` và tự hủy món `PENDING` nhưng vẫn thu tiền; tự động ghi đè trạng thái Order/KDS | `FIXED_VERIFIED` *(kèm ghi chú `NEEDS_BUSINESS_DECISION` về chính sách nhà hàng: chặn checkout khi còn `PENDING` hay tự hủy-và-trừ-khỏi-bill)* | `POS01-1` (tính lại bill bên trong khóa `ServiceSession FOR UPDATE`, chặn checkout khi còn `PENDING`, không sửa Order/KDS), `e2e_integration.test.ts` |
| `DEF-POS-02` | Voucher không kiểm tra & không tăng `usedCount` nguyên tử khi thanh toán -> race condition vượt `maxUsage` | `FIXED_VERIFIED` | `POS02-1` (2 checkout đồng thời dùng voucher `maxUsage=1` -> đúng 1 thành công, `usedCount=1`, `VoucherUsage=1`) |
| `DEF-OPS-01` | Đặt bàn thiếu khóa chống double-booking, cửa sổ kiểm tra sai khi duration lệch, `checkInReservation` cho phép check-in đơn `CANCELLED` | `FIXED_VERIFIED` | `OPS01-1` (Advisory lock theo chi nhánh, lọc chồng lấn đối xứng kèm buffer 15 phút, chặn check-in đơn `CANCELLED` qua `FOR UPDATE`) |
| `DEF-OPS-02` | `requestWalkInSession` bỏ qua `params.branchId` khi tra bàn theo `code` và dùng `contains` substring cho `mergedTableIds` | `FIXED_VERIFIED` | `OPS02-1` (trùng mã bàn giữa Q1 & Q3 vẫn mở đúng `branchQ3`, đối sánh chính xác `isTableOccupiedInReservations`) |
| `DEF-DB-01` | `forecast.service.ts`, `search.service.ts`, `invoice.service.ts` nuốt lỗi DB trong chế độ `REQUIRE_PERSISTENT_DB=true` | `FIXED_VERIFIED` | `DB01-1` (fail-fast ném lỗi DB khi `REQUIRE_PERSISTENT_DB=true`) |
| `refundInvoice` AuditLog Atomicity | `recordAuditLog` nằm ngoài `prisma.$transaction` nên hoàn tiền vẫn commit dù lỗi AuditLog | `FIXED_VERIFIED` | `REFUND-1` (chuyển `tx.auditLog.create` vào trong transaction; lỗi AuditLog -> rollback toàn bộ Invoice/Payment về `PAID`/`SUCCESS`) |
| `billing.test.ts` PostgreSQL Migration | Di chuyển hoàn toàn khỏi `inMemoryDB` / `'ses-001'` sang PostgreSQL 16 thực tế + `afterAll` cleanup | `FIXED_VERIFIED` | `billing.test.ts` (**5/5 PASS** với `REQUIRE_PERSISTENT_DB=true`) |

---

## 2. Danh sách file đã chỉnh sửa / tạo mới trong Wave 2C

- `server/src/modules/invoices/invoice.service.ts`:
  - Tính lại bill bên trong `ServiceSession FOR UPDATE` lock; chặn checkout khi còn `PENDING` items (`DEF-POS-01`); bảo toàn KDS separation (không tự đổi trạng thái `Order`/`OrderItem`).
  - Atomic voucher claim `UPDATE "Voucher" SET "usedCount" = "usedCount" + 1 WHERE id = ... AND "usedCount" < "maxUsage"` + tạo `VoucherUsage` (`DEF-POS-02`).
  - Chuyển `tx.auditLog.create` vào trong transaction của `refundInvoice` (atomic rollback, không fallback `inMemoryDB` sau khi đã khóa bản ghi DB).
  - Bổ sung fail-fast khi `isPersistentDatabaseRequired()` trong `calculateBill` và `processPayment` (`DEF-DB-01`).
- `server/src/modules/reservations/reservation.service.ts`:
  - Khóa `pg_advisory_xact_lock` theo `branchId` + kiểm tra chồng lấn đối xứng theo `durationMinutes` & buffer 15 phút trong `createReservation`; kiểm tra `status IN ('CONFIRMED', 'PENDING')` dưới khóa `FOR UPDATE` trong `checkInReservation` (`DEF-OPS-01`).
- `server/src/modules/sessions/session.service.ts`:
  - Lọc `branchId` trong `requestWalkInSession` và thay `mergedTableIds.contains` bằng `isTableOccupiedInReservations` (`DEF-OPS-02`).
- `server/src/modules/forecasts/forecast.service.ts` & `server/src/modules/search/search.service.ts`:
  - Fail-fast rethrow lỗi DB khi `isPersistentDatabaseRequired()` (`DEF-DB-01`).
- **Tạo mới:** `server/tests/wave2c_pos_reservation_database.test.ts` (**6/6 PASS**).
- **Di chuyển sang PostgreSQL thực tế:** `server/tests/billing.test.ts` (**5/5 PASS** với `REQUIRE_PERSISTENT_DB=true`).
- **Cập nhật hợp đồng `DEF-POS-01` cho test cũ:** `deep_verification_release.test.ts`, `payment_consistency_advanced.test.ts`, `security_consistency.test.ts`, `e2e_integration.test.ts`.

---

## 3. Kết quả Red → Green & Regression

- **Baseline RED (trước khi sửa):** `wave2c_pos_reservation_database.test.ts` — **6 failed | 0 passed (6)** (tái hiện 100% lỗi).
- **Post-Patch GREEN:**
  - `npm run build --workspace=server` (`tsc`): **Exit 0**
  - `wave2c_pos_reservation_database.test.ts` + `billing.test.ts` (`REQUIRE_PERSISTENT_DB=true`): **11/11 PASS**
  - 7 suite ảnh hưởng (`deep_verification_release`, `e2e_integration`, `payment_consistency_advanced`, `reservations`, `security_consistency`, `wave2c`, `billing`): **63/63 PASS**
- **Full Backend Regression:** **35/35 test files — 400/400 tests PASS** (0 regression).
- **Wave 2C Gate Decision:** **ACCEPTED — READY TO PROCEED TO WAVE 2D**.

# CHECKPOINT 4.0 — BUSINESS FLOW TEST REPORT
## HƯƠNG VIỆT RESTAURANT MANAGEMENT SYSTEM (RMS)
### KIỂM TOÁN & XÁC MINH CÁC LUỒNG NGHIỆP VỤ XUYÊN SUỐT TOÀN HỆ THỐNG

**Dự án:** Hương Việt RMS  
**Giai đoạn:** Checkpoint 4.0 — Full System Audit & Verification  
**Ngày lập:** 27/11/2026  

---

## 1. MỤC TIÊU KIỂM THỬ NGHIỆP VỤ

Xác minh tính liền mạch, nhất quán dữ liệu và tính toàn vẹn của các luồng nghiệp vụ kinh doanh chính trong hệ thống Hương Việt RMS:
1. **Luồng Đặt bàn & Tiếp đón:** `Đặt bàn Online → Lễ tân đón tiếp → Check-in mở bàn → Sơ đồ bàn chuyển OCCUPIED`.
2. **Luồng Khách vãng lai (Walk-in):** `Khách đến nhà hàng → Lễ tân xếp bàn nhanh → Khóa chỗ tự động`.
3. **Luồng Gọi món & Bếp nấu (BOM):** `Quét QR gọi món → Bếp KDS tiếp nhận → Chế biến COOKING → Tự động trừ kho theo BOM`.
4. **Luồng Hủy món & Phế phẩm:** `Khách báo hủy khi đang nấu → Không hoàn kho sống → Ghi nhận EXPORT_SPOILAGE`.
5. **Luồng Thu ngân & Thanh toán POS:** `Yêu cầu thanh toán → Áp dụng voucher → In hóa đơn → Thanh toán Idempotent → Giải phóng bàn`.
6. **Luồng Quản lý Kho & Mua hàng:** `Lập phiếu mua hàng → Quản lý duyệt → Nhập kho thực tế → Tăng BranchInventory & Thẻ kho`.
7. **Luồng Kiểm kê & Cân chỉnh sổ cái:** `Tạo phiên kiểm đếm → Đóng băng vận hành → Nhập thực tế → Duyệt 4 mắt 2 cấp → Chốt sổ ghi sổ cái`.

---

## 2. KẾT QUẢ THỰC THI KIỂM TOÁN TỪNG LUỒNG

### 2.1. Luồng 1: Đặt bàn trực tuyến & Check-in lễ tân
- **Test Suite:** `tests/reservations.test.ts`, `tests/e2e_integration.test.ts`
- **Kết quả:** 100% PASS
- **Chi tiết xác minh:**
  - Khách tạo đơn đặt trước ngày cưới qua form web.
  - Lễ tân đăng nhập, xem danh sách đặt bàn và nhấn nút "Check-in".
  - Giao dịch nguyên tử PostgreSQL cập nhật trạng thái đơn đặt sang `CHECKED_IN`, trạng thái bàn chuyển `OCCUPIED`, và tự sinh một phiên `ServiceSession` mới với mã bảo mật `sessionToken`.

### 2.2. Luồng 2: Check-in khách vãng lai (Walk-in Security)
- **Test Suite:** `tests/walkin_security_v197.test.ts` (18/18 tests PASS)
- **Kết quả:** 100% PASS
- **Chi tiết xác minh:**
  - Khi bàn đang có khách hoặc đã được giữ chỗ trong khung giờ kế tiếp, hệ thống lập tức từ chối check-in với thông báo rõ ràng: `'đang có một phiên phục vụ'` hoặc `'đã có lịch đặt trước'`.
  - Khóa `SELECT FOR UPDATE` ngăn chặn tuyệt đối tình huống 2 lễ tân cùng check-in 2 khách vào 1 bàn duy nhất.

### 2.3. Luồng 3: Gọi món & Trừ kho tự động theo BOM (Recipe Items)
- **Test Suite:** `tests/bom_inventory_lifecycle.test.ts` (12/12 tests PASS), `tests/menu_bom.test.ts` (6/6 tests PASS)
- **Kết quả:** 100% PASS
- **Chi tiết xác minh:**
  - 1 suất Bò kho tiêu cần 0.5 kg thịt bò. Đơn gọi 2 suất (cần 1.0 kg).
  - Khi bếp bấm bắt đầu chế biến (`COOKING`), hệ thống trừ đúng 1.0 kg trong kho chi nhánh.
  - Tự động sinh bản ghi `InventoryMovement` loại `EXPORT_RECIPE` với `balanceBefore` và `balanceAfter` chính xác đến 4 chữ số thập phân.
  - Chống trừ lặp: Bếp bấm lại COOKING hoặc chuyển READY không bị trừ lần 2.

### 2.4. Luồng 4: Hủy món và bảo toàn phế phẩm (Spoilage Guard)
- **Test Suite:** `tests/payment_consistency_advanced.test.ts` (18/18 tests PASS), `tests/security_consistency.test.ts` (8/8 tests PASS)
- **Kết quả:** 100% PASS
- **Chi tiết xác minh:**
  - Món ăn khi còn `PENDING` nếu hủy: Không phát sinh biến động kho.
  - Món ăn sau khi đã vào bếp (`COOKING` hoặc `READY`) nếu bị khách hủy hoặc cháy khét: Nguyên liệu đã chế biến nhiệt KHÔNG được hoàn về kho sống, bản ghi kho được cập nhật thành `EXPORT_SPOILAGE` kèm lý do phục vụ kiểm toán tổn thất.

### 2.5. Luồng 5: Thanh toán hóa đơn POS & Chống lặp giao dịch (Idempotency)
- **Test Suite:** `tests/billing.test.ts` (5/5 tests PASS), `tests/full_business_v196.test.ts` (14/14 tests PASS)
- **Kết quả:** 100% PASS
- **Chi tiết xác minh:**
  - Áp dụng voucher hợp lệ giảm giá chính xác theo % và trần giảm tối đa.
  - Tính đúng thuế VAT và tiền thanh toán cuối cùng.
  - Khóa Idempotency Key: Nếu mạng bị lag khiến thu ngân nhấn 2 lần liên tiếp, hệ thống chỉ sinh 1 hóa đơn duy nhất, lần 2 trả về kết quả đã xử lý kèm thông báo thành công.
  - Khi hóa đơn hoàn tất, phiên phục vụ đóng (`CLOSED`), bàn chuyển trạng thái `CLEANING` để nhân viên lau dọn.

### 2.6. Luồng 6: Quản lý Phiếu mua hàng & Nhập kho (Purchase Order)
- **Test Suite:** `tests/purchase_order_foundation.test.ts` (17/17 tests PASS)
- **Kết quả:** 100% PASS
- **Chi tiết xác minh:**
  - Thủ kho tạo phiếu mua hàng `DRAFT` hoặc `SUBMITTED`.
  - Quản lý phê duyệt `APPROVED`.
  - Thủ kho tiếp nhận thực tế: Nhập số lượng thực nhận, tự động tăng tồn kho `BranchInventory` và sinh bản ghi `PURCHASE_RECEIPT`.

### 2.7. Luồng 7: Kiểm kê kho & Bút toán cân chỉnh sổ cái (Stocktake 4-Eyes)
- **Test Suite:** `tests/branch_inventory_e2e_acceptance.test.ts` (11/11 tests PASS), `tests/stocktake_hardening_31c.test.ts` (7/7 tests PASS)
- **Kết quả:** 100% PASS
- **Chi tiết xác minh:**
  - Đóng băng chi nhánh trong lúc kiểm đếm (`COUNTING`).
  - Kiểm soát 4 mắt cấp 1: Người lập không được tự duyệt.
  - Kiểm soát 4 mắt cấp 2: Người duyệt không được tự chốt sổ ghi sổ cái.
  - Chốt sổ ghi sổ (`POSTED`): Cập nhật số dư thực đếm vào `BranchInventory` và ghi bút toán chênh lệch `ADJUSTMENT` với độ chính xác `Decimal(14, 4)`.

---

## 3. TỔNG KẾT

Tất cả 7 luồng nghiệp vụ cốt lõi đều vận hành trơn tru, logic chặt chẽ, không có bất kỳ xung đột dữ liệu hay kẽ hở quy trình nào. Hệ thống sẵn sàng tuyệt đối cho việc kiểm thử thực tế của người dùng.

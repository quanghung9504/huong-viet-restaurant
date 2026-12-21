# BÁO CÁO KẾT QUẢ KIỂM THỬ HỆ THỐNG KHO CHI NHÁNH
## CHECKPOINT 3.2 — AUTOMATED TEST SUITE EXECUTION & VERIFICATION REPORT
### DỰ ÁN: HỆ THỐNG QUẢN LÝ NHÀ HÀNG & ĐẶT BÀN TRỰC TUYẾN HƯƠNG VIỆT RMS

**Môi trường kiểm thử:** `restaurant_test_db` (PostgreSQL 16)  
**Thời điểm thực thi:** 2026-11-26 22:27:30 +07:00  
**Git Baseline:** `6a0d1aaf520f82e7ece20022e77027ae47aad694`  
**Test Runner:** Vitest v2.1.9, Node.js v24, TypeScript v5  
**Trạng thái chung:** **100% PASS TOÀN BỘ KỊCH BẢN NGHIỆP VỤ KHO CHI NHÁNH**

---

## 1. TỔNG QUAN KẾT QUẢ KIỂM THỬ

| Bộ kiểm thử (Test Suite) | File | Số test | Đạt (Pass) | Trượt (Fail) | Thời gian |
| :--- | :--- | :---: | :---: | :---: | :---: |
| **Final E2E Inventory Acceptance** | `server/tests/branch_inventory_e2e_acceptance.test.ts` | **11** | **11** | **0** | **2.03s** |
| **Branch Inventory Foundation (3.1B)** | `server/tests/branch_inventory_foundation.test.ts` | **22** | **22** | **0** | **0.57s** |
| **Purchase Order Foundation (2.1A)** | `server/tests/purchase_order_foundation.test.ts` | **17** | **17** | **0** | **0.67s** |
| **Backend TypeScript Typecheck** | `server/tsconfig.json` (`tsc --noEmit`) | N/A | **CLEAN** | **0** | **9.8s** |
| **Frontend TypeScript Typecheck** | `client/tsconfig.json` (`tsc --noEmit`) | N/A | **CLEAN** | **0** | **12.4s** |
| **Frontend Production Build** | `client/` (`vite build`) | 2457 modules | **SUCCESS** | **0** | **8.70s** |

---

## 2. CHI TIẾT 7 KỊCH BẢN NGHIỆP VỤ BẮT BUỘC (E2E ACCEPTANCE)

### Kịch bản 1: Ràng buộc toàn vẹn dữ liệu BranchInventory & Độ chính xác Decimal(14, 4)
- **Mục tiêu:** Xác minh dữ liệu tồn kho lưu trữ chính xác 4 chữ số thập phân, không bị trôi số học (floating-point drift), và kiểm soát tính duy nhất của cặp `(branchId, ingredientId)`.
- **Kết quả:**
  - `store and preserve scale 4 precision`: Lưu trữ `12.3456 kg` và đọc lại trực tiếp từ PostgreSQL raw SQL nhận được đúng `12.3456`.
  - `unique constraint (branchId, ingredientId)`: Nỗ lực chèn trùng lặp bị PostgreSQL chặn với mã lỗi `P2002 (Unique constraint failed)`.
  - **Trạng thái:** **PASSED** (19ms)

### Kịch bản 2: Trừ kho BOM KDS độc lập theo chi nhánh (Multi-Branch Isolation)
- **Mục tiêu:** Chứng minh việc chế biến món tại chi nhánh `HV-Q1` chỉ trừ tồn kho của `HV-Q1`, không đụng chạm đến `HV-Q3`, và bảo toàn nguyên vẹn cột di sản `Ingredient.currentStock`.
- **Thiết lập:**
  - `HV-Q1`: 10.0000 kg thịt gà.
  - `HV-Q3`: 2.0000 kg thịt gà.
  - `Ingredient.currentStock`: 50.0000 kg.
  - Khách gọi 2 suất món tại `HV-Q1`, mỗi suất cần 1.5000 kg $\rightarrow$ Tổng cần: 3.0000 kg.
- **Thực thi:** KDS chuyển trạng thái món sang `COOKING`.
- **Kết quả sau chế biến:**
  - `HV-Q1`: $10.0000 - 3.0000 = 7.0000\text{ kg}$ (Khớp 100%).
  - `HV-Q3`: Giữ nguyên chính xác $2.0000\text{ kg}$ (Khớp 100%).
  - `Ingredient.currentStock`: Giữ nguyên chính xác $50.0000\text{ kg}$ (Khớp 100%).
  - `InventoryMovement`: Ghi nhận `branchId = branchQ1.id`, `type = 'EXPORT_RECIPE'`, `balanceBefore = 10.0000`, `balanceAfter = 7.0000`.
  - **Trạng thái:** **PASSED** (128ms)

### Kịch bản 3: Chặn tồn kho âm & Chặn vay mượn kho chéo (Cross-Branch Borrowing Prevention)
- **Mục tiêu:** Chứng minh chi nhánh không đủ tồn kho sẽ bị từ chối chế biến, không thể mượn kho từ chi nhánh khác dù chi nhánh kia còn dồi dào.
- **Thiết lập:**
  - `HV-Q3` chỉ còn 2.0000 kg.
  - Đơn hàng tại `HV-Q3` yêu cầu 2 đĩa món (cần 3.0000 kg).
  - `HV-Q1` vẫn còn 7.0000 kg.
- **Thực thi:** Thử chuyển OrderItem sang `COOKING` tại `HV-Q3`.
- **Kết quả:**
  - Ném ngoại lệ `BadRequestError: Nguyên liệu "Gà Đồi Tiên Yên E2E" tại chi nhánh không đủ để chế biến món này (Tồn kho: 2 kg, Cần: 3 kg)`.
  - `HV-Q3` không bị trừ âm (vẫn còn 2.0000 kg).
  - `HV-Q1` không bị trừ (vẫn còn 7.0000 kg).
  - **Trạng thái:** **PASSED** (42ms)

### Kịch bản 4: Tiếp nhận hàng đa đợt (PO Multi-Batch Receiving) & Giá vốn bình quân (MAC)
- **Mục tiêu:** Kiểm tra quy trình nhập kho từng phần, loại trừ hàng hỏng không cộng kho, tính toán MAC chính xác và chống ghi trùng bằng Idempotency Key.
- **Thiết lập:**
  - PO gồm Item A (100 kg @ 200,000 VND) và Item B (50 kg @ 300,000 VND).
  - Tồn kho ban đầu HV-Q1: Item A = 10 kg @ 180,000 VND; Item B = 5 kg @ 250,000 VND.
- **Đợt 1:**
  - Giao Item A: nhận 55 kg, từ chối 5 kg (lỗi bao bì rách).
  - Giao Item B: nhận 20 kg, từ chối 0 kg.
  - Kết quả Đợt 1: PO chuyển sang `PARTIALLY_RECEIVED`.
  - Tồn kho Item A: $10 + 55 = 65\text{ kg}$ (5 kg lỗi không cộng kho).
  - Giá vốn MAC tính lại: $\frac{10 \times 180,000 + 55 \times 200,000}{65} = 196,923.08\text{ VND}$.
  - Tồn kho Item B: $5 + 20 = 25\text{ kg}$.
- **Kiểm tra Idempotency:**
  - Gửi lại Đợt 1 với cùng `idempotencyKey`: Hệ thống trả về Receipt cũ, tồn kho Item A giữ nguyên $65\text{ kg}$ (không bị tăng lặp).
- **Đợt 2 (Hoàn tất):**
  - Giao nốt số lượng còn lại: Item A 45 kg, Item B 30 kg.
  - PO chuyển sang trạng thái `COMPLETED`.
  - **Trạng thái:** **PASSED** (182ms)

### Kịch bản 5: Thực thi Đóng băng Nghiệp vụ (Operational Freeze)
- **Mục tiêu:** Chứng minh khi một chi nhánh đang kiểm kê (`COUNTING`), mọi hoạt động nhập/xuất kho tại chi nhánh đó bị khóa chặn hoàn toàn; chi nhánh khác hoạt động bình thường.
- **Thực thi:**
  - Bắt đầu kiểm kê tại `HV-Q1` $\rightarrow$ Chuyển sang `COUNTING` (kích hoạt freeze).
  - Nhập hàng PO tại `HV-Q1` $\rightarrow$ Bị chặn: `Chi nhánh đang trong phiên kiểm kê và bị đóng băng giao dịch`.
  - Xuất kho chế biến món tại `HV-Q1` $\rightarrow$ Bị chặn: `Chi nhánh đang trong phiên kiểm kê và bị đóng băng giao dịch`.
  - Nhập hàng PO tại `HV-Q3` $\rightarrow$ Thành công bình thường (Không can thiệp chi nhánh độc lập).
  - Hủy/Hoàn tất phiên kiểm kê tại `HV-Q1` (giải phóng freeze) $\rightarrow$ Các giao dịch nhập kho tại `HV-Q1` hoạt động lại bình thường.
  - **Trạng thái:** **PASSED** (370ms)

### Kịch bản 6: Nguyên tắc Kiểm soát 4 mắt 2 cấp độ (Four-Eyes Principle Dual-Level)
- **Mục tiêu:** Kiểm soát gian lận kho qua phân tách trách nhiệm bắt buộc:
  - **Cấp độ 1:** Người tạo/nộp phiên kiểm kê không thể tự phê duyệt (`SUBMITTED -> APPROVED`).
  - **Cấp độ 2:** Người phê duyệt không thể tự ghi sổ (`APPROVED -> POSTED`).
- **Thực thi:**
  - Manager Q1 #1 nộp phiếu, sau đó tự gọi `APPROVE` $\rightarrow$ Bị chặn (400 Bad Request: `Người tạo hoặc người nộp phiên kiểm kê không được phép tự phê duyệt`).
  - Manager Q1 #2 gọi `APPROVE` $\rightarrow$ Thành công (`APPROVED`).
  - Manager Q1 #2 cố gắng gọi `POST` $\rightarrow$ Bị chặn (400 Bad Request: `Người đã phê duyệt không được phép thực hiện chốt sổ / hoàn tất`).
  - SuperAdmin / Quản lý độc lập thứ 3 gọi `POST` $\rightarrow$ Thành công (`POSTED`). Ghi sổ nguyên tử vào `BranchInventory` và `InventoryMovement`.
  - **Trạng thái:** **PASSED** (1,421ms)

### Kịch bản 7: Ngăn chặn Race Condition & Khóa Partial Unique Index
- **Mục tiêu:** Không thể tồn tại 2 phiên kiểm kê cùng hoạt động trên một chi nhánh tại cùng thời điểm.
- **Thực thi:** Tạo phiên kiểm kê #1 trên `HV-Q1`. Ngay sau đó tạo tiếp phiên kiểm kê #2 trên `HV-Q1`.
- **Kết quả:** Phiên #2 bị từ chối ngay lập tức với thông báo `Chi nhánh đang có phiên kiểm kê chưa hoàn tất (STK-XXXXX)`. Ràng buộc `unique_active_stocktake_per_branch` ngăn chặn 100% race condition.
- **Trạng thái:** **PASSED** (48ms)

---

## 3. KẾT LUẬN KIỂM THỬ

Toàn bộ 11/11 kịch bản kiểm thử E2E Acceptance và 39/39 kịch bản nền tảng liên quan đã được kiểm chứng tự động và đạt kết quả tối đa trên cơ sở dữ liệu `restaurant_test_db`. Mã nguồn Backend và Frontend đạt chuẩn TypeScript nghiêm ngặt, không có bất kỳ cảnh báo hoặc lỗi biên dịch nào.

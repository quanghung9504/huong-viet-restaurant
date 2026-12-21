# CHECKPOINT 5.2C — PHASE 2 (REVISED 2B): TEST DATABASE CLEANUP PLAN
## KẾ HOẠCH DỌN DẸP DỮ LIỆU KIỂM THỬ (CHƯA THỰC THI — CHỜ PHÊ DUYỆT)

**Dự án:** Hệ thống Quản lý Nhà hàng & Đặt bàn Trực tuyến Hương Việt RMS  
**Checkpoint:** 5.2C — Phase 2B Revision (Read-Only Forensic Review)  
**Database khảo sát (`SELECT current_database()`):** `restaurant_test_db`  
**Production `restaurant_db`:** `STRICT READ-ONLY / ZERO TOUCH`  
**Tài liệu đối chiếu chi tiết:** `docs/CHECKPOINT_5_2C_DATA_RECONCILIATION_REPORT.md` (đầy đủ 565 `ServiceSession`, 1,107 `Order`, 367 `Reservation`, 11 `RestaurantTable`) & `docs/CHECKPOINT_5_2C_APPROVAL_MATRIX.md`.  
**Trạng thái thực thi:** **CHƯA THỰC THI BẤT KỲ LỆNH INSERT / UPDATE / DELETE / TRUNCATE / RESET NÀO — ĐANG DỪNG TẠI CỔNG PHÊ DUYỆT.**

---

## 1. NGUYÊN TẮC BẮT BUỘC SAU RÀ SOÁT PHASE 2B

1. **Không kết luận dữ liệu test chỉ dựa trên email người mở:** Mọi `ServiceSession` đều đã được đối chiếu chéo với `Order`, `OrderItem`, KDS timestamps, `InventoryMovement`, `Invoice`, `Payment`, và `Reservation`.
2. **Bảo toàn 308 phiên mở bởi tài khoản seed:** Toàn bộ 308 `ServiceSession OPEN` mở bởi tài khoản seed (`thungan`, `quanly`, `quanly.q3`, `phucvu`) được xếp **`REVIEW_REQUIRED`** và giữ nguyên cho đến khi chủ dự án xác nhận từng nhóm.
3. **Không tự hủy Order đã qua KDS hoặc đã trừ kho BOM:** Toàn bộ **341 `Order IN_PROGRESS` + 1 `Order PENDING` = 342 đơn đã có dấu vết trừ kho BOM (`InventoryMovement`)** và **2 đơn đã xử lý KDS** được xếp **`REVIEW_REQUIRED`**. Tuyệt đối **KHÔNG tạo `InventoryMovement` hoàn kho giả** chỉ để dọn dữ liệu.
4. **Bảo toàn tuyệt đối lịch sử thanh toán & sổ cái:** `242` `Order PENDING` thuộc phiên có `Invoice PAID/REFUNDED` hoặc `Payment`, toàn bộ `826` `Invoice PAID/REFUNDED`, `772` `Payment`, `2,481` `InventoryMovement`, `1,204` `AuditLog`, và `96` `StocktakeSession` đều xếp **`KEEP`**.
5. **Không tự động hủy `Reservation` ở trạng thái `CHECKED_IN`:** 50 lượt `CHECKED_IN` gắn phiên `OPEN` giữ **`KEEP / REVIEW_REQUIRED`**; 59 lượt `CHECKED_IN` gắn phiên đã `CLOSED` chỉ đề xuất đồng bộ **`CHECKED_IN -> COMPLETED`** (không hủy `CANCELLED`) khi được phê duyệt.
6. **Không `UPDATE` trạng thái bàn trực tiếp:** Hiện có **`0/11` bàn** đủ điều kiện chuyển `AVAILABLE` ngay vì tất cả đều còn liên kết `ServiceSession OPEN` / `Order` / `Invoice PENDING` / `Reservation` active. Chỉ chuyển bàn sang `AVAILABLE` **SAU KHI** toàn bộ bản ghi con liên kết trên bàn đó đã được phê duyệt xử lý và đối soát sạch.

---

## 2. BẢNG TỔNG HỢP KẾ HOẠCH DỌN DẸP (ĐÃ HIỆU CHỈNH THEO PHASE 2B)

| Entity | Current Count | Proposed Action | Reason | FK Impact | Risk | Approval Required |
|---|---:|---|---|---|---|---|
| `Branch` (`HV-Q1`, `HV-Q3`) | 2 | **KEEP** | Hai chi nhánh nền tảng đang hoạt động | Cha của toàn bộ bảng chi nhánh | None | No |
| `User` (9 tài khoản cốt lõi 8 role) | 9 | **KEEP** | Tài khoản đăng nhập chính phục vụ UAT | Tham chiếu xuyên suốt hệ thống | None | No |
| `AuditLog` | 1,204 | **KEEP** | Bảo toàn 100% nhật ký kiểm toán | Không xóa | None | No |
| `InventoryMovement` | 2,481 | **KEEP** | Bảo toàn 100% sổ cái tồn kho; không tạo movement hoàn kho giả | Tham chiếu `Branch`, `Ingredient` | None | No |
| `StocktakeSession` (96 đã chốt/hủy) | 96 | **KEEP** | 0 phiên mở (không kẹt freeze); giữ nguyên lịch sử | Tham chiếu `StocktakeItem` | None | No |
| `Invoice` (`PAID`: 614, `REFUNDED`: 212) & `Payment` (772) | 826 / 772 | **KEEP** | Bảo toàn doanh thu lịch sử cho Báo cáo & AI Forecast | Tham chiếu `ServiceSession` | None | No |
| `Order` `PENDING` có `Invoice PAID/REFUNDED` hoặc `Payment` | 242 | **KEEP** | Đã gắn giao dịch hóa đơn/thanh toán lịch sử — cấm hủy | Tham chiếu `ServiceSession`, `OrderItem` | None | No |
| `Reservation` lịch sử (`CANCELLED`: 87, `COMPLETED`: 0) | 87 | **KEEP** | Lịch sử đặt bàn đã kết thúc | Không xóa | None | No |
| `Voucher` (6) & `Supplier` (3) | 6 / 3 | **KEEP** | Phục vụ Kịch bản J (POS) và K (PO) | Tham chiếu bởi `PurchaseOrder` | None | No |
| `User` `hacker_attempt_*` (0 FK đã xác minh 48/48) | 48 | **SAFE_TO_CLEAN_AFTER_APPROVAL** (DELETE) | Sinh từ test leo thang đặc quyền; đã kiểm chứng 0 bản ghi con ở mọi bảng | `0` FK (đã xác minh) | Low | **YES** |
| `ServiceSession OPEN` (Test opener, 0 KDS, 0 BOM, 0 Paid Inv, 0 Payment) | 48 | **SAFE_TO_CLEAN_AFTER_APPROVAL** (UPDATE $\rightarrow$ `CLOSED`) | Phiên test chưa phát sinh nghiệp vụ bếp/kho/thanh toán | Không xóa cha; bảo toàn lịch sử | Low | **YES** |
| `Order PENDING` chưa xử lý (0 KDS, 0 BOM, 0 Inv/Pay) thuộc 48 phiên test trên | 87 | **SAFE_TO_CLEAN_AFTER_APPROVAL** (UPDATE $\rightarrow$ `CANCELLED`) | Đơn chưa chế biến, chưa trừ kho, không ảnh hưởng sổ cái | Không xóa; `OrderItem PENDING -> CANCELLED` | Low | **YES** |
| `Reservation CONFIRMED/PENDING` quá giờ có dấu hiệu test rõ ràng | 67 | **SAFE_TO_CLEAN_AFTER_APPROVAL** (UPDATE $\rightarrow$ `NO_SHOW`) | Đã quá khung giờ hẹn và có dấu hiệu dữ liệu test rõ ràng | Không xóa; giữ nguyên bản ghi lịch sử | Low | **YES** |
| `ServiceSession OPEN` — 308 phiên tài khoản seed | 308 | **REVIEW_REQUIRED** (Giữ nguyên chờ xác nhận chủ dự án) | Không mặc định là rác chỉ vì tài khoản; gồm 51 phiên có dấu vết BOM & 54 phiên đã KDS | Không xóa; nếu duyệt đóng phải chốt từng nhóm con | Medium | **YES** |
| `ServiceSession OPEN` — 209 phiên tài khoản test có dấu vết KDS/BOM/Paid Invoice | 209 | **REVIEW_REQUIRED** (83 KDS+BOM, 86 KDS, 40 Paid/Refunded Invoice) | 40 phiên có thể đồng bộ `CLOSED` (giữ nguyên Invoice); 169 phiên KDS/BOM cần duyệt phương án bảo toàn sổ kho | Bảo toàn 100% `Invoice`, `Payment`, `InventoryMovement` | Medium | **YES** |
| `Order` đã trừ kho BOM (`341 IN_PROGRESS` + `1 PENDING`) & đã KDS (`2 PENDING`) | 344 | **REVIEW_REQUIRED** (Cấm tự `CANCELLED`, cấm hoàn kho giả) | Đã trừ kho thực trên `InventoryMovement` hoặc đã qua bếp KDS | Bảo toàn tuyệt đối `InventoryMovement` | High | **YES** |
| `Order PENDING` mồ côi trên phiên `CLOSED` (77) & chưa xử lý thuộc phiên seed (357) | 434 | **REVIEW_REQUIRED** | 77 đơn gắn phiên đã đóng (0 BOM/0 Pay); 357 đơn thuộc 308 phiên seed | Không xóa; chỉ cập nhật sau khi chủ dự án duyệt | Medium | **YES** |
| `Invoice PENDING` (chưa thanh toán) | 52 | **REVIEW_REQUIRED** | Cần đối chiếu từng phiên liên quan trước khi hủy hóa đơn nháp | Không chạm 826 `Invoice PAID/REFUNDED` | Medium | **YES** |
| `Reservation CHECKED_IN` (50 phiên `OPEN` + 59 phiên `CLOSED`) | 109 | **REVIEW_REQUIRED** (Cấm tự `CANCELLED`) | 50 lượt gắn phiên `OPEN` giữ nguyên; 59 lượt gắn phiên `CLOSED` đề xuất đồng bộ $\rightarrow$ `COMPLETED` | Không hủy `CHECKED_IN` | Medium | **YES** |
| `Reservation CONFIRMED/PENDING` tương lai test (56) & quá giờ/tương lai không rõ nguồn (39 + 9 = 48) | 104 | **REVIEW_REQUIRED** | Đang trực tiếp chặn các bàn HV-Q1 (`B01` có 99 lượt tương lai); cần chủ dự án duyệt danh sách từng nhóm | Không xóa; chỉ cập nhật trạng thái khi duyệt | Medium | **YES** |
| `RestaurantTable` (9 bàn `CLEANING` HV-Q1 + `B04` + `E2E-T3`) | 11 | **REVIEW_REQUIRED** (`0/11` đủ điều kiện đổi `AVAILABLE` ngay) | Chỉ đổi sang `AVAILABLE` SAU KHI 100% session/order/invoice/reservation chặn trên bàn đó được giải quyết | Phụ thuộc kết quả phê duyệt các dòng trên | Medium | **YES** |
| `User` test có FK (27), `MenuItem` test (331), `Ingredient` test (~800) | 27 / 331 / ~800 | **REVIEW_REQUIRED** (Đề xuất `KEEP`, không xóa cứng) | Có khóa ngoại trỏ từ `OrderItem`, `PO`, `Stocktake`, `AuditLog` | FK nặng | Low | **YES** |
| `Area` & `RestaurantTable` bổ sung cho `HV-Q3` | 1 area / 1 table | **REQUIRES_FIXTURE_REBUILD** | Chuẩn hóa `HV-Q3` thành **2 khu vực, 6 bàn** độc lập (xem Phase 3) | Thêm `area-q3-vip-v1` + 5 bàn `Q3-*` | Low | **YES** |
| `BranchInventory` Test Fixture cho BOM thật (`LAU-01`, `LAU-02`, `LAU-06`) | 6 dòng `> 0` ở Q1 | **REQUIRES_FIXTURE_REBUILD** | Nạp `BranchInventory` riêng 2 chi nhánh với mã ổn định `UAT-FIX-52C-V1-HV-Q1/Q3`, loại `ADJUSTMENT` | Không sửa `Ingredient.currentStock` | Medium | **YES** |
| `Shift` (Ca làm việc) | 0 | **KEEP (Giữ rỗng 0 dòng)** | Chủ dự án tự tạo ca trong Kịch bản UAT N; không tạo fixture giả chỉ để lấp bảng | Không tác động | None | No |

---

**Cổng phê duyệt Phase 2B:** Xem chi tiết mã từng nhóm và checkbox phê duyệt tại `docs/CHECKPOINT_5_2C_APPROVAL_MATRIX.md`. **Tuyệt đối không thực thi khi chưa có xác nhận phê duyệt từ chủ dự án.**

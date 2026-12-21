# CHECKPOINT 5.2C — PHASE 2B: APPROVAL MATRIX
## MA TRẬN PHÊ DUYỆT DỌN DỮ LIỆU `restaurant_test_db` & XÂY DỰNG UAT FIXTURE

**Dự án:** Hệ thống Quản lý Nhà hàng & Đặt bàn Trực tuyến Hương Việt RMS  
**Checkpoint:** 5.2C — Phase 2B Approval Gate  
**Database mục tiêu:** `restaurant_test_db` (PostgreSQL 16.15)  
**Production `restaurant_db`:** `STRICT READ-ONLY / ZERO TOUCH`  
**Đăng ký chi tiết bản ghi:** `docs/CHECKPOINT_5_2C_DATA_RECONCILIATION_REPORT.md` (565 `ServiceSession`, 1,107 `Order`, 367 `Reservation`, 11 `RestaurantTable`)  
**Trạng thái:** **CHỜ CHỦ DỰ ÁN PHÊ DUYỆT — CHƯA THỰC THI BẤT KỲ LỆNH GHI NÀO.**

---

## 1. NHÓM `SAFE_TO_CLEAN_AFTER_APPROVAL` (AN TOÀN DỌN SAU KHI DUYỆT)

Các nhóm bản ghi dưới đây đã được đối soát 100% có nguồn gốc từ automated test, **không có** dấu vết KDS/BOM/Invoice PAID/Payment, và không gây gãy khóa ngoại (FK):

| Mã mục | Entity | Số lượng | ID cụ thể / Phạm vi đăng ký | Lý do | Quan hệ FK | Rủi ro | Phương thức xử lý đề xuất | Quyết định chủ dự án |
| :---: | :--- | :---: | :--- | :--- | :--- | :---: | :--- | :---: |
| **S-01** | `User` (`hacker_attempt_*`) | **48** | 48 UUID (`cbe3c2b7-...`, `c98b0b54-...`, `7d8e5430-...`, `484c1122-...`, `159c1821-...`, ...) — truy vấn `email LIKE 'hacker_attempt_%'` | Tài khoản sinh từ test bảo mật leo thang đặc quyền | Đã kiểm chứng **0 FK** trên mọi bảng (`48/48`) | Low | `DELETE FROM "User"` trong transaction có kiểm tra lại 0 FK cho từng ID | `[ ] DUYỆT` / `[ ] TỪ CHỐI` |
| **S-02** | `ServiceSession` `OPEN` (Test opener, 0 KDS, 0 BOM, 0 Paid Inv, 0 Payment) | **48** | Toàn bộ 48 UUID đánh dấu **`CLOSE`** trong Mục 5 báo cáo `CHECKPOINT_5_2C_DATA_RECONCILIATION_REPORT.md` | Phiên mở bởi tài khoản test (`customer_p6`, `lockout_test`, `e2e_*`), chưa qua bếp, chưa trừ kho, chưa thanh toán | Không xóa cha; giữ nguyên bản ghi lịch sử | Low | `UPDATE "ServiceSession" SET status='CLOSED', "closedAt"=NOW() WHERE id IN (...)` | `[ ] DUYỆT` / `[ ] TỪ CHỐI` |
| **S-03** | `Order` `PENDING` chưa xử lý (thuộc 48 phiên test `S-02`) | **87** | 87 UUID (mẫu: `06c45f4c`, `d621311b`, `f1bddbcb`, `42e2751f`, `0bb673f1`) trong `SAFE_UNPROCESSED_TEST_ORDER` | 0 KDS, 0 BOM `InventoryMovement`, 0 Invoice/Payment | Không xóa `Order`/`OrderItem`; chỉ cập nhật trạng thái | Low | `UPDATE "Order" SET status='CANCELLED'` + `OrderItem` `PENDING -> CANCELLED` (0 tác động sổ kho) | `[ ] DUYỆT` / `[ ] TỪ CHỐI` |
| **S-04** | `Reservation` `CONFIRMED/PENDING` quá giờ có dấu hiệu test | **67** | 67 UUID thuộc nhóm `OVERDUE_TEST_CONFIRMED_PENDING` | Đã quá khung giờ hẹn và có dấu hiệu test rõ ràng | Không xóa; không chạm `CHECKED_IN` | Low | `UPDATE "Reservation" SET status='NO_SHOW'` | `[ ] DUYỆT` / `[ ] TỪ CHỐI` |

---

## 2. NHÓM `KEEP` (BẢO TOÀN TUYỆT ĐỐI — KHÔNG SỬA, KHÔNG XÓA)

| Mã mục | Entity | Số lượng | ID cụ thể / Phạm vi | Lý do bảo toàn | Quan hệ FK | Rủi ro | Phương thức |
| :---: | :--- | :---: | :--- | :--- | :--- | :---: | :--- |
| **K-01** | `Branch` | **2** | `branch-001` (`HV-Q1`), `branch-002` (`HV-Q3`) | Hai chi nhánh vận hành kiểm thử | Cha toàn hệ thống | None | Không đụng |
| **K-02** | `User` (9 tài khoản cốt lõi 8 role) | **9** | `admin@huongviet.com`, `quanly@huongviet.com`, `quanly.q3@huongviet.com`, `letan@huongviet.com`, `phucvu@huongviet.com`, `bep@huongviet.com`, `thungan@huongviet.com`, `kho@huongviet.com`, `khachhang@gmail.com` | 9 tài khoản UAT hợp lệ đại diện đủ 8 vai trò | Toàn hệ thống | None | Không đụng |
| **K-03** | `AuditLog` | **1,204** | Toàn bộ bảng `AuditLog` | Nhật ký kiểm toán bất biến | Tham chiếu `User` | None | Không đụng |
| **K-04** | `InventoryMovement` | **2,481** | Toàn bộ bảng `InventoryMovement` | Sổ cái tồn kho bất biến; cấm tạo bút toán hoàn kho giả | Tham chiếu `Branch`, `Ingredient` | None | Không đụng |
| **K-05** | `Invoice` (`PAID` + `REFUNDED`) & `Payment` | **826 / 772** | `614 PAID`, `212 REFUNDED`, `772 Payment` | Bảo toàn lịch sử tài chính, doanh thu cho Báo cáo & AI Forecast | Tham chiếu `ServiceSession` | None | Không đụng |
| **K-06** | `Order` `PENDING` có `Invoice PAID/REFUNDED` hoặc `Payment` | **242** | 242 UUID thuộc `KEEP_HAS_INVOICE_OR_PAYMENT` (mẫu: `06eeee13`, `375188dd`, `cbfcd00d`, `6ca7a1f4`, `d062a3d2`) | Liên kết trực tiếp với giao dịch hóa đơn/thanh toán lịch sử | Tham chiếu `ServiceSession`, `OrderItem` | None | Không hủy, không sửa |
| **K-07** | `StocktakeSession` (96 đã chốt/hủy), `Voucher` (6), `Supplier` (3) | **96 / 6 / 3** | Toàn bộ các bản ghi hiện có | Lịch sử kiểm kê (0 phiên đang mở) & danh mục dùng cho UAT J, K | Cha của `StocktakeItem`, `PO` | None | Không đụng |
| **K-08** | `Reservation` lịch sử (`CANCELLED`) & `Shift` (rỗng 0 dòng) | **87 / 0** | 87 `Reservation CANCELLED`; 0 `Shift` | Giữ lịch sử hủy đặt bàn; giữ `Shift` rỗng cho UAT N | Không ảnh hưởng | None | Không đụng |

---

## 3. NHÓM `REVIEW_REQUIRED` (BẮT BUỘC CHỦ DỰ ÁN QUYẾT ĐỊNH TỪNG MỤC)

| Mã mục | Entity | Số lượng | ID cụ thể / Phạm vi đăng ký | Lý do cần rà soát | Quan hệ FK | Rủi ro | Phương án đề xuất (cần chọn) | Quyết định chủ dự án |
| :---: | :--- | :---: | :--- | :--- | :--- | :---: | :--- | :---: |
| **R-01** | `ServiceSession OPEN` (Test opener) đã có `Invoice PAID/REFUNDED` | **40** | 40 UUID có cờ `TEST` + `INVOICE_PAID/REFUNDED` trong Mục 5 báo cáo đối soát | Hóa đơn đã hoàn tất nhưng phiên quên chuyển `CLOSED` | Giữ nguyên 100% `Invoice` & `Payment` | Low | Đề xuất đồng bộ `ServiceSession.status = 'CLOSED'` (không chạm Invoice/Payment) | `[ ] DUYỆT` / `[ ] GIỮ` |
| **R-02** | `ServiceSession OPEN` (Test opener) có KDS / BOM (`83 KDS+BOM` + `86 KDS`) | **169** | 169 UUID có cờ `TEST` + `KDS_PROCESSED` / `BOM_MOV` trong Mục 5 báo cáo đối soát | Đã qua bếp hoặc đã trừ kho BOM; không được tự ý hủy hay tạo hoàn kho giả | Bảo toàn 100% `InventoryMovement` | Medium | Nếu muốn sạch UI: chỉ chuyển `ServiceSession -> CLOSED` (ghi `notes`), **giữ nguyên sổ kho** | `[ ] DUYỆT ĐÓNG PHIÊN` / `[ ] GIỮ` |
| **R-03** | `ServiceSession OPEN` mở bởi tài khoản seed (`thungan`: 229, `quanly`: 64, `quanly.q3`: 13, `phucvu`: 2) | **308** | Toàn bộ 308 UUID có cờ `SEED_USER` trong Mục 5 báo cáo đối soát (gồm 201 chưa KDS, 54 KDS, 50 KDS+BOM, 1 BOM, 2 rỗng) | Quy tắc Phase 2B: không tự đóng phiên tài khoản seed khi chưa được chủ dự án xác nhận | Không xóa; giữ nguyên toàn bộ `Order`/`InventoryMovement` | Medium | Nếu xác nhận là dư lượng Vitest cũ: chuyển `ServiceSession -> CLOSED` (giữ nguyên sổ kho) | `[ ] DUYỆT ĐÓNG PHIÊN` / `[ ] GIỮ` |
| **R-04** | `Order` đã trừ kho BOM (`341 IN_PROGRESS` + `1 PENDING`) & đã KDS (`2 PENDING`) | **344** | 342 UUID (`REVIEW_HAS_BOM_DEDUCTION`, mẫu: `4232e0c2`, `e8e53920`, `85bac736`) + 2 UUID (`3b661f7e`, `16fe5ee5`) | Đã trừ kho thực tế hoặc đã xử lý KDS — **cấm tự `CANCELLED` & cấm tạo movement hoàn kho giả** | Tham chiếu `OrderItem`; đã có `InventoryMovement` | High | **Phương án an toàn nhất:** Nếu đóng phiên cha (`R-02`/`R-03`), KDS tự ẩn đơn của phiên `CLOSED` (nhờ filter `session.status IN (OPEN, PAYMENT_PENDING)` trong `getKitchenActiveItems`) mà **KHÔNG cần hủy 344 đơn này** | `[ ] GIỮ NGUYÊN ORDER (ẨN QUA ĐÓNG SESSION)` / `[ ] KHÁC` |
| **R-05** | `Order PENDING` chưa xử lý: mồ côi trên phiên `CLOSED` (77) + thuộc phiên seed (357) | **434** | 77 UUID (`REVIEW_ORPHAN_ON_CLOSED_SESSION`, mẫu: `94753b03`, `8dde6230`) + 357 UUID (`REVIEW_UNPROCESSED_SEED_USER_ORDER`, mẫu: `109bf0dd`, `082ae1db`) | 0 KDS, 0 BOM, 0 Paid Invoice/Payment; chỉ cần chủ dự án xác nhận trước khi đổi `CANCELLED` | Không xóa; không đụng sổ kho | Medium | Chỉ đổi `PENDING -> CANCELLED` nếu chủ dự án duyệt `R-03` | `[ ] DUYỆT` / `[ ] GIỮ` |
| **R-06** | `Invoice PENDING` (hóa đơn nháp chưa thanh toán) | **52** | 52 bản ghi `Invoice` trạng thái `PENDING` | Chưa phát sinh thanh toán `PAID`; cần đối chiếu với phiên liên quan | Không chạm `614 PAID` & `212 REFUNDED` | Medium | Chuyển `PENDING -> CANCELLED` chỉ cho các hóa đơn thuộc phiên được duyệt đóng | `[ ] DUYỆT` / `[ ] GIỮ` |
| **R-07** | `Reservation CHECKED_IN` gắn phiên đã `CLOSED` (59) & gắn phiên `OPEN` (50) | **109** | 59 UUID (`CHECKED_IN_WITH_CLOSED_SESSION_REVIEW`) + 50 UUID (`CHECKED_IN_ACTIVE_NEVER_AUTO_CANCEL`) | **Cấm tự hủy `CANCELLED` với `CHECKED_IN`** | Tham chiếu `ServiceSession` | Medium | Chuyển `CHECKED_IN -> COMPLETED` (không hủy) cho 59 lượt đã đóng phiên (và 50 lượt còn lại chỉ sau khi phiên tương ứng được duyệt đóng) | `[ ] DUYỆT ĐỒNG BỘ COMPLETED` / `[ ] GIỮ` |
| **R-08** | `Reservation CONFIRMED/PENDING` tương lai test (56) & quá giờ/tương lai không rõ nguồn (39 + 9 = 48) | **104** | 56 `FUTURE_TEST`, 39 `OVERDUE_UNKNOWN_OR_SEED`, 9 `FUTURE_UNKNOWN_OR_SEED` (xem bảng theo từng bàn ở Mục 3 báo cáo đối soát) | Đang chặn trực tiếp các bàn `B01` (71 `CONFIRMED`), `B02` (26), `B03` (26), `SV-01` (20), `SV-02` (16), `B04` (5) | Không xóa | Medium | Chuyển `NO_SHOW` cho 39 lượt quá giờ; chuyển `CANCELLED` cho 56 lượt tương lai test; kiểm tra thủ công 9 lượt tương lai không rõ nguồn | `[ ] DUYỆT` / `[ ] CHỌN TỪNG NHÓM` |
| **R-09** | Trạng thái 11 bàn (`9 CLEANING` HV-Q1 + `B04` + `E2E-T3`) | **11** | `B01..B05`, `SV-01..03`, `VIP-01..02`, `E2E-T3` (UUID đầy đủ ở Mục 2 Phase 3 & báo cáo đối soát) | Hiện `0/11` bàn sạch liên kết — **chỉ đổi trạng thái bàn SAU KHI duyệt & xử lý xong `S-02`, `R-01..R-08`** | Phụ thuộc 100% các mục trên | Medium | Chỉ `UPDATE` trạng thái mục tiêu (8 `AVAILABLE`, 1 `RESERVED` `SV-03`, 1 `CLEANING` `B05` ở Q1; `E2E-T3` `AVAILABLE` ở Q3) sau khi đối soát 0 phiên/đơn/lượt đặt chặn | `[ ] DUYỆT SAU KHI SẠCH LIÊN KẾT` / `[ ] GIỮ` |
| **R-10** | `User` test có FK (27), `MenuItem` test (331), `Ingredient` test (~800) | **27 / 331 / ~800** | `e2e_*`, `test_*`, `31c`, `ITEM-*`, `DISH-E2E-*`, `ING-TEST-*` | Đang bị tham chiếu FK nặng | FK nhiều bảng | Low | **Đề xuất `KEEP` nguyên vẹn** (tùy chọn `isActive=false` / `DISCONTINUED` nếu cần ẩn khỏi UI, không `DELETE`) | `[ ] GIỮ NGUYÊN` / `[ ] ẨN KHỎI UI` |

---

## 4. NHÓM `REQUIRES_FIXTURE_REBUILD` (XÂY DỰNG FIXTURE UAT SAU KHI DUYỆT PHASE 2)

| Mã mục | Entity | Phạm vi & Mã phiên bản cố định | Lý do | Quan hệ FK | Rủi ro | Phương thức xử lý | Quyết định chủ dự án |
| :---: | :--- | :--- | :--- | :--- | :---: | :--- | :---: |
| **F-01** | `Area` & `RestaurantTable` cho `HV-Q3` | Giữ `Khu A Q3` (`d1f66bf1-7a8d-4c7f-a745-729c511ddd52`, thêm `Q3-B01`, `Q3-B02`, `Q3-B03`) + Tạo đúng 1 khu vực mới `area-q3-vip-v1` (`Phòng VIP Q3 (UAT Fixture)`, thêm `Q3-VIP1`, `Q3-VIP2`) $\rightarrow$ **Chính xác 2 khu vực, 6 bàn** | Sửa sự không nhất quán 2/3 khu vực; đủ bàn test độc lập cho `HV-Q3` | `branchId = 'branch-002'`, `upsert` theo `(branchId, code)` | Low | Script idempotent có Physical DB Guard `SELECT current_database() === 'restaurant_test_db'` | `[ ] DUYỆT` / `[ ] TỪ CHỐI` |
| **F-02** | `BranchInventory` & `InventoryMovement` (6 nguyên liệu BOM thật của `LAU-01`, `LAU-02`, `LAU-06`) | Reference cố định: **`UAT-FIX-52C-V1-HV-Q1`** & **`UAT-FIX-52C-V1-HV-Q3`** (không theo ngày); 6 nguyên liệu (`ING-CUA-01`, `ING-DUA-01`, `ING-MUC-01`, `ING-RAU-01`, `ING-THIT-01`, `ING-TOM-01`), số liệu tách biệt giữa Q1 và Q3 | `HV-Q1` đang bằng `0` cho 6 nguyên liệu thật; giữ nguyên BOM thật `LAU-01/02/06`, **không tạo BOM cho `KV-01`**, **không sửa `Ingredient.currentStock`** | `type = 'ADJUSTMENT'`, `referenceType = 'UAT_TEST_FIXTURE'`, `Decimal(14,4)` | Medium | Advisory Lock $\rightarrow$ Freeze Guard $\rightarrow$ Row Lock ASC; rerun cùng `V1` là NO-OP; nếu drift dữ liệu thì **fail-fast** | `[ ] DUYỆT` / `[ ] TỪ CHỐI` |
| **F-03** | 1 lượt đặt bàn mẫu `RESERVED` trên `SV-03` (`HV-Q1`) | `reservationCode = 'UAT-FIX-52C-V1-RES-Q1'` (`khachhang@gmail.com`, `SV-03`, `CONFIRMED`, giờ hẹn +30 phút) | Phục vụ kiểm thử ngay trạng thái `RESERVED` & Check-in của Lễ tân trên `HV-Q1` | `upsert` theo `reservationCode` | Low | Chỉ chạy sau khi `SV-03` đã sạch liên kết theo `R-09` | `[ ] DUYỆT` / `[ ] TỪ CHỐI` |

---

## 5. XÁC NHẬN DỪNG TẠI CỔNG PHÊ DUYỆT

- **Database `restaurant_test_db`:** Chưa chạy bất kỳ lệnh `INSERT`, `UPDATE`, `DELETE`, `TRUNCATE`, cleanup hay fixture nào trong Phase 2B.
- **Database Production `restaurant_db`:** `STRICT READ-ONLY / ZERO WRITE`.
- **Phase 6:** Chưa chạy — chỉ kích hoạt sau khi chủ dự án phê duyệt các mục trong Ma trận trên và hoàn tất thực thi trên `restaurant_test_db`.

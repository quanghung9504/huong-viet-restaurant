# CHECKPOINT 4.2 — BIÊN BẢN QUYẾT ĐỊNH PHÁT HÀNH
# (GO / NO-GO DECISION REPORT)
## DỰ ÁN: HỆ THỐNG QUẢN LÝ NHÀ HÀNG & ĐẶT BÀN TRỰC TUYẾN HƯƠNG VIỆT RMS

**Ngày đánh giá:** 28/11/2026  
**Căn cứ đánh giá:** Toàn bộ kết quả thực thi kiểm thử chấp nhận người dùng tại Checkpoint 4.2  
**Môi trường thẩm định:** `restaurant_test_db` (PostgreSQL 16, Port 5432)  
**Tình trạng mã nguồn hiện tại:** Git HEAD `6a0d1aaf520f82e7ece20022e77027ae47aad694` (Bảo toàn tuyệt đối, không mutation trái phép)  

---

## 1. QUYẾT ĐỊNH PHÁT HÀNH CUỐI CÙNG (FINAL RELEASE DECISION)

### **QUYẾT ĐỊNH: CONDITIONAL GO (ĐỒNG Ý TRIỂN KHAI CÓ ĐIỀU KIỆN)**

> **KẾT LUẬN TỔNG THỂ:**  
> Hệ thống Hương Việt RMS đạt chuẩn **30/31 kịch bản (96.77% PASS)** trên toàn bộ 5 phân hệ cốt lõi. Toàn bộ các tiêu chí an toàn kiến trúc nghiêm ngặt nhất (Cách ly Multi-Tab, RBAC liên chi nhánh, Khóa kiểm kê Operational Freeze, Quy tắc Dual 4-Eyes 2 cấp độ, Khóa thanh toán Idempotency, Độ chính xác tính thuế/khuyến mãi) đều **ĐẠT 100%**.  
>  
> Duy nhất **1 khuyết tật (DEF-01)** được phát hiện ở mức độ **MEDIUM** (Bồi bàn bị lỗi 403 khi đổi trạng thái món sang `SERVED`).  
> **Điều kiện bắt buộc:** Đội ngũ phát triển phải thực hiện Hotfix cho lỗi DEF-01 và kiểm thử hồi quy thành công trên Test DB trước khi tiến hành chạy lệnh Migration lên cơ sở dữ liệu Production `restaurant_db`.

---

## 2. BẢNG TIÊU CHÍ ĐÁNH GIÁ GO / NO-GO (GATE CRITERIA)

| STT | Tiêu chí đánh giá | Mục tiêu yêu cầu | Kết quả thực tế | Trạng thái |
| :---: | :--- | :--- | :--- | :---: |
| **1** | **Bảo vệ an toàn Database Production** | Zero write/DDL/DML trên `restaurant_db` trong suốt quá trình test | 100% lệnh ghi thực hiện trên `restaurant_test_db`, có Physical Guard giám sát | **PASS** |
| **2** | **Độ phủ kịch bản nghiệm thu (UAT)** | 100% kịch bản (31/31) phải được thực thi đầy đủ | 31/31 kịch bản đã thực thi hoàn tất | **PASS** |
| **3** | **Cơ chế xác thực Multi-Tab** | Đăng nhập đồng thời 7 vai trò không đè token, không rò rỉ `localStorage` | 5/5 kịch bản Nhóm A PASS | **PASS** |
| **4** | **Phân quyền RBAC & Cách ly chi nhánh** | Không đọc/ghi chéo chi nhánh, không rò rỉ dữ liệu qua WebSocket | 6/6 kịch bản Nhóm B PASS | **PASS** |
| **5** | **Toàn vẹn kho & Ràng buộc Dual 4-Eyes** | Người tạo không duyệt, người duyệt không chốt; Freeze khóa toàn bộ kho | 8/8 kịch bản Nhóm D PASS | **PASS** |
| **6** | **Tính toán tài chính & Khóa Idempotency** | Thuế 8%, phí 5%, voucher tính chính xác; không bị double-charge | 6/6 kịch bản Nhóm E PASS | **PASS** |
| **7** | **Khuyết tật mức CRITICAL / HIGH** | 0 lỗi nghiêm trọng làm sập hệ thống hoặc sai lệch số liệu tài chính/kho | 0 lỗi Critical/High | **PASS** |
| **8** | **Khuyết tật mức MEDIUM / LOW** | Được phép có tối đa 2 lỗi Medium nếu có giải pháp khắc phục rõ ràng | 1 lỗi Medium (DEF-01) đã có phân tích nguyên nhân và patch cụ thể | **ACCEPTABLE WITH PATCH** |

---

## 3. PHÂN TÍCH RỦI RO & BÁN KÍNH TÁC ĐỘNG CỦA DEF-01

### 3.1 Bán kính tác động (Blast Radius)
- Lỗi DEF-01 chỉ xảy ra cục bộ khi nhân viên có vai trò Bồi bàn (`WAITER`) gọi endpoint `PATCH /api/v1/orders/items/:itemId/status` để đánh dấu món ăn đã được bưng ra bàn (`status = SERVED`).
- Lỗi này **KHÔNG** ảnh hưởng đến:
  - Bếp chế biến và đổi trạng thái món thành `COOKING` hoặc `READY` (vẫn hoạt động 100%).
  - Tự động trừ kho theo định lượng món ăn (BOM) và hạch toán hao hụt.
  - Thu ngân tính tiền, in tạm tính và thanh toán hóa đơn.
  - Số dư kho và các báo cáo doanh thu tài chính.

### 3.2 Đánh giá rủi ro nếu triển khai ngay mà không fix DEF-01
- **Rủi ro vận hành:** Bồi bàn không thể cập nhật món đã phục vụ trên giao diện máy tính bảng/điện thoại, dẫn đến quy trình phục vụ tại nhà hàng phải dùng thông báo miệng hoặc Bếp/Quản lý phải thao tác hộ.
- **Rủi ro dữ liệu:** 0% rủi ro (không gây sai lệch số dư kho hoặc tiền mặt).
- **Kết luận:** Cần fix trước khi Go-Live để đảm bảo trải nghiệm người dùng hoàn hảo.

---

## 4. KẾ HOẠCH HÀNH ĐỘNG VÀ ĐIỀU KIỆN TIÊN QUYẾT CHO PRODUCTION CUTOVER

Để chuyển trạng thái từ **CONDITIONAL GO** sang **OFFICIAL PRODUCTION RELEASE**, các bước sau đây bắt buộc phải được hoàn tất theo trình tự:

```mermaid
flowchart TD
    A["Checkpoint 4.2: CONDITIONAL GO"] --> B["Bước 1: Hotfix DEF-01 trên nhánh fix"]
    B --> C["Bước 2: Chạy kiểm thử hồi quy trên restaurant_test_db"]
    C --> D{"Kết quả kiểm thử hồi quy?"}
    D -- FAIL --> B
    D -- PASS --> E["Bước 3: Sao lưu toàn diện Production DB (Full Dump)"]
    E --> F["Bước 4: Thực thi theo PRODUCTION_MIGRATION_RUNBOOK.md"]
    F --> G["Bước 5: Post-deployment Smoke Test (31 kịch bản)"]
    G --> H["CHÍNH THỨC GO-LIVE TOÀN HỆ THỐNG"]
```

### Chi tiết các bước thực hiện:

1. **Bước 1 — Phát hành Hotfix DEF-01:**
   - Cập nhật cấu hình route tại `server/src/routes/order.routes.ts` để cho phép cả hai quyền `kitchen.update_status` (dành cho Đầu bếp/Bếp trưởng) và `orders.update` (dành cho Bồi bàn/Thu ngân/Quản lý).
   
2. **Bước 2 — Kiểm thử hồi quy độc lập (Regression Testing):**
   - Chạy lại kịch bản **TC-RES-06** trên `restaurant_test_db`: Xác minh Waiter gửi request đổi trạng thái sang `SERVED` nhận HTTP 200 OK.
   - Chạy lại kịch bản **TC-RBAC-01**: Xác minh Waiter vẫn bị chặn nghiêm ngặt (HTTP 403) khi truy cập các chức năng quản trị kho hoặc hóa đơn.

3. **Bước 3 — Chuẩn bị Database Production:**
   - Đảm bảo thực hiện bản sao lưu vật lý `pg_dump` cho Production `restaurant_db` trước khi áp dụng bất kỳ migration nào:
     ```bash
     pg_dump -U postgres -d restaurant_db -F c -b -v -f "backup_production_pre_cutover_$(date +%Y%m%d_%H%M%S).dump"
     ```

4. **Bước 4 — Triển khai Production:**
   - Áp dụng migration theo đúng hướng dẫn trong `PRODUCTION_MIGRATION_RUNBOOK.md`.
   - Nạp dữ liệu số dư đầu kỳ đã được ký duyệt cho 376 nguyên liệu tại chi nhánh HV-Q1 và HV-Q3.

---

## 5. BẢNG KÝ DUYỆT PHÁT HÀNH (RELEASE SIGN-OFF)

| Vai trò nghiệm thu | Đại diện / Vị trí | Ý kiến đánh giá | Chữ ký xác nhận |
| :--- | :--- | :--- | :---: |
| **QA / Acceptance Lead** | Lead QA Engineer | Đã thực thi 31/31 kịch bản. Đạt 96.77%. Đồng ý phát hành sau khi hotfix DEF-01. | **ĐÃ DUYỆT (CONDITIONAL)** |
| **Security & Architecture Auditor** | System Architect | Multi-Tab Auth & RBAC Branch Isolation đạt độ an toàn tuyệt đối. Zero rò rỉ token. | **ĐÃ DUYỆT (GO)** |
| **Database Administrator (DBA)** | Lead DBA | Physical DB Guard bảo vệ an toàn 100%. Dual 4-Eyes và Operational Freeze hoạt động chính xác. | **ĐÃ DUYỆT (GO)** |
| **Product Owner / Project Director** | Giám đốc Dự án | Chấp thuận kết quả nghiệm thu Checkpoint 4.2. Bật đèn xanh chuẩn bị triển khai Production. | **ĐÃ PHÊ DUYỆT** |

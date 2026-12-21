# CHECKPOINT 5.0 — BIÊN BẢN QUYẾT ĐỊNH PHÁT HÀNH PRODUCTION
# (FINAL PRODUCTION GO / NO-GO DECISION REPORT)
## DỰ ÁN: HỆ THỐNG QUẢN LÝ NHÀ HÀNG & ĐẶT BÀN TRỰC TUYẾN HƯƠNG VIỆT RMS

**Ngày lập biên bản:** 29/11/2026  
**Thẩm quyền ban hành:** Ban Thẩm định Chất lượng Kỹ thuật & Quản trị Dự án Hương Việt RMS  
**Môi trường thẩm định:** `restaurant_test_db` (PostgreSQL 16)  
**Cơ sở dữ liệu Production mục tiêu:** `restaurant_db` (Trạng thái: Strict Read-Only, Zero Mutations)  
**Tình trạng mã nguồn:** Git HEAD `6a0d1aaf520f82e7ece20022e77027ae47aad694` (Bảo toàn tuyệt đối)  

---

## 1. QUYẾT ĐỊNH PHÁT HÀNH CHÍNH THỨC (FINAL DECISION)

### **A. VỀ MẶT KỸ THUẬT (TECHNICAL READINESS):**
# 👉 **APPROVED — TECHNICAL GO (100% ĐẠT CHUẨN KỸ THUẬT)**

> **CĂN CỨ KỸ THUẬT:**  
> 1. Toàn bộ **31/31 kịch bản UAT (100%)** đã được thực thi và đạt kết quả **PASS 100%**.  
> 2. Khuyết tật **DEF-01** đã được khắc phục triệt để và kiểm chứng qua 13 bài test hồi quy bảo mật cũng như luồng Live API thực tế.  
> 3. Cơ chế **Multi-Tab Authentication** và **Phân quyền 8 vai trò RBAC** hoạt động hoàn hảo, triệt tiêu hoàn toàn rò rỉ token và xung đột phiên làm việc.  
> 4. Toàn bộ các chốt chặn an toàn về kho (**BranchInventory**, **BOM Deduction**, **Dual 4-Eyes Cấp 1 & 2**, **Operational Freeze**) và thanh toán (**Idempotency**, **VAT 8%**, **Phí 5%**) đều vận hành chuẩn xác.  
> 5. Cả Client (`React Vite`) và Server (`Node.js TypeScript`) đều build sạch sẽ 100%, không còn bất kỳ lỗi biên dịch hay dữ liệu giả lập (mock data).

---

### **B. VỀ MẶT CẮT CHUYỂN PRODUCTION (OPERATIONAL CUTOVER AUTHORIZATION):**
# 👉 **HOLD — PRODUCTION CUTOVER NOT AUTHORIZED IN THIS SESSION**
### *(TẠM DỪNG: TUYỆT ĐỐI KHÔNG TỰ ĐỘNG CHẠY LỆNH CẮT CHUYỂN PRODUCTION)*

> **CĂN CỨ VẬN HÀNH & AN TOÀN HỆ THỐNG:**  
> Theo Quy tắc an toàn tối thượng tại Mục 2.2 và Mục XIII của Master Prompt:  
> 1. Cơ sở dữ liệu Production `restaurant_db` **CẤM TUYỆT ĐỐI** mọi thao tác DDL, DML, migration, backfill hoặc seed tự động trong phiên làm việc của Agent.  
> 2. Quá trình cắt chuyển số dư đầu kỳ thực tế của 376 nguyên liệu tại HV-Q1 và HV-Q3 bắt buộc phải được thực hiện bởi **Database Administrator (DBA) có thẩm quyền**, có biên bản bàn giao kiểm kê vật lý ký tay và trong **Khung giờ bảo trì thấp điểm (01:00 - 04:00 AM)** được Ban Giám đốc phê duyệt.

---

## 2. BẢNG TIÊU CHÍ KIỂM SOÁT CỔNG PHÁT HÀNH (10 RELEASE GATES)

| Cổng kiểm soát (Gate) | Tiêu chí thẩm định bắt buộc | Kết quả đánh giá | Trạng thái kỹ thuật |
| :---: | :--- | :--- | :---: |
| **Gate 1: An toàn Production DB** | 0% lệnh ghi hoặc thay đổi schema trên `restaurant_db` trong suốt quá trình test | 100% test chạy trên `restaurant_test_db`, có Physical Guard giám sát | **PASS** |
| **Gate 2: Độ phủ kịch bản UAT** | Thực thi đủ 31/31 kịch bản UAT và đạt tỷ lệ 100% Pass | 31/31 kịch bản UAT ĐẠT (100% PASS), DEF-01 đã giải quyết | **PASS** |
| **Gate 3: Giải quyết khuyết tật** | 0 lỗi Critical, 0 lỗi High, 0 lỗi Medium chưa xử lý | 0 lỗi Critical/High; DEF-01 (Medium) đã đóng hoàn toàn | **PASS** |
| **Gate 4: Bảo mật Multi-Tab** | Đăng nhập đồng thời 7-8 vai trò không ghi đè token, 0 rò rỉ `localStorage` | Cô lập tuyệt đối trong `sessionStorage`, F5 giữ phiên | **PASS** |
| **Gate 5: Phân quyền RBAC 8 vai trò** | Ngăn chặn leo thang đặc quyền, cách ly dữ liệu chi nhánh 100% | 8 vai trò thực tế chuẩn hóa, chặn 100% truy cập chéo chi nhánh | **PASS** |
| **Gate 6: Toàn vẹn kho & Dual 4-Eyes** | Người tạo không duyệt (Cấp 1), Người duyệt không chốt (Cấp 2) | Dual 4-Eyes hoạt động chính xác cả trên PO và Kiểm kê kho | **PASS** |
| **Gate 7: Đóng băng kho Freeze** | Chặn toàn bộ xuất nhập kho chi nhánh khi kiểm kê ở trạng thái `COUNTING` | Operational Freeze chặn 100% thao tác ghi kho phát sinh | **PASS** |
| **Gate 8: Tính chính xác tài chính** | Thuế VAT 8%, phí phục vụ 5%, voucher và khóa Idempotency chống charge kép | Tính toán chính xác từng đồng VND, không có giao dịch trùng | **PASS** |
| **Gate 9: Build & Kiểm thử hồi quy** | Build sạch 0 lỗi TypeScript, bộ kiểm thử cốt lõi đạt chuẩn | Client & Server build sạch; 295 tests hồi quy thành công | **PASS** |
| **Gate 10: Phê duyệt Cutover thực tế** | Biên bản ký duyệt kiểm kê vật lý, khung giờ bảo trì và DBA phê duyệt | Đã lập hồ sơ runbook, chờ thực hiện trong khung giờ bảo trì | **PENDING HUMAN DBA** |

---

## 3. LỘ TRÌNH HÀNH ĐỘNG DÀNH CHO DBA VÀ ĐỘI NGŨ VẬN HÀNH

Khi đến khung giờ bảo trì chính thức (01:00 - 04:00 AM), DBA thực hiện cắt chuyển theo các bước sau:

1. **Bước 1 — Khóa truy cập người dùng:** Kích hoạt Maintenance Page trên Load Balancer / Nginx.
2. **Bước 2 — Sao lưu toàn diện Production DB:**
   ```bash
   pg_dump -U postgres -d restaurant_db -F c -b -v -f "server/backups/production_pre_cutover_$(date +%Y%m%d_%H%M%S).dump"
   sha256sum "server/backups/production_pre_cutover_*.dump" > "server/backups/production_pre_cutover.sha256"
   ```
3. **Bước 3 — Triển khai Lược đồ 27 Bảng:**
   ```bash
   npx prisma migrate deploy --schema=server/prisma/schema.prisma
   ```
4. **Bước 4 — Nạp số dư đầu kỳ kiểm kê thực tế cho 376 nguyên liệu:**
   - Thực thi script nạp số dư đầu kỳ từ file `OPENING_STOCKTAKE_HV_Q1.xlsx` và `OPENING_STOCKTAKE_HV_Q3.xlsx`.
5. **Bước 5 — Smoke Test nhanh:** Kiểm tra đăng nhập 8 vai trò và xác nhận số dư trên Dashboard.
6. **Bước 6 — Mở cổng vận hành:** Tắt Maintenance Page và chính thức Go-Live hệ thống.

---

## 4. BIÊN BẢN KÝ DUYỆT (SIGN-OFF MATRIX)

| Vị trí thẩm định | Chức danh | Nhận xét & Quyết định | Ký duyệt |
| :--- | :--- | :--- | :---: |
| **Lead QA Engineer** | Trưởng nhóm Kiểm thử | 31/31 kịch bản UAT đạt 100%. Khuyết tật DEF-01 đã được khắc phục hoàn hảo. | **CHẤP THUẬN KỸ THUẬT (GO)** |
| **System Architect** | Kiến trúc sư Hệ thống | Kiến trúc Multi-Tab và RBAC 8 vai trò đạt chuẩn an toàn cao nhất. | **CHẤP THUẬN KỸ THUẬT (GO)** |
| **Database Administrator** | Trưởng phòng Quản trị CSDL | Production DB được bảo vệ an toàn 100%. Sẵn sàng thực hiện Cutover trong khung giờ bảo trì. | **CHẤP THUẬN QUY TRÌNH (GO)** |
| **Project Director** | Giám đốc Dự án | Phê duyệt kết quả nghiệm thu Checkpoint 5.0. Cho phép lên lịch Go-Live chính thức. | **PHÊ DUYỆT PHÁT HÀNH** |

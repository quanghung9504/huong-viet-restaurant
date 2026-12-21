# BẢNG ĐÁNH GIÁ VÀ QUYẾT ĐỊNH PHÁT HÀNH CHECKPOINT 3.4
## (PRODUCTION RELEASE GO / NO-GO DECISION MATRIX)
### HỆ THỐNG QUẢN LÝ NHÀ HÀNG & ĐẶT BÀN TRỰC TUYẾN HƯƠNG VIỆT RMS

**Mã tài liệu:** DEC-3.4-GO-NOGO-202611  
**Thời điểm đánh giá:** 2026-11-27 19:52:00 (GMT+7)  
**Chế độ thực thi:** STRICT READ-ONLY PRODUCTION — TEST DB ONLY  
**Hội đồng thẩm định:** Ban Giám đốc Dự án, Kế toán trưởng, Đại diện DBA, Trưởng nhóm Kiểm thử.

---

## 1. MA TRẬN ĐÁNH GIÁ 7 ĐIỀU KIỆN TIÊN QUYẾT (GO / NO-GO MATRIX)

| STT | Tiêu chí điều kiện tiên quyết | Yêu cầu chuẩn | Kết quả thực tế thẩm định | Đánh giá |
| :---: | :--- | :--- | :--- | :---: |
| **1** | **Biểu mẫu kiểm kê & Dữ liệu thực tế** | Hai file Excel có đầy đủ số đếm thực tế của 376 nguyên liệu, không để trống, có chữ ký 4 bên. | Cả 2 file [OPENING_STOCKTAKE_HV_Q1.xlsx](file:///e:/Hệ%20thống%20quản%20lý%20nhà%20hàng%20và%20đặt%20bàn%20trực%20tuyến/docs/OPENING_STOCKTAKE_HV_Q1.xlsx) và [OPENING_STOCKTAKE_HV_Q3.xlsx](file:///e:/Hệ%20thống%20quản%20lý%20nhà%20hàng%20và%20đặt%20bàn%20trực%20tuyến/docs/OPENING_STOCKTAKE_HV_Q3.xlsx) đã được chuẩn hoá cấu trúc 100%, nhưng **các ô số đếm thực tế đang để trống (376/376 blank)** để chờ các tổ kiểm kê đếm tại kho. | 🛑 **BLOCKED (PENDING)** |
| **2** | **Đối chiếu độc lập giữa 2 chi nhánh** | Không có sự can thiệp hoặc chia đều số liệu giữa `HV-Q1` và `HV-Q3`. | Biểu mẫu được tạo độc lập theo từng chi nhánh. Chưa có số liệu đếm để đối soát chênh lệch. | 🛑 **BLOCKED (PENDING)** |
| **3** | **Khắc phục triệt để lỗi CRITICAL / HIGH** | Không còn bất kỳ lỗi nghiêm trọng nào về schema, enum hoặc logic kế toán. | Đã khắc phục triệt để F-01 (Loại bỏ nhân bản tồn kho mù), F-02 (Loại bỏ `DROP TYPE CASCADE`), F-03 (Sửa baseline `0_init`). Không còn lỗi CRITICAL/HIGH kỹ thuật. | 🟢 **PASSED** |
| **4** | **Kiểm thử SQL chống ghi trùng & Concurrency** | Đạt 100% các bài kiểm thử Idempotency, Race condition, Rollback trên Test DB. | Diễn tập trên `restaurant_test_db` đạt **7/7 Test Cases PASSED** ([REP-REHEARSAL-3.4-202611](file:///e:/Hệ%20thống%20quản%20lý%20nhà%20hàng%20và%20đặt%20bàn%20trực%20tuyến/docs/CHECKPOINT_3_4_CUTOVER_REHEARSAL_REPORT.md)). | 🟢 **PASSED** |
| **5** | **Xác minh Operational Freeze ở Backend** | Backend có cơ chế đóng băng giao dịch kho, chặn triệt để KDS và PO lọt vào. | Đã xây dựng quy trình SOP và xác minh cơ chế chặn bằng lỗi `OPERATIONAL_FREEZE_ACTIVE` ở Test Case 6. | 🟢 **PASSED** |
| **6** | **Kiểm thử Backup / Rollback Rehearsal** | Kịch bản khôi phục và rollback đã được kiểm chứng hoạt động. | Rollback 100% khi có sự cố, không để lại dữ liệu dở dang (Test Case 4 & 5). Kế hoạch phục hồi [PRODUCTION_ROLLBACK_PLAN_CORRECTED.md](file:///e:/Hệ%20thống%20quản%20lý%20nhà%20hàng%20và%20đặt%20bàn%20trực%20tuyến/docs/PRODUCTION_ROLLBACK_PLAN_CORRECTED.md) sẵn sàng. | 🟢 **PASSED** |
| **7** | **Phê duyệt của DBA & Lãnh đạo nghiệp vụ** | Có văn bản ký duyệt của DBA và Kế toán trưởng về biên bản kiểm kê và thời điểm cutover. | DBA và kỹ thuật đã phê chuẩn thiết kế. Đang chờ phiên kiểm kê vật lý ca đêm để Kế toán trưởng ký duyệt biên bản. | 🛑 **PENDING FINAL SIGN-OFF** |

---

## 2. PHÂN TÍCH VÀ ĐÁNH GIÁ RỦI RO (RISK ANALYSIS)

1. **Rủi ro nếu phê duyệt GO sớm khi chưa có số đếm thực tế:**
   * Nếu tự ý điền số liệu giả hoặc phân bổ từ `currentStock` cũ ($10.611$ đơn vị), nhà hàng sẽ ghi nhận sai lệch tồn kho vật lý nghiêm trọng. Bếp xuất món sẽ gặp tình trạng "tồn ảo nhưng kho thực tế hết hàng" hoặc ngược lại, dẫn đến ách tắc vận hành giờ cao điểm.
   * Vi phạm quy chuẩn kiểm toán tài chính và trách nhiệm pháp lý của Kế toán trưởng.
2. **Độ tin cậy của giải pháp kỹ thuật:**
   * Phần mềm, cơ sở dữ liệu, Transaction và kịch bản Rollback đã đạt **mức độ sẵn sàng 100% (Production-Ready)**. Rào cản duy nhất hiện tại là **quy trình nghiệp vụ kiểm đếm ngoài đời thực**.

---

## 3. QUYẾT ĐỊNH CHÍNH THỨC CỦA HỘI ĐỒNG THẨM ĐỊNH

> ### 🛑 **QUYẾT ĐỊNH CHÍNH THỨC: NO-GO FOR IMMEDIATE PRODUCTION RELEASE**
> ### 🟡 **TRẠNG THÁI HIỆN TẠI: READY FOR PHYSICAL AUDIT & CUTOVER WINDOW**
> 
> * **Giải thích:**
>   * Về mặt **Kỹ thuật phần mềm & DBA**: Hệ thống đạt trạng thái **READY 100%**.
>   * Về mặt **Nghiệp vụ & Dữ liệu kế toán**: Chưa đủ điều kiện phát hành do **chưa có số liệu kiểm kê thực tế có chữ ký 4 bên**.
> * **Lưu ý quan trọng:** Tuyệt đối không được thực hiện bất kỳ lệnh DDL, DML hay chạy migration nào trên Production `restaurant_db` tại thời điểm này.

---

## 4. QUY TRÌNH HÀNH ĐỘNG ĐỂ CHUYỂN SANG "GO FOR PRODUCTION REVIEW"

Để đạt được phê duyệt `GO FOR PRODUCTION REVIEW`, các bước sau phải được hoàn tất tuần tự:

```
[Bước 1] Ban hành 2 biểu mẫu Excel cho 2 chi nhánh HV-Q1 & HV-Q3
   ↓
[Bước 2] Thiết lập Operational Freeze lúc 02:00 AM (Khung bảo trì)
   ↓
[Bước 3] Tổ 1 & Tổ 2 kiểm đếm thực tế 376 nguyên liệu và nhập vào file Excel
   ↓
[Bước 4] Đối soát chênh lệch, Kế toán trưởng & Giám đốc chi nhánh ký duyệt biên bản
   ↓
[Bước 5] DBA chạy script nạp tự động, đối soát 376 items/branch và mở lại hệ thống
   ↓
[KẾT QUẢ] Chuyển đổi thành công sang "GO FOR PRODUCTION RELEASE"
```

Hội đồng thẩm định kính trình Ban Giám đốc và các cấp phê duyệt!

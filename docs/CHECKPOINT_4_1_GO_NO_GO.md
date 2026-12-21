# CHECKPOINT 4.1 — GO / NO-GO DECISION REPORT
## HƯƠNG VIỆT RMS — MANUAL ACCEPTANCE TEST READINESS & PRODUCTION RELEASE GATEKEEPING

**Dự án:** Hệ thống Quản lý Nhà hàng & Đặt bàn Trực tuyến Hương Việt RMS  
**Mục tiêu:** Đánh giá chính thức mức độ sẵn sàng của hệ thống để bước vào giai đoạn Người dùng kiểm thử chấp nhận thủ công (Manual Acceptance Test) và thiết lập chốt chặn an toàn (Gatekeeper) trước khi cho phép Release lên Production.  
**Git Baseline:** `6a0d1aaf520f82e7ece20022e77027ae47aad694` (HEAD, Pristine)  
**Ngày đánh giá:** 28/11/2026  

---

# I. QUYẾT ĐỊNH CHÍNH THỨC (EXECUTIVE VERDICT)

```
╔═══════════════════════════════════════════════════════════════════════════════════════════════════╗
║                                                                                                   ║
║   1. CHẤP THUẬN TIẾN HÀNH KIỂM THỬ THỦ CÔNG:                      [ GO ]                          ║
║      Hệ thống hoàn toàn sẵn sàng trên môi trường Test DB (restaurant_test_db).                     ║
║                                                                                                   ║
║   2. PHÁT HÀNH LÊN MÔI TRƯỜNG PRODUCTION (RELEASE):               [ STRICT NO-GO ]                ║
║      Tuyệt đối CHƯA ĐƯỢC PHÉP Release lên Production cho đến khi Người dùng trực tiếp             ║
║      thực hiện đầy đủ 31 ca kiểm thử thủ công và xác nhận kết quả 100% PASS kèm bằng chứng.       ║
║                                                                                                   ║
╚═══════════════════════════════════════════════════════════════════════════════════════════════════╝
```

---

# II. MA TRẬN ĐÁNH GIÁ ĐIỀU KIỆN SẴN SÀNG (READINESS MATRIX)

Hệ thống được đánh giá độc lập qua 5 trụ cột kỹ thuật và nghiệp vụ:

| Trụ cột đánh giá | Tiêu chí kỹ thuật | Kết quả thực tế | Trạng thái |
| :--- | :--- | :--- | :---: |
| **1. Mã nguồn & Build** | Git HEAD sạch, không có commit rác; Frontend build 0 lỗi; Backend tsc 0 lỗi; Vitest 100% pass | Git HEAD: `6a0d1aaf...`; Frontend build hoàn tất trong 9.11s; Backend tsc sạch; 25/25 test suites (294/294 tests) đạt chuẩn | **PASS (GO)** |
| **2. An toàn Production** | Database Production `restaurant_db` ở trạng thái STRICT READ-ONLY; Không có migration/seed/DML | Đã xác minh `SELECT current_database()` không trỏ nhầm; 27 bảng, 376 danh mục và 720 movements Production nguyên vẹn | **PASS (GO)** |
| **3. Môi trường Test DB** | Database Test `restaurant_test_db` đầy đủ bảng và dữ liệu mẫu | Đã xác minh 34 bảng; 745 tồn kho Q1 và 378 tồn kho Q3; Không có phiên kiểm kê nào đang khóa kho (Freeze = false) | **PASS (GO)** |
| **4. Tài khoản kiểm thử** | Đủ 8 tài khoản mẫu đại diện cho 8 vai trò; Mật khẩu khớp `Admin@123456` | 8/8 tài khoản đã kiểm tra trực tiếp bằng bcrypt; Đăng nhập đúng vai trò và chi nhánh; Đã phân định tài khoản khách hàng | **PASS (GO)** |
| **5. Tài liệu & Kịch bản** | Có hướng dẫn môi trường, danh mục tài khoản, kịch bản test chi tiết từng bước và dữ liệu mẫu | Đã biên soạn đầy đủ 5 tài liệu chuẩn mực trong thư mục `docs/` với 31 kịch bản kiểm thử chi tiết | **PASS (GO)** |

---

# III. CÁC PHÁT HIỆN TRỌNG YẾU & BIỆN PHÁP BẢO VỆ (SAFETY PROTOCOLS)

Trong quá trình chuẩn bị Checkpoint 4.1, 3 phát hiện quan trọng đã được ghi nhận và có giải pháp khắc phục triệt để:

### 1. Phát hiện F-01 (Mức độ: NGHIÊM TRỌNG — An toàn Dữ liệu):
- **Hiện tượng:** File `server/src/lib/prisma.ts` mặc định kết nối vào biến `DATABASE_URL` (trỏ `restaurant_db` - Production) nếu không có cờ kiểm thử.
- **Rủi ro:** Nếu người dùng chỉ gõ `npm run dev` thông thường ở thư mục server, Backend sẽ kết nối vào Production và các thao tác test thủ công sẽ làm sai lệch dữ liệu thật!
- **Biện pháp bắt buộc:** Khởi động Backend bằng lệnh có gắn cờ môi trường kiểm thử:  
  `$env:NODE_ENV="test"; npm run dev`  
  (Xem chi tiết tại [CHECKPOINT_4_1_ENVIRONMENT_READINESS.md](file:///e:/H%E1%BB%87%20th%E1%BB%91ng%20qu%E1%BA%A3n%20l%C3%BD%20nh%C3%A0%20h%C3%A0ng%20v%C3%A0%20%C4%91%E1%BA%B7t%20b%C3%A0n%20tr%E1%BB%B1c%20tuy%E1%BA%BFn/docs/CHECKPOINT_4_1_ENVIRONMENT_READINESS.md)).

### 2. Phát hiện F-02 (Mức độ: CAO — Trải nghiệm Đăng nhập):
- **Hiện tượng:** Tài khoản `khachhang.a@gmail.com` bị ghi đè passwordHash mock `'dummy'` từ đợt chạy test RBAC tự động trước đó. Trong khi đó, nút bấm mẫu trên `LoginPage.tsx` liên kết với `khachhang@gmail.com`.
- **Giải pháp:** Người dùng sử dụng tài khoản `khachhang@gmail.com` với mật khẩu `Admin@123456` (đã xác minh 100% bcrypt pass).

### 3. Phát hiện F-03 (Mức độ: VẬN HÀNH — Quy tắc 4-Mắt & Đóng băng kho):
- **Yêu cầu:** Khi thực hiện các ca kiểm thử về Kho (Nhóm D), hệ thống áp dụng nguyên tắc:
  - Người tạo PO hoặc tạo Stocktake không thể tự phê duyệt (4-Eyes Level 1).
  - Khi Stocktake ở trạng thái `COUNTING`, toàn bộ thao tác nhập/xuất bị đóng băng (Operational Freeze).
  - Người kiểm thử phải đổi tab sang tài khoản Quản lý (`quanly@huongviet.com`) hoặc Super Admin (`admin@huongviet.com`) để hoàn tất luồng nghiệp vụ.

---

# IV. ĐIỀU KIỆN ĐỂ CHUYỂN TỪ MANUAL TESTING SANG PRODUCTION RELEASE (EXIT CRITERIA)

Để hệ thống chuyển từ trạng thái `STRICT NO-GO FOR RELEASE` sang `GO FOR PRODUCTION RELEASE`, phải thỏa mãn đầy đủ các điều kiện sau:

1. [ ] **Thực hiện đủ 31 test cases:** Người kiểm thử đã trực tiếp thao tác qua giao diện web trên 31 kịch bản từ TC-AUTH-01 đến TC-POS-06.
2. [ ] **Kết quả 100% PASS:** Không còn lỗi Blocker hoặc Critical nào tồn tại trên giao diện hoặc luồng dữ liệu.
3. [ ] **Có bằng chứng thực nghiệm:** Chụp ảnh màn hình các bước quan trọng (Sơ đồ bàn, KDS, Phiếu nhập kho, Hóa đơn thanh toán, Báo cáo doanh thu).
4. [ ] **Điền đầy đủ báo cáo nghiệm thu:** Hoàn thành bảng tổng kết kết quả trong file [CHECKPOINT_4_1_MANUAL_TEST_CASES.md](file:///e:/H%E1%BB%87%20th%E1%BB%91ng%20qu%E1%BA%A3n%20l%C3%BD%20nh%C3%A0%20h%C3%A0ng%20v%C3%A0%20%C4%91%E1%BA%B7t%20b%C3%A0n%20tr%E1%BB%B1c%20tuy%E1%BA%BFn/docs/CHECKPOINT_4_1_MANUAL_TEST_CASES.md).
5. [ ] **Ký biên bản nghiệm thu:** Quản lý dự án hoặc người phụ trách nghiệp vụ ký xác nhận chấp thuận release.

---

# V. KẾT LUẬN & HƯỚNG DẪN BẮT ĐẦU

Môi trường kiểm thử và tài liệu đã sẵn sàng 100%. Người kiểm thử có thể bắt đầu phiên kiểm thử thủ công ngay bây giờ theo trình tự:

1. Đọc kỹ hướng dẫn khởi động trong [CHECKPOINT_4_1_ENVIRONMENT_READINESS.md](file:///e:/H%E1%BB%87%20th%E1%BB%91ng%20qu%E1%BA%A3n%20l%C3%BD%20nh%C3%A0%20h%C3%A0ng%20v%C3%A0%20%C4%91%E1%BA%B7t%20b%C3%A0n%20tr%E1%BB%B1c%20tuy%E1%BA%BFn/docs/CHECKPOINT_4_1_ENVIRONMENT_READINESS.md).
2. Tra cứu thông tin tài khoản tại [CHECKPOINT_4_1_ACCOUNT_VERIFICATION.md](file:///e:/H%E1%BB%87%20th%E1%BB%91ng%20qu%E1%BA%A3n%20l%C3%BD%20nh%C3%A0%20h%C3%A0ng%20v%C3%A0%20%C4%91%E1%BA%B7t%20b%C3%A0n%20tr%E1%BB%B1c%20tuy%E1%BA%BFn/docs/CHECKPOINT_4_1_ACCOUNT_VERIFICATION.md).
3. Mở các tab trình duyệt và lần lượt thực hiện theo danh sách kiểm tra tại [CHECKPOINT_4_1_MANUAL_TEST_CASES.md](file:///e:/H%E1%BB%87%20th%E1%BB%91ng%20qu%E1%BA%A3n%20l%C3%BD%20nh%C3%A0%20h%C3%A0ng%20v%C3%A0%20%C4%91%E1%BA%B7t%20b%C3%A0n%20tr%E1%BB%B1c%20tuy%E1%BA%BFn/docs/CHECKPOINT_4_1_MANUAL_TEST_CASES.md).
4. Tra cứu mã bàn, món ăn, voucher và nguyên liệu tại [CHECKPOINT_4_1_TEST_DATA_SETUP.md](file:///e:/H%E1%BB%87%20th%E1%BB%91ng%20qu%E1%BA%A3n%20l%C3%BD%20nh%C3%A0%20h%C3%A0ng%20v%C3%A0%20%C4%91%E1%BA%B7t%20b%C3%A0n%20tr%E1%BB%B1c%20tuy%E1%BA%BFn/docs/CHECKPOINT_4_1_TEST_DATA_SETUP.md).

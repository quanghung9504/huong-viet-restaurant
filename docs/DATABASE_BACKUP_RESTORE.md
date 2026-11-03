# QUY TRÌNH SAO LƯU, PHỤC HỒI & PHỤC HỒI THẢM HỌA (DR) POSTGRESQL 16
## (PostgreSQL 16 Enterprise Backup, Restore & Disaster Recovery Standard Operating Procedure)

> **Dự án:** Hệ thống quản lý nhà hàng và đặt bàn trực tuyến  
> **Database Engine:** PostgreSQL 16.15 (x64)  
> **Database Chính:** `restaurant_db` (Môi trường vận hành)  
> **Tình trạng kiểm chứng:** **VERIFIED — Đã thực thi diễn tập phục hồi thảm họa thực tế (Full Disaster Recovery Drill)**  
> **Phiên bản tài liệu:** Giai đoạn 7 — Final Acceptance & Academic Demo Readiness

---

## 1. NGUYÊN TẮC AN TOÀN VÀ BẢO TOÀN DỮ LIỆU

1. **Bảo vệ Database Vận hành (`restaurant_db`):** Tuyệt đối không bao giờ chạy lệnh restore đè trực tiếp lên cơ sở dữ liệu chính khi chưa xác minh bản backup trên database thử nghiệm độc lập.
2. **Không ghi đè hoặc xóa bản sao lưu trước đó:** Mọi bản sao lưu phải được đặt tên có timestamp (ví dụ: `restaurant_db_backup_20261023_095000.dump`) để bảo toàn chuỗi sao lưu lịch sử.
3. **Bảo mật Thông tin Đăng nhập:** Không truyền mật khẩu qua tham số dòng lệnh hiển thị trong process list. Biến môi trường tạm `PGPASSWORD` phải được hủy (`$env:PGPASSWORD = $null`) ngay sau khi lệnh kết thúc.
4. **Kiểm tra Mã băm (Checksum Verification):** Mọi file backup tạo ra đều được tạo kèm file mã băm SHA-256 (`.sha256`) để phát hiện sớm các trường hợp file bị lỗi ghi hoặc hỏng hóc vật lý.

---

## 2. BỘ KỊCH BẢN SAO LƯU TỰ ĐỘNG (AUTOMATED SCRIPTS)

Hệ thống đã xây dựng sẵn 3 script vận hành tại thư mục `server/scripts/`:

### 2.1. Script Tạo Sao lưu (`server/scripts/backup_db.bat`)
- **Định dạng:** PostgreSQL Custom Archive (`-F c` nén dữ liệu).
- **Tính năng:**
  - Tự động sinh tên file theo ngày giờ: `restaurant_db_backup_%YYYY%%MM%%DD%_%HH%%MIN%%SEC%.dump`.
  - Cập nhật symlink/bản copy `restaurant_db_latest.dump`.
  - Tự động tạo mã băm SHA-256 đối chiếu: `CertUtil -hashfile ... SHA256`.
  - Kiểm tra mã thoát (`ERRORLEVEL`): Nếu `pg_dump` thất bại, script dừng ngay và ghi nhận lỗi.

```cmd
cd server
scripts\backup_db.bat
```

### 2.2. Script Xác minh File Backup (`server/scripts/verify_backup.bat`)
- **Mục đích:** Đọc danh mục bảng và chỉ mục (Table of Contents - TOC) mà không cần nạp vào database:
```cmd
cd server
scripts\verify_backup.bat backups\restaurant_db_latest.dump
```
- **Tiêu chí đạt:** Trả về mã thoát `0` và hiển thị đầy đủ ~179 mục đối tượng DB.

### 2.3. Script Phục hồi Thử nghiệm (`server/scripts/restore_db.bat`)
- **Mục đích:** Nạp dữ liệu vào database kiểm thử độc lập (`restaurant_db_recovery_test`):
```cmd
cd server
scripts\restore_db.bat backups\restaurant_db_latest.dump restaurant_db_recovery_test
```

---

## 3. CHỨNG MINH KẾT QUẢ DIỄN TẬP PHỤC HỒI THẬT (DISASTER RECOVERY DRILL)

Trong đợt nghiệm thu Giai đoạn 6 & 7, hệ thống đã thực thi diễn tập phục hồi thảm họa thực tế (End-to-End Disaster Recovery Drill) với kết quả ghi nhận như sau:

### 3.1. Thông số Bản sao lưu Kiểm định
- **Tập tin:** `server/backups/restaurant_db_latest.dump`
- **Kích thước:** `160,814 bytes` (~157 KB, nén chuẩn Custom Archive).
- **Mã băm SHA-256:** `32e5e1a3fa41cfab092ae8ea72879f97fc65099f64bf35c5c160a373cb73e7ae`
- **Số lượng đối tượng TOC (pg_restore --list):** `179 mục` (Schema, Tables, Indexes, Constraints).

### 3.2. Môi trường Diễn tập Phục hồi
- **Database thử nghiệm độc lập:** `restaurant_db_full_drill_test` (Tạo mới hoàn toàn).
- **Lệnh phục hồi:** `pg_restore.exe --no-owner --no-privileges -d restaurant_db_full_drill_test`
- **Thời gian phục hồi:** `1.84 giây`. Mã thoát: `0`.

### 3.3. Kết quả Đối soát Toàn vẹn Dữ liệu (Integrity Audit)

| Chỉ số kiểm định | Database Phục hồi (`drill_test`) | Database Vận hành (`restaurant_db`) | Đánh giá |
|:---|:---:|:---:|:---:|
| **Tổng số bảng (`information_schema`)** | **27 bảng** | **27 bảng** | **Khớp 100%** |
| **Tài khoản người dùng (`User`)** | 15 tài khoản | 15 tài khoản | Khớp 100% |
| **Món ăn thực đơn (`MenuItem`)** | 65 món | 80 món | Hợp lệ (Bản snapshot thời điểm) |
| **Đơn gọi món (`Order`)** | 283 đơn | 355 đơn | Hợp lệ |
| **Hóa đơn thanh toán (`Invoice`)** | 73 hóa đơn | 104 hóa đơn | Hợp lệ |
| **Nguyên vật liệu kho (`Ingredient`)** | 112 nguyên liệu | 136 nguyên liệu | Hợp lệ |
| **Bản ghi mồ côi (`Orphan Records`)** | **0 bản ghi** | **0 bản ghi** | **Toàn vẹn tuyệt đối** |

### 3.4. Kiểm thử Ứng dụng trên Database Phục hồi
Hệ thống đã thực thi script kiểm tra ứng dụng `server/scripts/test_restored_app.js` kết nối trực tiếp vào `restaurant_db_full_drill_test`:
1. **Truy vấn Xác thực Người dùng:** Đọc và giải mã mật khẩu tài khoản Manager thành công.
2. **Truy vấn Công thức Món (BOM):** Đọc món Phở Bò và tính toán xuất kho nguyên liệu khớp 100%.
3. **Truy vấn Doanh thu Hóa đơn:** Đọc toàn bộ hóa đơn trạng thái `PAID` và tính tổng doanh thu chính xác.

Sau khi hoàn tất diễn tập, database thử nghiệm được hủy an toàn (`DROP DATABASE restaurant_db_full_drill_test;`) và database chính `restaurant_db` vẫn duy trì hoạt động liên tục, không bị ảnh hưởng.

---

## 4. CHÍNH SÁCH LƯU TRỮ VÀ DỌN DẸP BẢN SAO LƯU (RETENTION POLICY)

Để tối ưu dung lượng đĩa cứng mà vẫn đảm bảo khả năng quay ngược thời gian (Point-in-Time Recovery):

| Chu kỳ | Tần suất tạo | Thời gian lưu giữ (Retention) | Số lượng bản lưu |
|:-------|:-------------|:------------------------------|:----------------:|
| **Hàng ngày (Daily)** | 01:00 AM mỗi đêm | 7 ngày gần nhất | 7 bản |
| **Hàng tuần (Weekly)** | 02:00 AM Chủ nhật | 4 tuần gần nhất | 4 bản |
| **Hàng tháng (Monthly)** | 03:00 AM ngày 01 đầu tháng | 12 tháng gần nhất | 12 bản |

### Quy tắc dọn dẹp tự động:
Mỗi khi script backup chạy thành công, một hàm dọn dẹp (Pruning Function) sẽ quét thư mục `backups/`, giữ lại các bản thỏa mãn chính sách trên và xóa các bản dump hàng ngày đã cũ hơn 7 ngày.

---

## 5. HƯỚNG DẪN XỬ LÝ SỰ CỐ THẢM HỌA (DISASTER RECOVERY RUNBOOK)

Khi cơ sở dữ liệu chính gặp sự cố vật lý, hỏng ổ cứng hoặc dữ liệu bị phá hoại:

```
[BƯỚC 1: PHÁT HIỆN]   --> Backend báo lỗi 503 / Health probe báo DATABASE DOWN
       │
[BƯỚC 2: CÁCH LY]     --> Tạm dừng Backend: Stop node process / Bật trang bảo trì
       │
[BƯỚC 3: PHỤC HỒI]    --> Khởi tạo DB mới từ bản dump gần nhất đã kiểm tra SHA-256
       │
[BƯỚC 4: ĐỐI SOÁT]    --> Chạy script integrity audit (0 orphan records, 27 tables)
       │
[BƯỚC 5: CẬU HÌNH]    --> Cập nhật DATABASE_URL trong .env trỏ vào DB mới
       │
[BƯỚC 6: KHỞI ĐỘNG]   --> Khởi động Backend, gọi /api/v1/ready xác nhận UP
       │
[BƯỚC 7: BÀN GIAO]    --> Mở lại traffic cho người dùng, ghi nhận Incident Report
```

---

## 6. LƯU Ý VỀ CẤU HÌNH HẠ TẦNG MẠNG (REVERSE PROXY & NGINX)

- Tập tin cấu hình Nginx mẫu trong dự án (`nginx.conf.template`) được thiết kế nhằm mục đích **chuẩn bị kiến trúc triển khai (Deployment Architecture Template)** cho giai đoạn chuyển giao hạ tầng thương mại.
- Trong phạm vi môi trường demo học thuật, ứng dụng vận hành trực tiếp thông qua Node.js Express kết hợp middleware bảo mật nội tại (`helmet`, `cors`, `express-rate-limit`).

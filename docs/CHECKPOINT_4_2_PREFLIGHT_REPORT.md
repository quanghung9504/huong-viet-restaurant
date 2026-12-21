# CHECKPOINT 4.2 — PREFLIGHT REPORT
## HƯƠNG VIỆT RESTAURANT MANAGEMENT SYSTEM (RMS)
### ENVIRONMENT PREFLIGHT & RUNTIME VERIFICATION

- **Dự án:** Hệ thống Quản lý Nhà hàng & Đặt bàn Trực tuyến Hương Việt RMS
- **Base Git HEAD:** `6a0d1aaf520f82e7ece20022e77027ae47aad694`
- **Môi trường:** Acceptance Test Environment (`NODE_ENV=test`)
- **Cơ sở dữ liệu vật lý:** `restaurant_test_db` (PostgreSQL 5432)
- **Thời gian thực hiện:** 2026-11-28 19:16:35 ICT
- **Trạng thái Preflight:** **PASS — SẴN SÀNG THỰC THI CHUỖI KỊCH BẢN KIỂM THỬ**

---

### 1. XÁC MINH CƠ SỞ DỮ LIỆU VẬT LÝ VÀ AN TOÀN TUYỆT ĐỐI

| Tiêu chí | Kết quả kiểm tra | Trạng thái |
| :--- | :--- | :---: |
| **Physical Database Name** | `SELECT current_database()` trả về `restaurant_test_db` | **PASS** |
| **Startup Safety Guard** | Khởi chạy qua `npm run dev:test` kích hoạt `PHYSICAL_DB_GUARD` | **PASS** |
| **Production Isolation** | `restaurant_db` hoàn toàn không bị kết nối hay ghi dữ liệu | **PASS** |
| **Environment Variable** | `NODE_ENV=test`, `DATABASE_URL` trỏ vào `restaurant_test_db` | **PASS** |

Trích xuất nhật ký khởi động máy chủ Backend:
```text
🛡️ [TEST_LAUNCHER]: Khởi chạy Backend ở chế độ kiểm thử an toàn (NODE_ENV=test).
warn: ⚠️ CẢNH BÁO MÔI TRƯỜNG DEV/TEST: Đang sử dụng JWT_SECRET mặc định. Phải thay đổi secret trước khi đưa lên Staging/Production.
info: 🛡️ [PHYSICAL_DB_GUARD]: Đã xác minh database vật lý PostgreSQL: "restaurant_test_db" (Test DB an toàn).
info: ✅ Kết nối PostgreSQL cơ sở dữ liệu thành công (postgresql://postgres:****@localhost:5432/restaurant_test_db?schema=public).
info: 🚀 Server Nhà Hàng Hương Việt đang chạy tại http://localhost:5000
info: 📡 Realtime Socket.IO sẵn sàng đón nhận kết nối
info: ✨ API Health check: http://localhost:5000/api/v1/health
```

---

### 2. TRẠNG THÁI TIẾN TRÌNH VÀ CỔNG MẠNG (PORTS & SERVICES)

| Dịch vụ | URL / Cổng | Tiến trình / State | Phản hồi kiểm tra | Trạng thái |
| :--- | :--- | :--- | :--- | :---: |
| **PostgreSQL Database** | `localhost:5432` | Listening (PID 6880) | 34 bảng sẵn sàng, schema hợp lệ | **PASS** |
| **Backend REST & Socket.IO** | `http://localhost:5000` | Listening | `{"status":"UP","database":"CONNECTED","environment":"test"}` | **PASS** |
| **Frontend Vite Client** | `http://localhost:5173` | Listening | VITE v5.4.21 ready in 734ms | **PASS** |

---

### 3. SẴN SÀNG TÀI KHOẢN VÀ DỮ LIỆU KIỂM THỬ

1. **Danh sách tài khoản kiểm thử chính thức (Mật khẩu đồng bộ: `Admin@123456`):**
   - `admin@huongviet.com` — Super Admin (Global scope)
   - `quanly@huongviet.com` — Manager (HV-Q1 `branch-001`)
   - `letan@huongviet.com` — Receptionist (HV-Q1 `branch-001`)
   - `phucvu@huongviet.com` — Waiter (HV-Q1 `branch-001`)
   - `bep@huongviet.com` — Kitchen Chef (HV-Q1 `branch-001`)
   - `thungan@huongviet.com` — Cashier (HV-Q1 `branch-001`)
   - `kho@huongviet.com` — Inventory Manager (HV-Q1 `branch-001`)
   - `khachhang@gmail.com` — Customer (Public/Customer scope)

2. **Dữ liệu danh mục và tồn kho chi nhánh:**
   - Chi nhánh kích hoạt: HV-Q1 (`branch-001`) và HV-Q3 (`branch-002`).
   - Bàn kiểm thử: `B04` (HV-Q1, khu vực Tầng 1).
   - Danh mục món: Bún chả Hương Việt (`DISH-001`), Phở bò đặc biệt (`DISH-002`), Trà sen Tây Hồ (`DISH-003`).
   - Tồn kho nguyên liệu & Công thức BOM: Đã nạp và liên kết trên `BranchInventory` và `RecipeItem`.
   - Trạng thái kiểm kê: Không có phiên `COUNTING` đang mở (Freeze = false).

---

### 4. KẾT LUẬN PREFLIGHT

Hạ tầng và môi trường kiểm thử đáp ứng 100% các điều kiện an toàn, sẵn sàng bước vào thực thi toàn diện 31 kịch bản kiểm thử:
- **Group A (TC-AUTH-01 → TC-AUTH-05):** Multi-Tab Authentication
- **Group B (TC-RBAC-01 → TC-RBAC-06):** RBAC & Branch Isolation
- **Group C (TC-RES-01 → TC-RES-06):** Reservation, Reception, Waiter & Kitchen KDS
- **Group D (TC-INV-01 → TC-INV-08):** Inventory, PO, Receiving & BOM
- **Group E (TC-POS-01 → TC-POS-06):** Cashier, POS, Payment, Invoice & Reports

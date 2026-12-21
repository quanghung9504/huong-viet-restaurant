# CHECKPOINT 4.1 — ENVIRONMENT READINESS REPORT
## HƯƠNG VIỆT RMS — ACCEPTANCE TESTING INFRASTRUCTURE & SAFETY PROTOCOL

**Dự án:** Hệ thống Quản lý Nhà hàng & Đặt bàn Trực tuyến Hương Việt RMS  
**Mục tiêu:** Chuẩn bị môi trường độc lập, cô lập tuyệt đối Production, sẵn sàng cho người dùng trực tiếp kiểm thử chấp nhận thủ công (Manual Acceptance Test) trên trình duyệt.  
**Git Baseline:** `6a0d1aaf520f82e7ece20022e77027ae47aad694` (HEAD, Pristine)  
**Ngày lập:** 28/11/2026  
**Trạng thái môi trường:** SẴN SÀNG CHO MANUAL TEST TRÊN TEST DB  

---

## 1. TỔNG QUAN KIẾN TRÚC MÔI TRƯỜNG KIỂM THỬ

Hệ thống Hương Việt RMS bao gồm 2 thành phần chính kết nối với cơ sở dữ liệu PostgreSQL cục bộ:

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                       MULTI-TAB BROWSER CLIENT (Vite)                       │
│                         http://localhost:5173                               │
│                                                                             │
│  Tab 1: Manager      Tab 2: Cashier     Tab 3: Kitchen     Tab 4: Waiter    │
│  [SessionStorage]    [SessionStorage]   [SessionStorage]   [SessionStorage] │
└───────────────────────┬─────────────────┬──────────────────┬────────────────┘
                        │                 │                  │
                HTTP / REST (Bearer JWT)  │ Socket.IO Events │
                        ▼                 ▼                  ▼
┌─────────────────────────────────────────────────────────────────────────────┐
│                          BACKEND API SERVER (Express)                       │
│                         http://localhost:5000                               │
│                                                                             │
│  - Multi-Tab Auth & Token Verification                                      │
│  - RBAC & Branch Context Middleware (req.user, req.branchId)                │
│  - Socket.IO Rooms (branch:branch-001, branch:branch-002, kds:branch-001)   │
│  - Prisma ORM Client (Connected via lib/prisma.ts)                          │
└──────────────────────────────────────┬──────────────────────────────────────┘
                                       │
                      ISOLATION GATEWAY (NODE_ENV=test)
                                       ▼
┌──────────────────────────────────────┴──────────────────────────────────────┐
│                               POSTGRESQL                                    │
│                         localhost:5432 (Postgres)                           │
│                                                                             │
│  [DATABASE: restaurant_test_db] ◄── KIỂM THỬ GHI/ĐỌC TẠI ĐÂY                │
│  - 34 bảng (BranchInventory, StocktakeSession, PurchaseOrder, etc.)         │
│  - 8 tài khoản mẫu đã kích hoạt và xác minh bcrypt                          │
│  - 376 nguyên liệu danh mục chuẩn & tồn kho chi nhánh                       │
│                                                                             │
│  [DATABASE: restaurant_db]      ◄── STRICT READ-ONLY / ZERO ACCESS          │
│  - Cơ sở dữ liệu Production                                                 │
│  - 27 bảng gốc, 720 movements, nguyên vẹn 100%                              │
└─────────────────────────────────────────────────────────────────────────────┘
```

---

## 2. NGUYÊN TẮC CÔ LẬP VÀ BẢO VỆ PRODUCTION

> [!CAUTION]
> **CẢNH BÁO AN TOÀN TUYỆT ĐỐI — PHÁT HIỆN F-01:**  
> File `server/src/lib/prisma.ts` mặc định kết nối vào biến môi trường `DATABASE_URL` (trỏ vào `restaurant_db` - Production) nếu không có cờ kiểm thử.  
> Khi khởi động Backend server cho đợt kiểm thử thủ công này, **BẮT BUỘC** phải đặt `NODE_ENV=test` hoặc ghi đè `DATABASE_URL` bằng `DATABASE_URL_TEST` để đảm bảo 100% request từ giao diện ghi vào `restaurant_test_db`.  
> Tuyệt đối không khởi động server bằng lệnh `npm run dev` thông thường khi chưa nạp biến môi trường chỉ định Test DB!

### Bảng so sánh 2 Database trên máy chủ:

| Thuộc tính | Production Database (`restaurant_db`) | Test Database (`restaurant_test_db`) |
| :--- | :--- | :--- |
| **Mục đích** | Cơ sở dữ liệu thực tế của hệ thống | Cơ sở dữ liệu diễn tập và kiểm thử chấp nhận |
| **Cổng kết nối** | `localhost:5432` | `localhost:5432` |
| **Chế độ kiểm thử** | **STRICT READ-ONLY** | **FULL READ / WRITE ISOLATED** |
| **Số lượng bảng** | 27 bảng | 34 bảng (bao gồm các bảng BranchInventory mới) |
| **Số lượng nguyên liệu** | 376 danh mục | 376 danh mục đã đồng bộ mã chuẩn |
| **Tồn kho chi nhánh** | Không có bảng `BranchInventory` | Đã nạp 745 bản ghi HV-Q1 và 378 bản ghi HV-Q3 |
| **Lịch sử Movements** | 720 bản ghi gốc | Bản ghi kiểm thử phục vụ diễn tập |
| **Kết quả `current_database()`**| `restaurant_db` | `restaurant_test_db` |

---

## 3. CẤU HÌNH CỔNG VÀ DỊCH VỤ

Trước khi khởi động, kiểm tra các cổng mạng phục vụ kiểm thử:

1. **Port 5432 (PostgreSQL):**
   - Đảm bảo PostgreSQL service đang chạy.
   - Database `restaurant_test_db` đã tồn tại và sẵn sàng.
2. **Port 5000 (Backend API Server):**
   - Host: `http://localhost:5000`
   - Healthcheck: `GET http://localhost:5000/api/health`
3. **Port 5173 (Frontend Client):**
   - Host: `http://localhost:5173`
   - Giao diện đăng nhập: `http://localhost:5173/login`

---

## 4. HƯỚNG DẪN KHỞI ĐỘNG HỆ THỐNG AN TOÀN (RUNBOOK)

Để đảm bảo an toàn tuyệt đối không ghi nhầm vào Production, thực hiện đúng các bước sau:

### Bước 1: Khởi động Backend API Server (PowerShell)

Mở một cửa sổ PowerShell mới tại thư mục gốc của dự án (`E:\Hệ thống quản lý nhà hàng và đặt bàn trực tuyến`):

```powershell
# Chuyển vào thư mục server
cd "e:\Hệ thống quản lý nhà hàng và đặt bàn trực tuyến\server"

# Thiết lập biến môi trường chỉ định Test Database (BẮT BUỘC)
$env:NODE_ENV="test"

# Khởi động Backend server
npm run dev
```

> [!NOTE]
> Khi khởi động thành công, console backend sẽ ghi nhận kết nối ORM đến `restaurant_test_db`.  
> Có thể kiểm tra bằng lệnh curl/PowerShell:  
> `Invoke-RestMethod -Uri "http://localhost:5000/api/health"`

### Bước 2: Khởi động Frontend Client (PowerShell)

Mở một cửa sổ PowerShell thứ hai tại thư mục gốc:

```powershell
# Chuyển vào thư mục client
cd "e:\Hệ thống quản lý nhà hàng và đặt bàn trực tuyến\client"

# Khởi động Vite dev server
npm run dev
```

> [!TIP]
> Frontend sẽ lắng nghe tại `http://localhost:5173/`.  
> Client tự động chuyển tiếp các request API `/api/*` về `http://localhost:5000` thông qua Vite proxy.

---

## 5. THIẾT LẬP TRÌNH DUYỆT ĐỂ TEST MULTI-TAB

Để kiểm thử tính năng cách ly phiên làm việc giữa các vai trò (Multi-Tab Auth Isolation):

1. **Khuyến nghị sử dụng Google Chrome hoặc Microsoft Edge:**
   - Phiên đăng nhập trong Hương Việt RMS được lưu trữ độc lập tại `sessionStorage` của từng tab kết hợp định danh phiên, không bị đè chéo giữa các tab trong cùng một cửa sổ trình duyệt.
2. **Thiết lập các Tab kiểm thử:**
   - **Tab 1:** Quản lý Chi nhánh (`quanly@huongviet.com`) tại `http://localhost:5173/manager`
   - **Tab 2:** Thu ngân (`thungan@huongviet.com`) tại `http://localhost:5173/cashier`
   - **Tab 3:** Bếp trưởng KDS (`bep@huongviet.com`) tại `http://localhost:5173/kitchen`
   - **Tab 4:** Phục vụ bàn (`phucvu@huongviet.com`) tại `http://localhost:5173/waiter`
   - **Tab 5:** Thủ kho (`kho@huongviet.com`) tại `http://localhost:5173/inventory`
   - **Tab 6:** Khách hàng (`khachhang@gmail.com`) tại `http://localhost:5173/booking`
3. **Cách ly hoàn toàn:**
   - Người kiểm thử có thể thực hiện thao tác trên Tab Khách đặt bàn -> Tab Lễ tân nhận bàn -> Tab Bồi bàn gọi món -> Tab Bếp chế biến -> Tab Bồi bàn phục vụ -> Tab Thu ngân thanh toán -> Tab Thủ kho kiểm kho **đồng thời** mà không phải đăng xuất đăng nhập lại.

---

## 6. KẾT LUẬN SẴN SÀNG HẠ TẦNG

- Hạ tầng Backend và Frontend đã được biên dịch thành công 0 lỗi.
- Database kiểm thử `restaurant_test_db` đã được chuẩn bị đầy đủ 34 bảng và dữ liệu danh mục.
- Toàn bộ kết nối kiểm thử đều được cách ly hoàn toàn khỏi Production `restaurant_db`.
- Môi trường đạt điều kiện **READY FOR MANUAL ACCEPTANCE TESTING**.

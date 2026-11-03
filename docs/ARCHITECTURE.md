# KIẾN TRÚC TỔNG THỂ HỆ THỐNG
## (Comprehensive System Architecture & Technical Design)

> **Dự án:** Hệ thống quản lý nhà hàng và đặt bàn trực tuyến  
> **Kiến trúc:** Monorepo (Node.js Express TypeScript + React Vite TypeScript + PostgreSQL 16 + Prisma ORM)  
> **Mô hình kiến trúc:** Modular Monolith kết hợp Event-Driven WebSocket Realtime  
> **Phiên bản tài liệu:** Giai đoạn 7 — Final Acceptance & Academic Demo Readiness

---

## 1. TỔNG QUAN KIẾN TRÚC HỆ THỐNG (SYSTEM OVERVIEW)

Hệ thống được thiết kế theo mô hình **Modular Monolith** phân tầng rõ rệt, kết hợp giao tiếp thời gian thực hai chiều thông qua WebSocket (Socket.IO). Thiết kế này tối ưu hóa sự cân bằng giữa tính toàn vẹn dữ liệu ACID của cơ sở dữ liệu quan hệ, độ trễ thấp trong vận hành nhà hàng F&B, và tính dễ triển khai, dễ bảo trì cho một đồ án công nghệ phần mềm hoàn thiện.

```
+-----------------------------------------------------------------------------------+
|                                 CLIENT TIER (React 18 + Vite)                     |
|                                                                                   |
|  [Khách hàng]        [Lễ tân / Phục vụ]      [Bếp KDS]       [Thu ngân POS / Kho] |
|  - Đặt bàn online    - Sơ đồ bàn 2D          - Màn hình KDS  - POS tính bill      |
|  - Tra cứu mã đặt    - Check-in khách        - Đếm giờ nấu   - In hóa đơn         |
|  - QR gọi món        - Trạm bồi bàn          - Báo hết món   - Quản lý tồn kho    |
|                                                                                   |
|  [Quản lý Chi nhánh]                         [Super Admin Toàn Hệ Thống]          |
|  - Dashboard Doanh thu & KPIs                - Quản lý chuỗi chi nhánh            |
|  - AI Dự báo chuỗi thời gian Holt-Winters    - Phân quyền RBAC toàn cục           |
+------------------------------------------+----------------------------------------+
                                           | HTTPS / REST API & WSS / WebSocket (Socket.IO)
+------------------------------------------v----------------------------------------+
|                               SERVER TIER (Node.js + Express + TypeScript)        |
|                                                                                   |
|  [PIPELINE XỬ LÝ REQUEST & BẢO MẬT]                                               |
|  ├── Correlation ID Tracking (`req.correlationId`)                                |
|  ├── Security Headers (`Helmet`, HSTS, X-Content-Type-Options)                    |
|  ├── Strict Origin CORS Whitelist (`localhost:5173`, production domains)          |
|  ├── Route-specific Rate Limiters (Auth: 10 req/15m, Booking: 30 req/h, General)   |
|  ├── JWT Authentication & Account Lockout Defense (Khóa sau 5 lần sai)            |
|  └── Role-Based Access Control (RBAC 8 vai trò) & Branch Multi-tenancy Scoping     |
|                                                                                   |
|  [CÁC MODULE NGHIỆP VỤ ĐỘC LẬP (MODULAR MONOLITH)]                                 |
|  ├── Auth & Users          ├── Branches & Tables     ├── Reservations & Conflict  |
|  ├── Menu, Items & BOM     ├── Orders & Sessions     ├── Kitchen KDS Realtime     |
|  ├── Invoices & Payments   ├── Webhook & Reconcile   ├── Inventory & Stock Ledger |
|  ├── Shifts & Scheduling   ├── Promotions & Voucher  ├── AI Holt-Winters Forecast |
|  └── Audit Log Auditing    ├── System Reports        └── Resilient Mock Fallback  |
+------------------------------------------+----------------------------------------+
                                           | Prisma ORM (Type-Safe Client + Interactive Tx)
+------------------------------------------v----------------------------------------+
|                                DATA TIER (PostgreSQL 16.15)                       |
|                                                                                   |
|  - 27 Bảng Dữ liệu Chuẩn hóa (3NF) & Ràng buộc Khóa Ngoại (Foreign Keys)          |
|  - Khóa dòng đồng thời (`SELECT ... FOR UPDATE`) chống Race Conditions            |
|  - Ràng buộc duy nhất (`UNIQUE` Constraints) & Chỉ mục đánh dấu (`INDEXES`)       |
|  - Bảng Migration chuẩn hoá `_prisma_migrations` (Baseline Migration `0_init`)    |
+-----------------------------------------------------------------------------------+
```

---

## 2. KIẾN TRÚC BẢO MẬT & PHÂN QUYỀN (RBAC & MULTI-TENANCY)

### 2.1. Ma trận Phân quyền 8 Vai trò (RBAC Matrix)

Hệ thống triển khai phân quyền theo nguyên tắc đặc quyền tối thiểu (Principle of Least Privilege), kiểm tra quyền hạt nhân dạng `resource.action`:

| Vai trò (Role) | Trang điều hướng chính | Quyền hạn tiêu biểu (Key Permissions) |
|:---------------|:-----------------------|:--------------------------------------|
| **SUPER_ADMIN** | `/super-admin` | Quản trị toàn chuỗi, tạo chi nhánh, quản lý toàn bộ nhân viên, xem toàn bộ audit log |
| **MANAGER** | `/admin` | Quản lý chi nhánh, duyệt hủy hóa đơn, hoàn tiền, quản lý thực đơn & BOM, xem dự báo AI |
| **RECEPTIONIST** | `/reception` | Quản lý đặt bàn, sơ đồ bàn 2D, check-in, đổi bàn, điều phối khách chờ |
| **WAITER** | `/waiter` | Mở phiên bàn, ghi món, gửi bếp, theo dõi món nấu xong, giao món cho khách |
| **CHEF** | `/kitchen` | Nhận món realtime trên KDS, đổi trạng thái nấu (`COOKING` -> `READY`), báo hết món |
| **CASHIER** | `/cashier` | Xem tạm tính, áp dụng mã voucher, thu tiền đa phương thức, in bill, đóng phiên bàn |
| **INVENTORY_MANAGER** | `/inventory` | Nhập/xuất nguyên liệu, kiểm kê kho, theo dõi thẻ kho biến động, cảnh báo tồn tối thiểu |
| **CUSTOMER** | `/customer` | Xem menu, đặt bàn online, tra cứu mã đặt, quét QR gọi món tại bàn, xem lịch sử cá nhân |

### 2.2. Kiểm soát Đa Chi Nhánh (Multi-tenant Branch Scoping)
- Ngoại trừ `SUPER_ADMIN` có phạm vi toàn hệ thống (`branchId: null`), toàn bộ nhân viên của chi nhánh nào chỉ có thể đọc và ghi dữ liệu bàn, đơn hàng, hóa đơn và kho bãi của chi nhánh đó.
- Ngăn chặn triệt để tấn công vượt quyền IDOR (Insecure Direct Object References) giữa các chi nhánh.

---

## 3. THIẾT KẾ GIAO DỊCH & TÍNH TOÀN VẸN NGHIỆP VỤ (TRANSACTION BOUNDARIES)

### 3.1. Thuật toán Chống Đặt trùng Bàn (Double-Booking Prevention)
```mermaid
sequenceDiagram
    autonumber
    actor C as Khách hàng
    participant API as Reservation Controller
    participant Svc as Reservation Service
    participant DB as PostgreSQL (Prisma Tx)

    C->>API: POST /api/v1/reservations (Time, Guests, Branch)
    API->>Svc: createReservation()
    Svc->>DB: BEGIN Interactive Transaction
    Note over Svc,DB: Khóa kiểm tra khung giờ: [Start - 15m] đến [Start + Duration + 15m]
    Svc->>DB: SELECT * FROM Table WHERE capacity >= guests AND active
    Svc->>DB: SELECT * FROM Reservation WHERE overlap AND status = CONFIRMED
    alt Bàn đã bị đặt hoặc đang có khách
        Svc-->>API: 409 Conflict: "Bàn ăn đã được đặt trước hoặc đang có khách"
        API-->>C: Trả về thông báo lỗi đặt bàn
    else Bàn trống hợp lệ
        Svc->>DB: INSERT INTO Reservation (Status: CONFIRMED)
        DB-->>Svc: Commit Transaction
        Svc-->>API: 201 Created (Mã đặt bàn RES-XXXX)
        API-->>C: Đặt bàn thành công
    end
```

### 3.2. Luồng Thanh toán POS & Tự động Trừ Kho theo Định lượng (BOM Deduction)
```mermaid
sequenceDiagram
    autonumber
    actor Cashier as Thu ngân
    participant Svc as Invoice Service
    participant DB as PostgreSQL (Prisma Tx)
    participant KDS as Bếp & Kho

    Cashier->>Svc: POST /api/v1/invoices/pay (SessionId, CashReceived, Voucher)
    Svc->>DB: BEGIN Interactive Transaction
    Svc->>DB: Khóa phiên phục vụ ServiceSession
    Svc->>DB: Tính toán tổng tiền: Món + 8% VAT + 5% Phí - Voucher - Cọc
    Svc->>DB: INSERT INTO Invoice (status: PAID), INSERT INTO Payment (status: SUCCESS)
    Svc->>DB: UPDATE ServiceSession (status: CLOSED), UPDATE Table (status: CLEANING)
    Note over Svc,DB: Đọc công thức món (RecipeItem) của từng OrderItem đã phục vụ
    loop Từng nguyên liệu trong công thức
        Svc->>DB: UPDATE Ingredient SET currentStock = currentStock - requiredQty
        Svc->>DB: INSERT INTO InventoryMovement (AUTO_EXPORT_SALE)
    end
    DB-->>Svc: Commit Transaction
    Svc-->>Cashier: 200 OK (Hóa đơn hoàn tất & In bill)
```

### 3.3. Khóa Dòng Chống Hoàn tiền Trùng (Double-Refund Row Lock)
Khi nhận yêu cầu hoàn tiền (`POST /api/v1/invoices/:id/refund`):
1. Hệ thống thực thi truy vấn trực tiếp:
   ```sql
   SELECT id, status, "finalAmount" FROM "Invoice" WHERE id = $1 FOR UPDATE;
   ```
2. Nếu trạng thái là `PAID`: Hệ thống chuyển sang `REFUNDED`, đồng thời cập nhật toàn bộ bản ghi `Payment` liên quan thành `REFUNDED`.
3. Nếu trạng thái đã là `REFUNDED`: Hệ thống ném ngoại lệ `BadRequestError("Hóa đơn này đã được hoàn tiền trước đó")` và Rollback ngay lập tức.

---

## 4. KIẾN TRÚC CỔNG THANH TOÁN, WEBHOOK & ĐỐI SOÁT (PAYMENT SECURITY)

### 4.1. Webhook Signature Verification (Timing-Safe HMAC-SHA512)
Để phòng thủ trước tấn công Timing Attack phân tích thời gian phản hồi:
```typescript
const isMatch = crypto.timingSafeEqual(
  Buffer.from(signature, 'utf-8'),
  Buffer.from(computedHash, 'utf-8')
);
```

### 4.2. Quy tắc So khớp Số tiền (Strict Amount Matching)
- Loại bỏ hoàn toàn sai số làm tròn số thực (Floating-Point Precision Issues).
- Kiểm tra số tiền nguyên VND:
  ```typescript
  if (verification.amount <= 0 || isNaN(verification.amount)) {
    return { success: false, code: '04', message: 'Số tiền thanh toán không hợp lệ' };
  }
  if (receivedVND !== expectedVND) {
    return { success: false, code: '04', message: 'Số tiền không khớp hóa đơn' };
  }
  ```

### 4.3. Quy trình Đối soát Giao dịch 4 Tầng (Active Reconciliation Flow)
```
[Client Request: GET /api/v1/invoices/reconcile/:code]
        │
        ├──> [TẦNG 1: XÁC THỰC JWT]
        │    Token hợp lệ? ──(No)──> HTTP 401 Unauthorized
        │    (Yes)
        ├──> [TẦNG 2: PHÂN QUYỀN RBAC]
        │    Có quyền `payments.read`? ──(No)──> HTTP 403 Forbidden
        │    (Yes)
        ├──> [TẦNG 3: CÁCH LY CHI NHÁNH]
        │    Giao dịch thuộc chi nhánh user? ──(No)──> HTTP 403 Forbidden
        │    (Yes)
        └──> [TẦNG 4: TRUY VẤN CỔNG ĐỐI TÁC (GATEWAY ACTIVE QUERY)]
             Gọi API Cổng thanh toán (VNPay / MoMo) xác nhận trạng thái thực tế
             Đồng bộ trạng thái hóa đơn & Ghi nhật ký ReconcileLog
```

---

## 5. MÔ HÌNH TRÍ TUỆ NHÂN TẠO DỰ BÁO DOANH THU (AI FORECASTING ENGINE)

Hệ thống triển khai thuật toán **Holt-Winters (Triple Exponential Smoothing)**:
- **Chu kỳ mùa vụ ($L$):** 7 ngày (phản ánh đặc trưng lượng khách F&B tăng mạnh vào thứ Bảy và Chủ Nhật).
- **Thành phần cấp độ ($\alpha$):** Hệ số san bằng mức cơ bản.
- **Thành phần xu hướng ($\beta$):** Hệ số xu hướng tăng/giảm kinh doanh.
- **Thành phần mùa vụ ($\gamma$):** Hệ số điều chỉnh theo ngày trong tuần.
- **Đánh giá độ chính xác:**
  - $MAE = \frac{1}{n} \sum |y_t - \hat{y}_t|$ (Sai số tuyệt đối trung bình).
  - $RMSE = \sqrt{\frac{1}{n} \sum (y_t - \hat{y}_t)^2}$ (Căn bậc hai sai số trung bình).
- **Gợi ý Tồn kho:** Từ doanh thu dự báo 7 ngày tới, hệ thống tự động suy diễn lượng món ăn dự kiến bán ra và nhân với định lượng công thức (BOM) để đưa ra khuyến nghị số lượng nguyên vật liệu cần nhập kho trước.

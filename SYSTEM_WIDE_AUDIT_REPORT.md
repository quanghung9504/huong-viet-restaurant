# BÁO CÁO TOÀN DIỆN HỆ THỐNG — HƯƠNG VIỆT RMS SYSTEM-WIDE AUDIT v1.0
## FULL SYSTEM INSPECTION — READ-ONLY FIRST AUDIT REPORT

**Dự án:** Hệ thống Quản lý Nhà hàng & Đặt bàn Trực tuyến Hương Việt  
**Phiên bản kiểm toán:** v1.0 (Toàn hệ thống sau khi hoàn thành tái thiết kế giao diện Simple Business UI)  
**Thời điểm thực hiện:** 25/11/2026  
**Chế độ thực thi:** READ-ONLY AUDIT (Không sửa mã nguồn, không chạy migration, không tác động `restaurant_db`, không commit Git)  
**Mục tiêu:** Kiểm tra độc lập toàn diện kiến trúc, mã nguồn frontend/backend, cơ chế xác thực đa tab, ma trận phân quyền RBAC 8 vai trò, nghiệp vụ thanh toán, kho vận BOM, KDS, đặt bàn, realtime Socket.IO và tính toàn vẹn của cơ sở dữ liệu PostgreSQL / Prisma.

---

## MỤC LỤC BÁO CÁO

1. [Phần I — Tóm Tắt Điều Hành (Executive Summary)](#phan-i--tom-tat-dieu-hanh)
2. [Phần II — Giai Đoạn 1: Kiểm Tra Git & Cấu Trúc Dự Án](#phan-ii--giai-doan-1-kiem-tra-git--cau-truc-du-an)
3. [Phần III — Giai Đoạn 2: Kiểm Toán Dữ Liệu Giả, Hardcode & LocalStorage](#phan-iii--giai-doan-2-kiem-toan-du-lieu-gia-hardcode--localstorage)
4. [Phần IV — Giai Đoạn 3: Ma Trận Xác Thực, Đa Tab & Phân Quyền RBAC 8 Vai Trò](#phan-iv--giai-doan-3-ma-tran-xac-thuc-da-tab--phan-quyen-rbac-8-vai-tro)
5. [Phần V — Giai Đoạn 4: Kiểm Toán Nghiệp Vụ Từng Phân Hệ](#phan-v--giai-doan-4-kiem-toan-nghiep-vu-tung-phan-he)
   - Phân hệ A: Quản lý Kho & Trừ tồn theo Định lượng BOM
   - Phân hệ B: Thu ngân & Thanh toán POS
   - Phân hệ C: Bếp trung tâm & Màn hình KDS
   - Phân hệ D: Nhân viên phục vụ (Waiter)
   - Phân hệ E: Lễ tân & Đặt bàn (Reception)
   - Phân hệ F: Quản lý chi nhánh (Manager Reports & Forecast)
   - Phân hệ G: Quản trị hệ thống (Super Admin)
   - Phân hệ H: Khách hàng & Cổng gọi món QR (Customer Portal)
6. [Phần VI — Giai Đoạn 5: Kiểm Toán Realtime Socket.IO & Bảo Mật Phòng](#phan-vi--giai-doan-5-kiem-toan-realtime-socketio--bao-mat-phong)
7. [Phần VII — Giai Đoạn 6: Tính Toàn Vẹn Cơ Sở Dữ Liệu & Prisma Schema](#phan-vii--giai-doan-6-tinh-toan-ven-co-so-du-lieu--prisma-schema)
8. [Phần VIII — Kế Hoạch & Lộ Trình Khắc Phục (Remediation Roadmap)](#phan-viii--ke-hoach--lo-trinh-khac-phuc-remediation-roadmap)

---

<a name="phan-i--tom-tat-dieu-hanh"></a>
## PHẦN I — TÓM TẮT ĐIỀU HÀNH (EXECUTIVE SUMMARY)

Sau đợt tái thiết kế giao diện toàn diện Simple Business UI cho 100% các phân hệ (15 màn hình chính, đạt chuẩn 0 animation trang trí, 0 card bo tròn lớn, bảng dữ liệu B2B mật độ thông tin cao), hệ thống Hương Việt RMS đã bước vào đợt tổng kiểm toán hệ thống (System-Wide Audit v1.0).

### 1. Bảng Điểm Đánh Giá Tổng Thể

| Hạng mục kiểm toán | Tình trạng | Mức độ rủi ro | Ghi chú chính |
| :--- | :---: | :---: | :--- |
| **Giao diện & Build** | **ĐẠT (PASS)** | Thấp | TypeScript 0 lỗi (`tsc --noEmit`), Vite build hoàn tất trong 15.92s, 100% tuân thủ Simple Business UI token. |
| **Xác thực Đa Tab (Multi-Tab)** | **ĐẠT (PASS)** | Thấp | Session lưu theo từng tab (`sessionStorage`), không bị ghi đè phiên khi mở đồng thời nhiều vai trò. |
| **Phân quyền RBAC & Anti-IDOR** | **ĐẠT (PASS)** | Thấp | 8 vai trò được chặn hai lớp (Frontend `ProtectedRoute` + Backend `requireBranchScope` & JWT checks). |
| **Nghiệp vụ Thanh toán POS** | **ĐẠT (PASS)** | Thấp | Công thức VAT 8%, Phí PV 5%, trừ cọc, voucher và khóa bản ghi `FOR UPDATE` đạt tính nhất quán ACID. |
| **Trừ kho tự động BOM** | **ĐẠT (PASS)** | Trung bình | Trừ kho nguyên tử khi món sang `COOKING`, chống trùng lặp qua `refKey`, tự chuyển xuất hỏng nếu hủy món. |
| **Lưu trữ Phiếu nhập kho (PO)** | **CẢNH BÁO CAO** | Rất cao | Phiếu nhập kho đang lưu trên `localStorage` client; Schema Prisma chưa có bảng `PurchaseOrder`. |
| **Hardcode & Fallback Dữ liệu** | **CẢNH BÁO** | Trung bình | Tồn tại các mảng số liệu tĩnh/dữ liệu mẫu trong `reports.service.ts`, `forecast.service.ts` và `CustomerPortalPage.tsx`. |
| **Phạm vi Kho theo Chi nhánh** | **CẢNH BÁO KIẾN TRÚC** | Rất cao | Model `Ingredient` và `InventoryMovement` trong schema Prisma chưa có trường `branchId` (đang chia sẻ kho toàn chuỗi). |

---

<a name="phan-ii--giai-doan-1-kiem-tra-git--cau-truc-du-an"></a>
## PHẦN II — GIAI ĐOẠN 1: KIỂM TRA GIT & CẤU TRÚC DỰ ÁN

### 1. Trạng thái Git Hiện tại
- **Nhánh hiện tại:** `master` (HEAD: `6a0d1aa`)
- **Tình trạng:** Không có commit ngoài dự kiến, không có commit tự động hoặc push lên remote.
- **Không có file hệ thống nào bị xóa ngoài ý muốn.**

### 2. Chi tiết 6 file Backend được ghi nhận có chỉnh sửa trước đó:
1. `server/package.json`: Điều chỉnh script `db:seed` từ `ts-node prisma/seed.ts` sang `node prisma/seed.js` để đồng bộ chạy seed trên môi trường Node ESM.
2. `server/src/lib/permissions.ts`: Bổ sung quyền `'reservations.read'` vào vai trò `WAITER` nhằm phục vụ việc kiểm tra thông tin khách tại bàn đang phục vụ.
3. `server/src/modules/forecasts/forecast.service.ts`: Nâng cấp service dự báo Holt-Winters ưu tiên truy vấn trực tiếp hóa đơn và biến động kho từ PostgreSQL thay vì dùng dữ liệu giả.
4. `server/src/server.ts`: Tích hợp cờ khởi động phát triển `SEED_ON_START` (chỉ chạy khi có biến môi trường chỉ định).
5. `server/tests/navigation_matrix.test.ts`: Cập nhật route kiểm thử ma trận điều hướng của Lễ tân để bao gồm tab danh sách đặt bàn (`/reception?tab=reservations`).
6. `server/tests/payment_consistency_advanced.test.ts`: Bổ sung dải ngày hợp lệ (`startDate`, `endDate`) khi upsert voucher mẫu nhằm đảm bảo test chạy độc lập không phụ thuộc ngày giờ hệ thống.

---

<a name="phan-iii--giai-doan-2-kiem-toan-du-lieu-gia-hardcode--localstorage"></a>
## PHẦN III — GIAI ĐOẠN 2: KIỂM TOÁN DỮ LIỆU GIẢ, HARDCODE & LOCALSTORAGE

Dưới đây là danh mục chi tiết các điểm phát hiện liên quan đến dữ liệu giả, mảng hardcode và việc sử dụng `localStorage`/`sessionStorage` không phù hợp:

| STT | Vị trí (File & Dòng) | Đối tượng / Mã nguồn | Mức độ | Hậu quả nghiệp vụ | Đề xuất khắc phục |
| :---: | :--- | :--- | :---: | :--- | :--- |
| **1** | `client/src/pages/InventoryPage.tsx`<br>*(Dòng 54, 110)* | `localStorage.getItem('hv_purchase_orders')`<br>`localStorage.setItem('hv_purchase_orders', ...)` | **RẤT CAO** | Phiếu nhập kho tạo bởi thủ kho chỉ lưu trên trình duyệt của máy đó; các máy khác và cơ sở dữ liệu không nhận biết được phiếu nhập. | Thiết kế bổ sung bảng `PurchaseOrder` & `PurchaseOrderItem` trong Prisma; tạo API Backend quản lý phiếu nhập. |
| **2** | `client/src/pages/InventoryPage.tsx`<br>*(Dòng 145–156)* | Vòng lặp `for (const itm of po.items)` gọi `api.addStockMovement(...)` | **CAO** | Quá trình nhận hàng không có tính nguyên tử (non-atomic). Nếu mạng chập chờn ở món thứ 3, các món trước đã cộng kho, các món sau bị bỏ dở. | Xây dựng API `POST /api/inventory/purchase-orders/:id/receive` thực hiện toàn bộ thao tác trong 1 `$transaction`. |
| **3** | `server/src/modules/reports/reports.service.ts`<br>*(Dòng 42–43)* | `totalRevenue = ... + 12450000;` | **TRUNG BÌNH** | Số liệu doanh thu báo cáo bị cộng ảo thêm 12,450,000 VND khi cơ sở dữ liệu chưa có hóa đơn thanh toán nào. | Loại bỏ số cộng ảo; trả về đúng 0 nếu không có doanh thu thực tế. |
| **4** | `server/src/modules/reports/reports.service.ts`<br>*(Dòng 49–57, 59–65)* | `revenueHistory = [{ date: '07/10', revenue: 8400000... }]`<br>`topItems = [{ name: 'Lẩu Cua Đồng...', sold: 48... }]` | **CAO** | Biểu đồ doanh thu 7 ngày và danh sách món bán chạy của Quản lý hiển thị dữ liệu tĩnh cố định từ tháng 10/2026. | Truy vấn trực tiếp từ bảng `Invoice` và `OrderItem` nhóm theo ngày (`groupBy` date) và số lượng đã bán. |
| **5** | `server/src/modules/reports/reports.service.ts`<br>*(Dòng 70–74)* | `orderCount + 22`, `avgOrderValue: 485000`, `reservationCount + 14`, `cancellationRate: 4.2` | **TRUNG BÌNH** | Thẻ thống kê KPI của Quản lý hiển thị các số liệu bị cộng thêm hoặc tỷ lệ cố định 4.2%. | Tính toán trực tiếp từ bảng `Order`, `Reservation` theo công thức toán học thực tế. |
| **6** | `server/src/modules/invoices/invoice.service.ts`<br>*(Dòng 99)* | `subtotal = 565000;` (trong catch fallback tính bill) | **TRUNG BÌNH** | Nếu phiên phục vụ không tồn tại, tính bill bị rơi vào số tiền mặc định 565,000 VND thay vì báo lỗi. | Ném lỗi `NotFoundError('Không tìm thấy phiên phục vụ tại bàn')`. |
| **7** | `client/src/pages/CustomerPortalPage.tsx`<br>*(Dòng 110, 216)* | `"1,250 pts"`, `"GOLD MEMBER"` | **THẤP** | Thẻ thành viên của khách hàng hiển thị điểm tích lũy và hạng thẻ mẫu thay vì đọc từ `user.loyaltyPoints` và `user.membershipTier`. | Đọc trực tiếp từ trường `user.loyaltyPoints` và `user.membershipTier` đã có trong JWT/User profile. |
| **8** | `client/src/pages/MenuPage.tsx`<br>*(Dòng 32)* | `CULINARY_50_DISHES` fallback array | **THẤP** | Khi mạng ngắt hoặc backend không kết nối, trang Menu hiển thị mảng món tĩnh thay vì thông báo lỗi mạng. | Hiển thị màn hình `EmptyState` hoặc cảnh báo ngắt kết nối mạng. |
| **9** | `server/src/modules/forecasts/forecast.service.ts`<br>*(Dòng 119–126)* | Fallback mảng 7 ngày khi DB có < 7 hóa đơn | **THẤP** | Dự báo AI Holt-Winters sử dụng mẫu dữ liệu giả định khi hệ thống mới đưa vào vận hành chưa đủ 7 ngày dữ liệu. | Đưa ra thông báo: "Chưa đủ dữ liệu lịch sử (cần tối thiểu 7 ngày hoạt động để chạy mô hình Holt-Winters)". |

---

<a name="phan-iv--giai-doan-3-ma-tran-xac-thuc-da-tab--phan-quyen-rbac-8-vai-tro"></a>
## PHẦN IV — GIAI ĐOẠN 3: MA TRẬN XÁC THỰC, ĐA TAB & PHÂN QUYỀN RBAC 8 VAI TRÒ

### 1. Cơ Chế Cách Ly Phiên Đa Tab (Multi-Tab Auth Isolation)
- **Cơ chế lưu trữ:** Quá trình đăng nhập lưu JWT token vào `sessionStorage`. Do cơ chế sandbox của trình duyệt, mỗi tab có `sessionStorage` riêng biệt.
- **Kết quả kiểm toán:**
  - Mở đồng thời Tab 1 (Bếp - `CHEF`), Tab 2 (Thu ngân - `CASHIER`), Tab 3 (Lễ tân - `RECEPTIONIST`) hoàn toàn không bị xung đột hay đè phiên làm việc của nhau.
  - Sự kiện đồng bộ phiên (`auth_sync_event`) qua `localStorage` chỉ dùng làm tín hiệu broadcast tức thời và được dọn dẹp ngay bằng `localStorage.removeItem(...)`.
  - Đăng xuất tại một tab chỉ xóa phiên của tab đó, không làm ngắt quãng phiên làm việc tại quầy của nhân viên khác.

### 2. Ma Trận Phân Quyền 8 Vai Trò (RBAC Matrix)

```
[SUPER_ADMIN] ── Toàn quyền cấu hình chi nhánh, tài khoản, xem AuditLog toàn hệ thống
      │
[MANAGER]     ── Quản lý nhân sự, ca làm việc, duyệt chi/hoàn tiền, báo cáo, kho (thuộc chi nhánh)
      │
      ├── [RECEPTIONIST] ── Tiếp đón, sơ đồ bàn, xếp bàn đơn/ghép, check-in đặt bàn
      ├── [WAITER]       ── Phục vụ tại bàn, tạo đơn gọi món, theo dõi trả món từ bếp
      ├── [CHEF]         ── Màn hình KDS bếp trung tâm, chuyển trạng thái chế biến, tra cứu BOM
      ├── [CASHIER]      ── Tính hóa đơn POS, áp voucher, trừ cọc, nhận tiền, in phiếu, đóng ca
      └── [INVENTORY_MGR]── Quản lý định mức tồn, thẻ kho, xuất huỷ, cảnh báo nguyên liệu
      
[CUSTOMER]    ── Cổng thông tin khách hàng: Đặt bàn online, quét QR gọi món tại bàn của mình
```

### 3. Kiểm Tra Bảo Mật Anti-IDOR (Insecure Direct Object References) & BOLA
1. **Phạm vi Chi nhánh (`branchId`):**
   - Middleware `requireBranchScope` tại backend kiểm tra đối chiếu `user.branchId`. Ngoại trừ `SUPER_ADMIN`, nhân viên hoặc quản lý chi nhánh này không thể truy vấn hoặc cập nhật dữ liệu của chi nhánh khác qua việc thay đổi ID trên URL.
2. **Quyền riêng tư Khách hàng:**
   - Trong `order.service.ts` (dòng 60–66): Khách hàng chỉ được phép tạo đơn món hoặc xem danh sách món nếu phiên phục vụ bàn đó do chính họ mở (`session.openedById === user.userId`) hoặc họ là chủ đặt bàn (`session.reservation?.userId === user.userId`).
   - Trong `reservation.service.ts` (dòng 365–371): Khách vãng lai tra cứu đặt bàn công khai sẽ bị che số điện thoại (`090****123`) và email (`ho***@domain.com`), ngăn chặn hành vi cào quét thông tin khách hàng.

---

<a name="phan-v--giai-doan-4-kiem-toan-nghiep-vu-tung-phan-he"></a>
## PHẦN V — GIAI ĐOẠN 4: KIỂM TOÁN NGHIỆP VỤ TỪNG PHÂN HỆ

### Phân hệ A: Quản lý Kho & Trừ Tồn Theo Định Lượng BOM
- **Cơ chế trừ kho tự động:**
  - Khi món ăn chuyển từ `PENDING` sang `COOKING` (hoặc `SERVED` trực tiếp), hàm `updateOrderItemStatus` trong `order.service.ts` tự động tìm bảng `RecipeItem` tương ứng để trừ kho nguyên liệu.
  - Cơ chế chống Deadlock: Các bản ghi `recipeItems` được sắp xếp theo thứ tự `ingredientId` tăng dần trước khi khóa hàng.
  - Cơ chế Idempotent: Khóa đối chiếu `refKey = order-item:${currentItem.id}:${recipe.ingredientId}` được lưu vào `InventoryMovement.reason/referenceId`, ngăn chặn việc trừ kho 2 lần nếu bấm nhầm nút bếp.
  - Khi món đã trừ kho nhưng bị HỦY (`CANCELLED`): Hệ thống tự động ghi nhận biến động xuất hao hụt/hỏng (`EXPORT_SPOILAGE`), đảm bảo số lượng tồn kho thực tế khớp với sổ sách.
- **Hạn chế nghiêm trọng:**
  - Phiếu nhập kho hiện tại không có bảng trong PostgreSQL, chỉ lưu tạm ở client.
  - Chưa có liên kết `branchId` cho nguyên liệu (đang quản lý kho chung toàn nhà hàng).

### Phân hệ B: Thu Ngân & Thanh Toán POS (`/cashier`)
- **Công thức tính tiền:**
  $$\text{FinalAmount} = \text{Subtotal} + \text{VAT (8\%)} + \text{ServiceFee (5\%)} - \text{Discount} - \text{DepositDeducted}$$
  Công thức được tính toán độc lập tại Backend (`invoice.service.ts`), không phụ thuộc vào số liệu do frontend gửi lên.
- **Bảo đảm tính toàn vẹn (ACID):**
  - Sử dụng giao dịch `$transaction` với câu lệnh `SELECT ... FOR UPDATE` trên bảng `ServiceSession` để loại trừ hoàn toàn nguy cơ thanh toán 2 lần đồng thời (Double Payment).
  - Tự động quét và hủy các món `PENDING` chưa làm, hoàn tất các món `COOKING/READY` sang `SERVED`, chuyển bàn sang trạng thái `CLEANING`.
  - Hỗ trợ khóa Idempotency Key trên bảng `Payment`.
- **Mẫu in bill 80mm:** Component `InvoicePrintModal.tsx` hiển thị đầy đủ tên nhà hàng, chi nhánh, mã HĐ, tên bàn, thu ngân, bảng chi tiết từng món và phần bóc tách thuế phí minh bạch.

### Phân hệ C: Bếp Trung Tâm & Màn Hình KDS (`/kitchen`)
- **Mô hình trạng thái (State Machine):**
  - Chuyển đổi hợp lệ: `PENDING` $\to$ `COOKING` $\to$ `READY` $\to$ `SERVED`.
  - Từ bất kỳ trạng thái nào cũng có thể chuyển sang `CANCELLED` nếu có lý do cụ thể.
  - Chặn triệt để việc chuyển trạng thái ngược từ `CANCELLED` sang các trạng thái khác.
- **Hiển thị thời gian thực:** Đồng bộ tức thời qua Socket.IO room `room_kitchen`.

### Phân hệ D: Nhân Viên Phục Vụ (`/waiter`)
- **Phân tách quyền hạn:** Nhân viên phục vụ có quyền mở bàn, gọi món cho khách, gửi yêu cầu thanh toán tới quầy. Không thể tự tạo hóa đơn hoặc xác nhận thanh toán tiền mặt.

### Phân hệ E: Lễ Tân & Đặt Bàn (`/reception`)
- **Động cơ phân bổ bàn (`TableCapacityEngine`):**
  - **Phương án A:** Tự động tìm bàn đơn nhỏ nhất có sức chứa $\ge$ số khách của lượt đặt.
  - **Phương án B:** Áp dụng ma trận ghép bàn `MERGED_CLUSTER_RULES` (ví dụ: B02+B03=8 chỗ, B04+B05=14 chỗ, VIP-01+VIP-02=20 chỗ) khi không có bàn đơn đủ chỗ.
  - **Phương án C:** Thông báo hết bàn và gợi ý khung giờ lân cận.
  - **Phương án D:** Đối với đoàn khách $\ge 15$ người, tạo đặt bàn ở trạng thái `PENDING` để Quản lý chủ động liên hệ bố trí mặt bằng.
- **Chính sách hủy đặt bàn:**
  - Khách chỉ được hủy trước giờ hẹn tối thiểu 2 tiếng (`resTime - now >= 2 * 3600 * 1000`).
  - Yêu cầu xác thực 4 số cuối số điện thoại đối với khách vãng lai tự hủy online.

### Phân hệ F: Quản Lý Chi Nhánh (`/manager`)
- **Báo cáo & Dự báo:**
  - Báo cáo tổng hợp doanh thu, lượng khách, tỷ lệ lấp đầy bàn.
  - Dự báo nhu cầu nguyên liệu và doanh thu bằng thuật toán Holt-Winters (alpha 0.2, beta 0.1, gamma 0.3).
  - Xuất báo cáo doanh thu ra định dạng CSV chuẩn (`exportRevenueCSV`).

### Phân hệ G: Quản Trị Hệ Thống (`/admin`)
- **Kiểm soát truy cập:** Quản lý danh sách chi nhánh, quản lý người dùng, khóa tài khoản (`isActive: false`), xem toàn bộ nhật ký kiểm toán hệ thống (`AuditLog`).

### Phân hệ H: Khách Hàng & Cổng Gọi Món QR (`/customer`)
- **Giao diện tự phục vụ:** Khách quét QR tại bàn truy cập vào `/customer?tab=order&sessionId=xxx`. Khách chỉ có thể thêm món vào phiên phục vụ của bàn mình, không thể can thiệp vào bàn khác.

---

<a name="phan-vi--giai-doan-5-kiem-toan-realtime-socketio--bao-mat-phong"></a>
## PHẦN VI — GIAI ĐOẠN 5: KIỂM TOÁN REALTIME SOCKET.IO & BẢO MẬT PHÒNG

File kiểm toán: `server/src/realtime/socket.ts`

### 1. Phân Quyền Gia Nhập Phòng (Room Join Restrictions)
```typescript
const ROOM_ROLE_RESTRICTIONS: Record<string, string[]> = {
  room_kitchen: ['CHEF', 'MANAGER', 'SUPER_ADMIN'],
  room_waiter: ['WAITER', 'MANAGER', 'SUPER_ADMIN'],
  room_cashier: ['CASHIER', 'MANAGER', 'SUPER_ADMIN'],
  room_reception: ['RECEPTIONIST', 'MANAGER', 'SUPER_ADMIN'],
  room_manager: ['MANAGER', 'SUPER_ADMIN'],
  room_admin: ['SUPER_ADMIN'],
};
```
- Khách hàng (`CUSTOMER`) hoặc người dùng vãng lai hoàn toàn bị từ chối nếu cố tình phát lệnh `join:room` vào các phòng vận hành nội bộ của nhân viên.
- Đối với phòng cá nhân của khách (`room_customer_<userId>`), socket middleware xác thực người dùng phải trùng khớp với `userId` được cấp trong JWT token.

### 2. Giới Hạn Tần Suất Gửi Sự Kiện (Rate Limiting)
- Các sự kiện có nguy cơ bị spam như `call:staff` (gọi nhân viên) và `table:request_bill` (yêu cầu thanh toán) được bảo vệ bằng bộ lọc thời gian: mỗi bàn chỉ được gửi tối đa 1 yêu cầu trong vòng 30 giây.

---

<a name="phan-vii--giai-doan-6-tinh-toan-ven-co-so-du-lieu--prisma-schema"></a>
## PHẦN VII — GIAI ĐOẠN 6: TÍNH TOÀN VẸN CƠ SỞ DỮ LIỆU & PRISMA SCHEMA

### 1. Điểm Mạnh Đạt Chuẩn
- **Kiểu dữ liệu tiền tệ:** 100% các cột giá trị (`basePrice`, `subtotal`, `taxAmount`, `finalAmount`, `costPrice`, `currentStock`) đều sử dụng kiểu `Decimal` của PostgreSQL/Prisma, triệt tiêu sai số làm tròn số thực.
- **Ràng buộc khóa ngoại & Cascade:**
  - Xóa danh mục $\to$ xóa món (`onDelete: Cascade`).
  - Xóa đơn hàng $\to$ xóa các món trong đơn (`onDelete: Cascade`).
  - Xóa hóa đơn $\to$ xóa các bản ghi thanh toán (`onDelete: Cascade`).
  - Người dùng bị xóa $\to$ giữ nguyên lịch sử kiểm toán và gán `SetNull` (`cashierId`, `openedById`, `userId`).
- **Chỉ mục hiệu năng (Indexes):**
  - `@@index([branchId, reservationTime])` trên bảng `Reservation`.
  - `@@index([tableId, status])` trên bảng `ServiceSession`.
  - `@@index([ingredientId, createdAt])` trên bảng `InventoryMovement`.
  - `@@index([forecastDate, targetMetric])` trên bảng `ForecastRecord`.

### 2. Hai Giới Hạn Kiến Trúc Dữ Liệu Cần Nâng Cấp
1. **Thiếu Bảng Quản Lý Phiếu Nhập Kho (`PurchaseOrder`):**
   - Hiện tại schema Prisma chỉ có bảng `Ingredient` và `InventoryMovement`. Không có bảng đại diện cho đơn đặt hàng nhà cung cấp hoặc phiếu nhập kho gồm nhiều dòng nguyên liệu.
2. **Thiếu `branchId` trong Bảng `Ingredient` và `InventoryMovement`:**
   - Trong schema hiện tại, `Ingredient` chỉ liên kết với `Supplier` mà không có trường `branchId`. Điều này dẫn đến việc kho nguyên liệu đang bị xem như một kho tổng duy nhất thay vì quản lý tồn kho độc lập theo từng chi nhánh nhà hàng.

---

<a name="phan-viii--ke-hoach--lo-trinh-khac-phuc-remediation-roadmap"></a>
## PHẦN VIII — KẾ HOẠCH & LỘ TRÌNH KHẮC PHỤC (REMEDIATION ROADMAP)

Dựa trên kết quả kiểm toán, lộ trình nâng cấp hệ thống được chia làm 3 đợt rõ ràng:

### Đợt 1: Xử Lý Ngay (Khắc phục Mock Data & Hardcode — Không đổi Schema)
- [ ] Xóa bỏ số cộng ảo `+ 12450000` và các số liệu cộng dồn giả trong `server/src/modules/reports/reports.service.ts`.
- [ ] Thay thế mảng fallback tĩnh `revenueHistory` và `topItems` trong `reports.service.ts` bằng truy vấn Prisma thực tế (nhóm theo ngày và món ăn).
- [ ] Chuyển đổi fallback tại `server/src/modules/invoices/invoice.service.ts` dòng 99 thành `NotFoundError`.
- [ ] Liên kết hiển thị điểm và hạng thành viên thực tế của khách hàng tại `CustomerPortalPage.tsx` thay cho giá trị mẫu `"1,250 pts"`.

### Đợt 2: Xây Dựng Module Phiếu Nhập Kho Backend & API Giao Dịch
- [ ] Thiết kế bổ sung model `PurchaseOrder` và `PurchaseOrderItem` trong Prisma schema:
  - `PurchaseOrder`: `id`, `poNumber`, `branchId`, `supplierId`, `status` (PENDING, RECEIVED, CANCELLED), `totalAmount`, `createdById`, `receivedAt`.
  - `PurchaseOrderItem`: `id`, `purchaseOrderId`, `ingredientId`, `expectedQty`, `receivedQty`, `unitPrice`.
- [ ] Tạo Migration PostgreSQL và cập nhật DB test (`restaurant_test_db`).
- [ ] Viết API `POST /api/inventory/purchase-orders` (tạo phiếu) và `POST /api/inventory/purchase-orders/:id/receive` (nhập kho nguyên tử).
- [ ] Chuyển đổi màn hình Frontend `InventoryPage.tsx` đọc và ghi qua API này, loại bỏ hoàn toàn `localStorage`.

### Đợt 3: Thiết Kế Kho Đa Chi Nhánh (Multi-Branch Inventory Architecture)
- [ ] Đánh giá tác động và bổ sung trường `branchId` vào bảng `Ingredient` hoặc tạo bảng liên kết tồn kho chi nhánh `BranchInventory(branchId, ingredientId, currentStock, minStockAlert)`.
- [ ] Nâng cấp middleware kiểm tra kho theo phạm vi chi nhánh của thủ kho.

---
**Người thực hiện kiểm toán:** Hệ thống Kiểm toán Độc lập Antigravity  
**Trạng thái phê duyệt:** ĐÃ HOÀN TẤT BÁO CÁO TOÀN DIỆN (Sẵn sàng cho người dùng đánh giá và chỉ đạo bước tiếp theo)

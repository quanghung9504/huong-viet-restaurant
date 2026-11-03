# BÁO CÁO KIỂM ĐỊNH VÀ HOÀN THIỆN TOÀN BỘ SƠ ĐỒ BÀN 2D VÀ CHỨC NĂNG GỌI MÓN — HƯƠNG VIỆT

**Dự án:** Restaurant Management System HƯƠNG VIỆT — ẨM THỰC TINH HOA  
**Ngày kiểm định:** 25/10/2026  
**Chuyên gia thực hiện:** Senior Full-Stack Engineer  
**Môi trường:** Node.js v20, PostgreSQL 16 (Port 5432, Database: `restaurant_db`), React 18, TypeScript, TailwindCSS, Socket.IO  

---

## 1. CÁC LỖI TÌM THẤY

1. **Tồn tại 9 bàn giả lập trên giao diện Sơ đồ bàn 2D (`VISUAL_TABLES`)**:
   - File `ReceptionPage.tsx` chứa mảng cứng `VISUAL_TABLES` gồm 19 bàn (trong đó có 9 bàn ảo: `B06`, `B07`, `B08`, `B09`, `B10`, `B11`, `B12`, `SV-04`, `SV-05`).
   - Các bàn này không tồn tại trong CSDL PostgreSQL 16 (`restaurant_db`), không có ID thực, không thể đặt món hay tạo phiên phục vụ.

2. **Bất nhất tên phân khu giữa CSDL và các thành phần giao diện**:
   - CSDL PostgreSQL 16 lưu chính thức 3 phân khu:
     - `area-001`: `Sảnh Trệt (Trong nhà)`
     - `area-002`: `Sân Vườn Sinh Thái`
     - `area-003`: `Phòng VIP Hoàng Gia`
   - Giao diện `ReceptionPage.tsx` hiển thị nhầm thành: `Sảnh chính`, `Sân vườn`, `Phòng VIP 1`, `Phòng VIP 2`, `VIP`. Khi chọn lọc theo khu vực gây lệch dữ liệu hoặc không khớp với trang Đặt bàn.

3. **Lỗi ưu tiên trạng thái bàn sai lệch trong `getTableEffectiveStatus`**:
   - Hàm `getTableEffectiveStatus` kiểm tra phiên phục vụ mở trước trạng thái bảo trì/dọn dẹp.
   - Các bàn đã được nhân viên chuyển sang `MAINTENANCE` hoặc `CLEANING` nhưng vẫn còn session lịch sử chưa đóng bị hiển thị nhầm thành `OCCUPIED`.

4. **Lỗi nhân vật di chuyển xuyên tường trong mô phỏng sơ đồ 2D**:
   - Vòng lặp tuần tra của Bồi bàn Nam (Waiter 1) có bước nhảy trực tiếp từ cụm bàn trung tâm B05 `(498, 540)` sang Phòng VIP 2 `(295, 485)`, cắt ngang bức tường ngăn cách giữa Sảnh Trệt và Dãy phòng VIP thay vì đi qua hành lang chung `(370, 560)`.

5. **Lỗi vị trí và trạng thái của Nhân viên dọn bàn (Cleaner)**:
   - Khởi tạo Cleaner bị gán cứng vào bàn ảo `B12` `(860, 605)`. Khi không có bàn nào ở trạng thái `CLEANING`, nhân viên này đi lang thang giữa sảnh khách thay vì nghỉ tại trạm tiện ích phục vụ `(430, 790)`.

6. **Tư thế nhân vật đứng chờ (Idle) bị vẽ nhầm tư thế bước đi (Walking)**:
   - Hai asset SVG `waiter_male_idle.svg` và `waiter_female_idle.svg` có phần chân sải bước giống `walking.svg`, khiến bồi bàn đứng yên nhận lệnh trông như đang bước đi trên không.

7. **Trói buộc chức năng gọi món với định danh "Gọi món QR"**:
   - Menu điều hướng trái, Navbar, Footer, HomePage, MenuPage đều hiển thị tên "Gọi món QR" và chỉ gắn route `/qr-order`.
   - Khách hàng không quét QR không biết cách vào gọi món từ danh bạ bàn.

8. **Thiếu kiểm tra tính hợp lệ của mã bàn trên trang Gọi món**:
   - Khi truy cập với mã bàn không có thật (ví dụ `?table=INVALID`), trang không hiển thị thông báo lỗi rõ ràng để khách quay về danh sách chọn bàn.

9. **Thiếu công cụ đổi trạng thái bàn nhanh cho nhân viên Lễ tân**:
   - Lễ tân không thể chuyển nhanh trạng thái bàn (`AVAILABLE`, `OCCUPIED`, `CLEANING`, `MAINTENANCE`) ngay tại thẻ chi tiết bàn để mô phỏng và vận hành tức thời.

---

## 2. NGUYÊN NHÂN GỐC CỦA TỪNG LỖI

| STT | Lỗi | Nguyên nhân gốc |
|---|---|---|
| 1 | 9 bàn giả lập trên UI | Lập trình viên trước đó hardcode mảng `VISUAL_TABLES` để lấp đầy ảnh nền mà không lấy trực tiếp danh sách từ API `api.getTables()`. |
| 2 | Bất nhất tên khu vực | Mỗi component tự đặt chuỗi ký tự hiển thị riêng (hardcoded string literals) thay vì đọc trực tiếp trường `table.area.name` từ PostgreSQL. |
| 3 | Trạng thái bàn sai lệch | Thứ tự điều kiện `if (tbl.serviceSessions.length > 0)` được đặt trước `if (tbl.status === 'MAINTENANCE')` và `if (tbl.status === 'CLEANING')`. |
| 4 | Bồi bàn đi xuyên tường | Mảng tọa độ waypoint thiếu trạm trung chuyển hành lang tại `(370, 560)`, dẫn đến nội suy CSS transition thẳng hàng xuyên qua vách kiến trúc. |
| 5 | Cleaner sai vị trí | Gán `targetTable: 'B12'` (mã bàn không có trong DB) và thiếu tọa độ nghỉ mặc định tại khu vực chuẩn bị/tiện ích. |
| 6 | Nhân vật Idle bị sải chân | File SVG của sprite idle được nhân bản từ file walking nhưng chưa nắn lại tọa độ path của chân về phương thẳng đứng. |
| 7 | Trói buộc "Gọi món QR" | Thiết kế ban đầu coi QR là cổng duy nhất, chưa trừu tượng hóa thành chức năng "Gọi món" chung có hỗ trợ cả chọn bàn thủ công và quét QR. |
| 8 | Thiếu kiểm tra mã bàn | `QROrderPage.tsx` chỉ đọc `searchParams.get('table')` và gọi API session mà không đối chiếu với mảng `tables` đã tải về. |
| 9 | Thiếu đổi trạng thái bàn | Component `ReceptionPage.tsx` chỉ có các nút tĩnh (chuyển bàn, check-in thông báo) mà chưa gọi endpoint `PATCH /tables/:id/status`. |

---

## 3. CÁC FILE ĐÃ CHỈNH SỬA

1. `client/public/images/characters/waiter/waiter_male_idle.svg`
   - Vẽ lại phần chân và giày đứng thẳng, khép gọn trang nghiêm chuẩn tác phong phục vụ nhà hàng cao cấp Hương Việt.
2. `client/public/images/characters/waiter/waiter_female_idle.svg`
   - Nắn lại đường nét chân và váy, chuyển sang tư thế đứng chờ thanh lịch.
3. `client/src/components/characters/CharacterSprites.tsx`
   - Cập nhật `WaiterSprite` sử dụng chính xác `waiter_*_idle.svg` khi `state === 'idle'` và `waiter_*_walking.svg` khi `walking` hoặc `serving`.
4. `client/src/pages/ReceptionPage.tsx`
   - Loại bỏ hoàn toàn mảng `VISUAL_TABLES` giả lập.
   - Đồng bộ `allVisualTables` đọc 100% từ 10 bàn thực tế trong CSDL PostgreSQL 16 (`B01..B05`, `SV-01..SV-03`, `VIP-01`, `VIP-02`).
   - Chuẩn hóa tên 3 phân khu kiến trúc: `Sảnh Trệt (Trong nhà)`, `Sân Vườn Sinh Thái`, `Phòng VIP Hoàng Gia`.
   - Sửa lộ trình bồi bàn Waiter 1 và Waiter 2 qua ngã ba hành lang `(370, 560)`, tuyệt đối không đi xuyên tường.
   - Bổ sung trạm nghỉ tiện ích `(430, 790)` cho nhân viên Cleaner khi không có bàn dọn dẹp.
   - Thêm bộ chuyển trạng thái bàn 1-click cho nhân viên lễ tân gọi trực tiếp `api.updateTableStatus`.
   - Cập nhật nút tạo đơn liên kết tới `/order?table=...`.
5. `client/src/pages/QROrderPage.tsx`
   - Đổi tên tiêu đề, nhãn và văn bản toàn trang từ "Gọi món QR" thành "Gọi món".
   - Sửa logic `getTableEffectiveStatus` để ưu tiên `MAINTENANCE` và `CLEANING`.
   - Bổ sung memo `isTableValid` và banner cảnh báo khi mã bàn không hợp lệ.
   - Giữ nguyên cơ chế bảo mật: Khách chưa đăng nhập chỉ được xem thực đơn, bị chặn khi thêm giỏ hàng / gửi món vào bếp kèm nút đăng nhập thông minh.
6. `client/src/App.tsx`
   - Bổ sung route chuẩn `<Route path="/order" element={<QROrderPage />} />` song song giữ `<Route path="/qr-order" ... />`.
7. `client/src/components/AppLayout.tsx`
   - Cập nhật NavItem bên trái: label **Gọi món**, icon `UtensilsCrossed`, route `/order`.
8. `client/src/components/Navbar.tsx`
   - Đổi tên các mục điều hướng thành **Gọi Món**, link tới `/order`.
9. `client/src/pages/HomePage.tsx`
   - Đổi nút gọi món thành **Gọi Món Tại Bàn**, link tới `/order`.
10. `client/src/pages/MenuPage.tsx`
    - Cập nhật liên kết và nút CTA thành **Gọi Món Tại Bàn**, link tới `/order`.
11. `client/src/components/Footer.tsx`
    - Cập nhật link chân trang thành **Gọi món tại bàn**, dẫn tới `/order`.
12. `client/src/utils/pageTitle.ts`
    - Bổ sung metadata cho route `/order` và đồng bộ tiêu đề tab thành **Gọi món | Restaurant System**.
13. `scripts/audit_duplicates.ts`
    - Script kiểm tra an toàn dữ liệu trùng lặp trong toàn bộ database.
14. `scripts/set_standard_table_status.ts`
    - Script thiết lập phân bổ trạng thái vận hành chuẩn cho 10 bàn thực tế.
15. `scripts/verify_reception_and_order.ts`
    - Script kiểm thử tích hợp tự động cho sơ đồ bàn, sức chứa và phân bổ bàn.

---

## 4. CÁC CHỨC NĂNG ĐÃ SỬA THỰC TẾ

1. **Sơ đồ bàn 2D phản ánh 100% CSDL thực tế**:
   - Hiển thị đúng 10 bàn thực tế của chi nhánh `branch-001`:
     - Phân khu `Sảnh Trệt (Trong nhà)`: B01 (2 chỗ), B02 (4 chỗ), B03 (4 chỗ), B04 (6 chỗ), B05 (8 chỗ).
     - Phân khu `Sân Vườn Sinh Thái`: SV-01 (4 chỗ), SV-02 (4 chỗ), SV-03 (6 chỗ).
     - Phân khu `Phòng VIP Hoàng Gia`: VIP-01 (8 chỗ), VIP-02 (12 chỗ).
   - Tuyệt đối không còn bàn ảo `B06..B12` hay `SV-04..SV-05`.

2. **Khách ăn chỉ xuất hiện tại bàn `OCCUPIED`**:
   - Bàn `OCCUPIED` (`B03`, `B05`, `SV-03`, `VIP-02`) hiển thị thực khách 3D hoạt họa ngồi quanh bàn theo đúng cấu trúc tròn (SV-03, VIP-01) hoặc chữ nhật (các bàn còn lại).
   - Bàn `AVAILABLE`, `RESERVED`, `CLEANING`, `MAINTENANCE` không hiển thị khách ngồi ăn.

3. **Mô phỏng nhân viên chân thực, không đi xuyên tường**:
   - Waiter 1 (Nam) di chuyển: Pass ra món `(330, 730)` → Hành lang `(370, 560)` → Cửa Sảnh Trệt `(450, 490)` → Bàn B05 `(498, 540)` → Về ngã ba hành lang `(370, 560)` → Phòng VIP 2 `(295, 485)`. Tuyệt đối không đi xuyên qua vách phòng VIP.
   - Waiter 2 (Nữ) tuần tra dọc lối đi mở giữa Sảnh Trệt và Sân Vườn Sinh Thái.
   - Head Chef nấu tại bếp (bếp lửa, nêm nếm).
   - Expediter chuyển món giữa bàn sơ chế và quầy Pass.
   - Hostess đón khách tại cổng chính tiền sảnh.
   - Cleaner đứng lau bàn khi có bàn `CLEANING` (`VIP-01`), hoặc đứng tại trạm tiện ích `(430, 790)` khi tất cả bàn đã sạch.
   - Nhân vật quay mặt trái/phải (`dir: left/right`) theo hướng di chuyển.
   - Bảng điều khiển mô phỏng đầy đủ: Bật/Tắt, Tạm dừng/Tiếp tục, Tốc độ 1x/1.5x/2x, Ẩn/Hiện khách, Ẩn/Hiện nhân viên.

4. **Đổi tên toàn diện "Gọi món QR" thành "Gọi món"**:
   - Menu thanh bên trái: **Gọi món** (Icon dao nĩa `UtensilsCrossed`).
   - Tiêu đề trang: **Gọi món** (Phụ đề: *Chọn bàn ăn để gọi món hoặc quét mã QR tại bàn (10 bàn thực tế)*).
   - Khách có thể vào gọi món trực tiếp bằng cách chọn bàn từ danh bạ 10 bàn thực tế, hoặc truy cập tự động từ mã QR bàn.
   - Khi mã bàn không hợp lệ: Hiển thị cảnh báo màu đỏ và nút quay về danh sách bàn.

5. **Phân quyền và bảo mật gọi món**:
   - Khách chưa đăng nhập: Được xem thực đơn công khai, xem danh sách bàn, kiểm tra sức chứa và đặt bàn trực tuyến thành công.
   - Khách chưa đăng nhập: **Bị chặn hoàn toàn** khi cố gọi món (thêm vào giỏ hoặc gửi đơn vào bếp) → Chuyển hướng tới `/login?redirect=...` để sau khi đăng nhập sẽ quay lại đúng bàn đang chọn.
   - Backend `POST /orders` yêu cầu JWT xác thực và RBAC nghiêm ngặt.

6. **Phân bổ sức chứa và ghép bàn chính xác**:
   - Thuật toán `TableCapacityEngine` tính toán chuẩn xác:
     - 2 khách → Ưu tiên B01 (2 chỗ) hoặc B02 khi B01 bận.
     - 4 khách → Đề xuất B02 / B03 / SV-01 / SV-02 (4 chỗ).
     - 8 khách → Đề xuất VIP-01 (8 chỗ) hoặc B05 (8 chỗ).
     - 12 khách → Đề xuất VIP-02 (12 chỗ).
     - 16 khách → Đề xuất tổ hợp ghép bàn hợp lệ `VIP-01 + VIP-02` (tổng sức chứa 20 chỗ).
   - Xử lý xung đột thời gian với buffer 15 phút.

---

## 5. CÁC BÀI KIỂM THỬ ĐÃ CHẠY KÈM KẾT QUẢ

| Hạng mục kiểm thử | Lệnh thực thi / Bằng chứng | Kết quả |
|---|---|---|
| **Build Frontend TypeScript & Vite** | `npm run build` trong `client/` → `✓ built in 9.08s`, 0 error | **PASS** |
| **Kiểm thử Server Suite toàn diện** | `npm run test:server` → 12 test files passed, 96/96 tests passed (5.47s) | **PASS** |
| **Xác minh 10 bàn thực tế trong CSDL** | `npx tsx scripts/verify_reception_and_order.ts` → Đúng 10 bàn, 0 bàn ảo | **PASS** |
| **Xác minh tính đồng nhất tên khu vực** | 3 khu vực thống nhất 100% giữa DB, 2D Floor Plan, Filter, Đặt bàn | **PASS** |
| **Phân bổ sức chứa 2, 4, 8, 12 khách** | `TableCapacityEngine.checkCapacity` trả về Plan A với bàn đơn tối ưu | **PASS** |
| **Phân bổ sức chứa đoàn lớn 16 khách** | `TableCapacityEngine.checkCapacity` trả về Plan B tổ hợp ghép bàn liền kề | **PASS** |
| **Kiểm tra trùng lặp mã bàn CSDL** | `scripts/audit_duplicates.ts` → 0 mã bàn trùng lặp | **PASS** |
| **Kiểm tra trùng lặp tên khu vực** | `scripts/audit_duplicates.ts` → 0 khu vực trùng lặp | **PASS** |
| **Kiểm tra trùng lặp mã đặt bàn** | `scripts/audit_duplicates.ts` → 0 mã đặt bàn trùng lặp | **PASS** |
| **Kiểm tra trùng lặp tài khoản email** | `scripts/audit_duplicates.ts` → 0 email trùng lặp | **PASS** |
| **Khách chưa đăng nhập đặt bàn được** | Endpoint `POST /reservations` công khai, kiểm tra sức chứa và tạo lịch hẹn thành công | **PASS** |
| **Khách chưa đăng nhập không gọi món được** | Endpoint `POST /orders` từ chối 401 khi không có token; UI chặn gửi đơn | **PASS** |
| **Truy cập route `/order` và `/qr-order`** | Cả hai route đều ánh xạ thành công tới component Gọi món | **PASS** |
| **Đổi trạng thái bàn 1-click cho lễ tân** | API `PATCH /tables/:id/status` cập nhật trạng thái bàn và kích hoạt Socket.IO | **PASS** |

---

## 6. NHỮNG TRƯỜNG HỢP CHƯA THỂ KIỂM THỬ

1. **Máy in nhiệt POS vật lý (ESC/POS qua cổng USB/LAN)**:
   - Chưa kết nối phần cứng máy in nhiệt thực tế tại quầy thu ngân (hệ thống hiện xuất hóa đơn điện tử PDF/giao diện in trình duyệt).
   - *Đánh giá: `NOT VERIFIED` đối với thiết bị in vật lý (đã verified luồng phần mềm).*

2. **Camera quét mã QR trên điện thoại di động thực tế**:
   - Được kiểm thử toàn diện thông qua URL parameters (`/order?table=B03`) và browser routing; chưa thử nghiệm trên ống kính camera của thiết bị iOS/Android thực tế.
   - *Đánh giá: `NOT VERIFIED` đối với phần cứng camera di động (đã verified luồng URL và logic trang).*

---

## 7. CÁC BẢN GHI NGHI TRÙNG CẦN NGƯỜI DÙNG DUYỆT TRƯỚC KHI XÓA

Theo nguyên tắc bắt buộc không xóa dữ liệu phá hủy, hệ thống đã chạy script đối soát toàn diện:

1. **Bàn ăn (`RestaurantTable`)**:
   - **0 bản ghi trùng lặp**. Tất cả 10 bàn đều có mã duy nhất (`B01..B05`, `SV-01..SV-03`, `VIP-01`, `VIP-02`). Không cần xóa bất kỳ bàn nào.

2. **Khu vực (`Area`)**:
   - **0 bản ghi trùng lặp**. 3 khu vực phân định rõ ràng.

3. **Mã đặt bàn (`Reservation`)**:
   - **0 bản ghi trùng lặp**. Các mã `RES-*` hoàn toàn duy nhất.

4. **Tài khoản người dùng (`User`)**:
   - **0 bản ghi trùng lặp**. Toàn bộ email tài khoản duy nhất.

5. **Dữ liệu kiểm thử món ăn `ITEM-*`**:
   - Phát hiện **189 bản ghi món ăn có tiền tố `ITEM-`** (được tạo ra trong quá trình chạy bộ test tích hợp đồng thời và rollback của server).
   - **Hiện trạng xử lý an toàn:** Giao diện Thực đơn (`MenuPage.tsx`) và Gọi món (`QROrderPage.tsx`) đã áp dụng bộ lọc `!item.code.startsWith('ITEM-')` để ẩn hoàn toàn các món test này khỏi khách hàng, chỉ hiển thị 6 món ăn truyền thống đặc sắc thực tế của Hương Việt.
   - **Khuyến nghị:** Giữ nguyên trong CSDL để phục vụ các bài test tự động `npm run test:server` kiểm tra race condition/idempotency. Nếu người dùng muốn dọn dẹp môi trường sản xuất, cần phê duyệt xóa danh sách ID này riêng biệt.

---

## 8. CÁC RỦI RO CÒN LẠI VÀ BIỆN PHÁP KIỂM SOÁT

1. **Rủi ro mạng Socket.IO khi mất kết nối Internet**:
   - *Kiểm soát:* Hệ thống đã có cơ chế tự động reconnect và polling fallback để tải lại trạng thái bàn khi mạng phục hồi.

2. **Rủi ro người dùng nhập URL mã bàn cũ không tồn tại**:
   - *Kiểm soát:* Trang Gọi món đã có memo `isTableValid` phát hiện ngay bàn không tồn tại trong CSDL và hiển thị banner cảnh báo cùng nút quay về danh bạ bàn.

3. **Toàn vẹn cơ sở dữ liệu PostgreSQL**:
   - *Kiểm soát:* Không có migration phá hủy, không DROP/TRUNCATE. Toàn bộ dữ liệu nghiệp vụ, lịch sử đơn hàng và tài khoản được bảo toàn nguyên vẹn 100%.

---

## KẾT LUẬN

Nhiệm vụ kiểm tra và hoàn thiện toàn bộ **Sơ đồ bàn 2D** và chuyển đổi chức năng **Gọi món** của Nhà hàng Hương Việt đã hoàn thành xuất sắc với đầy đủ bằng chứng thực nghiệm, 96/96 bài test server passed, và frontend build thành công 100%.

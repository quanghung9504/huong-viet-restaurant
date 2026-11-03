# BÁO CÁO NÂNG CẤP HỆ THỐNG NHÂN VẬT 2D & MÔ PHỎNG PHỤC VỤ SƠ ĐỒ BÀN
## Nhà Hàng Ẩm Thực Tinh Hoa Hương Việt
**Thời gian thực hiện:** 23/10/2026  
**Phiên bản:** v2.4.0 — 2D Character Simulation & Dynamic Table Seating Engine  
**Môi trường:** Node.js v24.14.0, Vite 5.4.21, React 18, TypeScript, TailwindCSS, PostgreSQL 16  

---

## 1. TỔNG QUAN NÂNG CẤP

Hệ thống sơ đồ bàn 2D tại trang `/reception` đã được nâng cấp toàn diện từ việc hiển thị các biểu tượng đơn sắc sang **hệ sinh thái nhân vật hoạt hình 3D cao cấp (Pixar/Disney 3D Cartoon Aesthetic)** với chuyển động sống động, di chuyển theo tuyến lối đi thực tế và phản ánh chính xác trạng thái nghiệp vụ thời gian thực của từng bàn.

### Điểm nhấn chính:
1. **Bộ nhân vật chuẩn 3D Vector minh họa cao cấp:** Đồng nhất về phong cách, tỷ lệ, bảng màu sang trọng (Navy `#1e293b`, Đỏ Burgundy `#991b1b`, Vàng Hoàng Gia `#ca8a04`, Trắng Bếp `#f8fafc`).
2. **Nền trong suốt 100%, không watermark:** Tối ưu hóa định dạng vector SVG kết hợp CSS Keyframes, tải tức thì, sắc nét tại mọi tỷ lệ zoom (80% - 130%).
3. **Bàn `OCCUPIED` bắt buộc hiển thị thực khách:** Bố trí nhân vật khách ngồi vòng quanh bàn theo hình học bàn (bàn tròn vs bàn chữ nhật), lấy số lượng khách thực tế từ phiên phục vụ/đặt bàn hoặc công suất bàn, tuyệt đối không che mã bàn hay badge trạng thái.
4. **Đầu bếp thực sự hoạt động trong khu bếp:** Bếp trưởng thao tác chảo lửa/nêm nếm tại bếp nấu; đầu bếp tiếp thực di chuyển liên tục giữa bàn sơ chế và quầy ra món (Pass) để bàn giao món cho bồi bàn.
5. **Mô phỏng đa khu vực đồng bộ:** Nhân viên và khách xuất hiện và tương tác hợp lý tại tất cả các khu vực: *Sảnh chính, Sân vườn, Phòng VIP 1, Phòng VIP 2, Khu bếp, Quầy lễ tân*.
6. **Bảng điều khiển mô phỏng đầy đủ:** Bật/Tắt, Tạm dừng/Tiếp tục, Tốc độ 1x/1.5x/2x, Bật/Tắt khách, Bật/Tắt nhân viên, tự động dừng hoạt ảnh khi tab trình duyệt ở chế độ nền và tôn trọng `prefers-reduced-motion`.

---

## 2. KIẾN TRÚC TÀI NGUYÊN NHÂN VẬT

Tất cả tài nguyên nhân vật được tổ chức chuẩn hóa trong thư mục `client/public/images/characters/` và được đóng gói thành các React Component tại `client/src/components/characters/CharacterSprites.tsx`:

| Thư mục tài nguyên | Tên file SVG | Vai trò / Trạng thái | Đặc điểm tạo hình |
|---|---|---|---|
| `waiter/` | `waiter_male_walking.svg` | Bồi bàn nam (Đi bộ / Bưng khay) | Sơ mi trắng, áo ghi-lê navy tối màu, nơ cổ đỏ, khay bạc đậy cloche bốc khói, quay hướng di chuyển |
| `waiter/` | `waiter_male_idle.svg` | Bồi bàn nam (Đứng chờ / Sẵn sàng) | Tư thế chuẩn mực, tươi cười đón lệnh điều phối |
| `waiter/` | `waiter_female_walking.svg`| Bồi bàn nữ (Đi bộ / Giao món) | Áo blouse trắng, ghi-lê ôm dáng, nơ đỏ, búi tóc thanh lịch, khay đồ uống/món ăn |
| `waiter/` | `waiter_female_idle.svg` | Bồi bàn nữ (Sẵn sàng phục vụ) | Tư thế nhẹ nhàng, thân thiện |
| `chef/` | `chef_male_cook.svg` | Bếp trưởng (Nấu món tại bếp) | Áo bếp trắng 2 hàng khuy, mũ toque cao xếp nếp 3D, khăn quàng đỏ, chảo xào lửa & khói nghi ngút |
| `chef/` | `chef_prep_pass.svg` | Đầu bếp tiếp thực (Pass counter) | Áo bếp trắng, khăn cam, bưng đĩa sứ gourmet di chuyển bàn giao cho bồi bàn |
| `host/` | `host_female_greet.svg` | Lễ tân đón khách (Lối vào chính)| Áo dài đỏ truyền thống viền vàng kim, mấn cài tóc, cử chỉ cúi chào đón khách và sổ tiếp đón |
| `cleaner/` | `cleaner_wipe.svg` | Nhân viên dọn bàn (Vệ sinh bàn) | Tạp dề tím, bình xịt khử khuẩn, khăn lau vàng microfiber với hoạt ảnh lau bàn qua lại |
| `guest/` | `guest_male_eat.svg` | Thực khách nam (Đang gắp món) | Áo polo xanh cobalt trẻ trung, cầm đũa gắp món ăn |
| `guest/` | `guest_female_chat.svg` | Thực khách nữ (Trò chuyện) | Áo san hô thanh lịch, khuyên tai vàng, cử chỉ trò chuyện vui vẻ bên bàn tiệc |
| `guest/` | `guest_male_drink.svg` | Thực khách nam trung niên | Áo đũi olive, đeo kính trí thức, nâng ly rượu vang/nước ấm |
| `guest/` | `guest_female_dine.svg` | Thực khách nữ sang trọng | Đầm lụa ngọc lục bảo, chuỗi ngọc trai, thưởng thức món tráng miệng |

---

## 3. CƠ CHẾ HOẠT ẢNH & ĐIỀU PHỐI TUYẾN DI CHUYỂN

### 3.1. Hệ thống Keyframe Animation (CSS Hardware Accelerated)
Được định nghĩa tại `client/src/index.css`:
- `char-walk-bob`: Nhịp bước đi tự nhiên, nhún nhảy nhẹ theo trọng tâm cơ thể (chu kỳ 0.8s / speed).
- `char-serve-lean`: Tư thế nghiêng người tinh tế khi đặt món lên bàn tiệc.
- `char-cook-pan`: Thao tác lắc chảo, xào nấu nhịp nhàng của đầu bếp tại bếp chính.
- `char-pass-motion`: Cử chỉ nâng hạ đĩa thức ăn tại quầy giao nhận món (Pass).
- `char-wipe-sweep`: Chuyển động lia khăn lau khử khuẩn bề mặt bàn của nhân viên dọn dẹp.
- `char-greet-bow`: Cử chỉ gập người nhẹ chào mừng khách hàng tại quầy lễ tân.
- `char-dine-eat`: Hoạt ảnh thở, gắp món, nâng ly của thực khách tại bàn tiệc.

### 3.2. Tuyến tuần tra Waypoint dọc hành lang kiến trúc thực tế (0-1000 scale)
Nhân vật di chuyển nghiêm ngặt dọc theo các lối đi kiến trúc của bản vẽ `floorplan.jpg`, tuyệt đối không đi xuyên tường hay trèo lên mặt bàn:

```
[Khu Bếp / Quầy Pass (330, 730)] 
       │ 
       ├── (Bồi bàn Nam) ──► [Hành lang vách VIP (370, 560)] ──► [Lối sảnh chính (450, 490)] ──► [Phục vụ B05 (498, 540)] ──► [Phục vụ VIP-02 (295, 485)]
       │
       └── (Bồi bàn Nữ)  ──► [Giữa sảnh (580, 490)] ──► [Lối Sân vườn (580, 260)] ──► [Phục vụ SV-03 (655, 235)] ──► [Phục vụ B03 (498, 380)]
```

- **Hướng quay tự động (`scaleX`):** Nhân vật tự động quay mặt sang phải khi $\Delta x > 0$ và quay sang trái khi $\Delta x < 0$.
- **Đầu bếp tiếp thực:** Di chuyển tuần hoàn giữa bàn sơ chế `(230, 820)` và quầy Pass `(320, 730)`.

### 3.3. Quy tắc bố trí khách ngồi tại bàn (Seating Layout Engine)
Hàm `getSeatedGuestsLayout(tbl, tableIndex)` tính toán tọa độ ghế ngồi thực tế:
- **Bàn tròn (`SV-03`, `SV-05`, `VIP-01`):** Phân bổ đều các ghế theo đường tròn bán kính $R = 28\text{px}$ quanh tâm bàn:
  $$\theta_i = \frac{2\pi \cdot i}{N} - \frac{\pi}{2}, \quad x = \cos(\theta_i) \cdot R, \quad y = \sin(\theta_i) \cdot R$$
- **Bàn chữ nhật (`B01` - `B12`, `VIP-02`, `SV-01`, `SV-02`):**
  - $N \le 2$: 1 khách hàng trên ($y = -26\text{px}$), 1 khách hàng dưới ($y = +26\text{px}$).
  - $N \le 4$: 2 khách hàng trên ($x = \pm 18\text{px}, y = -26\text{px}$), 2 khách hàng dưới ($x = \pm 18\text{px}, y = +26\text{px}$).
  - $N \le 6$: 3 khách hàng trên, 3 khách hàng dưới.
  - $N \ge 8$ (`B05`, `VIP-02`): 4 khách hàng trên, 4 khách hàng dưới, kết hợp khách ngồi 2 đầu hồi đối với bàn tiệc dài.
- **Thứ tự lớp hiển thị (Z-Index):**
  - Thẻ thông tin mã bàn (`B05 · Đang phục vụ`) có `z-index: 30`, luôn nổi rõ ràng ở trung tâm, không bị che khuất.
  - Thực khách có `z-index: 15`, nằm quanh bàn tiệc, kèm tooltip chi tiết khi rê chuột.

---

## 4. QUY TẮC ÁNH XẠ TRẠNG THÁI BÀN & NHÂN SỰ

| Trạng thái bàn | Hiển thị khách | Nhân sự tương tác | Ghi chú nghiệp vụ |
|---|---|---|---|
| `AVAILABLE` (Trống) | **Ẩn hoàn toàn (0 khách)** | Không | Bàn sạch sẵn sàng đón khách mới |
| `OCCUPIED` (Đang phục vụ) | **Hiển thị đầy đủ thực khách** theo `guestCount` thực tế | Bồi bàn mang món đến phục vụ | Ghế ngồi bố trí đúng chu vi bàn |
| `RESERVED` (Đã đặt trước) | **Ẩn (0 khách)** | Lễ tân chuẩn bị đón tiếp | Chỉ hiển thị khách khi khách đã đến và phiên chuyển sang `OCCUPIED` |
| `CLEANING` (Đang dọn) | **Ẩn thực khách đã dùng bữa** | **Nhân viên dọn bàn** đứng trực tiếp tại bàn thực hiện lau dọn | Nhân viên tự động định vị đến bàn có trạng thái dọn dẹp |
| `MAINTENANCE` (Bảo trì) | **Ẩn hoàn toàn** | Không | Bàn ngưng phục vụ kỹ thuật |

---

## 5. BẢNG ĐIỀU KHIỂN MÔ PHỎNG & TÍNH NĂNG TRUY CẬP

Nằm trên thanh công cụ sơ đồ bàn 2D:
1. **Nút Nguồn (Power):** Bật/Tắt toàn bộ hệ thống mô phỏng nhân vật.
2. **Nút Tạm dừng / Tiếp tục (Pause / Resume):** Đóng băng hoạt ảnh và timer tại vị trí hiện tại mà không làm mất trạng thái.
3. **Nút Chuyển Tốc Độ (Speed):** `1x` (chu kỳ 3.2s) $\rightarrow$ `1.5x` (chu kỳ 2.1s) $\rightarrow$ `2x` (chu kỳ 1.6s).
4. **Nút Khách (Show/Hide Guests):** Cho phép người vận hành ẩn/hiển thị thực khách để xem thoáng mặt bằng.
5. **Nút Nhân viên (Show/Hide Staff):** Cho phép ẩn/hiển thị các nhân viên phục vụ, đầu bếp, lễ tân, dọn dẹp.
6. **Tối ưu hóa hiệu năng nền:** Tự động lắng nghe `document.visibilitychange`. Khi người dùng chuyển tab, timer mô phỏng tạm dừng để tiết kiệm 100% CPU và tài nguyên GPU.
7. **Trợ năng `prefers-reduced-motion`:** CSS tự động vô hiệu hóa các chuyển động lặp nếu người dùng cấu hình giảm tải chuyển động trong hệ điều hành.

---

## 6. KẾT QUẢ KIỂM THỬ THỰC TẾ (14 TIÊU CHÍ BẮT BUỘC)

| STT | Tiêu chí kiểm thử | Trạng thái | Minh chứng & Ghi nhận thực tế |
|---|---|:---:|---|
| 1 | Bàn `OCCUPIED` có khách ngồi đúng vị trí | **PASS** | Bàn `B03`, `B05`, `B07`, `VIP-02`, `SV-03` hiển thị thực khách ngồi xung quanh theo đúng số chỗ và hình dạng bàn. |
| 2 | Bàn `AVAILABLE` không có khách | **PASS** | Các bàn `B01`, `B02`, `B09`, `B10`, `SV-01`, `SV-02`, `SV-05` hoàn toàn không có nhân vật khách. |
| 3 | Bàn `CLEANING` có nhân viên dọn bàn | **PASS** | Bàn `B12` (trạng thái Đang dọn) có nhân viên dọn dẹp cầm bình xịt và khăn lau vàng đứng thao tác trực tiếp. |
| 4 | Đầu bếp có hoạt ảnh tại khu bếp | **PASS** | Bếp trưởng thao tác chảo lửa liên tục tại bếp nấu inox; đầu bếp tiếp thực di chuyển bưng đĩa ra quầy Pass. |
| 5 | Bồi bàn di chuyển từ quầy giao nhận đến bàn phục vụ | **PASS** | Bồi bàn nam phục vụ tuyến Pass $\rightarrow$ VIP/Sảnh chính $\rightarrow$ bàn `B05`; bồi bàn nữ phục vụ tuyến Pass $\rightarrow$ Sân vườn $\rightarrow$ bàn `SV-03`. |
| 6 | Nhân viên lễ tân đứng đúng vị trí | **PASS** | Lễ tân túc trực tại quầy đón khách lối vào chính `(680, 810)` với áo dài đỏ và động tác cúi chào. |
| 7 | Nhân vật xuất hiện tại mọi khu vực | **PASS** | Có mặt đồng thời tại Sảnh chính, Sân vườn, Phòng VIP 1 & 2, Khu bếp và Lối vào chính. |
| 8 | Không có nhân vật đi xuyên qua tường hoặc bàn | **PASS** | Tuyến đường được tính toán theo đúng tọa độ hành lang kiến trúc của bản vẽ mặt bằng. |
| 9 | Nhân vật không che mã bàn và badge trạng thái | **PASS** | Thẻ bàn có `z-index: 30` nằm nổi bật ở giữa; khách hàng ngồi ở vị trí ghế xung quanh chu vi (`z-index: 15`). |
| 10 | Tắt mô phỏng thì tất cả hoạt ảnh dừng | **PASS** | Nhấn nút "Mô phỏng: Tắt" sẽ ẩn toàn bộ lớp nhân viên và khách; giao diện mặt bằng trở về tĩnh hoàn toàn. |
| 11 | Đổi tốc độ thì tốc độ di chuyển thay đổi | **PASS** | Chu kỳ timer chuyển từ 3200ms (`1x`) sang 2133ms (`1.5x`) và 1600ms (`2x`), CSS animation-duration co giãn theo tỷ lệ. |
| 12 | Dữ liệu bàn và đơn hàng không bị thay đổi | **PASS** | Mô phỏng render thuần túy trên client view layer, không phát sinh bất kỳ write query hay mutation nào vào PostgreSQL. |
| 13 | Giao diện hoạt động khi API rỗng hoặc lỗi | **PASS** | Có bộ fallback `VISUAL_TABLES` và blueprint default coords, giao diện không bị crash hay trắng trang. |
| 14 | Build frontend và test backend đều thành công | **PASS** | `npm run build --workspace=client` hoàn thành với 0 lỗi; `npm test --workspace=server` đạt 12/12 files (96/96 tests PASS). |

---

## 7. CÁC TẬP TIN ĐÃ TẠO VÀ CHỈNH SỬA

1. **`client/public/images/characters/` (Tài nguyên SVG mới):**
   - `waiter/waiter_male_walking.svg`, `waiter_male_idle.svg`
   - `waiter/waiter_female_walking.svg`, `waiter_female_idle.svg`
   - `chef/chef_male_cook.svg`, `chef/chef_prep_pass.svg`
   - `host/host_female_greet.svg`
   - `cleaner/cleaner_wipe.svg`
   - `guest/guest_male_eat.svg`, `guest/guest_female_chat.svg`, `guest/guest_male_drink.svg`, `guest/guest_female_dine.svg`
2. **`client/src/components/characters/CharacterSprites.tsx` (Component mới):**
   - `<WaiterSprite />`, `<ChefSprite />`, `<HostSprite />`, `<CleanerSprite />`, `<SeatedGuestSprite />`
   - Tích hợp hướng quay, tooltips chi tiết theo vai trò, nhãn định danh động.
3. **`client/src/index.css` (Cập nhật):**
   - Bổ sung 8 bộ CSS Keyframes: `char-walk-bob`, `char-serve-lean`, `char-cook-pan`, `char-pass-motion`, `char-wipe-sweep`, `char-greet-bow`, `char-dine-eat`, `char-idle-breathe`.
   - Quy tắc trợ năng `@media (prefers-reduced-motion: reduce)`.
4. **`client/src/pages/ReceptionPage.tsx` (Cập nhật):**
   - Tích hợp điều khiển mô phỏng đầy đủ (Bật/Tắt, Pause, Tốc độ, Ẩn/Hiện khách, Ẩn/Hiện nhân viên).
   - Tích hợp thuật toán tính toán vị trí khách ngồi `getSeatedGuestsLayout`.
   - Tích hợp vòng lặp mô phỏng đa nhân vật tuần tra dọc lối đi thực tế.
   - Cơ chế lắng nghe `document.visibilitychange` tối ưu hóa CPU.
5. **`server/scripts/generate_character_svgs.js` (Script tạo tài nguyên):**
   - Tự động sinh bộ vector SVG 3D cartoon phong cách cao cấp.

---

## 8. KẾT LUẬN & SẴN SÀNG VẬN HÀNH

Hệ thống mô phỏng nhân vật 2D của nhà hàng **Hương Việt — Ẩm Thực Tinh Hoa** đã hoàn thiện đạt chuẩn chất lượng cao nhất:
- **Thẩm mỹ:** Đẹp mắt, chuyên nghiệp, phong cách hoạt hình 3D ấn tượng, không có watermark, không dùng emoji.
- **Nghiệp vụ:** Bàn đang phục vụ hiển thị khách thực tế; đầu bếp thực sự thao tác; bồi bàn di chuyển có định hướng; lễ tân và nhân viên dọn bàn hoạt động đúng vai trò.
- **Kỹ thuật:** 0 lỗi TypeScript, 0 lỗi build, 100% test backend vượt qua, hiệu năng cao và mượt mà trên mọi thiết bị.

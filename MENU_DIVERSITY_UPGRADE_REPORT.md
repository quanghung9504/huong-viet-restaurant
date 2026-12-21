# HƯƠNG VIỆT RMS — MENU DIVERSITY UPGRADE REPORT
# BÁO CÁO ĐA DẠNG HÓA DANH MỤC VÀ THỰC ĐƠN MÓN ĂN

**Ngày thực hiện:** 10/12/2026  
**Cơ sở dữ liệu áp dụng:** `restaurant_local_db` (Local UAT — đã xác minh `SELECT current_database()`)  
**Script nạp dữ liệu idempotent:** `server/scripts/seed_menu_diversity_local.ts`  
**Kết luận:** **PASS**

---

## 1. Số món trước triển khai

- **Danh mục trước triển khai:** `5` danh mục (`Khai vị`, `Món chính`, `Lẩu & Nướng`, `Tráng miệng`, `Đồ uống`).
- **Món ăn trước triển khai:** `12` món (`MNU-001` đến `MNU-012`), bảo toàn 100% mã món, giá bán và lịch sử hóa đơn/đơn hàng cũ.

---

## 2. Số món bổ sung

- **Số món thêm mới:** `81` món (`MNU-013` đến `MNU-093`), gồm `71` món ăn & tráng miệng và `10` đồ uống.
- **Tổng số món sau triển khai:** **`93` món** (`81` món ăn & tráng miệng + `12` đồ uống).
- **Tính idempotent:** Đã chạy lại script lần 2 xác nhận `added = 0`, tổng số giữ nguyên `93` món và `13` danh mục.

---

## 3. Số danh mục (13 danh mục — 0 danh mục rỗng)

| STT | Mã danh mục (`id`) | Tên danh mục | Slug | Số món |
|---:|---|---|---|---:|
| 1 | `cat-khai-vi` | Khai vị | `khai-vi` | 9 |
| 2 | `cat-mon-sup` | Món súp | `mon-sup` | 5 |
| 3 | `cat-mon-hap` | Món hấp | `mon-hap` | 6 |
| 4 | `cat-mon-chien` | Món chiên | `mon-chien` | 5 |
| 5 | `cat-mon-xao-kho` | Món xào & Kho | `mon-xao-kho` | 7 |
| 6 | `cat-mon-chinh` | Món chính | `mon-chinh` | 4 |
| 7 | `cat-mon-nuong` | Món nướng | `mon-nuong` | 6 |
| 8 | `cat-com-mi` | Cơm & Mì | `com-mi` | 8 |
| 9 | `cat-lau-nuong` | Lẩu & Nướng | `lau-nuong` | 8 |
| 10 | `cat-mon-chay` | Món chay | `mon-chay` | 8 |
| 11 | `cat-hai-san` | Hải sản | `hai-san` | 7 |
| 12 | `cat-trang-mieng` | Tráng miệng | `trang-mieng` | 8 |
| 13 | `cat-do-uong` | Đồ uống | `do-uong` | 12 |

---

## 4. Danh sách món đã thêm (`MNU-013` → `MNU-093`)

- **Khai vị (7 món mới):** `MNU-013` Gỏi ngó sen tôm thịt (115.000đ), `MNU-014` Gỏi bò bóp thấu (135.000đ), `MNU-015` Chả giò hải sản (105.000đ), `MNU-016` Nem nướng cuốn bánh tráng (110.000đ), `MNU-017` Khoai môn lệ phố (79.000đ), `MNU-018` Đậu hũ chiên sả (65.000đ), `MNU-019` Bánh khọt tôm (95.000đ).
- **Món súp (5 món):** `MNU-020` Súp cua trứng cút (75.000đ), `MNU-021` Súp hải sản (85.000đ), `MNU-022` Súp gà nấm (65.000đ), `MNU-023` Súp bí đỏ kem tươi (69.000đ), `MNU-024` Súp măng tây cua (89.000đ).
- **Món hấp (6 món):** `MNU-025` Cá hấp Hong Kong (245.000đ), `MNU-026` Tôm hấp bia (215.000đ), `MNU-027` Mực hấp gừng (195.000đ), `MNU-028` Nghêu hấp sả (115.000đ), `MNU-029` Gà hấp lá chanh (235.000đ), `MNU-030` Đậu hũ hấp nấm đông cô (95.000đ).
- **Món chiên (5 món):** `MNU-031` Cánh gà chiên nước mắm (125.000đ), `MNU-032` Sườn non chiên giòn (175.000đ), `MNU-033` Mực chiên giòn (165.000đ), `MNU-034` Tôm chiên hoàng kim (195.000đ), `MNU-035` Cá phi lê chiên xù (145.000đ).
- **Món xào & Kho (7 món):** `MNU-036` Bò lúc lắc khoai tây (215.000đ), `MNU-037` Bò xào bông cải (165.000đ), `MNU-038` Mực xào sa tế (185.000đ), `MNU-039` Rau muống xào tỏi (65.000đ), `MNU-040` Cải thìa xào nấm (79.000đ), `MNU-041` Ba chỉ kho tiêu (145.000đ), `MNU-042` Sườn non kho thơm (155.000đ).
- **Món nướng (6 món):** `MNU-043` Ba chỉ nướng riềng mẻ (165.000đ), `MNU-044` Bò nướng lá lốt (155.000đ), `MNU-045` Gà nướng muối ớt (215.000đ), `MNU-046` Tôm nướng phô mai (265.000đ), `MNU-047` Mực nướng sa tế (210.000đ), `MNU-048` Cá nướng giấy bạc (235.000đ).
- **Cơm & Mì (8 món):** `MNU-049` Cơm chiên cá mặn (135.000đ), `MNU-050` Cơm chiên bò lúc lắc (165.000đ), `MNU-051` Cơm gà xối mỡ (115.000đ), `MNU-052` Cơm sườn nướng (99.000đ), `MNU-053` Mì xào hải sản (145.000đ), `MNU-054` Mì xào bò (135.000đ), `MNU-055` Miến xào cua (185.000đ), `MNU-056` Bún bò Nam Bộ (105.000đ).
- **Lẩu (5 món mới):** `MNU-057` Lẩu thái hải sản (365.000đ), `MNU-058` Lẩu riêu cua bắp bò (355.000đ), `MNU-059` Lẩu gà lá é (295.000đ), `MNU-060` Lẩu cá kèo lá giang (315.000đ), `MNU-061` Lẩu cá thác lác khổ qua (325.000đ).
- **Món chay (8 món):** `MNU-062` Đậu hũ sốt nấm (89.000đ), `MNU-063` Nấm đùi gà nướng (95.000đ), `MNU-064` Rau củ kho quẹt chay (85.000đ), `MNU-065` Cơm chiên rau củ (95.000đ), `MNU-066` Mì xào rau nấm (95.000đ), `MNU-067` Gỏi ngó sen chay (89.000đ), `MNU-068` Canh rong biển đậu hũ (69.000đ), `MNU-069` Lẩu nấm chay (255.000đ).
- **Hải sản (7 món):** `MNU-070` Tôm rang muối (235.000đ), `MNU-071` Tôm sốt bơ tỏi (245.000đ), `MNU-072` Cua rang me (420.000đ), `MNU-073` Ghẹ hấp bia (385.000đ), `MNU-074` Nghêu xào bơ tỏi (135.000đ), `MNU-075` Sò điệp nướng mỡ hành (185.000đ), `MNU-076` Bạch tuộc nướng sa tế (195.000đ).
- **Tráng miệng (7 món mới):** `MNU-077` Chè sen long nhãn (49.000đ), `MNU-078` Rau câu dừa (39.000đ), `MNU-079` Flan caramel (42.000đ), `MNU-080` Sữa chua trái cây (52.000đ), `MNU-081` Trái cây theo mùa (65.000đ), `MNU-082` Bánh chuối hấp (45.000đ), `MNU-083` Kem dừa (59.000đ).
- **Đồ uống (10 món mới):** `MNU-084` Trà tắc mật ong (45.000đ), `MNU-085` Trà vải (55.000đ), `MNU-086` Nước ép cam (55.000đ), `MNU-087` Nước ép dưa hấu (49.000đ), `MNU-088` Nước ép ổi (49.000đ), `MNU-089` Sinh tố bơ (65.000đ), `MNU-090` Sinh tố xoài (59.000đ), `MNU-091` Coca-Cola (29.000đ), `MNU-092` Sprite (29.000đ), `MNU-093` Soda chanh (39.000đ).

---

## 5. Danh sách 9 món bị loại do trùng lặp

1. `Gỏi cuốn tôm thịt` — trùng `MNU-001` (Gỏi cuốn tôm thịt Hương Việt)
2. `Chả giò Hương Việt` — trùng `MNU-007` (Nem rán Hà Nội nấm hương)
3. `Cá kho tộ` — trùng `MNU-003` (Cá bống sông Trà kho tộ)
4. `Sườn nướng mật ong` — trùng `MNU-006` (Sườn non nướng mật ong)
5. `Cơm chiên hải sản` — trùng `MNU-008` (Cơm chiên hải sản gạo ST25)
6. `Chè khúc bạch` — trùng `MNU-009` (Chè khúc bạch hạnh nhân)
7. `Trà đào cam sả` — trùng `MNU-010` (Trà đào cam sả)
8. `Nước suối` — trùng `MNU-011` (Nước suối khoáng tinh khiết)
9. `Lẩu nấm chay` (xuất hiện ở cả nhóm Lẩu và Món chay trong đề xuất) — chỉ giữ 1 bản duy nhất (`MNU-069` thuộc `Món chay`, `isVegetarian = true`).

---

## 6. Phân bố giá bán (VND — Nhà hàng tầm trung TP.HCM)

- **Đồ uống:** 25.000đ – 65.000đ
- **Tráng miệng:** 39.000đ – 65.000đ
- **Khai vị & Súp:** 65.000đ – 135.000đ
- **Món chay:** 69.000đ – 255.000đ (Lẩu nấm chay)
- **Cơm & Mì / Xào & Kho / Chiên:** 65.000đ – 215.000đ
- **Hấp & Nướng:** 95.000đ – 265.000đ
- **Lẩu & Hải sản:** 135.000đ – 420.000đ (riêng đặc sản cũ `MNU-002` Bò Wagyu 480.000đ, `MNU-012` Tôm hùm bông 1.250.000đ giữ nguyên)

---

## 7. Hình ảnh

- **93/93 món có `imageUrl` hợp lệ (`MISSING_IMG = 0`, `DUP_CODES = 0`).**
- Không dùng ảnh logo; sử dụng bộ ảnh cục bộ `/images/dishes/*.jpg` kết hợp ảnh ẩm thực chuẩn độ phân giải cao.
- Giao diện `MenuPage.tsx` đã đồng bộ 100% với danh mục thật từ `/api/v1/menu/categories`.

---

## 8. BOM (Định mức nguyên liệu)

- **Không tạo BOM giả hoặc nguyên liệu giả.**
- 8 món cũ có BOM (`MNU-001`..`MNU-008`) giữ nguyên `RecipeItem`.
- 81 món bổ sung chưa cấu hình `RecipeItem`, hiển thị đúng trạng thái chưa cấu hình BOM trong trang Quản lý thực đơn (`/admin/menu`) để quản lý tự thiết lập khi có định mức thực tế.

---

## 9. Kiểm tra Order / KDS

- Tất cả 93 món tuân thủ đúng cấu trúc `MenuItem` (`id`, `code`, `basePrice`, `preparationMinutes`, `status = AVAILABLE`), tương thích hoàn toàn với `QROrderPage`, `WaiterPage` và `KitchenKDSPage` (snapshot tên & giá món khi tạo `OrderItem`).
- Lưu ý: Hệ thống hiện tại chưa có trường phân khu Bar/Kitchen trong `schema.prisma`, toàn bộ món giữ nguyên luồng KDS hiện hành theo nguyên tắc không thay đổi nghiệp vụ ngoài phạm vi Menu.

---

## 10. Kiểm tra Thanh toán & Hóa đơn cũ

- Không sửa đổi bất kỳ bản ghi `Order`, `OrderItem`, `Invoice`, `Payment` nào đã phát sinh trước đó.
- Giá bán các hóa đơn cũ giữ nguyên tuyệt đối 100%.

---

## 11. Database Safety

- Đã xác minh `SELECT current_database() = 'restaurant_local_db'` trước khi ghi.
- Kiểm tra Production `restaurant_db`: `numbackends = 0`, `tup_inserted = 0`, `tup_updated = 0`, `tup_deleted = 0` (**0 thao tác ghi**).

---

## 12. Regression

- Không sửa Prisma schema, không sửa Backend business logic (chỉ thêm script seed idempotent `server/scripts/seed_menu_diversity_local.ts` và đồng bộ danh mục động ở `MenuPage.tsx`).
- Toàn bộ API `/api/v1/menu/categories` (`13` danh mục) và `/api/v1/menu/items` (`93` món) trả về `200 OK`.

---

## 13. Kết luận

**PASS** — Thực đơn Hương Việt RMS trên `restaurant_local_db` đã được nâng cấp từ **12 món / 5 danh mục** lên **93 món / 13 danh mục** đa dạng, phân tầng giá hợp lý theo thị trường TP.HCM, đầy đủ hình ảnh, không trùng lặp, không tạo BOM giả và đảm bảo an toàn tuyệt đối cho dữ liệu cũ cũng như Production database.

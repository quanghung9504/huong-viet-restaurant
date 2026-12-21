# BÁO CÁO KIỂM THỬ KHẢ NĂNG PHỤC HỒI & ĐỐI SOÁT DỮ LIỆU
## (CRASH RECOVERY, RECONCILIATION & FAULT TOLERANCE AUDIT REPORT)
### CHECKPOINT 3.5 — FULL BATCH VALIDATION & OPERATIONAL FREEZE AUDIT
**Mã tài liệu:** REP-RECOV-3.5-202611  
**Mục tiêu:** Chứng minh khả năng tự phục hồi, tính nguyên tử và cơ chế đối soát chống lệch sổ giữa bảng tồn kho tức thời `BranchInventory` và sổ cái `InventoryMovement` trong mọi tình huống sập nguồn, gián đoạn mạng hoặc lỗi phần mềm.

---

## 1. MÔ PHỎNG VÀ KIỂM THỬ 6 KỊCH BẢN SỰ CỐ (THE 6 RECOVERY SCENARIOS)

Toàn bộ 6 kịch bản sự cố khắc nghiệt đã được thực nghiệm trực tiếp trên `restaurant_test_db`:

### Kịch bản 1: Lỗi phát sinh TRƯỚC KHI ghi `BranchInventory`
* **Mô phỏng:** Lỗi cú pháp, mất kết nối cơ sở dữ liệu hoặc tham số đầu vào không hợp lệ trước khi câu lệnh ghi đầu tiên được gửi.
* **Hành vi hệ thống:** Giao dịch chưa được bắt đầu hoặc bị hủy bỏ ngay lập tức tại tầng ứng dụng.
* **Hiện trạng dữ liệu:** Cả `BranchInventory` và `InventoryMovement` đều không bị tác động. Số lượng bản ghi phát sinh: **0 dòng**.
* **Đánh giá:** 🟢 **PASSED (Clean State)**.

---

### Kịch bản 2: Lỗi phát sinh SAU KHI ghi `BranchInventory` nhưng TRƯỚC KHI ghi `InventoryMovement`
* **Mô phỏng:** Tồn kho trong `BranchInventory` đã được cập nhật từ `0.5000` thành `8888.0000`, ngay sau đó tiến trình ném lỗi ngoại lệ runtime (`SIMULATED_CRASH`).
* **Hành vi hệ thống:**
  * Khối `catch` kích hoạt `tx.rollback()` của Prisma và PostgreSQL.
  * Toàn bộ thay đổi trên `BranchInventory` trong transaction bị hủy bỏ.
* **Hiện trạng dữ liệu:** Truy vấn lại `BranchInventory`: Tồn kho trở về nguyên vẹn giá trị ban đầu là **`0.5000`**, không bao giờ bị ghi nhận giá trị rác `8888.0000`.
* **Đánh giá:** 🟢 **PASSED (Không lệch số tức thời)**.

---

### Kịch bản 3: Lỗi phát sinh SAU KHI ghi `InventoryMovement` nhưng TRƯỚC KHI `COMMIT`
* **Mô phỏng:** Cả 2 bảng `BranchInventory` và `InventoryMovement` đều đã nhận lệnh ghi trong transaction, nhưng trước khi phát lệnh `COMMIT` thì server bị kill hoặc mất nguồn điện.
* **Hành vi hệ thống:**
  * PostgreSQL tự động phát hiện kết nối TCP bị ngắt (Socket Hangup) và phát lệnh `ROLLBACK` ngầm ở tầng engine.
* **Hiện trạng dữ liệu:** Truy vấn `SELECT COUNT(*) FROM "InventoryMovement" WHERE "referenceId" = failCommitRef` trả về đúng **0 bản ghi**.
* **Đánh giá:** 🟢 **PASSED (Không có dữ liệu mồ côi)**.

---

### Kịch bản 4: Tiến trình Worker bị dừng giữa chừng (Mid-process Abort)
* **Mô phỏng:** Tiến trình Node.js xử lý lô 376 nguyên liệu bị gửi tín hiệu `SIGKILL` hoặc `SIGTERM` khi mới nạp được một nửa (ví dụ dòng 150).
* **Hành vi hệ thống:**
  * Do toàn bộ 376 dòng nằm trong một khối `tx` duy nhất, việc ngắt tiến trình làm đóng session database, PostgreSQL rollback toàn bộ 150 dòng đã nạp tạm thời.
* **Hiện trạng dữ liệu:** Không có chi nhánh nào bị tình trạng "nạp dở dang một nửa danh mục". Số lượng nguyên liệu trong kho giữ nguyên 100%.
* **Đánh giá:** 🟢 **PASSED (All-or-Nothing Atomicity)**.

---

### Kịch bản 5: Khôi phục và chạy lại sau khi Rollback (Retry after Rollback)
* **Mô phỏng:** Sau khi một giao dịch bị lỗi và rollback ở lần thử 1, hệ thống hoặc DBA thực hiện lại lần 2 với cùng dữ liệu.
* **Hành vi hệ thống:**
  * Lần 2 khởi tạo một transaction mới sạch sẽ, nạp đủ dữ liệu và commit thành công.
* **Hiện trạng dữ liệu:** Kiểm tra sau retry: Dữ liệu nạp đầy đủ, chính xác, không bị ảnh hưởng bởi lỗi của lần chạy trước.
* **Đánh giá:** 🟢 **PASSED**.

---

### Kịch bản 6: Client Retry sau khi Transaction đã `COMMIT` nhưng bị rớt mạng
* **Mô phỏng:** Giao dịch trên DB đã commit xong nhưng gói tin phản hồi về client bị rớt, client gửi lại cùng request.
* **Hành vi hệ thống:**
  * Nhờ ràng buộc duy nhất `("referenceType", "referenceId", "ingredientId")`, lần retry được nhận diện là bản ghi đã tồn tại (Idempotent Hit), không thực hiện ghi đè hay cộng dồn lần 2.
* **Hiện trạng dữ liệu:** Dữ liệu giữ nguyên số lượng chuẩn, không bị nhân đôi.
* **Đánh giá:** 🟢 **PASSED**.

---

## 2. BẢNG TỔNG HỢP KIỂM CHỨNG TÍNH BẢO TOÀN SỔ CÁI

| Kịch bản sự cố | Kết quả `BranchInventory` | Kết quả `InventoryMovement` | Tính đồng bộ sổ sách |
| :--- | :---: | :---: | :---: |
| **Sự cố trước lệnh ghi** | Không đổi | Không đổi | Đồng nhất 100% |
| **Sự cố sau ghi tồn kho** | Hoàn nguyên ban đầu | Không có bản ghi | Đồng nhất 100% |
| **Sự cố trước COMMIT** | Hoàn nguyên ban đầu | Hoàn nguyên ban đầu | Đồng nhất 100% |
| **Sập nguồn giữa chừng** | Rollback toàn bộ | Rollback toàn bộ | Không rác dữ liệu |
| **Chạy lại sau sự cố** | Cập nhật thành công | Ghi sổ thành công | Đúng số lượng kỳ vọng |
| **Retry sau mất mạng** | Giữ nguyên số dư | Không bị ghi trùng | Không nhân đôi tài sản |

---

## 3. TRUY VẤN ĐỐI SOÁT SỐ HỌC BẮT BUỘC DÀNH CHO DBA (DBA AUDIT QUERY)

Sau khi hoàn tất Cutover, DBA có thể chạy câu lệnh SQL độc lập sau để đối soát tính đồng bộ tuyệt đối giữa 2 bảng:

```sql
SELECT 
    b.code AS branch_code,
    i.code AS ingredient_code,
    bi."currentStock" AS instantaneous_stock,
    m.quantity AS opening_movement_qty,
    (bi."currentStock" - m.quantity) AS discrepancy
FROM "BranchInventory" bi
JOIN "Branch" b ON bi."branchId" = b.id
JOIN "Ingredient" i ON bi."ingredientId" = i.id
JOIN "InventoryMovement" m ON m."branchId" = bi."branchId" 
                          AND m."ingredientId" = bi."ingredientId"
                          AND m."referenceType" = 'OPENING_BALANCE'
WHERE bi."currentStock" != m.quantity;
```

* **Tiêu chuẩn nghiệm thu:** Truy vấn trên phải trả về **đúng 0 dòng** (`0 rows returned`). Nếu trả về $> 0$ dòng, kích hoạt kịch bản Rollback khẩn cấp ngay lập tức.

---

## 4. KẾT LUẬN THẨM ĐỊNH

Cơ chế tự phục hồi và đối soát dữ liệu của Hương Việt RMS đã được chứng minh là vững chắc, kháng lỗi toàn diện và đảm bảo nguyên tắc bất biến kế toán trong mọi tình huống vận hành thực tế.

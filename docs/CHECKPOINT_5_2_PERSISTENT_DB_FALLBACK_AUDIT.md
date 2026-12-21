# CHECKPOINT 5.2 — KIỂM TOÁN CƠ CHẾ DỮ LIỆU BỀN VỮNG VÀ LOẠI BỎ FALLBACK
## (PERSISTENT DATABASE ENFORCEMENT & FALLBACK ELIMINATION AUDIT)
### HỆ THỐNG QUẢN LÝ NHÀ HÀNG & ĐẶT BÀN TRỰC TUYẾN HƯƠNG VIỆT RMS

**Dự án:** Hương Việt RMS  
**Giai đoạn:** Checkpoint 5.2 — Final Evidence Consolidation & Production Readiness Audit  
**Chế độ kiểm tra:** READ-ONLY CODE AUDIT & SAFETY VERIFICATION  
**Thời điểm thực hiện:** 30/11/2026  

---

## 1. NGUY CƠ TIỀM ẨN CỦA IN-MEMORY STORE VÀ SILENT FALLBACK

Trong các giai đoạn phát triển ban đầu (Prototyping), Hương Việt RMS có cấu trúc lưu trữ tạm trong bộ nhớ (`inMemoryDB`) để hỗ trợ chạy thử nghiệm nhanh khi chưa khởi động Docker PostgreSQL.

Tuy nhiên, trong môi trường sản xuất (Production) hoặc kiểm thử nghiệm thu (Acceptance Test):
- **Nguy cơ mất mát dữ liệu (Data Loss):** Nếu cơ sở dữ liệu gặp sự cố mất kết nối mạng và hệ thống âm thầm ghi vào bộ nhớ RAM, dữ liệu thanh toán và tồn kho sẽ biến mất vĩnh viễn khi restart tiến trình.
- **Nguy cơ che giấu lỗi kỹ thuật (Error Masking):** Việc nuốt lỗi (catch-and-swallow) và fallback âm thầm khiến các lỗi phân quyền, sai cú pháp SQL, hoặc vi phạm ràng buộc toàn vẹn không được phát hiện, tạo ra ảo tưởng rằng hệ thống đang vận hành bình thường.

Do đó, yêu cầu tối thượng của Checkpoint 5.x là **triệt tiêu hoàn toàn cơ chế Fallback âm thầm** khi hệ thống hoạt động ở chế độ Production hoặc Test.

---

## 2. KIỂM TOÁN CẤU HÌNH VÀ BỘ KHÓA BẢO VỆ TẠI `server/src/lib/prisma.ts`

### 2.1 Hàm xác định yêu cầu dữ liệu bền vững (`isPersistentDatabaseRequired`)
```typescript
// server/src/lib/prisma.ts (Lines 79-81)
export function isPersistentDatabaseRequired(): boolean {
  return process.env.REQUIRE_PERSISTENT_DB === 'true' || process.env.NODE_ENV === 'production';
}
```
- Khi `NODE_ENV === 'production'` hoặc biến môi trường `REQUIRE_PERSISTENT_DB === 'true'`, hệ thống kích hoạt chế độ nghiêm ngặt: Mọi giao dịch bắt buộc phải được ghi nhận thành công trên đĩa vật lý của PostgreSQL.

### 2.2 Hàm kiểm tra kết nối khi khởi động (`checkDatabaseConnection`)
```typescript
// server/src/lib/prisma.ts (Lines 103-118)
export async function checkDatabaseConnection(): Promise<boolean> {
  const online = await isDatabaseOnline(true);
  const isTest = isTestEnvironment();

  if (!online) {
    if (isPersistentDatabaseRequired() || isTest) {
      logger.error(
        '❌ KHỞI ĐỘNG THẤT BẠI: Cơ sở dữ liệu PostgreSQL không khả dụng. Không thể tiếp tục trong môi trường Production/Test.'
      );
      throw new Error('Database connection failed: PostgreSQL unreachable');
    }
    logger.warn('⚠️ Chưa thể kết nối PostgreSQL... Kích hoạt In-Memory Mock Store (Chế độ Development).');
    return false;
  }
  ...
}
```
- **Đánh giá:** Nếu database không khả dụng, tiến trình trong môi trường Production hoặc Test sẽ **dừng hoạt động ngay lập tức (Crash early)**, tuyệt đối không âm thầm chuyển sang mock store.

### 2.3 Khóa chặn cưỡng chế (`assertPersistentDatabaseAvailable`)
```typescript
// server/src/lib/prisma.ts (Lines 159-165)
export function assertPersistentDatabaseAvailable(): void {
  if (isPersistentDatabaseRequired()) {
    throw new Error(
      'Hệ thống đang hoạt động ở chế độ bảo toàn dữ liệu bền vững (Production). Giao dịch bị từ chối do cơ sở dữ liệu PostgreSQL không khả dụng.'
    );
  }
}
```

---

## 3. KIỂM TOÁN CƠ CHẾ BẮT VÀ NÉM LỖI (CATCH / RE-THROW) TẠI CÁC DỊCH VỤ CỐT LÕI

### 3.1 Phân hệ Đơn hàng & Bếp (`server/src/modules/orders/order.service.ts`)
Kiểm toán xử lý ngoại lệ trong hàm cập nhật trạng thái món `updateOrderItemStatus`:
```typescript
// server/src/modules/orders/order.service.ts (Lines 539-553)
} catch (err: any) {
  if (
    err instanceof NotFoundError ||
    err instanceof BadRequestError ||
    err instanceof ForbiddenError
  )
    throw err;

  if (isPersistentDatabaseRequired()) {
    logger.error('Lỗi cập nhật món ăn trên cơ sở dữ liệu bền vững: ' + err.message);
    throw new Error(
      'Chế độ bảo đảm dữ liệu bền vững (Production): Giao dịch cập nhật món bị từ chối do cơ sở dữ liệu không khả dụng.'
    );
  }
  logger.warn('Prisma update order item fallback: ' + err.message);
}
```
- **Phân tích:**
  1. Toàn bộ các ngoại lệ nghiệp vụ (`NotFoundError`, `BadRequestError`, `ForbiddenError`) được ném trực tiếp ra ngoài (`throw err`), không bị nuốt.
  2. Nếu gặp lỗi database thật trong môi trường Production/Persistent, hệ thống ném ngoại lệ dừng giao dịch thay vì chuyển sang sửa RAM.

### 3.2 Phân hệ Quản lý Kho & Kiểm kê (`server/src/modules/inventory/stocktake.service.ts`)
- Toàn bộ 100% logic của `StocktakeService` (tạo phiếu, cập nhật số đếm, kiểm soát 4 mắt, chốt sổ POSTED) được viết trực tiếp trên nền tảng Prisma Transaction (`prisma.$transaction`) và PostgreSQL Advisory Lock.
- **Không tồn tại bất kỳ dòng mã fallback in-memory nào trong phân hệ kiểm kê kho.**

### 3.3 Phân hệ Hóa đơn & Thanh toán (`server/src/modules/invoices/invoice.service.ts`)
- Logic thanh toán tiền mặt và cổng trực tuyến thực hiện khóa dòng hóa đơn `SELECT ... FOR UPDATE`.
- Khi xảy ra lỗi trùng lặp idempotency hoặc sai số dư, các ngoại lệ `ConflictError`, `BadRequestError`, `ForbiddenError` được chuyển tiếp đầy đủ về middleware trung tâm để trả mã phản hồi tương ứng về cho Client.

---

## 4. KẾT LUẬN KIỂM TOÁN DỮ LIỆU BỀN VỮNG

| Tiêu chí kiểm toán | Trạng thái kỹ thuật | Đánh giá an toàn |
| :--- | :---: | :--- |
| Triệt tiêu Silent Fallback trong Production | **HOÀN TẤT 100%** | Ngăn chặn hoàn toàn thất thoát dữ liệu sang RAM |
| Bảo toàn ngoại lệ nghiệp vụ (Re-throw) | **HOÀN TẤT 100%** | 400, 401, 403, 404, 409 được giữ nguyên vẹn |
| Khóa dừng khẩn cấp khi mất kết nối DB | **HOÀN TẤT 100%** | Backend từ chối khởi động nếu thiếu PostgreSQL |
| Tính toàn vẹn của sổ cái kiểm kê kho | **HOÀN TẤT 100%** | Hoàn toàn lưu trữ bền vững trên PostgreSQL 16 |

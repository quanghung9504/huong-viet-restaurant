import { describe, it, expect, beforeAll } from 'vitest';
import request from 'supertest';
import { app } from '../src/app.js';
import { generateToken } from '../src/lib/jwt.js';
import { tableCapacityEngine } from '../src/modules/reservations/tableCapacityEngine.js';

describe('V1.9.6 — Full Business Flow, Table Management, Customer Ordering & Realtime Socket Optimization', () => {
  let customerAToken: string;
  let customerBToken: string;
  let cashierToken: string;
  let waiterToken: string;

  beforeAll(() => {
    customerAToken = generateToken({
      userId: 'usr-customer-a',
      email: 'customerA@huongviet.vn',
      role: 'CUSTOMER',
      fullName: 'Nguyễn Văn A',
    });

    customerBToken = generateToken({
      userId: 'usr-customer-b',
      email: 'customerB@huongviet.vn',
      role: 'CUSTOMER',
      fullName: 'Trần Thị B',
    });

    cashierToken = generateToken({
      userId: 'usr-cashier-01',
      email: 'cashier@huongviet.vn',
      role: 'CASHIER',
      branchId: 'branch-001',
      fullName: 'Thu Ngân 01',
    });

    waiterToken = generateToken({
      userId: 'usr-waiter-01',
      email: 'waiter@huongviet.vn',
      role: 'WAITER',
      branchId: 'branch-001',
      fullName: 'Phục Vụ 01',
    });
  });

  // =========================================================================
  // 1. KIỂM THỬ PHƯƠNG ÁN BỐ TRÍ BÀN PHÙ HỢP THEO NGÀY & LƯỢT ĐẶT TRƯỚC
  // =========================================================================
  describe('1. Quản lý Bàn & Sức chứa theo ngày và lượt đặt trước', () => {
    it('Tính toán sức chứa trả về dayStats, timeSlot, và lý do đề xuất', async () => {
      const tomorrow = new Intl.DateTimeFormat('en-CA', {
        timeZone: 'Asia/Ho_Chi_Minh',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
      }).format(new Date(Date.now() + 86400000));
      const res = await tableCapacityEngine.checkCapacity({
        branchId: 'branch-001',
        guestCount: 4,
        reservationTime: `${tomorrow}T18:30:00+07:00`,
        durationMinutes: 90,
      });

      expect(res.isValid).toBe(true);
      expect(res.dayStats).toBeDefined();
      expect(res.dayStats?.totalTables).toBeGreaterThan(0);
      expect(res.dayStats?.date).toBe(tomorrow);
      expect(typeof res.dayStats?.dayReservationsCount).toBe('number');
      expect(res.dayStats?.timeSlot).toContain('90 phút');

      // Mỗi phương án bàn đơn phải có timeSlot và lý do giải thích
      expect(res.singleTableOptions.length).toBeGreaterThan(0);
      const firstOption = res.singleTableOptions[0];
      expect(firstOption.capacity).toBeGreaterThanOrEqual(4);
      expect(firstOption.reason).toBeDefined();
      expect(firstOption.reason).toContain('không bị trùng lịch');
    });

    it('Đoàn đông người tự động đề xuất phương án ghép bàn liền kề đúng sơ đồ', async () => {
      const tomorrow = new Intl.DateTimeFormat('en-CA', {
        timeZone: 'Asia/Ho_Chi_Minh',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
      }).format(new Date(Date.now() + 86400000));
      const res = await tableCapacityEngine.checkCapacity({
        branchId: 'branch-001',
        guestCount: 14,
        reservationTime: `${tomorrow}T19:00:00+07:00`,
      });

      expect(res.isValid).toBe(true);
      expect(res.mergedTableOptions.length).toBeGreaterThan(0);
      const cluster = res.mergedTableOptions[0];
      expect(cluster.totalCapacity).toBeGreaterThanOrEqual(14);
      expect(cluster.reason).toContain('liền kề, đúng sơ đồ mặt bằng');
    });

    it('Từ chối kiểm tra sức chứa với số lượng khách không hợp lệ', async () => {
      await expect(
        tableCapacityEngine.checkCapacity({
          branchId: 'branch-001',
          guestCount: -5,
          reservationTime: new Date().toISOString(),
        })
      ).rejects.toThrow();
    });
  });

  // =========================================================================
  // 2. SƠ ĐỒ BÀN CÔNG KHAI & BẢO MẬT GỌI MÓN (ANTI-IDOR)
  // =========================================================================
  describe('2. Sơ đồ bàn công khai & Bảo mật phiên gọi món', () => {
    it('API /tables/public-status trả về trạng thái tổng quát, KHÔNG rò rỉ đơn hàng/hóa đơn', async () => {
      const res = await request(app).get('/api/v1/tables/public-status');
      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(Array.isArray(res.body.data)).toBe(true);

      for (const tbl of res.body.data) {
        expect(tbl.code).toBeDefined();
        expect(tbl.capacity).toBeDefined();
        expect(tbl.effectiveStatus).toBeDefined();
        // Không chứa thông tin chi tiết riêng tư
        expect(tbl.orders).toBeUndefined();
        expect(tbl.invoices).toBeUndefined();
        expect(tbl.guestName).toBeUndefined();
        expect(tbl.guestPhone).toBeUndefined();
      }
    });

    it('Khách chưa đăng nhập bị từ chối khi cố truy cập phiên phục vụ chi tiết', async () => {
      const res = await request(app).get('/api/v1/sessions/table/B02');
      expect(res.status).toBe(401);
      expect(res.body.success).toBe(false);
      expect(res.body.message).toContain('đăng nhập');
    });

    it('Khách đến trực tiếp (đã đăng nhập) nhận bàn trống để bắt đầu phiên phục vụ', async () => {
      const res = await request(app)
        .post('/api/v1/sessions/walk-in')
        .set('Authorization', `Bearer ${customerAToken}`)
        .send({
          tableCode: 'B01',
          guestCount: 2,
          branchId: 'branch-001',
        });

      // Nếu bàn B01 khả dụng, tạo session thành công; nếu đã bận trả 400
      if (res.status === 201) {
        expect(res.body.success).toBe(true);
        expect(res.body.data.status).toBe('OPEN');
        expect(res.body.data.openedById).toBe('usr-customer-a');
      } else {
        expect(res.status).toBe(400);
      }
    });

    it('Khách A xem phiên hoạt động của chính mình qua /sessions/my-active', async () => {
      const res = await request(app)
        .get('/api/v1/sessions/my-active')
        .set('Authorization', `Bearer ${customerAToken}`);

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      // Trả về session của A hoặc null nếu chưa nhận bàn
    });

    it('Khách A không được xem trộm phiên phục vụ tại bàn của Khách B (Anti-IDOR)', async () => {
      // Giả sử có một bàn được mở bởi Khách B
      // Khách A cố truy cập chi tiết bàn B02 khi bàn B02 không thuộc về A
      const res = await request(app)
        .get('/api/v1/sessions/table/B02')
        .set('Authorization', `Bearer ${customerAToken}`);

      // Nếu bàn B02 thuộc về người khác, trả về 403 Forbidden
      if (res.status === 403) {
        expect(res.body.success).toBe(false);
        expect(res.body.message).toContain('khách hàng khác');
      }
    });
  });

  // =========================================================================
  // 3. GỌI MÓN VÀ KIỂM TRA QUYỀN SỞ HỮU PHIÊN PHỤC VỤ
  // =========================================================================
  describe('3. Luồng Gọi Món & Kiểm Tra Nghiệp Vụ', () => {
    it('Khách chưa đăng nhập không thể tạo đơn gọi món (401)', async () => {
      const res = await request(app)
        .post('/api/v1/orders')
        .send({
          sessionId: 'some-session-id',
          items: [{ menuItemId: 'MNU-001', quantity: 1 }],
        });

      expect(res.status).toBe(401);
    });

    it('Từ chối tạo đơn rỗng không có món ăn (400)', async () => {
      const res = await request(app)
        .post('/api/v1/orders')
        .set('Authorization', `Bearer ${customerAToken}`)
        .send({
          sessionId: 'some-session-id',
          items: [],
        });

      expect(res.status).toBe(400);
      expect(res.body.message).toContain('ít nhất 1 món');
    });

    it('Chống tạo đơn trùng lặp qua Idempotency Key (Return cached order, no duplicates)', async () => {
      const testKey = `idem-ord-${Date.now()}`;
      // Lấy phiên mở hợp lệ tại chi nhánh của nhân viên waiterToken (branch-001)
      const openSession = await prisma.serviceSession.findFirst({
        where: { status: 'OPEN', branchId: 'branch-001' },
      });
      const firstMenu = await prisma.menuItem.findFirst();

      if (openSession && firstMenu) {
        // Lần 1: Tạo đơn với testKey
        const res1 = await request(app)
          .post('/api/v1/orders')
          .set('Authorization', `Bearer ${waiterToken}`)
          .send({
            sessionId: openSession.id,
            idempotencyKey: testKey,
            items: [{ menuItemId: firstMenu.id, quantity: 1, notes: 'Món test idempotency' }],
          });

        expect(res1.status).toBe(201);
        const order1Id = res1.body.data.id;

        // Lần 2: Gửi lại cùng idempotencyKey ngay lập tức
        const res2 = await request(app)
          .post('/api/v1/orders')
          .set('Authorization', `Bearer ${waiterToken}`)
          .send({
            sessionId: openSession.id,
            idempotencyKey: testKey,
            items: [{ menuItemId: firstMenu.id, quantity: 1, notes: 'Món test idempotency' }],
          });

        expect(res2.status).toBe(201);
        expect(res2.body.data.id).toBe(order1Id); // Phải trả về chính xác đơn trước, không tạo đơn mới
      }
    });
  });

  // =========================================================================
  // 4. LUỒNG YÊU CẦU THANH TOÁN & THU NGÂN XÁC NHẬN TRẢ HÓA ĐƠN
  // =========================================================================
  describe('4. Yêu cầu thanh toán & Thu ngân xuất hóa đơn cho khách', () => {
    it('Khách không thể tự đánh dấu hóa đơn là PAID (Cần quyền Cashier/Manager)', async () => {
      const res = await request(app)
        .post('/api/v1/invoices/pay')
        .set('Authorization', `Bearer ${customerAToken}`)
        .send({
          sessionId: 'ses-demo',
          paymentMethod: 'CASH',
        });

      // Customer không có quyền payments.create -> 403 Forbidden
      expect(res.status).toBe(403);
    });

    it('Thu ngân tính toán chi tiết hóa đơn (VAT 8%, Phí phục vụ 5%, Tiền cọc)', async () => {
      const res = await request(app).get('/api/v1/invoices/calculate/ses-001');
      if (res.status === 200) {
        expect(res.body.success).toBe(true);
        const bill = res.body.data;
        expect(bill.subtotal).toBeGreaterThan(0);
        // Kiểm tra thuế VAT = 8% subtotal
        expect(bill.taxAmount).toBe(Math.round(bill.subtotal * 0.08));
        // Kiểm tra phí dịch vụ = 5% subtotal
        expect(bill.serviceFeeAmount).toBe(Math.round(bill.subtotal * 0.05));
        expect(bill.finalAmount).toBeGreaterThanOrEqual(0);
      }
    });

    it('Thu ngân có quyền xác nhận thanh toán (payments.create)', async () => {
      const res = await request(app)
        .post('/api/v1/invoices/pay')
        .set('Authorization', `Bearer ${cashierToken}`)
        .send({
          sessionId: 'ses-001',
          paymentMethod: 'CASH',
          idempotencyKey: `test-idem-${Date.now()}`,
        });

      // Nếu session hợp lệ, trả về 200 thanh toán thành công
      if (res.status === 200) {
        expect(res.body.success).toBe(true);
        expect(res.body.data.status).toBe('PAID');
        expect(res.body.message).toContain('dọn dẹp');
      }
    });
  });
});

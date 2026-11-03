import { describe, it, expect, beforeAll } from 'vitest';
import request from 'supertest';
import { app } from '../src/app.js';
import { prisma } from '../src/lib/prisma.js';
import { tableCapacityEngine } from '../src/modules/reservations/tableCapacityEngine.js';
import jwt from 'jsonwebtoken';

describe('Table Capacity Engine & Smart Merging Module (Phân bổ bàn & Ghép bàn thông minh)', () => {
  let managerToken: string;
  let customerToken: string;

  beforeAll(() => {
    const secret = process.env.JWT_SECRET || 'fallback-secret-for-dev-only-change-in-production';
    managerToken = jwt.sign(
      {
        userId: 'test-manager-capacity',
        email: 'manager@huongviet.com',
        role: 'MANAGER',
        branchId: 'branch-001',
      },
      secret,
      { expiresIn: '1h' }
    );

    customerToken = jwt.sign(
      {
        userId: 'test-customer-capacity',
        email: 'customer@huongviet.com',
        role: 'CUSTOMER',
      },
      secret,
      { expiresIn: '1h' }
    );
  });

  it('1. Đặt bàn cho 2 người: Đề xuất Phương án A (Bàn đơn tối ưu B01 2 chỗ)', async () => {
    const targetTime = new Date(Date.now() + 86400000 * 30).toISOString();
    const result = await tableCapacityEngine.checkCapacity({
      branchId: 'branch-001',
      guestCount: 2,
      reservationTime: targetTime,
    });

    expect(result.isValid).toBe(true);
    expect(result.planType).toBe('A');
    expect(result.singleTableOptions.length).toBeGreaterThan(0);
    // Bàn đơn nhỏ nhất được ưu tiên hàng đầu
    expect(result.singleTableOptions[0].capacity).toBeGreaterThanOrEqual(2);
  });

  it('2. Đặt bàn cho 4 người: Đề xuất Phương án A (Bàn đơn 4 chỗ B02/B03/SV-01)', async () => {
    const targetTime = new Date(Date.now() + 86400000 * 31).toISOString();
    const result = await tableCapacityEngine.checkCapacity({
      branchId: 'branch-001',
      guestCount: 4,
      reservationTime: targetTime,
    });

    expect(result.isValid).toBe(true);
    expect(result.planType).toBe('A');
    expect(result.singleTableOptions.some((t) => t.capacity >= 4)).toBe(true);
  });

  it('3. Đặt bàn cho 8 người: Có thể chọn bàn VIP-01 (8 chỗ) hoặc ghép cụm B02 + B03 (8 chỗ)', async () => {
    const targetTime = new Date(Date.now() + 86400000 * 32).toISOString();
    const result = await tableCapacityEngine.checkCapacity({
      branchId: 'branch-001',
      guestCount: 8,
      reservationTime: targetTime,
    });

    expect(result.isValid).toBe(true);
    // Có cả lựa chọn bàn đơn đủ chỗ và lựa chọn ghép bàn liền kề
    expect(result.mergedTableOptions.length).toBeGreaterThan(0);
    expect(result.mergedTableOptions.some((m) => m.totalCapacity >= 8)).toBe(true);
  });

  it('4. Đặt bàn cho 12 người: Đề xuất bàn VIP-02 (12 chỗ) hoặc ghép B02 + B05 (12 chỗ)', async () => {
    const targetTime = new Date(Date.now() + 86400000 * 33).toISOString();
    const result = await tableCapacityEngine.checkCapacity({
      branchId: 'branch-001',
      guestCount: 12,
      reservationTime: targetTime,
    });

    expect(result.isValid).toBe(true);
    const hasSingle12 = result.singleTableOptions.some((t) => t.capacity >= 12);
    const hasMerged12 = result.mergedTableOptions.some((m) => m.totalCapacity >= 12);
    expect(hasSingle12 || hasMerged12).toBe(true);
  });

  it('5. Đặt bàn cho 20 người: Đề xuất liên thông ghép 2 phòng VIP (VIP-01 + VIP-02 = 20 chỗ) hoặc ghép cụm đại tiệc Sảnh Trệt', async () => {
    const targetTime = new Date(Date.now() + 86400000 * 34).toISOString();
    const result = await tableCapacityEngine.checkCapacity({
      branchId: 'branch-001',
      guestCount: 20,
      reservationTime: targetTime,
    });

    expect(result.isValid).toBe(true);
    // Bắt buộc phải dùng phương án ghép bàn vì không bàn đơn nào quá 12 chỗ
    expect(result.planType).toBe('B');
    expect(result.mergedTableOptions.some((m) => m.totalCapacity >= 20)).toBe(true);
  });

  it('6. API GET /api/v1/reservations/capacity-check trả về đúng cấu trúc và gợi ý', async () => {
    const targetTime = new Date(Date.now() + 86400000 * 35).toISOString();
    const res = await request(app)
      .get('/api/v1/reservations/capacity-check')
      .query({
        branchId: 'branch-001',
        guestCount: 6,
        reservationTime: targetTime,
      });

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.guestCount).toBe(6);
    expect(res.body.data.depositRequired).toBe(true); // >= 6 khách yêu cầu cọc
    expect(res.body.data.depositAmount).toBe(200000);
  });

  it('7. Quản lý có thể cập nhật vị trí tọa độ bàn qua PATCH /api/v1/tables/layout/positions', async () => {
    const listRes = await request(app).get('/api/v1/tables');
    const firstTable = listRes.body.data[0];

    const patchRes = await request(app)
      .patch('/api/v1/tables/layout/positions')
      .set('Authorization', `Bearer ${managerToken}`)
      .send({
        positions: [
          {
            id: firstTable.id,
            positionX: 420,
            positionY: 550,
          },
        ],
      });

    expect(patchRes.status).toBe(200);
    expect(patchRes.body.success).toBe(true);
    expect(patchRes.body.data.some((t: any) => t.id === firstTable.id && t.positionX === 420)).toBe(true);
  });

  it('8. Từ chối khách hàng thường cập nhật vị trí mặt bằng (403 Forbidden)', async () => {
    const patchRes = await request(app)
      .patch('/api/v1/tables/layout/positions')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({
        positions: [{ id: 'any-id', positionX: 100, positionY: 100 }],
      });

    expect(patchRes.status).toBe(403);
  });

  it('9. Tính nhất quán: Tổng sức chứa nhóm bàn ghép luôn strictly bằng tổng sức chứa thực tế các bàn thành viên', async () => {
    const targetTime = new Date(Date.now() + 86400000 * 36).toISOString();
    const result = await tableCapacityEngine.checkCapacity({
      branchId: 'branch-001',
      guestCount: 6,
      reservationTime: targetTime,
    });

    expect(result.mergedTableOptions.length).toBeGreaterThan(0);
    for (const cluster of result.mergedTableOptions) {
      const calculatedSum = cluster.tables.reduce((sum, t) => sum + t.capacity, 0);
      expect(cluster.totalCapacity).toBe(calculatedSum);
    }

    // Kiểm tra cụ thể tổ hợp B01 (2 chỗ) + B02 (4 chỗ)
    const b01_b02 = result.mergedTableOptions.find((m) =>
      m.tableCodes.includes('B01') && m.tableCodes.includes('B02') && m.tableCodes.length === 2
    );
    if (b01_b02) {
      expect(b01_b02.totalCapacity).toBe(6); // 2 + 4 = 6 (KHÔNG ĐƯỢC là 8)
    }
  });

  it('10. Cơ chế chống đặt trùng: Ngăn chặn tuyệt đối xung đột chuỗi con (ID 12 không nhầm với 112)', async () => {
    const { isTableOccupiedInReservations } = await import(
      '../src/modules/reservations/reservation.service.js'
    );

    const mockReservations = [
      {
        id: 'res-cluster-1',
        tableId: 'tbl-main',
        mergedTableIds: JSON.stringify(['112', '113', '114']),
      },
    ];

    // ID '12' là chuỗi con của '112', nhưng KHÔNG được xem là trùng!
    const conflict12 = isTableOccupiedInReservations('12', mockReservations);
    expect(conflict12).toBe(false);

    // ID '112' đúng chính xác thì PHẢI được nhận diện là trùng!
    const conflict112 = isTableOccupiedInReservations('112', mockReservations);
    expect(conflict112).toBe(true);

    // ID '115' không có trong danh sách thì KHÔNG trùng!
    const conflict115 = isTableOccupiedInReservations('115', mockReservations);
    expect(conflict115).toBe(false);
  });
});

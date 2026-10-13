import { describe, it, expect } from 'vitest';
import { reservationService } from '../src/modules/reservations/reservation.service.js';

describe('Reservation System & Conflict Detection (Nghiệp vụ Đặt bàn & Chống xung đột)', () => {
  it('Từ chối đặt bàn nếu thời gian ở trong quá khứ', async () => {
    const pastTime = new Date(Date.now() - 3600 * 1000 * 24).toISOString();
    await expect(
      reservationService.createReservation({
        branchId: 'branch-001',
        guestName: 'Nguyễn Văn Test',
        guestPhone: '0901234567',
        guestCount: 4,
        reservationTime: pastTime,
        durationMinutes: 90,
      })
    ).rejects.toThrow('Không thể đặt bàn vào thời điểm trong quá khứ');
  });

  it('Tạo đặt bàn hợp lệ trong tương lai thành công và sinh mã RES-XXXX', async () => {
    const futureTime = new Date(Date.now() + 3600 * 1000 * 48).toISOString();
    const result = await reservationService.createReservation({
      branchId: 'branch-001',
      guestName: 'Trần Thị Hằng',
      guestPhone: '0912345678',
      guestCount: 4,
      reservationTime: futureTime,
      durationMinutes: 90,
    });

    expect(result).toBeDefined();
    expect(result.reservationCode).toMatch(/^RES-\d{6}-\d{4}$/);
    expect(result.guestCount).toBe(4);
    expect(result.status).toBe('CONFIRMED');
  });
});

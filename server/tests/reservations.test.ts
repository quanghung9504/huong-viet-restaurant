import { describe, it, expect } from 'vitest';
import { reservationService } from '../src/modules/reservations/reservation.service.js';
import { prisma } from '../src/lib/prisma.js';

function makeFutureOpenIso(daysAhead: number, hour = 12, minute = 0) {
  const d = new Date(Date.now() + daysAhead * 86400 * 1000);
  const ictDate = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Ho_Chi_Minh',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(d);
  return new Date(`${ictDate}T${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}:00+07:00`).toISOString();
}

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
    const futureTime = makeFutureOpenIso(2 + Math.floor(Math.random() * 5), 11 + Math.floor(Math.random() * 8), 0);
    const result = await reservationService.createReservation({
      branchId: 'branch-001',
      guestName: 'Trần Thị Hằng',
      guestPhone: '0912345678',
      guestCount: 4,
      reservationTime: futureTime,
      durationMinutes: 90,
    });

    expect(result).toBeDefined();
    expect(result.reservationCode).toMatch(/^RES-\d{6}-[A-F0-9]{6}$/);
    expect(result.guestCount).toBe(4);
    expect(result.status).toBe('CONFIRMED');
  });

  it('Từ chối đặt bàn nếu số lượng khách <= 0 hoặc không phải số nguyên', async () => {
    const futureTime = makeFutureOpenIso(4, 12, 0);
    await expect(
      reservationService.createReservation({
        branchId: 'branch-001',
        guestName: 'Nguyễn Văn Test',
        guestPhone: '0901234567',
        guestCount: -2,
        reservationTime: futureTime,
        durationMinutes: 90,
      })
    ).rejects.toThrow('Số lượng khách phải là số nguyên dương lớn hơn 0');

    await expect(
      reservationService.createReservation({
        branchId: 'branch-001',
        guestName: 'Nguyễn Văn Test',
        guestPhone: '0901234567',
        guestCount: 0,
        reservationTime: futureTime,
        durationMinutes: 90,
      })
    ).rejects.toThrow('Số lượng khách phải là số nguyên dương lớn hơn 0');
  });

  it('Chính sách hủy đặt bàn: Từ chối hủy nếu thời gian đến giờ hẹn còn dưới 2 tiếng', async () => {
    // Tạo đặt bàn hẹn sau 1 tiếng (1h < 2h) trực tiếp trong DB để độc lập với giờ chạy test ban đêm
    const soonTime = new Date(Date.now() + 3600 * 1000 * 1);
    const tbl = await prisma.restaurantTable.findFirst({ where: { branchId: 'branch-001' } });
    const res = await prisma.reservation.create({
      data: {
        reservationCode: `RES-SOON-${Date.now().toString().slice(-6)}`,
        branchId: 'branch-001',
        tableId: tbl?.id || null,
        guestName: 'Khách Hủy Muộn',
        guestPhone: '0909999888',
        guestCount: 2,
        reservationTime: soonTime,
        durationMinutes: 60,
        userId: 'usr-cus-a',
        status: 'CONFIRMED',
      },
    });

    await expect(
      reservationService.cancelUserReservation(res.id, 'usr-cus-a', 'Đổi ý')
    ).rejects.toThrow('Chỉ có thể hủy đặt bàn trước giờ hẹn ít nhất 2 tiếng');
  });

  it('Chính sách hủy đặt bàn: Cho phép hủy thành công nếu trước giờ hẹn trên 2 tiếng', async () => {
    // Tạo đặt bàn hẹn sau 2 ngày lúc 18:00 ICT (> 2h và trong giờ mở cửa)
    const farFuture = makeFutureOpenIso(2, 18, 0);
    const res = await reservationService.createReservation({
      branchId: 'branch-001',
      guestName: 'Khách Hủy Đúng Hạn',
      guestPhone: '0909999777',
      guestCount: 2,
      reservationTime: farFuture,
      durationMinutes: 60,
      userId: 'usr-cus-b',
    });

    const cancelled = await reservationService.cancelUserReservation(res.id, 'usr-cus-b', 'Bận việc');
    expect(cancelled.status).toBe('CANCELLED');
    expect(cancelled.cancellationReason).toBe('Bận việc');
  });

  it('Bàn bảo trì (MAINTENANCE) bị từ chối khi khách cố gắng đặt chỗ trực tiếp', async () => {
    const table = await prisma.restaurantTable.findFirst({
      where: { branchId: 'branch-001' },
    });
    if (!table) return;

    const originalStatus = table.status;
    try {
      await prisma.restaurantTable.update({
        where: { id: table.id },
        data: { status: 'MAINTENANCE' },
      });

      const futureTime = makeFutureOpenIso(5, 13, 0);
      await expect(
        reservationService.createReservation({
          branchId: 'branch-001',
          tableId: table.id,
          guestName: 'Khách Đặt Bàn Bảo Trì',
          guestPhone: '0901234567',
          guestCount: 2,
          reservationTime: futureTime,
          durationMinutes: 60,
        })
      ).rejects.toThrow('Bàn đã chọn đang trong quá trình bảo trì');
    } finally {
      await prisma.restaurantTable.update({
        where: { id: table.id },
        data: { status: originalStatus },
      });
    }
  });

  it('Bảo mật PII: Tra cứu công khai getReservationByCode tự động che số điện thoại và email', async () => {
    const futureTime = makeFutureOpenIso(3, 19, 0);
    const res = await reservationService.createReservation({
      branchId: 'branch-001',
      guestName: 'Nguyễn Hoàng Bảo Mật',
      guestPhone: '0901234567',
      guestEmail: 'bao_mat_khach@huongviet.vn',
      guestCount: 2,
      reservationTime: futureTime,
      durationMinutes: 60,
    });

    // 1. Tra cứu chỉ có mã (không có SĐT) phải bị từ chối bảo mật
    await expect(
      reservationService.getReservationByCode(res.reservationCode)
    ).rejects.toThrow();

    // 2. Tra cứu công khai đúng mã + SĐT: Trả về allowlist sạch, KHÔNG lộ email/phone thô
    const publicLookup = await reservationService.getReservationByCode(res.reservationCode, '0901234567');
    expect(publicLookup.reservationCode).toBe(res.reservationCode);
    expect(publicLookup.guestName).toBe('Nguyễn Hoàng Bảo Mật');
    expect((publicLookup as any).guestPhone).toBeUndefined();
    expect((publicLookup as any).guestEmail).toBeUndefined();

    // 3. Tra cứu bởi nhân viên cùng chi nhánh: Trả về đầy đủ; nhân viên chi nhánh khác không có SĐT bị từ chối (DEF-SEC-04)
    const staffLookup = await reservationService.getReservationByCode(res.reservationCode, undefined, {
      userId: 'usr-staff',
      role: 'RECEPTIONIST',
      branchId: 'branch-001',
    });
    expect(staffLookup.guestPhone).toBe('0901234567');
    expect(staffLookup.guestEmail).toBe('bao_mat_khach@huongviet.vn');

    await expect(
      reservationService.getReservationByCode(res.reservationCode, undefined, {
        userId: 'usr-staff-q3',
        role: 'RECEPTIONIST',
        branchId: 'branch-002',
      })
    ).rejects.toThrow();
  });

  it('Hủy đặt bàn qua cổng tra cứu trực tuyến với xác thực số điện thoại', async () => {
    const futureTime = makeFutureOpenIso(4, 17, 30);
    const res = await reservationService.createReservation({
      branchId: 'branch-001',
      guestName: 'Khách Tra Cứu Hủy',
      guestPhone: '0988776655',
      guestCount: 2,
      reservationTime: futureTime,
      durationMinutes: 60,
    });

    // Sai số điện thoại xác thực -> Bị từ chối
    await expect(
      reservationService.cancelReservationByLookupCode(
        res.reservationCode,
        'Bận việc',
        '0911111111'
      )
    ).rejects.toThrow('Vui lòng nhập chính xác số điện thoại');

    // Chỉ gửi 4 số cuối (6655) -> Bị từ chối (DEF-SEC-05)
    await expect(
      reservationService.cancelReservationByLookupCode(
        res.reservationCode,
        'Bận việc',
        '6655'
      )
    ).rejects.toThrow('Vui lòng nhập chính xác số điện thoại');

    // Đúng đầy đủ số điện thoại (0988776655) -> Hủy thành công
    const cancelled = await reservationService.cancelReservationByLookupCode(
      res.reservationCode,
      'Bận việc đột xuất',
      '0988776655'
    );
    expect(cancelled.status).toBe('CANCELLED');
    expect(cancelled.cancellationReason).toBe('Bận việc đột xuất');
  });
});

import { z } from 'zod';

export const createReservationSchema = z.object({
  branchId: z.string().min(1, 'Vui lòng chọn chi nhánh'),
  tableId: z.string().optional().nullable(),
  mergedTableIds: z.array(z.string()).optional().nullable(),
  guestName: z.string().min(2, 'Họ và tên khách hàng từ 2 ký tự trở lên'),
  guestPhone: z.string().regex(/^(0|\+84)[3|5|7|8|9][0-9]{8}$/, 'Số điện thoại không hợp lệ'),
  guestEmail: z.string().email('Email không đúng định dạng').optional().nullable(),
  guestCount: z.number().int().min(1, 'Số lượng khách phải từ 1 người trở lên'),
  reservationTime: z.string().refine((val) => !isNaN(Date.parse(val)), {
    message: 'Thời gian đặt bàn không hợp lệ',
  }),
  durationMinutes: z.number().int().min(30).max(240).default(90),
  specialRequests: z.string().optional().nullable(),
  depositAmount: z.number().nonnegative().optional().default(0),
});

export const updateReservationStatusSchema = z.object({
  status: z.enum(['PENDING', 'CONFIRMED', 'CHECKED_IN', 'CANCELLED', 'NO_SHOW', 'COMPLETED']),
  tableId: z.string().optional().nullable(),
  cancellationReason: z.string().optional(),
});

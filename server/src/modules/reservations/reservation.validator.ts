import { z } from 'zod';

export const createReservationSchema = z.object({
  branchId: z.string().min(1, 'Vui lòng chọn chi nhánh'),
  tableId: z.string().optional().nullable(),
  mergedTableIds: z.array(z.string()).optional().nullable(),
  guestName: z
    .string()
    .trim()
    .min(2, 'Họ và tên khách hàng phải từ 2 đến 100 ký tự')
    .max(100, 'Họ và tên khách hàng phải từ 2 đến 100 ký tự'),
  guestPhone: z
    .string()
    .trim()
    .regex(/^(0|\+84)[35789][0-9]{8}$/, 'Số điện thoại không hợp lệ'),
  guestEmail: z.string().trim().email('Email không đúng định dạng').optional().nullable().or(z.literal('')),
  guestCount: z
    .number()
    .int('Số lượng khách phải là số nguyên')
    .min(1, 'Số lượng khách phải từ 1 người trở lên')
    .max(100, 'Số lượng khách tối đa 100 khách'),
  reservationTime: z.string().refine((val) => !isNaN(Date.parse(val)), {
    message: 'Thời gian đặt bàn không hợp lệ',
  }),
  durationMinutes: z.number().int().min(30).max(240).default(90),
  specialRequests: z.string().max(500).optional().nullable(),
  depositAmount: z.number().nonnegative().optional().default(0),
  idempotencyKey: z.string().trim().min(1).max(128).optional().nullable(),
});

export const updateReservationStatusSchema = z.object({
  status: z.enum(['PENDING', 'CONFIRMED', 'CHECKED_IN', 'CANCELLED', 'NO_SHOW', 'COMPLETED']),
  tableId: z.string().optional().nullable(),
  cancellationReason: z.string().max(500).optional(),
});

export const confirmReservationDepositSchema = z
  .object({
    mode: z.enum(['PAID', 'EXCEPTION']).default('PAID'),
    paymentReference: z.string().trim().max(120).optional(),
    reason: z.string().trim().max(500).optional(),
  })
  .superRefine((val, ctx) => {
    if (val.mode === 'EXCEPTION' && (!val.reason || val.reason.trim().length < 5)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['reason'],
        message: 'Xác nhận ngoại lệ tiền cọc bắt buộc phải nhập lý do (tối thiểu 5 ký tự)',
      });
    }
  });

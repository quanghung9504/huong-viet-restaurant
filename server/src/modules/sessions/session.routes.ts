import { Router } from 'express';
import { z } from 'zod';
import { sessionController } from './session.controller.js';
import { authenticate, optionalAuthenticate, requireRoles } from '../../middleware/authMiddleware.js';
import { publicBookingRateLimiter } from '../../middleware/securityMiddleware.js';
import { validateBody } from '../../middleware/validate.js';

const transferTableSchema = z.object({
  targetTableId: z.string().trim().min(1, 'Vui lòng chọn bàn đích hợp lệ'),
  reason: z.string().trim().max(500).optional(),
});

const router = Router();

// Lấy phiên hoạt động của chính khách hàng đang đăng nhập
router.get('/my-active', authenticate, sessionController.getMyActiveSession);

// Khách đến trực tiếp (đã đăng nhập) nhận bàn trống để bắt đầu gọi món
router.post(
  '/walk-in',
  authenticate,
  requireRoles('SUPER_ADMIN', 'MANAGER', 'RECEPTIONIST', 'WAITER', 'CUSTOMER'),
  sessionController.requestWalkIn
);

// Chuyển bàn khi khách đang sử dụng dịch vụ (chỉ nhân viên có quyền phục vụ/lễ tân/quản lý)
router.post(
  '/:id/transfer-table',
  authenticate,
  requireRoles('SUPER_ADMIN', 'MANAGER', 'RECEPTIONIST', 'WAITER'),
  validateBody(transferTableSchema),
  sessionController.transferTable
);

// Khách hàng gửi yêu cầu thanh toán tới thu ngân (hỗ trợ đăng nhập hoặc token phiên QR của bàn)
router.post('/:id/request-payment', optionalAuthenticate, sessionController.requestPayment);

// QR code table access (có kiểm tra quyền sở hữu IDOR nếu đăng nhập hoặc từ chối lộ thông tin bàn khác)
router.get('/table/:tableCode', optionalAuthenticate, sessionController.getTableSession);

// Gọi nhân viên phục vụ tại bàn
router.post('/table/:tableCode/call-staff', publicBookingRateLimiter, sessionController.callStaff);

export const sessionRoutes = router;

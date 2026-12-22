import { Router } from 'express';
import { sessionController } from './session.controller.js';
import { authenticate, optionalAuthenticate, requireRoles } from '../../middleware/authMiddleware.js';
import { publicBookingRateLimiter } from '../../middleware/securityMiddleware.js';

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

// Khách hàng gửi yêu cầu thanh toán tới thu ngân (hỗ trợ đăng nhập hoặc token phiên QR của bàn)
router.post('/:id/request-payment', optionalAuthenticate, sessionController.requestPayment);

// QR code table access (có kiểm tra quyền sở hữu IDOR nếu đăng nhập hoặc từ chối lộ thông tin bàn khác)
router.get('/table/:tableCode', optionalAuthenticate, sessionController.getTableSession);

// Gọi nhân viên phục vụ tại bàn
router.post('/table/:tableCode/call-staff', publicBookingRateLimiter, sessionController.callStaff);

export const sessionRoutes = router;

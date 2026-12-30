import { Router } from 'express';
import { authController } from './auth.controller.js';
import { validateBody } from '../../middleware/validate.js';
import {
  loginSchema,
  registerSchema,
  sendRegisterCodeSchema,
  verifyRegisterCodeSchema,
  changePasswordSchema,
} from './auth.validator.js';
import { authenticate } from '../../middleware/authMiddleware.js';
import { authRateLimiter } from '../../middleware/securityMiddleware.js';

const router = Router();

// Áp dụng authRateLimiter (10 reqs/phút) chặt chẽ cho endpoint nhạy cảm chống brute-force
router.post('/login', authRateLimiter, validateBody(loginSchema), authController.login);
router.post(
  '/register/send-code',
  authRateLimiter,
  validateBody(sendRegisterCodeSchema),
  authController.sendRegisterCode
);
router.post(
  '/register/verify-code',
  authRateLimiter,
  validateBody(verifyRegisterCodeSchema),
  authController.verifyRegisterCode
);
router.post('/register', authRateLimiter, validateBody(registerSchema), authController.register);

// Endpoint /me dùng để verifySession định kỳ giữa các tab, được bảo vệ bằng JWT và general rate limit
router.get('/me', authenticate, authController.getMe);
router.post(
  '/change-password',
  authRateLimiter,
  authenticate,
  validateBody(changePasswordSchema),
  authController.changePassword
);
router.post('/logout', authenticate, authController.logout);

export const authRoutes = router;

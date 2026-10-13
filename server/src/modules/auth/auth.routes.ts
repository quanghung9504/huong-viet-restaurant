import { Router } from 'express';
import { authController } from './auth.controller.js';
import { validateBody } from '../../middleware/validate.js';
import { loginSchema, registerSchema } from './auth.validator.js';
import { authenticate } from '../../middleware/authMiddleware.js';

const router = Router();

router.post('/login', validateBody(loginSchema), authController.login);
router.post('/register', validateBody(registerSchema), authController.register);
router.get('/me', authenticate, authController.getMe);

export const authRoutes = router;

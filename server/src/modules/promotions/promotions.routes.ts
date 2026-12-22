import { Router } from 'express';
import { promotionsController } from './promotions.controller.js';
import { authenticate, optionalAuthenticate, requireRoles } from '../../middleware/authMiddleware.js';
import { UserRole } from '@prisma/client';

const router = Router();

router.get('/', optionalAuthenticate, promotionsController.getActiveVouchers);
router.post('/validate', promotionsController.validateVoucher);
router.post(
  '/',
  authenticate,
  requireRoles(UserRole.SUPER_ADMIN, UserRole.MANAGER),
  promotionsController.createVoucher
);
router.patch(
  '/:id',
  authenticate,
  requireRoles(UserRole.SUPER_ADMIN, UserRole.MANAGER),
  promotionsController.updateVoucher
);

export const promotionRoutes = router;

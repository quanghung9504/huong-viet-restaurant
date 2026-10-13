import { Router } from 'express';
import { menuController } from './menu.controller.js';
import { authenticate, requireRoles } from '../../middleware/authMiddleware.js';

const router = Router();

// Public menu
router.get('/categories', menuController.getCategories);
router.get('/items', menuController.getAllItems);

// Staff/Manager update status (tạm hết, đang bán...)
router.patch(
  '/items/:id/status',
  authenticate,
  requireRoles('MANAGER', 'CHEF'),
  menuController.updateItemStatus
);

export const menuRoutes = router;

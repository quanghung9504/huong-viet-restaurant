import { Router } from 'express';
import { tablesController } from './tables.controller.js';
import { authenticate, requireRoles } from '../../middleware/authMiddleware.js';

const router = Router();

router.get('/', tablesController.getTables);
router.patch(
  '/:id/status',
  authenticate,
  requireRoles('MANAGER', 'RECEPTIONIST', 'WAITER', 'CASHIER'),
  tablesController.updateStatus
);

export const tableRoutes = router;

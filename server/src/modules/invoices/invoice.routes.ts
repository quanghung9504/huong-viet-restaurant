import { Router } from 'express';
import { invoiceController } from './invoice.controller.js';
import { authenticate, requireRoles } from '../../middleware/authMiddleware.js';

const router = Router();

router.get('/calculate/:sessionId', invoiceController.calculateBill);
router.post(
  '/pay',
  authenticate,
  requireRoles('CASHIER', 'MANAGER'),
  invoiceController.processPayment
);

export const invoiceRoutes = router;

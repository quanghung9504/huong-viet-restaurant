import { Router } from 'express';
import { orderController } from './order.controller.js';
import { authenticate, requireRoles } from '../../middleware/authMiddleware.js';

const router = Router();

// Create order (can be called by Waiter, or Customer QR code session)
router.post('/', orderController.createOrder);

// Get orders by session
router.get('/session/:sessionId', orderController.getSessionOrders);

// Kitchen operations
router.get(
  '/kitchen/active',
  authenticate,
  requireRoles('CHEF', 'MANAGER', 'WAITER'),
  orderController.getKitchenTickets
);

router.patch(
  '/items/:itemId/status',
  authenticate,
  requireRoles('CHEF', 'MANAGER', 'WAITER'),
  orderController.updateItemStatus
);

export const orderRoutes = router;

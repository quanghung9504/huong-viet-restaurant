import { Router } from 'express';
import { orderController } from './order.controller.js';
import {
  authenticate,
  optionalAuthenticate,
  requireAnyPermission,
  requirePermissions,
} from '../../middleware/authMiddleware.js';

const router = Router();

// Create order (Authenticated User with permission OR active table QR sessionToken)
router.post(
  '/',
  optionalAuthenticate,
  orderController.createOrder
);

// Customer personal orders
router.get(
  '/my',
  authenticate,
  requirePermissions('orders.read_own'),
  orderController.getMyOrders
);

// Get orders by session (Enforces BOLA check if customer)
router.get('/session/:sessionId', optionalAuthenticate, orderController.getSessionOrders);

// Kitchen operations (Chef, Manager, Waiter)
router.get(
  '/kitchen/active',
  authenticate,
  requirePermissions('kitchen.read'),
  orderController.getKitchenTickets
);

router.patch(
  '/items/:itemId/status',
  authenticate,
  requireAnyPermission('kitchen.update_status', 'orders.update'),
  orderController.updateItemStatus
);

export const orderRoutes = router;

import { Router } from 'express';
import { orderController } from './order.controller.js';
import {
  authenticate,
  optionalAuthenticate,
  requireAnyPermission,
  requirePermissions,
} from '../../middleware/authMiddleware.js';

const router = Router();

// Create order (Requires authenticated User: Customer or Waiter/Manager)
router.post(
  '/',
  authenticate,
  requireAnyPermission('orders.create', 'orders.create_own'),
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
  requirePermissions('kitchen.update_status'),
  orderController.updateItemStatus
);

export const orderRoutes = router;

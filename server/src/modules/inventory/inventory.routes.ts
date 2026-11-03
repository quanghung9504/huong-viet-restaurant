import { Router } from 'express';
import { inventoryController } from './inventory.controller.js';
import {
  authenticate,
  requirePermissions,
  requireAnyPermission,
} from '../../middleware/authMiddleware.js';

const router = Router();

// Chef, Manager, Inventory Staff can see ingredients and stock levels
router.get(
  '/ingredients',
  authenticate,
  requirePermissions('inventory.read'),
  inventoryController.getIngredients
);

// Stock movements & Ledger (Inventory Staff & Manager)
router.get(
  '/movements',
  authenticate,
  requirePermissions('inventory.read'),
  inventoryController.getMovements
);

router.post(
  '/movements',
  authenticate,
  requireAnyPermission('inventory.receive', 'inventory.issue', 'inventory.adjust'),
  inventoryController.addMovement
);

export const inventoryRoutes = router;

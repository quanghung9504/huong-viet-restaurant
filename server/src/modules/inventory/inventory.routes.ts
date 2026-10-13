import { Router } from 'express';
import { inventoryController } from './inventory.controller.js';
import { authenticate, requireRoles } from '../../middleware/authMiddleware.js';

const router = Router();

router.get(
  '/ingredients',
  authenticate,
  requireRoles('INVENTORY_MANAGER', 'MANAGER', 'CHEF'),
  inventoryController.getIngredients
);

router.get(
  '/movements',
  authenticate,
  requireRoles('INVENTORY_MANAGER', 'MANAGER'),
  inventoryController.getMovements
);

router.post(
  '/movements',
  authenticate,
  requireRoles('INVENTORY_MANAGER', 'MANAGER'),
  inventoryController.addMovement
);

export const inventoryRoutes = router;

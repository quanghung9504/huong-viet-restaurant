import { Router } from 'express';
import { menuController } from './menu.controller.js';
import {
  authenticate,
  requirePermissions,
  requireAnyPermission,
} from '../../middleware/authMiddleware.js';

const router = Router();

// Public menu
router.get('/categories', menuController.getCategories);
router.get('/items', menuController.getAllItems);

// Chef / Kitchen / Manager can toggle availability status
router.patch(
  '/items/:id/status',
  authenticate,
  requireAnyPermission('menu.manage', 'kitchen.update_status'),
  menuController.updateItemStatus
);

// Manager / Admin can create, edit price, and delete menu items
router.post(
  '/items',
  authenticate,
  requirePermissions('menu.manage'),
  menuController.createItem
);

router.put(
  '/items/:id',
  authenticate,
  requirePermissions('menu.update_price'),
  menuController.updateItem
);

router.delete(
  '/items/:id',
  authenticate,
  requirePermissions('menu.manage'),
  menuController.deleteItem
);

// Recipe & BOM Management (Định lượng nguyên liệu — DEF-SEC-08: không công khai)
router.get(
  '/items/:id/recipes',
  authenticate,
  requireAnyPermission('inventory.read', 'menu.manage', 'kitchen.read'),
  menuController.getRecipeItems
);

router.post(
  '/items/:id/recipes',
  authenticate,
  requireAnyPermission('menu.manage', 'kitchen.update_status'),
  menuController.saveRecipeItem
);

router.delete(
  '/items/:id/recipes/:ingredientId',
  authenticate,
  requireAnyPermission('menu.manage', 'kitchen.update_status'),
  menuController.removeRecipeItem
);

export const menuRoutes = router;

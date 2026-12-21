import { Router } from 'express';
import { forecastController } from './forecast.controller.js';
import { authenticate, requirePermissions } from '../../middleware/authMiddleware.js';

const router = Router();

// Revenue forecast requires BOTH forecasts.read AND reports.read
// (SUPER_ADMIN & MANAGER allowed; INVENTORY_MANAGER cannot view branch revenue!)
router.get(
  '/revenue',
  authenticate,
  requirePermissions('forecasts.read', 'reports.read'),
  forecastController.getRevenueForecast
);

// Ingredient replenishment forecast requires forecasts.read
// (SUPER_ADMIN, MANAGER, and INVENTORY_MANAGER allowed within their branch scope)
router.get(
  '/ingredients',
  authenticate,
  requirePermissions('forecasts.read'),
  forecastController.getIngredientForecast
);

export const forecastRoutes = router;

import { Router } from 'express';
import { forecastController } from './forecast.controller.js';
import { authenticate, requireRoles } from '../../middleware/authMiddleware.js';

const router = Router();

router.get(
  '/revenue',
  authenticate,
  requireRoles('MANAGER', 'SUPER_ADMIN'),
  forecastController.getRevenueForecast
);

router.get(
  '/ingredients',
  authenticate,
  requireRoles('MANAGER', 'INVENTORY_MANAGER', 'SUPER_ADMIN'),
  forecastController.getIngredientForecast
);

export const forecastRoutes = router;

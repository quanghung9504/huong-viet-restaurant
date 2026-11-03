import { Router } from 'express';
import { forecastController } from './forecast.controller.js';
import { authenticate, requirePermissions } from '../../middleware/authMiddleware.js';

const router = Router();

router.get(
  '/revenue',
  authenticate,
  requirePermissions('forecasts.read'),
  forecastController.getRevenueForecast
);

router.get(
  '/ingredients',
  authenticate,
  requirePermissions('forecasts.read'),
  forecastController.getIngredientForecast
);

export const forecastRoutes = router;

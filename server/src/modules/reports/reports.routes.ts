import { Router } from 'express';
import { reportsController } from './reports.controller.js';
import { authenticate, requirePermissions } from '../../middleware/authMiddleware.js';

const router = Router();

router.get(
  '/summary',
  authenticate,
  requirePermissions('reports.read'),
  reportsController.getDashboardSummary
);

router.get(
  '/operations',
  authenticate,
  requirePermissions('reports.read'),
  reportsController.getOperationalOverview
);

router.get(
  '/export-csv',
  authenticate,
  requirePermissions('reports.export'),
  reportsController.exportCSV
);

export const reportRoutes = router;

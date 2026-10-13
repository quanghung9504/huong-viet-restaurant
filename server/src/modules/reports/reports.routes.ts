import { Router } from 'express';
import { reportsController } from './reports.controller.js';
import { authenticate, requireRoles } from '../../middleware/authMiddleware.js';

const router = Router();

router.get(
  '/summary',
  authenticate,
  requireRoles('MANAGER', 'SUPER_ADMIN'),
  reportsController.getDashboardSummary
);

router.get(
  '/export-csv',
  authenticate,
  requireRoles('MANAGER', 'SUPER_ADMIN'),
  reportsController.exportCSV
);

export const reportRoutes = router;

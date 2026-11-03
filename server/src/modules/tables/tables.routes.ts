import { Router } from 'express';
import { tablesController } from './tables.controller.js';
import { authenticate, optionalAuthenticate, requirePermissions } from '../../middleware/authMiddleware.js';

const router = Router();

// Sơ đồ bàn công khai (chỉ xem trạng thái tổng quát, không chứa thông tin riêng tư)
router.get('/public-status', tablesController.getPublicStatus);

// Sơ đồ bàn: Tự động phân cấp (Nhân viên xem chi tiết, Khách hàng xem trạng thái an toàn)
router.get('/', optionalAuthenticate, tablesController.getTables);

router.patch(
  '/layout/positions',
  authenticate,
  requirePermissions('tables.manage'),
  tablesController.updatePositions
);

router.patch(
  '/:id/status',
  authenticate,
  requirePermissions('tables.update_status'),
  tablesController.updateStatus
);

export const tableRoutes = router;

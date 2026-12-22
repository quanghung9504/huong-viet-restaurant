import { Router } from 'express';
import { shiftsController } from './shifts.controller.js';
import {
  authenticate,
  requireAnyPermission,
  requireBranchScope,
} from '../../middleware/authMiddleware.js';

const router = Router();

// Yêu cầu đăng nhập xác thực
router.use(authenticate);

// Xem danh sách ca làm việc (SuperAdmin, Manager, hoặc nhân viên xem lịch ca)
router.get(
  '/',
  requireAnyPermission(
    'users.read',
    'reports.read',
    'tables.read',
    'kitchen.read',
    'inventory.read',
    'invoices.read'
  ),
  requireBranchScope(),
  shiftsController.getShifts
);

// Phân ca làm việc mới (Chỉ Manager hoặc SuperAdmin)
router.post(
  '/',
  requireAnyPermission('users.create', 'users.update'),
  requireBranchScope(),
  shiftsController.createShift
);

// Cập nhật trạng thái ca làm việc (Chuyển sang ACTIVE, COMPLETED, ABSENT)
router.patch(
  '/:id/status',
  requireAnyPermission('users.update', 'users.create'),
  requireBranchScope(),
  shiftsController.updateShiftStatus
);

// Hủy / Xóa phân ca
router.delete(
  '/:id',
  requireAnyPermission('users.disable', 'users.update'),
  requireBranchScope(),
  shiftsController.deleteShift
);

export const shiftRoutes = router;

import { Router } from 'express';
import { usersController } from './users.controller.js';
import { authenticate, requirePermissions } from '../../middleware/authMiddleware.js';

const router = Router();

// Staff & user management (SUPER_ADMIN and MANAGER)
router.get(
  '/',
  authenticate,
  requirePermissions('users.read'),
  usersController.getUsers
);

router.post(
  '/',
  authenticate,
  requirePermissions('users.create'),
  usersController.createUser
);

router.put(
  '/:id',
  authenticate,
  requirePermissions('users.update'),
  usersController.updateUser
);

router.patch(
  '/:id/status',
  authenticate,
  requirePermissions('users.disable'),
  usersController.toggleStatus
);

export const userRoutes = router;

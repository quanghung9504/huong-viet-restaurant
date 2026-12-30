import { Router } from 'express';
import { z } from 'zod';
import { usersController } from './users.controller.js';
import { authenticate, requirePermissions } from '../../middleware/authMiddleware.js';
import { validateBody } from '../../middleware/validate.js';

const USER_ROLES = [
  'SUPER_ADMIN',
  'MANAGER',
  'RECEPTIONIST',
  'WAITER',
  'CHEF',
  'CASHIER',
  'INVENTORY_MANAGER',
  'CUSTOMER',
] as const;

const createUserSchema = z.object({
  email: z.string().trim().email('Email không đúng định dạng'),
  password: z.string().min(6, 'Mật khẩu phải từ 6 ký tự trở lên').max(72, 'Mật khẩu tối đa 72 ký tự'),
  fullName: z.string().trim().min(2, 'Họ tên phải từ 2 ký tự trở lên').max(100, 'Họ tên tối đa 100 ký tự'),
  phone: z.string().trim().regex(/^(0|\+84)[3|5|7|8|9][0-9]{8}$/, 'Số điện thoại Việt Nam không hợp lệ'),
  role: z.enum(USER_ROLES, { errorMap: () => ({ message: 'Vai trò người dùng không hợp lệ' }) }),
  branchId: z.string().nullable().optional(),
});

const updateUserSchema = z.object({
  fullName: z.string().trim().min(2, 'Họ tên phải từ 2 ký tự trở lên').max(100).optional(),
  phone: z.string().trim().regex(/^(0|\+84)[3|5|7|8|9][0-9]{8}$/, 'Số điện thoại không hợp lệ').optional(),
  role: z.enum(USER_ROLES).optional(),
  branchId: z.string().nullable().optional(),
  isActive: z.boolean().optional(),
});

const toggleStatusSchema = z.object({
  isActive: z.boolean().optional(),
});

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
  validateBody(createUserSchema),
  usersController.createUser
);

router.put(
  '/:id',
  authenticate,
  requirePermissions('users.update'),
  validateBody(updateUserSchema),
  usersController.updateUser
);

router.patch(
  '/:id/status',
  authenticate,
  requirePermissions('users.disable'),
  validateBody(toggleStatusSchema),
  usersController.toggleStatus
);

export const userRoutes = router;

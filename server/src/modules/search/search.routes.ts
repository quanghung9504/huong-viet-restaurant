import { Router } from 'express';
import { searchController } from './search.controller.js';
import { optionalAuthenticate } from '../../middleware/authMiddleware.js';

const router = Router();

// Endpoint tìm kiếm toàn hệ thống: Hỗ trợ cả khách vãng lai và người dùng đăng nhập với RBAC tự động
router.get('/', optionalAuthenticate, searchController.search);

export const searchRoutes = router;

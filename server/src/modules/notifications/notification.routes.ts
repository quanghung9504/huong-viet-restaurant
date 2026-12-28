import { Router, Response, NextFunction } from 'express';
import { authenticate, AuthenticatedRequest } from '../../middleware/authMiddleware.js';
import { notificationService } from './notification.service.js';

const router = Router();

router.get('/', authenticate, async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
  try {
    const result = await notificationService.listForUser(req.user!.userId, {
      page: req.query.page ? Number(req.query.page) : 1,
      limit: req.query.limit ? Number(req.query.limit) : 15,
      type: req.query.type as string | undefined,
      unreadOnly: req.query.unreadOnly === 'true',
    });
    res.json({ success: true, data: result });
  } catch (error) {
    next(error);
  }
});

router.patch('/read-all', authenticate, async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
  try {
    const result = await notificationService.markAllAsRead(req.user!.userId);
    res.json({ success: true, message: 'Đã đánh dấu tất cả thông báo là đã đọc', data: result });
  } catch (error) {
    next(error);
  }
});

router.patch('/:id/read', authenticate, async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
  try {
    const item = await notificationService.markAsRead(req.user!.userId, req.params.id);
    res.json({ success: true, data: item });
  } catch (error) {
    next(error);
  }
});

export const notificationRoutes = router;

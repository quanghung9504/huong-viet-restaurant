import { Request, Response, NextFunction } from 'express';
import { orderService } from './order.service.js';
import { AuthenticatedRequest } from '../../middleware/authMiddleware.js';
import { ForbiddenError, UnauthorizedError } from '../../lib/errors.js';
import { resolveScopedBranchId } from '../../lib/branchScope.js';
import { hasAnyPermission } from '../../lib/permissions.js';

export class OrderController {
  async createOrder(req: Request, res: Response, next: NextFunction) {
    try {
      const authUser = (req as AuthenticatedRequest).user;
      const sessionToken =
        (req.headers['x-session-token'] as string) ||
        (req.body?.sessionToken as string) ||
        undefined;

      if (!authUser && !sessionToken) {
        throw new UnauthorizedError('Token xác thực không được cung cấp');
      }

      if (authUser && !hasAnyPermission(authUser.role, ['orders.create', 'orders.create_own'])) {
        throw new ForbiddenError('Bạn không có quyền thực hiện thao tác tạo đơn hàng');
      }

      const idempotencyKey =
        (req.body.idempotencyKey || req.headers['idempotency-key']) as string | undefined;
      const order = await orderService.createOrder(
        {
          ...req.body,
          sessionToken,
          idempotencyKey,
          createdById: authUser?.userId,
        },
        authUser
      );
      res.status(201).json({
        success: true,
        message: 'Đã gửi món vào bếp thành công',
        data: order,
      });
    } catch (error) {
      next(error);
    }
  }

  async getSessionOrders(req: Request, res: Response, next: NextFunction) {
    try {
      const { sessionId } = req.params;
      const authUser = (req as AuthenticatedRequest).user;
      const sessionToken =
        (req.headers['x-session-token'] as string) || (req.query.sessionToken as string) || undefined;
      if (!authUser && !sessionToken) {
        throw new UnauthorizedError('Vui lòng đăng nhập hoặc cung cấp sessionToken hợp lệ để xem đơn hàng của phiên');
      }
      const orders = await orderService.getSessionOrders(sessionId, authUser, sessionToken);
      res.json({ success: true, data: orders });
    } catch (error) {
      next(error);
    }
  }

  async getMyOrders(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const orders = await orderService.getUserOrders(req.user!.userId);
      res.json({ success: true, data: orders });
    } catch (error) {
      next(error);
    }
  }

  async updateItemStatus(req: Request, res: Response, next: NextFunction) {
    try {
      const { itemId } = req.params;
      const { status, cancelReason } = req.body;
      const authUser = (req as AuthenticatedRequest).user;
      const updated = await orderService.updateOrderItemStatus(itemId, status, cancelReason, authUser);
      res.json({
        success: true,
        message: 'Cập nhật trạng thái món thành công',
        data: updated,
      });
    } catch (error) {
      next(error);
    }
  }

  async getKitchenTickets(req: Request, res: Response, next: NextFunction) {
    try {
      const authUser = (req as AuthenticatedRequest).user;
      const queryBranchId = req.query.branchId as string | undefined;
      const targetBranchId = resolveScopedBranchId(authUser, queryBranchId);
      const items = await orderService.getKitchenActiveItems(targetBranchId);
      res.json({ success: true, data: items });
    } catch (error) {
      next(error);
    }
  }
}

export const orderController = new OrderController();

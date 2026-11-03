import { Request, Response, NextFunction } from 'express';
import { orderService } from './order.service.js';
import { AuthenticatedRequest } from '../../middleware/authMiddleware.js';

export class OrderController {
  async createOrder(req: Request, res: Response, next: NextFunction) {
    try {
      const authUser = (req as AuthenticatedRequest).user;
      const idempotencyKey =
        (req.body.idempotencyKey || req.headers['idempotency-key']) as string | undefined;
      const order = await orderService.createOrder({
        ...req.body,
        idempotencyKey,
        createdById: authUser?.userId,
      });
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
      const orders = await orderService.getSessionOrders(sessionId, authUser);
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
      const { status } = req.body;
      const updated = await orderService.updateOrderItemStatus(itemId, status);
      res.json({
        success: true,
        message: 'Cập nhật trạng thái món thành công',
        data: updated,
      });
    } catch (error) {
      next(error);
    }
  }

  async getKitchenTickets(_req: Request, res: Response, next: NextFunction) {
    try {
      const items = await orderService.getKitchenActiveItems();
      res.json({ success: true, data: items });
    } catch (error) {
      next(error);
    }
  }
}

export const orderController = new OrderController();

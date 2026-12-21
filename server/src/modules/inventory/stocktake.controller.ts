import { Response, NextFunction } from 'express';
import { AuthenticatedRequest } from '../../middleware/authMiddleware.js';
import { stocktakeService } from './stocktake.service.js';
import { BadRequestError } from '../../lib/errors.js';

export class StocktakeController {
  async getSessions(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const { branchId, status, page, limit } = req.query;
      const result = await stocktakeService.getStocktakeSessions(
        {
          branchId: branchId as string | undefined,
          status: status as string | undefined,
          page: page ? Number(page) : undefined,
          limit: limit ? Number(limit) : undefined,
        },
        req.user!
      );

      res.json({
        success: true,
        data: result.sessions,
        pagination: {
          total: result.total,
          page: result.page,
          limit: result.limit,
          totalPages: result.totalPages,
        },
      });
    } catch (error) {
      next(error);
    }
  }

  async getSessionById(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const { id } = req.params;
      const session = await stocktakeService.getStocktakeSessionById(id, req.user!);
      res.json({
        success: true,
        data: session,
      });
    } catch (error) {
      next(error);
    }
  }

  async createSession(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const session = await stocktakeService.createStocktakeSession(req.body, req.user!);
      res.status(201).json({
        success: true,
        message: 'Khởi tạo phiên kiểm kê thành công',
        data: session,
      });
    } catch (error) {
      next(error);
    }
  }

  async updateItems(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const { id } = req.params;
      const session = await stocktakeService.updateStocktakeItems(id, req.body, req.user!);
      res.json({
        success: true,
        message: 'Cập nhật số liệu kiểm đếm thành công',
        data: session,
      });
    } catch (error) {
      next(error);
    }
  }

  async updateStatus(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const { id } = req.params;
      const { action, rejectionReason, idempotencyKey } = req.body;

      if (!action) {
        throw new BadRequestError('Vui lòng cung cấp hành động trạng thái (action)');
      }

      const updated = await stocktakeService.updateStatus(
        id,
        action,
        { rejectionReason, idempotencyKey },
        req.user!
      );

      res.json({
        success: true,
        message: `Cập nhật trạng thái phiên kiểm kê sang ${updated.status} thành công`,
        data: updated,
      });
    } catch (error) {
      next(error);
    }
  }
}

export const stocktakeController = new StocktakeController();

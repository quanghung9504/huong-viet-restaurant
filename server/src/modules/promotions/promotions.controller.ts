import { Request, Response, NextFunction } from 'express';
import { promotionsService } from './promotions.service.js';
import { AuthenticatedRequest } from '../../middleware/authMiddleware.js';

export class PromotionsController {
  async getActiveVouchers(req: Request, res: Response, next: NextFunction) {
    try {
      const authUser = (req as AuthenticatedRequest).user;
      const isPrivileged = Boolean(
        authUser && (authUser.role === 'SUPER_ADMIN' || authUser.role === 'MANAGER')
      );
      const includeInactive = isPrivileged && req.query.includeInactive === 'true';
      const data = await promotionsService.getActiveVouchers(includeInactive);
      res.json({ success: true, data });
    } catch (error) {
      next(error);
    }
  }

  async validateVoucher(req: Request, res: Response, next: NextFunction) {
    try {
      const { code, orderValue } = req.body;
      const result = await promotionsService.validateVoucher(code, Number(orderValue || 0));
      res.json({ success: true, data: result });
    } catch (error) {
      next(error);
    }
  }

  async createVoucher(req: Request, res: Response, next: NextFunction) {
    try {
      const authUser = (req as AuthenticatedRequest).user;
      const created = await promotionsService.createVoucher(req.body, authUser);
      res.status(201).json({ success: true, data: created });
    } catch (error) {
      next(error);
    }
  }

  async updateVoucher(req: Request, res: Response, next: NextFunction) {
    try {
      const authUser = (req as AuthenticatedRequest).user;
      const updated = await promotionsService.updateVoucher(String(req.params.id), req.body, authUser);
      res.json({ success: true, data: updated });
    } catch (error) {
      next(error);
    }
  }
}

export const promotionsController = new PromotionsController();

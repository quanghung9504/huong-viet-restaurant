import { Request, Response, NextFunction } from 'express';
import { promotionsService } from './promotions.service.js';

export class PromotionsController {
  async getActiveVouchers(req: Request, res: Response, next: NextFunction) {
    try {
      const includeInactive = req.query.includeInactive === 'true';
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
      const created = await promotionsService.createVoucher(req.body);
      res.status(201).json({ success: true, data: created });
    } catch (error) {
      next(error);
    }
  }

  async updateVoucher(req: Request, res: Response, next: NextFunction) {
    try {
      const updated = await promotionsService.updateVoucher(String(req.params.id), req.body);
      res.json({ success: true, data: updated });
    } catch (error) {
      next(error);
    }
  }
}

export const promotionsController = new PromotionsController();

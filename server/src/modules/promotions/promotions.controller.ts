import { Request, Response, NextFunction } from 'express';
import { promotionsService } from './promotions.service.js';

export class PromotionsController {
  async getActiveVouchers(_req: Request, res: Response, next: NextFunction) {
    try {
      const data = await promotionsService.getActiveVouchers();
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
}

export const promotionsController = new PromotionsController();

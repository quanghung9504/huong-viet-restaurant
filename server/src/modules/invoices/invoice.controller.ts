import { Request, Response, NextFunction } from 'express';
import { invoiceService } from './invoice.service.js';
import { AuthenticatedRequest } from '../../middleware/authMiddleware.js';

export class InvoiceController {
  async calculateBill(req: Request, res: Response, next: NextFunction) {
    try {
      const { sessionId } = req.params;
      const voucherCode = req.query.voucherCode as string;
      const bill = await invoiceService.calculateBill(sessionId, voucherCode);
      res.json({ success: true, data: bill });
    } catch (error) {
      next(error);
    }
  }

  async processPayment(req: Request, res: Response, next: NextFunction) {
    try {
      const authUser = (req as AuthenticatedRequest).user;
      const invoice = await invoiceService.processPayment({
        ...req.body,
        cashierId: authUser?.userId,
      });
      res.json({
        success: true,
        message: 'Thanh toán thành công. Bàn chuyển sang trạng thái dọn dẹp.',
        data: invoice,
      });
    } catch (error) {
      next(error);
    }
  }
}

export const invoiceController = new InvoiceController();

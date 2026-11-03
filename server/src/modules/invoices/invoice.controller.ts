import { Request, Response, NextFunction } from 'express';
import { invoiceService } from './invoice.service.js';
import { AuthenticatedRequest } from '../../middleware/authMiddleware.js';

export class InvoiceController {
  async calculateBill(req: Request, res: Response, next: NextFunction) {
    try {
      const { sessionId } = req.params;
      const voucherCode = req.query.voucherCode as string;
      const authUser = (req as AuthenticatedRequest).user;
      const bill = await invoiceService.calculateBill(sessionId, voucherCode, authUser);
      res.json({ success: true, data: bill });
    } catch (error) {
      next(error);
    }
  }

  async getInvoices(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      let branchId = req.query.branchId as string;
      if (req.user?.role !== 'SUPER_ADMIN' && req.user?.branchId) {
        branchId = req.user.branchId;
      }
      const invoices = await invoiceService.getInvoices(branchId);
      res.json({ success: true, data: invoices });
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

  async refundInvoice(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const { id } = req.params;
      const { reason } = req.body;
      const invoice = await invoiceService.refundInvoice(
        id,
        reason || 'Quản lý duyệt hoàn tiền',
        req.user?.userId,
        req.user?.email
      );
      res.json({
        success: true,
        message: 'Hoàn tiền hóa đơn thành công',
        data: invoice,
      });
    } catch (error) {
      next(error);
    }
  }

  async handleWebhook(req: Request, res: Response, next: NextFunction) {
    try {
      const { gateway } = req.params;
      const signature = (req.headers['x-signature'] as string) || req.body?.vnp_SecureHash;
      const result = await invoiceService.processGatewayWebhook(
        gateway.toUpperCase(),
        req.body,
        signature
      );
      res.json(result);
    } catch (error) {
      next(error);
    }
  }

  async reconcilePayment(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const { transactionCode } = req.params;
      const result = await invoiceService.reconcilePayment(
        transactionCode,
        req.user?.branchId,
        req.user?.role
      );
      res.json({ success: true, data: result });
    } catch (error) {
      next(error);
    }
  }
}

export const invoiceController = new InvoiceController();

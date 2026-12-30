import { Request, Response, NextFunction } from 'express';
import { invoiceService } from './invoice.service.js';
import { AuthenticatedRequest } from '../../middleware/authMiddleware.js';
import { BadRequestError, UnauthorizedError } from '../../lib/errors.js';
import { resolveScopedBranchId } from '../../lib/branchScope.js';

export class InvoiceController {
  async calculateBill(req: Request, res: Response, next: NextFunction) {
    try {
      const { sessionId } = req.params;
      const voucherCode = req.query.voucherCode as string;
      const authUser = (req as AuthenticatedRequest).user;
      const sessionToken =
        (req.headers['x-session-token'] as string) || (req.query.sessionToken as string) || undefined;
      if (!authUser && !sessionToken) {
        throw new UnauthorizedError('Vui lòng đăng nhập hoặc cung cấp sessionToken hợp lệ để tính hóa đơn');
      }
      const bill = await invoiceService.calculateBill(sessionId, voucherCode, authUser, sessionToken);
      res.json({ success: true, data: bill });
    } catch (error) {
      next(error);
    }
  }

  async getInvoices(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const branchId = resolveScopedBranchId(req.user, req.query.branchId as string | undefined);
      const invoices = await invoiceService.getInvoices(branchId);
      res.json({ success: true, data: invoices });
    } catch (error) {
      next(error);
    }
  }

  async processPayment(req: Request, res: Response, next: NextFunction) {
    try {
      const authUser = (req as AuthenticatedRequest).user;
      const invoice = await invoiceService.processPayment(
        {
          ...req.body,
          cashierId: authUser?.userId,
        },
        authUser
      );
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
        req.user?.email,
        req.user?.role,
        req.user?.branchId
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
      const normalizedGw = (gateway || '').trim().toUpperCase();
      // B-4: Tách nguồn chữ ký theo từng gateway — không dùng chung fallback giữa VNPay và Sandbox
      let signature: string | undefined;
      if (normalizedGw === 'VNPAY') {
        signature = typeof req.body?.vnp_SecureHash === 'string' ? req.body.vnp_SecureHash : undefined;
      } else {
        const rawHeaderSig = req.headers['x-signature'];
        if (Array.isArray(rawHeaderSig)) {
          throw new BadRequestError('Header x-signature bị trùng lặp không hợp lệ');
        }
        signature = typeof rawHeaderSig === 'string' ? rawHeaderSig : undefined;
      }
      const result = await invoiceService.processGatewayWebhook(
        normalizedGw,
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
      const transactionCode =
        typeof req.params.transactionCode === 'string' ? req.params.transactionCode.trim() : '';
      if (!transactionCode) {
        throw new BadRequestError('Mã giao dịch (transactionCode) không hợp lệ hoặc bị thiếu');
      }

      // Chỉ sử dụng branchId, role, userId và email từ danh tính đã xác thực (req.user), không đọc từ body/query
      const result = await invoiceService.reconcilePayment(
        transactionCode,
        req.user?.branchId ?? null,
        req.user?.role ?? null,
        req.user?.userId ?? null,
        req.user?.email ?? null
      );
      res.json({ success: true, data: result });
    } catch (error) {
      next(error);
    }
  }

  async getPaymentStatus(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const transactionCode =
        typeof req.params.transactionCode === 'string' ? req.params.transactionCode.trim() : '';
      if (!transactionCode) {
        throw new BadRequestError('Mã giao dịch (transactionCode) không hợp lệ hoặc bị thiếu');
      }

      // Read-only lookup — tuyệt đối không gọi reconcilePayment hoặc ghi DB
      const result = await invoiceService.getPaymentStatus(
        transactionCode,
        req.user?.branchId ?? null,
        req.user?.role ?? null
      );
      res.json({ success: true, data: result });
    } catch (error) {
      next(error);
    }
  }

  async getVNPayStatus(_req: Request, res: Response, next: NextFunction) {
    try {
      const status = invoiceService.getVNPayGatewayStatus();
      res.json({ success: true, data: status });
    } catch (error) {
      next(error);
    }
  }

  async createVNPayPayment(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const { invoiceId, invoiceNumber, sessionId, voucherCode, bankCode } = req.body || {};
      const ipAddress =
        (req.headers['x-forwarded-for'] as string)?.split(',')[0]?.trim() ||
        req.socket?.remoteAddress ||
        '127.0.0.1';
      const result = await invoiceService.createVNPayPayment(
        { invoiceId, invoiceNumber, sessionId, voucherCode, bankCode, ipAddress },
        req.user
      );
      res.status(201).json({
        success: true,
        message: 'Khởi tạo liên kết thanh toán VNPay thành công',
        data: result,
      });
    } catch (error) {
      next(error);
    }
  }

  async handleVNPayIPN(req: Request, res: Response) {
    // VNPay 2.1.0 IPN luôn nhận HTTP 200 + JSON { RspCode, Message }
    const ipnResult = await invoiceService.handleVNPayIPN(req.query as Record<string, any>);
    res.status(200).json(ipnResult);
  }

  async verifyVNPayReturn(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      // Read-only: tuyệt đối không cập nhật DB từ Return URL
      const result = await invoiceService.verifyVNPayReturn(
        req.query as Record<string, any>,
        req.user
      );
      res.json({ success: true, data: result });
    } catch (error) {
      next(error);
    }
  }

  /**
   * MCH-04: POST /api/v1/invoices/vnpay/reconcile
   */
  async reconcileVNPayPayment(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const { transactionCode, invoiceId } = req.body || {};
      const ipAddress =
        (typeof req.headers['x-forwarded-for'] === 'string'
          ? req.headers['x-forwarded-for'].split(',')[0].trim()
          : undefined) ||
        req.socket?.remoteAddress ||
        '127.0.0.1';

      const result = await invoiceService.reconcileVNPayPayment(
        { transactionCode, invoiceId, ipAddress },
        req.user
      );
      res.json({ success: true, data: result });
    } catch (error) {
      next(error);
    }
  }

  /**
   * MCH-05: POST /api/v1/invoices/vnpay/refund
   */
  async refundVNPayPayment(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const { paymentId, transactionCode, invoiceId, reason } = req.body || {};
      const ipAddress =
        (typeof req.headers['x-forwarded-for'] === 'string'
          ? req.headers['x-forwarded-for'].split(',')[0].trim()
          : undefined) ||
        req.socket?.remoteAddress ||
        '127.0.0.1';

      const result = await invoiceService.refundVNPayPayment(
        { paymentId, transactionCode, invoiceId, reason, ipAddress },
        req.user
      );
      res.json({ success: true, data: result });
    } catch (error) {
      next(error);
    }
  }
}

export const invoiceController = new InvoiceController();

import { Response, NextFunction } from 'express';
import { AuthenticatedRequest } from '../../middleware/authMiddleware.js';
import { purchaseOrderService } from './purchase-order.service.js';
import { BadRequestError } from '../../lib/errors.js';

export class PurchaseOrderController {
  async getPurchaseOrders(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const { branchId, status, search, page, limit } = req.query;
      const result = await purchaseOrderService.getPurchaseOrders(
        {
          branchId: branchId as string | undefined,
          status: status as string | undefined,
          search: search as string | undefined,
          page: page ? Number(page) : undefined,
          limit: limit ? Number(limit) : undefined,
        },
        req.user!
      );

      res.json({
        success: true,
        data: result.purchaseOrders,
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

  async getPurchaseOrderById(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const { id } = req.params;
      const po = await purchaseOrderService.getPurchaseOrderById(id, req.user!);
      res.json({
        success: true,
        data: po,
      });
    } catch (error) {
      next(error);
    }
  }

  async createPurchaseOrder(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const po = await purchaseOrderService.createPurchaseOrder(req.body, req.user!);
      res.status(201).json({
        success: true,
        message: 'Tạo phiếu mua hàng thành công',
        data: po,
      });
    } catch (error) {
      next(error);
    }
  }

  async updateStatus(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const { id } = req.params;
      const { action, cancelReason } = req.body;

      if (!action || !['SUBMIT', 'APPROVE', 'CANCEL'].includes(action)) {
        throw new BadRequestError('Hành động chuyển trạng thái phải là SUBMIT, APPROVE hoặc CANCEL');
      }

      const updated = await purchaseOrderService.updatePurchaseOrderStatus(
        id,
        action,
        req.user!,
        { cancelReason }
      );

      res.json({
        success: true,
        message: `Cập nhật trạng thái phiếu mua hàng thành ${updated.status} thành công`,
        data: updated,
      });
    } catch (error) {
      next(error);
    }
  }

  async getReceipts(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const { id } = req.params;
      const receipts = await purchaseOrderService.getPurchaseOrderReceipts(id, req.user!);
      res.json({
        success: true,
        data: receipts,
      });
    } catch (error) {
      next(error);
    }
  }

  async receiveItems(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const { id } = req.params;
      const receipt = await purchaseOrderService.receivePurchaseOrderItems(id, req.body, req.user!);
      res.status(201).json({
        success: true,
        message: `Tiếp nhận hàng hóa thành công (${receipt.receiptNumber})`,
        data: receipt,
      });
    } catch (error) {
      next(error);
    }
  }
}

export const purchaseOrderController = new PurchaseOrderController();

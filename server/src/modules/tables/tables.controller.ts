import { Request, Response, NextFunction } from 'express';
import { tablesService } from './tables.service.js';
import { AuthenticatedRequest } from '../../middleware/authMiddleware.js';
import { resolveScopedBranchId } from '../../lib/branchScope.js';

export class TablesController {
  async getPublicStatus(req: Request, res: Response, next: NextFunction) {
    try {
      const branchId = req.query.branchId as string;
      const tables = await tablesService.getPublicTableStatus(branchId);
      res.json({ success: true, data: tables });
    } catch (error) {
      next(error);
    }
  }

  async getTables(req: Request, res: Response, next: NextFunction) {
    try {
      const queryBranchId = req.query.branchId as string | undefined;
      const user = (req as AuthenticatedRequest).user;
      const isStaff =
        !!user &&
        ['SUPER_ADMIN', 'MANAGER', 'RECEPTIONIST', 'WAITER', 'CASHIER', 'CHEF', 'INVENTORY_MANAGER'].includes(
          user.role
        );
      // DEF-SEC-04: Nhân viên không phải SUPER_ADMIN bắt buộc lọc theo chi nhánh của mình (fail-closed nếu branchId null)
      const branchId = isStaff ? resolveScopedBranchId(user, queryBranchId) : queryBranchId;
      const tables = await tablesService.getTables(branchId, isStaff);
      res.json({ success: true, data: tables });
    } catch (error) {
      next(error);
    }
  }

  async updateStatus(req: Request, res: Response, next: NextFunction) {
    try {
      const { id } = req.params;
      const { status } = req.body;
      const authUser = (req as AuthenticatedRequest).user;
      const updated = await tablesService.updateTableStatus(id, status, authUser);
      res.json({
        success: true,
        message: 'Cập nhật trạng thái bàn thành công',
        data: updated,
      });
    } catch (error) {
      next(error);
    }
  }

  async updatePositions(req: Request, res: Response, next: NextFunction) {
    try {
      const { positions } = req.body;
      const authUser = (req as AuthenticatedRequest).user;
      if (!Array.isArray(positions)) {
        return res.status(400).json({
          success: false,
          message: 'Danh sách vị trí bàn (positions) phải là một mảng hợp lệ',
        });
      }
      const updated = await tablesService.updateTablePositions(positions, authUser);
      res.json({
        success: true,
        message: 'Cập nhật vị trí sơ đồ bàn thành công',
        data: updated,
      });
    } catch (error) {
      next(error);
    }
  }
}

export const tablesController = new TablesController();

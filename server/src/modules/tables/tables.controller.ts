import { Request, Response, NextFunction } from 'express';
import { tablesService } from './tables.service.js';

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
      const branchId = req.query.branchId as string;
      const user = (req as any).user;
      const isStaff =
        user &&
        ['SUPER_ADMIN', 'ADMIN', 'MANAGER', 'RECEPTIONIST', 'WAITER', 'CASHIER'].includes(
          user.role
        );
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
      const updated = await tablesService.updateTableStatus(id, status);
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
      if (!Array.isArray(positions)) {
        return res.status(400).json({
          success: false,
          message: 'Danh sách vị trí bàn (positions) phải là một mảng hợp lệ',
        });
      }
      const updated = await tablesService.updateTablePositions(positions);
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

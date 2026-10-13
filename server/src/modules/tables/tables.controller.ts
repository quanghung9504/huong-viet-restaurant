import { Request, Response, NextFunction } from 'express';
import { tablesService } from './tables.service.js';

export class TablesController {
  async getTables(req: Request, res: Response, next: NextFunction) {
    try {
      const branchId = req.query.branchId as string;
      const tables = await tablesService.getTables(branchId);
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
}

export const tablesController = new TablesController();

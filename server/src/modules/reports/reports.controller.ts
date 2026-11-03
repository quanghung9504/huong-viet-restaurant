import { Response, NextFunction } from 'express';
import { reportsService } from './reports.service.js';
import { AuthenticatedRequest } from '../../middleware/authMiddleware.js';

export class ReportsController {
  async getDashboardSummary(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const user = req.user;
      const branchId =
        user?.role === 'SUPER_ADMIN'
          ? (req.query.branchId as string | undefined)
          : (user?.branchId || undefined);

      const data = await reportsService.getDashboardSummary(branchId);
      res.json({ success: true, data });
    } catch (error) {
      next(error);
    }
  }

  async exportCSV(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const user = req.user;
      const branchId =
        user?.role === 'SUPER_ADMIN'
          ? (req.query.branchId as string | undefined)
          : (user?.branchId || undefined);

      const csv = await reportsService.exportRevenueCSV(branchId);
      res.header('Content-Type', 'text/csv; charset=utf-8');
      res.attachment('bao-cao-doanh-thu-huong-viet.csv');
      res.send('\uFEFF' + csv); // Include UTF-8 BOM for Excel in Vietnam
    } catch (error) {
      next(error);
    }
  }
}

export const reportsController = new ReportsController();

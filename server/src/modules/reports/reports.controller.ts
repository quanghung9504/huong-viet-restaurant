import { Request, Response, NextFunction } from 'express';
import { reportsService } from './reports.service.js';

export class ReportsController {
  async getDashboardSummary(_req: Request, res: Response, next: NextFunction) {
    try {
      const data = await reportsService.getDashboardSummary();
      res.json({ success: true, data });
    } catch (error) {
      next(error);
    }
  }

  async exportCSV(_req: Request, res: Response, next: NextFunction) {
    try {
      const csv = await reportsService.exportRevenueCSV();
      res.header('Content-Type', 'text/csv; charset=utf-8');
      res.attachment('bao-cao-doanh-thu-huong-viet.csv');
      res.send('\uFEFF' + csv); // Include UTF-8 BOM for Excel in Vietnam
    } catch (error) {
      next(error);
    }
  }
}

export const reportsController = new ReportsController();

import { Response, NextFunction } from 'express';
import { reportsService } from './reports.service.js';
import { AuthenticatedRequest } from '../../middleware/authMiddleware.js';
import { BadRequestError } from '../../lib/errors.js';
import { assertStaffBranchAccess, resolveScopedBranchId } from '../../lib/branchScope.js';

function parseReportParams(req: AuthenticatedRequest) {
  const user = req.user;
  const queryBranchId = req.query.branchId as string | undefined;

  if (user && user.role !== 'SUPER_ADMIN' && queryBranchId) {
    assertStaffBranchAccess(
      user,
      queryBranchId,
      'Bạn không có quyền xem báo cáo của chi nhánh khác'
    );
  }

  const branchId = resolveScopedBranchId(user, queryBranchId);
  const startDate = req.query.startDate as string | undefined;
  const endDate = req.query.endDate as string | undefined;

  if (startDate && Number.isNaN(new Date(startDate).getTime())) {
    throw new BadRequestError('Ngày bắt đầu (startDate) không hợp lệ');
  }
  if (endDate && Number.isNaN(new Date(endDate).getTime())) {
    throw new BadRequestError('Ngày kết thúc (endDate) không hợp lệ');
  }
  if (startDate && endDate && new Date(startDate) > new Date(endDate)) {
    throw new BadRequestError('Ngày bắt đầu phải trước hoặc bằng ngày kết thúc');
  }

  return { branchId, startDate, endDate };
}

export class ReportsController {
  async getDashboardSummary(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const { branchId, startDate, endDate } = parseReportParams(req);
      const data = await reportsService.getDashboardSummary(branchId, { startDate, endDate });
      res.json({ success: true, data });
    } catch (error) {
      next(error);
    }
  }

  async exportCSV(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const { branchId, startDate, endDate } = parseReportParams(req);
      const csv = await reportsService.exportRevenueCSV(branchId, { startDate, endDate });
      res.header('Content-Type', 'text/csv; charset=utf-8');
      res.attachment('bao-cao-doanh-thu-huong-viet.csv');
      res.send('\uFEFF' + csv); // Include UTF-8 BOM for Excel in Vietnam
    } catch (error) {
      next(error);
    }
  }

  async getOperationalOverview(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const { branchId, startDate, endDate } = parseReportParams(req);
      const data = await reportsService.getOperationalOverview(branchId, { startDate, endDate });
      res.json({ success: true, data });
    } catch (error) {
      next(error);
    }
  }
}

export const reportsController = new ReportsController();

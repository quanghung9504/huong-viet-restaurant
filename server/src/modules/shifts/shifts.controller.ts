import { Request, Response, NextFunction } from 'express';
import { shiftsService } from './shifts.service.js';
import { AuthenticatedRequest } from '../../middleware/authMiddleware.js';
import { resolveScopedBranchId } from '../../lib/branchScope.js';

export class ShiftsController {
  async getShifts(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const { startDate, endDate, branchId, employeeProfileId } = req.query;
      // Scope chi nhánh fail-closed: Nếu không phải SUPER_ADMIN thì bắt buộc khớp branchId trong token
      const targetBranchId = resolveScopedBranchId(req.user, branchId as string | undefined);

      const [data, employees] = await Promise.all([
        shiftsService.getShifts({
          startDate: startDate as string,
          endDate: endDate as string,
          branchId: targetBranchId,
          employeeProfileId: employeeProfileId as string,
        }),
        shiftsService.getEmployees(targetBranchId),
      ]);

      res.json({ success: true, data, employees });
    } catch (error) {
      next(error);
    }
  }

  async createShift(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const data = await shiftsService.createShift(
        req.body,
        req.user?.userId,
        req.user?.email,
        req.user
      );
      res.status(201).json({
        success: true,
        message: 'Phân ca làm việc thành công',
        data,
      });
    } catch (error) {
      next(error);
    }
  }

  async updateShiftStatus(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const { id } = req.params;
      const { status, notes } = req.body;
      const data = await shiftsService.updateShiftStatus(
        id,
        status,
        notes,
        req.user?.userId,
        req.user?.email,
        req.user
      );
      res.json({
        success: true,
        message: 'Cập nhật trạng thái ca thành công',
        data,
      });
    } catch (error) {
      next(error);
    }
  }

  async deleteShift(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const { id } = req.params;
      await shiftsService.deleteShift(
        id,
        req.user?.userId,
        req.user?.email,
        req.user
      );
      res.json({
        success: true,
        message: 'Đã hủy phân ca làm việc',
      });
    } catch (error) {
      next(error);
    }
  }
}

export const shiftsController = new ShiftsController();

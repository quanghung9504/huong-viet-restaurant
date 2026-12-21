import { Request, Response, NextFunction } from 'express';
import { forecastService } from './forecast.service.js';
import { AuthenticatedRequest } from '../../middleware/authMiddleware.js';
import { resolveScopedBranchId } from '../../lib/branchScope.js';
import { BadRequestError, ForbiddenError } from '../../lib/errors.js';
import { prisma } from '../../lib/prisma.js';

const ALLOWED_HORIZONS = [7, 14, 30];

function parseAndValidateDays(rawDays: unknown): number {
  if (rawDays === undefined || rawDays === null || rawDays === '') return 7;
  const parsed = Number(rawDays);
  if (!Number.isInteger(parsed) || !ALLOWED_HORIZONS.includes(parsed)) {
    throw new BadRequestError('Tham số days chỉ chấp nhận giá trị 7, 14 hoặc 30 ngày');
  }
  return parsed;
}

async function resolveAndValidateBranch(
  authUser: AuthenticatedRequest['user'],
  queryBranchId?: string
): Promise<string | undefined> {
  // Reject non-SUPER_ADMIN explicitly attempting to query another branch via URL/query param
  if (authUser && authUser.role !== 'SUPER_ADMIN' && queryBranchId && queryBranchId !== authUser.branchId) {
    throw new ForbiddenError('Bạn không có quyền xem dữ liệu dự báo của chi nhánh khác');
  }

  const targetBranchId = resolveScopedBranchId(authUser, queryBranchId);

  // For SUPER_ADMIN specifying a branchId, validate it exists in PostgreSQL
  if (authUser?.role === 'SUPER_ADMIN' && targetBranchId) {
    const exists = await prisma.branch.findUnique({
      where: { id: targetBranchId },
      select: { id: true },
    });
    if (!exists) {
      throw new BadRequestError('Mã chi nhánh không tồn tại trong hệ thống');
    }
  }

  return targetBranchId;
}

export class ForecastController {
  async getRevenueForecast(req: Request, res: Response, next: NextFunction) {
    try {
      const authUser = (req as AuthenticatedRequest).user;
      const days = parseAndValidateDays(req.query.days);
      const queryBranchId = req.query.branchId as string | undefined;
      const targetBranchId = await resolveAndValidateBranch(authUser, queryBranchId);

      const data = await forecastService.getRevenueForecast(targetBranchId, undefined, days);
      res.json({ success: true, data });
    } catch (error) {
      next(error);
    }
  }

  async getIngredientForecast(req: Request, res: Response, next: NextFunction) {
    try {
      const authUser = (req as AuthenticatedRequest).user;
      const days = parseAndValidateDays(req.query.days);
      const queryBranchId = req.query.branchId as string | undefined;
      const targetBranchId = await resolveAndValidateBranch(authUser, queryBranchId);

      const data = await forecastService.getIngredientDemandForecast(targetBranchId, days);
      res.json({ success: true, data });
    } catch (error) {
      next(error);
    }
  }
}

export const forecastController = new ForecastController();

import { Request, Response, NextFunction } from 'express';
import { sessionService } from './session.service.js';
import { AuthenticatedRequest } from '../../middleware/authMiddleware.js';

export class SessionController {
  async getTableSession(req: Request, res: Response, next: NextFunction) {
    try {
      const { tableCode } = req.params;
      const user = (req as AuthenticatedRequest).user;
      const sessionToken =
        (req.headers['x-session-token'] as string) ||
        (req.query.sessionToken as string) ||
        (req.query.token as string) ||
        undefined;
      const branchId = (req.query.branchId as string) || undefined;
      const session = await sessionService.getSessionByTable(tableCode, user, sessionToken, branchId);
      res.json({ success: true, data: session });
    } catch (error) {
      next(error);
    }
  }

  async getMyActiveSession(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const userId = req.user!.userId;
      const session = await sessionService.getMyActiveSession(userId);
      res.json({ success: true, data: session });
    } catch (error) {
      next(error);
    }
  }

  async requestWalkIn(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const { tableCode, guestCount, branchId } = req.body;
      const userId = req.user!.userId;
      const session = await sessionService.requestWalkInSession({
        tableCode,
        guestCount: Number(guestCount),
        branchId,
        userId,
      });
      res.status(201).json({
        success: true,
        message: `Đã mở bàn ${tableCode} thành công cho quý khách!`,
        data: session,
      });
    } catch (error) {
      next(error);
    }
  }

  async requestPayment(req: Request, res: Response, next: NextFunction) {
    try {
      const { id } = req.params;
      const user = (req as AuthenticatedRequest).user;
      const sessionToken =
        (req.headers['x-session-token'] as string) ||
        (req.body?.sessionToken as string) ||
        (req.query.sessionToken as string) ||
        undefined;
      const result = await sessionService.requestPayment(id, user, sessionToken);
      res.json(result);
    } catch (error) {
      next(error);
    }
  }

  async callStaff(req: Request, res: Response, next: NextFunction) {
    try {
      const { tableCode } = req.params;
      const { reason, branchId } = req.body || {};
      const resolvedBranchId = (branchId || req.query.branchId) as string | undefined;
      const result = await sessionService.callStaff(tableCode, reason, resolvedBranchId);
      res.json({ success: true, message: result.message });
    } catch (error) {
      next(error);
    }
  }

  async transferTable(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const { id } = req.params;
      const { targetTableId, reason } = req.body || {};
      const result = await sessionService.transferTable(id, targetTableId, req.user!, reason);
      res.json({
        success: true,
        message: `Đã chuyển bàn thành công từ ${result.fromTable.code} sang ${result.toTable.code}`,
        data: result,
      });
    } catch (error) {
      next(error);
    }
  }
}

export const sessionController = new SessionController();

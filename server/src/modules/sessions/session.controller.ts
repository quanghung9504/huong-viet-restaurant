import { Request, Response, NextFunction } from 'express';
import { sessionService } from './session.service.js';

export class SessionController {
  async getTableSession(req: Request, res: Response, next: NextFunction) {
    try {
      const { tableCode } = req.params;
      const session = await sessionService.getSessionByTable(tableCode);
      res.json({ success: true, data: session });
    } catch (error) {
      next(error);
    }
  }

  async callStaff(req: Request, res: Response, next: NextFunction) {
    try {
      const { tableCode } = req.params;
      const { reason } = req.body;
      const result = await sessionService.callStaff(tableCode, reason);
      res.json({ success: true, message: result.message });
    } catch (error) {
      next(error);
    }
  }
}

export const sessionController = new SessionController();

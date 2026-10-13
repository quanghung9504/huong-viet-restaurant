import { Request, Response, NextFunction } from 'express';
import { reservationService } from './reservation.service.js';
import { AuthenticatedRequest } from '../../middleware/authMiddleware.js';

export class ReservationController {
  async createReservation(req: Request, res: Response, next: NextFunction) {
    try {
      const authUser = (req as AuthenticatedRequest).user;
      const reservation = await reservationService.createReservation({
        ...req.body,
        userId: authUser?.userId,
      });

      res.status(201).json({
        success: true,
        message: 'Đặt bàn trực tuyến thành công! Mã đặt bàn đã được khởi tạo.',
        data: reservation,
      });
    } catch (error) {
      next(error);
    }
  }

  async getReservations(req: Request, res: Response, next: NextFunction) {
    try {
      const branchId = req.query.branchId as string;
      const list = await reservationService.getReservations(branchId);
      res.json({ success: true, data: list });
    } catch (error) {
      next(error);
    }
  }

  async getByCode(req: Request, res: Response, next: NextFunction) {
    try {
      const { code } = req.params;
      const reservation = await reservationService.getReservationByCode(code);
      res.json({ success: true, data: reservation });
    } catch (error) {
      next(error);
    }
  }

  async checkIn(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const { id } = req.params;
      const result = await reservationService.checkInReservation(id, req.user!.userId);
      res.json({
        success: true,
        message: 'Khách hàng check-in thành công. Phiên phục vụ đã sẵn sàng.',
        data: result,
      });
    } catch (error) {
      next(error);
    }
  }

  async updateStatus(req: Request, res: Response, next: NextFunction) {
    try {
      const { id } = req.params;
      const { status, tableId, cancellationReason } = req.body;
      const updated = await reservationService.updateStatus(id, status, {
        tableId,
        cancellationReason,
      });
      res.json({
        success: true,
        message: 'Cập nhật trạng thái đặt bàn thành công',
        data: updated,
      });
    } catch (error) {
      next(error);
    }
  }
}

export const reservationController = new ReservationController();

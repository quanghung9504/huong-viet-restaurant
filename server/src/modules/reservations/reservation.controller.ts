import { Request, Response, NextFunction } from 'express';
import { reservationService } from './reservation.service.js';
import { AuthenticatedRequest } from '../../middleware/authMiddleware.js';
import { resolveScopedBranchId } from '../../lib/branchScope.js';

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

  async checkCapacity(req: Request, res: Response, next: NextFunction) {
    try {
      const branchId = (req.query.branchId as string) || 'branch-001';
      const guestCount = parseInt(req.query.guestCount as string, 10);
      const reservationTime = (req.query.reservationTime as string) || new Date().toISOString();
      const areaId = req.query.areaId as string;
      const durationMinutes = req.query.durationMinutes ? parseInt(req.query.durationMinutes as string, 10) : 90;

      const result = await reservationService.checkCapacity({
        branchId,
        guestCount,
        reservationTime,
        durationMinutes,
        areaId,
      });

      res.json({
        success: true,
        data: result,
      });
    } catch (error) {
      next(error);
    }
  }

  async getReservations(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const requestedBranchId = req.query.branchId as string | undefined;
      const branchId = resolveScopedBranchId(req.user, requestedBranchId);

      const list = await reservationService.getReservations(branchId);
      res.json({ success: true, data: list });
    } catch (error) {
      next(error);
    }
  }

  async getMyReservations(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const list = await reservationService.getUserReservations(req.user!.userId);
      res.json({ success: true, data: list });
    } catch (error) {
      next(error);
    }
  }

  async cancelMyReservation(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const { id } = req.params;
      const { cancellationReason } = req.body;
      const result = await reservationService.cancelUserReservation(
        id,
        req.user!.userId,
        cancellationReason
      );
      res.json({
        success: true,
        message: 'Đã hủy lượt đặt bàn thành công',
        data: result,
      });
    } catch (error) {
      next(error);
    }
  }

  async getByCode(req: Request, res: Response, next: NextFunction) {
    try {
      const { code } = req.params;
      const phone = (req.query.phone as string | undefined) || undefined;
      const user = (req as AuthenticatedRequest).user;
      const reservation = await reservationService.getReservationByCode(code, phone, user);
      res.json({ success: true, data: reservation });
    } catch (error) {
      next(error);
    }
  }

  async cancelByLookupCode(req: Request, res: Response, next: NextFunction) {
    try {
      const { code } = req.params;
      const { cancellationReason, phone } = req.body;
      const user = (req as AuthenticatedRequest).user;
      const result = await reservationService.cancelReservationByLookupCode(
        code,
        cancellationReason,
        phone,
        user
      );
      res.json({
        success: true,
        message: 'Đã hủy lượt đặt bàn thành công',
        data: result,
      });
    } catch (error) {
      next(error);
    }
  }

  async checkIn(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const { id } = req.params;
      const result = await reservationService.checkInReservation(id, req.user!.userId, req.user);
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
      const authUser = (req as AuthenticatedRequest).user;
      const updated = await reservationService.updateStatus(
        id,
        status,
        {
          tableId,
          cancellationReason,
        },
        authUser
      );
      res.json({
        success: true,
        message: 'Cập nhật trạng thái đặt bàn thành công',
        data: updated,
      });
    } catch (error) {
      next(error);
    }
  }

  async confirmDeposit(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const { id } = req.params;
      const { mode, paymentReference, reason } = req.body || {};
      const result = await reservationService.confirmDeposit(
        id,
        {
          mode: mode === 'EXCEPTION' ? 'EXCEPTION' : 'PAID',
          paymentReference,
          reason,
        },
        req.user!
      );
      res.json({
        success: true,
        message:
          mode === 'EXCEPTION'
            ? 'Đã duyệt ngoại lệ không cần cọc trước và xác nhận đặt bàn'
            : result.alreadyConfirmed
            ? 'Tiền cọc đặt bàn đã được xác nhận trước đó'
            : 'Đã xác nhận thanh toán tiền cọc và chuyển đặt bàn sang Đã xác nhận',
        data: result.reservation,
        alreadyConfirmed: result.alreadyConfirmed || false,
      });
    } catch (error) {
      next(error);
    }
  }
}

export const reservationController = new ReservationController();

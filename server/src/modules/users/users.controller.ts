import { Response, NextFunction } from 'express';
import { usersService } from './users.service.js';
import { AuthenticatedRequest } from '../../middleware/authMiddleware.js';

export class UsersController {
  async getUsers(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const { role, branchId, search } = req.query;
      const users = await usersService.getUsers(
        {
          role: role as string,
          branchId: branchId as string,
          search: search as string,
        },
        req.user!.role,
        req.user!.branchId
      );
      res.json({ success: true, data: users });
    } catch (error) {
      next(error);
    }
  }

  async createUser(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const newUser = await usersService.createUser(
        req.body,
        req.user!.userId,
        req.user!.email,
        req.user!.role,
        req.user!.branchId
      );
      res.status(201).json({
        success: true,
        message: 'Tạo tài khoản thành công',
        data: newUser,
      });
    } catch (error) {
      next(error);
    }
  }

  async updateUser(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const { id } = req.params;
      const updated = await usersService.updateUser(
        id,
        req.body,
        req.user!.userId,
        req.user!.email,
        req.user!.role,
        req.user!.branchId
      );
      res.json({
        success: true,
        message: 'Cập nhật tài khoản thành công',
        data: updated,
      });
    } catch (error) {
      next(error);
    }
  }

  async toggleStatus(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const { id } = req.params;
      const { isActive } = req.body;
      const updated = await usersService.updateUser(
        id,
        { isActive },
        req.user!.userId,
        req.user!.email,
        req.user!.role,
        req.user!.branchId
      );
      res.json({
        success: true,
        message: `Tài khoản đã ${isActive ? 'kích hoạt' : 'vô hiệu hóa'}`,
        data: updated,
      });
    } catch (error) {
      next(error);
    }
  }
}

export const usersController = new UsersController();

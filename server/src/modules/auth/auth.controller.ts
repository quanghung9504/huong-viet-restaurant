import { Request, Response, NextFunction } from 'express';
import { authService } from './auth.service.js';
import { AuthenticatedRequest } from '../../middleware/authMiddleware.js';

export class AuthController {
  async login(req: Request, res: Response, next: NextFunction) {
    try {
      const { email, password } = req.body;
      const result = await authService.login(email, password);
      res.json({
        success: true,
        message: 'Đăng nhập thành công',
        data: result,
      });
    } catch (error) {
      next(error);
    }
  }

  async sendRegisterCode(req: Request, res: Response, next: NextFunction) {
    try {
      const { channel, target } = req.body;
      const result = await authService.sendRegistrationCode(channel, target);
      res.json({
        success: true,
        message:
          result.channel === 'EMAIL'
            ? 'Đã gửi mã OTP xác thực đến Email của bạn'
            : 'Đã gửi mã OTP xác thực đến Số điện thoại của bạn',
        data: result,
      });
    } catch (error) {
      next(error);
    }
  }

  async verifyRegisterCode(req: Request, res: Response, next: NextFunction) {
    try {
      const { challengeToken, otp } = req.body;
      const result = await authService.verifyRegistrationCode(challengeToken, otp);
      res.json({
        success: true,
        message: 'Xác thực thành công. Bạn có thể hoàn tất đăng ký tài khoản.',
        data: result,
      });
    } catch (error) {
      next(error);
    }
  }

  async register(req: Request, res: Response, next: NextFunction) {
    try {
      const result = await authService.register(req.body);
      res.status(201).json({
        success: true,
        message: 'Đăng ký tài khoản thành công',
        data: result,
      });
    } catch (error) {
      next(error);
    }
  }

  async getMe(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const user = await authService.getProfile(req.user!.userId);
      res.json({
        success: true,
        data: user,
      });
    } catch (error) {
      next(error);
    }
  }

  async logout(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      await authService.logout(req.user!);
      res.json({
        success: true,
        message: 'Đăng xuất thành công',
      });
    } catch (error) {
      next(error);
    }
  }

  async changePassword(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const { currentPassword, newPassword } = req.body;
      const result = await authService.changePassword(
        req.user!.userId,
        currentPassword,
        newPassword
      );
      res.json({
        success: true,
        message: result.message,
      });
    } catch (error) {
      next(error);
    }
  }
}

export const authController = new AuthController();

import { Request, Response, NextFunction } from 'express';
import { verifyToken, TokenPayload } from '../lib/jwt.js';
import { UnauthorizedError, ForbiddenError } from '../lib/errors.js';

export interface AuthenticatedRequest extends Request {
  user?: TokenPayload;
}

export function authenticate(
  req: AuthenticatedRequest,
  _res: Response,
  next: NextFunction
) {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      throw new UnauthorizedError('Token xác thực không được cung cấp');
    }

    const token = authHeader.split(' ')[1];
    const decoded = verifyToken(token);
    req.user = decoded;
    next();
  } catch (error: any) {
    if (error.name === 'TokenExpiredError') {
      return next(new UnauthorizedError('Phiên đăng nhập đã hết hạn, vui lòng đăng nhập lại'));
    }
    if (error.name === 'JsonWebTokenError') {
      return next(new UnauthorizedError('Token không hợp lệ'));
    }
    next(error);
  }
}

export function requireRoles(...roles: string[]) {
  return (req: AuthenticatedRequest, _res: Response, next: NextFunction) => {
    if (!req.user) {
      return next(new UnauthorizedError('Vui lòng đăng nhập'));
    }

    if (req.user.role === 'SUPER_ADMIN') {
      return next(); // SUPER_ADMIN has full permissions
    }

    if (!roles.includes(req.user.role)) {
      return next(
        new ForbiddenError(
          `Bạn không có quyền thực hiện thao tác này (Yêu cầu vai trò: ${roles.join(', ')})`
        )
      );
    }

    next();
  };
}

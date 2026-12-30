import { Request, Response, NextFunction } from 'express';
import { verifyToken, isTokenRevoked, TokenPayload } from '../lib/jwt.js';
import { UnauthorizedError, ForbiddenError } from '../lib/errors.js';
import { hasPermission, hasAnyPermission, Permission } from '../lib/permissions.js';
import { prisma } from '../lib/prisma.js';

export interface AuthenticatedRequest extends Request {
  user?: TokenPayload;
}

/**
 * Wave 2A (DEF-SEC-09): Xác minh trạng thái hoạt động (isActive) thực tế của tài khoản trong PostgreSQL.
 * - Từ chối ngay lập tức (401) nếu bản ghi User có isActive === false.
 * - Trong Production, từ chối cả khi không tìm thấy user trong DB.
 */
export async function verifyUserIsActive(userId: string): Promise<boolean> {
  try {
    const dbUser = await prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, isActive: true },
    });
    if (!dbUser) {
      return process.env.NODE_ENV !== 'production';
    }
    return dbUser.isActive === true;
  } catch {
    return process.env.NODE_ENV !== 'production';
  }
}

export async function authenticate(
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

    if (isTokenRevoked(decoded.jti)) {
      throw new UnauthorizedError('Phiên đăng nhập đã được đăng xuất, vui lòng đăng nhập lại');
    }

    const active = await verifyUserIsActive(decoded.userId);
    if (!active) {
      throw new UnauthorizedError('Tài khoản của bạn đã bị vô hiệu hóa hoặc không còn hoạt động');
    }

    req.user = decoded;
    next();
  } catch (error: any) {
    if (error.name === 'TokenExpiredError') {
      return next(new UnauthorizedError('Phiên đăng nhập đã hết hạn, vui lòng đăng nhập lại'));
    }
    if (error.name === 'JsonWebTokenError' || error.name === 'NotBeforeError') {
      return next(new UnauthorizedError('Token không hợp lệ'));
    }
    next(error);
  }
}

/**
 * Optional authentication middleware: if bearer token is present, decode it.
 * If not present, proceeds without setting req.user.
 */
export async function optionalAuthenticate(
  req: AuthenticatedRequest,
  _res: Response,
  next: NextFunction
) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return next();
  }
  try {
    const token = authHeader.split(' ')[1];
    const decoded = verifyToken(token);
    const active = await verifyUserIsActive(decoded.userId);
    if (!active) {
      return next(new UnauthorizedError('Tài khoản của bạn đã bị vô hiệu hóa hoặc không còn hoạt động'));
    }
    req.user = decoded;
  } catch (err) {
    // ignore invalid optional token
  }
  next();
}

/**
 * Role-based authorization
 */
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

/**
 * Fine-grained permission authorization: checks if user role has required permission
 */
export function requirePermissions(...permissions: Permission[]) {
  return (req: AuthenticatedRequest, _res: Response, next: NextFunction) => {
    if (!req.user) {
      return next(new UnauthorizedError('Vui lòng đăng nhập'));
    }

    if (req.user.role === 'SUPER_ADMIN') {
      return next();
    }

    const allowed = permissions.every((p) => hasPermission(req.user!.role, p));
    if (!allowed) {
      return next(
        new ForbiddenError(
          `Bạn không có quyền thực hiện thao tác này (Yêu cầu quyền: ${permissions.join(', ')})`
        )
      );
    }

    next();
  };
}

/**
 * Fine-grained permission check for ANY of the specified permissions
 */
export function requireAnyPermission(...permissions: Permission[]) {
  return (req: AuthenticatedRequest, _res: Response, next: NextFunction) => {
    if (!req.user) {
      return next(new UnauthorizedError('Vui lòng đăng nhập'));
    }

    if (req.user.role === 'SUPER_ADMIN') {
      return next();
    }

    const allowed = hasAnyPermission(req.user.role, permissions);
    if (!allowed) {
      return next(
        new ForbiddenError(
          `Bạn không có quyền thực hiện thao tác này (Yêu cầu một trong các quyền: ${permissions.join(', ')})`
        )
      );
    }

    next();
  };
}

/**
 * Branch scoping: ensures staff from Branch A cannot access/modify Branch B
 */
export function requireBranchScope(
  branchExtractor?: (req: Request) => string | undefined
): (req: AuthenticatedRequest, _res: Response, next: NextFunction) => void {
  return (req: AuthenticatedRequest, _res: Response, next: NextFunction) => {
    if (!req.user) {
      return next(new UnauthorizedError('Vui lòng đăng nhập'));
    }

    // SUPER_ADMIN has system-wide cross-branch access
    if (req.user.role === 'SUPER_ADMIN') {
      return next();
    }

    // Target branchId can come from custom extractor or query or body or headers
    let targetBranchId: string | undefined;
    if (branchExtractor) {
      targetBranchId = branchExtractor(req);
    } else {
      targetBranchId =
        (req.query?.branchId as string) ||
        (req.body?.branchId as string) ||
        (req.params?.branchId as string) ||
        (req.headers['x-branch-id'] as string);
    }

    // If staff user has a designated branch and targets a different branch
    if (req.user.branchId && targetBranchId && req.user.branchId !== targetBranchId) {
      return next(
        new ForbiddenError(
          'Bạn không có quyền truy cập hoặc thao tác dữ liệu thuộc chi nhánh khác'
        )
      );
    }

    next();
  };
}

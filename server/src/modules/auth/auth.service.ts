import bcrypt from 'bcryptjs';
import { prisma, isPersistentDatabaseRequired } from '../../lib/prisma.js';
import { inMemoryDB } from '../../lib/mockData.js';
import { generateToken } from '../../lib/jwt.js';
import { UnauthorizedError, BadRequestError, ConflictError } from '../../lib/errors.js';
import { logger } from '../../lib/logger.js';
import { recordAuditLog } from '../../lib/audit.js';

export class AuthService {
  async login(email: string, password: string) {
    try {
      const user = await prisma.user.findUnique({ where: { email } });
      if (user) {
        if (!user.isActive) {
          throw new UnauthorizedError('Tài khoản của bạn đã bị vô hiệu hóa');
        }

        // 1. Kiểm tra tài khoản có đang bị tạm khóa do nhập sai nhiều lần hay không
        if (user.lockedUntil && new Date(user.lockedUntil) > new Date()) {
          const minutesRemaining = Math.ceil(
            (new Date(user.lockedUntil).getTime() - Date.now()) / (60 * 1000)
          );
          throw new UnauthorizedError(
            `Tài khoản tạm thời bị khóa do nhập sai mật khẩu quá 5 lần. Vui lòng thử lại sau ${minutesRemaining} phút.`
          );
        }

        const isMatch = await bcrypt.compare(password, user.passwordHash);
        if (!isMatch) {
          // Tăng biến đếm đăng nhập sai an toàn nguyên tử (Atomic Increment) trên PostgreSQL
          const updatedUser = await prisma.user.update({
            where: { id: user.id },
            data: {
              failedLoginAttempts: { increment: 1 },
            },
            select: { id: true, failedLoginAttempts: true },
          });

          const newAttempts = updatedUser.failedLoginAttempts;
          const shouldLock = newAttempts >= 5;
          if (shouldLock) {
            await prisma.user.update({
              where: { id: user.id },
              data: {
                lockedUntil: new Date(Date.now() + 15 * 60 * 1000),
              },
            });
          }

          await recordAuditLog({
            userEmail: email,
            action: 'LOGIN_FAILED',
            entity: 'User',
            entityId: user.id,
            newValues: { reason: 'Sai mật khẩu', attempts: newAttempts, locked: shouldLock },
          });

          if (shouldLock) {
            throw new UnauthorizedError(
              'Bạn đã nhập sai mật khẩu 5 lần liên tiếp. Tài khoản đã bị tạm khóa 15 phút để bảo vệ an toàn.'
            );
          }

          throw new UnauthorizedError('Email hoặc mật khẩu không chính xác');
        }

        // Đăng nhập thành công: Reset số lần sai và mở khóa (nếu có)
        if (user.failedLoginAttempts > 0 || user.lockedUntil) {
          await prisma.user.update({
            where: { id: user.id },
            data: {
              failedLoginAttempts: 0,
              lockedUntil: null,
            },
          });
        }

        const token = generateToken({
          userId: user.id,
          email: user.email,
          role: user.role,
          fullName: user.fullName,
          branchId: user.branchId,
        });

        await recordAuditLog({
          userEmail: user.email,
          action: 'LOGIN_SUCCESS',
          entity: 'User',
          entityId: user.id,
          newValues: { role: user.role, branchId: user.branchId },
        });

          return {
            user: {
              id: user.id,
              email: user.email,
              fullName: user.fullName,
              role: user.role,
              phone: user.phone,
              branchId: user.branchId,
            },
            token,
          };
        } else {
          if (isPersistentDatabaseRequired()) {
            throw new UnauthorizedError('Email hoặc mật khẩu không chính xác');
          }
        }
      } catch (err: any) {
        if (err instanceof UnauthorizedError) throw err;
        if (isPersistentDatabaseRequired()) {
          logger.error('Lỗi xác thực cơ sở dữ liệu bền vững: ' + err.message);
          throw new UnauthorizedError('Hệ thống cơ sở dữ liệu không khả dụng trong môi trường bảo đảm dữ liệu.');
        }
        logger.warn('Prisma DB không phản hồi, kiểm tra tài khoản bộ nhớ đệm: ' + err.message);
      }

      // In-memory fallback (chỉ cho phép trong Development/Test khi không yêu cầu persistent DB)
      if (isPersistentDatabaseRequired()) {
        throw new UnauthorizedError('Email hoặc mật khẩu không chính xác');
      }

    const memUser = inMemoryDB.users.find((u) => u.email.toLowerCase() === email.toLowerCase());
    if (!memUser) {
      throw new UnauthorizedError('Email hoặc mật khẩu không chính xác');
    }

    // Default password for all demo accounts is 'Admin@123456'
    if (password !== 'Admin@123456' && password !== '123456') {
      throw new UnauthorizedError('Email hoặc mật khẩu không chính xác');
    }

    const token = generateToken({
      userId: memUser.id,
      email: memUser.email,
      role: memUser.role,
      fullName: memUser.fullName,
      branchId: (memUser as any).branchId || null,
    });

    return {
      user: memUser,
      token,
    };
  }

  async register(data: { email: string; password: string; fullName: string; phone: string }) {
    const passwordHash = await bcrypt.hash(data.password, 10);

    try {
      const existing = await prisma.user.findFirst({
        where: { OR: [{ email: data.email }, { phone: data.phone }] },
      });
      if (existing) {
        throw new ConflictError('Email hoặc số điện thoại đã được đăng ký');
      }

      const user = await prisma.user.create({
        data: {
          email: data.email,
          phone: data.phone,
          passwordHash,
          fullName: data.fullName,
          role: 'CUSTOMER',
        },
      });

      const token = generateToken({
        userId: user.id,
        email: user.email,
        role: user.role,
        fullName: user.fullName,
      });

      return {
        user: {
          id: user.id,
          email: user.email,
          fullName: user.fullName,
          role: user.role,
          phone: user.phone,
        },
        token,
      };
    } catch (err: any) {
      if (err instanceof ConflictError) throw err;
      if (isPersistentDatabaseRequired()) {
        logger.error('Lỗi đăng ký tài khoản trên cơ sở dữ liệu bền vững: ' + err.message);
        throw new Error('Chế độ bảo đảm dữ liệu bền vững: Đăng ký bị từ chối do cơ sở dữ liệu không khả dụng.');
      }
      logger.warn('Tạo user trong bộ nhớ đệm: ' + err.message);

      const memExists = inMemoryDB.users.find((u) => u.email === data.email);
      if (memExists) throw new ConflictError('Email đã được đăng ký');

      const newUser = {
        id: `usr-${Date.now()}`,
        email: data.email,
        phone: data.phone,
        fullName: data.fullName,
        role: 'CUSTOMER',
        branchId: null as string | null,
        isActive: true,
      };
      inMemoryDB.users.push(newUser as any);

      const token = generateToken({
        userId: newUser.id,
        email: newUser.email,
        role: newUser.role,
        fullName: newUser.fullName,
        branchId: null,
      });

      return { user: newUser, token };
    }
  }

  async getProfile(userId: string) {
    try {
      const user = await prisma.user.findUnique({
        where: { id: userId },
        select: {
          id: true,
          email: true,
          fullName: true,
          phone: true,
          role: true,
          branchId: true,
          branch: { select: { id: true, name: true, code: true } },
          loyaltyPoints: true,
          membershipTier: true,
          createdAt: true,
          isActive: true,
        },
      });
      if (user) {
        if (user.isActive === false) {
          throw new UnauthorizedError('Tài khoản của bạn đã bị vô hiệu hóa');
        }
        return user;
      }
    } catch (err: any) {
      if (err instanceof UnauthorizedError) throw err;
      if (isPersistentDatabaseRequired()) {
        throw new UnauthorizedError('Hệ thống cơ sở dữ liệu không khả dụng trong môi trường bảo đảm dữ liệu.');
      }
    }

    if (isPersistentDatabaseRequired()) {
      throw new UnauthorizedError('Người dùng không tồn tại');
    }

    const memUser = inMemoryDB.users.find((u) => u.id === userId);
    if (!memUser) throw new UnauthorizedError('Người dùng không tồn tại');
    return {
      ...memUser,
      loyaltyPoints: 120,
      membershipTier: 'SILVER',
      createdAt: new Date().toISOString(),
    };
  }
}

export const authService = new AuthService();

import bcrypt from 'bcryptjs';
import { prisma, isPersistentDatabaseRequired } from '../../lib/prisma.js';
import { inMemoryDB } from '../../lib/mockData.js';
import { BadRequestError, ConflictError, ForbiddenError, NotFoundError } from '../../lib/errors.js';
import { recordAuditLog } from '../../lib/audit.js';
import { logger } from '../../lib/logger.js';

export class UsersService {
  async getUsers(
    filter: { role?: string; branchId?: string; search?: string },
    callerRole: string,
    callerBranchId?: string | null
  ) {
    // If manager, force scoping to caller's branch (DEF-SEC-04: Fail-Closed when branchId is null)
    let effectiveBranchId = filter.branchId;
    if (callerRole !== 'SUPER_ADMIN') {
      if (!callerBranchId) {
        throw new ForbiddenError('Tài khoản quản lý chưa được gán chi nhánh hợp lệ');
      }
      effectiveBranchId = callerBranchId;
    }

    try {
      const where: any = {};
      if (effectiveBranchId) where.branchId = effectiveBranchId;
      if (filter.role) where.role = filter.role;
      if (filter.search) {
        where.OR = [
          { fullName: { contains: filter.search, mode: 'insensitive' } },
          { email: { contains: filter.search, mode: 'insensitive' } },
          { phone: { contains: filter.search } },
        ];
      }

      const users = await prisma.user.findMany({
        where,
        select: {
          id: true,
          email: true,
          phone: true,
          fullName: true,
          role: true,
          branchId: true,
          branch: { select: { id: true, name: true, code: true } },
          isActive: true,
          loyaltyPoints: true,
          membershipTier: true,
          createdAt: true,
          employeeProfile: true,
        },
        orderBy: { createdAt: 'desc' },
      });
      return users;
    } catch (err: any) {
      if (isPersistentDatabaseRequired()) {
        logger.error('Prisma getUsers failed in persistent DB mode: ' + err.message);
        throw err;
      }
      logger.warn('Prisma get users fallback: ' + err.message);
    }

    // In-memory fallback
    return inMemoryDB.users
      .filter((u) => {
        if (effectiveBranchId && (u as any).branchId !== effectiveBranchId) return false;
        if (filter.role && u.role !== filter.role) return false;
        if (filter.search) {
          const s = filter.search.toLowerCase();
          return u.fullName.toLowerCase().includes(s) || u.email.toLowerCase().includes(s);
        }
        return true;
      })
      .map((u) => ({
        ...u,
        branch: inMemoryDB.branches.find((b) => b.id === (u as any).branchId),
      }));
  }

  async createUser(
    data: {
      email: string;
      password: string;
      fullName: string;
      phone: string;
      role: any;
      branchId?: string | null;
    },
    callerUserId: string,
    callerEmail: string,
    callerRole: string,
    callerBranchId?: string | null
  ) {
    // Role validation
    if (callerRole === 'MANAGER') {
      if (!callerBranchId) {
        throw new ForbiddenError('Tài khoản quản lý chưa được gán chi nhánh hợp lệ');
      }
      if (['SUPER_ADMIN', 'MANAGER'].includes(data.role)) {
        throw new ForbiddenError('Quản lý chi nhánh không thể tạo tài khoản Admin hoặc Quản lý khác');
      }
      data.branchId = callerBranchId;
    }

    const passwordHash = await bcrypt.hash(data.password, 10);

    try {
      const existing = await prisma.user.findFirst({
        where: { OR: [{ email: data.email }, { phone: data.phone }] },
      });
      if (existing) {
        throw new ConflictError('Email hoặc số điện thoại đã tồn tại trong hệ thống');
      }

      const newUser = await prisma.user.create({
        data: {
          email: data.email,
          phone: data.phone,
          passwordHash,
          fullName: data.fullName,
          role: data.role,
          branchId: data.branchId || null,
          isActive: true,
        },
        select: {
          id: true,
          email: true,
          phone: true,
          fullName: true,
          role: true,
          branchId: true,
          isActive: true,
          createdAt: true,
        },
      });

      await recordAuditLog({
        userId: callerUserId,
        userEmail: callerEmail,
        action: 'CREATE_USER',
        entity: 'User',
        entityId: newUser.id,
        newValues: { email: newUser.email, role: newUser.role, branchId: newUser.branchId },
      });

      return newUser;
    } catch (err: any) {
      if (err instanceof ConflictError || err instanceof ForbiddenError) throw err;
      if (isPersistentDatabaseRequired()) {
        logger.error('Prisma createUser failed in persistent DB mode: ' + err.message);
        throw err;
      }
      logger.warn('Prisma create user fallback: ' + err.message);
    }

    const memUser = {
      id: `usr-${Date.now()}`,
      email: data.email,
      phone: data.phone,
      fullName: data.fullName,
      role: data.role,
      branchId: data.branchId || null,
      isActive: true,
    };
    inMemoryDB.users.unshift(memUser as any);

    await recordAuditLog({
      userId: callerUserId,
      userEmail: callerEmail,
      action: 'CREATE_USER',
      entity: 'User',
      entityId: memUser.id,
      newValues: { email: memUser.email, role: memUser.role },
    });

    return memUser;
  }

  async updateUser(
    id: string,
    data: {
      fullName?: string;
      phone?: string;
      role?: any;
      branchId?: string | null;
      isActive?: boolean;
    },
    callerUserId: string,
    callerEmail: string,
    callerRole: string,
    callerBranchId?: string | null
  ) {
    try {
      const existing = await prisma.user.findUnique({ where: { id } });
      if (!existing) throw new NotFoundError('Không tìm thấy người dùng');

      // Security check (DEF-SEC-04 Fail-Closed): Manager cannot update users outside their branch, users with null branchId, or SUPER_ADMIN
      if (callerRole !== 'SUPER_ADMIN') {
        if (existing.role === 'SUPER_ADMIN') {
          throw new ForbiddenError('Không có quyền chỉnh sửa tài khoản Quản trị hệ thống');
        }
        if (!callerBranchId || !existing.branchId || existing.branchId !== callerBranchId) {
          throw new ForbiddenError('Không có quyền chỉnh sửa nhân sự của chi nhánh khác hoặc không thuộc chi nhánh');
        }
        if (data.role && ['SUPER_ADMIN', 'MANAGER'].includes(data.role)) {
          throw new ForbiddenError('Không có quyền gán vai trò này');
        }
        delete data.branchId; // Manager cannot change branch assignment
      }

      const updated = await prisma.user.update({
        where: { id },
        data: {
          ...(data.fullName && { fullName: data.fullName }),
          ...(data.phone && { phone: data.phone }),
          ...(data.role && callerRole === 'SUPER_ADMIN' && { role: data.role }),
          ...(data.branchId !== undefined && callerRole === 'SUPER_ADMIN' && { branchId: data.branchId }),
          ...(data.isActive !== undefined && { isActive: data.isActive }),
        },
        select: {
          id: true,
          email: true,
          phone: true,
          fullName: true,
          role: true,
          branchId: true,
          isActive: true,
        },
      });

      await recordAuditLog({
        userId: callerUserId,
        userEmail: callerEmail,
        action: 'UPDATE_USER',
        entity: 'User',
        entityId: id,
        oldValues: { role: existing.role, isActive: existing.isActive, branchId: existing.branchId },
        newValues: data,
      });

      return updated;
    } catch (err: any) {
      if (err instanceof NotFoundError || err instanceof ForbiddenError) throw err;
      if (isPersistentDatabaseRequired()) {
        if (err?.code === 'P2025') throw new NotFoundError('Không tìm thấy người dùng');
        logger.error('Prisma updateUser failed in persistent DB mode: ' + err.message);
        throw err;
      }
      logger.warn('Prisma update user fallback: ' + err.message);
    }

    const memUser = inMemoryDB.users.find((u) => u.id === id);
    if (!memUser) throw new NotFoundError('Không tìm thấy người dùng');
    if (data.fullName) memUser.fullName = data.fullName;
    if (data.phone) memUser.phone = data.phone;
    if (data.role && callerRole === 'SUPER_ADMIN') memUser.role = data.role;
    if (data.isActive !== undefined) memUser.isActive = data.isActive;

    return memUser;
  }
}

export const usersService = new UsersService();

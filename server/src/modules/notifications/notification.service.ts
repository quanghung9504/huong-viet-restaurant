import { prisma, isPersistentDatabaseRequired } from '../../lib/prisma.js';
import { inMemoryDB } from '../../lib/mockData.js';
import { ForbiddenError, NotFoundError } from '../../lib/errors.js';
import { logger } from '../../lib/logger.js';
import { realtimeEvents } from '../../realtime/socket.js';

export type NotificationCategory = 'RESERVATION' | 'ORDER' | 'KITCHEN' | 'PAYMENT' | 'INVENTORY' | 'SYSTEM';

export interface DispatchNotificationInput {
  branchId?: string | null;
  roles: string[];
  recipientUserIds?: string[];
  excludeUserId?: string | null;
  type: NotificationCategory;
  title: string;
  message: string;
  link?: string | null;
  dedupKey?: string;
}

const dedupCache = new Map<string, number>();
const DEDUP_WINDOW_MS = 2 * 60 * 1000;

setInterval(() => {
  const now = Date.now();
  for (const [k, exp] of dedupCache.entries()) {
    if (exp < now) dedupCache.delete(k);
  }
}, 60 * 1000).unref();

function isDuplicateForUser(userId: string, dedupKey?: string): boolean {
  if (!dedupKey) return false;
  const fullKey = `${userId}:${dedupKey}`;
  const now = Date.now();
  const prevExp = dedupCache.get(fullKey);
  if (prevExp && prevExp > now) {
    return true;
  }
  dedupCache.set(fullKey, now + DEDUP_WINDOW_MS);
  return false;
}

export class NotificationService {
  /**
   * Phát thông báo tới đúng các vai trò trong phạm vi chi nhánh (cùng SUPER_ADMIN nếu có trong roles)
   * và các userId cụ thể (VD: CUSTOMER chủ đặt bàn/hóa đơn).
   */
  async dispatch(input: DispatchNotificationInput) {
    try {
      const targetUserIds = new Set<string>();
      const roleList = Array.from(new Set(input.roles.filter(Boolean)));

      // Explicit customer/user recipients
      for (const uid of input.recipientUserIds || []) {
        if (uid && uid !== input.excludeUserId) targetUserIds.add(uid);
      }

      try {
        if (roleList.length > 0) {
          const staffFilters: any[] = [];
          const branchStaffRoles = roleList.filter((r) => r !== 'SUPER_ADMIN');

          if (roleList.includes('SUPER_ADMIN')) {
            staffFilters.push({ role: 'SUPER_ADMIN' });
          }
          if (branchStaffRoles.length > 0) {
            if (input.branchId) {
              staffFilters.push({
                role: { in: branchStaffRoles },
                branchId: input.branchId,
              });
            } else {
              staffFilters.push({
                role: { in: branchStaffRoles },
              });
            }
          }

          if (staffFilters.length > 0) {
            const matchedUsers = await prisma.user.findMany({
              where: {
                isActive: true,
                OR: staffFilters,
              },
              select: { id: true },
            });
            for (const u of matchedUsers) {
              if (u.id !== input.excludeUserId) {
                targetUserIds.add(u.id);
              }
            }
          }
        }

        const created: any[] = [];
        for (const uid of targetUserIds) {
          if (isDuplicateForUser(uid, input.dedupKey)) continue;
          const row = await prisma.notification.create({
            data: {
              userId: uid,
              type: input.type,
              title: input.title,
              message: input.message,
              link: input.link || null,
              isRead: false,
            },
          });
          created.push(row);
          realtimeEvents.notifyUserNotification(uid, row);
        }
        return created;
      } catch (err: any) {
        if (isPersistentDatabaseRequired()) {
          logger.error(`[NOTIFICATION] Lỗi lưu thông báo vào PostgreSQL: ${err.message}`);
          return [];
        }
        logger.warn(`[NOTIFICATION] Fallback in-memory: ${err.message}`);
      }

      // In-memory dev/test fallback
      const memUsers = inMemoryDB.users.filter((u: any) => {
        if (u.isActive === false || u.id === input.excludeUserId) return false;
        if (input.recipientUserIds?.includes(u.id)) return true;
        if (!roleList.includes(u.role)) return false;
        if (u.role === 'SUPER_ADMIN') return true;
        if (input.branchId) return u.branchId === input.branchId;
        return true;
      });
      for (const u of memUsers) {
        targetUserIds.add(u.id);
      }

      (inMemoryDB as any).notifications = (inMemoryDB as any).notifications || [];
      const createdMem: any[] = [];
      for (const uid of targetUserIds) {
        if (isDuplicateForUser(uid, input.dedupKey)) continue;
        const row = {
          id: `notif-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          userId: uid,
          type: input.type,
          title: input.title,
          message: input.message,
          link: input.link || null,
          isRead: false,
          createdAt: new Date().toISOString(),
        };
        (inMemoryDB as any).notifications.unshift(row);
        createdMem.push(row);
        realtimeEvents.notifyUserNotification(uid, row);
      }
      return createdMem;
    } catch (err: any) {
      logger.warn(`[NOTIFICATION] Non-blocking dispatch error: ${err?.message}`);
      return [];
    }
  }

  async listForUser(
    userId: string,
    opts: { page?: number; limit?: number; type?: string; unreadOnly?: boolean }
  ) {
    const page = Math.max(1, Number(opts.page || 1));
    const limit = Math.min(50, Math.max(1, Number(opts.limit || 15)));
    const skip = (page - 1) * limit;
    const typeFilter = opts.type && opts.type !== 'ALL' ? opts.type : undefined;

    try {
      const baseWhere: any = { userId };
      const listWhere: any = {
        userId,
        ...(typeFilter ? { type: typeFilter } : {}),
        ...(opts.unreadOnly ? { isRead: false } : {}),
      };

      const [items, total, unreadCount] = await Promise.all([
        prisma.notification.findMany({
          where: listWhere,
          orderBy: { createdAt: 'desc' },
          skip,
          take: limit,
        }),
        prisma.notification.count({ where: listWhere }),
        prisma.notification.count({ where: { ...baseWhere, isRead: false } }),
      ]);

      return {
        items,
        total,
        unreadCount,
        page,
        limit,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      };
    } catch (err: any) {
      if (isPersistentDatabaseRequired()) throw err;
    }

    const memList: any[] = ((inMemoryDB as any).notifications || []).filter(
      (n: any) => n.userId === userId
    );
    const unreadCount = memList.filter((n) => !n.isRead).length;
    const filtered = memList.filter((n) => {
      if (typeFilter && n.type !== typeFilter) return false;
      if (opts.unreadOnly && n.isRead) return false;
      return true;
    });

    return {
      items: filtered.slice(skip, skip + limit),
      total: filtered.length,
      unreadCount,
      page,
      limit,
      totalPages: Math.max(1, Math.ceil(filtered.length / limit)),
    };
  }

  async markAsRead(userId: string, notificationId: string) {
    try {
      const existing = await prisma.notification.findUnique({ where: { id: notificationId } });
      if (!existing) throw new NotFoundError('Không tìm thấy thông báo');
      if (existing.userId !== userId) {
        throw new ForbiddenError('Bạn không có quyền thao tác trên thông báo của người khác');
      }
      if (existing.isRead) return existing;
      return await prisma.notification.update({
        where: { id: notificationId },
        data: { isRead: true },
      });
    } catch (err: any) {
      if (err instanceof NotFoundError || err instanceof ForbiddenError) throw err;
      if (isPersistentDatabaseRequired()) throw err;
    }

    const list: any[] = (inMemoryDB as any).notifications || [];
    const item = list.find((n) => n.id === notificationId);
    if (!item) throw new NotFoundError('Không tìm thấy thông báo');
    if (item.userId !== userId) {
      throw new ForbiddenError('Bạn không có quyền thao tác trên thông báo của người khác');
    }
    item.isRead = true;
    return item;
  }

  async markAllAsRead(userId: string) {
    try {
      const result = await prisma.notification.updateMany({
        where: { userId, isRead: false },
        data: { isRead: true },
      });
      return { updatedCount: result.count };
    } catch (err: any) {
      if (isPersistentDatabaseRequired()) throw err;
    }

    const list: any[] = (inMemoryDB as any).notifications || [];
    let count = 0;
    for (const item of list) {
      if (item.userId === userId && !item.isRead) {
        item.isRead = true;
        count += 1;
      }
    }
    return { updatedCount: count };
  }
}

export const notificationService = new NotificationService();

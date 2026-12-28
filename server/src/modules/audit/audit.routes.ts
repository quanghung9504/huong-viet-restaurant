import { Router, Response, NextFunction } from 'express';
import { prisma, isPersistentDatabaseRequired } from '../../lib/prisma.js';
import { inMemoryDB } from '../../lib/mockData.js';
import { authenticate, requirePermissions, AuthenticatedRequest } from '../../middleware/authMiddleware.js';
import { assertStaffBranchAccess, resolveScopedBranchId } from '../../lib/branchScope.js';
import { BadRequestError } from '../../lib/errors.js';

const router = Router();

function toIctDayKey(d: Date): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Ho_Chi_Minh',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(d);
}

function deriveOutcome(action: string, newValues?: any): 'SUCCESS' | 'FAILED' {
  const act = (action || '').toUpperCase();
  if (act.includes('FAILED') || act.includes('FAIL') || act.includes('DENIED') || newValues?.success === false) {
    return 'FAILED';
  }
  return 'SUCCESS';
}

router.get(
  '/',
  authenticate,
  requirePermissions('audit_logs.read'),
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      // DEF-SEC-04: Manager chỉ được xem AuditLog thuộc chi nhánh mình (fail-closed nếu branchId=null hoặc cố chọn chi nhánh khác)
      const requestedBranchId = req.query.branchId as string | undefined;
      if (req.user && req.user.role !== 'SUPER_ADMIN' && requestedBranchId) {
        assertStaffBranchAccess(
          req.user,
          requestedBranchId,
          'Bạn không có quyền xem nhật ký hoạt động của chi nhánh khác'
        );
      }
      const scopedBranchId = resolveScopedBranchId(req.user, requestedBranchId);

      const page = Math.max(1, Number(req.query.page || 1));
      const limit = Math.min(200, Math.max(1, Number(req.query.limit || 25)));
      const search = (req.query.search as string | undefined)?.trim() || '';
      const roleFilter = (req.query.role as string | undefined)?.trim() || '';
      const actionFilter = (req.query.action as string | undefined)?.trim() || '';
      const entityFilter = (req.query.entity as string | undefined)?.trim() || '';
      const outcomeFilter = (req.query.outcome as string | undefined)?.trim().toUpperCase() || '';
      const startDate = (req.query.startDate as string | undefined)?.trim() || '';
      const endDate = (req.query.endDate as string | undefined)?.trim() || '';

      let parsedStart: Date | undefined;
      let parsedEnd: Date | undefined;
      if (startDate) {
        parsedStart = /^\d{4}-\d{2}-\d{2}$/.test(startDate)
          ? new Date(`${startDate}T00:00:00+07:00`)
          : new Date(startDate);
        if (Number.isNaN(parsedStart.getTime())) {
          throw new BadRequestError('Ngày bắt đầu lọc nhật ký không hợp lệ');
        }
      }
      if (endDate) {
        parsedEnd = /^\d{4}-\d{2}-\d{2}$/.test(endDate)
          ? new Date(`${endDate}T23:59:59.999+07:00`)
          : new Date(endDate);
        if (Number.isNaN(parsedEnd.getTime())) {
          throw new BadRequestError('Ngày kết thúc lọc nhật ký không hợp lệ');
        }
      }
      if (parsedStart && parsedEnd && parsedStart > parsedEnd) {
        throw new BadRequestError('Ngày bắt đầu phải trước hoặc bằng ngày kết thúc');
      }

      try {
        const andConditions: any[] = [];
        if (scopedBranchId) {
          andConditions.push({
            OR: [
              { user: { branchId: scopedBranchId } },
              { newValues: { path: ['branchId'], equals: scopedBranchId } },
            ],
          });
        }
        if (roleFilter && roleFilter !== 'ALL') {
          andConditions.push({ user: { role: roleFilter } });
        }
        if (actionFilter && actionFilter !== 'ALL') {
          andConditions.push({ action: { contains: actionFilter, mode: 'insensitive' } });
        }
        if (entityFilter && entityFilter !== 'ALL') {
          andConditions.push({ entity: { equals: entityFilter, mode: 'insensitive' } });
        }
        if (outcomeFilter === 'FAILED') {
          andConditions.push({
            OR: [
              { action: { contains: 'FAILED', mode: 'insensitive' } },
              { action: { contains: 'DENIED', mode: 'insensitive' } },
            ],
          });
        } else if (outcomeFilter === 'SUCCESS') {
          andConditions.push({
            NOT: {
              OR: [
                { action: { contains: 'FAILED', mode: 'insensitive' } },
                { action: { contains: 'DENIED', mode: 'insensitive' } },
              ],
            },
          });
        }
        if (parsedStart || parsedEnd) {
          andConditions.push({
            createdAt: {
              ...(parsedStart ? { gte: parsedStart } : {}),
              ...(parsedEnd ? { lte: parsedEnd } : {}),
            },
          });
        }
        if (search) {
          andConditions.push({
            OR: [
              { userEmail: { contains: search, mode: 'insensitive' } },
              { action: { contains: search, mode: 'insensitive' } },
              { entity: { contains: search, mode: 'insensitive' } },
              { entityId: { contains: search, mode: 'insensitive' } },
              { user: { fullName: { contains: search, mode: 'insensitive' } } },
            ],
          });
        }

        const where = andConditions.length > 0 ? { AND: andConditions } : {};

        const todayKey = toIctDayKey(new Date());
        const todayStart = new Date(`${todayKey}T00:00:00+07:00`);
        const todayEnd = new Date(`${todayKey}T23:59:59.999+07:00`);

        const scopeOnlyWhere = scopedBranchId
          ? {
              OR: [
                { user: { branchId: scopedBranchId } },
                { newValues: { path: ['branchId'], equals: scopedBranchId } },
              ],
            }
          : {};

        const [logs, totalFiltered, summaryTotal, todayCount, failedCount] = await Promise.all([
          prisma.auditLog.findMany({
            where,
            orderBy: { createdAt: 'desc' },
            skip: (page - 1) * limit,
            take: limit,
            include: {
              user: {
                select: {
                  id: true,
                  fullName: true,
                  email: true,
                  role: true,
                  branchId: true,
                  branch: { select: { id: true, name: true, code: true } },
                },
              },
            },
          }),
          prisma.auditLog.count({ where }),
          prisma.auditLog.count({ where: scopeOnlyWhere }),
          prisma.auditLog.count({
            where: {
              ...scopeOnlyWhere,
              createdAt: { gte: todayStart, lte: todayEnd },
            },
          }),
          prisma.auditLog.count({
            where: {
              ...scopeOnlyWhere,
              OR: [
                { action: { contains: 'FAILED', mode: 'insensitive' } },
                { action: { contains: 'DENIED', mode: 'insensitive' } },
              ],
            },
          }),
        ]);

        const enriched = logs.map((l) => ({
          ...l,
          outcome: deriveOutcome(l.action, l.newValues),
          branchId: l.user?.branchId || (l.newValues as any)?.branchId || null,
        }));

        return res.json({
          success: true,
          data: enriched,
          meta: {
            summary: {
              total: summaryTotal,
              todayCount,
              successCount: Math.max(0, summaryTotal - failedCount),
              failedCount,
            },
            pagination: {
              total: totalFiltered,
              page,
              limit,
              totalPages: Math.max(1, Math.ceil(totalFiltered / limit)),
            },
          },
        });
      } catch (err) {
        if (isPersistentDatabaseRequired()) {
          throw err;
        }
        // Fallback in-memory (chỉ cho chế độ không yêu cầu persistent DB)
      }

      const memLogs: any[] = ((inMemoryDB as any).auditLogs || []).map((l: any) => ({
        ...l,
        outcome: deriveOutcome(l.action, l.newValues),
      }));
      const total = memLogs.length;
      const failedCount = memLogs.filter((l) => l.outcome === 'FAILED').length;
      res.json({
        success: true,
        data: memLogs.slice((page - 1) * limit, page * limit),
        meta: {
          summary: {
            total,
            todayCount: total,
            successCount: total - failedCount,
            failedCount,
          },
          pagination: {
            total,
            page,
            limit,
            totalPages: Math.max(1, Math.ceil(total / limit)),
          },
        },
      });
    } catch (error) {
      next(error);
    }
  }
);

export const auditRoutes = router;

import { Router, Response, NextFunction } from 'express';
import { prisma, isPersistentDatabaseRequired } from '../../lib/prisma.js';
import { inMemoryDB } from '../../lib/mockData.js';
import { authenticate, requirePermissions, AuthenticatedRequest } from '../../middleware/authMiddleware.js';
import { resolveScopedBranchId } from '../../lib/branchScope.js';

const router = Router();

router.get(
  '/',
  authenticate,
  requirePermissions('audit_logs.read'),
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      // DEF-SEC-04: Manager chỉ được xem AuditLog thuộc chi nhánh mình (fail-closed nếu branchId=null)
      const scopedBranchId = resolveScopedBranchId(req.user, req.query.branchId as string | undefined);
      try {
        const where: any = scopedBranchId
          ? {
              OR: [
                { user: { branchId: scopedBranchId } },
                { newValues: { path: ['branchId'], equals: scopedBranchId } },
              ],
            }
          : {};
        const logs = await prisma.auditLog.findMany({
          where,
          orderBy: { createdAt: 'desc' },
          take: 100,
          include: {
            user: {
              select: { id: true, fullName: true, email: true, role: true, branchId: true },
            },
          },
        });
        return res.json({ success: true, data: logs });
      } catch (err) {
        if (isPersistentDatabaseRequired()) {
          throw err;
        }
        // Fallback in-memory (chỉ cho chế độ không yêu cầu persistent DB)
      }

      const memLogs = (inMemoryDB as any).auditLogs || [];
      res.json({ success: true, data: memLogs });
    } catch (error) {
      next(error);
    }
  }
);

export const auditRoutes = router;

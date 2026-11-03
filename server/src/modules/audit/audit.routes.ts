import { Router, Response, NextFunction } from 'express';
import { prisma } from '../../lib/prisma.js';
import { inMemoryDB } from '../../lib/mockData.js';
import { authenticate, requirePermissions, AuthenticatedRequest } from '../../middleware/authMiddleware.js';

const router = Router();

router.get(
  '/',
  authenticate,
  requirePermissions('audit_logs.read'),
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      try {
        const logs = await prisma.auditLog.findMany({
          orderBy: { createdAt: 'desc' },
          take: 100,
          include: {
            user: {
              select: { id: true, fullName: true, email: true, role: true },
            },
          },
        });
        return res.json({ success: true, data: logs });
      } catch (err) {
        // Fallback in-memory
      }

      const memLogs = (inMemoryDB as any).auditLogs || [];
      res.json({ success: true, data: memLogs });
    } catch (error) {
      next(error);
    }
  }
);

export const auditRoutes = router;

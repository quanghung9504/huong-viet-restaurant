import { prisma, isDatabaseOnline, isPersistentDatabaseRequired } from './prisma.js';
import { inMemoryDB } from './mockData.js';
import { logger } from './logger.js';

export interface AuditLogInput {
  userId?: string | null;
  userEmail?: string | null;
  action: string;
  entity: string;
  entityId?: string | null;
  oldValues?: any;
  newValues?: any;
  ipAddress?: string | null;
  userAgent?: string | null;
  critical?: boolean;
}

function sanitizeAuditData(data: any): any {
  if (!data || typeof data !== 'object') return data;
  const clone = Array.isArray(data) ? [...data] : { ...data };
  const sensitiveKeys = [
    'password',
    'passwordhash',
    'token',
    'sessiontoken',
    'challengetoken',
    'verificationtoken',
    'otp',
    'sandboxotp',
    'jwt',
    'secret',
    'vnp_securehash',
    'creditcard',
    'apikey',
    'authorization',
    'cvv',
    'pin',
    'refreshtoken',
    'cookie',
  ];
  for (const key of Object.keys(clone)) {
    if (sensitiveKeys.some((s) => key.toLowerCase().includes(s))) {
      clone[key] = '[REDACTED]';
    } else if (typeof clone[key] === 'object') {
      clone[key] = sanitizeAuditData(clone[key]);
    }
  }
  return clone;
}

export async function recordAuditLog(input: AuditLogInput) {
  const sanitizedOld = input.oldValues ? sanitizeAuditData(input.oldValues) : null;
  const sanitizedNew = input.newValues ? sanitizeAuditData(input.newValues) : null;

  if (await isDatabaseOnline()) {
    try {
      let validUserId: string | null = null;
      if (input.userId) {
        const userExists = await prisma.user.findUnique({
          where: { id: input.userId },
          select: { id: true },
        });
        if (userExists) validUserId = userExists.id;
      }
      // Nếu userId không tìm thấy (ví dụ mock ID) nhưng có userEmail, liên kết tới User thật qua email
      if (!validUserId && input.userEmail) {
        const userByEmail = await prisma.user.findUnique({
          where: { email: input.userEmail },
          select: { id: true },
        });
        if (userByEmail) validUserId = userByEmail.id;
      }

      const log = await prisma.auditLog.create({
        data: {
          userId: validUserId,
          userEmail: input.userEmail || null,
          action: input.action,
          entity: input.entity,
          entityId: input.entityId || null,
          oldValues: sanitizedOld ? JSON.parse(JSON.stringify(sanitizedOld)) : null,
          newValues: sanitizedNew ? JSON.parse(JSON.stringify(sanitizedNew)) : null,
          ipAddress: input.ipAddress || null,
          userAgent: input.userAgent || null,
        },
      });
      return log;
    } catch (err: any) {
      if (input.critical) {
        logger.error(`❌ Lỗi ghi AuditLog giao dịch trọng yếu [${input.action}]: ${err.message}`);
        throw new Error(`Ghi nhận kiểm toán nghiệp vụ trọng yếu [${input.action}] thất bại: ${err.message}`);
      }
      if (isPersistentDatabaseRequired()) {
        logger.error(`❌ Lỗi ghi AuditLog [${input.action}] trong chế độ Persistent DB (không fallback RAM): ${err.message}`);
        return null;
      }
      logger.warn('Prisma record audit log fallback: ' + err.message);
    }
  } else if (input.critical) {
    throw new Error(`Ghi nhận kiểm toán nghiệp vụ trọng yếu [${input.action}] thất bại: Database offline`);
  } else if (isPersistentDatabaseRequired()) {
    logger.error(`❌ Database offline khi ghi AuditLog [${input.action}] trong chế độ Persistent DB (không fallback RAM)`);
    return null;
  }

  // Fallback in-memory (chỉ cho chế độ không yêu cầu persistent DB)
  const memLog = {
    id: `audit-${Date.now()}`,
    ...input,
    oldValues: sanitizedOld,
    newValues: sanitizedNew,
    createdAt: new Date().toISOString(),
  };
  (inMemoryDB as any).auditLogs = (inMemoryDB as any).auditLogs || [];
  (inMemoryDB as any).auditLogs.unshift(memLog);
  return memLog;
}

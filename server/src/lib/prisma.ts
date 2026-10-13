import { PrismaClient } from '@prisma/client';
import { logger } from './logger.js';

const globalForPrisma = globalThis as unknown as { prisma: PrismaClient };

export const prisma =
  globalForPrisma.prisma ||
  new PrismaClient({
    log:
      process.env.NODE_ENV === 'development'
        ? ['query', 'error', 'warn']
        : ['error'],
  });

if (process.env.NODE_ENV !== 'production') {
  globalForPrisma.prisma = prisma;
}

export async function checkDatabaseConnection(): Promise<boolean> {
  try {
    await prisma.$queryRaw`SELECT 1`;
    logger.info('✅ Kết nối PostgreSQL cơ sở dữ liệu thành công.');
    return true;
  } catch (error: any) {
    logger.warn(
      '⚠️ Chưa thể kết nối PostgreSQL tại DATABASE_URL. Hãy đảm bảo PostgreSQL đang chạy (hoặc dùng Docker: docker compose up -d) rồi chạy "npm run db:push && npm run db:seed".'
    );
    return false;
  }
}

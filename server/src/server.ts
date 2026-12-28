import http from 'http';
import dotenv from 'dotenv';
dotenv.config();

import { app } from './app.js';
import { initSocketIO } from './realtime/socket.js';
import { checkDatabaseConnection } from './lib/prisma.js';
import { validateStartupEnv } from './lib/envValidator.js';
import { logger } from './lib/logger.js';
import {
  startReservationExpiryScheduler,
  stopReservationExpiryScheduler,
} from './modules/reservations/reservationScheduler.js';

const PORT = process.env.PORT || 5000;

async function bootstrap() {
  // Validate critical startup environment variables
  validateStartupEnv();

  const httpServer = http.createServer(app);

  // Initialize Realtime Socket.IO
  initSocketIO(httpServer);

  // Check Database connection (logs clear instructions if offline)
  await checkDatabaseConnection();

  // Controlled Auto-Seed on Startup (SEED_ON_START=true, defaults to false, never in production)
  if (process.env.SEED_ON_START === 'true') {
    if (process.env.NODE_ENV === 'production') {
      logger.warn('⚠️ [AUTO-SEED SKIPPED] Bỏ qua auto-seed vì hệ thống đang chạy trong môi trường Production.');
    } else {
      logger.info('🌱 [AUTO-SEED] Đang khởi tạo dữ liệu ban đầu theo cấu hình SEED_ON_START=true...');
      try {
        const { execFileSync } = await import('child_process');
        const path = await import('path');
        const seedScriptPath = path.resolve(process.cwd(), 'prisma/seed.js');
        execFileSync(process.execPath, [seedScriptPath], { stdio: 'inherit' });
        logger.info('✅ [AUTO-SEED] Khởi tạo dữ liệu ban đầu hoàn tất.');
      } catch (seedErr: any) {
        logger.error('❌ [AUTO-SEED ERROR] Lỗi khi tự động khởi tạo dữ liệu:', seedErr);
        throw seedErr;
      }
    }
  }

  const server = httpServer.listen(PORT, () => {
    logger.info(`🚀 Server Nhà Hàng Hương Việt đang chạy tại http://localhost:${PORT}`);
    logger.info(`📡 Realtime Socket.IO sẵn sàng đón nhận kết nối`);
    logger.info(`✨ API Health check: http://localhost:${PORT}/api/v1/health`);
    if (process.env.NODE_ENV !== 'test') {
      startReservationExpiryScheduler();
    }
  });

  // Graceful Shutdown handling for Production & Container Orchestration
  const shutdown = async (signal: string) => {
    logger.info(`🛑 Nhận tín hiệu ${signal}. Đang tiến hành tắt máy chủ an toàn (Graceful Shutdown)...`);
    stopReservationExpiryScheduler();
    server.close(async () => {
      logger.info('HTTP Server đã dừng tiếp nhận request mới.');
      try {
        const { prisma } = await import('./lib/prisma.js');
        await prisma.$disconnect();
        logger.info('✅ Kết nối PostgreSQL/Prisma đã đóng an toàn.');
      } catch (err: any) {
        logger.error('Lỗi khi đóng Prisma:', err);
      }
      process.exit(0);
    });

    setTimeout(() => {
      logger.error('⚠️ Quá thời gian chờ tắt an toàn (10s), buộc dừng tiến trình.');
      process.exit(1);
    }, 10000).unref();
  };

  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));

  process.on('unhandledRejection', (reason: any) => {
    logger.error('⚠️ [CRASH GUARD] Unhandled Rejection: ' + (reason?.stack || reason));
  });

  process.on('uncaughtException', (err: Error) => {
    logger.error('💥 [CRASH GUARD] Uncaught Exception — khởi tạo tắt tiến trình an toàn: ' + (err?.stack || err.message));
    shutdown('uncaughtException').finally(() => process.exit(1));
  });
}

bootstrap().catch((err) => {
  logger.error('Lỗi khởi động server:', err);
  process.exit(1);
});

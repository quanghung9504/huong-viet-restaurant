import http from 'http';
import dotenv from 'dotenv';
dotenv.config();

import { app } from './app.js';
import { initSocketIO } from './realtime/socket.js';
import { checkDatabaseConnection } from './lib/prisma.js';
import { logger } from './lib/logger.js';

const PORT = process.env.PORT || 5000;

async function bootstrap() {
  const httpServer = http.createServer(app);

  // Initialize Realtime Socket.IO
  initSocketIO(httpServer);

  // Check Database connection (logs clear instructions if offline)
  await checkDatabaseConnection();

  httpServer.listen(PORT, () => {
    logger.info(`🚀 Server Nhà Hàng Hương Việt đang chạy tại http://localhost:${PORT}`);
    logger.info(`📡 Realtime Socket.IO sẵn sàng đón nhận kết nối`);
    logger.info(`✨ API Health check: http://localhost:${PORT}/api/v1/health`);
  });
}

bootstrap().catch((err) => {
  logger.error('Lỗi khởi động server:', err);
  process.exit(1);
});

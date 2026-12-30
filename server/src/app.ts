import express from 'express';
import cors from 'cors';
import compression from 'compression';
import { authRoutes } from './modules/auth/auth.routes.js';
import { branchRoutes } from './modules/branches/branches.routes.js';
import { tableRoutes } from './modules/tables/tables.routes.js';
import { reservationRoutes } from './modules/reservations/reservation.routes.js';
import { menuRoutes } from './modules/menu/menu.routes.js';
import { orderRoutes } from './modules/orders/order.routes.js';
import { invoiceRoutes } from './modules/invoices/invoice.routes.js';
import { sessionRoutes } from './modules/sessions/session.routes.js';
import { inventoryRoutes } from './modules/inventory/inventory.routes.js';
import { promotionRoutes } from './modules/promotions/promotions.routes.js';
import { forecastRoutes } from './modules/forecasts/forecast.routes.js';
import { reportRoutes } from './modules/reports/reports.routes.js';
import { userRoutes } from './modules/users/users.routes.js';
import { shiftRoutes } from './modules/shifts/shifts.routes.js';
import { auditRoutes } from './modules/audit/audit.routes.js';
import { notificationRoutes } from './modules/notifications/notification.routes.js';
import { searchRoutes } from './modules/search/search.routes.js';
import { errorHandler } from './middleware/errorHandler.js';

import { correlationMiddleware } from './middleware/correlationMiddleware.js';
import {
  securityHeaders,
  generalApiRateLimiter,
  publicBookingRateLimiter,
} from './middleware/securityMiddleware.js';
import { isDatabaseOnline, isPersistentDatabaseRequired } from './lib/prisma.js';

export const app = express();

// Trust proxy setting for environments behind reverse proxy / load balancer
if (process.env.TRUST_PROXY === 'true' || process.env.NODE_ENV === 'test') {
  app.set('trust proxy', 1);
}

// 0. Correlation & Request Tracking
app.use(correlationMiddleware);

// 1. Security Headers (HSTS, Clickjacking, MIME-sniffing, XSS)
app.use(securityHeaders);

// 2. Strict CORS Origin Whitelist
const rawClientUrls = process.env.CLIENT_URL || 'http://localhost:5173';
const allowedOrigins = rawClientUrls
  .split(',')
  .map((u) => u.trim().replace(/\/+$/, ''))
  .filter(Boolean);

app.use(
  cors({
    origin: (origin, callback) => {
      const normalizedOrigin = origin ? origin.replace(/\/+$/, '') : '';
      // Cho phép requests không có origin (server-to-server, curl, test suites) hoặc nằm trong whitelist
      if (!normalizedOrigin || allowedOrigins.includes(normalizedOrigin)) {
        return callback(null, true);
      }
      return callback(new Error(`Chính sách CORS từ chối truy cập từ origin: ${origin}`));
    },
    credentials: true,
  })
);

app.use(express.json({ limit: '2mb' }));
app.use(express.urlencoded({ extended: true, limit: '2mb' }));
app.use(compression({ threshold: 1024 }));

// 3. General API Rate Limiting
app.use('/api', generalApiRateLimiter);

// 4. Liveness Health Check (Server process is alive)
app.get('/api/v1/health', async (_req, res) => {
  const dbStatus = await isDatabaseOnline();
  const isHealthy = dbStatus || !isPersistentDatabaseRequired();

  res.status(isHealthy ? 200 : 503).json({
    status: dbStatus ? 'UP' : isPersistentDatabaseRequired() ? 'DOWN' : 'DEGRADED',
    database: dbStatus ? 'CONNECTED' : 'DISCONNECTED',
    service: 'Hệ thống Quản lý Nhà hàng & Đặt bàn Hương Việt',
    environment: process.env.NODE_ENV || 'development',
    timestamp: new Date().toISOString(),
  });
});

// 5. Readiness Probe (Traffic can be routed only when database is ready)
app.get('/api/v1/ready', async (_req, res) => {
  const dbStatus = await isDatabaseOnline();
  if (!dbStatus && isPersistentDatabaseRequired()) {
    return res.status(503).json({
      status: 'NOT_READY',
      reason: 'Database connection offline in persistent mode',
      timestamp: new Date().toISOString(),
    });
  }

  res.status(200).json({
    status: 'READY',
    database: dbStatus ? 'CONNECTED' : 'MOCK_STORE',
    timestamp: new Date().toISOString(),
  });
});

// 5. Business API Modules with Route-specific Rate Limiters
app.use('/api/v1/auth', authRoutes);
app.use('/api/v1/users', userRoutes);
app.use('/api/v1/audit-logs', auditRoutes);
app.use('/api/v1/notifications', notificationRoutes);
app.use('/api/v1/branches', branchRoutes);
app.use('/api/v1/tables', tableRoutes);
app.use('/api/v1/reservations', publicBookingRateLimiter, reservationRoutes);
app.use('/api/v1/menu', menuRoutes);
app.use('/api/v1/orders', orderRoutes);
app.use('/api/v1/invoices', invoiceRoutes);
app.use('/api/v1/sessions', sessionRoutes);
app.use('/api/v1/inventory', inventoryRoutes);
app.use('/api/v1/promotions', promotionRoutes);
app.use('/api/v1/forecasts', forecastRoutes);
app.use('/api/v1/reports', reportRoutes);
app.use('/api/v1/shifts', shiftRoutes);
app.use('/api/v1/search', searchRoutes);

// Trả về JSON 404 chuẩn cho mọi endpoint /api/* không tồn tại (không che lỗi)
app.use('/api', (req, res) => {
  res.status(404).json({
    success: false,
    message: `Không tìm thấy API endpoint: ${req.method} ${req.originalUrl}`,
    details: null,
  });
});

// Global Error Handler
app.use(errorHandler);

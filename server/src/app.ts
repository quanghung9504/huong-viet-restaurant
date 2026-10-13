import express from 'express';
import cors from 'cors';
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
import { errorHandler } from './middleware/errorHandler.js';

export const app = express();

app.use(
  cors({
    origin: process.env.CLIENT_URL || 'http://localhost:5173',
    credentials: true,
  })
);

app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Health Check
app.get('/api/v1/health', (_req, res) => {
  res.json({
    status: 'UP',
    service: 'Hệ thống Quản lý Nhà hàng & Đặt bàn Hương Việt',
    timestamp: new Date().toISOString(),
  });
});

// Business API Modules
app.use('/api/v1/auth', authRoutes);
app.use('/api/v1/branches', branchRoutes);
app.use('/api/v1/tables', tableRoutes);
app.use('/api/v1/reservations', reservationRoutes);
app.use('/api/v1/menu', menuRoutes);
app.use('/api/v1/orders', orderRoutes);
app.use('/api/v1/invoices', invoiceRoutes);
app.use('/api/v1/sessions', sessionRoutes);
app.use('/api/v1/inventory', inventoryRoutes);
app.use('/api/v1/promotions', promotionRoutes);
app.use('/api/v1/forecasts', forecastRoutes);
app.use('/api/v1/reports', reportRoutes);

// Global Error Handler
app.use(errorHandler);

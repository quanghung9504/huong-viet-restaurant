import { Request, Response, NextFunction } from 'express';
import { ZodError } from 'zod';
import { AppError } from '../lib/errors.js';
import { logger } from '../lib/logger.js';

export function errorHandler(
  err: any,
  _req: Request,
  res: Response,
  _next: NextFunction
) {
  logger.error(err);

  // 1. Zod Validation Errors
  if (err instanceof ZodError) {
    const errorDetails = err.errors.map((e) => ({
      field: e.path.join('.'),
      message: e.message,
    }));
    return res.status(400).json({
      success: false,
      message: 'Dữ liệu đầu vào không hợp lệ',
      errors: errorDetails,
    });
  }

  // 2. Custom AppError
  if (err instanceof AppError) {
    return res.status(err.statusCode).json({
      success: false,
      message: err.message,
      details: err.details || null,
    });
  }

  // 3. CORS Policy Rejection
  if (err.message && typeof err.message === 'string' && err.message.includes('Chính sách CORS từ chối')) {
    return res.status(403).json({
      success: false,
      message: err.message,
    });
  }

  // 4. Prisma Known Request Errors
  if (err.code === 'P2002') {
    const target = (err.meta?.target as string[])?.join(', ') || 'dữ liệu';
    return res.status(409).json({
      success: false,
      message: `Giá trị trường ${target} đã tồn tại trong hệ thống`,
    });
  }

  if (err.code === 'P2025') {
    return res.status(404).json({
      success: false,
      message: 'Không tìm thấy bản ghi dữ liệu yêu cầu',
    });
  }

  // 5. Default 500 Internal Server Error (Hide stack trace & internal DB error in production)
  const isDev = process.env.NODE_ENV !== 'production';
  const requestId = (_req as any).id || _req.headers['x-request-id'];
  return res.status(500).json({
    success: false,
    message: 'Đã xảy ra lỗi máy chủ nội bộ. Vui lòng thử lại sau',
    ...(requestId && { requestId }),
    ...(isDev && { error: err.message, stack: err.stack }),
  });
}

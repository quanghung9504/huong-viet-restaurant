import { Request, Response, NextFunction } from 'express';
import crypto from 'crypto';

export interface CorrelatedRequest extends Request {
  id?: string;
}

export function correlationMiddleware(req: CorrelatedRequest, res: Response, next: NextFunction) {
  const incomingId =
    (req.headers['x-request-id'] as string) ||
    (req.headers['x-correlation-id'] as string);

  const requestId = incomingId || crypto.randomUUID();
  req.id = requestId;
  req.headers['x-request-id'] = requestId;
  res.setHeader('X-Request-Id', requestId);

  next();
}

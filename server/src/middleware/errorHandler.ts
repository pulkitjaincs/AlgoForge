import { Request, Response, NextFunction } from 'express';
import { ZodError } from 'zod';
import { AppError } from '../utils/AppError.js';
import { logger } from '../utils/logger.js';
import { env } from '../config/env.js';

export const errorHandler = (
  err: Error & { code?: string; statusCode?: number; status?: number; type?: string },
  req: Request,
  res: Response,
  _next: NextFunction
) => {
  // AppError — known, operational
  if (err instanceof AppError) {
    return res.status(err.statusCode).json({ success: false, error: err.message });
  }

  // Malformed JSON payload from body-parser / express.json
  if (err instanceof SyntaxError && (err.type === 'entity.parse.failed' || err.status === 400 || 'body' in err)) {
    return res.status(400).json({ success: false, error: 'Malformed JSON payload' });
  }

  // Zod validation failure (v3/v4 compatible)
  if (err instanceof ZodError || err.name === 'ZodError' || ('issues' in err && Array.isArray((err as any).issues))) {
    if (env.NODE_ENV === 'test') {
      console.error('ERROR:', err);
    }
    const issues = (err as any).issues || [];
    const message = issues
      .map((i: any) => `${(i.path || []).join('.')}: ${i.message || 'Validation error'}`)
      .join(', ');
    return res.status(400).json({ success: false, error: message || 'Validation error' });
  }

  // CSRF Error
  if (err.code === 'EBADCSRFTOKEN') {
    return res.status(403).json({ success: false, error: 'Invalid or missing CSRF token' });
  }

  // Prisma Errors
  if (err.code === 'P2002') {
    return res.status(409).json({ success: false, error: 'Duplicate value detected' });
  }
  if (err.code === 'P2003') {
    return res.status(400).json({ success: false, error: 'Invalid reference: related record does not exist' });
  }
  if (err.code === 'P2023') {
    return res.status(400).json({ success: false, error: 'Invalid identifier format' });
  }
  if (err.code === 'P2025') {
    return res.status(404).json({ success: false, error: 'Record not found' });
  }

  // JWT errors (check TokenExpiredError before JsonWebTokenError because TokenExpiredError extends JsonWebTokenError)
  if (err.name === 'TokenExpiredError') {
    return res.status(401).json({ success: false, error: 'Token expired' });
  }
  if (err.name === 'JsonWebTokenError') {
    return res.status(401).json({ success: false, error: 'Invalid token' });
  }

  // Unknown — NEVER leak error.message in production
  logger.error({ err, requestId: req.id }, 'Unhandled error');
  if (env.NODE_ENV === 'test') {
    console.error('UNHANDLED ERROR:', err);
  }
  return res.status(500).json({ success: false, error: 'Internal server error' });
};

import pinoHttp from 'pino-http';
import { Request } from 'express';
import { logger } from '../utils/logger.js';

export const requestLogger = pinoHttp({
  logger,
  genReqId: (req) => (req as Request).id || '',
  redact: {
    paths: [
      'req.headers.cookie',
      'req.headers.authorization',
      'res.headers["set-cookie"]',
      'req.body.password',
      'req.body.currentPassword',
      'req.body.newPassword',
      'req.body.accessToken',
    ],
    censor: '[REDACTED]',
  },
  autoLogging: {
    ignore: (req) => {
      const url = req.url || '';
      return url === '/api/v1/health/live' || url === '/health/live';
    },
  },
});

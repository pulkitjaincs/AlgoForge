import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import compression from 'compression';
import cookieParser from 'cookie-parser';
import * as Sentry from '@sentry/node';

import { env } from './config/env.js';
import { requestId } from './middleware/requestId.js';
import { requestLogger } from './middleware/requestLogger.js';
import { sanitize } from './middleware/sanitize.js';
import { errorHandler } from './middleware/errorHandler.js';
import { generalLimiter } from './middleware/rateLimiter.js';
import { metricsMiddleware } from './utils/metrics.js';
import { doubleCsrfProtection, generateToken } from './config/csrf.js';

import apiRoutes from './routes/index.js';

const app = express();

// Trust reverse proxy headers (required on Render, Railway, Heroku)
app.set('trust proxy', 1);

// Observability — mount requestId, requestLogger & metrics BEFORE CSRF/rateLimit/JSON parse
app.use(requestId);
app.use(requestLogger);
app.use(metricsMiddleware);

// Allowed CORS origins
const allowedOrigins = new Set<string>([
  env.CLIENT_URL,
  'http://localhost:5173',
  'http://127.0.0.1:5173',
  ...(env.CORS_ORIGINS ? env.CORS_ORIGINS.split(',').map((o) => o.trim()).filter(Boolean) : []),
]);

// Security & Parsing
app.use(
  helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'"],
        styleSrc: ["'self'", "'unsafe-inline'"],
        imgSrc: ["'self'", 'data:', 'https:'],
        connectSrc: ["'self'", ...Array.from(allowedOrigins)],
      },
    },
    crossOriginEmbedderPolicy: false,
  })
);

app.use(
  cors({
    origin: (origin, callback) => {
      if (!origin || allowedOrigins.has(origin)) {
        callback(null, true);
        return;
      }
      callback(new Error('Not allowed by CORS'));
    },
    credentials: true,
  })
);

// Do not compress SSE event streams (compression buffers chunks)
app.use(
  compression({
    filter: (req, res) => {
      if (req.path.startsWith('/api/v1/events') || req.path.endsWith('/sync/stream')) {
        return false;
      }
      return compression.filter(req, res);
    },
  })
);

app.use(express.json({ limit: '1mb' }));
app.use(cookieParser());
app.use(sanitize);

// Skip CSRF for secret-authenticated internal cron webhook
app.use((req, res, next) => {
  if (req.path === '/api/v1/internal/cron') {
    next();
    return;
  }
  doubleCsrfProtection(req, res, next);
});

app.get('/api/v1/csrf-token', (req, res) => {
  const token = generateToken(req, res);
  res.json({ token });
});

// Global Rate Limiting
app.use(generalLimiter);

// Routes
app.use('/api/v1', apiRoutes);

// 404 + Sentry + Global error handler
app.use((_req, res) => {
  res.status(404).json({ success: false, error: 'Endpoint not found' });
});

Sentry.setupExpressErrorHandler(app);
app.use(errorHandler);

export default app;

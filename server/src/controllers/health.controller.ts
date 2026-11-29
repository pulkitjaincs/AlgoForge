import crypto from 'crypto';
import { Request, Response } from 'express';
import { prisma } from '../config/database.js';
import { redis } from '../config/redis.js';
import { env } from '../config/env.js';
import { renderMetrics } from '../utils/metrics.js';

const timingSafeEquals = (a: string, b: string): boolean => {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
};

export const getHealth = (_req: Request, res: Response) => {
  res.status(200).json({
    success: true,
    data: {
      status: 'healthy',
      timestamp: new Date().toISOString(),
    },
  });
};

export const getLiveness = (_req: Request, res: Response) => {
  res.status(200).json({
    success: true,
    data: {
      status: 'alive',
      uptime: Math.round(process.uptime()),
      timestamp: new Date().toISOString(),
    },
  });
};

export const getReadiness = async (_req: Request, res: Response) => {
  const checks: {
    db: 'up' | 'down';
    redis: 'up' | 'down' | 'disabled';
    worker: 'active' | 'stale' | 'disabled';
    workerHeartbeat?: string | null;
  } = {
    db: 'down',
    redis: env.REDIS_URL ? 'down' : 'disabled',
    worker: env.REDIS_URL ? 'stale' : 'disabled',
  };

  try {
    await prisma.$queryRaw`SELECT 1`;
    checks.db = 'up';
  } catch {
    checks.db = 'down';
  }

  if (env.REDIS_URL && redis) {
    try {
      const pong = await redis.ping();
      if (pong === 'PONG') {
        checks.redis = 'up';
        const heartbeat = await redis.get('worker:heartbeat');
        checks.workerHeartbeat = heartbeat;
        if (heartbeat) {
          const ageMs = Date.now() - Date.parse(heartbeat);
          checks.worker = !Number.isNaN(ageMs) && ageMs < 90_000 ? 'active' : 'stale';
        }
      }
    } catch {
      checks.redis = 'down';
    }
  }

  const ready = checks.db === 'up' && (checks.redis === 'up' || checks.redis === 'disabled');

  res.status(ready ? 200 : 503).json({
    success: ready,
    data: {
      status: ready ? 'ready' : 'not_ready',
      checks,
      timestamp: new Date().toISOString(),
    },
  });
};

export const getMetrics = (req: Request, res: Response) => {
  const expectedToken = env.METRICS_TOKEN;
  if (env.NODE_ENV === 'production' && !expectedToken) {
    res.status(403).json({ success: false, error: 'Metrics endpoint disabled' });
    return;
  }

  if (expectedToken) {
    const authHeader = req.headers.authorization || '';
    const bearerToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    const headerToken = (req.headers['x-metrics-token'] as string | undefined)?.trim() || '';
    const provided = bearerToken || headerToken;

    if (!provided || !timingSafeEquals(provided, expectedToken)) {
      res.status(401).json({ success: false, error: 'Unauthorized' });
      return;
    }
  }

  res.setHeader('Content-Type', 'text/plain; version=0.0.4; charset=utf-8');
  res.status(200).send(renderMetrics());
};

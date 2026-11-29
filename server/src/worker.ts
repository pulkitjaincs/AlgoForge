import 'dotenv/config';
import * as Sentry from '@sentry/node';
import { nodeProfilingIntegration } from '@sentry/profiling-node';
import { env } from './config/env.js';
import { prisma, pool } from './config/database.js';
import { redis } from './config/redis.js';
import { logger } from './utils/logger.js';
import { startWorkers, closeWorkersAndQueues } from './workers/index.js';

if (env.SENTRY_DSN) {
  Sentry.init({
    dsn: env.SENTRY_DSN,
    integrations: [nodeProfilingIntegration()],
    tracesSampleRate: env.NODE_ENV === 'production' ? 0.1 : 1.0,
    profilesSampleRate: env.NODE_ENV === 'production' ? 0.1 : 1.0,
  });
}

const runWorker = async () => {
  try {
    await prisma.$connect();
    logger.info('✅ Worker connected to database');
  } catch (error) {
    logger.error({ error }, '❌ Worker database connection failed');
    process.exit(1);
  }

  await startWorkers();

  let shuttingDown = false;
  const shutdown = async (signal: string) => {
    if (shuttingDown) return;
    shuttingDown = true;
    logger.info(`${signal} received in worker. Shutting down gracefully...`);

    const forceTimer = setTimeout(() => process.exit(1), 15_000);
    forceTimer.unref?.();

    await closeWorkersAndQueues();
    await prisma.$disconnect().catch(() => {});
    await pool.end().catch(() => {});
    if (redis) await redis.quit().catch(() => {});
    process.exit(0);
  };

  process.on('SIGTERM', () => void shutdown('SIGTERM'));
  process.on('SIGINT', () => void shutdown('SIGINT'));
};

void runWorker();

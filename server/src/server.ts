import 'dotenv/config';
import * as Sentry from '@sentry/node';
import { nodeProfilingIntegration } from '@sentry/profiling-node';
import app from './app.js';
import { env } from './config/env.js';
import { logger } from './utils/logger.js';
import { prisma, pool } from './config/database.js';
import { redis } from './config/redis.js';
import { startWorkers, closeWorkersAndQueues } from './workers/index.js';
import { initStudyRoomWebSocket } from './ws/rooms.js';
import { eventService } from './services/event.service.js';

if (env.SENTRY_DSN) {
  Sentry.init({
    dsn: env.SENTRY_DSN,
    integrations: [nodeProfilingIntegration()],
    tracesSampleRate: env.NODE_ENV === 'production' ? 0.1 : 1.0,
    profilesSampleRate: env.NODE_ENV === 'production' ? 0.1 : 1.0,
  });
}

const startServer = async () => {
  // Bind port immediately for fast Render health/cold-start detection
  const server = app.listen(env.PORT, '0.0.0.0', () => {
    logger.info(`🚀 Server running at http://0.0.0.0:${env.PORT}`);
  });

  const wsRooms = initStudyRoomWebSocket(server);

  try {
    await prisma.$connect();
    logger.info('✅ Database connected');
  } catch (error) {
    logger.error({ error }, '❌ Database connection failed');
    process.exit(1);
  }

  if (env.ENABLE_INLINE_WORKER !== 'false') {
    await startWorkers().catch((err) => {
      logger.error({ err }, 'Failed starting inline BullMQ workers');
    });
  } else {
    logger.info('Inline BullMQ worker disabled (ENABLE_INLINE_WORKER=false)');
  }

  let shuttingDown = false;
  const shutdown = async (signal: string) => {
    if (shuttingDown) return;
    shuttingDown = true;
    logger.info(`${signal} received. Shutting down gracefully...`);

    const forceTimer = setTimeout(() => process.exit(1), 10_000);
    forceTimer.unref?.();

    await new Promise<void>((resolve) => server.close(() => resolve()));
    await wsRooms.close().catch(() => {});
    await eventService.close().catch(() => {});
    await closeWorkersAndQueues().catch(() => {});
    await prisma.$disconnect().catch(() => {});
    await pool.end().catch(() => {});
    if (redis) await redis.quit().catch(() => {});
    process.exit(0);
  };

  process.on('SIGTERM', () => void shutdown('SIGTERM'));
  process.on('SIGINT', () => void shutdown('SIGINT'));
};

void startServer();

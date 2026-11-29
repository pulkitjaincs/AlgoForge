import { Job } from 'bullmq';
import { prisma } from '../../config/database.js';
import { logger } from '../../utils/logger.js';
import { enqueueJob, syncQueue } from '../queues.js';
import { SAFE_INTEGRATION_SELECT } from '../../repositories/integration.repository.js';

export const processSyncScheduler = async (_job: Job) => {
  logger.info('Starting scheduled platform auto-sync scan...');

  if (!syncQueue) {
    logger.warn('Sync queue unavailable; skipping scheduled auto-sync');
    return { scheduled: 0 };
  }

  const staleThreshold = new Date(Date.now() - 20 * 60 * 60 * 1000);
  const users = await prisma.user.findMany({
    where: {
      autoSyncEnabled: true,
      platformIntegrations: {
        some: {
          lastSyncedAt: { lt: staleThreshold },
        },
      },
    },
    select: {
      id: true,
      platformIntegrations: {
        select: SAFE_INTEGRATION_SELECT,
      },
    },
    take: 50,
  });

  let scheduled = 0;
  for (let i = 0; i < users.length; i++) {
    const user = users[i];
    if (user.platformIntegrations.length === 0) continue;

    await enqueueJob(
      'sync',
      'platform-sync',
      { userId: user.id, integrations: user.platformIntegrations },
      {
        jobId: `autosync:${user.id}`,
        delay: i * 5000,
      }
    ).catch((err) => logger.warn({ err, userId: user.id }, 'Failed enqueueing scheduled auto-sync'));

    scheduled++;
  }

  logger.info({ scheduled }, 'Scheduled platform auto-sync complete');
  return { scheduled };
};

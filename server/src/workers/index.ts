import { Worker, type Job } from 'bullmq';
import { env } from '../config/env.js';
import { redis } from '../config/redis.js';
import { logger } from '../utils/logger.js';
import { jobService } from '../services/job.service.js';
import { SYNC_QUEUE_NAME, JOBS_QUEUE_NAME, jobsQueue, closeQueues } from './queues.js';
import { processPlatformSync } from './processors/platformSync.js';
import { processSheetClone } from './processors/sheetClone.js';
import { processDataExport } from './processors/dataExport.js';
import { processTrashPurge } from './processors/trashPurge.js';
import { processTokenCleanup } from './processors/tokenCleanup.js';
import { processContestRefresh } from './processors/contestRefresh.js';
import { processSyncScheduler } from './processors/syncScheduler.js';
import { processContestReminder } from './processors/contestReminder.js';

type JobHandler = (job: Job) => Promise<any>;

const syncRegistry: Record<string, JobHandler> = {
  'platform-sync': processPlatformSync,
};

const jobsRegistry: Record<string, JobHandler> = {
  'sheet-clone': processSheetClone,
  'data-export': processDataExport,
  'trash-purge': processTrashPurge,
  'token-cleanup': processTokenCleanup,
  'contest-refresh': processContestRefresh,
  'sync-scheduler': processSyncScheduler,
  'contest-reminder': processContestReminder,
};

const maintenanceJobs = [
  'trash-purge',
  'token-cleanup',
  'contest-refresh',
  'sync-scheduler',
  'contest-reminder',
] as const;

const workers: Worker[] = [];
let heartbeatInterval: NodeJS.Timeout | null = null;
let started = false;

const createWorker = (queueName: string, registry: Record<string, JobHandler>, concurrency: number): Worker => {
  const w = new Worker(
    queueName,
    async (job) => {
      const handler = registry[job.name];
      if (!handler) {
        throw new Error(`Unknown job name "${job.name}" on queue "${queueName}"`);
      }

      const bgJobId = typeof job.data?.backgroundJobId === 'string' ? job.data.backgroundJobId : undefined;
      if (bgJobId) {
        await jobService.updateJobProgress(bgJobId, 5).catch(() => {});
      }

      return handler(job);
    },
    {
      connection: { url: env.REDIS_URL! },
      concurrency,
    }
  );

  w.on('error', (err) => {
    logger.error({ err, queue: queueName }, 'BullMQ worker error');
  });

  w.on('completed', async (job, result) => {
    logger.info({ jobId: job.id, jobName: job.name, queue: queueName }, 'Job completed successfully');

    const bgJobId = typeof job.data?.backgroundJobId === 'string' ? job.data.backgroundJobId : undefined;
    if (bgJobId) {
      const meta = result && typeof result === 'object' ? (result as Record<string, unknown>) : undefined;
      await jobService.completeJob(bgJobId, meta).catch((err) => {
        logger.warn({ err, bgJobId }, 'Failed updating completed BackgroundJob');
      });
    }
  });

  w.on('failed', async (job, err) => {
    const jobName = job?.name || 'unknown';
    logger.error({ err, jobId: job?.id, jobName, queue: queueName, attemptsMade: job?.attemptsMade }, 'Job failed');

    const maxAttempts = job?.opts?.attempts ?? 1;
    const isExhausted = (job?.attemptsMade ?? 0) >= maxAttempts;

    if (isExhausted && job) {
      const bgJobId = typeof job.data?.backgroundJobId === 'string' ? job.data.backgroundJobId : undefined;
      if (bgJobId) {
        await jobService.failJob(bgJobId, err.message).catch((updateErr) => {
          logger.warn({ err: updateErr, bgJobId }, 'Failed updating failed BackgroundJob');
        });
      }
    }
  });

  return w;
};

const writeWorkerHeartbeat = async () => {
  if (!redis) return;
  try {
    await redis.set('worker:heartbeat', new Date().toISOString(), 'EX', 90);
  } catch (err) {
    logger.warn({ err }, 'Failed updating worker:heartbeat');
  }
};

export const registerMaintenanceSchedules = async (): Promise<void> => {
  if (!jobsQueue) return;

  const schedules: Array<{ id: string; pattern: string; name: string }> = [
    { id: 'trash-purge', pattern: '0 3 * * *', name: 'trash-purge' },
    { id: 'token-cleanup', pattern: '0 4 * * *', name: 'token-cleanup' },
    { id: 'contest-refresh', pattern: '0 */2 * * *', name: 'contest-refresh' },
    { id: 'sync-scheduler', pattern: '0 */6 * * *', name: 'sync-scheduler' },
    { id: 'contest-reminder', pattern: '*/15 * * * *', name: 'contest-reminder' },
  ];

  await Promise.all(
    schedules.map((s) =>
      jobsQueue!
        .upsertJobScheduler(s.id, { pattern: s.pattern }, { name: s.name })
        .catch((err) => logger.error({ err, scheduler: s.id }, 'Failed to schedule maintenance job'))
    )
  );
};

export const triggerMaintenanceJob = async (jobName: string): Promise<string[]> => {
  const names =
    jobName === 'all'
      ? [...maintenanceJobs]
      : (maintenanceJobs as readonly string[]).includes(jobName)
        ? [jobName]
        : [];

  if (names.length === 0) {
    throw new Error(`Unknown maintenance job: ${jobName}`);
  }

  if (jobsQueue) {
    await Promise.all(names.map((name) => jobsQueue!.add(name, { triggeredBy: 'internal-cron' })));
    return names;
  }

  for (const name of names) {
    const handler = jobsRegistry[name];
    await handler({ id: `inline-${Date.now()}`, name, data: {} } as unknown as Job);
  }
  return names;
};

export const startWorkers = async (): Promise<void> => {
  if (started) return;
  if (!env.REDIS_URL) {
    logger.warn('REDIS_URL not provided. Background workers are disabled.');
    return;
  }

  started = true;
  workers.push(
    createWorker(SYNC_QUEUE_NAME, syncRegistry, 3),
    createWorker(JOBS_QUEUE_NAME, jobsRegistry, 4)
  );

  await registerMaintenanceSchedules();
  await writeWorkerHeartbeat();
  heartbeatInterval = setInterval(() => {
    void writeWorkerHeartbeat();
  }, 30_000);
  heartbeatInterval.unref?.();

  logger.info('✅ BullMQ workers started across 2 queues (sync-queue, jobs-queue)');
};

export const closeWorkersAndQueues = async (): Promise<void> => {
  if (heartbeatInterval) {
    clearInterval(heartbeatInterval);
    heartbeatInterval = null;
  }

  await Promise.allSettled(workers.map((w) => w.close()));
  workers.length = 0;
  started = false;

  await closeQueues();
};

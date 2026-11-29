import crypto from 'crypto';
import { Queue, type JobsOptions } from 'bullmq';
import { env } from '../config/env.js';
import { prisma } from '../config/database.js';
import { logger } from '../utils/logger.js';
import { eventService } from '../services/event.service.js';

export const SYNC_QUEUE_NAME = 'sync-queue';
export const MUTATION_QUEUE_NAME = 'mutation-queue';
export const EXPORT_QUEUE_NAME = 'export-queue';
export const MAINTENANCE_QUEUE_NAME = 'maintenance-queue';
export const DLQ_QUEUE_NAME = 'algoforge-dlq';

export type QueueAlias =
  | 'sync'
  | 'mutation'
  | 'export'
  | 'maintenance'
  | typeof SYNC_QUEUE_NAME
  | typeof MUTATION_QUEUE_NAME
  | typeof EXPORT_QUEUE_NAME
  | typeof MAINTENANCE_QUEUE_NAME;

const createQueue = (name: string, defaultJobOptions?: JobsOptions): Queue | null => {
  if (!env.REDIS_URL) return null;
  const queue = new Queue(name, {
    connection: { url: env.REDIS_URL },
    defaultJobOptions: {
      attempts: 3,
      backoff: { type: 'exponential', delay: 2000 },
      removeOnComplete: { count: 200 },
      removeOnFail: { count: 200 },
      ...defaultJobOptions,
    },
  });
  queue.on('error', (err) => {
    logger.error({ err, queue: name }, 'BullMQ queue error');
  });
  return queue;
};

export const syncQueue = createQueue(SYNC_QUEUE_NAME);
export const mutationQueue = createQueue(MUTATION_QUEUE_NAME);
export const exportQueue = createQueue(EXPORT_QUEUE_NAME);
export const maintenanceQueue = createQueue(MAINTENANCE_QUEUE_NAME, {
  attempts: 2,
  backoff: { type: 'exponential', delay: 5000 },
});
export const dlqQueue = createQueue(DLQ_QUEUE_NAME, {
  attempts: 1,
  removeOnComplete: false,
  removeOnFail: false,
});

// Backward-compatible alias for legacy callers
export const backgroundQueue = mutationQueue;

export const getQueueByName = (queueName: QueueAlias | string): { name: string; queue: Queue | null } => {
  switch (queueName) {
    case 'sync':
    case SYNC_QUEUE_NAME:
      return { name: SYNC_QUEUE_NAME, queue: syncQueue };
    case 'mutation':
    case MUTATION_QUEUE_NAME:
      return { name: MUTATION_QUEUE_NAME, queue: mutationQueue };
    case 'export':
    case EXPORT_QUEUE_NAME:
      return { name: EXPORT_QUEUE_NAME, queue: exportQueue };
    case 'maintenance':
    case MAINTENANCE_QUEUE_NAME:
      return { name: MAINTENANCE_QUEUE_NAME, queue: maintenanceQueue };
    default:
      return { name: MUTATION_QUEUE_NAME, queue: mutationQueue };
  }
};

export interface EnqueueJobResult {
  jobId: string;
  bullJobId?: string;
  queue: string;
  deduplicated: boolean;
  queued: boolean;
}

export async function enqueueJob<T extends Record<string, unknown>>(
  queueName: QueueAlias | string,
  jobName: string,
  data: T,
  opts?: JobsOptions
): Promise<EnqueueJobResult> {
  const { name: resolvedQueueName, queue } = getQueueByName(queueName);
  const userId = typeof data.userId === 'string' ? data.userId : undefined;

  if (queue && opts?.jobId) {
    try {
      const existing = await queue.getJob(opts.jobId);
      if (existing) {
        const state = await existing.getState();
        if (state === 'active' || state === 'waiting' || state === 'delayed' || state === 'prioritized') {
          const existingBgId =
            typeof existing.data?.backgroundJobId === 'string'
              ? existing.data.backgroundJobId
              : String(existing.id);
          return {
            jobId: existingBgId,
            bullJobId: String(existing.id),
            queue: resolvedQueueName,
            deduplicated: true,
            queued: true,
          };
        }
        // Remove finished/failed job with same deterministic ID so re-enqueue succeeds
        await existing.remove().catch(() => {});
      }
    } catch (err) {
      logger.warn({ err, jobId: opts.jobId, queue: resolvedQueueName }, 'Failed checking existing BullMQ job');
    }
  }

  const dbJobId = crypto.randomUUID();
  if (userId) {
    await prisma.backgroundJob.create({
      data: {
        id: dbJobId,
        userId,
        queue: resolvedQueueName,
        jobType: jobName,
        status: queue ? 'PENDING' : 'FAILED',
        progress: 0,
        meta: data as any,
        error: queue ? null : 'Redis queue unavailable',
      },
    });

    await eventService
      .publishToUser(userId, {
        type: 'job:update',
        jobId: dbJobId,
        queue: resolvedQueueName,
        jobType: jobName,
        status: queue ? 'PENDING' : 'FAILED',
        progress: 0,
        error: queue ? null : 'Redis queue unavailable',
      })
      .catch(() => {});
  }

  if (!queue) {
    return {
      jobId: dbJobId,
      queue: resolvedQueueName,
      deduplicated: false,
      queued: false,
    };
  }

  const bullJob = await queue.add(
    jobName,
    {
      ...data,
      backgroundJobId: userId ? dbJobId : undefined,
    },
    opts
  );

  return {
    jobId: userId ? dbJobId : String(bullJob.id),
    bullJobId: String(bullJob.id),
    queue: resolvedQueueName,
    deduplicated: false,
    queued: true,
  };
}

export async function closeQueues(): Promise<void> {
  const queues = [syncQueue, mutationQueue, exportQueue, maintenanceQueue, dlqQueue].filter(
    (q): q is Queue => q !== null
  );
  await Promise.allSettled(queues.map((q) => q.close()));
}

import crypto from 'crypto';
import { Queue, type JobsOptions } from 'bullmq';
import { env } from '../config/env.js';
import { prisma } from '../config/database.js';
import { logger } from '../utils/logger.js';
import { eventService } from '../services/event.service.js';

export const SYNC_QUEUE_NAME = 'sync-queue';
export const JOBS_QUEUE_NAME = 'jobs-queue';

export type QueueAlias = 'sync' | 'jobs' | typeof SYNC_QUEUE_NAME | typeof JOBS_QUEUE_NAME;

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
export const jobsQueue = createQueue(JOBS_QUEUE_NAME);

export const getQueueByName = (queueName: QueueAlias | string): { name: string; queue: Queue | null } => {
  if (queueName === 'sync' || queueName === SYNC_QUEUE_NAME) {
    return { name: SYNC_QUEUE_NAME, queue: syncQueue };
  }
  return { name: JOBS_QUEUE_NAME, queue: jobsQueue };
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
  const queues = [syncQueue, jobsQueue].filter((q): q is Queue => q !== null);
  await Promise.allSettled(queues.map((q) => q.close()));
}

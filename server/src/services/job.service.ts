import { prisma } from '../config/database.js';
import { AppError } from '../utils/AppError.js';
import { eventService } from './event.service.js';
import { getQueueByName } from '../workers/queues.js';

export const jobService = {
  async createJob(input: {
    id?: string;
    userId: string;
    queue: string;
    jobType: string;
    meta?: Record<string, unknown>;
  }) {
    const job = await prisma.backgroundJob.create({
      data: {
        id: input.id,
        userId: input.userId,
        queue: input.queue,
        jobType: input.jobType,
        status: 'PENDING',
        progress: 0,
        meta: input.meta as any,
      },
    });

    await eventService
      .publishToUser(input.userId, {
        type: 'job:update',
        jobId: job.id,
        queue: job.queue,
        jobType: job.jobType,
        status: job.status,
        progress: job.progress,
      })
      .catch(() => {});

    return job;
  },

  async updateJobProgress(jobId: string, progress: number, meta?: Record<string, unknown>) {
    const existing = await prisma.backgroundJob.findUnique({ where: { id: jobId } });
    if (!existing) return null;

    const clamped = Math.max(0, Math.min(100, Math.round(progress)));
    const updated = await prisma.backgroundJob.update({
      where: { id: jobId },
      data: {
        status: 'ACTIVE',
        progress: clamped,
        ...(meta ? { meta: meta as any } : {}),
      },
    });

    await eventService
      .publishToUser(updated.userId, {
        type: 'job:update',
        jobId: updated.id,
        queue: updated.queue,
        jobType: updated.jobType,
        status: updated.status,
        progress: updated.progress,
      })
      .catch(() => {});

    return updated;
  },

  async completeJob(jobId: string, meta?: Record<string, unknown>) {
    const existing = await prisma.backgroundJob.findUnique({ where: { id: jobId } });
    if (!existing) return null;

    const updated = await prisma.backgroundJob.update({
      where: { id: jobId },
      data: {
        status: 'COMPLETED',
        progress: 100,
        error: null,
        completedAt: new Date(),
        ...(meta ? { meta: { ...(existing.meta as Record<string, unknown> | null), ...meta } as any } : {}),
      },
    });

    await eventService
      .publishToUser(updated.userId, {
        type: 'job:update',
        jobId: updated.id,
        queue: updated.queue,
        jobType: updated.jobType,
        status: updated.status,
        progress: updated.progress,
      })
      .catch(() => {});

    return updated;
  },

  async failJob(jobId: string, error: string) {
    const existing = await prisma.backgroundJob.findUnique({ where: { id: jobId } });
    if (!existing) return null;

    const updated = await prisma.backgroundJob.update({
      where: { id: jobId },
      data: {
        status: 'FAILED',
        error: error.slice(0, 1000),
        completedAt: new Date(),
      },
    });

    await eventService
      .publishToUser(updated.userId, {
        type: 'job:update',
        jobId: updated.id,
        queue: updated.queue,
        jobType: updated.jobType,
        status: updated.status,
        progress: updated.progress,
        error: updated.error,
      })
      .catch(() => {});

    return updated;
  },

  async listUserJobs(userId: string, limit = 25) {
    return prisma.backgroundJob.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
      take: Math.min(Math.max(1, limit), 100),
    });
  },

  async retryJob(userId: string, jobId: string) {
    const job = await prisma.backgroundJob.findFirst({
      where: { id: jobId, userId },
    });

    if (!job) {
      throw new AppError('Job not found', 404);
    }
    if (job.status !== 'FAILED') {
      throw new AppError('Only failed jobs can be retried', 400);
    }

    const { queue } = getQueueByName(job.queue);
    if (!queue) {
      throw new AppError('Background queue is currently unavailable', 503);
    }

    const payload =
      job.meta && typeof job.meta === 'object' && !Array.isArray(job.meta)
        ? (job.meta as Record<string, unknown>)
        : {};

    const updated = await prisma.backgroundJob.update({
      where: { id: job.id },
      data: {
        status: 'PENDING',
        progress: 0,
        error: null,
        completedAt: null,
      },
    });

    await queue.add(job.jobType, {
      ...payload,
      userId,
      backgroundJobId: job.id,
    });

    await eventService
      .publishToUser(userId, {
        type: 'job:update',
        jobId: updated.id,
        queue: updated.queue,
        jobType: updated.jobType,
        status: updated.status,
        progress: updated.progress,
        error: null,
      })
      .catch(() => {});

    return updated;
  },
};

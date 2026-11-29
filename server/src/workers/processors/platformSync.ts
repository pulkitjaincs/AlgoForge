import { Job } from 'bullmq';
import { logger } from '../../utils/logger.js';
import { prisma } from '../../config/database.js';
import { integrationRepository } from '../../repositories/integration.repository.js';
import { syncCodeforces } from '../../services/platforms/codeforces.js';
import { syncLeetcode } from '../../services/platforms/leetcode.js';
import { syncCodechef } from '../../services/platforms/codechef.js';
import { syncGfg } from '../../services/platforms/gfg.js';
import { syncAtcoder } from '../../services/platforms/atcoder.js';
import { syncGithub } from '../../services/platforms/github.js';
import { cache } from '../../utils/cache.js';
import { PlatformStats } from '../../types/platform.js';
import { eventService } from '../../services/event.service.js';
import { jobService } from '../../services/job.service.js';

export const syncPlatform = async (platform: string, username: string): Promise<PlatformStats | null> => {
  if (platform === 'codeforces') return await syncCodeforces(username);
  if (platform === 'leetcode') return await syncLeetcode(username);
  if (platform === 'codechef') return await syncCodechef(username);
  if (platform === 'gfg') return await syncGfg(username);
  if (platform === 'atcoder') return await syncAtcoder(username);
  if (platform === 'github') return await syncGithub(username);
  return null;
};

export const processPlatformSync = async (job: Job) => {
  const { userId, integrations, backgroundJobId } = job.data as {
    userId: string;
    integrations: Array<{
      id: string;
      platform: string;
      username: string;
      solvedCount: number;
      rating: number;
      maxRating: number;
      contributions: number;
      tier?: string | null;
      activityData?: unknown;
    }>;
    backgroundJobId?: string;
  };
  logger.info({ userId, count: integrations?.length || 0 }, 'Processing platform sync');

  const resolvedJobId = String(backgroundJobId || job.id || `sync-${userId}`);
  const list = integrations || [];
  const total = list.length;
  const results: Array<{ id: string; platform: string; ok: boolean }> = [];
  const failedPlatforms: Array<{ platform: string; error: string }> = [];
  let successCount = 0;

  for (let idx = 0; idx < total; idx++) {
    const integration = list[idx];
    const progressPct = Math.max(5, Math.min(95, Math.round(((idx + 0.5) / Math.max(1, total)) * 100)));

    await integrationRepository
      .update(integration.id, { syncStatus: 'SYNCING', lastSyncError: null, lastSyncedAt: undefined })
      .catch(() => {});

    if (backgroundJobId) {
      await jobService.updateJobProgress(backgroundJobId, progressPct).catch(() => {});
    }

    await eventService
      .publishToUser(userId, {
        type: 'sync:progress',
        jobId: resolvedJobId,
        platform: integration.platform,
        completed: idx,
        total,
        percent: progressPct,
        message: `Syncing ${integration.platform} (@${integration.username})...`,
      })
      .catch(() => {});

    try {
      let stats: PlatformStats = {
        platform: integration.platform,
        username: integration.username,
        solvedCount: integration.solvedCount,
        rating: integration.rating,
        maxRating: integration.maxRating,
        contributions: integration.contributions,
        tier: integration.tier,
        activityData: integration.activityData as { date: string; count: number }[] | null,
      };

      const platformStats = await syncPlatform(integration.platform, integration.username);
      if (platformStats) {
        stats = { ...stats, ...platformStats };
      }

      const updated = await integrationRepository.update(integration.id, {
        solvedCount: stats.solvedCount || 0,
        rating: stats.rating || 0,
        maxRating: Math.max(integration.maxRating || 0, stats.maxRating || stats.rating || 0),
        tier: stats.tier || null,
        contributions: stats.contributions || 0,
        activityData: stats.activityData as any,
        statsData: stats.statsData as any,
        syncStatus: 'IDLE',
        lastSyncError: null,
        circuitState: 'CLOSED',
        lastSyncedAt: new Date(),
      });

      if (platformStats?.ratingHistory && platformStats.ratingHistory.length > 0 && typeof prisma.ratingHistory?.createMany === 'function') {
        try {
          await prisma.ratingHistory.createMany({
            data: platformStats.ratingHistory.map((r) => ({
              integrationId: integration.id,
              contestName: r.contestName,
              rating: r.rating,
              rank: r.rank ?? null,
              recordedAt: new Date(r.recordedAt),
            })),
            skipDuplicates: true,
          });
        } catch {
          // Non-fatal if duplicate/unavailable
        }
      }

      successCount++;
      results.push({ id: updated.id, platform: integration.platform, ok: true });
    } catch (err: any) {
      const errorMessage = (err instanceof Error ? err.message : String(err)).slice(0, 500);
      logger.error({ err, platform: integration.platform }, `Background sync failed for ${integration.platform}`);

      await integrationRepository
        .update(integration.id, {
          syncStatus: 'FAILED',
          lastSyncError: errorMessage,
          lastSyncedAt: undefined,
        })
        .catch(() => {});

      failedPlatforms.push({ platform: integration.platform, error: errorMessage });
      results.push({ id: integration.id, platform: integration.platform, ok: false });
    }
  }

  await Promise.all([
    cache.invalidateTag(`user:${userId}:integrations`),
    cache.invalidateTag(`user:${userId}:analytics`),
    cache.invalidateTag(`user:${userId}:profile`),
  ]);

  await eventService
    .publishToUser(userId, {
      type: 'sync:complete',
      jobId: resolvedJobId,
      percent: 100,
      successCount,
      ...(failedPlatforms.length > 0 ? { failedPlatforms } : {}),
    })
    .catch(() => {});

  const { notificationService } = await import('../../services/notification.service.js');

  if (successCount > 0) {
    await notificationService.createNotification(
      userId,
      'Platform Sync Complete',
      `Successfully synced stats for ${successCount} platform${successCount !== 1 ? 's' : ''}${
        failedPlatforms.length > 0 ? ` (${failedPlatforms.length} failed)` : ''
      }.`,
      failedPlatforms.length > 0 ? 'warning' : 'success',
      '/app/integrations'
    );
  } else if (failedPlatforms.length > 0) {
    const maxAttempts = job.opts?.attempts ?? 1;
    if ((job.attemptsMade ?? 0) + 1 >= maxAttempts) {
      await notificationService.createNotification(
        userId,
        'Platform Sync Failed',
        `Failed to sync ${failedPlatforms.map((f) => f.platform).join(', ')}.`,
        'error',
        '/app/integrations'
      );
    }
  }

  logger.info({ userId, successCount, failedCount: failedPlatforms.length }, 'Completed platform sync');
  return { successCount, failedPlatforms, results };
};

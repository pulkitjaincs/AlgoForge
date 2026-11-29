import { integrationRepository, SAFE_INTEGRATION_SELECT } from '../repositories/integration.repository.js';
import { cache } from '../utils/cache.js';
import { AppError } from '../utils/AppError.js';
import { Prisma } from '@prisma/client';
import { enqueueJob, syncQueue } from '../workers/queues.js';
import { syncPlatform } from '../workers/processors/platformSync.js';
import { logger } from '../utils/logger.js';
import { prisma } from '../config/database.js';

export type SafeIntegration = Prisma.PlatformIntegrationGetPayload<{
  select: typeof SAFE_INTEGRATION_SELECT;
}>;

export interface SyncProgressUpdate {
  platform: string;
  index: number;
  total: number;
  percent: number;
  message: string;
}

const SUPPORTED_PLATFORMS = ['leetcode', 'codeforces', 'codechef', 'gfg', 'atcoder', 'github'];

export const sanitizeIntegration = <T extends Record<string, any>>(integration: T): Omit<T, 'accessToken'> => {
  const { accessToken: _accessToken, ...safe } = integration;
  return safe;
};

export const getIntegrations = async (userId: string) => {
  const cacheKey = `integrations:${userId}`;
  const cached = await cache.get<SafeIntegration[]>(cacheKey);
  if (cached) return cached.map(sanitizeIntegration);
  const result = await integrationRepository.findByUserId(userId);
  const sanitized = result.map(sanitizeIntegration);
  await cache.setWithTag(cacheKey, `user:${userId}:integrations`, sanitized, 300);
  return sanitized;
};

export const linkIntegration = async (
  userId: string,
  platform: string,
  username: string,
  accessToken?: string
) => {
  if (!SUPPORTED_PLATFORMS.includes(platform)) {
    throw new AppError('Unsupported platform', 400);
  }

  const existing = await integrationRepository.findByUserIdAndPlatform(userId, platform);
  const isSameUsername = existing && existing.username.toLowerCase() === username.trim().toLowerCase();

  const integration = await integrationRepository.createOrUpdate(userId, platform, {
    username: username.trim(),
    ...(accessToken !== undefined ? { accessToken } : {}),
    syncStatus: 'QUEUED',
    lastSyncError: null,
    // Preserve existing stats when relinking same handle; reset only for new handle or new integration
    solvedCount: isSameUsername ? existing.solvedCount : 0,
    rating: isSameUsername ? existing.rating : 0,
    maxRating: isSameUsername ? existing.maxRating : 0,
    tier: isSameUsername ? existing.tier : null,
    contributions: isSameUsername ? existing.contributions : 0,
    activityData: isSameUsername ? (existing.activityData as Prisma.InputJsonValue) : Prisma.JsonNull,
    statsData: isSameUsername ? (existing.statsData as Prisma.InputJsonValue) : Prisma.JsonNull,
  });

  if (syncQueue) {
    await enqueueJob(
      'sync',
      'platform-sync',
      { userId, integrations: [sanitizeIntegration(integration)] },
      { jobId: `sync:${userId}:${platform}` }
    ).catch((err) => logger.warn({ err, userId, platform }, 'Failed enqueueing link sync'));
  }

  await cache.invalidateTag(`user:${userId}:integrations`);
  return {
    ...sanitizeIntegration(integration),
    _warning: 'Sync queued successfully in the background',
  };
};

export const unlinkIntegration = async (userId: string, platform: string) => {
  await integrationRepository.delete(userId, platform);
  await Promise.all([
    cache.invalidateTag(`user:${userId}:integrations`),
    cache.invalidateTag(`user:${userId}:analytics`),
    cache.invalidateTag(`user:${userId}:profile`),
  ]);
};

export const enqueueUserSync = async (userId: string) => {
  const integrations = await integrationRepository.findByUserId(userId);
  if (integrations.length === 0) {
    return { jobId: null, status: 'EMPTY', count: 0, integrations: [] };
  }

  const oneHourAgo = new Date(Date.now() - 60 * 60 * 1000);
  const hasRecentSync = integrations.some(
    (i) =>
      (i.solvedCount > 0 || (i.rating && i.rating > 0) || i.contributions > 0) &&
      new Date(i.lastSyncedAt) > oneHourAgo
  );
  if (hasRecentSync) {
    throw new AppError('You can only sync integrations once every 1 hour.', 429);
  }

  if (syncQueue) {
    await prisma.platformIntegration.updateMany({
      where: { userId },
      data: { syncStatus: 'QUEUED', lastSyncError: null },
    });

    const enqueued = await enqueueJob(
      'sync',
      'platform-sync',
      { userId, integrations: integrations.map(sanitizeIntegration) },
      { jobId: `sync:${userId}:all` }
    );

    await cache.invalidateTag(`user:${userId}:integrations`);
    return {
      jobId: enqueued.jobId,
      deduplicated: enqueued.deduplicated,
      status: 'QUEUED',
      count: integrations.length,
    };
  }

  // Direct fallback if Redis/BullMQ unavailable
  const directResult = await syncUserPlatformsDirect(userId);
  return {
    jobId: null,
    status: 'COMPLETED',
    count: directResult.integrations.length,
    ...directResult,
  };
};

export const syncUserPlatformsDirect = async (
  userId: string,
  onProgress?: (update: SyncProgressUpdate) => void
) => {
  const integrations = await integrationRepository.findByUserId(userId);
  if (integrations.length === 0) {
    return { integrations: [], heatmap: [] };
  }

  const oneHourAgo = new Date(Date.now() - 60 * 60 * 1000);
  const hasRecentSync = integrations.some(
    (i) =>
      (i.solvedCount > 0 || (i.rating && i.rating > 0) || i.contributions > 0) &&
      new Date(i.lastSyncedAt) > oneHourAgo
  );
  if (hasRecentSync) {
    throw new AppError('You can only sync integrations once every 1 hour.', 429);
  }

  const total = integrations.length;
  const updatedIntegrations: SafeIntegration[] = [];

  for (let idx = 0; idx < total; idx++) {
    const integration = integrations[idx];
    const percent = Math.round(((idx + 0.5) / total) * 100);
    onProgress?.({
      platform: integration.platform,
      index: idx + 1,
      total,
      percent,
      message: `Syncing ${integration.platform} (@${integration.username})...`,
    });

    try {
      const platformStats = await syncPlatform(integration.platform, integration.username);
      let updated = integration;
      if (platformStats) {
        updated = await integrationRepository.update(integration.id, {
          solvedCount: platformStats.solvedCount || 0,
          rating: platformStats.rating || 0,
          maxRating: Math.max(integration.maxRating, platformStats.maxRating || platformStats.rating || 0),
          tier: platformStats.tier || null,
          contributions: platformStats.contributions || 0,
          activityData: platformStats.activityData as any,
          statsData: platformStats.statsData as any,
          syncStatus: 'IDLE',
          lastSyncError: null,
          lastSyncedAt: new Date(),
        });

        if (platformStats.ratingHistory && platformStats.ratingHistory.length > 0 && typeof prisma.ratingHistory?.createMany === 'function') {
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
            // Non-fatal
          }
        }
      }
      updatedIntegrations.push(sanitizeIntegration(updated));
    } catch (err) {
      logger.error({ err, platform: integration.platform }, `Sync failed for ${integration.platform}`);
      updatedIntegrations.push(sanitizeIntegration(integration));
    }
  }

  await Promise.all([
    cache.invalidateTag(`user:${userId}:integrations`),
    cache.invalidateTag(`user:${userId}:analytics`),
    cache.invalidateTag(`user:${userId}:profile`),
  ]);

  const heatmap = await getAggregatedHeatmap(userId);

  onProgress?.({
    platform: 'all',
    index: total,
    total,
    percent: 100,
    message: 'Synchronization complete!',
  });

  return { integrations: updatedIntegrations, heatmap };
};

export const syncAllIntegrations = async (userId: string) => {
  return await enqueueUserSync(userId);
};

export const getAggregatedHeatmap = async (userId: string) => {
  const integrations = await getIntegrations(userId);
  const activityMap = new Map<string, { count: number; platforms: Record<string, number> }>();

  for (const int of integrations) {
    const activityData = int.activityData as Array<{ date: string; count: number }> | null;
    if (activityData && Array.isArray(activityData)) {
      for (const record of activityData) {
        if (record.date && typeof record.count === 'number') {
          const existing = activityMap.get(record.date) || { count: 0, platforms: {} };
          existing.count += record.count;
          existing.platforms[int.platform] = (existing.platforms[int.platform] || 0) + record.count;
          activityMap.set(record.date, existing);
        }
      }
    }
  }

  return Array.from(activityMap.entries()).map(([date, val]) => ({
    date,
    count: val.count,
    platforms: val.platforms,
  }));
};

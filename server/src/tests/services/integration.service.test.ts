import { describe, it, expect, vi, beforeEach } from 'vitest';
import * as integrationService from '../../services/integration.service.js';
import { prisma } from '../../config/database.js';
import { enqueueJob } from '../../workers/queues.js';
import { cache } from '../../utils/cache.js';

vi.mock('../../workers/queues.js', () => ({
  syncQueue: {},
  enqueueJob: vi.fn().mockResolvedValue({ jobId: 'job-sync-1', queued: true, deduplicated: false }),
}));

describe('Integration Service', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('linkIntegration', () => {
    it('should enqueue sync job on link and strip accessToken from response', async () => {
      (prisma.platformIntegration.findUnique as any).mockResolvedValue(null);
      (prisma.platformIntegration.upsert as any).mockResolvedValue({
        id: 'int-1',
        userId: 'u1',
        platform: 'leetcode',
        username: 'tourist',
        solvedCount: 0,
        rating: 0,
        maxRating: 0,
        contributions: 0,
        accessToken: 'secret-token',
      });

      const result = await integrationService.linkIntegration('u1', 'leetcode', 'tourist', 'secret-token');

      expect(enqueueJob).toHaveBeenCalledWith(
        'sync',
        'platform-sync',
        expect.objectContaining({ userId: 'u1' }),
        { jobId: 'sync:u1:leetcode' }
      );
      expect((result as any).accessToken).toBeUndefined();
      expect(result._warning).toBeDefined();
    });

    it('preserves existing stats when relinking the same username', async () => {
      (prisma.platformIntegration.findUnique as any).mockResolvedValue({
        id: 'int-1',
        userId: 'u1',
        platform: 'codeforces',
        username: 'tourist',
        solvedCount: 420,
        rating: 3500,
        maxRating: 3979,
        tier: 'Legendary Grandmaster',
        contributions: 0,
        activityData: [{ date: '2026-01-01', count: 3 }],
        statsData: { difficulty: { Easy: 100, Medium: 200, Hard: 120 } },
      });
      (prisma.platformIntegration.upsert as any).mockImplementation(async (args: any) => ({
        id: 'int-1',
        ...args.update,
      }));

      await integrationService.linkIntegration('u1', 'codeforces', 'tourist');

      const upsertArgs = (prisma.platformIntegration.upsert as any).mock.calls[0][0];
      expect(upsertArgs.update.solvedCount).toBe(420);
      expect(upsertArgs.update.rating).toBe(3500);
      expect(upsertArgs.update.maxRating).toBe(3979);
    });
  });

  describe('syncAllIntegrations', () => {
    it('enqueues syncQueue job returning jobId', async () => {
      (prisma.platformIntegration.findMany as any).mockResolvedValue([
        {
          id: 'int1',
          platform: 'leetcode',
          username: 'tourist',
          lastSyncedAt: new Date(0),
          solvedCount: 0,
          rating: 0,
          maxRating: 0,
          contributions: 0,
        },
      ]);

      const result = await integrationService.syncAllIntegrations('u1');
      expect(result.jobId).toBe('job-sync-1');
      expect(result.status).toBe('QUEUED');
      expect(enqueueJob).toHaveBeenCalledWith(
        'sync',
        'platform-sync',
        expect.objectContaining({ userId: 'u1' }),
        { jobId: 'sync:u1:all' }
      );
    });
  });

  describe('syncUserPlatformsDirect rate limit & caching', () => {
    it('should throw 429 when sync attempted within 1 hour of previous sync', async () => {
      const recentDate = new Date(Date.now() - 10 * 60 * 1000);
      (prisma.platformIntegration.findMany as any).mockResolvedValue([
        {
          id: 'int1',
          platform: 'leetcode',
          username: 'tourist',
          lastSyncedAt: recentDate,
          solvedCount: 50,
          rating: 1500,
          maxRating: 1500,
          contributions: 5,
        },
      ]);

      await expect(integrationService.syncUserPlatformsDirect('u1')).rejects.toThrow(
        'You can only sync integrations once every 1 hour.'
      );
    });
  });

  describe('unlinkIntegration', () => {
    it('should delete integration and invalidate integrations, analytics, and profile cache tags', async () => {
      (prisma.platformIntegration.delete as any).mockResolvedValue({});

      await integrationService.unlinkIntegration('u1', 'leetcode');

      expect(cache.invalidateTag).toHaveBeenCalledWith('user:u1:integrations');
      expect(cache.invalidateTag).toHaveBeenCalledWith('user:u1:analytics');
      expect(cache.invalidateTag).toHaveBeenCalledWith('user:u1:profile');
    });
  });
});

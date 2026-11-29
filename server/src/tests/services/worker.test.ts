import { describe, it, expect, vi, beforeEach } from 'vitest';
import type { Job } from 'bullmq';
import { prisma } from '../../config/database.js';
import { cache } from '../../utils/cache.js';
import { processSheetClone } from '../../workers/processors/sheetClone.js';
import { processPlatformSync } from '../../workers/processors/platformSync.js';
import { processDataExport } from '../../workers/processors/dataExport.js';
import { processContestReminder } from '../../workers/processors/contestReminder.js';
import { processSyncScheduler } from '../../workers/processors/syncScheduler.js';
import { sheetRepository } from '../../repositories/sheet.repository.js';
import { topicRepository } from '../../repositories/topic.repository.js';
import { integrationRepository } from '../../repositories/integration.repository.js';
import { notificationService } from '../../services/notification.service.js';
import { eventService } from '../../services/event.service.js';
import { syncLeetcode } from '../../services/platforms/leetcode.js';
import { syncCodeforces } from '../../services/platforms/codeforces.js';
import { enqueueJob } from '../../workers/queues.js';

vi.mock('../../services/event.service.js', () => ({
  eventService: {
    publishToUser: vi.fn().mockResolvedValue('evt-1'),
  },
}));

vi.mock('../../services/notification.service.js', () => ({
  notificationService: {
    createNotification: vi.fn().mockResolvedValue({ id: 'notif-1' }),
  },
}));

vi.mock('../../services/job.service.js', () => ({
  jobService: {
    updateJobProgress: vi.fn().mockResolvedValue(null),
  },
}));

vi.mock('../../repositories/sheet.repository.js', () => ({
  sheetRepository: {
    findById: vi.fn(),
    incrementCloneCount: vi.fn(),
  },
}));

vi.mock('../../repositories/topic.repository.js', () => ({
  topicRepository: {
    findManyWithAllQuestions: vi.fn(),
  },
}));

vi.mock('../../repositories/integration.repository.js', () => ({
  SAFE_INTEGRATION_SELECT: { id: true, platform: true, username: true },
  integrationRepository: {
    update: vi.fn().mockResolvedValue({ id: 'int-1' }),
  },
}));

vi.mock('../../services/platforms/leetcode.js', () => ({
  syncLeetcode: vi.fn(),
}));

vi.mock('../../services/platforms/codeforces.js', () => ({
  syncCodeforces: vi.fn(),
}));

vi.mock('../../workers/queues.js', () => ({
  syncQueue: {},
  enqueueJob: vi.fn().mockResolvedValue({ jobId: 'bg-1', queued: true }),
}));

describe('Worker Processors', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    (prisma.$transaction as any).mockImplementation(async (cb: any) => cb(prisma));
  });

  describe('processSheetClone', () => {
    it('clones sheet, increments cloneCount post-commit, and emits clone:complete SSE', async () => {
      (sheetRepository.findById as any).mockResolvedValue({
        id: 'sheet-1',
        title: 'Striver Top 50',
        isPublic: true,
        topics: [
          {
            title: 'Arrays',
            subtopics: [{ title: 'Sorting', questions: [{ title: 'Sort Colors', difficulty: 'Medium' }] }],
          },
        ],
      });
      (prisma.topic.count as any).mockResolvedValue(0);

      const job = { id: 'j1', data: { userId: 'u1', sheetId: 'sheet-1' }, opts: { attempts: 3 }, attemptsMade: 0 } as unknown as Job;
      const result = await processSheetClone(job);

      expect(result.topicsCreated).toBe(1);
      expect(result.questionsCreated).toBe(1);
      expect(sheetRepository.incrementCloneCount).toHaveBeenCalledWith('sheet-1');
      expect(eventService.publishToUser).toHaveBeenCalledWith(
        'u1',
        expect.objectContaining({ type: 'clone:complete', sheetId: 'sheet-1' })
      );
    });

    it('emits failure notification ONLY on final retry attempt', async () => {
      (sheetRepository.findById as any).mockResolvedValue(null);

      // Attempt 1 of 3 -> no failure notification
      const attempt1 = { id: 'j1', data: { userId: 'u1', sheetId: 'missing' }, opts: { attempts: 3 }, attemptsMade: 0 } as unknown as Job;
      await expect(processSheetClone(attempt1)).rejects.toThrow();
      expect(notificationService.createNotification).not.toHaveBeenCalled();

      // Attempt 3 of 3 -> sends failure notification
      const attempt3 = { id: 'j1', data: { userId: 'u1', sheetId: 'missing' }, opts: { attempts: 3 }, attemptsMade: 2 } as unknown as Job;
      await expect(processSheetClone(attempt3)).rejects.toThrow();
      expect(notificationService.createNotification).toHaveBeenCalledWith(
        'u1',
        'Sheet Clone Failed',
        expect.any(String),
        'error'
      );
    });
  });

  describe('processPlatformSync', () => {
    it('tracks accurate successCount vs failedPlatforms and invalidates profile tag', async () => {
      (syncLeetcode as any).mockResolvedValue({
        solvedCount: 150,
        rating: 1700,
        maxRating: 1750,
        ratingHistory: [{ contestName: 'Weekly 400', rating: 1700, rank: 500, recordedAt: new Date() }],
      });
      (syncCodeforces as any).mockRejectedValue(new Error('CF 503'));

      const job = {
        id: 'sync-job',
        data: {
          userId: 'u1',
          integrations: [
            { id: 'i1', platform: 'leetcode', username: 'lc_user', solvedCount: 100, rating: 1600, maxRating: 1650, contributions: 0 },
            { id: 'i2', platform: 'codeforces', username: 'cf_user', solvedCount: 50, rating: 1200, maxRating: 1300, contributions: 0 },
          ],
        },
        opts: { attempts: 3 },
        attemptsMade: 0,
      } as unknown as Job;

      const res = await processPlatformSync(job);

      expect(res.successCount).toBe(1);
      expect(res.failedPlatforms).toEqual([{ platform: 'codeforces', error: 'CF 503' }]);
      expect(cache.invalidateTag).toHaveBeenCalledWith('user:u1:integrations');
      expect(cache.invalidateTag).toHaveBeenCalledWith('user:u1:analytics');
      expect(cache.invalidateTag).toHaveBeenCalledWith('user:u1:profile');
      expect(eventService.publishToUser).toHaveBeenCalledWith(
        'u1',
        expect.objectContaining({ type: 'sync:complete', successCount: 1 })
      );
    });
  });

  describe('processDataExport', () => {
    it('exports CSV to DataExport DB, strips accessToken, and notifies with /app/settings link', async () => {
      (prisma.user.findUnique as any).mockResolvedValue({ id: 'u1', name: 'Alice', username: 'alice' });
      (topicRepository.findManyWithAllQuestions as any).mockResolvedValue([
        {
          title: 'Arrays',
          questions: [{ title: 'Two Sum', difficulty: 'Easy', platform: 'leetcode', isSolved: true, isStarred: false, problemUrl: 'https://leetcode.com/problems/two-sum/', companyTags: ['Google'], patternTags: ['Hash Map'], notes: 'Use map' }],
          subTopics: [],
        },
      ]);
      (prisma.questionAttempt.findMany as any).mockResolvedValue([]);
      (prisma.groupMember.findMany as any).mockResolvedValue([]);
      (prisma.platformIntegration.findMany as any).mockResolvedValue([]);
      (prisma.dataExport.update as any).mockResolvedValue({ id: 'exp-1' });

      const job = {
        id: 'exp-job',
        data: { userId: 'u1', exportId: 'exp-1', format: 'csv', includeAttempts: true, includeNotes: true },
        opts: { attempts: 3 },
        attemptsMade: 0,
      } as unknown as Job;

      const res = await processDataExport(job);
      expect(res.fileName).toBe('algoforge-export.csv');
      expect(prisma.platformIntegration.findMany).toHaveBeenCalledWith({
        where: { userId: 'u1' },
        select: expect.not.objectContaining({ accessToken: true }),
      });
      expect(prisma.dataExport.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: 'exp-1' },
          data: expect.objectContaining({ status: 'COMPLETED', fileName: 'algoforge-export.csv' }),
        })
      );
      expect(notificationService.createNotification).toHaveBeenCalledWith(
        'u1',
        'Data Export Ready',
        expect.any(String),
        'success',
        '/app/settings?exportId=exp-1'
      );
      expect(eventService.publishToUser).toHaveBeenCalledWith(
        'u1',
        expect.objectContaining({ type: 'export:ready', exportId: 'exp-1', format: 'csv' })
      );
    });
  });

  describe('Maintenance Processors', () => {
    it('dispatches due contest reminders and marks sentOffsets', async () => {
      const startTime = new Date(Date.now() + 45 * 60_000); // 45 mins from now
      (prisma.contestReminder.findMany as any).mockResolvedValue([
        { id: 'rem-1', userId: 'u1', platform: 'codeforces', title: 'CF 1000', startTime, leadMinutes: [1440, 60], sentOffsets: [1440] },
      ]);

      const res = await processContestReminder({} as Job);
      expect(res.sentCount).toBe(1);
      expect(notificationService.createNotification).toHaveBeenCalledWith(
        'u1',
        'Contest Reminder: CF 1000',
        expect.stringContaining('CODEFORCES'),
        'info',
        '/app/contests'
      );
      expect(prisma.contestReminder.update).toHaveBeenCalledWith({
        where: { id: 'rem-1' },
        data: { sentOffsets: [1440, 60] },
      });
    });

    it('schedules auto-sync jobs for stale integrations', async () => {
      (prisma.user.findMany as any).mockResolvedValue([
        { id: 'u1', platformIntegrations: [{ id: 'i1', platform: 'leetcode', username: 'u1' }] },
      ]);

      const res = await processSyncScheduler({} as Job);
      expect(res.scheduled).toBe(1);
      expect(enqueueJob).toHaveBeenCalledWith(
        'sync',
        'platform-sync',
        expect.objectContaining({ userId: 'u1' }),
        expect.objectContaining({ jobId: 'autosync:u1' })
      );
    });
  });
});

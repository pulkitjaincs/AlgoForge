import { describe, it, expect, vi, beforeEach } from 'vitest';
import * as contestService from '../../services/contest.service.js';
import { externalHttpClient } from '../../utils/httpClient.js';
import { prisma } from '../../config/database.js';
import { cache } from '../../utils/cache.js';

vi.mock('../../utils/httpClient.js', () => ({
  externalHttpClient: {
    fetchJson: vi.fn(),
    fetchText: vi.fn(),
  },
}));

describe('Contest Service', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    (cache.get as any).mockResolvedValue(null);
  });

  it('fetches live upcoming contests from external adapters and sorts chronologically', async () => {
    const futureIso1 = new Date(Date.now() + 86400_000).toISOString();
    const futureIso2 = new Date(Date.now() + 43200_000).toISOString();
    const futureSec = Math.floor((Date.now() + 7200_000) / 1000);

    (externalHttpClient.fetchJson as any).mockImplementation(async (url: string) => {
      if (url.includes('leetcode.com')) {
        return {
          data: {
            topTwoContests: [
              { title: 'Weekly Contest 450', titleSlug: 'weekly-contest-450', startTime: futureSec + 1000, duration: 5400, cardImg: '' },
            ],
          },
        };
      }
      if (url.includes('codeforces.com')) {
        return {
          status: 'OK',
          result: [
            { id: 2050, name: 'Codeforces Round 999', type: 'CF', phase: 'BEFORE', frozen: false, durationSeconds: 7200, startTimeSeconds: futureSec, relativeTimeSeconds: -7200 },
          ],
        };
      }
      if (url.includes('at_coder')) {
        return [{ name: 'AtCoder Beginner Contest 400', url: 'https://atcoder.jp/contests/abc400', start_time: futureIso1, end_time: futureIso1, duration: '6000' }];
      }
      if (url.includes('code_chef')) {
        return [{ name: 'Starters 190', url: 'https://www.codechef.com/START190', start_time: futureIso2, end_time: futureIso2, duration: '7200' }];
      }
      return [];
    });

    const contests = await contestService.getUpcomingContests();
    expect(contests).toHaveLength(4);
    for (let i = 1; i < contests.length; i++) {
      expect(new Date(contests[i].startTime).getTime()).toBeGreaterThanOrEqual(
        new Date(contests[i - 1].startTime).getTime()
      );
    }

    const atcoderOnly = await contestService.getUpcomingContests('atcoder');
    expect(atcoderOnly).toHaveLength(1);
    expect(atcoderOnly[0].platform).toBe('atcoder');
  });

  it('falls back to stale cache snapshot instead of synthetic contests when external feeds fail', async () => {
    (externalHttpClient.fetchJson as any).mockRejectedValue(new Error('Network down'));
    (cache.get as any).mockImplementation(async (key: string) => {
      if (key === 'contests:upcoming:stale') {
        return [
          {
            id: 'cf-cached',
            title: 'Cached CF Round',
            platform: 'codeforces',
            url: 'https://codeforces.com/contest/1',
            startTime: new Date(Date.now() + 3600_000).toISOString(),
            durationSeconds: 7200,
            status: 'UPCOMING',
          },
        ];
      }
      return null;
    });

    const contests = await contestService.getUpcomingContests();
    expect(contests).toHaveLength(1);
    expect(contests[0].stale).toBe(true);
  });

  it('fetches user contest ratings excluding github', async () => {
    vi.mocked(prisma.platformIntegration.findMany).mockResolvedValue([
      {
        platform: 'leetcode',
        username: 'coder1',
        rating: 1850,
        maxRating: 1900,
        tier: 'Knight',
        lastSyncedAt: new Date(),
      },
    ] as any);

    const ratings = await contestService.getUserContestRatings('user-123');
    expect(ratings).toHaveLength(1);
    expect(ratings[0].platform).toBe('leetcode');
  });

  it('upserts and deletes contest reminders', async () => {
    const startTime = new Date(Date.now() + 86400_000).toISOString();
    (prisma.contestReminder.upsert as any).mockResolvedValue({ id: 'rem-1', contestId: 'cf-1' });

    const created = await contestService.upsertContestReminder('u1', 'cf-1', {
      platform: 'codeforces',
      title: 'CF Round',
      startTime,
      leadMinutes: [1440, 60],
    });
    expect(created.id).toBe('rem-1');

    await contestService.deleteContestReminder('u1', 'cf-1');
    expect(prisma.contestReminder.deleteMany).toHaveBeenCalledWith({
      where: { userId: 'u1', contestId: 'cf-1' },
    });
  });
});

import { cache } from '../utils/cache.js';
import { prisma } from '../config/database.js';
import { externalHttpClient } from '../utils/httpClient.js';
import { ContestReminderInput } from '@algoforge/shared';
import { logger } from '../utils/logger.js';

export interface Contest {
  id: string;
  title: string;
  platform: 'leetcode' | 'codeforces' | 'codechef' | 'atcoder';
  url: string;
  startTime: string; // ISO date string
  durationSeconds: number;
  status: 'UPCOMING' | 'LIVE' | 'COMPLETED';
  stale?: boolean;
}

export interface UserContestRating {
  platform: string;
  username: string;
  rating: number;
  maxRating: number;
  tier: string | null;
  lastSyncedAt: Date;
}

interface LeetCodeContest {
  title: string;
  titleSlug: string;
  startTime: number;
  duration: number;
  cardImg: string;
}

interface LeetCodeResponse {
  data?: {
    topTwoContests?: LeetCodeContest[];
  };
}

interface CodeforcesContest {
  id: number;
  name: string;
  type: string;
  phase: string;
  frozen: boolean;
  durationSeconds: number;
  startTimeSeconds: number;
  relativeTimeSeconds: number;
}

interface CodeforcesResponse {
  status: string;
  result?: CodeforcesContest[];
}

interface KontestsItem {
  name: string;
  url: string;
  start_time: string;
  end_time: string;
  duration: string;
  status?: string;
}

const CONTESTS_CACHE_KEY = 'contests:upcoming:all';
const CONTESTS_STALE_KEY = 'contests:upcoming:stale';

const computeStatus = (startMs: number, durationSeconds: number): Contest['status'] => {
  const now = Date.now();
  const endMs = startMs + durationSeconds * 1000;
  if (now >= startMs && now < endMs) return 'LIVE';
  if (now >= endMs) return 'COMPLETED';
  return 'UPCOMING';
};

const fetchLeetcodeContests = async (): Promise<Contest[]> => {
  try {
    const data = await externalHttpClient.fetchJson<LeetCodeResponse>('https://leetcode.com/graphql', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'User-Agent': 'AlgoForge-App',
      },
      body: JSON.stringify({
        query: '{ topTwoContests { title titleSlug startTime duration cardImg } }',
      }),
      timeoutMs: 6000,
      retries: 1,
    });

    const contests = data?.data?.topTwoContests;
    if (!Array.isArray(contests)) return [];

    return contests.map((c: LeetCodeContest) => {
      const startMs = c.startTime * 1000;
      return {
        id: `leetcode-${c.titleSlug}`,
        title: c.title,
        platform: 'leetcode' as const,
        url: `https://leetcode.com/contest/${c.titleSlug}`,
        startTime: new Date(startMs).toISOString(),
        durationSeconds: c.duration,
        status: computeStatus(startMs, c.duration),
      };
    });
  } catch (err) {
    logger.warn({ err }, 'Failed fetching LeetCode contests');
    return [];
  }
};

const fetchCodeforcesContests = async (): Promise<Contest[]> => {
  try {
    const data = await externalHttpClient.fetchJson<CodeforcesResponse>(
      'https://codeforces.com/api/contest.list?gym=false',
      { timeoutMs: 6000, retries: 1 }
    );

    if (data.status !== 'OK' || !Array.isArray(data.result)) return [];

    return data.result
      .filter((c: CodeforcesContest) => c.phase === 'BEFORE' || c.phase === 'CODING')
      .slice(0, 10)
      .map((c: CodeforcesContest) => ({
        id: `codeforces-${c.id}`,
        title: c.name,
        platform: 'codeforces' as const,
        url: `https://codeforces.com/contest/${c.id}`,
        startTime: new Date(c.startTimeSeconds * 1000).toISOString(),
        durationSeconds: c.durationSeconds,
        status: c.phase === 'CODING' ? ('LIVE' as const) : ('UPCOMING' as const),
      }));
  } catch (err) {
    logger.warn({ err }, 'Failed fetching Codeforces contests');
    return [];
  }
};

const fetchKontestsFeed = async (
  endpoint: string,
  platform: 'atcoder' | 'codechef'
): Promise<Contest[]> => {
  try {
    const items = await externalHttpClient.fetchJson<KontestsItem[]>(endpoint, {
      timeoutMs: 6000,
      retries: 1,
    });
    if (!Array.isArray(items)) return [];

    return items
      .filter((item) => item.name && item.start_time)
      .slice(0, 8)
      .map((item) => {
        const startMs = Date.parse(item.start_time);
        const parsedDuration = Math.max(1800, Math.round(Number(item.duration) || 7200));
        const slug = item.name
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/(^-|-$)/g, '')
          .slice(0, 48);

        return {
          id: `${platform}-${slug}-${new Date(startMs).toISOString().slice(0, 10)}`,
          title: item.name,
          platform,
          url: item.url || (platform === 'atcoder' ? 'https://atcoder.jp/contests' : 'https://www.codechef.com/contests'),
          startTime: new Date(startMs).toISOString(),
          durationSeconds: parsedDuration,
          status: computeStatus(startMs, parsedDuration),
        };
      })
      .filter((c) => c.status !== 'COMPLETED');
  } catch (err) {
    logger.warn({ err, platform }, 'Failed fetching Kontests feed');
    return [];
  }
};

export const fetchAndCombineContests = async (): Promise<Contest[]> => {
  const [lc, cf, atcoder, codechef] = await Promise.all([
    fetchLeetcodeContests(),
    fetchCodeforcesContests(),
    fetchKontestsFeed('https://kontests.net/api/v1/at_coder', 'atcoder'),
    fetchKontestsFeed('https://kontests.net/api/v1/code_chef', 'codechef'),
  ]);

  const combined = [...lc, ...cf, ...atcoder, ...codechef];
  combined.sort((a, b) => new Date(a.startTime).getTime() - new Date(b.startTime).getTime());

  if (combined.length > 0) {
    await cache.set(CONTESTS_STALE_KEY, combined, 7 * 24 * 60 * 60);
    return combined;
  }

  // Fallback to last known stale snapshot instead of synthetic numbers
  const stale = await cache.get<Contest[]>(CONTESTS_STALE_KEY);
  if (stale && stale.length > 0) {
    return stale.map((c) => ({ ...c, stale: true }));
  }

  return [];
};

export const refreshContestsCache = async (): Promise<Contest[]> => {
  const fresh = await fetchAndCombineContests();
  if (fresh.length > 0) {
    await cache.set(CONTESTS_CACHE_KEY, fresh, 900);
  }
  return fresh;
};

export const getUpcomingContests = async (
  platformFilter?: string,
  statusFilter?: string
): Promise<Contest[]> => {
  const allContests = await cache.getOrSet<Contest[]>(
    CONTESTS_CACHE_KEY,
    fetchAndCombineContests,
    900,
    { swrSeconds: 1800 }
  );

  return (allContests || []).filter((c) => {
    if (platformFilter && platformFilter !== 'all' && c.platform !== platformFilter) return false;
    if (statusFilter && statusFilter !== 'all' && c.status !== statusFilter) return false;
    return true;
  });
};

export const getUserContestRatings = async (userId: string): Promise<UserContestRating[]> => {
  const integrations = await prisma.platformIntegration.findMany({
    where: {
      userId,
      platform: {
        not: 'github',
      },
    },
    select: {
      platform: true,
      username: true,
      rating: true,
      maxRating: true,
      tier: true,
      lastSyncedAt: true,
    },
  });

  return integrations.map((i) => ({
    platform: i.platform,
    username: i.username,
    rating: i.rating,
    maxRating: i.maxRating,
    tier: i.tier,
    lastSyncedAt: i.lastSyncedAt,
  }));
};

export const getUserContestReminders = async (userId: string) => {
  return prisma.contestReminder.findMany({
    where: { userId, startTime: { gte: new Date(Date.now() - 2 * 3600 * 1000) } },
    orderBy: { startTime: 'asc' },
  });
};

export const upsertContestReminder = async (
  userId: string,
  contestId: string,
  input: ContestReminderInput
) => {
  return prisma.contestReminder.upsert({
    where: { userId_contestId: { userId, contestId } },
    update: {
      platform: input.platform,
      title: input.title,
      startTime: new Date(input.startTime),
      leadMinutes: input.leadMinutes ?? [1440, 60],
    },
    create: {
      userId,
      contestId,
      platform: input.platform,
      title: input.title,
      startTime: new Date(input.startTime),
      leadMinutes: input.leadMinutes ?? [1440, 60],
      sentOffsets: [],
    },
  });
};

export const deleteContestReminder = async (userId: string, contestId: string) => {
  await prisma.contestReminder.deleteMany({
    where: { userId, contestId },
  });
};

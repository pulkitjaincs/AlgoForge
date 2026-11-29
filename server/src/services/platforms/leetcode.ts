import { externalHttpClient } from '../../utils/httpClient.js';
import type { PlatformStats, PlatformRatingEntry } from '../../types/platform.js';

interface LeetCodeGraphQLResponse {
  data?: {
    matchedUser?: {
      userCalendar?: {
        submissionCalendar?: string;
      };
      submitStats?: {
        acSubmissionNum?: {
          difficulty: string;
          count: number;
        }[];
      };
    };
    userContestRanking?: {
      rating: number;
      topPercentage: number;
      badge?: { name: string };
    };
    userContestRankingHistory?: {
      attended?: boolean;
      rating: number;
      ranking?: number;
      contest?: {
        title?: string;
        startTime?: number;
      };
    }[];
  };
  errors?: { message: string }[];
}

export const syncLeetcode = async (username: string): Promise<PlatformStats> => {
  const query = `
    query getUserProfile($username: String!) {
      userContestRanking(username: $username) {
        rating
        topPercentage
        badge { name }
      }
      userContestRankingHistory(username: $username) {
        attended
        rating
        ranking
        contest {
          title
          startTime
        }
      }
      matchedUser(username: $username) {
        userCalendar {
          submissionCalendar
        }
        submitStats: submitStatsGlobal {
          acSubmissionNum {
            difficulty
            count
          }
        }
      }
    }
  `;

  try {
    const data = await externalHttpClient.fetchJson<LeetCodeGraphQLResponse>('https://leetcode.com/graphql', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'User-Agent': 'AlgoForge-App',
      },
      body: JSON.stringify({
        query,
        variables: { username },
      }),
      timeoutMs: 10_000,
      retries: 2,
    });

    if (data.errors) {
      if (data.errors[0]?.message?.includes('not found') || data.errors[0]?.message?.includes('does not exist')) {
        throw new Error('LeetCode user not found');
      }
      throw new Error(data.errors[0].message);
    }

    const matchedUser = data?.data?.matchedUser;
    if (!matchedUser) {
      throw new Error('LeetCode user not found');
    }

    const stats = matchedUser.submitStats?.acSubmissionNum || [];
    const allStat = stats.find((s) => s.difficulty === 'All');
    const solvedCount = allStat ? allStat.count : 0;

    const easyCount = stats.find((s) => s.difficulty === 'Easy')?.count || 0;
    const mediumCount = stats.find((s) => s.difficulty === 'Medium')?.count || 0;
    const hardCount = stats.find((s) => s.difficulty === 'Hard')?.count || 0;

    const statsData = {
      difficulty: {
        Easy: easyCount,
        Medium: mediumCount,
        Hard: hardCount,
      },
    };

    const ranking = data?.data?.userContestRanking;
    const rating = ranking ? Math.round(ranking.rating) : 0;
    const tier = ranking?.badge?.name || null;

    let maxRating = rating;
    const ratingHistory: PlatformRatingEntry[] = [];
    const history = data?.data?.userContestRankingHistory;

    if (Array.isArray(history)) {
      for (const h of history) {
        if (h.rating) {
          const r = Math.round(h.rating);
          if (r > maxRating) maxRating = r;
          if (h.attended && h.contest?.title && h.contest?.startTime) {
            ratingHistory.push({
              contestName: h.contest.title,
              rating: r,
              rank: h.ranking,
              recordedAt: new Date(h.contest.startTime * 1000),
            });
          }
        }
      }
    }

    const activityData: { date: string; count: number }[] = [];
    try {
      const calendarStr = matchedUser.userCalendar?.submissionCalendar;
      if (calendarStr) {
        const calObj = JSON.parse(calendarStr) as Record<string, number>;
        for (const [timestampStr, count] of Object.entries(calObj)) {
          const dateStr = new Date(parseInt(timestampStr, 10) * 1000).toISOString().split('T')[0];
          activityData.push({ date: dateStr, count });
        }
      }
    } catch {
      // Non-fatal calendar parse issue
    }

    return {
      solvedCount,
      rating,
      maxRating,
      tier,
      contributions: 0,
      activityData,
      statsData,
      ratingHistory: ratingHistory.slice(-50),
    };
  } catch (error: any) {
    if (error?.name === 'AbortError') {
      throw new Error('LeetCode API timed out. Please try again.');
    }
    throw error;
  }
};

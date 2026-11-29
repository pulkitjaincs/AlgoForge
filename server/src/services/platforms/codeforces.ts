import { externalHttpClient, ExternalHttpError } from '../../utils/httpClient.js';
import type { PlatformStats, PlatformRatingEntry } from '../../types/platform.js';

interface CodeforcesUserInfo {
  status: string;
  result?: {
    handle: string;
    rating?: number;
    maxRating?: number;
  }[];
}

interface CodeforcesStatus {
  status: string;
  result?: {
    creationTimeSeconds: number;
    verdict: string;
    problem: {
      contestId?: number;
      index?: string;
      name: string;
      rating?: number;
    };
  }[];
}

interface CodeforcesRatingResponse {
  status: string;
  result?: {
    contestName: string;
    rank: number;
    ratingUpdateTimeSeconds: number;
    newRating: number;
  }[];
}

export const syncCodeforces = async (username: string): Promise<PlatformStats> => {
  try {
    const data = await externalHttpClient.fetchJson<CodeforcesUserInfo>(
      `https://codeforces.com/api/user.info?handles=${encodeURIComponent(username)}`,
      { timeoutMs: 10_000, retries: 2 }
    );

    if (data.status !== 'OK' || !data.result || data.result.length === 0) {
      throw new Error('Codeforces user not found');
    }

    const user = data.result[0];

    const [statusData, ratingData] = await Promise.all([
      externalHttpClient
        .fetchJson<CodeforcesStatus>(
          `https://codeforces.com/api/user.status?handle=${encodeURIComponent(username)}`,
          { timeoutMs: 12_000, retries: 1 }
        )
        .catch(() => null),
      externalHttpClient
        .fetchJson<CodeforcesRatingResponse>(
          `https://codeforces.com/api/user.rating?handle=${encodeURIComponent(username)}`,
          { timeoutMs: 10_000, retries: 1 }
        )
        .catch(() => null),
    ]);

    let solvedCount = 0;
    const activityData: { date: string; count: number }[] = [];
    let statsData = { difficulty: { Easy: 0, Medium: 0, Hard: 0 } };

    if (statusData?.status === 'OK' && Array.isArray(statusData.result)) {
      const solvedProblems = new Map<string, number | undefined>();
      const solvedDateCounts = new Map<string, number>();

      for (const submission of statusData.result) {
        if (submission.verdict !== 'OK') continue;

        const problemKey = `${submission.problem.contestId ?? 'x'}-${submission.problem.index ?? submission.problem.name}`;
        if (!solvedProblems.has(problemKey)) {
          solvedProblems.set(problemKey, submission.problem.rating);
        }

        if (submission.creationTimeSeconds) {
          const dateStr = new Date(submission.creationTimeSeconds * 1000).toISOString().split('T')[0];
          solvedDateCounts.set(dateStr, (solvedDateCounts.get(dateStr) || 0) + 1);
        }
      }

      solvedCount = solvedProblems.size;

      let easy = 0;
      let medium = 0;
      let hard = 0;
      for (const rating of solvedProblems.values()) {
        if (!rating || rating < 1300) easy++;
        else if (rating <= 1800) medium++;
        else hard++;
      }

      statsData = {
        difficulty: {
          Easy: easy,
          Medium: medium,
          Hard: hard,
        },
      };

      for (const [date, count] of solvedDateCounts.entries()) {
        activityData.push({ date, count });
      }
    }

    const ratingHistory: PlatformRatingEntry[] = [];
    if (ratingData?.status === 'OK' && Array.isArray(ratingData.result)) {
      for (const entry of ratingData.result.slice(-50)) {
        ratingHistory.push({
          contestName: entry.contestName,
          rating: entry.newRating,
          rank: entry.rank,
          recordedAt: new Date(entry.ratingUpdateTimeSeconds * 1000),
        });
      }
    }

    return {
      solvedCount,
      rating: user.rating || 0,
      maxRating: user.maxRating || user.rating || 0,
      contributions: 0,
      activityData,
      statsData,
      ratingHistory,
    };
  } catch (error: any) {
    if (error instanceof ExternalHttpError && (error.status === 400 || error.status === 404)) {
      throw new Error('Codeforces user not found');
    }
    if (error?.name === 'AbortError') {
      throw new Error('Codeforces API timed out. Please try again.');
    }
    throw error;
  }
};

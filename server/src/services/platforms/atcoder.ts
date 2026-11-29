import { externalHttpClient, ExternalHttpError } from '../../utils/httpClient.js';
import type { PlatformStats, PlatformRatingEntry } from '../../types/platform.js';

interface AtCoderRatingHistory {
  ContestName?: string;
  NewRating: number;
  Place?: number;
  EndTime?: string;
}

export const syncAtcoder = async (username: string): Promise<PlatformStats> => {
  try {
    const [acText, ratingHistoryRaw] = await Promise.all([
      externalHttpClient
        .fetchText(
          `https://kenkoooo.com/atcoder/atcoder-api/v3/user/ac_count?user=${encodeURIComponent(username)}`,
          { timeoutMs: 10_000, retries: 1 }
        )
        .catch(() => null),
      externalHttpClient
        .fetchJson<AtCoderRatingHistory[]>(
          `https://atcoder.jp/users/${encodeURIComponent(username)}/history/json`,
          { timeoutMs: 10_000, retries: 1 }
        )
        .catch((err) => {
          if (err instanceof ExternalHttpError && err.status === 404) {
            throw new Error('AtCoder user not found');
          }
          return [] as AtCoderRatingHistory[];
        }),
    ]);

    let rating = 0;
    let maxRating = 0;
    const ratingHistory: PlatformRatingEntry[] = [];

    if (Array.isArray(ratingHistoryRaw) && ratingHistoryRaw.length > 0) {
      rating = ratingHistoryRaw[ratingHistoryRaw.length - 1].NewRating || 0;
      maxRating = Math.max(...ratingHistoryRaw.map((h) => h.NewRating || 0));
      for (const h of ratingHistoryRaw.slice(-50)) {
        if (h.ContestName && h.EndTime) {
          ratingHistory.push({
            contestName: h.ContestName,
            rating: h.NewRating,
            rank: h.Place,
            recordedAt: new Date(h.EndTime),
          });
        }
      }
    }

    let solvedCount = 0;
    if (acText) {
      try {
        const data = JSON.parse(acText) as { problem_count?: number };
        if (typeof data?.problem_count === 'number') {
          solvedCount = data.problem_count;
        }
      } catch {
        // Ignore malformed JSON from kenkoooo
      }
    }

    return { solvedCount, rating, maxRating, ratingHistory };
  } catch (error: any) {
    if (error?.name === 'AbortError') {
      throw new Error('AtCoder API timed out. Please try again.');
    }
    if (error?.message?.includes('not found')) {
      throw error;
    }
    throw new Error('Failed to fetch data from AtCoder. Please try again.');
  }
};

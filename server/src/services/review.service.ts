import { questionRepository } from '../repositories/question.repository.js';
import { cache } from '../utils/cache.js';

export interface ReviewStats {
  dueToday: number;
  overdue: number;
  retentionRate: number;
  lapsesCount: number;
  upcoming7d: number;
}

export interface ReviewForecastDay {
  date: string;
  count: number;
  overdue: number;
}

export const getReviewQueue = async (userId: string) => {
  const cacheKey = `review_queue:${userId}`;
  const cached = await cache.get<Awaited<ReturnType<typeof questionRepository.findReviewQueue>>>(cacheKey);
  if (cached) return cached;

  const now = new Date();
  const queue = await questionRepository.findReviewQueue(userId, now);

  await cache.setWithTag(cacheKey, `user:${userId}:review`, queue, 300);
  return queue;
};

export const getReviewStats = async (userId: string): Promise<ReviewStats> => {
  const cacheKey = `review_stats:${userId}`;
  const cached = await cache.get<ReviewStats>(cacheKey);
  if (cached) return cached;

  const now = new Date();
  const endOfDay = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), 23, 59, 59, 999));
  const sevenDaysAhead = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);

  const [dueTodayCount, overdueCount, upcoming7dCount, metrics] = await Promise.all([
    questionRepository.countReviewQueue(userId, endOfDay),
    questionRepository.countReviewQueue(userId, now),
    typeof questionRepository.countReviewQueue === 'function'
      ? questionRepository.countReviewQueue(userId, sevenDaysAhead, now)
      : Promise.resolve(0),
    typeof questionRepository.getReviewStatsMetrics === 'function'
      ? questionRepository.getReviewStatsMetrics(userId)
      : Promise.resolve({ retentionRate: 100, lapsesCount: 0 }),
  ]);

  const stats: ReviewStats = {
    dueToday: dueTodayCount,
    overdue: overdueCount,
    retentionRate: metrics.retentionRate,
    lapsesCount: metrics.lapsesCount,
    upcoming7d: upcoming7dCount,
  };
  await cache.setWithTag(cacheKey, `user:${userId}:review`, stats, 300);

  return stats;
};

export const getReviewForecast = async (userId: string, days: number = 14): Promise<ReviewForecastDay[]> => {
  const safeDays = Math.min(60, Math.max(1, Number.isFinite(days) ? Math.floor(days) : 14));
  const cacheKey = `review_forecast:${userId}:${safeDays}`;
  const cached = await cache.get<ReviewForecastDay[]>(cacheKey);
  if (cached) return cached;

  const now = new Date();
  const todayStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), 0, 0, 0));
  const horizon = new Date(todayStart.getTime() + safeDays * 24 * 60 * 60 * 1000);

  const items = await questionRepository.getReviewForecastDates(userId, horizon);

  const dayMap = new Map<string, { count: number; overdue: number }>();
  for (let i = 0; i < safeDays; i++) {
    const d = new Date(todayStart.getTime() + i * 24 * 60 * 60 * 1000);
    dayMap.set(d.toISOString().slice(0, 10), { count: 0, overdue: 0 });
  }

  const todayKey = todayStart.toISOString().slice(0, 10);
  for (const item of items) {
    if (!item.nextReviewAt) continue;
    const key = item.nextReviewAt < todayStart ? todayKey : item.nextReviewAt.toISOString().slice(0, 10);
    const bucket = dayMap.get(key);
    if (bucket) {
      bucket.count += 1;
      if (item.nextReviewAt < now && key === todayKey) {
        bucket.overdue += 1;
      }
    }
  }

  const forecast = Array.from(dayMap.entries()).map(([date, val]) => ({
    date,
    count: val.count,
    overdue: val.overdue,
  }));

  await cache.setWithTag(cacheKey, `user:${userId}:review`, forecast, 300);
  return forecast;
};

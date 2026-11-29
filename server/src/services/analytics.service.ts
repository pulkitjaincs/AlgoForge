import { analyticsRepository } from '../repositories/analytics.repository.js';
import { cache } from '../utils/cache.js';

export interface AnalyticsSummary {
  totalQuestions: number;
  solvedQuestions: number;
  difficultyStats: { Easy: number; Medium: number; Hard: number; Basic: number };
  solvedByDifficulty: { Easy: number; Medium: number; Hard: number; Basic: number };
}

export interface HeatmapEntry {
  date: string;
  count: number;
}

export interface TopicMastery {
  topicId: string;
  title: string;
  total: number;
  solved: number;
  percentage: number;
}

export interface VelocityEntry {
  period: string;
  count: number;
}

export interface PatternDiagnostic {
  pattern: string;
  total: number;
  solved: number;
  accuracy: number;
  avgDurationSeconds: number | null;
  lapses: number;
  lastPracticedAt: string | null;
  weaknessScore: number;
}

export interface ReadinessReport {
  score: number;
  level: 'Needs Foundation' | 'Building Momentum' | 'Interview Ready' | 'Peak Form';
  targetRole: string | null;
  targetDate: string | null;
  daysRemaining: number | null;
  breakdown: {
    masteryScore: number;
    retentionScore: number;
    consistencyScore: number;
    coverageScore: number;
  };
  recommendations: string[];
}

const getIsoWeekPeriod = (date: Date): string => {
  const d = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
  const dayNum = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil(((d.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
  return `${d.getUTCFullYear()}-W${String(weekNo).padStart(2, '0')}`;
};

const formatPeriodKey = (date: Date, period: 'daily' | 'weekly' | 'monthly'): string => {
  if (period === 'daily') {
    return date.toISOString().slice(0, 10);
  }
  if (period === 'monthly') {
    return date.toISOString().slice(0, 7);
  }
  return getIsoWeekPeriod(date);
};

export const getSummary = async (
  userId: string,
  platforms: string[] = ['local']
): Promise<AnalyticsSummary> => {
  const sortedPlatforms = [...platforms].sort();
  const cacheKey = `analytics_summary:${userId}:${sortedPlatforms.join(',')}`;
  const cached = await cache.get<AnalyticsSummary>(cacheKey);
  if (cached) return cached;

  let totalQuestions = 0;
  let solvedQuestions = 0;
  const difficultyStats = { Easy: 0, Medium: 0, Hard: 0, Basic: 0 };
  const solvedByDifficulty = { Easy: 0, Medium: 0, Hard: 0, Basic: 0 };

  if (platforms.length === 0 || platforms.includes('local')) {
    const stats = await analyticsRepository.getSummaryStats(userId);
    for (const stat of stats) {
      totalQuestions += stat.total;
      solvedQuestions += stat.solved;
      const diff = stat.difficulty;
      if (diff in difficultyStats) {
        difficultyStats[diff as keyof typeof difficultyStats] += stat.total;
        solvedByDifficulty[diff as keyof typeof solvedByDifficulty] += stat.solved;
      }
    }
  }

  const integrations = await analyticsRepository.getPlatformIntegrations(userId);
  for (const integration of integrations) {
    if (platforms.includes(integration.platform)) {
      if (integration.platform !== 'github') {
        solvedQuestions += integration.solvedCount;
        totalQuestions += integration.solvedCount;
      }
      const intAny = integration as any;
      if (intAny.statsData && typeof intAny.statsData === 'object') {
        const stats: any = intAny.statsData;
        if (stats.difficulty) {
          const basic = stats.difficulty.Basic || 0;
          const easy = stats.difficulty.Easy || 0;
          const medium = stats.difficulty.Medium || 0;
          const hard = stats.difficulty.Hard || 0;

          solvedByDifficulty.Basic += basic;
          solvedByDifficulty.Easy += easy;
          solvedByDifficulty.Medium += medium;
          solvedByDifficulty.Hard += hard;

          difficultyStats.Basic += basic;
          difficultyStats.Easy += easy;
          difficultyStats.Medium += medium;
          difficultyStats.Hard += hard;
        }
      }
    }
  }

  const result = {
    totalQuestions: Math.max(totalQuestions, solvedQuestions),
    solvedQuestions,
    difficultyStats,
    solvedByDifficulty,
  };
  await cache.setWithTag(cacheKey, `user:${userId}:analytics`, result, 300);
  return result;
};

export const getHeatmap = async (userId: string, year?: number): Promise<HeatmapEntry[]> => {
  const validYear = year && Number.isInteger(year) && year >= 1970 && year <= 2100 ? year : undefined;
  const cacheKey = `analytics_heatmap:${userId}:${validYear || 'all'}`;
  const cached = await cache.get<HeatmapEntry[]>(cacheKey);
  if (cached) return cached;

  const rows = await analyticsRepository.getHeatmapData(userId, validYear);
  const result = rows.map((r: any) =>
    r.date ? { date: String(r.date), count: Number(r.count) } : { date: r.solvedAt.toISOString().split('T')[0], count: 1 }
  );

  await cache.setWithTag(cacheKey, `user:${userId}:analytics`, result, 300);
  return result;
};

export const getTopicMastery = async (userId: string): Promise<TopicMastery[]> => {
  const cacheKey = `analytics_topic_mastery:${userId}`;
  const cached = await cache.get<TopicMastery[]>(cacheKey);
  if (cached) return cached;

  const result = await analyticsRepository.getTopicMastery(userId);

  await cache.setWithTag(cacheKey, `user:${userId}:analytics`, result, 300);
  return result;
};

export const getWeakAreas = async (userId: string): Promise<TopicMastery[]> => {
  const cacheKey = `analytics_weak_areas:${userId}`;
  const cached = await cache.get<TopicMastery[]>(cacheKey);
  if (cached) return cached;

  const mastery = await getTopicMastery(userId);
  const result = [...mastery]
    .filter((t) => t.total > 0)
    .sort((a, b) => a.percentage - b.percentage)
    .slice(0, 5);

  await cache.setWithTag(cacheKey, `user:${userId}:analytics`, result, 300);
  return result;
};

export const getVelocity = async (
  userId: string,
  period: string = 'weekly',
  platforms: string[] = ['local']
): Promise<VelocityEntry[]> => {
  const normalizedPeriod: 'daily' | 'weekly' | 'monthly' =
    period === 'daily' || period === 'monthly' ? period : 'weekly';
  const sortedPlatforms = [...platforms].sort();
  const cacheKey = `analytics_velocity:${userId}:${normalizedPeriod}:${sortedPlatforms.join(',')}`;
  const cached = await cache.get<VelocityEntry[]>(cacheKey);
  if (cached) return cached;

  const today = new Date();
  const lookbackDays = normalizedPeriod === 'daily' ? 30 : normalizedPeriod === 'monthly' ? 365 : 56;
  const startDate = new Date(today.getTime() - lookbackDays * 24 * 60 * 60 * 1000);

  const velocityMap = new Map<string, number>();

  if (platforms.length === 0 || platforms.includes('local')) {
    const rows = await analyticsRepository.getVelocityData(userId, startDate, normalizedPeriod);
    for (const row of rows as any[]) {
      if (row.period && typeof row.count === 'number') {
        velocityMap.set(row.period, (velocityMap.get(row.period) || 0) + row.count);
      } else if (row.solvedAt instanceof Date) {
        const key = formatPeriodKey(row.solvedAt, normalizedPeriod);
        velocityMap.set(key, (velocityMap.get(key) || 0) + 1);
      }
    }
  }

  const integrations = await analyticsRepository.getPlatformIntegrations(userId);
  for (const integration of integrations) {
    if (platforms.includes(integration.platform)) {
      if (integration.activityData && Array.isArray(integration.activityData)) {
        for (const rawItem of integration.activityData) {
          const item = rawItem as any;
          if (!item || !item.date || typeof item.count !== 'number' || item.count <= 0) continue;
          const d = new Date(item.date);
          if (!Number.isNaN(d.getTime()) && d >= startDate) {
            const key = formatPeriodKey(d, normalizedPeriod);
            velocityMap.set(key, (velocityMap.get(key) || 0) + item.count);
          }
        }
      }
    }
  }

  const result = Array.from(velocityMap.entries())
    .map(([p, count]) => ({ period: p, count }))
    .sort((a, b) => a.period.localeCompare(b.period));

  await cache.setWithTag(cacheKey, `user:${userId}:analytics`, result, 300);
  return result;
};

export const getDiagnostics = async (userId: string): Promise<PatternDiagnostic[]> => {
  const cacheKey = `analytics_diagnostics:${userId}`;
  const cached = await cache.get<PatternDiagnostic[]>(cacheKey);
  if (cached) return cached;

  const questions = await analyticsRepository.getPatternDiagnosticsData(userId);
  const buckets = new Map<
    string,
    {
      total: number;
      solved: number;
      ratedCount: number;
      confidentCount: number;
      durations: number[];
      lapses: number;
      lastPracticedAt: Date | null;
    }
  >();

  for (const q of questions) {
    const patterns = new Set<string>(q.patternTags || []);
    for (const qt of q.tags || []) {
      if (qt.tag?.category === 'pattern' || qt.tag?.category === 'data_structure') {
        patterns.add(qt.tag.name);
      }
    }
    if (patterns.size === 0) {
      const topicTitle = q.topic?.title || q.subTopic?.topic?.title;
      if (topicTitle) patterns.add(topicTitle);
    }

    for (const pattern of patterns) {
      const b = buckets.get(pattern) || {
        total: 0,
        solved: 0,
        ratedCount: 0,
        confidentCount: 0,
        durations: [],
        lapses: 0,
        lastPracticedAt: null,
      };
      b.total += 1;
      if (q.isSolved) b.solved += 1;
      b.lapses += q.lapses || 0;
      if (q.lastAttemptedAt && (!b.lastPracticedAt || q.lastAttemptedAt > b.lastPracticedAt)) {
        b.lastPracticedAt = q.lastAttemptedAt;
      }

      for (const a of q.attempts || []) {
        if (a.confidence !== null && a.confidence !== undefined) {
          b.ratedCount += 1;
          if (a.confidence >= 3) b.confidentCount += 1;
        }
        if (a.durationSeconds && a.durationSeconds > 0) {
          b.durations.push(a.durationSeconds);
        }
      }
      buckets.set(pattern, b);
    }
  }

  const nowMs = Date.now();
  const diagnostics: PatternDiagnostic[] = Array.from(buckets.entries())
    .map(([pattern, b]) => {
      const completionRate = b.total > 0 ? b.solved / b.total : 0;
      const accuracy = b.ratedCount > 0 ? Math.round((b.confidentCount / b.ratedCount) * 100) : Math.round(completionRate * 100);
      const avgDurationSeconds =
        b.durations.length > 0
          ? Math.round(b.durations.reduce((sum, d) => sum + d, 0) / b.durations.length)
          : null;

      const daysSince = b.lastPracticedAt ? Math.max(0, (nowMs - b.lastPracticedAt.getTime()) / 86400000) : 30;
      const recencyPenalty = Math.min(25, Math.round(daysSince * 0.8));
      const masteryGap = Math.round((1 - completionRate) * 45);
      const accuracyGap = Math.round(((100 - accuracy) / 100) * 30);
      const lapsePenalty = Math.min(15, b.lapses * 3);
      const weaknessScore = Math.min(100, Math.max(0, masteryGap + accuracyGap + recencyPenalty + lapsePenalty));

      return {
        pattern,
        total: b.total,
        solved: b.solved,
        accuracy,
        avgDurationSeconds,
        lapses: b.lapses,
        lastPracticedAt: b.lastPracticedAt ? b.lastPracticedAt.toISOString() : null,
        weaknessScore,
      };
    })
    .sort((a, b) => b.weaknessScore - a.weaknessScore);

  await cache.setWithTag(cacheKey, `user:${userId}:analytics`, diagnostics, 300);
  return diagnostics;
};

export const getReadiness = async (userId: string): Promise<ReadinessReport> => {
  const cacheKey = `analytics_readiness:${userId}`;
  const cached = await cache.get<ReadinessReport>(cacheKey);
  if (cached) return cached;

  const [summary, diagnostics, userMeta] = await Promise.all([
    getSummary(userId, ['local']),
    getDiagnostics(userId),
    analyticsRepository.getUserStreakAndTarget(userId),
  ]);

  const diffWeights = { Basic: 1, Easy: 1, Medium: 2, Hard: 3 };
  const totalWeight =
    summary.difficultyStats.Basic * diffWeights.Basic +
    summary.difficultyStats.Easy * diffWeights.Easy +
    summary.difficultyStats.Medium * diffWeights.Medium +
    summary.difficultyStats.Hard * diffWeights.Hard;
  const solvedWeight =
    summary.solvedByDifficulty.Basic * diffWeights.Basic +
    summary.solvedByDifficulty.Easy * diffWeights.Easy +
    summary.solvedByDifficulty.Medium * diffWeights.Medium +
    summary.solvedByDifficulty.Hard * diffWeights.Hard;

  const masteryScore = totalWeight > 0 ? Math.round((solvedWeight / totalWeight) * 100) : 0;

  const avgAccuracy =
    diagnostics.length > 0
      ? Math.round(diagnostics.reduce((acc, d) => acc + d.accuracy, 0) / diagnostics.length)
      : 0;
  const retentionScore = avgAccuracy;

  const solveStreak = userMeta?.solveStreak ?? 0;
  const revisionStreak = userMeta?.revisionStreak ?? 0;
  const consistencyScore = Math.min(100, solveStreak * 8 + revisionStreak * 10);

  const coveredPatterns = diagnostics.filter((d) => d.solved > 0).length;
  const coverageScore =
    diagnostics.length > 0 ? Math.round((coveredPatterns / Math.max(diagnostics.length, 6)) * 100) : 0;

  const score = Math.min(
    100,
    Math.round(masteryScore * 0.4 + retentionScore * 0.25 + consistencyScore * 0.2 + Math.min(100, coverageScore) * 0.15)
  );

  let level: ReadinessReport['level'] = 'Needs Foundation';
  if (score >= 80) level = 'Peak Form';
  else if (score >= 60) level = 'Interview Ready';
  else if (score >= 35) level = 'Building Momentum';

  const daysRemaining = userMeta?.targetDate
    ? Math.max(0, Math.ceil((userMeta.targetDate.getTime() - Date.now()) / 86400000))
    : null;

  const recommendations: string[] = [];
  if (diagnostics[0] && diagnostics[0].weaknessScore >= 50) {
    recommendations.push(`Drill weak pattern: ${diagnostics[0].pattern} (${diagnostics[0].solved}/${diagnostics[0].total} solved).`);
  }
  if (revisionStreak < 3) {
    recommendations.push('Build a 3+ day revision streak to lock in SM-2 retention.');
  }
  if (summary.solvedByDifficulty.Medium + summary.solvedByDifficulty.Hard < 10) {
    recommendations.push('Increase Medium/Hard problem ratio to simulate interview bar.');
  }
  if (recommendations.length === 0) {
    recommendations.push('Maintain daily spaced repetition and timed mock sprints.');
  }

  const report: ReadinessReport = {
    score,
    level,
    targetRole: userMeta?.targetRole ?? null,
    targetDate: userMeta?.targetDate ? userMeta.targetDate.toISOString() : null,
    daysRemaining,
    breakdown: {
      masteryScore,
      retentionScore,
      consistencyScore,
      coverageScore: Math.min(100, coverageScore),
    },
    recommendations,
  };

  await cache.setWithTag(cacheKey, `user:${userId}:analytics`, report, 300);
  return report;
};

export const getStreaks = async (userId: string) => {
  const userMeta = await analyticsRepository.getUserStreakAndTarget(userId);
  return {
    solveStreak: userMeta?.solveStreak ?? 0,
    revisionStreak: userMeta?.revisionStreak ?? 0,
    maxRevisionStreak: userMeta?.maxRevisionStreak ?? 0,
    timezone: userMeta?.timezone ?? 'UTC',
  };
};

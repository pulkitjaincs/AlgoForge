import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
  getSummary,
  getVelocity,
  getDiagnostics,
  getReadiness,
  getStreaks,
} from '../../services/analytics.service.js';
import { analyticsRepository } from '../../repositories/analytics.repository.js';
import { cache } from '../../utils/cache.js';

vi.mock('../../repositories/analytics.repository.js', () => ({
  analyticsRepository: {
    getSummaryStats: vi.fn(),
    getPlatformIntegrations: vi.fn(),
    getVelocityData: vi.fn(),
    getTopicMastery: vi.fn(),
    getHeatmapData: vi.fn(),
    getPatternDiagnosticsData: vi.fn(),
    getUserStreakAndTarget: vi.fn(),
  },
}));

describe('Analytics Service', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    (cache.get as any).mockResolvedValue(null);
  });

  describe('getSummary', () => {
    it('should return zeroed stats if no questions exist', async () => {
      (analyticsRepository.getSummaryStats as any).mockResolvedValue([]);
      (analyticsRepository.getPlatformIntegrations as any).mockResolvedValue([]);
      const result = await getSummary('user-1');
      expect(result.totalQuestions).toBe(0);
      expect(result.solvedQuestions).toBe(0);
      expect(result.solvedByDifficulty).toEqual({ Easy: 0, Medium: 0, Hard: 0, Basic: 0 });
    });

    it('should aggregate difficulty stats including Basic and reconcile external totalQuestions', async () => {
      (analyticsRepository.getSummaryStats as any).mockResolvedValue([
        { difficulty: 'Basic', total: 4, solved: 3 },
        { difficulty: 'Easy', total: 10, solved: 8 },
        { difficulty: 'Medium', total: 15, solved: 5 },
        { difficulty: 'Hard', total: 5, solved: 1 },
      ]);
      (analyticsRepository.getPlatformIntegrations as any).mockResolvedValue([
        {
          platform: 'leetcode',
          solvedCount: 50,
          statsData: { difficulty: { Basic: 0, Easy: 20, Medium: 20, Hard: 10 } },
        },
      ]);

      const platforms = ['leetcode', 'local'];
      const result = await getSummary('user-1', platforms);

      // Non-mutating sort check
      expect(platforms).toEqual(['leetcode', 'local']);
      expect(result.totalQuestions).toBe(84);
      expect(result.solvedQuestions).toBe(67);
      expect(result.solvedByDifficulty.Basic).toBe(3);
      expect(result.solvedByDifficulty.Easy).toBe(28);
      expect(result.solvedByDifficulty.Medium).toBe(25);
      expect(result.solvedByDifficulty.Hard).toBe(11);
    });

    it('should return cached result if available', async () => {
      const cachedResult = {
        totalQuestions: 20,
        solvedQuestions: 10,
        difficultyStats: { Easy: 10, Medium: 5, Hard: 5, Basic: 0 },
        solvedByDifficulty: { Easy: 5, Medium: 3, Hard: 2, Basic: 0 },
      };
      (cache.get as any).mockResolvedValue(cachedResult);

      const result = await getSummary('user-1');
      expect(result).toEqual(cachedResult);
      expect(analyticsRepository.getSummaryStats).not.toHaveBeenCalled();
    });
  });

  describe('getVelocity', () => {
    it('computes true ISO week keys without mutating platforms array', async () => {
      (analyticsRepository.getVelocityData as any).mockResolvedValue([
        { period: '2026-W20', count: 4 },
      ]);
      (analyticsRepository.getPlatformIntegrations as any).mockResolvedValue([
        {
          platform: 'leetcode',
          activityData: [{ date: new Date().toISOString().slice(0, 10), count: 2 }],
        },
      ]);

      const platforms = ['leetcode', 'local'];
      const velocity = await getVelocity('user-1', 'weekly', platforms);

      expect(platforms).toEqual(['leetcode', 'local']);
      expect(velocity.some((v) => /^\d{4}-W\d{2}$/.test(v.period))).toBe(true);
    });
  });

  describe('getDiagnostics, getReadiness, and getStreaks', () => {
    it('computes pattern diagnostics sorted by weaknessScore descending', async () => {
      (analyticsRepository.getPatternDiagnosticsData as any).mockResolvedValue([
        {
          id: 'q1',
          isSolved: false,
          difficulty: 'Hard',
          patternTags: ['Dynamic Programming'],
          lapses: 3,
          lastAttemptedAt: new Date(Date.now() - 20 * 86400_000),
          tags: [],
          attempts: [{ confidence: 1, durationSeconds: 900 }],
        },
        {
          id: 'q2',
          isSolved: true,
          difficulty: 'Easy',
          patternTags: ['Two Pointers'],
          lapses: 0,
          lastAttemptedAt: new Date(),
          tags: [],
          attempts: [{ confidence: 5, durationSeconds: 180 }],
        },
      ]);

      const diagnostics = await getDiagnostics('user-1');
      expect(diagnostics).toHaveLength(2);
      expect(diagnostics[0].pattern).toBe('Dynamic Programming');
      expect(diagnostics[0].weaknessScore).toBeGreaterThan(diagnostics[1].weaknessScore);
    });

    it('computes readiness score and streaks', async () => {
      (analyticsRepository.getSummaryStats as any).mockResolvedValue([
        { difficulty: 'Medium', total: 10, solved: 7 },
      ]);
      (analyticsRepository.getPlatformIntegrations as any).mockResolvedValue([]);
      (analyticsRepository.getPatternDiagnosticsData as any).mockResolvedValue([
        {
          id: 'q1',
          isSolved: true,
          difficulty: 'Medium',
          patternTags: ['Sliding Window'],
          lapses: 0,
          lastAttemptedAt: new Date(),
          tags: [],
          attempts: [{ confidence: 4, durationSeconds: 300 }],
        },
      ]);
      (analyticsRepository.getUserStreakAndTarget as any).mockResolvedValue({
        solveStreak: 5,
        revisionStreak: 3,
        maxRevisionStreak: 6,
        timezone: 'Asia/Kolkata',
        targetRole: 'SDE-2',
        targetDate: new Date(Date.now() + 30 * 86400_000),
      });

      const readiness = await getReadiness('user-1');
      expect(readiness.score).toBeGreaterThan(0);
      expect(readiness.targetRole).toBe('SDE-2');

      const streaks = await getStreaks('user-1');
      expect(streaks).toEqual({
        solveStreak: 5,
        revisionStreak: 3,
        maxRevisionStreak: 6,
        timezone: 'Asia/Kolkata',
      });
    });
  });
});

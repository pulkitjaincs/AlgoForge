import { describe, it, expect, vi, beforeEach } from 'vitest';
import * as aiService from '../../services/ai.service.js';
import * as analyticsService from '../../services/analytics.service.js';
import * as reviewService from '../../services/review.service.js';
import * as practiceService from '../../services/practice.service.js';
import * as contestService from '../../services/contest.service.js';
import * as questionService from '../../services/question.service.js';
import { cache } from '../../utils/cache.js';
import { prisma } from '../../config/database.js';
import { env } from '../../config/env.js';

vi.mock('../../utils/cache.js', () => ({
  cache: {
    get: vi.fn(),
    set: vi.fn(),
    setWithTag: vi.fn(),
    invalidateTag: vi.fn(),
  },
}));

vi.mock('../../services/analytics.service.js', () => ({
  getWeakAreas: vi.fn(),
  getTopicMastery: vi.fn(),
}));

vi.mock('../../services/review.service.js', () => ({
  getReviewStats: vi.fn(),
}));

vi.mock('../../services/practice.service.js', () => ({
  getDailyPlan: vi.fn(),
}));

vi.mock('../../services/contest.service.js', () => ({
  getUpcomingContests: vi.fn(),
}));

vi.mock('../../services/question.service.js', () => ({
  getQuestionById: vi.fn(),
}));

describe('AI Service', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    (env as any).GEMINI_API_KEY = undefined;
    (env as any).GEMINI_MODEL = undefined;
  });

  describe('getAICoachPlan', () => {
    it('should generate intelligent heuristic coach plan and tag under user:u1:ai', async () => {
      (cache.get as any).mockResolvedValue(null);
      (analyticsService.getWeakAreas as any).mockResolvedValue([
        { topicId: 't1', title: 'Dynamic Programming', percentage: 25, total: 8, solved: 2 },
      ]);
      (analyticsService.getTopicMastery as any).mockResolvedValue([]);
      (reviewService.getReviewStats as any).mockResolvedValue({
        dueToday: 3,
        overdue: 1,
        retentionRate: 85,
        lapsesCount: 1,
        upcoming7d: 4,
      });
      (practiceService.getDailyPlan as any).mockResolvedValue({
        review: [],
        weak: [],
        random: [{ id: 'q1', title: 'Reverse Linked List', difficulty: 'Easy' }],
      });
      (contestService.getUpcomingContests as any).mockResolvedValue([]);

      const plan = await aiService.getAICoachPlan('u1');

      expect(plan).toBeDefined();
      expect(plan.headline).toContain('Dynamic Programming');
      expect(plan.recommendations.length).toBeGreaterThan(0);
      expect(cache.setWithTag).toHaveBeenCalledWith('ai_coach_plan:u1', 'user:u1:ai', expect.anything(), 86400);
    });

    it('should flag upcoming contests within 48h in study plan', async () => {
      (cache.get as any).mockResolvedValue(null);
      (analyticsService.getWeakAreas as any).mockResolvedValue([]);
      (analyticsService.getTopicMastery as any).mockResolvedValue([]);
      (reviewService.getReviewStats as any).mockResolvedValue({
        dueToday: 0,
        overdue: 0,
        retentionRate: 100,
        lapsesCount: 0,
        upcoming7d: 0,
      });
      (practiceService.getDailyPlan as any).mockResolvedValue({ review: [], weak: [], random: [] });

      const contestTime = new Date(Date.now() + 12 * 3600 * 1000).toISOString();
      (contestService.getUpcomingContests as any).mockResolvedValue([
        {
          id: 'cf-1',
          title: 'Codeforces Round 990 (Div. 2)',
          platform: 'codeforces',
          startTime: contestTime,
          durationSeconds: 7200,
          status: 'UPCOMING',
        },
      ]);

      const plan = await aiService.getAICoachPlan('u1');

      expect(plan.contestAlert).toBeDefined();
      expect(plan.contestAlert?.platform).toBe('codeforces');
      expect(plan.headline).toContain('Contest');
    });

    it('should throw 429 AppError when forceRefresh requested during active cooldown', async () => {
      (cache.get as any).mockImplementation(async (key: string) => {
        if (key === 'ai_coach_cooldown:u1') return true;
        return null;
      });

      await expect(aiService.getAICoachPlan('u1', true)).rejects.toThrow(
        'AI Coach plan can only be manually refreshed once per hour.'
      );
    });

    it('should set 1-hour cooldown key and 24-hour user:u1:ai cache when forceRefresh succeeds', async () => {
      (cache.get as any).mockImplementation(async (key: string) => {
        if (key === 'ai_coach_cooldown:u1') return false;
        return null;
      });
      (analyticsService.getWeakAreas as any).mockResolvedValue([]);
      (analyticsService.getTopicMastery as any).mockResolvedValue([]);
      (reviewService.getReviewStats as any).mockResolvedValue({
        dueToday: 0,
        overdue: 0,
        retentionRate: 100,
        lapsesCount: 0,
        upcoming7d: 0,
      });
      (practiceService.getDailyPlan as any).mockResolvedValue({ review: [], weak: [], random: [] });
      (contestService.getUpcomingContests as any).mockResolvedValue([]);

      await aiService.getAICoachPlan('u1', true);

      expect(cache.set).toHaveBeenCalledWith('ai_coach_cooldown:u1', true, 3600);
      expect(cache.setWithTag).toHaveBeenCalledWith('ai_coach_plan:u1', 'user:u1:ai', expect.anything(), 86400);
    });

    it('should return cached plan on normal request without setting cooldown', async () => {
      const mockCachedPlan = {
        headline: 'Cached Plan',
        analysis: 'Cached',
        targetMinutes: 60,
        recommendations: [],
        motivationalTip: 'Keep it up',
      };
      (cache.get as any).mockImplementation(async (key: string) => {
        if (key === 'ai_coach_plan:u1') return mockCachedPlan;
        return null;
      });

      const plan = await aiService.getAICoachPlan('u1', false);

      expect(plan).toEqual(mockCachedPlan);
      expect(cache.set).not.toHaveBeenCalled();
    });
  });

  describe('getSocraticHint & Code Leak Guardrails', () => {
    it('should provide Level 1 conceptual guidance without leaking solution and persist HintSession', async () => {
      (questionService.getQuestionById as any).mockResolvedValue({
        id: 'q1',
        title: 'Two Sum',
        difficulty: 'Easy',
        platform: 'leetcode',
      });
      (prisma.hintSession.create as any).mockResolvedValue({ id: 'hs-1' });

      const hint = await aiService.getSocraticHint('u1', 'q1', 1);

      expect(hint.hintLevel).toBe(1);
      expect(hint.levelName).toBe('conceptual');
      expect(hint.guidance).toBeDefined();
      expect(hint.guidance).not.toContain('class Solution');
      expect(hint.thoughtPrompt).toBeDefined();
      expect(hint.sessionId).toBe('hs-1');
    });

    it('should scrub leaked fenced code blocks in all fields from Gemini responses', async () => {
      (env as any).GEMINI_API_KEY = 'fake-key';
      (env as any).GEMINI_MODEL = 'gemini-3.6-flash';
      (questionService.getQuestionById as any).mockResolvedValue({
        id: 'q1',
        title: 'Two Sum',
        difficulty: 'Easy',
        platform: 'leetcode',
      });
      (prisma.hintSession.create as any).mockResolvedValue({ id: 'hs-2' });

      const fetchMock = vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({
          candidates: [
            {
              content: {
                parts: [
                  {
                    text: JSON.stringify({
                      hintLevel: 3,
                      levelName: 'counter_example',
                      guidance: '```python\ndef solve(): pass\n```',
                      counterExample: '```js\nconst f = () => 1\n```',
                      thoughtPrompt: 'def solve(x): return x',
                    }),
                  },
                ],
              },
            },
          ],
        }),
      });
      vi.stubGlobal('fetch', fetchMock);

      const hint = await aiService.getSocraticHint('u1', 'q1', 3);
      vi.unstubAllGlobals();

      expect(hint.guidance).not.toContain('```');
      expect(hint.counterExample).not.toContain('```');
      expect(hint.thoughtPrompt).not.toContain('def solve');
    });
  });

  describe('StudyPath', () => {
    it('generates and persists an active StudyPath', async () => {
      (analyticsService.getWeakAreas as any).mockResolvedValue([
        { topicId: 't1', title: 'Dynamic Programming', total: 10, solved: 2, percentage: 20 },
      ]);
      (analyticsService.getTopicMastery as any).mockResolvedValue([]);
      (prisma.$transaction as any).mockImplementation(async (cb: any) => cb(prisma));
      (prisma.studyPath.create as any).mockResolvedValue({
        id: 'sp-1',
        title: 'Backend Engineer Prep Roadmap (6w)',
        status: 'ACTIVE',
      });

      const path = await aiService.generateStudyPath('u1', {
        targetRole: 'Backend Engineer',
        weeklyHours: 10,
      });

      expect(prisma.studyPath.updateMany).toHaveBeenCalledWith({
        where: { userId: 'u1', status: 'ACTIVE' },
        data: { status: 'ARCHIVED' },
      });
      expect(path.id).toBe('sp-1');
    });
  });
});

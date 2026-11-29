import { describe, it, expect, vi, beforeEach } from 'vitest';
import * as reviewService from '../../services/review.service.js';
import { questionRepository } from '../../repositories/question.repository.js';
import { cache } from '../../utils/cache.js';

vi.mock('../../repositories/question.repository.js', () => ({
  questionRepository: {
    findReviewQueue: vi.fn(),
    countReviewQueue: vi.fn(),
    getReviewStatsMetrics: vi.fn(),
    getReviewForecastDates: vi.fn(),
  },
}));

describe('Review Service', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('getReviewStats', () => {
    it('returns cached review stats without querying repository on cache hit', async () => {
      const cachedStats: reviewService.ReviewStats = {
        dueToday: 5,
        overdue: 2,
        retentionRate: 90,
        lapsesCount: 1,
        upcoming7d: 4,
      };
      (cache.get as any).mockResolvedValue(cachedStats);

      const result = await reviewService.getReviewStats('user-123');

      expect(result).toEqual(cachedStats);
      expect(cache.get).toHaveBeenCalledWith('review_stats:user-123');
      expect(questionRepository.countReviewQueue).not.toHaveBeenCalled();
      expect(cache.setWithTag).not.toHaveBeenCalled();
    });

    it('queries repository, caches with tag, and returns expanded ReviewStats on cache miss', async () => {
      (cache.get as any).mockResolvedValue(null);
      (questionRepository.countReviewQueue as any)
        .mockResolvedValueOnce(7) // dueToday
        .mockResolvedValueOnce(3) // overdue
        .mockResolvedValueOnce(11); // upcoming7d
      (questionRepository.getReviewStatsMetrics as any).mockResolvedValue({
        retentionRate: 88,
        lapsesCount: 2,
      });

      const result = await reviewService.getReviewStats('user-123');

      expect(result).toEqual({
        dueToday: 7,
        overdue: 3,
        retentionRate: 88,
        lapsesCount: 2,
        upcoming7d: 11,
      });
      expect(cache.setWithTag).toHaveBeenCalledWith(
        'review_stats:user-123',
        'user:user-123:review',
        result,
        300
      );
    });
  });

  describe('getReviewForecast', () => {
    it('buckets upcoming and overdue reviews across requested days', async () => {
      (cache.get as any).mockResolvedValue(null);
      const now = new Date();
      const overdueDate = new Date(now.getTime() - 2 * 86400_000);
      const tomorrowDate = new Date(now.getTime() + 86400_000);

      (questionRepository.getReviewForecastDates as any).mockResolvedValue([
        { nextReviewAt: overdueDate },
        { nextReviewAt: tomorrowDate },
      ]);

      const forecast = await reviewService.getReviewForecast('user-123', 14);
      expect(forecast).toHaveLength(14);
      expect(forecast[0].count).toBe(1);
      expect(forecast[0].overdue).toBe(1);
      expect(forecast[1].count).toBe(1);
    });
  });

  describe('getReviewQueue', () => {
    it('returns cached queue on cache hit', async () => {
      const mockQueue = [
        { id: 'q1', title: 'Two Sum', difficulty: 'Easy' },
        { id: 'q2', title: 'LRU Cache', difficulty: 'Medium' },
      ];
      (cache.get as any).mockResolvedValue(mockQueue);

      const result = await reviewService.getReviewQueue('user-123');

      expect(result).toEqual(mockQueue);
      expect(cache.get).toHaveBeenCalledWith('review_queue:user-123');
      expect(questionRepository.findReviewQueue).not.toHaveBeenCalled();
    });

    it('queries repository and sets tag on cache miss', async () => {
      const mockQueue = [{ id: 'q1', title: 'Merge Intervals' }];
      (cache.get as any).mockResolvedValue(null);
      (questionRepository.findReviewQueue as any).mockResolvedValue(mockQueue);

      const result = await reviewService.getReviewQueue('user-123');

      expect(result).toEqual(mockQueue);
      expect(questionRepository.findReviewQueue).toHaveBeenCalledWith('user-123', expect.any(Date));
      expect(cache.setWithTag).toHaveBeenCalledWith(
        'review_queue:user-123',
        'user:user-123:review',
        mockQueue,
        300
      );
    });
  });
});

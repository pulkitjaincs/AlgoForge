import { describe, it, expect, vi, beforeEach } from 'vitest';
import * as questionService from '../../services/question.service.js';
import { questionRepository } from '../../repositories/question.repository.js';
import { cache } from '../../utils/cache.js';
import { AppError } from '../../utils/AppError.js';

vi.mock('../../repositories/question.repository.js', () => ({
  questionRepository: {
    findFirstWithRelations: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    updateIfUnmodified: vi.fn(),
    softDelete: vi.fn(),
    addAttemptTransaction: vi.fn(),
    reorder: vi.fn(),
    countByTopicOrSubTopic: vi.fn(),
    countOwnedActiveQuestions: vi.fn(),
    findAttemptsByQuestionId: vi.fn(),
  },
}));

vi.mock('../../repositories/topic.repository.js', () => ({
  topicRepository: {
    findFirstByIdAndUserId: vi.fn(),
  },
}));

describe('Question Service', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('assertQuestionOwnership', () => {
    it('should throw if question not found', async () => {
      (questionRepository.findFirstWithRelations as any).mockResolvedValue(null);
      await expect(questionService.toggleSolved('u1', 'q1')).rejects.toThrow(AppError);
    });

    it('should throw if parent topic is soft-deleted', async () => {
      (questionRepository.findFirstWithRelations as any).mockResolvedValue({
        id: 'q1',
        topic: { userId: 'u1', deletedAt: new Date() },
      });
      await expect(questionService.toggleSolved('u1', 'q1')).rejects.toThrow('Question not found');
    });

    it('should throw if user does not own question', async () => {
      (questionRepository.findFirstWithRelations as any).mockResolvedValue({
        id: 'q1',
        topic: { userId: 'u2', deletedAt: null },
      });
      await expect(questionService.toggleSolved('u1', 'q1')).rejects.toThrow('Unauthorized');
    });

    it('should return question if owned and invalidate topics, analytics, and review', async () => {
      const q = { id: 'q1', topic: { userId: 'u1', deletedAt: null }, isSolved: false };
      (questionRepository.findFirstWithRelations as any).mockResolvedValue(q);
      (questionRepository.update as any).mockResolvedValue({ ...q, isSolved: true });
      const res = await questionService.toggleSolved('u1', 'q1');
      expect(res.isSolved).toBe(true);
      expect(cache.invalidateTag).toHaveBeenCalledWith('user:u1:topics');
      expect(cache.invalidateTag).toHaveBeenCalledWith('user:u1:analytics');
      expect(cache.invalidateTag).toHaveBeenCalledWith('user:u1:review');
    });
  });

  describe('SM-2 Spaced Repetition & addAttempt', () => {
    it('computes SM-2 intervals accurately across ratings and hint penalties', () => {
      const now = new Date('2026-06-01T12:00:00Z');
      // First pass with confidence 4 -> 1 day
      const first = questionService.computeSm2Schedule(
        { easeFactor: 2.5, intervalDays: 0, repetitions: 0, lapses: 0 },
        4,
        0,
        now
      );
      expect(first.repetitions).toBe(1);
      expect(first.intervalDays).toBe(1);
      expect(first.lapses).toBe(0);

      // Second pass with confidence 4 -> 6 days
      const second = questionService.computeSm2Schedule(first, 4, 0, now);
      expect(second.repetitions).toBe(2);
      expect(second.intervalDays).toBe(6);

      // Third pass with confidence 5 -> round(6 * easeFactor)
      const third = questionService.computeSm2Schedule(second, 5, 0, now);
      expect(third.repetitions).toBe(3);
      expect(third.intervalDays).toBeGreaterThan(6);

      // Lapse with confidence 1 -> resets repetitions and increments lapses
      const lapse = questionService.computeSm2Schedule(third, 1, 0, now);
      expect(lapse.repetitions).toBe(0);
      expect(lapse.intervalDays).toBe(0);
      expect(lapse.lapses).toBe(1);
      expect(lapse.easeFactor).toBeLessThan(third.easeFactor);

      // Hint penalty lowers quality below 3 when confidence 3 with 1 hint
      const hinted = questionService.computeSm2Schedule(
        { easeFactor: 2.5, intervalDays: 6, repetitions: 2, lapses: 0 },
        3,
        1,
        now
      );
      expect(hinted.repetitions).toBe(0);
      expect(hinted.lapses).toBe(1);
    });

    it('should calculate spaced repetition and persist SM-2 attempt fields', async () => {
      (questionRepository.findFirstWithRelations as any).mockResolvedValue({
        id: 'q1',
        topic: { userId: 'u1', deletedAt: null },
        easeFactor: 2.5,
        intervalDays: 0,
        repetitions: 0,
        lapses: 0,
        attemptCount: 0,
      });
      (questionRepository.addAttemptTransaction as any).mockResolvedValue([{}, {}]);

      await questionService.addAttempt('u1', 'q1', {
        confidence: 5,
        durationSeconds: 420,
        hintsUsed: 0,
        mistakeType: 'EDGE_CASE',
        timeComplexity: 'O(N)',
        spaceComplexity: 'O(1)',
        isRevision: false,
      });

      const args = (questionRepository.addAttemptTransaction as any).mock.calls[0];
      const nextReviewAt = args[3];
      const details = args[4];
      expect(nextReviewAt).toBeInstanceOf(Date);
      expect(nextReviewAt.getTime()).toBeGreaterThan(Date.now());
      expect(details.durationSeconds).toBe(420);
      expect(details.mistakeType).toBe('EDGE_CASE');
      expect(details.intervalDays).toBe(3);
      expect(cache.invalidateTag).toHaveBeenCalledWith('user:u1:review');
    });
  });

  describe('reorderQuestions IDOR Protection', () => {
    it('rejects reorder when any questionId is not owned by the user', async () => {
      (questionRepository.countOwnedActiveQuestions as any).mockResolvedValue(1);

      await expect(questionService.reorderQuestions('u1', ['q-own', 'q-victim'])).rejects.toThrow(
        'Unauthorized or invalid question IDs for reordering'
      );
      expect(questionRepository.reorder).not.toHaveBeenCalled();
    });

    it('executes user-scoped reorder when all questionIds are owned', async () => {
      (questionRepository.countOwnedActiveQuestions as any).mockResolvedValue(2);

      await questionService.reorderQuestions('u1', ['q1', 'q2']);

      expect(questionRepository.countOwnedActiveQuestions).toHaveBeenCalledWith('u1', ['q1', 'q2']);
      expect(questionRepository.reorder).toHaveBeenCalledWith('u1', ['q1', 'q2']);
      expect(cache.invalidateTag).toHaveBeenCalledWith('user:u1:topics');
    });

    it('throws 409 Conflict when expectedUpdatedAt does not match current row timestamp', async () => {
      const q = { id: 'q1', topic: { userId: 'u1', deletedAt: null } };
      (questionRepository.findFirstWithRelations as any).mockResolvedValue(q);
      (questionRepository.updateIfUnmodified as any).mockResolvedValue(null);

      await expect(
        questionService.updateQuestion('u1', 'q1', {
          title: 'Updated Title',
          expectedUpdatedAt: '2026-01-01T00:00:00.000Z',
        })
      ).rejects.toThrow('Question was modified concurrently; refresh and retry');
    });
  });

  describe('updateQuestionNotes', () => {
    it('formats structured notes sections into Markdown', async () => {
      (questionRepository.findFirstWithRelations as any).mockResolvedValue({
        id: 'q1',
        topic: { userId: 'u1', deletedAt: null },
      });
      (questionRepository.update as any).mockResolvedValue({ id: 'q1' });

      await questionService.updateQuestionNotes('u1', 'q1', {
        approach: 'Use two pointers from both ends.',
        edgeCases: 'Empty array, duplicates',
        complexity: 'O(N) time, O(1) space',
      });

      expect(questionRepository.update).toHaveBeenCalledWith('q1', {
        notes: '## Approach\nUse two pointers from both ends.\n\n## Edge Cases\nEmpty array, duplicates\n\n## Complexity\nO(N) time, O(1) space',
      });
    });
  });
});

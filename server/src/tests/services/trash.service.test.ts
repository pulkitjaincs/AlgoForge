import { describe, it, expect, vi, beforeEach } from 'vitest';
import * as trashService from '../../services/trash.service.js';
import { trashRepository } from '../../repositories/trash.repository.js';
import { cache } from '../../utils/cache.js';
import { AppError } from '../../utils/AppError.js';

vi.mock('../../repositories/trash.repository.js', () => ({
  trashRepository: {
    getTrashItems: vi.fn(),
    findTopicInTrash: vi.fn(),
    findSubTopicInTrash: vi.fn(),
    findQuestionInTrash: vi.fn(),
    restoreTopic: vi.fn(),
    restoreSubTopic: vi.fn(),
    restoreQuestion: vi.fn(),
    deleteTopic: vi.fn(),
    deleteSubTopic: vi.fn(),
    deleteQuestion: vi.fn(),
    emptyTrash: vi.fn(),
    restoreAll: vi.fn(),
  },
}));

describe('Trash Service', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('restoreItem', () => {
    it('should throw if user does not own item', async () => {
      (trashRepository.findTopicInTrash as any).mockResolvedValue(null);
      await expect(trashService.restoreItem('u1', 't1', 'topic')).rejects.toThrow(AppError);
    });

    it('should restore item and invalidate topics, analytics, and review caches', async () => {
      (trashRepository.findTopicInTrash as any).mockResolvedValue({ id: 't1', userId: 'u1' });
      (trashRepository.restoreTopic as any).mockResolvedValue({ id: 't1', deletedAt: null });

      await trashService.restoreItem('u1', 't1', 'topic');

      expect(trashRepository.restoreTopic).toHaveBeenCalledWith('t1');
      expect(cache.invalidateTag).toHaveBeenCalledWith('user:u1:topics');
      expect(cache.invalidateTag).toHaveBeenCalledWith('user:u1:analytics');
      expect(cache.invalidateTag).toHaveBeenCalledWith('user:u1:review');
    });
  });

  describe('permanentlyDeleteItem', () => {
    it('throws 404 when topic is not in user trash', async () => {
      (trashRepository.findTopicInTrash as any).mockResolvedValue(null);
      await expect(trashService.permanentlyDeleteItem('u1', 't1', 'topic')).rejects.toThrow(AppError);
      expect(trashRepository.deleteTopic).not.toHaveBeenCalled();
    });

    it('permanently deletes topic and invalidates caches', async () => {
      (trashRepository.findTopicInTrash as any).mockResolvedValue({ id: 't1', userId: 'u1' });

      await trashService.permanentlyDeleteItem('u1', 't1', 'topic');

      expect(trashRepository.deleteTopic).toHaveBeenCalledWith('t1');
      expect(cache.invalidateTag).toHaveBeenCalledWith('user:u1:topics');
      expect(cache.invalidateTag).toHaveBeenCalledWith('user:u1:analytics');
      expect(cache.invalidateTag).toHaveBeenCalledWith('user:u1:review');
    });
  });

  describe('emptyTrash & restoreAll', () => {
    it('empties trash and invalidates caches', async () => {
      (trashRepository.emptyTrash as any).mockResolvedValue({ topics: 1, subTopics: 2, questions: 5 });

      const result = await trashService.emptyTrash('u1');

      expect(result).toEqual({ topics: 1, subTopics: 2, questions: 5 });
      expect(trashRepository.emptyTrash).toHaveBeenCalledWith('u1');
      expect(cache.invalidateTag).toHaveBeenCalledWith('user:u1:review');
    });

    it('restores all trash items and invalidates caches', async () => {
      (trashRepository.restoreAll as any).mockResolvedValue({ topics: 1, subTopics: 1, questions: 3 });

      const result = await trashService.restoreAll('u1');

      expect(result).toEqual({ topics: 1, subTopics: 1, questions: 3 });
      expect(trashRepository.restoreAll).toHaveBeenCalledWith('u1');
      expect(cache.invalidateTag).toHaveBeenCalledWith('user:u1:topics');
    });
  });
});

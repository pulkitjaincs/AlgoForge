import { describe, it, expect, vi, beforeEach } from 'vitest';
import * as sheetService from '../../services/sheet.service.js';
import { sheetRepository } from '../../repositories/sheet.repository.js';
import { enqueueJob } from '../../workers/queues.js';
import { prisma } from '../../config/database.js';
import { AppError } from '../../utils/AppError.js';

vi.mock('../../repositories/sheet.repository.js', () => ({
  sheetRepository: {
    create: vi.fn(),
    findById: vi.fn(),
    incrementCloneCount: vi.fn(),
    findPublicSheets: vi.fn(),
    delete: vi.fn(),
    findByAuthorId: vi.fn(),
  },
}));

vi.mock('../../workers/queues.js', () => ({
  mutationQueue: {},
  enqueueJob: vi.fn().mockResolvedValue({ jobId: 'job-clone-1', queued: true, deduplicated: false }),
}));

describe('Sheet Service', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('cloneSheet', () => {
    it('should throw if sheet is private and caller is not author', async () => {
      (sheetRepository.findById as any).mockResolvedValue({ id: 's1', authorId: 'author-1', isPublic: false });
      await expect(sheetService.cloneSheet('u1', 's1')).rejects.toThrow(AppError);
    });

    it('allows author to view and clone their own private sheet', async () => {
      (sheetRepository.findById as any).mockResolvedValue({ id: 's1', authorId: 'u1', isPublic: false });
      const res = await sheetService.cloneSheet('u1', 's1', [0]);
      expect((res as { jobId?: string }).jobId).toBe('job-clone-1');
    });

    it('enqueues clone job with selectedTopicIndexes and does NOT increment cloneCount pre-commit', async () => {
      (sheetRepository.findById as any).mockResolvedValue({ id: 's1', authorId: 'author-1', isPublic: true });

      const res = await sheetService.cloneSheet('u1', 's1', [0, 2]);

      expect(enqueueJob).toHaveBeenCalledWith(
        'mutation',
        'sheet-clone',
        { userId: 'u1', sheetId: 's1', selectedTopicIndexes: [0, 2] },
        { jobId: 'clone:u1:s1' }
      );
      expect(sheetRepository.incrementCloneCount).not.toHaveBeenCalled();
      expect((res as { jobId?: string }).jobId).toBe('job-clone-1');
    });
  });

  describe('executeCloneTransaction', () => {
    it('clones only selected topic indexes and increments cloneCount post-commit', async () => {
      (sheetRepository.findById as any).mockResolvedValue({
        id: 's1',
        title: 'Master Sheet',
        isPublic: true,
        topics: [
          { title: 'Arrays', subtopics: [{ title: 'Basics', questions: [{ title: 'Two Sum' }] }] },
          { title: 'Graphs', questions: [{ title: 'BFS' }] },
        ],
      });
      (prisma.topic.count as any).mockResolvedValue(0);
      (prisma.$transaction as any).mockImplementation(async (cb: any) => cb(prisma));
      (prisma.notification.create as any).mockResolvedValue({
        id: 'n1',
        title: 'Sheet Cloned Successfully',
        message: 'Done',
        type: 'success',
        link: '/app/sheet',
        createdAt: new Date(),
      });

      const result = await sheetService.executeCloneTransaction('u1', 's1', [1]);

      expect(result.topicsCreated).toBe(1);
      expect(result.questionsCreated).toBe(1);
      expect(sheetRepository.incrementCloneCount).toHaveBeenCalledWith('s1');
    });
  });

  describe('previewImport', () => {
    it('detects duplicate questions by normalized URL and title', async () => {
      (prisma.question.findMany as any).mockResolvedValue([
        {
          id: 'existing-1',
          title: 'Two Sum',
          problemUrl: 'https://leetcode.com/problems/two-sum/',
          platform: 'leetcode',
          difficulty: 'Easy',
        },
      ]);

      const preview = await sheetService.previewImport('u1', {
        conflictStrategy: 'skip',
        topics: [
          {
            title: 'Arrays',
            subtopics: [
              {
                title: 'Hash',
                questions: [
                  {
                    title: 'Two Sum (Duplicate)',
                    difficulty: 'Easy',
                    problemUrl: 'https://leetcode.com/problems/two-sum',
                    platform: 'leetcode',
                    companyTags: [],
                  },
                  {
                    title: '3Sum',
                    difficulty: 'Medium',
                    problemUrl: 'https://leetcode.com/problems/3sum/',
                    platform: 'leetcode',
                    companyTags: [],
                  },
                ],
              },
            ],
          },
        ],
      });

      expect(preview.totalIncoming).toBe(2);
      expect(preview.duplicateCount).toBe(1);
      expect(preview.newCount).toBe(1);
      expect(preview.conflicts[0].matchedBy).toBe('url');
    });
  });
});

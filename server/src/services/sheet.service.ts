import crypto from 'crypto';
import { Prisma } from '@prisma/client';
import { sheetRepository, PublicSheetsFilter } from '../repositories/sheet.repository.js';
import { topicRepository } from '../repositories/topic.repository.js';
import { PublishSheetInput, ImportPreviewInput } from '@algoforge/shared';
import { AppError } from '../utils/AppError.js';
import { enqueueJob, mutationQueue } from '../workers/queues.js';
import { prisma } from '../config/database.js';
import { cache } from '../utils/cache.js';
import { notificationService } from './notification.service.js';
import { logger } from '../utils/logger.js';
import { activeQuestionOwnerWhere } from './stats.service.js';

export const publishSheet = async (userId: string, data: PublishSheetInput) => {
  const topics = await topicRepository.findManyWithAllQuestions(userId);

  if (!topics || topics.length === 0) {
    throw new AppError('Cannot publish an empty sheet', 400);
  }

  if (topics.length > 100) {
    throw new AppError('Sheet exceeds maximum allowed topics (100)', 400);
  }

  let totalQuestions = 0;
  for (const topic of topics) {
    totalQuestions += topic.questions?.length || 0;
    if (topic.subTopics) {
      for (const sub of topic.subTopics) {
        totalQuestions += sub.questions?.length || 0;
      }
    }
  }

  if (totalQuestions === 0) {
    throw new AppError('Cannot publish a sheet with zero questions', 400);
  }

  if (totalQuestions > 1000) {
    throw new AppError('Sheet exceeds maximum allowed questions (1000)', 400);
  }

  const serialized = JSON.stringify(topics);
  if (Buffer.byteLength(serialized, 'utf8') > 2 * 1024 * 1024) {
    throw new AppError('Sheet data payload exceeds 2MB limit', 400);
  }

  const snapshot = JSON.parse(serialized);

  return sheetRepository.create({
    title: data.title,
    description: data.description,
    isPublic: data.isPublic ?? true,
    author: { connect: { id: userId } },
    topics: snapshot,
  });
};

export const getPublicSheets = async (
  page: number = 1,
  limit: number = 20,
  filters: PublicSheetsFilter = {}
) => {
  return sheetRepository.findPublicSheets(page, limit, filters);
};

export const getSheetById = async (id: string, userId?: string) => {
  const sheet = await sheetRepository.findById(id);
  if (!sheet) {
    throw new AppError('Sheet not found', 404);
  }
  if (!sheet.isPublic && sheet.authorId !== userId) {
    throw new AppError('Sheet is private', 403);
  }
  return sheet;
};

export const executeCloneTransaction = async (
  userId: string,
  sheetId: string,
  selectedTopicIndexes?: number[]
) => {
  const sheet = await getSheetById(sheetId, userId);
  const allTopics = (sheet.topics as any[]) || [];

  const topicsSnapshot =
    selectedTopicIndexes && selectedTopicIndexes.length > 0
      ? selectedTopicIndexes
          .filter((idx) => Number.isInteger(idx) && idx >= 0 && idx < allTopics.length)
          .map((idx) => allTopics[idx])
      : allTopics;

  if (topicsSnapshot.length === 0) {
    throw new AppError('No valid topics selected to clone', 400);
  }

  const currentTopicCount = await prisma.topic.count({ where: { userId, deletedAt: null } });
  let globalTopicOrder = currentTopicCount;

  const topicRows: Prisma.TopicCreateManyInput[] = [];
  const subTopicRows: Prisma.SubTopicCreateManyInput[] = [];
  const questionRows: Prisma.QuestionCreateManyInput[] = [];

  for (const topicData of topicsSnapshot) {
    const topicId = crypto.randomUUID();
    topicRows.push({
      id: topicId,
      title: topicData.title || 'Untitled Topic',
      description: topicData.description || '',
      order: globalTopicOrder++,
      status: 'Pending',
      userId,
    });

    const subtopicsList = topicData.subTopics || topicData.subtopics || [];
    if (Array.isArray(subtopicsList)) {
      subtopicsList.forEach((subTopicData: any, sIdx: number) => {
        const subTopicId = crypto.randomUUID();
        subTopicRows.push({
          id: subTopicId,
          title: subTopicData.title || 'Untitled Subtopic',
          order: subTopicData.order ?? sIdx,
          topicId,
        });

        if (Array.isArray(subTopicData.questions)) {
          subTopicData.questions.forEach((q: any, qIdx: number) => {
            questionRows.push({
              id: crypto.randomUUID(),
              title: q.title || 'Untitled Question',
              difficulty: q.difficulty || 'Medium',
              order: q.order ?? qIdx,
              problemUrl: q.problemUrl || '#',
              platform: q.platform || 'leetcode',
              resource: q.resource || '#',
              companyTags: Array.isArray(q.companyTags) ? q.companyTags : [],
              patternTags: Array.isArray(q.patternTags) ? q.patternTags : [],
              notes: q.notes || '',
              userId,
              topicId,
              subTopicId,
            });
          });
        }
      });
    }

    if (Array.isArray(topicData.questions)) {
      topicData.questions.forEach((q: any, qIdx: number) => {
        questionRows.push({
          id: crypto.randomUUID(),
          title: q.title || 'Untitled Question',
          difficulty: q.difficulty || 'Medium',
          order: q.order ?? qIdx,
          problemUrl: q.problemUrl || '#',
          platform: q.platform || 'leetcode',
          resource: q.resource || '#',
          companyTags: Array.isArray(q.companyTags) ? q.companyTags : [],
          patternTags: Array.isArray(q.patternTags) ? q.patternTags : [],
          notes: q.notes || '',
          userId,
          topicId,
          subTopicId: null,
        });
      });
    }
  }

  await prisma.$transaction(
    async (tx) => {
      if (topicRows.length > 0) {
        await tx.topic.createMany({ data: topicRows });
      }
      if (subTopicRows.length > 0) {
        await tx.subTopic.createMany({ data: subTopicRows });
      }
      if (questionRows.length > 0) {
        await tx.question.createMany({ data: questionRows });
      }
    },
    { timeout: 15000 }
  );

  // Increment clone count strictly post-commit
  await sheetRepository.incrementCloneCount(sheetId);
  await Promise.all([
    cache.invalidateTag(`user:${userId}:topics`),
    cache.invalidateTag(`user:${userId}:analytics`),
    cache.invalidateTag(`user:${userId}:review`),
  ]);

  await notificationService.createNotification(
    userId,
    'Sheet Cloned Successfully',
    `"${sheet.title}" has been cloned into your workspace.`,
    'success',
    '/app/sheet'
  );

  return {
    success: true,
    sheetId,
    title: sheet.title,
    topicsCreated: topicRows.length,
    questionsCreated: questionRows.length,
    message: `Sheet "${sheet.title}" cloned successfully into workspace`,
  };
};

export const cloneSheet = async (
  userId: string,
  sheetId: string,
  selectedTopicIndexes?: number[]
) => {
  const sheet = await getSheetById(sheetId, userId);

  if (!sheet.isPublic && sheet.authorId !== userId) {
    throw new AppError('Sheet is not public', 403);
  }

  if (mutationQueue) {
    try {
      const enqueued = await enqueueJob(
        'mutation',
        'sheet-clone',
        { userId, sheetId, selectedTopicIndexes },
        { jobId: `clone:${userId}:${sheetId}` }
      );
      if (enqueued.queued) {
        return {
          success: true,
          jobId: enqueued.jobId,
          deduplicated: enqueued.deduplicated,
          message: 'Cloning started in background',
        };
      }
    } catch (queueErr) {
      logger.warn({ queueErr }, 'Queue unavailable, falling back to synchronous clone');
    }
  }

  return await executeCloneTransaction(userId, sheetId, selectedTopicIndexes);
};

export const deleteSheet = async (userId: string, sheetId: string) => {
  const sheet = await getSheetById(sheetId, userId);
  if (sheet.authorId !== userId) {
    throw new AppError('Only the sheet author can delete this sheet', 403);
  }

  await sheetRepository.delete(sheetId);
  return { success: true, message: 'Sheet deleted successfully' };
};

export const getMySheets = async (userId: string) => {
  return await sheetRepository.findByAuthorId(userId);
};

const normalizeUrlForMatch = (url?: string): string => {
  if (!url || url === '#') return '';
  return url.trim().toLowerCase().replace(/\/+$/, '');
};

export const previewImport = async (userId: string, input: ImportPreviewInput) => {
  const existingQuestions = await prisma.question.findMany({
    where: activeQuestionOwnerWhere(userId),
    select: {
      id: true,
      title: true,
      problemUrl: true,
      platform: true,
      difficulty: true,
    },
  });

  const byUrl = new Map<string, (typeof existingQuestions)[number]>();
  const byTitle = new Map<string, (typeof existingQuestions)[number]>();

  for (const q of existingQuestions) {
    const normUrl = normalizeUrlForMatch(q.problemUrl);
    if (normUrl) byUrl.set(normUrl, q);
    byTitle.set(q.title.trim().toLowerCase(), q);
  }

  let totalIncoming = 0;
  let duplicateCount = 0;
  const conflicts: Array<{
    topicTitle: string;
    subtopicTitle?: string;
    incomingTitle: string;
    existingQuestionId: string;
    existingTitle: string;
    matchedBy: 'url' | 'title';
  }> = [];

  for (const topic of input.topics) {
    const checkQuestions = (questions: Array<{ title: string; problemUrl?: string }>, subtopicTitle?: string) => {
      for (const q of questions) {
        totalIncoming++;
        const normUrl = normalizeUrlForMatch(q.problemUrl);
        const normTitle = q.title.trim().toLowerCase();
        const urlMatch = normUrl ? byUrl.get(normUrl) : undefined;
        const titleMatch = !urlMatch ? byTitle.get(normTitle) : undefined;
        const matched = urlMatch || titleMatch;

        if (matched) {
          duplicateCount++;
          conflicts.push({
            topicTitle: topic.title,
            subtopicTitle,
            incomingTitle: q.title,
            existingQuestionId: matched.id,
            existingTitle: matched.title,
            matchedBy: urlMatch ? 'url' : 'title',
          });
        }
      }
    };

    if (topic.questions) checkQuestions(topic.questions);
    for (const sub of topic.subtopics || []) {
      checkQuestions(sub.questions || [], sub.title);
    }
  }

  return {
    totalIncoming,
    newCount: totalIncoming - duplicateCount,
    duplicateCount,
    conflictStrategy: input.conflictStrategy,
    conflicts: conflicts.slice(0, 100),
  };
};

import { AppError } from '../utils/AppError.js';
import { cache } from '../utils/cache.js';
import {
  CreateQuestionInput,
  UpdateQuestionInput,
  UpdateNotesInput,
  AddAttemptInput,
  StructuredNotes,
} from '@algoforge/shared';
import { questionRepository } from '../repositories/question.repository.js';
import { topicRepository } from '../repositories/topic.repository.js';
import { subTopicRepository } from '../repositories/subtopic.repository.js';

const assertQuestionOwnership = async (userId: string, questionId: string) => {
  const question = await questionRepository.findFirstWithRelations(questionId);
  if (!question) throw new AppError('Question not found', 404);

  if (
    (question.topic && question.topic.deletedAt != null) ||
    (question.subTopic && (question.subTopic.deletedAt != null || question.subTopic.topic.deletedAt != null))
  ) {
    throw new AppError('Question not found', 404);
  }

  const ownerId = question.userId || question.topic?.userId || question.subTopic?.topic.userId;
  if (ownerId !== userId) throw new AppError('Unauthorized', 403);

  return question;
};

export interface Sm2State {
  easeFactor: number;
  intervalDays: number;
  repetitions: number;
  lapses: number;
}

export interface Sm2Result extends Sm2State {
  nextReviewAt: Date;
}

/**
 * Compute next SM-2 spaced repetition state from a 1..5 confidence rating.
 */
export const computeSm2Schedule = (
  prev: Partial<Sm2State>,
  confidence: number = 3,
  hintsUsed: number = 0,
  now: Date = new Date()
): Sm2Result => {
  const prevEf = prev.easeFactor ?? 2.5;
  const prevReps = prev.repetitions ?? 0;
  const prevInterval = prev.intervalDays ?? 0;
  const prevLapses = prev.lapses ?? 0;

  // Map AlgoForge confidence 1..5 -> SM-2 quality 0..5, penalizing hint usage
  const baseQ = confidence <= 1 ? 0 : confidence === 2 ? 2 : confidence;
  const q = Math.max(0, Math.min(5, baseQ - Math.min(2, Math.max(0, hintsUsed))));

  let repetitions = prevReps;
  let intervalDays = prevInterval;
  let lapses = prevLapses;
  let easeFactor = prevEf;

  if (q < 3) {
    repetitions = 0;
    intervalDays = confidence <= 1 ? 0 : 1;
    lapses = prevLapses + 1;
    easeFactor = Math.max(1.3, Number((prevEf - 0.2).toFixed(4)));
  } else {
    if (prevReps === 0) {
      intervalDays = confidence === 5 ? 3 : 1;
    } else if (prevReps === 1) {
      intervalDays = 6;
    } else {
      intervalDays = Math.max(1, Math.round(prevInterval * prevEf));
    }
    repetitions = prevReps + 1;
    const rawEf = prevEf + (0.1 - (5 - q) * (0.08 + (5 - q) * 0.02));
    easeFactor = Math.max(1.3, Number(rawEf.toFixed(4)));
  }

  const nextReviewAt = new Date(now);
  if (intervalDays > 0) {
    nextReviewAt.setDate(nextReviewAt.getDate() + intervalDays);
  } else {
    // Re-queue soon (<1d) when rated "Again"
    nextReviewAt.setMinutes(nextReviewAt.getMinutes() + 10);
  }

  return {
    easeFactor,
    intervalDays,
    repetitions,
    lapses,
    nextReviewAt,
  };
};

const formatStructuredNotesMarkdown = (sections: StructuredNotes): string => {
  const parts: string[] = [];
  if (sections.approach?.trim()) {
    parts.push(`## Approach\n${sections.approach.trim()}`);
  }
  if (sections.edgeCases?.trim()) {
    parts.push(`## Edge Cases\n${sections.edgeCases.trim()}`);
  }
  if (sections.complexity?.trim()) {
    parts.push(`## Complexity\n${sections.complexity.trim()}`);
  }
  return parts.join('\n\n');
};

export const createQuestion = async (
  userId: string,
  topicId: string,
  subTopicId: string | null,
  data: CreateQuestionInput
) => {
  if (!topicId && !subTopicId) {
    throw new AppError('Question must belong to a topic or subtopic', 400);
  }

  const topic = await topicRepository.findFirstByIdAndUserId(topicId, userId);
  if (!topic) throw new AppError('Topic not found', 404);

  if (subTopicId) {
    const subTopic = await subTopicRepository.findFirstWithTopic(subTopicId);
    if (!subTopic || subTopic.topicId !== topicId) throw new AppError('Sub-topic not found', 404);
  }

  const count = await questionRepository.countByTopicOrSubTopic(topicId, subTopicId || undefined);

  const question = await questionRepository.create({
    ...data,
    userId,
    problemUrl: data.problemUrl ?? '#',
    resource: data.resource ?? '#',
    notes: data.notes ?? '',
    isStarred: data.isStarred ?? false,
    patternTags: data.patternTags ?? [],
    order: count,
    topicId: subTopicId ? null : topicId,
    subTopicId: subTopicId || null,
  });

  await cache.invalidateTag(`user:${userId}:topics`);
  await cache.invalidateTag(`user:${userId}:analytics`);
  return question;
};

export const updateQuestion = async (
  userId: string,
  questionId: string,
  data: Partial<UpdateQuestionInput> & { notes?: string }
) => {
  await assertQuestionOwnership(userId, questionId);
  const { expectedUpdatedAt, ...rest } = data;
  const sanitizedData: Record<string, unknown> = { ...rest };
  if (sanitizedData.problemUrl === null) sanitizedData.problemUrl = '#';
  if (sanitizedData.resource === null) sanitizedData.resource = '#';

  const updated = expectedUpdatedAt
    ? await questionRepository.updateIfUnmodified(
        questionId,
        new Date(expectedUpdatedAt),
        sanitizedData as any
      )
    : await questionRepository.update(questionId, sanitizedData as any);

  if (!updated) {
    throw new AppError('Question was modified concurrently; refresh and retry', 409);
  }

  await cache.invalidateTag(`user:${userId}:topics`);
  await cache.invalidateTag(`user:${userId}:analytics`);
  return updated;
};

export const updateQuestionNotes = async (
  userId: string,
  questionId: string,
  input: UpdateNotesInput
) => {
  await assertQuestionOwnership(userId, questionId);

  let markdownNotes = '';
  if (typeof input.notes === 'string') {
    markdownNotes = input.notes;
  } else {
    const sections: StructuredNotes =
      input.notes && typeof input.notes === 'object'
        ? input.notes
        : {
            approach: input.approach,
            edgeCases: input.edgeCases,
            complexity: input.complexity,
          };
    markdownNotes = formatStructuredNotesMarkdown(sections);
  }

  const updated = await questionRepository.update(questionId, { notes: markdownNotes });
  await cache.invalidateTag(`user:${userId}:topics`);
  return updated;
};

export const getQuestionById = async (userId: string, questionId: string) => {
  return assertQuestionOwnership(userId, questionId);
};

export const getQuestionAttempts = async (userId: string, questionId: string) => {
  await assertQuestionOwnership(userId, questionId);
  return questionRepository.findAttemptsByQuestionId(userId, questionId);
};

export const deleteQuestion = async (userId: string, questionId: string) => {
  await assertQuestionOwnership(userId, questionId);
  await questionRepository.softDelete(questionId);
  await cache.invalidateTag(`user:${userId}:topics`);
  await cache.invalidateTag(`user:${userId}:analytics`);
  await cache.invalidateTag(`user:${userId}:review`);
};

export const toggleSolved = async (userId: string, questionId: string) => {
  const question = await assertQuestionOwnership(userId, questionId);
  const willBeSolved = !question.isSolved;
  const updatePayload: { isSolved: boolean; nextReviewAt?: Date } = { isSolved: willBeSolved };
  if (willBeSolved && !question.nextReviewAt) {
    updatePayload.nextReviewAt = new Date();
  }
  const updated = await questionRepository.update(questionId, updatePayload);
  await cache.invalidateTag(`user:${userId}:topics`);
  await cache.invalidateTag(`user:${userId}:analytics`);
  await cache.invalidateTag(`user:${userId}:review`);
  return updated;
};

export const toggleStarred = async (userId: string, questionId: string) => {
  const question = await assertQuestionOwnership(userId, questionId);
  const updated = await questionRepository.update(questionId, { isStarred: !question.isStarred });
  await cache.invalidateTag(`user:${userId}:topics`);
  return updated;
};

export const addAttempt = async (userId: string, questionId: string, data: AddAttemptInput) => {
  const question = await assertQuestionOwnership(userId, questionId);

  const confidence = data.confidence ?? 3;
  const hintsUsed = data.hintsUsed ?? 0;
  const sm2 = computeSm2Schedule(
    {
      easeFactor: question.easeFactor ?? 2.5,
      intervalDays: question.intervalDays ?? 0,
      repetitions: question.repetitions ?? 0,
      lapses: question.lapses ?? 0,
    },
    confidence,
    hintsUsed
  );

  const [, updatedQuestion] = await questionRepository.addAttemptTransaction(
    userId,
    questionId,
    data.confidence,
    sm2.nextReviewAt,
    {
      durationSeconds: data.durationSeconds,
      hintsUsed,
      mistakeType: data.mistakeType ?? null,
      timeComplexity: data.timeComplexity ?? null,
      spaceComplexity: data.spaceComplexity ?? null,
      codeSnapshot: data.codeSnapshot ?? null,
      language: data.language ?? null,
      isRevision: data.isRevision ?? Boolean(question.attemptCount && question.attemptCount > 0),
      easeFactor: sm2.easeFactor,
      intervalDays: sm2.intervalDays,
      repetitions: sm2.repetitions,
      lapses: sm2.lapses,
      lastConfidence: data.confidence,
    }
  );

  await cache.invalidateTag(`user:${userId}:topics`);
  await cache.invalidateTag(`user:${userId}:analytics`);
  await cache.invalidateTag(`user:${userId}:review`);
  await cache.invalidateTag(`user:${userId}:profile`);
  return updatedQuestion;
};

export const reorderQuestions = async (userId: string, orderedIds: string[]) => {
  if (orderedIds.length === 0) return;
  const uniqueIds = [...new Set(orderedIds)];
  const ownedCount = await questionRepository.countOwnedActiveQuestions(userId, uniqueIds);
  if (ownedCount !== uniqueIds.length) {
    throw new AppError('Unauthorized or invalid question IDs for reordering', 403);
  }
  await questionRepository.reorder(userId, orderedIds);
  await cache.invalidateTag(`user:${userId}:topics`);
};

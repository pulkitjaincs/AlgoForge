import { AppError } from '../utils/AppError.js';
import { Prisma } from '@prisma/client';
import { cache } from '../utils/cache.js';
import { CreateTopicInput, UpdateTopicInput } from '@algoforge/shared';
import { topicRepository } from '../repositories/topic.repository.js';

const invalidateTopicCaches = async (userId: string, includeAnalyticsAndReview = false) => {
  await cache.invalidateTag(`user:${userId}:topics`);
  if (includeAnalyticsAndReview) {
    await cache.invalidateTag(`user:${userId}:analytics`);
    await cache.invalidateTag(`user:${userId}:review`);
  }
};

export interface TopicFilters {
  difficulty?: string;
  platform?: string;
  isSolved?: string;
  isStarred?: string;
  tag?: string;
  pattern?: string;
}

export const getAllTopics = async (userId: string, filters: TopicFilters = {}) => {
  const hasFilters = Object.keys(filters).length > 0;
  const cacheKey = `topics:${userId}`;

  if (!hasFilters) {
    const cached = await cache.get(cacheKey);
    if (cached) return cached;
  }

  const questionFilter: Prisma.QuestionWhereInput = { deletedAt: null };
  if (filters.difficulty) questionFilter.difficulty = filters.difficulty;
  if (filters.platform) questionFilter.platform = filters.platform;
  if (filters.isSolved !== undefined) questionFilter.isSolved = filters.isSolved === 'true';
  if (filters.isStarred !== undefined) questionFilter.isStarred = filters.isStarred === 'true';
  if (filters.pattern) {
    questionFilter.patternTags = { has: filters.pattern };
  }
  if (filters.tag) {
    questionFilter.OR = [
      { companyTags: { has: filters.tag } },
      { patternTags: { has: filters.tag } },
      { tags: { some: { tag: { name: filters.tag } } } },
    ];
  }

  const topics = await topicRepository.findManyWithFilters(userId, questionFilter);

  if (!hasFilters) {
    await cache.setWithTag(cacheKey, `user:${userId}:topics`, topics, 300);
  }
  return topics;
};

export const createTopic = async (userId: string, data: CreateTopicInput) => {
  const count = await topicRepository.countByUserId(userId);
  const topic = await topicRepository.create({
    ...data,
    order: count,
    userId,
  });
  await invalidateTopicCaches(userId, true);
  return topic;
};

export const updateTopic = async (topicId: string, userId: string, data: UpdateTopicInput) => {
  const topic = await topicRepository.findFirstByIdAndUserId(topicId, userId);
  if (!topic) throw new AppError('Topic not found', 404);

  const updated = await topicRepository.update(topicId, data);
  await invalidateTopicCaches(userId, true);
  return updated;
};

export const deleteTopic = async (topicId: string, userId: string) => {
  const topic = await topicRepository.findFirstByIdAndUserId(topicId, userId);
  if (!topic) throw new AppError('Topic not found', 404);

  await topicRepository.softDelete(topicId);
  await invalidateTopicCaches(userId, true);
};

export const reorderTopics = async (userId: string, orderedIds: string[]) => {
  await topicRepository.reorder(userId, orderedIds);
  await invalidateTopicCaches(userId, false);
};

export const resetProgress = async (userId: string) => {
  await topicRepository.resetProgress(userId);
  await invalidateTopicCaches(userId, true);
  return { message: 'All progress has been reset' };
};

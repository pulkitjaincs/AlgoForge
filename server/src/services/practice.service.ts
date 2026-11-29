import { getReviewQueue } from './review.service.js';
import { getWeakAreas } from './analytics.service.js';
import { questionRepository } from '../repositories/question.repository.js';

export const getDailyPlan = async (userId: string, pattern?: string) => {
  const trimmedPattern = pattern?.trim();

  if (trimmedPattern) {
    const reviewQueue = (await getReviewQueue(userId)) as Array<{
      id: string;
      patternTags?: string[];
      topic?: { title?: string } | null;
      subTopic?: { topic?: { title?: string } | null } | null;
      [key: string]: unknown;
    }>;

    const lowerPattern = trimmedPattern.toLowerCase();
    const patternReviews = reviewQueue
      .filter((q) => {
        const hasPattern = (q.patternTags || []).some((p) => p.toLowerCase() === lowerPattern);
        const topicMatch =
          q.topic?.title?.toLowerCase().includes(lowerPattern) ||
          q.subTopic?.topic?.title?.toLowerCase().includes(lowerPattern);
        return hasPattern || topicMatch;
      })
      .slice(0, 3);

    const existingIds = patternReviews.map((q) => q.id);
    const patternQuestions = await questionRepository.findQuestionsByPattern(
      userId,
      trimmedPattern,
      existingIds,
      4
    );

    const allExcluded = [...existingIds, ...patternQuestions.map((q) => q.id)];
    const randomUnsolved = await questionRepository.findRandomUnsolved(userId, allExcluded, 2);

    return {
      pattern: trimmedPattern,
      review: patternReviews,
      weak: patternQuestions,
      random: randomUnsolved,
    };
  }

  // 1. Get 2-3 from review queue
  const reviewQueue = (await getReviewQueue(userId)) as { id: string; [key: string]: unknown }[];
  const reviewQuestions = reviewQueue.slice(0, 3);

  // 2. Get 2-3 unsolved from weak areas
  const weakAreas = await getWeakAreas(userId);
  let weakAreaQuestions: Awaited<ReturnType<typeof questionRepository.findWeakQuestions>> = [];
  if (weakAreas.length > 0) {
    const weakTopicIds = weakAreas.map((w) => w.topicId);
    weakAreaQuestions = await questionRepository.findWeakQuestions(userId, weakTopicIds, 3);
  }

  // 3. Get 1-2 random unsolved
  const existingIds = [...reviewQuestions.map((q) => q.id as string), ...weakAreaQuestions.map((q) => q.id)];
  const randomUnsolved = await questionRepository.findRandomUnsolved(userId, existingIds, 2);

  return {
    review: reviewQuestions,
    weak: weakAreaQuestions,
    random: randomUnsolved,
  };
};

import { trashRepository } from '../repositories/trash.repository.js';
import { AppError } from '../utils/AppError.js';
import { cache } from '../utils/cache.js';

const invalidateUserCaches = async (userId: string) => {
  await Promise.all([
    cache.invalidateTag(`user:${userId}:topics`),
    cache.invalidateTag(`user:${userId}:analytics`),
    cache.invalidateTag(`user:${userId}:review`),
  ]);
};

export const getTrashItems = async (userId: string) => {
  return trashRepository.getTrashItems(userId);
};

export const restoreItem = async (userId: string, id: string, type: 'topic' | 'subtopic' | 'question') => {
  let updated;

  if (type === 'topic') {
    const topic = await trashRepository.findTopicInTrash(userId, id);
    if (!topic) throw new AppError('Topic not found in trash', 404);
    updated = await trashRepository.restoreTopic(id);
  } else if (type === 'subtopic') {
    const subTopic = await trashRepository.findSubTopicInTrash(userId, id);
    if (!subTopic) throw new AppError('Sub-topic not found in trash', 404);
    updated = await trashRepository.restoreSubTopic(id);
  } else {
    const question = await trashRepository.findQuestionInTrash(userId, id);
    if (!question) throw new AppError('Question not found in trash', 404);
    updated = await trashRepository.restoreQuestion(id);
  }

  await invalidateUserCaches(userId);
  return updated;
};

export const permanentlyDeleteItem = async (
  userId: string,
  id: string,
  type: 'topic' | 'subtopic' | 'question'
) => {
  if (type === 'topic') {
    const topic = await trashRepository.findTopicInTrash(userId, id);
    if (!topic) throw new AppError('Topic not found in trash', 404);
    await trashRepository.deleteTopic(id);
  } else if (type === 'subtopic') {
    const subTopic = await trashRepository.findSubTopicInTrash(userId, id);
    if (!subTopic) throw new AppError('Sub-topic not found in trash', 404);
    await trashRepository.deleteSubTopic(id);
  } else {
    const question = await trashRepository.findQuestionInTrash(userId, id);
    if (!question) throw new AppError('Question not found in trash', 404);
    await trashRepository.deleteQuestion(id);
  }

  await invalidateUserCaches(userId);
};

export const emptyTrash = async (userId: string) => {
  const counts = await trashRepository.emptyTrash(userId);
  await invalidateUserCaches(userId);
  return counts;
};

export const restoreAll = async (userId: string) => {
  const counts = await trashRepository.restoreAll(userId);
  await invalidateUserCaches(userId);
  return counts;
};

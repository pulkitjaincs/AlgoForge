import { prisma } from '../config/database.js';
import { Prisma } from '@prisma/client';

export const activeQuestionOwnerWhere = (userId: string): Prisma.QuestionWhereInput => ({
  deletedAt: null,
  AND: [
    {
      OR: [
        { userId },
        { topic: { userId, deletedAt: null } },
        { subTopic: { deletedAt: null, topic: { userId, deletedAt: null } } },
      ],
    },
    { OR: [{ topicId: null }, { topic: { deletedAt: null } }] },
    { OR: [{ subTopicId: null }, { subTopic: { deletedAt: null, topic: { deletedAt: null } } }] },
  ],
});

export const getGlobalProgressStats = async (userId: string) => {
  const baseWhere = activeQuestionOwnerWhere(userId);
  const [totalQuestions, solvedQuestions] = await Promise.all([
    prisma.question.count({ where: baseWhere }),
    prisma.question.count({
      where: {
        ...baseWhere,
        isSolved: true,
      },
    }),
  ]);

  return {
    total: totalQuestions,
    solved: solvedQuestions,
    progress: totalQuestions > 0 ? Math.round((solvedQuestions / totalQuestions) * 100) : 0,
  };
};

import { prisma } from '../config/database.js';

export class TrashRepository {
  async getTrashItems(userId: string) {
    const [topics, subTopics, questions] = await Promise.all([
      prisma.topic.findMany({
        where: { userId, deletedAt: { not: null } },
      }),
      prisma.subTopic.findMany({
        where: { topic: { userId }, deletedAt: { not: null } },
      }),
      prisma.question.findMany({
        where: {
          OR: [
            { userId },
            { topic: { userId } },
            { subTopic: { topic: { userId } } },
          ],
          deletedAt: { not: null },
        },
      }),
    ]);

    return { topics, subTopics, questions };
  }

  async findTopicInTrash(userId: string, id: string) {
    return prisma.topic.findFirst({ where: { id, userId, deletedAt: { not: null } } });
  }

  async findSubTopicInTrash(userId: string, id: string) {
    return prisma.subTopic.findFirst({ where: { id, topic: { userId }, deletedAt: { not: null } } });
  }

  async findQuestionInTrash(userId: string, id: string) {
    return prisma.question.findFirst({
      where: {
        id,
        OR: [
          { userId },
          { topic: { userId } },
          { subTopic: { topic: { userId } } },
        ],
        deletedAt: { not: null },
      },
    });
  }

  async restoreTopic(id: string) {
    return prisma.$transaction(async (tx) => {
      const topic = await tx.topic.update({ where: { id }, data: { deletedAt: null } });
      await tx.subTopic.updateMany({
        where: { topicId: id, deletedAt: { not: null } },
        data: { deletedAt: null },
      });
      await tx.question.updateMany({
        where: {
          OR: [{ topicId: id }, { subTopic: { topicId: id } }],
          deletedAt: { not: null },
        },
        data: { deletedAt: null },
      });
      return topic;
    });
  }

  async restoreSubTopic(id: string) {
    return prisma.$transaction(async (tx) => {
      const subTopic = await tx.subTopic.update({ where: { id }, data: { deletedAt: null } });
      await tx.topic.updateMany({
        where: { id: subTopic.topicId, deletedAt: { not: null } },
        data: { deletedAt: null },
      });
      await tx.question.updateMany({
        where: { subTopicId: id, deletedAt: { not: null } },
        data: { deletedAt: null },
      });
      return subTopic;
    });
  }

  async restoreQuestion(id: string) {
    return prisma.question.update({ where: { id }, data: { deletedAt: null } });
  }

  async deleteTopic(id: string) {
    return prisma.topic.delete({ where: { id } });
  }

  async deleteSubTopic(id: string) {
    return prisma.subTopic.delete({ where: { id } });
  }

  async deleteQuestion(id: string) {
    return prisma.question.delete({ where: { id } });
  }

  async emptyTrash(userId: string) {
    return prisma.$transaction(async (tx) => {
      const deletedQuestions = await tx.question.deleteMany({
        where: {
          deletedAt: { not: null },
          OR: [{ userId }, { topic: { userId } }, { subTopic: { topic: { userId } } }],
        },
      });
      const deletedSubTopics = await tx.subTopic.deleteMany({
        where: { deletedAt: { not: null }, topic: { userId } },
      });
      const deletedTopics = await tx.topic.deleteMany({
        where: { deletedAt: { not: null }, userId },
      });
      return {
        questions: deletedQuestions.count,
        subTopics: deletedSubTopics.count,
        topics: deletedTopics.count,
      };
    });
  }

  async restoreAll(userId: string) {
    return prisma.$transaction(async (tx) => {
      const topics = await tx.topic.updateMany({
        where: { userId, deletedAt: { not: null } },
        data: { deletedAt: null },
      });
      const subTopics = await tx.subTopic.updateMany({
        where: { topic: { userId }, deletedAt: { not: null } },
        data: { deletedAt: null },
      });
      const questions = await tx.question.updateMany({
        where: {
          deletedAt: { not: null },
          OR: [{ userId }, { topic: { userId } }, { subTopic: { topic: { userId } } }],
        },
        data: { deletedAt: null },
      });
      return {
        topics: topics.count,
        subTopics: subTopics.count,
        questions: questions.count,
      };
    });
  }
}

export const trashRepository = new TrashRepository();

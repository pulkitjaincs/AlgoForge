import { prisma } from '../config/database.js';
import { Prisma } from '@prisma/client';

export class TopicRepository {
  async countByUserId(userId: string): Promise<number> {
    return prisma.topic.count({ where: { userId, deletedAt: null } });
  }

  async create(data: Prisma.TopicUncheckedCreateInput) {
    return prisma.topic.create({ data });
  }

  async findFirstByIdAndUserId(id: string, userId: string) {
    return prisma.topic.findFirst({
      where: { id, userId, deletedAt: null },
    });
  }

  async update(id: string, data: Prisma.TopicUpdateInput) {
    return prisma.topic.update({
      where: { id },
      data,
    });
  }

  async softDelete(id: string) {
    const deletedAt = new Date();
    return prisma.$transaction(async (tx) => {
      const topic = await tx.topic.update({
        where: { id },
        data: { deletedAt },
      });
      await tx.subTopic.updateMany({
        where: { topicId: id, deletedAt: null },
        data: { deletedAt },
      });
      await tx.question.updateMany({
        where: {
          deletedAt: null,
          OR: [{ topicId: id }, { subTopic: { topicId: id } }],
        },
        data: { deletedAt },
      });
      return topic;
    });
  }

  async resetProgress(userId: string) {
    return prisma.$transaction(async (tx) => {
      await tx.question.updateMany({
        where: {
          deletedAt: null,
          OR: [
            { userId },
            { topic: { userId, deletedAt: null } },
            { subTopic: { deletedAt: null, topic: { userId, deletedAt: null } } },
          ],
        },
        data: {
          isSolved: false,
          attemptCount: 0,
          lastAttemptedAt: null,
          nextReviewAt: null,
          easeFactor: 2.5,
          intervalDays: 0,
          repetitions: 0,
          lapses: 0,
          lastConfidence: null,
        },
      });

      await tx.topic.updateMany({
        where: { userId, deletedAt: null },
        data: { status: 'Pending' },
      });
    });
  }

  async reorder(userId: string, orderedIds: string[], tx: { $executeRawUnsafe: typeof prisma.$executeRawUnsafe } = prisma) {
    if (orderedIds.length === 0) return;
    const params: any[] = [userId];
    const caseParts: string[] = [];
    const inParts: string[] = [];

    orderedIds.forEach((id, index) => {
      params.push(id);
      const idParam = `$${params.length}`;
      params.push(index);
      const indexParam = `$${params.length}`;

      caseParts.push(`WHEN ${idParam} THEN ${indexParam}::integer`);
      inParts.push(idParam);
    });

    const query = `
      UPDATE "Topic"
      SET "order" = CASE id
        ${caseParts.join(' ')}
      END
      WHERE id IN (${inParts.join(', ')}) AND "userId" = $1 AND "deletedAt" IS NULL;
    `;
    return tx.$executeRawUnsafe(query, ...params);
  }

  async findManyWithFilters(userId: string, questionFilter: any) {
    const questionSelect = {
      id: true,
      title: true,
      isSolved: true,
      difficulty: true,
      order: true,
      problemUrl: true,
      platform: true,
      resource: true,
      companyTags: true,
      patternTags: true,
      isStarred: true,
      notes: true,
      userId: true,
      topicId: true,
      subTopicId: true,
      attemptCount: true,
      lastAttemptedAt: true,
      nextReviewAt: true,
      easeFactor: true,
      intervalDays: true,
      repetitions: true,
      lapses: true,
      lastConfidence: true,
      timeComplexity: true,
      spaceComplexity: true,
    };

    return prisma.topic.findMany({
      where: { userId, deletedAt: null },
      orderBy: { order: 'asc' },
      select: {
        id: true,
        title: true,
        description: true,
        order: true,
        status: true,
        subTopics: {
          where: { deletedAt: null },
          orderBy: { order: 'asc' },
          select: {
            id: true,
            title: true,
            order: true,
            topicId: true,
            questions: {
              where: questionFilter,
              orderBy: { order: 'asc' },
              select: questionSelect,
            },
          },
        },
        questions: {
          where: { ...questionFilter, subTopicId: null },
          orderBy: { order: 'asc' },
          select: questionSelect,
        },
      },
    });
  }

  async findManyWithAllQuestions(userId: string) {
    return prisma.topic.findMany({
      where: { userId, deletedAt: null },
      orderBy: { order: 'asc' },
      include: {
        questions: { where: { deletedAt: null, subTopicId: null }, orderBy: { order: 'asc' } },
        subTopics: {
          where: { deletedAt: null },
          orderBy: { order: 'asc' },
          include: { questions: { where: { deletedAt: null }, orderBy: { order: 'asc' } } },
        },
      },
    });
  }
}

export const topicRepository = new TopicRepository();

import { prisma } from '../config/database.js';
import { Prisma } from '@prisma/client';
import { activeQuestionOwnerWhere } from '../services/stats.service.js';

export interface AttemptTransactionDetails {
  durationSeconds?: number;
  hintsUsed?: number;
  mistakeType?: string | null;
  timeComplexity?: string | null;
  spaceComplexity?: string | null;
  codeSnapshot?: string | null;
  language?: string | null;
  isRevision?: boolean;
  easeFactor: number;
  intervalDays: number;
  repetitions: number;
  lapses: number;
  lastConfidence?: number;
}

const formatDayInTimezone = (date: Date, timeZone: string): string => {
  try {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(date);
  } catch {
    return date.toISOString().slice(0, 10);
  }
};

export class QuestionRepository {
  async countByTopicOrSubTopic(topicId?: string, subTopicId?: string): Promise<number> {
    return prisma.question.count({
      where: subTopicId ? { subTopicId, deletedAt: null } : { topicId, deletedAt: null },
    });
  }

  async create(data: Prisma.QuestionUncheckedCreateInput) {
    return prisma.question.create({ data });
  }

  async findFirstWithRelations(id: string) {
    return prisma.question.findFirst({
      where: { id, deletedAt: null },
      include: { topic: true, subTopic: { include: { topic: true } } },
    });
  }

  async countOwnedActiveQuestions(userId: string, ids: string[]): Promise<number> {
    if (ids.length === 0) return 0;
    return prisma.question.count({
      where: {
        ...activeQuestionOwnerWhere(userId),
        id: { in: ids },
      },
    });
  }

  async update(id: string, data: Prisma.QuestionUpdateInput) {
    return prisma.question.update({
      where: { id },
      data,
    });
  }

  async updateIfUnmodified(
    id: string,
    expectedUpdatedAt: Date,
    data: Prisma.QuestionUpdateManyMutationInput
  ) {
    return prisma.$transaction(async (tx) => {
      const result = await tx.question.updateMany({
        where: { id, deletedAt: null, updatedAt: expectedUpdatedAt },
        data,
      });
      if (result.count === 0) return null;
      return tx.question.findUnique({ where: { id } });
    });
  }

  async softDelete(id: string) {
    return prisma.question.update({
      where: { id },
      data: { deletedAt: new Date() },
    });
  }

  async findAttemptsByQuestionId(userId: string, questionId: string) {
    return prisma.questionAttempt.findMany({
      where: { userId, questionId },
      orderBy: { solvedAt: 'desc' },
      take: 50,
    });
  }

  async addAttemptTransaction(
    userId: string,
    questionId: string,
    confidence: number | undefined,
    nextReviewAt: Date,
    details?: AttemptTransactionDetails
  ) {
    const now = new Date();

    return prisma.$transaction(async (tx) => {
      const user = await tx.user.findUnique({
        where: { id: userId },
        select: {
          timezone: true,
          solveStreak: true,
          revisionStreak: true,
          maxRevisionStreak: true,
        },
      });

      const tz = user?.timezone || 'UTC';
      const todayKey = formatDayInTimezone(now, tz);
      const yesterdayDate = new Date(now.getTime() - 24 * 60 * 60 * 1000);
      const yesterdayKey = formatDayInTimezone(yesterdayDate, tz);

      const lastAttempt = await tx.questionAttempt.findFirst({
        where: { userId },
        orderBy: { solvedAt: 'desc' },
        select: { solvedAt: true },
      });

      const isRevision = details?.isRevision ?? false;
      const lastRevisionAttempt = isRevision
        ? await tx.questionAttempt.findFirst({
            where: { userId, isRevision: true },
            orderBy: { solvedAt: 'desc' },
            select: { solvedAt: true },
          })
        : null;

      const attempt = await tx.questionAttempt.create({
        data: {
          userId,
          questionId,
          confidence,
          solvedAt: now,
          durationSeconds: details?.durationSeconds,
          hintsUsed: details?.hintsUsed ?? 0,
          mistakeType: details?.mistakeType ?? null,
          timeComplexity: details?.timeComplexity ?? null,
          spaceComplexity: details?.spaceComplexity ?? null,
          codeSnapshot: details?.codeSnapshot ?? null,
          language: details?.language ?? null,
          isRevision,
        },
      });

      const questionUpdate: Prisma.QuestionUpdateInput = {
        lastAttemptedAt: now,
        attemptCount: { increment: 1 },
        nextReviewAt,
        isSolved: true,
        ...(details
          ? {
              easeFactor: details.easeFactor,
              intervalDays: details.intervalDays,
              repetitions: details.repetitions,
              lapses: details.lapses,
              lastConfidence: details.lastConfidence ?? confidence ?? null,
              ...(details.timeComplexity ? { timeComplexity: details.timeComplexity } : {}),
              ...(details.spaceComplexity ? { spaceComplexity: details.spaceComplexity } : {}),
            }
          : {}),
      };

      const updatedQuestion = await tx.question.update({
        where: { id: questionId },
        data: questionUpdate,
      });

      if (user) {
        let nextSolveStreak = user.solveStreak;
        const lastAttemptKey = lastAttempt ? formatDayInTimezone(lastAttempt.solvedAt, tz) : null;
        if (lastAttemptKey !== todayKey) {
          nextSolveStreak = lastAttemptKey === yesterdayKey ? user.solveStreak + 1 : 1;
        }

        let nextRevisionStreak = user.revisionStreak;
        let nextMaxRevisionStreak = user.maxRevisionStreak;
        if (isRevision) {
          const lastRevKey = lastRevisionAttempt
            ? formatDayInTimezone(lastRevisionAttempt.solvedAt, tz)
            : null;
          if (lastRevKey !== todayKey) {
            nextRevisionStreak = lastRevKey === yesterdayKey ? user.revisionStreak + 1 : 1;
          }
          nextMaxRevisionStreak = Math.max(user.maxRevisionStreak, nextRevisionStreak);
        }

        if (
          nextSolveStreak !== user.solveStreak ||
          nextRevisionStreak !== user.revisionStreak ||
          nextMaxRevisionStreak !== user.maxRevisionStreak
        ) {
          await tx.user.update({
            where: { id: userId },
            data: {
              solveStreak: nextSolveStreak,
              revisionStreak: nextRevisionStreak,
              maxRevisionStreak: nextMaxRevisionStreak,
            },
          });
        }
      }

      return [attempt, updatedQuestion] as const;
    });
  }

  async findReviewQueue(userId: string, maxDate: Date, limit?: number, pattern?: string) {
    return prisma.question.findMany({
      where: {
        ...activeQuestionOwnerWhere(userId),
        nextReviewAt: { not: null, lte: maxDate },
        ...(pattern
          ? {
              OR: [
                { patternTags: { has: pattern } },
                { tags: { some: { tag: { name: pattern } } } },
                { topic: { title: { contains: pattern, mode: 'insensitive' } } },
                { subTopic: { topic: { title: { contains: pattern, mode: 'insensitive' } } } },
              ],
            }
          : {}),
      },
      orderBy: { nextReviewAt: 'asc' },
      include: { topic: true, subTopic: { include: { topic: true } } },
      ...(limit ? { take: limit } : {}),
    });
  }

  async countReviewQueue(userId: string, maxDate: Date, minDate?: Date) {
    return prisma.question.count({
      where: {
        ...activeQuestionOwnerWhere(userId),
        nextReviewAt: {
          not: null,
          lte: maxDate,
          ...(minDate ? { gt: minDate } : {}),
        },
      },
    });
  }

  async getReviewStatsMetrics(userId: string) {
    const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
    const [recentAttempts, lapsesAgg] = await Promise.all([
      prisma.questionAttempt.findMany({
        where: {
          userId,
          solvedAt: { gte: thirtyDaysAgo },
          confidence: { not: null },
        },
        select: { confidence: true },
      }),
      prisma.question.aggregate({
        where: activeQuestionOwnerWhere(userId),
        _sum: { lapses: true },
      }),
    ]);

    const totalRated = recentAttempts.length;
    const retained = recentAttempts.filter((a) => (a.confidence ?? 0) >= 3).length;
    const retentionRate = totalRated > 0 ? Math.round((retained / totalRated) * 100) : 100;
    const lapsesCount = lapsesAgg._sum.lapses ?? 0;

    return { retentionRate, lapsesCount };
  }

  async getReviewForecastDates(userId: string, maxDate: Date) {
    return prisma.question.findMany({
      where: {
        ...activeQuestionOwnerWhere(userId),
        nextReviewAt: { not: null, lte: maxDate },
      },
      select: { nextReviewAt: true },
    });
  }

  async findWeakQuestions(userId: string, weakTopicIds: string[], limit: number) {
    return prisma.question.findMany({
      where: {
        ...activeQuestionOwnerWhere(userId),
        isSolved: false,
        OR: [{ topicId: { in: weakTopicIds } }, { subTopic: { topicId: { in: weakTopicIds } } }],
      },
      take: limit,
      include: { topic: true, subTopic: { include: { topic: true } } },
    });
  }

  async findQuestionsByPattern(userId: string, pattern: string, excludeIds: string[], limit: number) {
    return prisma.question.findMany({
      where: {
        ...activeQuestionOwnerWhere(userId),
        isSolved: false,
        ...(excludeIds.length > 0 ? { id: { notIn: excludeIds } } : {}),
        OR: [
          { patternTags: { has: pattern } },
          { tags: { some: { tag: { name: pattern } } } },
          { topic: { title: { contains: pattern, mode: 'insensitive' } } },
          { subTopic: { topic: { title: { contains: pattern, mode: 'insensitive' } } } },
        ],
      },
      take: limit,
      include: { topic: true, subTopic: { include: { topic: true } } },
    });
  }

  async findRandomUnsolved(userId: string, excludeIds: string[], limit: number) {
    if (limit <= 0) return [];

    const params: unknown[] = [userId, limit];
    let excludeClause = '';
    if (excludeIds.length > 0) {
      const placeholders = excludeIds.map((id) => {
        params.push(id);
        return `$${params.length}`;
      });
      excludeClause = `AND q.id NOT IN (${placeholders.join(', ')})`;
    }

    const query = `
      SELECT q.id
      FROM "Question" q
      LEFT JOIN "Topic" t ON q."topicId" = t.id
      LEFT JOIN "SubTopic" st ON q."subTopicId" = st.id
      LEFT JOIN "Topic" st_t ON st."topicId" = st_t.id
      WHERE q."deletedAt" IS NULL
        AND q."isSolved" = false
        AND (q."userId" = $1 OR t."userId" = $1 OR st_t."userId" = $1)
        AND (t.id IS NULL OR t."deletedAt" IS NULL)
        AND (st.id IS NULL OR st."deletedAt" IS NULL)
        AND (st_t.id IS NULL OR st_t."deletedAt" IS NULL)
        ${excludeClause}
      ORDER BY RANDOM()
      LIMIT $2;
    `;

    const rows = await prisma.$queryRawUnsafe<{ id: string }[]>(query, ...params);
    if (!rows || rows.length === 0) return [];

    const selectedIds = rows.map((r) => r.id);
    return prisma.question.findMany({
      where: { id: { in: selectedIds } },
      include: { topic: true, subTopic: { include: { topic: true } } },
    });
  }

  async reorder(userId: string, orderedIds: string[]) {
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
      UPDATE "Question" q
      SET "order" = CASE q.id
        ${caseParts.join(' ')}
      END
      FROM "Question" q2
      LEFT JOIN "Topic" t ON q2."topicId" = t.id
      LEFT JOIN "SubTopic" st ON q2."subTopicId" = st.id
      LEFT JOIN "Topic" st_t ON st."topicId" = st_t.id
      WHERE q.id = q2.id
        AND q.id IN (${inParts.join(', ')})
        AND q."deletedAt" IS NULL
        AND (q2."userId" = $1 OR t."userId" = $1 OR st_t."userId" = $1)
        AND (t.id IS NULL OR t."deletedAt" IS NULL)
        AND (st.id IS NULL OR st."deletedAt" IS NULL)
        AND (st_t.id IS NULL OR st_t."deletedAt" IS NULL);
    `;
    return prisma.$executeRawUnsafe(query, ...params);
  }
}

export const questionRepository = new QuestionRepository();

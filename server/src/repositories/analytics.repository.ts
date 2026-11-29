import { prisma } from '../config/database.js';
import { activeQuestionOwnerWhere } from '../services/stats.service.js';

export const analyticsRepository = {
  async getSummaryStats(userId: string) {
    const rawResult = await prisma.$queryRaw<
      { difficulty: string; total: bigint; solved: bigint }[]
    >`
      SELECT 
        q.difficulty, 
        COUNT(*) as total, 
        SUM(CASE WHEN q."isSolved" THEN 1 ELSE 0 END) as solved
      FROM "Question" q
      LEFT JOIN "Topic" t ON q."topicId" = t.id
      LEFT JOIN "SubTopic" st ON q."subTopicId" = st.id
      LEFT JOIN "Topic" st_t ON st."topicId" = st_t.id
      WHERE (q."userId" = ${userId} OR t."userId" = ${userId} OR st_t."userId" = ${userId})
        AND q."deletedAt" IS NULL
        AND (t.id IS NULL OR t."deletedAt" IS NULL)
        AND (st.id IS NULL OR st."deletedAt" IS NULL)
        AND (st_t.id IS NULL OR st_t."deletedAt" IS NULL)
      GROUP BY q.difficulty;
    `;

    return rawResult.map((row) => ({
      difficulty: row.difficulty,
      total: Number(row.total),
      solved: Number(row.solved),
    }));
  },

  async getTopicMastery(userId: string) {
    const rawResult = await prisma.$queryRaw<
      { topic_id: string; title: string; total: bigint; solved: bigint }[]
    >`
      SELECT 
        COALESCE(t.id, st_t.id) as topic_id,
        COALESCE(t.title, st_t.title) as title,
        COUNT(q.id) as total,
        SUM(CASE WHEN q."isSolved" THEN 1 ELSE 0 END) as solved
      FROM "Question" q
      LEFT JOIN "Topic" t ON q."topicId" = t.id
      LEFT JOIN "SubTopic" st ON q."subTopicId" = st.id
      LEFT JOIN "Topic" st_t ON st."topicId" = st_t.id
      WHERE (q."userId" = ${userId} OR t."userId" = ${userId} OR st_t."userId" = ${userId})
        AND q."deletedAt" IS NULL
        AND (t.id IS NULL OR t."deletedAt" IS NULL)
        AND (st.id IS NULL OR st."deletedAt" IS NULL)
        AND (st_t.id IS NULL OR st_t."deletedAt" IS NULL)
      GROUP BY COALESCE(t.id, st_t.id), COALESCE(t.title, st_t.title)
    `;

    return rawResult
      .filter((row) => Boolean(row.topic_id))
      .map((row) => ({
        topicId: row.topic_id,
        title: row.title,
        total: Number(row.total),
        solved: Number(row.solved),
        percentage: Number(row.total) === 0 ? 0 : Math.round((Number(row.solved) / Number(row.total)) * 100),
      }));
  },

  async getHeatmapData(userId: string, year?: number): Promise<Array<{ date: string; count: number }>> {
    if (year && Number.isInteger(year)) {
      const start = new Date(Date.UTC(year, 0, 1, 0, 0, 0));
      const end = new Date(Date.UTC(year, 11, 31, 23, 59, 59, 999));
      const rows = await prisma.$queryRaw<{ date: string; count: number }[]>`
        SELECT
          TO_CHAR(DATE_TRUNC('day', "solvedAt" AT TIME ZONE 'UTC'), 'YYYY-MM-DD') as date,
          COUNT(*)::int as count
        FROM "QuestionAttempt"
        WHERE "userId" = ${userId}
          AND "solvedAt" >= ${start}
          AND "solvedAt" <= ${end}
        GROUP BY 1
        ORDER BY 1 ASC;
      `;
      return rows;
    }

    return prisma.$queryRaw<{ date: string; count: number }[]>`
      SELECT
        TO_CHAR(DATE_TRUNC('day', "solvedAt" AT TIME ZONE 'UTC'), 'YYYY-MM-DD') as date,
        COUNT(*)::int as count
      FROM "QuestionAttempt"
      WHERE "userId" = ${userId}
      GROUP BY 1
      ORDER BY 1 ASC;
    `;
  },

  async getVelocityData(
    userId: string,
    startDate: Date,
    period: 'daily' | 'weekly' | 'monthly' = 'weekly'
  ): Promise<Array<{ period: string; count: number }>> {
    if (period === 'daily') {
      return prisma.$queryRaw<{ period: string; count: number }[]>`
        SELECT
          TO_CHAR(DATE_TRUNC('day', "solvedAt" AT TIME ZONE 'UTC'), 'YYYY-MM-DD') as period,
          COUNT(*)::int as count
        FROM "QuestionAttempt"
        WHERE "userId" = ${userId}
          AND "solvedAt" >= ${startDate}
        GROUP BY 1
        ORDER BY 1 ASC;
      `;
    }

    if (period === 'monthly') {
      return prisma.$queryRaw<{ period: string; count: number }[]>`
        SELECT
          TO_CHAR(DATE_TRUNC('month', "solvedAt" AT TIME ZONE 'UTC'), 'YYYY-MM') as period,
          COUNT(*)::int as count
        FROM "QuestionAttempt"
        WHERE "userId" = ${userId}
          AND "solvedAt" >= ${startDate}
        GROUP BY 1
        ORDER BY 1 ASC;
      `;
    }

    return prisma.$queryRaw<{ period: string; count: number }[]>`
      SELECT
        TO_CHAR(DATE_TRUNC('week', "solvedAt" AT TIME ZONE 'UTC'), 'IYYY-"W"IW') as period,
        COUNT(*)::int as count
      FROM "QuestionAttempt"
      WHERE "userId" = ${userId}
        AND "solvedAt" >= ${startDate}
      GROUP BY 1
      ORDER BY 1 ASC;
    `;
  },

  async getPlatformIntegrations(userId: string) {
    return prisma.platformIntegration.findMany({
      where: { userId },
      select: {
        id: true,
        userId: true,
        platform: true,
        username: true,
        solvedCount: true,
        rating: true,
        maxRating: true,
        tier: true,
        contributions: true,
        lastSyncedAt: true,
        activityData: true,
        statsData: true,
      },
    });
  },

  async getPatternDiagnosticsData(userId: string) {
    return prisma.question.findMany({
      where: activeQuestionOwnerWhere(userId),
      select: {
        id: true,
        isSolved: true,
        difficulty: true,
        patternTags: true,
        attemptCount: true,
        lapses: true,
        lastConfidence: true,
        lastAttemptedAt: true,
        topic: { select: { title: true } },
        subTopic: { select: { title: true, topic: { select: { title: true } } } },
        tags: { include: { tag: true } },
        attempts: {
          orderBy: { solvedAt: 'desc' },
          take: 5,
          select: {
            confidence: true,
            durationSeconds: true,
            mistakeType: true,
            solvedAt: true,
          },
        },
      },
    });
  },

  async getUserStreakAndTarget(userId: string) {
    return prisma.user.findUnique({
      where: { id: userId },
      select: {
        solveStreak: true,
        revisionStreak: true,
        maxRevisionStreak: true,
        timezone: true,
        targetRole: true,
        targetDate: true,
      },
    });
  },
};

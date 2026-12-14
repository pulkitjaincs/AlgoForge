import 'dotenv/config';
import crypto from 'crypto';
import { prisma, pool } from '../config/database.js';
import { redis } from '../config/redis.js';
import { analyticsRepository } from '../repositories/analytics.repository.js';
import { cache } from '../utils/cache.js';

const percentile = (sorted: number[], p: number): number => {
  if (sorted.length === 0) return 0;
  const idx = Math.min(sorted.length - 1, Math.floor((p / 100) * sorted.length));
  return Number(sorted[idx].toFixed(2));
};

const measureMs = async (iterations: number, fn: () => Promise<unknown>) => {
  const samples: number[] = [];
  for (let i = 0; i < iterations; i++) {
    const start = performance.now();
    await fn();
    samples.push(performance.now() - start);
  }
  samples.sort((a, b) => a - b);
  return {
    p50: percentile(samples, 50),
    p95: percentile(samples, 95),
    min: Number(samples[0].toFixed(2)),
    max: Number(samples[samples.length - 1].toFixed(2)),
  };
};

async function runBenchmark() {
  const userId = crypto.randomUUID();
  const topicId = crypto.randomUUID();

  console.log('AlgoForge Local Backend Benchmark (PostgreSQL + Redis)');
  console.log('======================================================');

  try {
    await prisma.user.create({
      data: {
        id: userId,
        name: 'Benchmark User',
        email: `bench_${Date.now()}@example.com`,
        password: 'benchmark-password-hash',
      },
    });

    await prisma.topic.create({
      data: { id: topicId, userId, title: 'Benchmark Topic', order: 0 },
    });

    const difficulties = ['Easy', 'Medium', 'Hard'] as const;
    const now = Date.now();
    const questionRows = Array.from({ length: 2000 }, (_, i) => ({
      id: crypto.randomUUID(),
      userId,
      topicId,
      title: `Benchmark Problem ${i + 1}`,
      difficulty: difficulties[i % 3],
      isSolved: i % 2 === 0,
      order: i,
      nextReviewAt: new Date(now + ((i % 14) - 7) * 86_400_000),
    }));

    await prisma.question.createMany({ data: questionRows });

    const attemptRows = Array.from({ length: 10000 }, (_, i) => ({
      userId,
      questionId: questionRows[i % questionRows.length].id,
      confidence: (i % 5) + 1,
      solvedAt: new Date(now - (i % 180) * 86_400_000),
      isRevision: i % 3 === 0,
    }));

    await prisma.questionAttempt.createMany({ data: attemptRows });
    await prisma.$executeRawUnsafe('ANALYZE "Question"; ANALYZE "QuestionAttempt";');

    console.log('Seeded 2,000 Questions and 10,000 QuestionAttempts.');

    const explainPlan = await prisma.$queryRawUnsafe<{ 'QUERY PLAN': string }[]>(
      `EXPLAIN (ANALYZE, BUFFERS)
       SELECT id, title, "nextReviewAt"
       FROM "Question"
       WHERE "userId" = $1 AND "deletedAt" IS NULL AND "nextReviewAt" <= NOW()
       ORDER BY "nextReviewAt" ASC
       LIMIT 20`,
      userId
    );

    console.log('\n--- EXPLAIN (ANALYZE, BUFFERS): Due Review Queue ---');
    for (const row of explainPlan) {
      console.log(row['QUERY PLAN']);
    }

    const dbSummaryStats = await measureMs(50, () => analyticsRepository.getSummaryStats(userId));
    console.log('\n--- PostgreSQL Cold Analytics Summary (50 runs) ---');
    console.log(dbSummaryStats);

    if (redis && redis.status === 'ready') {
      const cacheKey = `bench:summary:${userId}`;
      const summary = await analyticsRepository.getSummaryStats(userId);
      await cache.set(cacheKey, summary, 300);

      const redisStats = await measureMs(50, () => cache.get(cacheKey));
      console.log('\n--- Redis Cache Hit Latency (50 runs) ---');
      console.log(redisStats);
      await cache.invalidate(cacheKey);
    } else {
      console.log('\nRedis unavailable; skipped Redis cache benchmark.');
    }
  } finally {
    await prisma.user.deleteMany({ where: { id: userId } }).catch(() => {});
    await prisma.$disconnect();
    await pool.end();
    if (redis) await redis.quit().catch(() => {});
  }
}

void runBenchmark();

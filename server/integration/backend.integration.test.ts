import crypto from 'crypto';
import { describe, it, expect, beforeAll, afterAll } from 'vitest';

const hasRealInfra = Boolean(process.env.DATABASE_URL && process.env.REDIS_URL);

describe.skipIf(!hasRealInfra)('Real PostgreSQL + Redis Integration Suite', () => {
  const createdUserIds: string[] = [];

  let prisma: typeof import('../src/config/database.js').prisma;
  let pool: typeof import('../src/config/database.js').pool;
  let redis: typeof import('../src/config/redis.js').redis;
  let tokenRepository: typeof import('../src/repositories/token.repository.js').tokenRepository;
  let questionRepository: typeof import('../src/repositories/question.repository.js').questionRepository;
  let questionService: typeof import('../src/services/question.service.js');
  let cache: typeof import('../src/utils/cache.js').cache;

  const createTestUser = async (tag: string) => {
    const id = crypto.randomUUID();
    const user = await prisma.user.create({
      data: {
        id,
        name: `Integration ${tag}`,
        email: `int_${tag}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}@example.com`,
        password: 'hashed_password_placeholder',
      },
    });
    createdUserIds.push(user.id);
    return user;
  };

  beforeAll(async () => {
    const dbMod = await import('../src/config/database.js');
    const redisMod = await import('../src/config/redis.js');
    const tokenMod = await import('../src/repositories/token.repository.js');
    const qRepoMod = await import('../src/repositories/question.repository.js');
    const qSvcMod = await import('../src/services/question.service.js');
    const cacheMod = await import('../src/utils/cache.js');

    prisma = dbMod.prisma;
    pool = dbMod.pool;
    redis = redisMod.redis;
    tokenRepository = tokenMod.tokenRepository;
    questionRepository = qRepoMod.questionRepository;
    questionService = qSvcMod;
    cache = cacheMod.cache;

    await prisma.$connect();
    if (redis) {
      await redis.ping();
    }
  });

  afterAll(async () => {
    if (createdUserIds.length > 0 && prisma) {
      await prisma.user.deleteMany({ where: { id: { in: createdUserIds } } });
    }
    if (prisma) await prisma.$disconnect();
    if (pool) await pool.end();
    if (redis) await redis.quit();
  });

  it('rejects concurrent refresh-token replay inside $transaction while allowing one winner', async () => {
    const user = await createTestUser('token_race');
    const family = crypto.randomUUID();
    const initialHash = crypto.createHash('sha256').update(`tok_${Date.now()}`).digest('hex');

    await tokenRepository.createRefreshToken(user.id, initialHash, 7, family);

    const nextHashA = crypto.createHash('sha256').update(`nextA_${Date.now()}`).digest('hex');
    const nextHashB = crypto.createHash('sha256').update(`nextB_${Date.now()}`).digest('hex');

    const results = await Promise.allSettled([
      tokenRepository.rotateToken(initialHash, user.id, nextHashA, 7, family),
      tokenRepository.rotateToken(initialHash, user.id, nextHashB, 7, family),
    ]);

    const fulfilled = results.filter((r) => r.status === 'fulfilled');
    const rejected = results.filter((r) => r.status === 'rejected');

    expect(fulfilled).toHaveLength(1);
    expect(rejected).toHaveLength(1);
    expect((rejected[0] as PromiseRejectedResult).reason.message).toContain(
      'Refresh token already rotated or revoked'
    );
  });

  it('enforces optimistic concurrency control (409) and atomic CASE-WHEN reordering with IDOR guard', async () => {
    const owner = await createTestUser('owner');
    const stranger = await createTestUser('stranger');

    const topic = await prisma.topic.create({
      data: { userId: owner.id, title: 'Graphs', order: 0 },
    });

    const q1 = await prisma.question.create({
      data: { userId: owner.id, topicId: topic.id, title: 'BFS', order: 0 },
    });
    const q2 = await prisma.question.create({
      data: { userId: owner.id, topicId: topic.id, title: 'DFS', order: 1 },
    });

    await questionService.reorderQuestions(owner.id, [q2.id, q1.id]);
    const reordered = await prisma.question.findMany({
      where: { topicId: topic.id },
      orderBy: { order: 'asc' },
      select: { id: true, order: true },
    });
    expect(reordered.map((r) => r.id)).toEqual([q2.id, q1.id]);

    await expect(questionService.reorderQuestions(stranger.id, [q1.id, q2.id])).rejects.toThrow(
      'One or more questions not found or unauthorized'
    );

    const updated = await questionService.updateQuestion(owner.id, q1.id, {
      title: 'BFS Shortest Path',
      expectedUpdatedAt: q1.updatedAt.toISOString(),
    });
    expect(updated.title).toBe('BFS Shortest Path');

    await expect(
      questionService.updateQuestion(owner.id, q1.id, {
        title: 'Stale Overwrite',
        expectedUpdatedAt: q1.updatedAt.toISOString(),
      })
    ).rejects.toThrow('Question was modified concurrently; refresh and retry');

    const checkRow = await questionRepository.findFirstWithRelations(q1.id);
    expect(checkRow?.title).toBe('BFS Shortest Path');
  });

  it('coalesces concurrent single-flight cache misses and invalidates tags in real Redis', async () => {
    const key = `int:singleflight:${Date.now()}`;
    const tag = `user:int_${Date.now()}:analytics`;
    let loaderCalls = 0;

    const loader = async () => {
      loaderCalls++;
      await new Promise((r) => setTimeout(r, 25));
      return { total: 99 };
    };

    const [a, b, c] = await Promise.all([
      cache.getOrSet(key, loader, 60, { tag }),
      cache.getOrSet(key, loader, 60, { tag }),
      cache.getOrSet(key, loader, 60, { tag }),
    ]);

    expect(loaderCalls).toBe(1);
    expect(a).toEqual({ total: 99 });
    expect(b).toEqual({ total: 99 });
    expect(c).toEqual({ total: 99 });
    expect(await cache.get(key)).toEqual({ total: 99 });

    await cache.invalidateTag(tag);
    expect(await cache.get(key)).toBeNull();
  });
});

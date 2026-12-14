import { describe, it, expect, vi, beforeEach } from 'vitest';
import express from 'express';
import request from 'supertest';
import { idempotency, __clearLocalIdempotencyStore } from '../middleware/idempotency.js';
import { errorHandler } from '../middleware/errorHandler.js';

vi.mock('../config/redis.js', () => ({
  redis: null,
}));

describe('Idempotency-Key Middleware', () => {
  let handlerCalls = 0;

  const buildApp = () => {
    const app = express();
    app.use(express.json());
    app.use((req, _res, next) => {
      req.user = { id: 'user-1', name: 'Test', email: 't@example.com' } as any;
      next();
    });
    app.post('/sync', idempotency(), (_req, res) => {
      handlerCalls++;
      res.status(202).json({ success: true, data: { jobId: `job-${handlerCalls}` } });
    });
    app.post('/slow', idempotency(), async (_req, res) => {
      await new Promise((r) => setTimeout(r, 40));
      res.status(202).json({ success: true, data: { done: true } });
    });
    app.use(errorHandler);
    return app;
  };

  beforeEach(() => {
    handlerCalls = 0;
    __clearLocalIdempotencyStore();
  });

  it('passes through normally when Idempotency-Key header is omitted', async () => {
    const app = buildApp();
    const res1 = await request(app).post('/sync').send({ scope: 'all' });
    const res2 = await request(app).post('/sync').send({ scope: 'all' });

    expect(res1.status).toBe(202);
    expect(res2.status).toBe(202);
    expect(handlerCalls).toBe(2);
  });

  it('replays cached response with Idempotency-Replayed header on identical retry', async () => {
    const app = buildApp();
    const first = await request(app)
      .post('/sync')
      .set('Idempotency-Key', 'req-123')
      .send({ scope: 'all' });

    const second = await request(app)
      .post('/sync')
      .set('Idempotency-Key', 'req-123')
      .send({ scope: 'all' });

    expect(first.status).toBe(202);
    expect(first.headers['idempotency-replayed']).toBeUndefined();
    expect(second.status).toBe(202);
    expect(second.headers['idempotency-replayed']).toBe('true');
    expect(second.body).toEqual(first.body);
    expect(handlerCalls).toBe(1);
  });

  it('rejects with 422 when the same Idempotency-Key is reused with a different body', async () => {
    const app = buildApp();
    await request(app)
      .post('/sync')
      .set('Idempotency-Key', 'req-456')
      .send({ scope: 'all' });

    const mismatch = await request(app)
      .post('/sync')
      .set('Idempotency-Key', 'req-456')
      .send({ scope: 'leetcode' });

    expect(mismatch.status).toBe(422);
    expect(mismatch.body.success).toBe(false);
    expect(handlerCalls).toBe(1);
  });

  it('rejects concurrent in-flight duplicate requests with 409 Conflict', async () => {
    const app = buildApp();
    const [r1, r2] = await Promise.all([
      request(app).post('/slow').set('Idempotency-Key', 'req-race').send({ a: 1 }),
      request(app).post('/slow').set('Idempotency-Key', 'req-race').send({ a: 1 }),
    ]);

    const statuses = [r1.status, r2.status].sort((a, b) => a - b);
    expect(statuses).toEqual([202, 409]);
  });
});

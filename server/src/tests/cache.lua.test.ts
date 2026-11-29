import { describe, it, expect, vi, beforeEach } from 'vitest';

const mocks = vi.hoisted(() => ({
  eval: vi.fn().mockResolvedValue(1),
  set: vi.fn().mockResolvedValue('OK'),
  getBuffer: vi.fn().mockResolvedValue(null),
  del: vi.fn().mockResolvedValue(1),
  smembers: vi.fn().mockResolvedValue(['k1', 'k2']),
}));

vi.unmock('../utils/cache.js');
vi.mock('../config/redis.js', () => ({
  redis: {
    status: 'ready',
    options: { keyPrefix: 'algoforge:' },
    eval: mocks.eval,
    set: mocks.set,
    getBuffer: mocks.getBuffer,
    del: mocks.del,
    smembers: mocks.smembers,
  },
}));

import { cache } from '../utils/cache.js';

describe('Cache Utility - Lua Tag TTL, Invalidation & Single-Flight', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.getBuffer.mockResolvedValue(null);
  });

  it('setWithTag invokes SET_TAG_MAX_TTL_LUA with ttlMs so shorter keys cannot shrink tag TTL', async () => {
    await cache.setWithTag('ai_coach_plan:u1', 'user:u1:ai', { headline: 'Focus' }, 86400);

    expect(mocks.set).toHaveBeenCalledWith('ai_coach_plan:u1', expect.any(Buffer), 'EX', 86400);
    expect(mocks.eval).toHaveBeenCalledWith(
      expect.stringContaining('PTTL'),
      1,
      'tag:user:u1:ai',
      'ai_coach_plan:u1',
      '86400000'
    );
  });

  it('invalidateTag executes atomic INVALIDATE_TAG_LUA with keyPrefix', async () => {
    await cache.invalidateTag('user:u1:topics');

    expect(mocks.eval).toHaveBeenCalledWith(
      expect.stringContaining('SMEMBERS'),
      1,
      'tag:user:u1:topics',
      'algoforge:'
    );
  });

  it('getOrSet coalesces concurrent single-flight cache misses into one fetch', async () => {
    let fetchCount = 0;
    const fetchFn = async () => {
      fetchCount++;
      await new Promise((r) => setTimeout(r, 15));
      return { ok: true };
    };

    const [a, b, c] = await Promise.all([
      cache.getOrSet('hot:key', fetchFn, 60),
      cache.getOrSet('hot:key', fetchFn, 60),
      cache.getOrSet('hot:key', fetchFn, 60),
    ]);

    expect(fetchCount).toBe(1);
    expect(a).toEqual({ ok: true });
    expect(b).toEqual({ ok: true });
    expect(c).toEqual({ ok: true });
  });
});

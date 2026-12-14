import { describe, it, expect, vi, beforeEach } from 'vitest';

const store = new Map<string, { value: string; expiresAt?: number }>();
const sets = new Map<string, Set<string>>();
const setExpires = new Map<string, number>();

const mockRedis = {
  status: 'ready',
  options: { keyPrefix: 'algoforge:' },
  async get(key: string) {
    const entry = store.get(key);
    if (!entry) return null;
    if (entry.expiresAt && Date.now() >= entry.expiresAt) {
      store.delete(key);
      return null;
    }
    return entry.value;
  },
  async set(key: string, value: string, _mode?: string, ttlSeconds?: number) {
    store.set(key, {
      value,
      expiresAt: ttlSeconds ? Date.now() + ttlSeconds * 1000 : undefined,
    });
    return 'OK';
  },
  async del(...keys: string[]) {
    let removed = 0;
    for (const k of keys) {
      if (store.delete(k)) removed++;
      if (sets.delete(k)) removed++;
      setExpires.delete(k);
    }
    return removed;
  },
  async sadd(tagKey: string, member: string) {
    if (!sets.has(tagKey)) sets.set(tagKey, new Set());
    sets.get(tagKey)!.add(member);
    return 1;
  },
  async smembers(tagKey: string) {
    return Array.from(sets.get(tagKey) || []);
  },
  async pttl(tagKey: string) {
    const exp = setExpires.get(tagKey);
    if (!exp) return -1;
    return Math.max(-2, exp - Date.now());
  },
  async pexpire(tagKey: string, ttlMs: number) {
    setExpires.set(tagKey, Date.now() + ttlMs);
    return 1;
  },
};

let activeRedis: typeof mockRedis | null = mockRedis;

vi.unmock('../utils/cache.js');
vi.mock('../config/redis.js', () => ({
  get redis() {
    return activeRedis;
  },
}));

import { cache } from '../utils/cache.js';

describe('Cache Utility', () => {
  beforeEach(() => {
    store.clear();
    sets.clear();
    setExpires.clear();
    activeRedis = mockRedis;
  });

  describe('Graceful degradation when Redis is unavailable', () => {
    beforeEach(() => {
      activeRedis = null;
    });

    it('get returns null and mutations resolve cleanly', async () => {
      expect(await cache.get('some-key')).toBeNull();
      await expect(cache.set('key', { data: 1 })).resolves.toBeUndefined();
      await expect(cache.invalidate('key')).resolves.toBeUndefined();
      await expect(cache.setWithTag('key', 'tag', { data: 1 })).resolves.toBeUndefined();
      await expect(cache.invalidateTag('tag')).resolves.toBeUndefined();
    });
  });

  describe('JSON cache-aside, tag invalidation, and single-flight coalescing', () => {
    it('stores and parses JSON payloads cleanly', async () => {
      await cache.set('user:1:stats', { solved: 42, streak: 7 }, 60);
      expect(await cache.get('user:1:stats')).toEqual({ solved: 42, streak: 7 });
    });

    it('preserves longer tag TTL when a shorter-lived key joins the same tag', async () => {
      await cache.setWithTag('ai_coach:u1', 'user:u1:shared', { plan: 'A' }, 86400);
      const longExp = setExpires.get('tag:user:u1:shared')!;

      await cache.setWithTag('summary:u1', 'user:u1:shared', { count: 10 }, 60);
      const afterShortExp = setExpires.get('tag:user:u1:shared')!;

      expect(afterShortExp).toBeGreaterThanOrEqual(longExp - 10);
    });

    it('invalidates all tagged keys and removes the tag set', async () => {
      await cache.setWithTag('k1', 'user:u1:topics', { a: 1 }, 300);
      await cache.setWithTag('k2', 'user:u1:topics', { b: 2 }, 300);

      await cache.invalidateTag('user:u1:topics');

      expect(await cache.get('k1')).toBeNull();
      expect(await cache.get('k2')).toBeNull();
      expect(sets.has('tag:user:u1:topics')).toBe(false);
    });

    it('coalesces concurrent single-flight cache misses into a single loader call', async () => {
      let loadCount = 0;
      const loader = async () => {
        loadCount++;
        await new Promise((r) => setTimeout(r, 15));
        return { ok: true };
      };

      const [a, b, c] = await Promise.all([
        cache.getOrSet('hot:key', loader, 60),
        cache.getOrSet('hot:key', loader, 60),
        cache.getOrSet('hot:key', loader, 60),
      ]);

      expect(loadCount).toBe(1);
      expect(a).toEqual({ ok: true });
      expect(b).toEqual({ ok: true });
      expect(c).toEqual({ ok: true });
    });
  });
});

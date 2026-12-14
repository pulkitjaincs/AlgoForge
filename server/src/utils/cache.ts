import { redis } from '../config/redis.js';
import { logger } from './logger.js';

export interface GetOrSetOptions {
  tag?: string;
}

const inflightRequests = new Map<string, Promise<unknown>>();

const getRedisPrefix = (): string => {
  if (!redis) return '';
  return ((redis as unknown as { options?: { keyPrefix?: string } }).options?.keyPrefix) || '';
};

export const cache = {
  async get<T = unknown>(key: string): Promise<T | null> {
    if (!redis) return null;
    try {
      const raw = await redis.get(key);
      if (!raw) return null;
      return JSON.parse(raw) as T;
    } catch (err) {
      logger.error({ err, key }, 'Redis GET error');
      return null;
    }
  },

  async set(key: string, data: unknown, ttlSeconds: number = 300): Promise<void> {
    if (!redis) return;
    try {
      await redis.set(key, JSON.stringify(data), 'EX', ttlSeconds);
    } catch (err) {
      logger.error({ err, key }, 'Redis SET error');
    }
  },

  async invalidate(...keys: string[]): Promise<void> {
    if (!redis || keys.length === 0) return;
    try {
      for (let i = 0; i < keys.length; i += 500) {
        await redis.del(...keys.slice(i, i + 500));
      }
    } catch (err) {
      logger.error({ err, keys }, 'Redis DEL error');
    }
  },

  async del(...keys: string[]): Promise<void> {
    return this.invalidate(...keys);
  },

  async setWithTag(key: string, tag: string, data: unknown, ttlSeconds: number = 300): Promise<void> {
    if (!redis) return;
    try {
      await redis.set(key, JSON.stringify(data), 'EX', ttlSeconds);
      const tagKey = `tag:${tag}`;
      const ttlMs = ttlSeconds * 1000;

      await redis.sadd(tagKey, key);
      const currentPttl = await redis.pttl(tagKey);
      if (currentPttl < ttlMs) {
        await redis.pexpire(tagKey, ttlMs);
      }
    } catch (err) {
      logger.error({ err, key, tag }, 'Redis setWithTag error');
    }
  },

  async invalidateTag(tag: string): Promise<void> {
    if (!redis) return;
    try {
      const tagKey = `tag:${tag}`;
      const keys = await redis.smembers(tagKey);
      if (keys.length > 0) {
        for (let i = 0; i < keys.length; i += 500) {
          await redis.del(...keys.slice(i, i + 500));
        }
      }
      await redis.del(tagKey);
    } catch (err) {
      logger.error({ err, tag }, 'Redis invalidateTag error');
    }
  },

  async invalidatePattern(pattern: string): Promise<void> {
    if (!redis) return;
    try {
      const prefix = getRedisPrefix();
      const matchPattern = `${prefix}${pattern}`;
      let cursor = '0';
      const keysToDelete: string[] = [];

      do {
        const [nextCursor, keys] = await redis.scan(cursor, 'MATCH', matchPattern, 'COUNT', 100);
        cursor = nextCursor;
        for (const k of keys) {
          keysToDelete.push(prefix && k.startsWith(prefix) ? k.slice(prefix.length) : k);
        }
      } while (cursor !== '0');

      if (keysToDelete.length > 0) {
        for (let i = 0; i < keysToDelete.length; i += 500) {
          await redis.del(...keysToDelete.slice(i, i + 500));
        }
      }
    } catch (err) {
      logger.error({ err, pattern }, 'Redis invalidatePattern error');
    }
  },

  /**
   * Read-through cache with in-process single-flight request coalescing.
   */
  async getOrSet<T>(
    key: string,
    fetchFn: () => Promise<T>,
    ttlSeconds: number = 300,
    options?: GetOrSetOptions
  ): Promise<T> {
    const cached = await this.get<T>(key);
    if (cached !== null) {
      return cached;
    }

    const existing = inflightRequests.get(key) as Promise<T> | undefined;
    if (existing) {
      return existing;
    }

    const promise = (async () => {
      const fresh = await fetchFn();
      if (options?.tag) {
        await this.setWithTag(key, options.tag, fresh, ttlSeconds);
      } else {
        await this.set(key, fresh, ttlSeconds);
      }
      return fresh;
    })().finally(() => {
      inflightRequests.delete(key);
    });

    inflightRequests.set(key, promise);
    return promise;
  },
};

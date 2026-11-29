import crypto from 'crypto';
import zlib from 'zlib';
import { promisify } from 'util';
import { redis } from '../config/redis.js';
import { logger } from './logger.js';
import { metrics } from './metrics.js';

const compress = promisify(zlib.brotliCompress);
const decompress = promisify(zlib.brotliDecompress);

const INVALIDATE_TAG_LUA = `
local tagKey = KEYS[1]
local prefix = ARGV[1] or ''
local members = redis.call('SMEMBERS', tagKey)
if #members > 0 then
  for i = 1, #members, 500 do
    local batch = {}
    local last = math.min(i + 499, #members)
    for j = i, last do
      table.insert(batch, prefix .. members[j])
    end
    redis.call('DEL', unpack(batch))
  end
end
redis.call('DEL', tagKey)
return #members
`;

const SET_TAG_MAX_TTL_LUA = `
local tagKey = KEYS[1]
local member = ARGV[1]
local ttlMs = tonumber(ARGV[2])
redis.call('SADD', tagKey, member)
local currentPttl = redis.call('PTTL', tagKey)
if currentPttl < ttlMs then
  redis.call('PEXPIRE', tagKey, ttlMs)
end
return 1
`;

const RELEASE_LOCK_LUA = `
if redis.call('GET', KEYS[1]) == ARGV[1] then
  return redis.call('DEL', KEYS[1])
end
return 0
`;

interface SwrEnvelope<T> {
  __swr: true;
  value: T;
  freshUntil: number;
}

export interface GetOrSetOptions {
  tag?: string;
  swrSeconds?: number;
  lockTtlMs?: number;
}

const inflightRequests = new Map<string, Promise<unknown>>();

const getRedisPrefix = (): string => {
  if (!redis) return '';
  return ((redis as unknown as { options?: { keyPrefix?: string } }).options?.keyPrefix) || '';
};

const hasLuaSupport = (): boolean => Boolean(redis && typeof (redis as unknown as { eval?: unknown }).eval === 'function');

const sleep = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

export const cache = {
  async get<T = any>(key: string): Promise<T | null> {
    if (!redis) return null;
    try {
      const data = await redis.getBuffer(key);
      if (!data) return null;
      const decompressed = await decompress(data);
      return JSON.parse(decompressed.toString('utf-8')) as T;
    } catch (err) {
      logger.error({ err, key }, 'Redis GET error');
      return null;
    }
  },

  async set(key: string, data: unknown, ttlSeconds: number = 300): Promise<void> {
    if (!redis) return;
    try {
      const compressed = await compress(JSON.stringify(data));
      await redis.set(key, compressed, 'EX', ttlSeconds);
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
      const compressed = await compress(JSON.stringify(data));
      await redis.set(key, compressed, 'EX', ttlSeconds);
      const tagKey = `tag:${tag}`;

      if (hasLuaSupport()) {
        await redis.eval(SET_TAG_MAX_TTL_LUA, 1, tagKey, key, String(ttlSeconds * 1000));
      } else {
        await redis.sadd(tagKey, key);
        await redis.expire(tagKey, ttlSeconds);
      }
    } catch (err) {
      logger.error({ err, key, tag }, 'Redis setWithTag error');
    }
  },

  async invalidateTag(tag: string): Promise<void> {
    if (!redis) return;
    try {
      const tagKey = `tag:${tag}`;
      if (hasLuaSupport()) {
        await redis.eval(INVALIDATE_TAG_LUA, 1, tagKey, getRedisPrefix());
      } else {
        const keys = await redis.smembers(tagKey);
        if (keys.length > 0) {
          for (let i = 0; i < keys.length; i += 500) {
            await redis.del(...keys.slice(i, i + 500));
          }
        }
        await redis.del(tagKey);
      }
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

  async getOrSet<T>(
    key: string,
    fetchFn: () => Promise<T>,
    ttlSeconds: number = 300,
    options?: GetOrSetOptions
  ): Promise<T> {
    const swrSeconds = options?.swrSeconds ?? 0;
    const totalTtl = ttlSeconds + swrSeconds;

    const rawCached = await this.get<T | SwrEnvelope<T>>(key);
    if (rawCached !== null) {
      metrics.recordCacheHit();
      if (
        typeof rawCached === 'object' &&
        rawCached !== null &&
        '__swr' in rawCached &&
        (rawCached as SwrEnvelope<T>).__swr === true
      ) {
        const envelope = rawCached as SwrEnvelope<T>;
        if (Date.now() >= envelope.freshUntil && !inflightRequests.has(key)) {
          // Stale-while-revalidate background refresh
          void this._computeAndStore(key, fetchFn, ttlSeconds, totalTtl, options).catch((err) => {
            logger.warn({ err, key }, 'Background SWR cache refresh failed');
          });
        }
        return envelope.value;
      }
      return rawCached as T;
    }

    metrics.recordCacheMiss();
    return this._coalescedFetch(key, fetchFn, ttlSeconds, totalTtl, options);
  },

  async _coalescedFetch<T>(
    key: string,
    fetchFn: () => Promise<T>,
    ttlSeconds: number,
    totalTtl: number,
    options?: GetOrSetOptions
  ): Promise<T> {
    const existing = inflightRequests.get(key) as Promise<T> | undefined;
    if (existing) {
      return existing;
    }

    const promise = this._computeWithLock(key, fetchFn, ttlSeconds, totalTtl, options).finally(() => {
      inflightRequests.delete(key);
    });
    inflightRequests.set(key, promise);
    return promise;
  },

  async _computeWithLock<T>(
    key: string,
    fetchFn: () => Promise<T>,
    ttlSeconds: number,
    totalTtl: number,
    options?: GetOrSetOptions
  ): Promise<T> {
    const canLock = Boolean(redis && redis.status === 'ready' && hasLuaSupport());
    if (!canLock || !redis) {
      return this._computeAndStore(key, fetchFn, ttlSeconds, totalTtl, options);
    }

    const lockKey = `lock:${key}`;
    const lockToken = crypto.randomUUID();
    const lockTtlMs = options?.lockTtlMs ?? 10_000;

    let acquired = false;
    try {
      const res = await redis.set(lockKey, lockToken, 'PX', lockTtlMs, 'NX');
      acquired = res === 'OK';
    } catch {
      acquired = true;
    }

    if (!acquired) {
      for (let attempt = 0; attempt < 5; attempt++) {
        await sleep(60);
        const retryCached = await this.get<T | SwrEnvelope<T>>(key);
        if (retryCached !== null) {
          if (
            typeof retryCached === 'object' &&
            retryCached !== null &&
            '__swr' in retryCached &&
            (retryCached as SwrEnvelope<T>).__swr === true
          ) {
            return (retryCached as SwrEnvelope<T>).value;
          }
          return retryCached as T;
        }
      }
      return this._computeAndStore(key, fetchFn, ttlSeconds, totalTtl, options);
    }

    try {
      const doubleCheck = await this.get<T | SwrEnvelope<T>>(key);
      if (doubleCheck !== null) {
        if (
          typeof doubleCheck === 'object' &&
          doubleCheck !== null &&
          '__swr' in doubleCheck &&
          (doubleCheck as SwrEnvelope<T>).__swr === true
        ) {
          return (doubleCheck as SwrEnvelope<T>).value;
        }
        return doubleCheck as T;
      }
      return await this._computeAndStore(key, fetchFn, ttlSeconds, totalTtl, options);
    } finally {
      if (hasLuaSupport()) {
        await redis.eval(RELEASE_LOCK_LUA, 1, lockKey, lockToken).catch(() => {});
      }
    }
  },

  async _computeAndStore<T>(
    key: string,
    fetchFn: () => Promise<T>,
    ttlSeconds: number,
    totalTtl: number,
    options?: GetOrSetOptions
  ): Promise<T> {
    const fresh = await fetchFn();
    const payload: T | SwrEnvelope<T> =
      options?.swrSeconds && options.swrSeconds > 0
        ? { __swr: true, value: fresh, freshUntil: Date.now() + ttlSeconds * 1000 }
        : fresh;

    if (options?.tag) {
      await this.setWithTag(key, options.tag, payload, totalTtl);
    } else {
      await this.set(key, payload, totalTtl);
    }
    return fresh;
  },
};

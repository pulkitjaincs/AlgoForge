import crypto from 'crypto';
import rateLimit, { ipKeyGenerator, MemoryStore, type Options, type Store, type ClientRateLimitInfo } from 'express-rate-limit';
import { Request, Response } from 'express';
import { redis } from '../config/redis.js';

const INCR_SCRIPT = `
local hits = redis.call('INCR', KEYS[1])
if hits == 1 then
  redis.call('PEXPIRE', KEYS[1], tonumber(ARGV[1]))
  return { hits, tonumber(ARGV[1]) }
end
local pttl = redis.call('PTTL', KEYS[1])
if pttl < 0 then
  redis.call('PEXPIRE', KEYS[1], tonumber(ARGV[1]))
  pttl = tonumber(ARGV[1])
end
return { hits, pttl }
`;

class HybridRedisStore implements Store {
  public prefix: string;
  public localKeys: boolean;
  private windowMs = 60_000;
  private fallback = new MemoryStore();

  constructor(prefix: string) {
    this.prefix = prefix;
    this.localKeys = !redis;
  }

  init(options: Options): void {
    this.windowMs = options.windowMs;
    this.fallback.init(options);
  }

  private useRedis(): boolean {
    return Boolean(
      redis &&
        redis.status === 'ready' &&
        typeof (redis as unknown as { eval?: unknown }).eval === 'function'
    );
  }

  async get(key: string): Promise<ClientRateLimitInfo | undefined> {
    if (this.useRedis() && redis) {
      try {
        const redisKey = `${this.prefix}${key}`;
        const raw = await redis.get(redisKey);
        if (!raw) return undefined;
        const pttl = await redis.pttl(redisKey);
        return {
          totalHits: Number(raw),
          resetTime: pttl > 0 ? new Date(Date.now() + pttl) : undefined,
        };
      } catch {
        // Fallback to memory store
      }
    }
    return this.fallback.get(key);
  }

  async increment(key: string): Promise<ClientRateLimitInfo> {
    if (this.useRedis() && redis) {
      try {
        const redisKey = `${this.prefix}${key}`;
        const result = (await redis.eval(INCR_SCRIPT, 1, redisKey, String(this.windowMs))) as [number, number];
        const totalHits = Number(result[0]);
        const pttl = Number(result[1]);
        return {
          totalHits,
          resetTime: new Date(Date.now() + Math.max(0, pttl)),
        };
      } catch {
        // Fallback to memory store
      }
    }
    return this.fallback.increment(key);
  }

  async decrement(key: string): Promise<void> {
    if (this.useRedis() && redis) {
      try {
        await redis.decr(`${this.prefix}${key}`);
        return;
      } catch {
        // Fallback to memory store
      }
    }
    return this.fallback.decrement(key);
  }

  async resetKey(key: string): Promise<void> {
    if (this.useRedis() && redis) {
      try {
        await redis.del(`${this.prefix}${key}`);
        return;
      } catch {
        // Fallback to memory store
      }
    }
    return this.fallback.resetKey(key);
  }

  async shutdown(): Promise<void> {
    this.fallback.shutdown();
  }
}

export const createRateLimitStore = (prefix: string): Store => new HybridRedisStore(prefix);

const ipOrDefault = (req: Request): string => ipKeyGenerator(req.ip || 'unknown');

export const generalLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 500,
  standardHeaders: true,
  legacyHeaders: false,
  store: createRateLimitStore('rl:general:'),
  skip: (req: Request) => req.path === '/api/v1/health/live' || req.path === '/api/v1/health/ready',
  message: { success: false, error: 'Too many requests, please try again later' },
});

// Strict login limiter: max 10 failed attempts per 15 min per IP + emailHash
export const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10,
  standardHeaders: true,
  legacyHeaders: false,
  store: createRateLimitStore('rl:login:'),
  message: { success: false, error: 'Too many failed login attempts. Please try again after 15 minutes.' },
  keyGenerator: (req: Request, _res: Response) => {
    const ip = ipOrDefault(req);
    const rawEmail = req.body?.email;
    if (typeof rawEmail === 'string' && rawEmail.trim().length > 0) {
      const emailHash = crypto
        .createHash('sha256')
        .update(rawEmail.trim().toLowerCase())
        .digest('hex')
        .slice(0, 16);
      return `login:${ip}:${emailHash}`;
    }
    return `login:${ip}`;
  },
  skipSuccessfulRequests: true,
});

// Stricter registration limiter: max 5 accounts created per 15 min per IP
export const registerLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: process.env.NODE_ENV === 'test' ? 100 : 5,
  standardHeaders: true,
  legacyHeaders: false,
  store: createRateLimitStore('rl:register:'),
  message: { success: false, error: 'Too many accounts registered from this IP. Please try again later.' },
});

// Refresh limiter: max 30 refreshes per 15 min per IP
export const refreshLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 30,
  standardHeaders: true,
  legacyHeaders: false,
  store: createRateLimitStore('rl:refresh:'),
  message: { success: false, error: 'Too many token refresh attempts. Please re-authenticate.' },
});

// General auth limiter
export const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: process.env.NODE_ENV === 'test' ? 100 : 20,
  standardHeaders: true,
  legacyHeaders: false,
  store: createRateLimitStore('rl:auth:'),
  message: { success: false, error: 'Too many authentication attempts, please try again later' },
});

// Integration sync limiter: per-user (falls back to IP), max 1 per 1 hour
export const syncLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  max: 1,
  standardHeaders: true,
  legacyHeaders: false,
  store: createRateLimitStore('rl:sync:'),
  message: { success: false, error: 'Integration sync rate limit exceeded (max 1 per hour)' },
  keyGenerator: (req: Request, _res: Response) => (req.user?.id ? `user-sync:${req.user.id}` : ipOrDefault(req)),
});

// Public profile anti-scraping limiter: max 60 requests per 15 min per IP
export const publicProfileLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 60,
  standardHeaders: true,
  legacyHeaders: false,
  store: createRateLimitStore('rl:public-profile:'),
  message: { success: false, error: 'Profile viewing rate limit exceeded. Please try again later.' },
});

export const publishLimiter = rateLimit({
  windowMs: 24 * 60 * 60 * 1000, // 1 day
  max: 5, // 5 publishes per day
  standardHeaders: true,
  legacyHeaders: false,
  store: createRateLimitStore('rl:publish:'),
  message: { success: false, error: 'Publish rate limit exceeded (max 5 per day)' },
  keyGenerator: (req: Request, _res: Response) => (req.user?.id ? `user-publish:${req.user.id}` : ipOrDefault(req)),
});

export const analyticsLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 100, // 100 requests per 15 minutes
  standardHeaders: true,
  legacyHeaders: false,
  store: createRateLimitStore('rl:analytics:'),
  message: { success: false, error: 'Analytics rate limit exceeded' },
  keyGenerator: (req: Request, _res: Response) => (req.user?.id ? `user-analytics:${req.user.id}` : ipOrDefault(req)),
});

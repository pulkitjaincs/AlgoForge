import { redis } from '../config/redis.js';
import { logger } from './logger.js';
import { metrics } from './metrics.js';

export type CircuitState = 'CLOSED' | 'OPEN' | 'HALF_OPEN';

export interface RateLimitConfig {
  maxTokens: number;
  refillPerSec: number;
}

export interface CircuitBreakerConfig {
  failureThreshold?: number;
  resetTimeoutMs?: number;
}

export interface ExternalRequestOptions {
  method?: string;
  headers?: Record<string, string>;
  body?: string;
  timeoutMs?: number;
  retries?: number;
  hostKey?: string;
  rateLimit?: RateLimitConfig;
  circuitBreaker?: CircuitBreakerConfig;
}

export class ExternalCircuitOpenError extends Error {
  public readonly host: string;
  public readonly openUntil: number;

  constructor(host: string, openUntil: number) {
    super(`Circuit breaker is OPEN for ${host} until ${new Date(openUntil).toISOString()}`);
    this.name = 'ExternalCircuitOpenError';
    this.host = host;
    this.openUntil = openUntil;
  }
}

export class ExternalHttpError extends Error {
  public readonly host: string;
  public readonly status: number;
  public readonly retryAfterMs?: number;

  constructor(host: string, status: number, message: string, retryAfterMs?: number) {
    super(message);
    this.name = 'ExternalHttpError';
    this.host = host;
    this.status = status;
    this.retryAfterMs = retryAfterMs;
  }
}

const DEFAULT_HOST_RATE_LIMITS: Record<string, RateLimitConfig> = {
  'codeforces.com': { maxTokens: 2, refillPerSec: 0.5 },
  'leetcode.com': { maxTokens: 5, refillPerSec: 3 },
  'clist.by': { maxTokens: 3, refillPerSec: 1 },
  'atcoder.jp': { maxTokens: 3, refillPerSec: 1 },
  'www.codechef.com': { maxTokens: 3, refillPerSec: 1 },
  'api.github.com': { maxTokens: 10, refillPerSec: 5 },
};

const TOKEN_BUCKET_LUA = `
local key = KEYS[1]
local maxTokens = tonumber(ARGV[1])
local refillPerMs = tonumber(ARGV[2])
local nowMs = tonumber(ARGV[3])

local bucket = redis.call('HMGET', key, 'tokens', 'lastRefill')
local tokens = tonumber(bucket[1])
local lastRefill = tonumber(bucket[2])

if tokens == nil or lastRefill == nil then
  tokens = maxTokens
  lastRefill = nowMs
else
  local elapsed = math.max(0, nowMs - lastRefill)
  tokens = math.min(maxTokens, tokens + elapsed * refillPerMs)
  lastRefill = nowMs
end

if tokens >= 1 then
  tokens = tokens - 1
  redis.call('HSET', key, 'tokens', tokens, 'lastRefill', lastRefill)
  redis.call('PEXPIRE', key, 120000)
  return 0
else
  local waitMs = math.ceil((1 - tokens) / refillPerMs)
  redis.call('HSET', key, 'tokens', tokens, 'lastRefill', lastRefill)
  redis.call('PEXPIRE', key, 120000)
  return waitMs
end
`;

interface LocalBucket {
  tokens: number;
  lastRefill: number;
}

interface LocalCircuit {
  state: CircuitState;
  failures: number;
  openUntil: number;
}

const localBuckets = new Map<string, LocalBucket>();
const localCircuits = new Map<string, LocalCircuit>();

const sleep = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

const parseRetryAfterMs = (header: string | null): number | undefined => {
  if (!header) return undefined;
  const seconds = Number(header);
  if (!Number.isNaN(seconds) && seconds >= 0) {
    return Math.min(seconds * 1000, 30_000);
  }
  const dateMs = Date.parse(header);
  if (!Number.isNaN(dateMs)) {
    const delta = dateMs - Date.now();
    return delta > 0 ? Math.min(delta, 30_000) : 0;
  }
  return undefined;
};

const hasRedisLua = (): boolean =>
  Boolean(redis && redis.status === 'ready' && typeof (redis as unknown as { eval?: unknown }).eval === 'function');

export class ExternalHttpClient {
  private async acquireToken(hostKey: string, config: RateLimitConfig): Promise<void> {
    const maxWaitMs = 5000;
    const deadline = Date.now() + maxWaitMs;

    while (true) {
      let waitMs = 0;

      if (hasRedisLua() && redis) {
        try {
          waitMs = Number(
            await redis.eval(
              TOKEN_BUCKET_LUA,
              1,
              `ratelimit:${hostKey}`,
              String(config.maxTokens),
              String(config.refillPerSec / 1000),
              String(Date.now())
            )
          );
        } catch {
          waitMs = this.acquireLocalToken(hostKey, config);
        }
      } else {
        waitMs = this.acquireLocalToken(hostKey, config);
      }

      if (waitMs <= 0) return;
      if (Date.now() + waitMs > deadline) {
        throw new ExternalHttpError(hostKey, 429, `Client-side rate limit exceeded for ${hostKey}`, waitMs);
      }
      await sleep(Math.min(waitMs, 1000));
    }
  }

  private acquireLocalToken(hostKey: string, config: RateLimitConfig): number {
    const now = Date.now();
    const bucket = localBuckets.get(hostKey) || { tokens: config.maxTokens, lastRefill: now };
    const elapsedSec = Math.max(0, (now - bucket.lastRefill) / 1000);
    bucket.tokens = Math.min(config.maxTokens, bucket.tokens + elapsedSec * config.refillPerSec);
    bucket.lastRefill = now;

    if (bucket.tokens >= 1) {
      bucket.tokens -= 1;
      localBuckets.set(hostKey, bucket);
      return 0;
    }

    localBuckets.set(hostKey, bucket);
    return Math.ceil(((1 - bucket.tokens) / config.refillPerSec) * 1000);
  }

  async getCircuitState(hostKey: string): Promise<{ state: CircuitState; openUntil?: number; failures: number }> {
    const now = Date.now();
    if (hasRedisLua() && redis) {
      try {
        const raw = await redis.hgetall(`cb:${hostKey}`);
        if (raw && raw.state) {
          const openUntil = raw.openUntil ? Number(raw.openUntil) : 0;
          const failures = raw.failures ? Number(raw.failures) : 0;
          if (raw.state === 'OPEN') {
            if (now < openUntil) {
              return { state: 'OPEN', openUntil, failures };
            }
            await redis.hset(`cb:${hostKey}`, 'state', 'HALF_OPEN');
            return { state: 'HALF_OPEN', openUntil, failures };
          }
          return { state: raw.state as CircuitState, openUntil: openUntil || undefined, failures };
        }
      } catch {
        // fall through to local memory
      }
    }

    const local = localCircuits.get(hostKey);
    if (!local) return { state: 'CLOSED', failures: 0 };
    if (local.state === 'OPEN') {
      if (now < local.openUntil) {
        return { state: 'OPEN', openUntil: local.openUntil, failures: local.failures };
      }
      local.state = 'HALF_OPEN';
      return { state: 'HALF_OPEN', openUntil: local.openUntil, failures: local.failures };
    }
    return { state: local.state, openUntil: local.openUntil || undefined, failures: local.failures };
  }

  private async recordSuccess(hostKey: string): Promise<void> {
    localCircuits.set(hostKey, { state: 'CLOSED', failures: 0, openUntil: 0 });
    if (hasRedisLua() && redis) {
      await redis.del(`cb:${hostKey}`).catch(() => {});
    }
  }

  private async recordFailure(hostKey: string, config?: CircuitBreakerConfig): Promise<void> {
    const threshold = config?.failureThreshold ?? 5;
    const resetTimeoutMs = config?.resetTimeoutMs ?? 60_000;
    const now = Date.now();

    metrics.recordExternalApiError(hostKey);

    const current = await this.getCircuitState(hostKey);
    const nextFailures = current.failures + 1;
    const shouldOpen = current.state === 'HALF_OPEN' || nextFailures >= threshold;
    const nextState: CircuitState = shouldOpen ? 'OPEN' : 'CLOSED';
    const openUntil = shouldOpen ? now + resetTimeoutMs : 0;

    localCircuits.set(hostKey, { state: nextState, failures: nextFailures, openUntil });

    if (hasRedisLua() && redis) {
      try {
        await redis.hset(`cb:${hostKey}`, {
          state: nextState,
          failures: String(nextFailures),
          openUntil: String(openUntil),
        });
        await redis.pexpire(`cb:${hostKey}`, Math.max(resetTimeoutMs * 2, 120_000));
      } catch {
        // ignore Redis failure
      }
    }

    if (shouldOpen) {
      logger.warn({ hostKey, nextFailures, openUntil: new Date(openUntil).toISOString() }, 'External API circuit opened');
    }
  }

  async fetchRaw(url: string, options: ExternalRequestOptions = {}): Promise<Response> {
    const parsedUrl = new URL(url);
    const hostKey = options.hostKey || parsedUrl.hostname;
    const timeoutMs = options.timeoutMs ?? 10_000;
    const maxRetries = options.retries ?? 2;
    const rateLimit = options.rateLimit || DEFAULT_HOST_RATE_LIMITS[hostKey] || { maxTokens: 10, refillPerSec: 5 };

    const cbStatus = await this.getCircuitState(hostKey);
    if (cbStatus.state === 'OPEN' && cbStatus.openUntil) {
      throw new ExternalCircuitOpenError(hostKey, cbStatus.openUntil);
    }

    let lastError: unknown;

    for (let attempt = 0; attempt <= maxRetries; attempt++) {
      await this.acquireToken(hostKey, rateLimit);

      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

      try {
        const response = await fetch(url, {
          method: options.method || 'GET',
          headers: options.headers,
          body: options.body,
          signal: controller.signal,
        });

        if (response.ok) {
          await this.recordSuccess(hostKey);
          return response;
        }

        const retryAfterMs = parseRetryAfterMs(response.headers.get('retry-after'));
        const isRetryableStatus = response.status === 429 || response.status >= 500;

        if (response.status >= 500) {
          await this.recordFailure(hostKey, options.circuitBreaker);
        }

        const err = new ExternalHttpError(
          hostKey,
          response.status,
          `HTTP ${response.status} from ${hostKey}`,
          retryAfterMs
        );
        lastError = err;

        if (!isRetryableStatus || attempt === maxRetries) {
          throw err;
        }

        const backoff = retryAfterMs ?? Math.min(8000, 400 * 2 ** attempt) * (0.5 + Math.random() * 0.5);
        await sleep(backoff);
      } catch (err) {
        if (err instanceof ExternalHttpError) {
          if (err.status >= 400 && err.status < 500 && err.status !== 429) {
            throw err;
          }
          if (attempt === maxRetries) throw err;
        } else {
          await this.recordFailure(hostKey, options.circuitBreaker);
          lastError = err;
          if (attempt === maxRetries) throw err;
          const backoff = Math.min(8000, 400 * 2 ** attempt) * (0.5 + Math.random() * 0.5);
          await sleep(backoff);
        }
      } finally {
        clearTimeout(timeoutId);
      }
    }

    throw lastError;
  }

  async fetchJson<T = unknown>(url: string, options: ExternalRequestOptions = {}): Promise<T> {
    const response = await this.fetchRaw(url, options);
    return (await response.json()) as T;
  }

  async fetchText(url: string, options: ExternalRequestOptions = {}): Promise<string> {
    const response = await this.fetchRaw(url, options);
    return await response.text();
  }
}

export const externalHttpClient = new ExternalHttpClient();

import crypto from 'crypto';
import { Request, Response, NextFunction } from 'express';
import { redis } from '../config/redis.js';
import { AppError } from '../utils/AppError.js';

interface IdempotencyRecord {
  status: 'IN_FLIGHT' | 'DONE';
  requestHash: string;
  statusCode?: number;
  body?: unknown;
  expiresAt?: number;
}

const IN_FLIGHT_TTL_SECONDS = 60;
const COMPLETED_TTL_SECONDS = 24 * 60 * 60;

// In-memory fallback when Redis is unavailable (single-instance dev/test mode)
const localStore = new Map<string, IdempotencyRecord>();

const getLocalRecord = (key: string): IdempotencyRecord | null => {
  const entry = localStore.get(key);
  if (!entry) return null;
  if (entry.expiresAt && Date.now() >= entry.expiresAt) {
    localStore.delete(key);
    return null;
  }
  return entry;
};

const computeRequestHash = (req: Request): string => {
  const payload = JSON.stringify({
    method: req.method,
    path: req.baseUrl + req.path,
    body: req.body ?? null,
  });
  return crypto.createHash('sha256').update(payload).digest('hex');
};

/**
 * Optional Idempotency-Key middleware for mutating endpoints.
 * If the client provides an `Idempotency-Key` header:
 * - Replays the cached response (with `Idempotency-Replayed: true`) on identical retries.
 * - Rejects with 422 if the same key is reused with a different request payload.
 * - Rejects with 409 if an identical request is currently in-flight.
 */
export const idempotency = (ttlSeconds: number = COMPLETED_TTL_SECONDS) => {
  return async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    const rawKey = req.header('Idempotency-Key')?.trim();
    if (!rawKey) {
      next();
      return;
    }

    if (rawKey.length > 128) {
      next(new AppError('Idempotency-Key must be at most 128 characters', 400));
      return;
    }

    const actor = req.user?.id || req.ip || 'anonymous';
    const storeKey = `idemp:${actor}:${req.method}:${req.baseUrl}${req.path}:${rawKey}`;
    const requestHash = computeRequestHash(req);
    const useRedis = Boolean(redis && redis.status === 'ready');

    let acquired = false;
    let existing: IdempotencyRecord | null = null;

    if (useRedis && redis) {
      const placeholder: IdempotencyRecord = { status: 'IN_FLIGHT', requestHash };
      const setRes = await redis.set(
        storeKey,
        JSON.stringify(placeholder),
        'EX',
        IN_FLIGHT_TTL_SECONDS,
        'NX'
      );
      acquired = setRes === 'OK';
      if (!acquired) {
        const raw = await redis.get(storeKey);
        existing = raw ? (JSON.parse(raw) as IdempotencyRecord) : null;
      }
    } else {
      const current = getLocalRecord(storeKey);
      if (!current) {
        localStore.set(storeKey, {
          status: 'IN_FLIGHT',
          requestHash,
          expiresAt: Date.now() + IN_FLIGHT_TTL_SECONDS * 1000,
        });
        acquired = true;
      } else {
        existing = current;
      }
    }

    if (!acquired && existing) {
      if (existing.requestHash !== requestHash) {
        next(new AppError('Idempotency-Key reused with a different request payload', 422));
        return;
      }
      if (existing.status === 'IN_FLIGHT') {
        next(new AppError('A request with this Idempotency-Key is already in progress', 409));
        return;
      }
      res.setHeader('Idempotency-Replayed', 'true');
      res.status(existing.statusCode || 200).json(existing.body);
      return;
    }

    let responseCommitted = false;
    const originalJson = res.json.bind(res);

    res.json = ((body: unknown) => {
      responseCommitted = true;

      const persist = async () => {
        if (res.statusCode >= 500) {
          // Do not cache transient 5xx failures so the client can safely retry
          if (useRedis && redis) {
            await redis.del(storeKey).catch(() => {});
          } else {
            localStore.delete(storeKey);
          }
          return;
        }

        const record: IdempotencyRecord = {
          status: 'DONE',
          requestHash,
          statusCode: res.statusCode,
          body,
        };
        if (useRedis && redis) {
          await redis.set(storeKey, JSON.stringify(record), 'EX', ttlSeconds).catch(() => {});
        } else {
          localStore.set(storeKey, {
            ...record,
            expiresAt: Date.now() + ttlSeconds * 1000,
          });
        }
      };

      void persist();
      return originalJson(body);
    }) as Response['json'];

    res.on('close', () => {
      if (!responseCommitted) {
        if (useRedis && redis) {
          void redis.del(storeKey).catch(() => {});
        } else {
          localStore.delete(storeKey);
        }
      }
    });

    next();
  };
};

export const __clearLocalIdempotencyStore = () => localStore.clear();

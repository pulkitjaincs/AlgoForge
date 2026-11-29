import Redis from 'ioredis';
import { env } from './env.js';
import { logger } from '../utils/logger.js';

let redis: Redis | null = null;

if (env.REDIS_URL) {
  redis = new Redis(env.REDIS_URL, {
    keyPrefix: 'algoforge:',
    maxRetriesPerRequest: 3,
    enableReadyCheck: true,
  });
  redis.on('connect', () => logger.info('✅ Redis connected'));
  redis.on('error', (err) => logger.error({ err }, '❌ Redis error'));
}

export const isRedisReady = (): boolean => Boolean(redis && redis.status === 'ready');

export const createRedisSubscriber = (): Redis | null => {
  if (!env.REDIS_URL) return null;
  const sub = new Redis(env.REDIS_URL, {
    maxRetriesPerRequest: null,
    enableReadyCheck: true,
  });
  sub.on('error', (err) => logger.error({ err }, '❌ Redis subscriber error'));
  return sub;
};

export { redis };

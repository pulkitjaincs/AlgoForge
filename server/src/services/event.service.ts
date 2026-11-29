import { EventEmitter } from 'events';
import { Request, Response } from 'express';
import type Redis from 'ioredis';
import type { EventStreamPayload } from '@algoforge/shared';
import { redis, createRedisSubscriber } from '../config/redis.js';
import { logger } from '../utils/logger.js';

interface StoredEvent {
  id: string;
  event: EventStreamPayload;
  ts: number;
}

const REPLAY_TTL_SECONDS = 300;
const MAX_REPLAY_EVENTS = 100;

let seqCounter = 0;
const localEmitter = new EventEmitter();
localEmitter.setMaxListeners(1000);
const localReplayBuffer = new Map<string, StoredEvent[]>();

const userListeners = new Map<string, Set<(item: StoredEvent) => void>>();
let sharedSubscriber: Redis | null = null;
let subscriberInitialized = false;

const getChannel = (userId: string) => `user:${userId}:events`;
const getReplayKey = (userId: string) => `events:replay:${userId}`;

const ensureSubscriber = (): Redis | null => {
  if (!redis) return null;
  if (!subscriberInitialized) {
    subscriberInitialized = true;
    sharedSubscriber = typeof createRedisSubscriber === 'function' ? createRedisSubscriber() : null;
    if (sharedSubscriber) {
      sharedSubscriber.on('message', (channel, message) => {
        if (!channel.startsWith('user:') || !channel.endsWith(':events')) return;
        const userId = channel.slice('user:'.length, -':events'.length);
        const listeners = userListeners.get(userId);
        if (!listeners || listeners.size === 0) return;

        try {
          const parsed = JSON.parse(message) as StoredEvent;
          for (const listener of listeners) {
            listener(parsed);
          }
        } catch (err) {
          logger.error({ err, channel }, 'Failed to parse SSE pub/sub payload');
        }
      });
    }
  }
  return sharedSubscriber;
};

const parseEventTs = (eventId: string): number => {
  const dashIdx = eventId.indexOf('-');
  const raw = dashIdx === -1 ? eventId : eventId.slice(0, dashIdx);
  const ts = Number(raw);
  return Number.isFinite(ts) ? ts : 0;
};

const writeSseFrame = (res: Response, item: StoredEvent): void => {
  if (res.writableEnded) return;
  res.write(`id: ${item.id}\ndata: ${JSON.stringify(item.event)}\n\n`);
};

export const eventService = {
  async publishToUser(userId: string, event: EventStreamPayload): Promise<string> {
    const now = Date.now();
    seqCounter = (seqCounter + 1) % 1_000_000;
    const id = `${now}-${seqCounter}`;
    const stored: StoredEvent = { id, event, ts: now };
    const serialized = JSON.stringify(stored);

    if (redis && typeof redis.rpush === 'function') {
      try {
        const replayKey = getReplayKey(userId);
        await redis
          .multi()
          .rpush(replayKey, serialized)
          .ltrim(replayKey, -MAX_REPLAY_EVENTS, -1)
          .expire(replayKey, REPLAY_TTL_SECONDS)
          .publish(getChannel(userId), serialized)
          .exec();
        return id;
      } catch (err) {
        logger.error({ err, userId, type: event.type }, 'Failed to publish SSE event to Redis; falling back to local bus');
      }
    }

    const buf = localReplayBuffer.get(userId) || [];
    buf.push(stored);
    const cutoff = now - REPLAY_TTL_SECONDS * 1000;
    const trimmed = buf.filter((e) => e.ts >= cutoff).slice(-MAX_REPLAY_EVENTS);
    localReplayBuffer.set(userId, trimmed);
    localEmitter.emit(getChannel(userId), stored);
    return id;
  },

  async subscribeUser(
    userId: string,
    lastEventId: string | undefined,
    res: Response,
    req?: Request
  ): Promise<void> {
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders?.();
    res.write('retry: 5000\n: connected\n\n');

    const sentIds = new Set<string>();
    const sendUnique = (item: StoredEvent) => {
      if (sentIds.has(item.id)) return;
      sentIds.add(item.id);
      if (sentIds.size > 500) {
        const first = sentIds.values().next().value;
        if (first) sentIds.delete(first);
      }
      writeSseFrame(res, item);
    };

    const channel = getChannel(userId);
    const sub = ensureSubscriber();
    let listeners = userListeners.get(userId);
    if (!listeners) {
      listeners = new Set();
      userListeners.set(userId, listeners);
    }
    const isFirstForUser = listeners.size === 0;
    listeners.add(sendUnique);

    if (sub && isFirstForUser) {
      await sub.subscribe(channel).catch((err) => {
        logger.error({ err, channel }, 'Redis subscribe error for user events');
      });
    } else if (!sub) {
      localEmitter.on(channel, sendUnique);
    }

    if (lastEventId) {
      let replayItems: StoredEvent[] = [];
      if (redis && typeof redis.lrange === 'function') {
        try {
          const rawItems = await redis.lrange(getReplayKey(userId), 0, -1);
          replayItems = rawItems
            .map((raw) => {
              try {
                return JSON.parse(raw) as StoredEvent;
              } catch {
                return null;
              }
            })
            .filter((item): item is StoredEvent => item !== null);
        } catch (err) {
          logger.error({ err, userId }, 'Failed to read SSE replay buffer');
        }
      } else {
        replayItems = localReplayBuffer.get(userId) || [];
      }

      const idx = replayItems.findIndex((item) => item.id === lastEventId);
      let missed: StoredEvent[];
      if (idx !== -1) {
        missed = replayItems.slice(idx + 1);
      } else {
        const lastTs = parseEventTs(lastEventId);
        missed = lastTs > 0 ? replayItems.filter((item) => item.ts > lastTs) : [];
      }

      for (const item of missed) {
        sendUnique(item);
      }
    }

    const heartbeat = setInterval(() => {
      if (!res.writableEnded) {
        res.write(': ping\n\n');
      }
    }, 25_000);
    heartbeat.unref?.();

    let cleanedUp = false;
    const cleanup = () => {
      if (cleanedUp) return;
      cleanedUp = true;
      clearInterval(heartbeat);

      const currentListeners = userListeners.get(userId);
      if (currentListeners) {
        currentListeners.delete(sendUnique);
        if (currentListeners.size === 0) {
          userListeners.delete(userId);
          if (sub) {
            sub.unsubscribe(channel).catch(() => {});
          }
        }
      }
      if (!sub) {
        localEmitter.off(channel, sendUnique);
      }
    };

    req?.on('close', cleanup);
    res.on('close', cleanup);
  },

  async close(): Promise<void> {
    userListeners.clear();
    localEmitter.removeAllListeners();
    if (sharedSubscriber) {
      await sharedSubscriber.quit().catch(() => {});
      sharedSubscriber = null;
    }
    subscriberInitialized = false;
  },
};

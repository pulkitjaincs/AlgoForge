import http from 'http';
import { EventEmitter } from 'events';
import jwt from 'jsonwebtoken';
import type Redis from 'ioredis';
import { WebSocketServer, WebSocket } from 'ws';
import { env } from '../config/env.js';
import { prisma } from '../config/database.js';
import { redis, createRedisSubscriber } from '../config/redis.js';
import { logger } from '../utils/logger.js';

export interface RoomWsEvent {
  type: 'room:state' | 'room:solve' | 'room:end' | 'room:error';
  roomId: string;
  payload: unknown;
  timestamp?: string;
}

interface AuthedWebSocket extends WebSocket {
  userId: string;
  roomId: string;
  isAlive: boolean;
}

const parseCookies = (cookieHeader: string | undefined): Record<string, string> => {
  const cookies: Record<string, string> = {};
  if (!cookieHeader) return cookies;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    try {
      cookies[key] = decodeURIComponent(val);
    } catch {
      cookies[key] = val;
    }
  }
  return cookies;
};

const getRoomChannel = (roomId: string) => `room:${roomId}:events`;

const localRoomBus = new EventEmitter();
localRoomBus.setMaxListeners(1000);

const roomClients = new Map<string, Set<AuthedWebSocket>>();
let roomSubscriber: Redis | null = null;
let roomSubInitialized = false;

const broadcastToRoomClients = (roomId: string, serialized: string) => {
  const clients = roomClients.get(roomId);
  if (!clients) return;
  for (const client of clients) {
    if (client.readyState === WebSocket.OPEN) {
      client.send(serialized);
    }
  }
};

const ensureRoomSubscriber = (): Redis | null => {
  if (!redis) return null;
  if (!roomSubInitialized) {
    roomSubInitialized = true;
    roomSubscriber = typeof createRedisSubscriber === 'function' ? createRedisSubscriber() : null;
    if (roomSubscriber) {
      roomSubscriber.on('message', (channel, message) => {
        if (!channel.startsWith('room:') || !channel.endsWith(':events')) return;
        const roomId = channel.slice('room:'.length, -':events'.length);
        broadcastToRoomClients(roomId, message);
      });
    }
  }
  return roomSubscriber;
};

export const publishRoomEvent = async (roomId: string, event: RoomWsEvent): Promise<void> => {
  const serialized = JSON.stringify({
    ...event,
    timestamp: event.timestamp || new Date().toISOString(),
  });

  if (redis && typeof redis.publish === 'function') {
    try {
      await redis.publish(getRoomChannel(roomId), serialized);
      return;
    } catch (err) {
      logger.error({ err, roomId }, 'Failed publishing room event to Redis');
    }
  }

  localRoomBus.emit(getRoomChannel(roomId), serialized);
};

export const initStudyRoomWebSocket = (server: http.Server): { close: () => Promise<void> } => {
  const wss = new WebSocketServer({ noServer: true });

  const localListenerMap = new Map<string, (msg: string) => void>();

  const pingInterval = setInterval(() => {
    for (const clients of roomClients.values()) {
      for (const client of clients) {
        if (!client.isAlive) {
          client.terminate();
          continue;
        }
        client.isAlive = false;
        client.ping();
      }
    }
  }, 30_000);
  pingInterval.unref?.();

  server.on('upgrade', async (req, socket, head) => {
    try {
      const url = new URL(req.url || '/', 'http://localhost');
      if (url.pathname !== '/ws/rooms') {
        socket.write('HTTP/1.1 404 Not Found\r\n\r\n');
        socket.destroy();
        return;
      }

      const roomId = url.searchParams.get('roomId');
      if (!roomId) {
        socket.write('HTTP/1.1 400 Bad Request\r\n\r\n');
        socket.destroy();
        return;
      }

      const cookies = parseCookies(req.headers.cookie);
      const token = cookies['token'];
      if (!token) {
        socket.write('HTTP/1.1 401 Unauthorized\r\n\r\n');
        socket.destroy();
        return;
      }

      let decoded: { userId: string };
      try {
        decoded = jwt.verify(token, env.JWT_SECRET) as { userId: string };
      } catch {
        socket.write('HTTP/1.1 401 Unauthorized\r\n\r\n');
        socket.destroy();
        return;
      }

      const membership = await prisma.studyRoomParticipant.findUnique({
        where: {
          roomId_userId: {
            roomId,
            userId: decoded.userId,
          },
        },
        include: {
          room: {
            include: {
              participants: {
                include: {
                  user: {
                    select: { id: true, name: true, username: true, avatarUrl: true },
                  },
                },
              },
            },
          },
        },
      });

      if (!membership) {
        socket.write('HTTP/1.1 403 Forbidden\r\n\r\n');
        socket.destroy();
        return;
      }

      wss.handleUpgrade(req, socket, head, (rawWs) => {
        const ws = rawWs as AuthedWebSocket;
        ws.userId = decoded.userId;
        ws.roomId = roomId;
        ws.isAlive = true;

        ws.on('pong', () => {
          ws.isAlive = true;
        });

        let clients = roomClients.get(roomId);
        if (!clients) {
          clients = new Set();
          roomClients.set(roomId, clients);
        }
        const isFirstClient = clients.size === 0;
        clients.add(ws);

        const channel = getRoomChannel(roomId);
        const sub = ensureRoomSubscriber();
        if (isFirstClient) {
          if (sub) {
            sub.subscribe(channel).catch((err) => {
              logger.error({ err, channel }, 'Redis room subscribe failed');
            });
          } else {
            const listener = (serialized: string) => broadcastToRoomClients(roomId, serialized);
            localListenerMap.set(roomId, listener);
            localRoomBus.on(channel, listener);
          }
        }

        // Send initial snapshot directly to the connecting socket
        const snapshot: RoomWsEvent = {
          type: 'room:state',
          roomId,
          payload: membership.room,
          timestamp: new Date().toISOString(),
        };
        if (ws.readyState === WebSocket.OPEN) {
          ws.send(JSON.stringify(snapshot));
        }

        ws.on('message', (rawData) => {
          try {
            const msg = JSON.parse(rawData.toString('utf-8')) as { type?: string };
            if (msg?.type === 'ping' && ws.readyState === WebSocket.OPEN) {
              ws.send(JSON.stringify({ type: 'pong', timestamp: new Date().toISOString() }));
            }
          } catch {
            // Ignore malformed client frames
          }
        });

        ws.on('close', () => {
          const current = roomClients.get(roomId);
          if (!current) return;
          current.delete(ws);
          if (current.size === 0) {
            roomClients.delete(roomId);
            if (sub) {
              sub.unsubscribe(channel).catch(() => {});
            } else {
              const listener = localListenerMap.get(roomId);
              if (listener) {
                localRoomBus.off(channel, listener);
                localListenerMap.delete(roomId);
              }
            }
          }
        });
      });
    } catch (err) {
      logger.error({ err }, 'WebSocket upgrade error');
      socket.destroy();
    }
  });

  return {
    close: async () => {
      clearInterval(pingInterval);
      for (const clients of roomClients.values()) {
        for (const client of clients) {
          client.terminate();
        }
      }
      roomClients.clear();
      localListenerMap.clear();
      await new Promise<void>((resolve) => wss.close(() => resolve()));
      if (roomSubscriber) {
        await roomSubscriber.quit().catch(() => {});
        roomSubscriber = null;
      }
      roomSubInitialized = false;
    },
  };
};

import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { AppError } from '../utils/AppError.js';
import { prisma } from '../config/database.js';
import { cache } from '../utils/cache.js';
import type { AuthUser } from '../types/express.js';

export type { AuthUser };

export const AUTH_USER_SELECT = {
  id: true,
  name: true,
  email: true,
  username: true,
  avatarUrl: true,
  bio: true,
  isProfilePublic: true,
  defaultHeatmapRange: true,
  timezone: true,
  autoSyncEnabled: true,
  createdAt: true,
} as const;

const resolveUserFromToken = async (token: string): Promise<AuthUser | null> => {
  const decoded = jwt.verify(token, env.JWT_SECRET) as { userId: string };
  if (!decoded?.userId) return null;

  const cacheKey = `user_session:${decoded.userId}`;
  const cached = await cache.get<AuthUser>(cacheKey);
  if (cached) return cached;

  const user = await prisma.user.findUnique({
    where: { id: decoded.userId },
    select: AUTH_USER_SELECT,
  });
  if (!user) return null;

  await cache.setWithTag(cacheKey, `user:${decoded.userId}:session`, user, 60);
  return user;
};

export const protect = async (req: Request, _res: Response, next: NextFunction) => {
  const token = req.cookies?.token;
  if (!token) throw new AppError('Not authenticated', 401);

  try {
    const user = await resolveUserFromToken(token);
    if (!user) {
      throw new AppError('User no longer exists', 401);
    }

    req.user = user;
    next();
  } catch (error) {
    if (error instanceof jwt.TokenExpiredError) {
      throw new AppError('Token expired', 401);
    }
    if (error instanceof jwt.JsonWebTokenError) {
      throw new AppError('Invalid token', 401);
    }
    throw error;
  }
};

export const optionalAuth = async (req: Request, _res: Response, next: NextFunction) => {
  const token = req.cookies?.token;
  if (!token) {
    next();
    return;
  }

  try {
    const user = await resolveUserFromToken(token);
    if (user) {
      req.user = user;
    }
  } catch {
    // Continue silently for unauthenticated or expired optional tokens
  }
  next();
};

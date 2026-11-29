import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { AppError } from '../utils/AppError.js';
import { Response } from 'express';
import { RegisterInput, LoginInput } from '@algoforge/shared';
import { userRepository } from '../repositories/user.repository.js';
import { tokenRepository } from '../repositories/token.repository.js';
import { cache } from '../utils/cache.js';

export const register = async (data: RegisterInput) => {
  const email = data.email.trim().toLowerCase();
  const existingUser = await userRepository.findByEmail(email);
  if (existingUser) {
    throw new AppError('Email already in use', 400);
  }

  const hashedPassword = await bcrypt.hash(data.password, 12);
  const user = await userRepository.create({
    name: data.name,
    email,
    password: hashedPassword,
  });

  return user;
};

export const login = async (data: LoginInput) => {
  const email = data.email.trim().toLowerCase();
  const user = await userRepository.findByEmail(email);
  if (!user) {
    throw new AppError('Invalid credentials', 401);
  }

  const isMatch = await bcrypt.compare(data.password, user.password);
  if (!isMatch) {
    throw new AppError('Invalid credentials', 401);
  }

  const { password: _password, ...safeUser } = user;
  return safeUser;
};

export const generateTokens = async (
  userId: string,
  familyId?: string,
  meta?: { deviceInfo?: string; ipAddress?: string }
) => {
  const accessToken = jwt.sign({ userId }, env.JWT_SECRET, { expiresIn: '15m' });

  const refreshTokenString = crypto.randomBytes(40).toString('hex');
  const hashedToken = crypto.createHash('sha256').update(refreshTokenString).digest('hex');
  const family = familyId || crypto.randomUUID();

  await tokenRepository.createRefreshToken(
    userId,
    hashedToken,
    7, // 7 days expiry
    family,
    meta?.deviceInfo,
    meta?.ipAddress
  );

  // Enforce maximum active session families per user
  tokenRepository.enforceMaxActiveSessions(userId, 5).catch(() => {});

  return { accessToken, refreshToken: refreshTokenString };
};

export const refreshAccess = async (
  refreshToken: string,
  meta?: { deviceInfo?: string; ipAddress?: string }
) => {
  const hashedToken = crypto.createHash('sha256').update(refreshToken).digest('hex');
  const tokenRecord = await tokenRepository.findByToken(hashedToken);

  if (!tokenRecord) {
    throw new AppError('Invalid refresh token', 401);
  }

  // Replay attack detection: if token is already revoked, revoke the whole family
  if (tokenRecord.isRevoked) {
    if (tokenRecord.family) {
      await tokenRepository.revokeFamily(tokenRecord.family);
    } else {
      await tokenRepository.revokeAllUserTokens(tokenRecord.userId);
    }
    throw new AppError(
      'Security alert: Refresh token reuse detected. All sessions in this chain have been terminated. Please log in again.',
      401
    );
  }

  if (tokenRecord.expiresAt < new Date()) {
    await tokenRepository.delete(hashedToken);
    throw new AppError('Refresh token expired', 401);
  }

  // Rotate token: issue new token in the same lineage using a transaction
  const accessToken = jwt.sign({ userId: tokenRecord.userId }, env.JWT_SECRET, { expiresIn: '15m' });
  const refreshTokenString = crypto.randomBytes(40).toString('hex');
  const newHashedToken = crypto.createHash('sha256').update(refreshTokenString).digest('hex');
  const family = tokenRecord.family || crypto.randomUUID();

  await tokenRepository.rotateToken(
    hashedToken,
    tokenRecord.userId,
    newHashedToken,
    7,
    family,
    meta?.deviceInfo,
    meta?.ipAddress
  );

  // Enforce maximum active session families per user
  tokenRepository.enforceMaxActiveSessions(tokenRecord.userId, 5).catch(() => {});

  return { accessToken, refreshToken: refreshTokenString };
};

export const logout = async (refreshToken?: string, userId?: string) => {
  let targetUserId = userId;

  if (refreshToken) {
    const hashedToken = crypto.createHash('sha256').update(refreshToken).digest('hex');
    const record = await tokenRepository.findByToken(hashedToken);
    if (record) {
      targetUserId = targetUserId || record.userId;
      if (record.family) {
        await tokenRepository.revokeFamily(record.family);
      } else {
        await tokenRepository.delete(hashedToken);
      }
    } else {
      await tokenRepository.delete(hashedToken).catch(() => {});
    }
  }

  if (targetUserId) {
    await cache.invalidateTag(`user:${targetUserId}:session`);
  }
};

export const setAuthCookies = (res: Response, accessToken: string, refreshToken: string) => {
  res.cookie('token', accessToken, {
    httpOnly: true,
    secure: env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: 15 * 60 * 1000, // 15 mins
  });

  res.cookie('refreshToken', refreshToken, {
    httpOnly: true,
    secure: env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: 7 * 24 * 60 * 60 * 1000, // 7 days
  });
};

export const clearAuthCookies = (res: Response) => {
  const cookieOpts = {
    httpOnly: true,
    secure: env.NODE_ENV === 'production',
    sameSite: 'lax' as const,
    path: '/',
  };
  res.clearCookie('token', cookieOpts);
  res.clearCookie('refreshToken', cookieOpts);
};

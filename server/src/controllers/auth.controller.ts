import { Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import * as authService from '../services/auth.service.js';

const getClientMeta = (req: Request) => ({
  deviceInfo: (req.headers['user-agent'] || '').slice(0, 255),
  ipAddress: (req.ip || req.socket.remoteAddress || '').slice(0, 45),
});

export const register = async (req: Request, res: Response) => {
  const user = await authService.register(req.body);
  const { accessToken, refreshToken } = await authService.generateTokens(user.id, undefined, getClientMeta(req));
  authService.setAuthCookies(res, accessToken, refreshToken);

  res.status(201).json({ success: true, data: user });
};

export const login = async (req: Request, res: Response) => {
  const user = await authService.login(req.body);
  const { accessToken, refreshToken } = await authService.generateTokens(user.id, undefined, getClientMeta(req));
  authService.setAuthCookies(res, accessToken, refreshToken);

  res.status(200).json({ success: true, data: user });
};

export const refresh = async (req: Request, res: Response) => {
  const { refreshToken } = req.cookies;
  if (!refreshToken) {
    res.status(401).json({ success: false, error: 'No refresh token provided' });
    return;
  }

  const tokens = await authService.refreshAccess(refreshToken, getClientMeta(req));
  authService.setAuthCookies(res, tokens.accessToken, tokens.refreshToken);

  res.status(200).json({ success: true, data: {} });
};

export const logout = async (req: Request, res: Response) => {
  const { refreshToken, token } = req.cookies || {};
  let userId = req.user?.id;

  if (!userId && token) {
    try {
      const decoded = jwt.verify(token, env.JWT_SECRET) as { userId?: string };
      userId = decoded?.userId;
    } catch {
      // Ignore expired/invalid access token during logout
    }
  }

  await authService.logout(refreshToken, userId);
  authService.clearAuthCookies(res);
  res.status(200).json({ success: true, data: {} });
};

export const getMe = async (req: Request, res: Response) => {
  const user = req.user as (Record<string, unknown> & { password?: unknown }) | undefined;
  if (!user) {
    res.status(401).json({ success: false, error: 'Not authenticated' });
    return;
  }
  const { password: _password, ...safeUser } = user;
  res.status(200).json({ success: true, data: safeUser });
};

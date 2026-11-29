import { describe, it, expect, vi, beforeEach } from 'vitest';
import type { Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { prisma } from '../config/database.js';
import { cache } from '../utils/cache.js';
import { env } from '../config/env.js';
import * as authService from '../services/auth.service.js';
import * as userService from '../services/user.service.js';
import { userRepository } from '../repositories/user.repository.js';
import { tokenRepository } from '../repositories/token.repository.js';
import * as notificationController from '../controllers/notification.controller.js';
import * as userController from '../controllers/user.controller.js';
import * as groupController from '../controllers/group.controller.js';
import * as exportController from '../controllers/export.controller.js';
import * as sheetController from '../controllers/sheet.controller.js';
import * as statsController from '../controllers/stats.controller.js';
import * as integrationController from '../controllers/integration.controller.js';
import { notificationService } from '../services/notification.service.js';
import * as groupService from '../services/group.service.js';
import * as exportService from '../services/export.service.js';
import * as sheetService from '../services/sheet.service.js';
import * as integrationService from '../services/integration.service.js';
import { protect } from '../middleware/auth.js';

const mockRes = () => {
  const res: any = {
    statusCode: 200,
    body: undefined,
    headers: {} as Record<string, string>,
    locals: {},
    status(code: number) {
      this.statusCode = code;
      return this;
    },
    json(payload: unknown) {
      this.body = payload;
      return this;
    },
    setHeader(k: string, v: string) {
      this.headers[k] = v;
    },
    send(payload: unknown) {
      this.body = payload;
      return this;
    },
  };
  return res as Response & { statusCode: number; body: any; headers: Record<string, string> };
};

describe('Security, Auth Hygiene & API Envelope Contracts', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    (cache.get as any).mockResolvedValue(null);
  });

  describe('Auth & User Security', () => {
    it('login normalizes email and never returns password hash', async () => {
      const bcrypt = await import('bcryptjs');
      const hashedPassword = await bcrypt.default.hash('Secret123', 4);
      (prisma.user.findUnique as any).mockResolvedValue({
        id: 'u1',
        name: 'Alice',
        email: 'alice@example.com',
        password: hashedPassword,
        username: 'alice',
      });

      const user = await authService.login({ email: '  ALICE@Example.com ', password: 'Secret123' });
      expect((user as any).password).toBeUndefined();
      expect(user.email).toBe('alice@example.com');
    });

    it('logout revokes token family and invalidates session cache tag', async () => {
      (prisma.refreshToken.findUnique as any).mockResolvedValue({
        id: 'rt1',
        userId: 'u1',
        family: 'fam-1',
      });

      await authService.logout('raw-refresh-token', 'u1');

      expect(prisma.refreshToken.deleteMany).toHaveBeenCalledWith({ where: { family: 'fam-1' } });
      expect(cache.invalidateTag).toHaveBeenCalledWith('user:u1:session');
    });

    it('TokenRepository.rotateToken rejects concurrent reuse when isRevoked: false update matches 0 rows', async () => {
      (prisma.$transaction as any).mockImplementation(async (cb: any) => cb(prisma));
      (prisma.refreshToken.updateMany as any).mockResolvedValue({ count: 0 });

      await expect(
        tokenRepository.rotateToken('old-hash', 'u1', 'new-hash', 7, 'fam-1')
      ).rejects.toThrow('Refresh token already rotated or revoked');
    });

    it('updateEmail requires currentPassword verification', async () => {
      await expect(
        userService.updateEmail('u1', { email: 'new@example.com' })
      ).rejects.toThrow('Current password is required to update email');
    });

    it('updatePassword revokes all refresh tokens and invalidates session cache', async () => {
      const bcrypt = await import('bcryptjs');
      const hashedPassword = await bcrypt.default.hash('OldPass123', 4);
      (prisma.user.findUnique as any).mockResolvedValue({ id: 'u1', password: hashedPassword });
      (prisma.user.update as any).mockResolvedValue({ id: 'u1', email: 'a@b.com' });

      await userService.updatePassword('u1', {
        currentPassword: 'OldPass123',
        newPassword: 'NewPass123',
      });

      expect(prisma.refreshToken.deleteMany).toHaveBeenCalledWith({ where: { userId: 'u1' } });
      expect(cache.invalidateTag).toHaveBeenCalledWith('user:u1:session');
    });

    it('protect middleware projects safe user fields (no password) and distinguishes TokenExpiredError', async () => {
      const expiredToken = jwt.sign({ userId: 'u1' }, env.JWT_SECRET, { expiresIn: -10 });
      const req = { cookies: { token: expiredToken } } as unknown as Request;
      const res = mockRes();
      const next = vi.fn();

      await expect(protect(req, res, next)).rejects.toThrow('Token expired');

      const validToken = jwt.sign({ userId: 'u1' }, env.JWT_SECRET, { expiresIn: '5m' });
      (prisma.user.findUnique as any).mockResolvedValue({ id: 'u1', name: 'Alice', email: 'a@b.com' });
      const req2 = { cookies: { token: validToken } } as unknown as Request;
      await protect(req2, res, next);

      expect(prisma.user.findUnique).toHaveBeenCalledWith({
        where: { id: 'u1' },
        select: expect.not.objectContaining({ password: true }),
      });
      expect(next).toHaveBeenCalledTimes(1);
    });
  });

  describe('Standardized { success, data } and { success, error } Envelopes', () => {
    it('notification controller returns { success: true, data }', async () => {
      vi.spyOn(notificationService, 'getUserNotifications').mockResolvedValue({ notifications: [], unreadCount: 0 });
      const req = { user: { id: 'u1' } } as unknown as Request;
      const res = mockRes();

      await notificationController.getNotifications(req, res);
      expect(res.body).toEqual({ success: true, data: { notifications: [], unreadCount: 0 } });
    });

    it('user controller returns standardized envelopes for checkUsername error and updatePassword', async () => {
      const reqErr = { query: {}, locals: {} } as unknown as Request;
      const resErr = mockRes();
      await userController.checkUsername(reqErr, resErr);
      expect(resErr.statusCode).toBe(400);
      expect(resErr.body).toEqual({ success: false, error: 'Username is required' });

      vi.spyOn(userRepository, 'findById').mockResolvedValue(null);
      vi.spyOn(userService, 'updatePassword').mockResolvedValue({ id: 'u1' } as any);
      const reqPwd = { user: { id: 'u1' }, body: { currentPassword: 'a', newPassword: 'b' } } as unknown as Request;
      const resPwd = mockRes();
      await userController.updatePassword(reqPwd, resPwd);
      expect(resPwd.body).toEqual({ success: true, data: { message: 'Password updated successfully' } });
    });

    it('group controller leaveGroup returns { success: true, data }', async () => {
      vi.spyOn(groupService, 'leaveGroup').mockResolvedValue(undefined);
      const req = { user: { id: 'u1' }, params: { id: 'g1' } } as unknown as Request;
      const res = mockRes();
      await groupController.leaveGroup(req, res);
      expect(res.body).toEqual({ success: true, data: { message: 'Successfully left the group' } });
    });

    it('export controller returns { success: true, data } on 202 requestExport', async () => {
      vi.spyOn(exportService, 'requestExport').mockResolvedValue({
        jobId: 'j1',
        exportId: 'e1',
        format: 'json',
        status: 'PENDING',
        message: 'Export generation started in background',
      });
      const req = { user: { id: 'u1' }, body: { format: 'json' } } as unknown as Request;
      const res = mockRes();
      await exportController.requestExport(req, res);
      expect(res.statusCode).toBe(202);
      expect(res.body.success).toBe(true);
      expect(res.body.data.exportId).toBe('e1');
    });

    it('sheet controller nests { sheets, pagination } inside data', async () => {
      vi.spyOn(sheetService, 'getPublicSheets').mockResolvedValue({
        data: [{ id: 's1', title: 'Sheet 1' }] as any,
        total: 1,
        page: 1,
        limit: 20,
      });
      const req = { query: { page: '1', limit: '20' } } as unknown as Request;
      const res = mockRes();
      await sheetController.getPublicSheets(req, res);
      expect(res.body).toEqual({
        success: true,
        data: {
          sheets: [{ id: 's1', title: 'Sheet 1' }],
          pagination: { total: 1, page: 1, limit: 20, totalPages: 1 },
        },
      });
    });

    it('stats controller throws AppError(401) when !req.user', async () => {
      const req = {} as Request;
      const res = mockRes();
      await expect(statsController.getStats(req, res)).rejects.toThrow('Not authenticated');
    });

    it('integration controller puts warning inside data and strips accessToken', async () => {
      vi.spyOn(integrationService, 'linkIntegration').mockResolvedValue({
        id: 'int-1',
        platform: 'github',
        username: 'octocat',
        accessToken: 'should-strip',
        _warning: 'Sync queued successfully in the background',
      } as any);
      const req = {
        user: { id: 'u1' },
        body: { platform: 'github', username: 'octocat', accessToken: 'tok' },
      } as unknown as Request;
      const res = mockRes();

      await integrationController.linkIntegration(req, res);
      expect(res.statusCode).toBe(201);
      expect(res.body.success).toBe(true);
      expect(res.body.data.warning).toBe('Sync queued successfully in the background');
      expect(res.body.data.accessToken).toBeUndefined();
    });
  });
});

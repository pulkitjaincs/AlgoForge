import { describe, it, expect, vi, beforeEach } from 'vitest';
import axios from 'axios';
import { apiClient, resetCsrfToken } from '../api/client';
import { notificationsApi } from '../api/notifications';
import { topicsApi } from '../api/topics';

vi.mock('sonner', () => ({
  toast: {
    error: vi.fn(),
    success: vi.fn(),
    warning: vi.fn(),
    info: vi.fn(),
  },
}));

describe('apiClient unwrap, single-flight 401 refresh mutex, and CSRF lock', () => {
  beforeEach(() => {
    resetCsrfToken();
    vi.restoreAllMocks();
  });

  it('unwraps { success: true, data } responses cleanly', async () => {
    const mockAdapter = vi.fn(async (config) => ({
      data: { success: true, data: { total: 42, solved: 10, progress: 24 } },
      status: 200,
      statusText: 'OK',
      headers: {},
      config,
    }));

    const originalAdapter = apiClient.defaults.adapter;
    apiClient.defaults.adapter = mockAdapter as any;

    try {
      const stats = await topicsApi.getStats();
      expect(stats).toEqual({ total: 42, solved: 10, progress: 24 });
    } finally {
      apiClient.defaults.adapter = originalAdapter;
    }
  });

  it('returns notifications payload directly without double-unwrapping', async () => {
    const mockAdapter = vi.fn(async (config) => ({
      data: {
        success: true,
        data: {
          notifications: [{ id: 'n1', title: 'Sync Done', message: 'OK', type: 'info', isRead: false, createdAt: '2026-01-01T00:00:00Z' }],
          unreadCount: 1,
        },
      },
      status: 200,
      statusText: 'OK',
      headers: {},
      config,
    }));

    const originalAdapter = apiClient.defaults.adapter;
    apiClient.defaults.adapter = mockAdapter as any;

    try {
      const res = await notificationsApi.getAll();
      expect(res.unreadCount).toBe(1);
      expect(res.notifications).toHaveLength(1);
      expect(res.notifications[0].id).toBe('n1');
    } finally {
      apiClient.defaults.adapter = originalAdapter;
    }
  });

  it('deduplicates concurrent 401 refresh calls via single-flight mutex and retries requests', async () => {
    let refreshed = false;
    const refreshSpy = vi.spyOn(axios, 'post').mockImplementation(async (url) => {
      if (String(url).includes('/auth/refresh')) {
        await new Promise((r) => setTimeout(r, 15));
        refreshed = true;
        return { data: { success: true } } as any;
      }
      throw new Error(`Unexpected axios.post: ${url}`);
    });

    const mockAdapter = vi.fn(async (config) => {
      if (!refreshed) {
        const err: any = new Error('Unauthorized');
        err.config = config;
        err.response = { status: 401, data: { error: 'Token expired' } };
        throw err;
      }
      return {
        data: { success: true, data: { ok: config.url } },
        status: 200,
        statusText: 'OK',
        headers: {},
        config,
      };
    });

    const originalAdapter = apiClient.defaults.adapter;
    apiClient.defaults.adapter = mockAdapter as any;

    try {
      const [r1, r2, r3] = await Promise.all([
        apiClient.get('/analytics/summary'),
        apiClient.get('/analytics/heatmap'),
        apiClient.get('/topics/stats'),
      ]);

      expect(refreshSpy).toHaveBeenCalledTimes(1);
      expect(r1).toEqual({ ok: '/analytics/summary' });
      expect(r2).toEqual({ ok: '/analytics/heatmap' });
      expect(r3).toEqual({ ok: '/topics/stats' });
    } finally {
      apiClient.defaults.adapter = originalAdapter;
    }
  });

  it('coalesces concurrent CSRF token fetches and attaches x-csrf-token header on mutations', async () => {
    const csrfSpy = vi.spyOn(axios, 'get').mockImplementation(async (url) => {
      if (String(url).includes('/csrf-token')) {
        await new Promise((r) => setTimeout(r, 15));
        return { data: { token: 'csrf-test-token' } } as any;
      }
      throw new Error(`Unexpected axios.get: ${url}`);
    });

    const mockAdapter = vi.fn(async (config) => ({
      data: { success: true, data: { tokenSeen: config.headers?.['x-csrf-token'] } },
      status: 200,
      statusText: 'OK',
      headers: {},
      config,
    }));

    const originalAdapter = apiClient.defaults.adapter;
    apiClient.defaults.adapter = mockAdapter as any;

    try {
      const [a, b] = await Promise.all([
        apiClient.post('/topics', { title: 'Arrays' }),
        apiClient.post('/topics', { title: 'Graphs' }),
      ]);

      expect(csrfSpy).toHaveBeenCalledTimes(1);
      expect(a).toEqual({ tokenSeen: 'csrf-test-token' });
      expect(b).toEqual({ tokenSeen: 'csrf-test-token' });
    } finally {
      apiClient.defaults.adapter = originalAdapter;
    }
  });
});

import { apiClient } from './client';
import { IntegrationPlatform } from '@algoforge/shared';

export interface Integration {
  id: string;
  userId: string;
  platform: IntegrationPlatform;
  username: string;
  solvedCount: number;
  rating: number;
  maxRating: number;
  contributions: number;
  tier?: string | null;
  syncStatus?: 'IDLE' | 'SYNCING' | 'SUCCESS' | 'ERROR' | string;
  lastSyncError?: string | null;
  circuitState?: 'CLOSED' | 'OPEN' | 'HALF_OPEN' | string | null;
  lastSyncedAt: string | null;
  warning?: string;
}

export interface IntegrationHeatmapItem {
  date: string;
  count: number;
  platforms?: Record<string, number>;
}

export interface SyncProgressEvent {
  type: 'progress' | 'complete' | 'error';
  platform?: string;
  percent?: number;
  message?: string;
  integrations?: Integration[];
  heatmap?: IntegrationHeatmapItem[];
}

export interface SyncDispatchResponse {
  jobId?: string;
  status?: string;
  message?: string;
  nextAllowedSyncAt?: string | null;
}

export const integrationsApi = {
  getIntegrations: (): Promise<Integration[]> => apiClient.get('/integrations'),
  linkIntegration: (
    platform: IntegrationPlatform,
    username: string,
    accessToken?: string
  ): Promise<Integration> =>
    apiClient.post('/integrations', { platform, username, accessToken }),
  unlinkIntegration: (platform: IntegrationPlatform): Promise<void> =>
    apiClient.delete(`/integrations/${platform}`),
  syncIntegrations: (): Promise<SyncDispatchResponse> =>
    apiClient.post('/integrations/sync'),
  getIntegrationHeatmap: (): Promise<IntegrationHeatmapItem[]> =>
    apiClient.get('/integrations/heatmap'),
  streamSync: async (
    onProgress: (event: SyncProgressEvent) => void
  ): Promise<{ integrations: Integration[]; heatmap: IntegrationHeatmapItem[] }> => {
    const response = await fetch('/api/v1/integrations/sync/stream', {
      credentials: 'include',
      headers: {
        Accept: 'text/event-stream',
      },
    });

    if (!response.ok) {
      let errMessage = 'Failed to start sync stream';
      try {
        const errJson = await response.json();
        errMessage = errJson.error || errJson.message || errMessage;
      } catch {
        // use default
      }
      throw new Error(errMessage);
    }

    const reader = response.body?.getReader();
    if (!reader) throw new Error('Response body is not readable');

    const decoder = new TextDecoder();
    let buffer = '';
    let result: any = null;

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;

      buffer += decoder.decode(value, { stream: true }).replace(/\r\n/g, '\n');
      const frames = buffer.split('\n\n');
      buffer = frames.pop() || '';

      for (const frame of frames) {
        const dataLines = frame
          .split('\n')
          .filter((l) => l.startsWith('data:'))
          .map((l) => l.slice(5).trim());
        if (dataLines.length === 0) continue;

        const payloadStr = dataLines.join('\n');
        try {
          const parsed: SyncProgressEvent = JSON.parse(payloadStr);
          onProgress(parsed);
          if (parsed.type === 'complete') {
            result = parsed;
          } else if (parsed.type === 'error') {
            throw new Error(parsed.message || 'Platform sync failed');
          }
        } catch (e: any) {
          if (e.message && !e.message.includes('JSON')) {
            throw e;
          }
        }
      }
    }

    if (result) {
      return { integrations: result.integrations, heatmap: result.heatmap };
    }

    const [integrations, heatmap] = await Promise.all([
      integrationsApi.getIntegrations(),
      integrationsApi.getIntegrationHeatmap(),
    ]);
    return { integrations, heatmap };
  },
};

import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  integrationsApi,
  Integration,
  IntegrationHeatmapItem,
} from '../api/integrations';
import { extractApiError } from '../api/client';
import { IntegrationPlatform } from '@algoforge/shared';
import { useUIStore } from '../store/useUIStore';
import { toast } from 'sonner';

export const useIntegrations = () => {
  return useQuery<Integration[]>({
    queryKey: ['integrations'],
    queryFn: integrationsApi.getIntegrations,
  });
};

export const useLinkIntegration = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      platform,
      username,
      accessToken,
    }: {
      platform: IntegrationPlatform;
      username: string;
      accessToken?: string;
    }) => integrationsApi.linkIntegration(platform, username, accessToken),
    onSuccess: (res: any) => {
      const warning = res?.warning || res?._message;
      if (warning) {
        toast.warning(
          `Account linked, but stats couldn't be fetched (${warning}). Use "Sync All" to retry.`
        );
      } else {
        toast.success('Platform linked successfully');
      }
      queryClient.invalidateQueries({ queryKey: ['integrations'] });
      queryClient.invalidateQueries({ queryKey: ['integration-heatmap'] });
      queryClient.invalidateQueries({ queryKey: ['analytics'] });
      queryClient.invalidateQueries({ queryKey: ['contests', 'user-ratings'] });
    },
  });
};

export const useUnlinkIntegration = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (platform: IntegrationPlatform) =>
      integrationsApi.unlinkIntegration(platform),
    onSuccess: (_, platform) => {
      toast.success(`Unlinked ${platform}`);
      queryClient.invalidateQueries({ queryKey: ['integrations'] });
      queryClient.invalidateQueries({ queryKey: ['integration-heatmap'] });
      queryClient.invalidateQueries({ queryKey: ['analytics'] });
      queryClient.invalidateQueries({ queryKey: ['contests', 'user-ratings'] });
    },
  });
};

export type { SyncProgressState as SyncState } from '../store/useUIStore';

export const useSyncIntegrations = () => {
  const queryClient = useQueryClient();
  const syncState = useUIStore((s) => s.syncState);
  const setSyncState = useUIStore((s) => s.setSyncState);
  const [nextAllowedSyncAt, setNextAllowedSyncAt] = useState<string | null>(null);

  const startSync = async () => {
    if (syncState.isSyncing) return;

    setSyncState({
      isSyncing: true,
      percent: 5,
      message: 'Queueing platform sync job...',
      isComplete: false,
      error: null,
      jobId: null,
    });

    try {
      const res = await integrationsApi.syncIntegrations();
      if (res?.nextAllowedSyncAt) {
        setNextAllowedSyncAt(res.nextAllowedSyncAt);
      }

      if (res?.jobId) {
        setSyncState((prev) => ({
          ...prev,
          jobId: res.jobId || null,
          percent: Math.max(prev.percent, 12),
          message: res.message || 'Sync queued. Live telemetry active...',
        }));
        queryClient.invalidateQueries({ queryKey: ['jobs'] });
      } else {
        // Immediate sync response fallback
        await Promise.all([
          queryClient.invalidateQueries({ queryKey: ['integrations'] }),
          queryClient.invalidateQueries({ queryKey: ['integration-heatmap'] }),
          queryClient.invalidateQueries({ queryKey: ['analytics'] }),
          queryClient.invalidateQueries({ queryKey: ['contests', 'user-ratings'] }),
        ]);
        setSyncState({
          isSyncing: false,
          percent: 100,
          message: 'All platforms synchronized!',
          isComplete: true,
          error: null,
          jobId: null,
        });
        toast.success('All platforms synchronized!');
        setTimeout(() => {
          setSyncState((prev) => ({ ...prev, isComplete: false }));
        }, 3500);
      }
    } catch (err: any) {
      const message = extractApiError(err, 'Platform sync failed');
      setSyncState({
        isSyncing: false,
        percent: 0,
        message: '',
        isComplete: false,
        error: message,
        jobId: null,
      });
    }
  };

  return {
    syncState,
    startSync,
    isPending: syncState.isSyncing,
    nextAllowedSyncAt,
  };
};

export const useIntegrationHeatmap = () => {
  return useQuery<IntegrationHeatmapItem[]>({
    queryKey: ['integration-heatmap'],
    queryFn: integrationsApi.getIntegrationHeatmap,
  });
};

import { useEffect, useRef } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { EVENT_TYPES, createEventStream, parseEventStreamPayload } from '../api/events';
import { useUIStore } from '../store/useUIStore';
import { NotificationsResponse } from '../api/notifications';
import { exportApi } from '../api/export';

export function useEventStream(enabled: boolean = true) {
  const queryClient = useQueryClient();
  const setSyncState = useUIStore((s) => s.setSyncState);
  const reconnectAttemptRef = useRef(0);

  useEffect(() => {
    if (!enabled) return;

    let es: EventSource | null = null;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
    let isDisposed = false;

    const connect = () => {
      if (isDisposed) return;

      es = createEventStream();

      es.onopen = () => {
        reconnectAttemptRef.current = 0;
      };

      const handleEvent = (rawEvent: MessageEvent) => {
        const payload = parseEventStreamPayload(rawEvent.data);
        if (!payload) return;

        switch (payload.type) {
          case 'sync:progress': {
            setSyncState({
              isSyncing: true,
              jobId: payload.jobId,
              percent: payload.percent,
              message: payload.message || `Syncing ${payload.platform || 'platforms'}...`,
              isComplete: false,
              error: null,
            });
            break;
          }

          case 'sync:complete': {
            const hasFailures = (payload.failedPlatforms?.length || 0) > 0;
            setSyncState({
              isSyncing: false,
              jobId: payload.jobId,
              percent: 100,
              message: hasFailures
                ? `Synced ${payload.successCount} platform(s) with ${payload.failedPlatforms!.length} warning(s)`
                : 'All platforms synchronized!',
              isComplete: true,
              error: null,
            });
            queryClient.invalidateQueries({ queryKey: ['integrations'] });
            queryClient.invalidateQueries({ queryKey: ['integration-heatmap'] });
            queryClient.invalidateQueries({ queryKey: ['analytics'] });
            queryClient.invalidateQueries({ queryKey: ['contests', 'user-ratings'] });
            queryClient.invalidateQueries({ queryKey: ['jobs'] });

            if (hasFailures) {
              toast.warning(`Synced ${payload.successCount} platform(s); some failed.`);
            } else {
              toast.success('All platforms synchronized!');
            }

            setTimeout(() => {
              setSyncState((prev) => ({ ...prev, isComplete: false }));
            }, 3500);
            break;
          }

          case 'clone:complete': {
            queryClient.invalidateQueries({ queryKey: ['topics'] });
            queryClient.invalidateQueries({ queryKey: ['topicStats'] });
            queryClient.invalidateQueries({ queryKey: ['analytics'] });
            queryClient.invalidateQueries({ queryKey: ['sheets'] });
            queryClient.invalidateQueries({ queryKey: ['jobs'] });
            toast.success(
              `Cloned "${payload.title}" (${payload.topicsCreated} topics, ${payload.questionsCreated} problems)`
            );
            break;
          }

          case 'export:ready': {
            queryClient.invalidateQueries({ queryKey: ['jobs'] });
            queryClient.invalidateQueries({ queryKey: ['notifications'] });
            toast.success(`Export ready: ${payload.fileName}`, {
              action: {
                label: 'Download',
                onClick: () => {
                  exportApi.downloadExport(payload.exportId, payload.fileName, payload.format);
                },
              },
            });
            break;
          }

          case 'notification:new': {
            queryClient.setQueryData<NotificationsResponse>(['notifications'], (old) => {
              const newNotif = {
                ...payload.notification,
                isRead: false,
              };
              if (!old) {
                return { notifications: [newNotif], unreadCount: 1 };
              }
              const exists = old.notifications.some((n) => n.id === newNotif.id);
              if (exists) return old;
              return {
                notifications: [newNotif, ...old.notifications].slice(0, 50),
                unreadCount: (old.unreadCount || 0) + 1,
              };
            });
            break;
          }

          case 'job:update': {
            queryClient.invalidateQueries({ queryKey: ['jobs'] });
            if (payload.status === 'FAILED' && payload.jobType === 'platform-sync') {
              setSyncState({
                isSyncing: false,
                jobId: payload.jobId,
                percent: 0,
                message: '',
                isComplete: false,
                error: payload.error || 'Platform sync failed',
              });
            }
            break;
          }
        }
      };

      EVENT_TYPES.forEach((evtType) => {
        es?.addEventListener(evtType, handleEvent as EventListener);
      });
      es.onmessage = handleEvent;

      es.onerror = () => {
        es?.close();
        es = null;
        if (isDisposed) return;

        const attempt = reconnectAttemptRef.current;
        reconnectAttemptRef.current = Math.min(attempt + 1, 6);
        const delayMs = Math.min(30000, 1000 * Math.pow(2, attempt)) + Math.floor(Math.random() * 500);
        reconnectTimer = setTimeout(connect, delayMs);
      };
    };

    connect();

    return () => {
      isDisposed = true;
      if (reconnectTimer) clearTimeout(reconnectTimer);
      es?.close();
    };
  }, [enabled, queryClient, setSyncState]);
}

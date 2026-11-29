import { EventStreamPayload, EventStreamType } from '@algoforge/shared';

export const EVENT_TYPES: EventStreamType[] = [
  'sync:progress',
  'sync:complete',
  'clone:complete',
  'export:ready',
  'notification:new',
  'job:update',
];

export function createEventStream(): EventSource {
  return new EventSource('/api/v1/events/stream', { withCredentials: true });
}

export function parseEventStreamPayload(raw: string): EventStreamPayload | null {
  try {
    return JSON.parse(raw) as EventStreamPayload;
  } catch {
    return null;
  }
}

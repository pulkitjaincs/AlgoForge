import { apiClient } from './client';

export interface NotificationItem {
  id: string;
  title: string;
  message: string;
  type: 'info' | 'success' | 'warning' | 'error' | string;
  link?: string | null;
  isRead: boolean;
  createdAt: string;
}

export interface NotificationsResponse {
  notifications: NotificationItem[];
  unreadCount: number;
}

export const notificationsApi = {
  getAll: (): Promise<NotificationsResponse> => apiClient.get('/notifications'),
  markAsRead: (notificationIds: string[]): Promise<{ success?: boolean }> =>
    apiClient.post('/notifications/read', { notificationIds }),
  markAllAsRead: (): Promise<{ success?: boolean }> =>
    apiClient.post('/notifications/read-all'),
};

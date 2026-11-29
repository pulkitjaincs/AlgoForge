import { apiClient } from './client';
import { Topic } from '@algoforge/shared';

export interface TopicStats {
  total: number;
  solved: number;
  progress: number;
}

export const topicsApi = {
  getStats: (): Promise<TopicStats> => apiClient.get('/topics/stats'),
  getAll: (queryStr: string = ''): Promise<Topic[]> =>
    apiClient.get(`/topics${queryStr ? `?${queryStr}` : ''}`),
  create: (data: { title: string; description?: string }): Promise<Topic> =>
    apiClient.post('/topics', data),
  update: (id: string, data: { title?: string; description?: string; status?: string }): Promise<Topic> =>
    apiClient.put(`/topics/${id}`, data),
  delete: (id: string): Promise<void> => apiClient.delete(`/topics/${id}`),
  reorder: (data: { orderedIds: string[] }): Promise<void> =>
    apiClient.put('/topics/reorder', data),
  resetProgress: (): Promise<void> => apiClient.post('/topics/reset-progress'),
};

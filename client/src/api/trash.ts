import { apiClient } from './client';

export interface TrashItem {
  id: string;
  title: string;
  type: 'topic' | 'subtopic' | 'question';
  deletedAt: string;
  [key: string]: any;
}

export const trashApi = {
  getTrash: (): Promise<TrashItem[]> => apiClient.get('/trash'),
  restore: (id: string, type: 'topic' | 'subtopic' | 'question' | string): Promise<any> =>
    apiClient.patch(`/trash/${id}/restore`, { type }),
  permanentDelete: (id: string, type: 'topic' | 'subtopic' | 'question' | string): Promise<any> =>
    apiClient.delete(`/trash/${id}`, { data: { type } }),
  emptyTrash: (): Promise<any> => apiClient.post('/trash/empty'),
  restoreAll: (): Promise<any> => apiClient.post('/trash/restore-all'),
};

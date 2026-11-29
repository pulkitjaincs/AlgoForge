import { apiClient } from './client';

export interface BackgroundJobItem {
  id: string;
  queue: string;
  jobType: string;
  status: 'PENDING' | 'ACTIVE' | 'COMPLETED' | 'FAILED' | string;
  progress: number;
  meta?: Record<string, any> | null;
  error?: string | null;
  createdAt: string;
  updatedAt: string;
  completedAt?: string | null;
}

export const jobsApi = {
  list: (): Promise<BackgroundJobItem[]> => apiClient.get('/jobs'),
  retry: (jobId: string): Promise<BackgroundJobItem> => apiClient.post(`/jobs/${encodeURIComponent(jobId)}/retry`),
};

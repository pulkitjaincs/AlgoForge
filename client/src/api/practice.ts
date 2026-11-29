import { apiClient } from './client';

export const practiceApi = {
  getDailyPlan: (pattern?: string): Promise<any> =>
    apiClient.get('/practice/daily', { params: pattern ? { pattern } : undefined }),
};

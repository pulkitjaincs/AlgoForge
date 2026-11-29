import { apiClient } from './client';

export interface ReviewForecastDay {
  date: string;
  dueCount: number;
}

export interface ReviewStats {
  dueCount: number;
  reviewedToday?: number;
  retentionRate?: number;
  lapsesCount?: number;
  upcoming7d?: number;
  [key: string]: any;
}

export const reviewApi = {
  getQueue: (): Promise<any[]> => apiClient.get('/review/queue'),
  getStats: (): Promise<ReviewStats> => apiClient.get('/review/stats'),
  getForecast: (days = 14): Promise<ReviewForecastDay[]> =>
    apiClient.get('/review/forecast', { params: { days } }),
};

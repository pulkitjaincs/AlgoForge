import { apiClient } from './client';

export interface PatternDiagnostic {
  pattern: string;
  attempts: number;
  solved: number;
  accuracy: number;
  avgDurationSeconds: number | null;
  weaknessScore: number;
  lastPracticedAt: string | null;
}

export interface ReadinessScore {
  score: number;
  tier: string;
  breakdown: {
    coverage: number;
    retention: number;
    consistency: number;
    hardReadiness: number;
  };
  recommendations?: string[];
}

export interface DualStreaks {
  solveStreak: number;
  revisionStreak: number;
  maxSolveStreak?: number;
  maxRevisionStreak: number;
}

export const analyticsApi = {
  getSummary: (platforms?: string[]): Promise<any> => {
    const query = platforms && platforms.length > 0 ? `?platforms=${platforms.join(',')}` : '';
    return apiClient.get(`/analytics/summary${query}`);
  },
  getHeatmap: (year?: number): Promise<any> =>
    apiClient.get(year ? `/analytics/heatmap?year=${year}` : '/analytics/heatmap'),
  getTopicMastery: (): Promise<any> => apiClient.get('/analytics/topic-mastery'),
  getWeakAreas: (): Promise<any> => apiClient.get('/analytics/weak-areas'),
  getVelocity: (period: string = 'weekly', platforms?: string[]): Promise<any> => {
    const q = platforms && platforms.length > 0 ? `&platforms=${platforms.join(',')}` : '';
    return apiClient.get(`/analytics/velocity?period=${period}${q}`);
  },
  getDiagnostics: (): Promise<PatternDiagnostic[]> => apiClient.get('/analytics/diagnostics'),
  getReadiness: (): Promise<ReadinessScore> => apiClient.get('/analytics/readiness'),
  getStreaks: (): Promise<DualStreaks> => apiClient.get('/analytics/streaks'),
};

import { useQuery } from '@tanstack/react-query';
import {
  analyticsApi,
  PatternDiagnostic,
  ReadinessScore,
  DualStreaks,
} from '../api/analytics';

export const useAnalyticsSummary = (platforms?: string[]) => {
  return useQuery({
    queryKey: ['analytics', 'summary', platforms],
    queryFn: () => analyticsApi.getSummary(platforms),
  });
};

export const useAnalyticsHeatmap = (year?: number) => {
  return useQuery({
    queryKey: ['analytics', 'heatmap', year || 'all'],
    queryFn: () => analyticsApi.getHeatmap(year),
  });
};

export const useTopicMastery = () => {
  return useQuery({
    queryKey: ['analytics', 'topic-mastery'],
    queryFn: analyticsApi.getTopicMastery,
  });
};

export const useWeakAreas = () => {
  return useQuery({
    queryKey: ['analytics', 'weak-areas'],
    queryFn: analyticsApi.getWeakAreas,
  });
};

export const useVelocity = (period: string = 'weekly', platforms?: string[]) => {
  return useQuery({
    queryKey: ['analytics', 'velocity', period, platforms],
    queryFn: () => analyticsApi.getVelocity(period, platforms),
  });
};

export const useDiagnostics = () => {
  return useQuery<PatternDiagnostic[]>({
    queryKey: ['analytics', 'diagnostics'],
    queryFn: analyticsApi.getDiagnostics,
  });
};

export const useReadiness = () => {
  return useQuery<ReadinessScore>({
    queryKey: ['analytics', 'readiness'],
    queryFn: analyticsApi.getReadiness,
  });
};

export const useStreaks = () => {
  return useQuery<DualStreaks>({
    queryKey: ['analytics', 'streaks'],
    queryFn: analyticsApi.getStreaks,
  });
};

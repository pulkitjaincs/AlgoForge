import { useQuery } from '@tanstack/react-query';
import { practiceApi } from '../api/practice';

export const useDailyPlan = (pattern?: string) => {
  return useQuery({
    queryKey: ['practice', 'daily', pattern || 'all'],
    queryFn: () => practiceApi.getDailyPlan(pattern),
  });
};

import { useQuery } from '@tanstack/react-query';
import { reviewApi, ReviewForecastDay, ReviewStats } from '../api/review';

export const useReviewQueue = () => {
  return useQuery({
    queryKey: ['review', 'queue'],
    queryFn: reviewApi.getQueue,
  });
};

export const useReviewStats = () => {
  return useQuery<ReviewStats>({
    queryKey: ['review', 'stats'],
    queryFn: reviewApi.getStats,
  });
};

export const useReviewForecast = (days = 14) => {
  return useQuery<ReviewForecastDay[]>({
    queryKey: ['review', 'forecast', days],
    queryFn: () => reviewApi.getForecast(days),
  });
};

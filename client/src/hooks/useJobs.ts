import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { jobsApi, BackgroundJobItem } from '../api/jobs';
import { toast } from 'sonner';

export const useJobs = (enabled = true) => {
  return useQuery<BackgroundJobItem[]>({
    queryKey: ['jobs'],
    queryFn: jobsApi.list,
    enabled,
    staleTime: 30_000,
  });
};

export const useRetryJob = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (jobId: string) => jobsApi.retry(jobId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['jobs'] });
      toast.success('Job re-queued');
    },
  });
};

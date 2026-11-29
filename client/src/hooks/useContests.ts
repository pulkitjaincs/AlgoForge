import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  getContests,
  getUserContestRatings,
  addContestReminder,
  removeContestReminder,
  Contest,
  UserContestRating,
} from '../api/contests';
import { ContestReminderInput } from '@algoforge/shared';
import { toast } from 'sonner';

export const useContests = (platform?: string, status?: string) => {
  return useQuery<Contest[]>({
    queryKey: ['contests', platform || 'all', status || 'all'],
    queryFn: () => getContests(platform, status),
    staleTime: 5 * 60 * 1000,
    refetchInterval: 60 * 1000,
  });
};

export const useUserContestRatings = () => {
  return useQuery<UserContestRating[]>({
    queryKey: ['contests', 'user-ratings'],
    queryFn: getUserContestRatings,
    staleTime: 10 * 60 * 1000,
  });
};

export const useAddContestReminder = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      contestId,
      data,
    }: {
      contestId: string;
      data: ContestReminderInput;
    }) => addContestReminder(contestId, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['contests'] });
      toast.success('Contest reminder enabled');
    },
  });
};

export const useRemoveContestReminder = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (contestId: string) => removeContestReminder(contestId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['contests'] });
      toast.success('Contest reminder removed');
    },
  });
};

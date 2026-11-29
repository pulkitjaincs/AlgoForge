import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { groupsApi, LeaderboardParams } from '../api/groups';
import { CreateChallengeInput } from '@algoforge/shared';
import { toast } from 'sonner';

export const useMyGroups = () => {
  return useQuery({
    queryKey: ['groups'],
    queryFn: () => groupsApi.getMyGroups(),
  });
};

export const useGroupDetail = (id: string) => {
  return useQuery({
    queryKey: ['group', id],
    queryFn: () => groupsApi.getGroup(id),
    enabled: !!id,
  });
};

export const useCreateGroup = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (data: { name: string }) => groupsApi.createGroup(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['groups'] });
    },
  });
};

export const useJoinGroup = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (data: { inviteCode: string }) => groupsApi.joinGroup(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['groups'] });
    },
  });
};

export const useLeaveGroup = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: groupsApi.leaveGroup,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['groups'] });
    },
  });
};

export const useLeaderboard = (groupId: string, params?: LeaderboardParams) => {
  return useQuery({
    queryKey: ['groups', groupId, 'leaderboard', params || {}],
    queryFn: () => groupsApi.getLeaderboard(groupId, params),
    enabled: !!groupId,
  });
};

export const useGroupFeed = (groupId: string) => {
  return useQuery({
    queryKey: ['groups', groupId, 'feed'],
    queryFn: () => groupsApi.getFeed(groupId),
    enabled: !!groupId,
  });
};

export const useCreateChallenge = (groupId: string) => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (data: CreateChallengeInput) => groupsApi.createChallenge(groupId, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['group', groupId] });
      queryClient.invalidateQueries({ queryKey: ['groups', groupId, 'feed'] });
      toast.success('Group challenge created');
    },
  });
};

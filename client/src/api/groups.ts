import { apiClient } from './client';
import { CreateChallengeInput } from '@algoforge/shared';

export interface LeaderboardParams {
  window?: '7d' | '30d' | 'all';
  source?: 'combined' | 'local';
}

export const groupsApi = {
  createGroup: (data: { name: string }): Promise<any> => apiClient.post('/groups', data),
  joinGroup: (data: { inviteCode: string }): Promise<any> => apiClient.post('/groups/join', data),
  getMyGroups: (): Promise<any[]> => apiClient.get('/groups'),
  getGroup: (id: string): Promise<any> => apiClient.get(`/groups/${id}`),
  leaveGroup: (id: string): Promise<any> => apiClient.delete(`/groups/${id}/leave`),
  getLeaderboard: (id: string, params?: LeaderboardParams): Promise<any> =>
    apiClient.get(`/groups/${id}/leaderboard`, { params }),
  getFeed: (id: string): Promise<any[]> => apiClient.get(`/groups/${id}/feed`),
  createChallenge: (id: string, data: CreateChallengeInput): Promise<any> =>
    apiClient.post(`/groups/${id}/challenges`, data),
};

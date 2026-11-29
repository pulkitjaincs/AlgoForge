import { apiClient } from './client';
import { ContestReminderInput } from '@algoforge/shared';

export interface Contest {
  id: string;
  title: string;
  platform: 'leetcode' | 'codeforces' | 'codechef' | 'atcoder' | string;
  url: string;
  startTime: string; // ISO string
  durationSeconds: number;
  status: 'UPCOMING' | 'LIVE' | 'COMPLETED';
  hasReminder?: boolean;
}

export interface UserContestRating {
  platform: string;
  username: string;
  rating: number;
  maxRating: number;
  tier: string | null;
  lastSyncedAt: string | null;
}

export const getContests = async (platform?: string, status?: string): Promise<Contest[]> => {
  const params: Record<string, string> = {};
  if (platform && platform !== 'all') params.platform = platform;
  if (status && status !== 'all') params.status = status;
  return apiClient.get('/contests', { params });
};

export const getUserContestRatings = async (): Promise<UserContestRating[]> => {
  return apiClient.get('/contests/ratings');
};

export const addContestReminder = async (
  contestId: string,
  data: ContestReminderInput
): Promise<any> => {
  return apiClient.post(`/contests/${encodeURIComponent(contestId)}/remind`, data);
};

export const removeContestReminder = async (contestId: string): Promise<void> => {
  return apiClient.delete(`/contests/${encodeURIComponent(contestId)}/remind`);
};

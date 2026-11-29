import {
  UpdateProfileInput,
  UpdateEmailInput,
  UpdatePasswordInput,
  UpdatePreferencesInput,
} from '@algoforge/shared';
import { apiClient } from './client';

export interface PublicProfile {
  id: string;
  name: string;
  username: string | null;
  bio: string | null;
  headline?: string | null;
  avatarUrl: string | null;
  createdAt: string;
  defaultHeatmapRange: string;
  heatmap: Array<{ date: string; count: number }>;
  stats: {
    solvedQuestions: number;
    sheetSolved?: number;
    platformSolved?: number;
    solveStreak?: number;
    revisionStreak?: number;
    [key: string]: any;
  };
  difficultyBreakdown?: Record<string, number>;
  topicMastery?: Array<{ topic: string; mastery: number; total: number; solved: number }>;
  pinnedSheets?: Array<{ id: string; title: string; description?: string; questionCount?: number }>;
  ratingHistory?: Array<{
    platform: string;
    contestName: string;
    rating: number;
    rank?: number;
    recordedAt: string;
  }>;
  integrations: Array<{
    platform: string;
    username: string;
    solvedCount: number;
    rating: number;
    maxRating: number;
    tier: string | null;
    contributions: number;
    activityData: any;
  }>;
}

export const usersApi = {
  getPublicProfile: (username: string): Promise<PublicProfile> =>
    apiClient.get(`/users/${encodeURIComponent(username)}/profile`),
  checkUsername: (username: string): Promise<{ available: boolean }> =>
    apiClient.get('/users/check-username', { params: { username } }),
  updateProfile: (data: UpdateProfileInput) => apiClient.patch('/users/me/profile', data),
  updateEmail: (data: UpdateEmailInput) => apiClient.patch('/users/me/email', data),
  updatePassword: (data: UpdatePasswordInput) => apiClient.patch('/users/me/password', data),
  updatePreferences: (data: UpdatePreferencesInput) =>
    apiClient.patch('/users/me/preferences', data),
  getCardSvgUrl: (username: string) =>
    `/api/v1/users/${encodeURIComponent(username)}/card.svg`,
};

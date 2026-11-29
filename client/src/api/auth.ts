import { apiClient, resetCsrfToken } from './client';
import { LoginInput, RegisterInput } from '@algoforge/shared';

export interface AuthUser {
  id: string;
  name: string;
  email: string;
  username?: string | null;
  bio?: string | null;
  avatarUrl?: string | null;
  isProfilePublic?: boolean;
  defaultHeatmapRange?: string;
  timezone?: string;
  autoSyncEnabled?: boolean;
  headline?: string | null;
  targetRole?: string | null;
  targetDate?: string | null;
  pinnedSheetIds?: string[];
  solveStreak?: number;
  revisionStreak?: number;
  maxRevisionStreak?: number;
  createdAt?: string;
}

export const authApi = {
  login: async (data: LoginInput): Promise<AuthUser> => {
    const res = await apiClient.post<any, AuthUser>('/auth/login', data);
    resetCsrfToken();
    return res;
  },
  register: async (data: RegisterInput): Promise<AuthUser> => {
    const res = await apiClient.post<any, AuthUser>('/auth/register', data);
    resetCsrfToken();
    return res;
  },
  logout: async (): Promise<void> => {
    await apiClient.post('/auth/logout');
    resetCsrfToken();
  },
  getMe: (): Promise<AuthUser> =>
    apiClient.get('/auth/me', { skipErrorToast: true } as any),
};

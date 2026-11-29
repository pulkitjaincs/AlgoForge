export interface AuthUser {
  id: string;
  name: string;
  email: string;
  username: string | null;
  avatarUrl: string | null;
  bio: string | null;
  isProfilePublic: boolean;
  defaultHeatmapRange: string;
  timezone: string;
  autoSyncEnabled: boolean;
  createdAt: Date | string;
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthUser;
      id?: string;
    }
  }
}

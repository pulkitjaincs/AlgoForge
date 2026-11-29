export interface PlatformRatingEntry {
  contestName: string;
  rating: number;
  rank?: number;
  recordedAt: Date | string;
}

export interface PlatformStats {
  platform?: string;
  username?: string;
  solvedCount: number;
  rating?: number;
  maxRating?: number;
  tier?: string | null;
  contributions?: number;
  activityData?: { date: string; count: number }[] | null;
  statsData?: {
    difficulty: {
      Basic?: number;
      Easy: number;
      Medium: number;
      Hard: number;
    };
  } | null;
  ratingHistory?: PlatformRatingEntry[];
}

import bcrypt from 'bcryptjs';
import { userRepository } from '../repositories/user.repository.js';
import { integrationRepository } from '../repositories/integration.repository.js';
import { tokenRepository } from '../repositories/token.repository.js';
import { UpdateProfileInput, UpdateEmailInput, UpdatePasswordInput, UpdatePreferencesInput } from '@algoforge/shared';
import { AppError } from '../utils/AppError.js';
import * as analyticsService from './analytics.service.js';
import { cache } from '../utils/cache.js';
import { prisma } from '../config/database.js';
import { Prisma } from '@prisma/client';

export interface PublicProfile {
  id: string;
  name: string;
  username: string | null;
  bio: string | null;
  headline: string | null;
  targetRole: string | null;
  avatarUrl: string | null;
  createdAt: Date;
  defaultHeatmapRange: string;
  solveStreak: number;
  revisionStreak: number;
  maxRevisionStreak: number;
  heatmap: Array<{ date: string; count: number }>;
  stats: {
    totalQuestions: number;
    solvedQuestions: number;
    platformSolved: number;
    localSolved: number;
    difficultyStats: { Easy: number; Medium: number; Hard: number; Basic: number };
    solvedByDifficulty: { Easy: number; Medium: number; Hard: number; Basic: number };
  };
  difficultyBreakdown: {
    platform: { Easy: number; Medium: number; Hard: number; Basic: number };
    local: { Easy: number; Medium: number; Hard: number; Basic: number };
  };
  topicMastery: analyticsService.TopicMastery[];
  pinnedSheets: Array<{
    id: string;
    title: string;
    description: string | null;
    cloneCount: number;
    createdAt: Date;
  }>;
  ratingHistory: Array<{
    platform: string;
    contestName: string;
    rating: number;
    rank: number | null;
    recordedAt: Date;
  }>;
  integrations: Array<{
    platform: string;
    username: string;
    solvedCount: number;
    rating: number;
    maxRating: number;
    tier: string | null;
    contributions: number;
    activityData: Prisma.JsonValue;
  }>;
}

const escapeXml = (str: string): string =>
  str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');

export const updateProfile = async (userId: string, data: UpdateProfileInput) => {
  const existingUser = await userRepository.findSafeById(userId);
  if (data.username) {
    const existing = await userRepository.findByUsername(data.username);
    if (existing && existing.id !== userId) {
      throw new AppError('Username already taken', 400);
    }
  }
  const updated = await userRepository.update(userId, data);
  await cache.invalidateTag(`user:${userId}:profile`);
  await cache.invalidateTag(`user:${userId}:session`);
  if (existingUser?.username) {
    await cache.invalidate(`public_profile:${existingUser.username.toLowerCase()}`, `profile_card_svg:${existingUser.username.toLowerCase()}`);
  }
  return updated;
};

export const updateEmail = async (userId: string, data: UpdateEmailInput) => {
  if (!data.currentPassword) {
    throw new AppError('Current password is required to update email', 400);
  }
  const user = await userRepository.findById(userId);
  if (!user) {
    throw new AppError('User not found', 404);
  }
  const isMatch = await bcrypt.compare(data.currentPassword, user.password);
  if (!isMatch) {
    throw new AppError('Incorrect current password', 400);
  }

  const normalizedEmail = data.email.trim().toLowerCase();
  const existing = await userRepository.findByEmail(normalizedEmail);
  if (existing && existing.id !== userId) {
    throw new AppError('Email already in use', 400);
  }

  const updated = await userRepository.update(userId, { email: normalizedEmail });
  await cache.invalidateTag(`user:${userId}:profile`);
  await cache.invalidateTag(`user:${userId}:session`);
  return updated;
};

export const updatePassword = async (userId: string, data: UpdatePasswordInput) => {
  const user = await userRepository.findById(userId);
  if (!user) {
    throw new AppError('User not found', 404);
  }

  const isMatch = await bcrypt.compare(data.currentPassword, user.password);
  if (!isMatch) {
    throw new AppError('Incorrect current password', 400);
  }

  const hashedPassword = await bcrypt.hash(data.newPassword, 12);
  const updated = await userRepository.update(userId, { password: hashedPassword });
  await tokenRepository.revokeAllUserTokens(userId);
  await cache.invalidateTag(`user:${userId}:session`);
  return updated;
};

export const updatePreferences = async (userId: string, data: UpdatePreferencesInput) => {
  const current = await userRepository.findSafeById(userId);
  if (!current) {
    throw new AppError('User not found', 404);
  }

  const existingConfig =
    current.showcaseConfig && typeof current.showcaseConfig === 'object' && !Array.isArray(current.showcaseConfig)
      ? (current.showcaseConfig as Record<string, unknown>)
      : {};

  const nextShowcaseConfig: Record<string, unknown> = {
    ...existingConfig,
    ...(data.uiPreferences ?? {}),
    ...(data.density ? { density: data.density } : {}),
  };

  const updateData: Prisma.UserUpdateInput = {
    ...(data.timezone !== undefined ? { timezone: data.timezone } : {}),
    ...(data.autoSyncEnabled !== undefined ? { autoSyncEnabled: data.autoSyncEnabled } : {}),
    ...(data.defaultHeatmapRange !== undefined ? { defaultHeatmapRange: data.defaultHeatmapRange } : {}),
    ...(data.uiPreferences !== undefined || data.density !== undefined
      ? { showcaseConfig: nextShowcaseConfig as Prisma.InputJsonValue }
      : {}),
  };

  const updated = await userRepository.update(userId, updateData);
  await cache.invalidateTag(`user:${userId}:profile`);
  await cache.invalidateTag(`user:${userId}:session`);
  return updated;
};

export const checkUsername = async (username: string) => {
  const existing = await userRepository.findByUsername(username);
  return { available: !existing };
};

export const getPublicProfile = async (username: string): Promise<PublicProfile> => {
  const cacheKey = `public_profile:${username.toLowerCase()}`;
  const cached = await cache.get<PublicProfile>(cacheKey);
  if (cached) return cached;

  const user = await userRepository.findByUsername(username);
  if (!user || !user.isProfilePublic) {
    throw new AppError('Profile not found or is private', 404);
  }

  const [heatmap, localSummary, topicMastery, integrations, pinnedSheets, ratingHistoryRows] = await Promise.all([
    analyticsService.getHeatmap(user.id),
    analyticsService.getSummary(user.id, ['local']),
    analyticsService.getTopicMastery(user.id),
    integrationRepository.findByUserId(user.id),
    user.pinnedSheetIds && user.pinnedSheetIds.length > 0
      ? prisma.sheet.findMany({
          where: { id: { in: user.pinnedSheetIds }, isPublic: true },
          select: { id: true, title: true, description: true, cloneCount: true, createdAt: true },
        })
      : Promise.resolve([]),
    prisma.ratingHistory.findMany({
      where: { integration: { userId: user.id } },
      orderBy: { recordedAt: 'asc' },
      take: 100,
      select: {
        contestName: true,
        rating: true,
        rank: true,
        recordedAt: true,
        integration: { select: { platform: true } },
      },
    }),
  ]);

  let platformSolved = 0;
  const platformDifficulty = { Easy: 0, Medium: 0, Hard: 0, Basic: 0 };

  for (const int of integrations) {
    if (int.platform !== 'github') {
      platformSolved += int.solvedCount;
    }
    const statsData = int.statsData as { difficulty?: Record<string, number> } | null;
    if (statsData?.difficulty) {
      platformDifficulty.Easy += statsData.difficulty.Easy || 0;
      platformDifficulty.Medium += statsData.difficulty.Medium || 0;
      platformDifficulty.Hard += statsData.difficulty.Hard || 0;
      platformDifficulty.Basic += statsData.difficulty.Basic || 0;
    }
  }

  const result: PublicProfile = {
    id: user.id,
    name: user.name,
    username: user.username,
    bio: user.bio,
    headline: user.headline,
    targetRole: user.targetRole,
    avatarUrl: user.avatarUrl,
    createdAt: user.createdAt,
    defaultHeatmapRange: user.defaultHeatmapRange,
    solveStreak: user.solveStreak,
    revisionStreak: user.revisionStreak,
    maxRevisionStreak: user.maxRevisionStreak,
    heatmap,
    stats: {
      totalQuestions: localSummary.totalQuestions,
      // Strict platform isolation on Public Profile Total Solved (AGENTS.md Rule 5)
      solvedQuestions: platformSolved,
      platformSolved,
      localSolved: localSummary.solvedQuestions,
      difficultyStats: localSummary.difficultyStats,
      solvedByDifficulty: platformDifficulty,
    },
    difficultyBreakdown: {
      platform: platformDifficulty,
      local: localSummary.solvedByDifficulty,
    },
    topicMastery,
    pinnedSheets,
    ratingHistory: ratingHistoryRows.map((r) => ({
      platform: r.integration.platform,
      contestName: r.contestName,
      rating: r.rating,
      rank: r.rank,
      recordedAt: r.recordedAt,
    })),
    integrations: integrations.map((int) => ({
      platform: int.platform,
      username: int.username,
      solvedCount: int.solvedCount,
      rating: int.rating,
      maxRating: int.maxRating,
      tier: int.tier,
      contributions: int.contributions,
      activityData: int.activityData,
    })),
  };

  await cache.setWithTag(cacheKey, `user:${user.id}:profile`, result, 300);
  return result;
};

export const getPublicProfileCardSvg = async (username: string): Promise<string> => {
  const cacheKey = `profile_card_svg:${username.toLowerCase()}`;
  const cached = await cache.get<string>(cacheKey);
  if (cached) return cached;

  const profile = await getPublicProfile(username);
  const displayName = escapeXml(profile.name || profile.username || 'AlgoForge User');
  const handle = escapeXml(`@${profile.username || username}`);
  const roleText = escapeXml(profile.headline || profile.targetRole || 'DSA & Competitive Programming');

  const topRatings = profile.integrations
    .filter((i) => i.platform !== 'github' && i.rating > 0)
    .slice(0, 3)
    .map((i) => `${escapeXml(i.platform.toUpperCase())}: ${i.rating}`)
    .join('  |  ');

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="495" height="195" viewBox="0 0 495 195" role="img" aria-label="${displayName} AlgoForge Stats">
  <rect width="495" height="195" rx="12" fill="#0f1218" stroke="#1e293b" stroke-width="1"/>
  <rect x="0" y="0" width="495" height="4" rx="2" fill="#3b82f6"/>
  <text x="24" y="38" fill="#f8fafc" font-family="Inter,Segoe UI,Arial,sans-serif" font-size="18" font-weight="700">${displayName}</text>
  <text x="24" y="58" fill="#3b82f6" font-family="JetBrains Mono,monospace" font-size="12">${handle}</text>
  <text x="24" y="76" fill="#94a3b8" font-family="Inter,Segoe UI,Arial,sans-serif" font-size="11">${roleText.slice(0, 64)}</text>

  <rect x="24" y="96" width="138" height="62" rx="8" fill="#161b24" stroke="#1e293b"/>
  <text x="36" y="116" fill="#94a3b8" font-family="Inter,sans-serif" font-size="11">Platform Solved</text>
  <text x="36" y="144" fill="#10b981" font-family="JetBrains Mono,monospace" font-size="22" font-weight="700">${profile.stats.platformSolved}</text>

  <rect x="178" y="96" width="138" height="62" rx="8" fill="#161b24" stroke="#1e293b"/>
  <text x="190" y="116" fill="#94a3b8" font-family="Inter,sans-serif" font-size="11">Sheet Solved</text>
  <text x="190" y="144" fill="#3b82f6" font-family="JetBrains Mono,monospace" font-size="22" font-weight="700">${profile.stats.localSolved}</text>

  <rect x="332" y="96" width="139" height="62" rx="8" fill="#161b24" stroke="#1e293b"/>
  <text x="344" y="116" fill="#94a3b8" font-family="Inter,sans-serif" font-size="11">Streaks (S / R)</text>
  <text x="344" y="144" fill="#f59e0b" font-family="JetBrains Mono,monospace" font-size="22" font-weight="700">${profile.solveStreak}d / ${profile.revisionStreak}d</text>

  <text x="24" y="178" fill="#64748b" font-family="JetBrains Mono,monospace" font-size="11">${topRatings || 'AlgoForge Verified Telemetry'}</text>
</svg>`;

  await cache.setWithTag(cacheKey, `user:${profile.id}:profile`, svg, 3600);
  return svg;
};

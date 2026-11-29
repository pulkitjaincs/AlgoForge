import { prisma } from '../config/database.js';
import { Prisma } from '@prisma/client';

export type LeaderboardWindow = '7d' | '30d' | 'all';
export type LeaderboardSource = 'combined' | 'local';

const DIFFICULTY_WEIGHTS: Record<string, number> = {
  Basic: 1,
  Easy: 1,
  Medium: 2,
  Hard: 3,
};

export class GroupRepository {
  async create(data: Prisma.GroupCreateInput, userId: string) {
    return prisma.group.create({
      data: {
        ...data,
        members: {
          create: {
            userId,
            role: 'admin',
          },
        },
      },
      include: {
        members: { include: { user: { select: { id: true, name: true, username: true, avatarUrl: true } } } },
      },
    });
  }

  async findByInviteCode(inviteCode: string) {
    return prisma.group.findUnique({ where: { inviteCode } });
  }

  async findById(id: string) {
    return prisma.group.findUnique({
      where: { id },
      include: {
        members: { include: { user: { select: { id: true, name: true, username: true, avatarUrl: true } } } },
      },
    });
  }

  async addMember(groupId: string, userId: string) {
    return prisma.groupMember.create({
      data: { groupId, userId, role: 'member' },
    });
  }

  async isMember(groupId: string, userId: string) {
    const member = await prisma.groupMember.findUnique({
      where: { groupId_userId: { groupId, userId } },
    });
    return !!member;
  }

  async findByUserId(userId: string) {
    return prisma.group.findMany({
      where: {
        members: {
          some: { userId },
        },
      },
      include: {
        _count: { select: { members: true } },
      },
    });
  }

  async removeMember(groupId: string, userId: string) {
    return prisma.groupMember.delete({
      where: { groupId_userId: { groupId, userId } },
    });
  }

  async countMembers(groupId: string) {
    return prisma.groupMember.count({
      where: { groupId },
    });
  }

  async delete(id: string) {
    return prisma.group.delete({
      where: { id },
    });
  }

  async leaveGroupTransaction(groupId: string, userId: string) {
    return prisma.$transaction(async (tx) => {
      await tx.groupMember.delete({
        where: { groupId_userId: { groupId, userId } },
      });

      const memberCount = await tx.groupMember.count({
        where: { groupId },
      });

      if (memberCount === 0) {
        await tx.group.delete({
          where: { id: groupId },
        });
      }
    });
  }

  async getLeaderboard(
    groupId: string,
    window: LeaderboardWindow = '7d',
    source: LeaderboardSource = 'combined'
  ) {
    const members = await prisma.groupMember.findMany({
      where: { groupId },
      include: {
        user: { select: { id: true, name: true, username: true, avatarUrl: true, solveStreak: true } },
      },
    });

    const userIds = members.map((m) => m.userId);
    if (userIds.length === 0) return [];

    const now = new Date();
    const cutoffDate =
      window === '7d'
        ? new Date(now.getTime() - 7 * 86400000)
        : window === '30d'
          ? new Date(now.getTime() - 30 * 86400000)
          : null;
    const cutoffDateStr = cutoffDate ? cutoffDate.toISOString().slice(0, 10) : null;

    const attempts = await prisma.questionAttempt.findMany({
      where: {
        userId: { in: userIds },
        ...(cutoffDate ? { solvedAt: { gte: cutoffDate } } : {}),
      },
      select: {
        userId: true,
        question: { select: { difficulty: true } },
      },
    });

    const localStatsMap = new Map<string, { count: number; score: number }>();
    for (const a of attempts) {
      const curr = localStatsMap.get(a.userId) || { count: 0, score: 0 };
      const weight = DIFFICULTY_WEIGHTS[a.question?.difficulty || 'Medium'] ?? 1;
      curr.count += 1;
      curr.score += weight;
      localStatsMap.set(a.userId, curr);
    }

    const platformStatsMap = new Map<string, { count: number; score: number }>();
    if (source === 'combined') {
      const integrations = await prisma.platformIntegration.findMany({
        where: {
          userId: { in: userIds },
          platform: { not: 'github' },
        },
        select: {
          userId: true,
          solvedCount: true,
          activityData: true,
          statsData: true,
        },
      });

      for (const int of integrations) {
        const curr = platformStatsMap.get(int.userId) || { count: 0, score: 0 };
        if (window === 'all') {
          curr.count += int.solvedCount;
          const diff = (int.statsData as { difficulty?: Record<string, number> } | null)?.difficulty;
          if (diff) {
            curr.score +=
              (diff.Basic || 0) * 1 +
              (diff.Easy || 0) * 1 +
              (diff.Medium || 0) * 2 +
              (diff.Hard || 0) * 3;
          } else {
            curr.score += int.solvedCount;
          }
        } else if (cutoffDateStr && Array.isArray(int.activityData)) {
          let windowCount = 0;
          for (const raw of int.activityData as Array<{ date?: string; count?: number }>) {
            if (raw?.date && typeof raw.count === 'number' && raw.date >= cutoffDateStr) {
              windowCount += raw.count;
            }
          }
          curr.count += windowCount;
          curr.score += windowCount;
        }
        platformStatsMap.set(int.userId, curr);
      }
    }

    const leaderboard = members.map((m) => {
      const local = localStatsMap.get(m.userId) || { count: 0, score: 0 };
      const platform = platformStatsMap.get(m.userId) || { count: 0, score: 0 };
      const totalSolved = local.count + (source === 'combined' ? platform.count : 0);
      const weightedScore = local.score + (source === 'combined' ? platform.score : 0);

      return {
        ...m.user,
        localSolved: local.count,
        platformSolved: platform.count,
        totalSolved,
        weightedScore,
        solvedThisWeek: local.count,
      };
    });

    return leaderboard.sort((a, b) => b.weightedScore - a.weightedScore || b.totalSolved - a.totalSolved);
  }

  async getFeed(groupId: string) {
    const [activities, challenges] = await Promise.all([
      prisma.groupActivity.findMany({
        where: { groupId },
        orderBy: { createdAt: 'desc' },
        take: 50,
        include: {
          user: { select: { id: true, name: true, username: true, avatarUrl: true } },
        },
      }),
      prisma.groupChallenge.findMany({
        where: { groupId },
        orderBy: { endsAt: 'asc' },
        take: 20,
        include: {
          creator: { select: { id: true, name: true, username: true } },
        },
      }),
    ]);

    return { activities, challenges };
  }

  async createChallenge(data: {
    groupId: string;
    creatorId: string;
    title: string;
    metric: string;
    targetValue: number;
    startsAt?: Date;
    endsAt: Date;
    sheetId?: string;
  }) {
    return prisma.$transaction(async (tx) => {
      const challenge = await tx.groupChallenge.create({
        data: {
          groupId: data.groupId,
          creatorId: data.creatorId,
          title: data.title,
          metric: data.metric,
          targetValue: data.targetValue,
          startsAt: data.startsAt ?? new Date(),
          endsAt: data.endsAt,
          sheetId: data.sheetId ?? null,
        },
      });

      await tx.groupActivity.create({
        data: {
          groupId: data.groupId,
          userId: data.creatorId,
          type: 'challenge_created',
          payload: {
            challengeId: challenge.id,
            title: challenge.title,
            metric: challenge.metric,
            targetValue: challenge.targetValue,
            endsAt: challenge.endsAt.toISOString(),
          },
        },
      });

      return challenge;
    });
  }
}

export const groupRepository = new GroupRepository();

import { prisma } from '../config/database.js';
import { Prisma } from '@prisma/client';

export const SAFE_INTEGRATION_SELECT = {
  id: true,
  userId: true,
  platform: true,
  username: true,
  solvedCount: true,
  rating: true,
  lastSyncedAt: true,
  contributions: true,
  maxRating: true,
  tier: true,
  activityData: true,
  statsData: true,
  syncStatus: true,
  lastSyncError: true,
  circuitState: true,
} satisfies Prisma.PlatformIntegrationSelect;

export class IntegrationRepository {
  async findByUserId(userId: string) {
    return prisma.platformIntegration.findMany({
      where: { userId },
      select: SAFE_INTEGRATION_SELECT,
    });
  }

  async findByUserIdAndPlatform(userId: string, platform: string) {
    return prisma.platformIntegration.findUnique({
      where: {
        userId_platform: { userId, platform },
      },
      select: SAFE_INTEGRATION_SELECT,
    });
  }

  async createOrUpdate(
    userId: string,
    platform: string,
    data: Omit<Prisma.PlatformIntegrationCreateInput, 'user' | 'userId' | 'platform'>
  ) {
    return prisma.platformIntegration.upsert({
      where: {
        userId_platform: { userId, platform },
      },
      update: {
        ...data,
        lastSyncedAt: new Date(),
      },
      create: {
        userId,
        platform,
        ...data,
      },
      select: SAFE_INTEGRATION_SELECT,
    });
  }

  async update(id: string, data: Prisma.PlatformIntegrationUpdateInput) {
    return prisma.platformIntegration.update({
      where: { id },
      data: {
        ...data,
        lastSyncedAt: data.lastSyncedAt ?? new Date(),
      },
      select: SAFE_INTEGRATION_SELECT,
    });
  }

  async delete(userId: string, platform: string) {
    return prisma.platformIntegration.delete({
      where: {
        userId_platform: { userId, platform },
      },
    });
  }
}

export const integrationRepository = new IntegrationRepository();

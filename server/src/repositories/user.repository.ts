import { prisma } from '../config/database.js';
import { Prisma } from '@prisma/client';

export const SAFE_USER_SELECT = {
  id: true,
  name: true,
  email: true,
  username: true,
  avatarUrl: true,
  bio: true,
  isProfilePublic: true,
  defaultHeatmapRange: true,
  timezone: true,
  autoSyncEnabled: true,
  targetRole: true,
  targetDate: true,
  headline: true,
  pinnedSheetIds: true,
  showcaseConfig: true,
  solveStreak: true,
  revisionStreak: true,
  maxRevisionStreak: true,
  createdAt: true,
} satisfies Prisma.UserSelect;

export class UserRepository {
  async findByEmail(email: string) {
    const normalized = email.trim().toLowerCase();
    const exact = await prisma.user.findUnique({ where: { email: normalized } });
    if (exact) return exact;
    return prisma.user.findFirst({
      where: {
        email: {
          equals: normalized,
          mode: 'insensitive',
        },
      },
    });
  }

  async create(data: Prisma.UserCreateInput) {
    return prisma.user.create({
      data: {
        ...data,
        email: data.email.trim().toLowerCase(),
      },
      select: SAFE_USER_SELECT,
    });
  }

  async findById(id: string) {
    return prisma.user.findUnique({ where: { id } });
  }

  async findSafeById(id: string) {
    return prisma.user.findUnique({
      where: { id },
      select: SAFE_USER_SELECT,
    });
  }

  async findByUsername(username: string) {
    const user = await prisma.user.findUnique({
      where: { username },
      select: SAFE_USER_SELECT,
    });
    if (user) return user;
    return prisma.user.findFirst({
      where: {
        username: {
          equals: username,
          mode: 'insensitive',
        },
      },
      select: SAFE_USER_SELECT,
    });
  }

  async update(id: string, data: Prisma.UserUpdateInput) {
    return prisma.user.update({
      where: { id },
      data,
      select: SAFE_USER_SELECT,
    });
  }
}

export const userRepository = new UserRepository();

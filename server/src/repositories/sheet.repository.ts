import { prisma } from '../config/database.js';
import { Prisma } from '@prisma/client';

export interface PublicSheetsFilter {
  q?: string;
  tag?: string;
}

export class SheetRepository {
  async create(data: Prisma.SheetCreateInput) {
    return prisma.sheet.create({ data });
  }

  async findPublicSheets(page: number = 1, limit: number = 20, filters: PublicSheetsFilter = {}) {
    const safePage = Math.max(1, Number.isFinite(page) ? page : 1);
    const safeLimit = Math.min(50, Math.max(1, Number.isFinite(limit) ? limit : 20));
    const skip = (safePage - 1) * safeLimit;

    const where: Prisma.SheetWhereInput = { isPublic: true };
    if (filters.q && filters.q.trim()) {
      const search = filters.q.trim();
      where.OR = [
        { title: { contains: search, mode: 'insensitive' } },
        { description: { contains: search, mode: 'insensitive' } },
      ];
    }

    const [data, total] = await Promise.all([
      prisma.sheet.findMany({
        where,
        include: {
          author: { select: { name: true, username: true, avatarUrl: true } },
        },
        orderBy: { createdAt: 'desc' },
        skip,
        take: safeLimit,
      }),
      prisma.sheet.count({ where }),
    ]);

    return { data, total, page: safePage, limit: safeLimit };
  }

  async findById(id: string) {
    return prisma.sheet.findUnique({
      where: { id },
      include: {
        author: { select: { name: true, username: true, avatarUrl: true } },
      },
    });
  }

  async incrementCloneCount(id: string) {
    return prisma.sheet.update({
      where: { id },
      data: { cloneCount: { increment: 1 } },
    });
  }

  async delete(id: string) {
    return prisma.sheet.delete({
      where: { id },
    });
  }

  async findByAuthorId(authorId: string) {
    return prisma.sheet.findMany({
      where: { authorId },
      include: {
        author: { select: { name: true, username: true, avatarUrl: true } },
      },
      orderBy: { createdAt: 'desc' },
    });
  }
}

export const sheetRepository = new SheetRepository();

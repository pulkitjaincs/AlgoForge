import { Job } from 'bullmq';
import type { ExportFormat } from '@algoforge/shared';
import { logger } from '../../utils/logger.js';
import { prisma } from '../../config/database.js';
import { topicRepository } from '../../repositories/topic.repository.js';
import { cache } from '../../utils/cache.js';
import { notificationService } from '../../services/notification.service.js';
import { eventService } from '../../services/event.service.js';

const csvEscape = (value: unknown): string => {
  const str = String(value ?? '');
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
};

const ankiEscape = (value: unknown): string =>
  String(value ?? '')
    .replace(/\t/g, ' ')
    .replace(/\r?\n/g, '<br/>');

export const processDataExport = async (job: Job) => {
  const {
    userId,
    exportId,
    format = 'json',
    includeAttempts = true,
    includeNotes = true,
  } = job.data as {
    userId: string;
    exportId?: string;
    format?: ExportFormat;
    includeAttempts?: boolean;
    includeNotes?: boolean;
  };

  logger.info({ userId, exportId, format }, 'Starting data export');

  try {
    const [user, topics, attempts, groups, integrations] = await Promise.all([
      prisma.user.findUnique({
        where: { id: userId },
        select: {
          id: true,
          name: true,
          username: true,
          email: true,
          bio: true,
          headline: true,
          timezone: true,
          solveStreak: true,
          revisionStreak: true,
          createdAt: true,
        },
      }),
      topicRepository.findManyWithAllQuestions(userId),
      includeAttempts
        ? prisma.questionAttempt.findMany({ where: { userId }, orderBy: { solvedAt: 'desc' } })
        : Promise.resolve([]),
      prisma.groupMember.findMany({
        where: { userId },
        include: { group: true },
      }),
      prisma.platformIntegration.findMany({
        where: { userId },
        select: {
          id: true,
          userId: true,
          platform: true,
          username: true,
          solvedCount: true,
          rating: true,
          maxRating: true,
          tier: true,
          contributions: true,
          lastSyncedAt: true,
          activityData: true,
          statsData: true,
          syncStatus: true,
        },
      }),
    ]);

    const normalizedTopics = includeNotes
      ? topics
      : topics.map((t) => ({
          ...t,
          questions: t.questions.map((q) => ({ ...q, notes: '' })),
          subTopics: t.subTopics.map((st) => ({
            ...st,
            questions: st.questions.map((q) => ({ ...q, notes: '' })),
          })),
        }));

    const flatQuestions: Array<{ topic: string; subTopic: string; q: any }> = [];
    for (const t of normalizedTopics) {
      for (const q of t.questions || []) {
        flatQuestions.push({ topic: t.title, subTopic: '', q });
      }
      for (const st of t.subTopics || []) {
        for (const q of st.questions || []) {
          flatQuestions.push({ topic: t.title, subTopic: st.title, q });
        }
      }
    }

    let fileName = 'algoforge-export.json';
    let payloadBuffer: Buffer;

    if (format === 'csv') {
      fileName = 'algoforge-export.csv';
      const header = [
        'Topic',
        'SubTopic',
        'Title',
        'Difficulty',
        'Platform',
        'Solved',
        'Starred',
        'ProblemURL',
        'CompanyTags',
        'PatternTags',
        'TimeComplexity',
        'SpaceComplexity',
        ...(includeNotes ? ['Notes'] : []),
      ].join(',');

      const rows = flatQuestions.map(({ topic, subTopic, q }) =>
        [
          csvEscape(topic),
          csvEscape(subTopic),
          csvEscape(q.title),
          csvEscape(q.difficulty),
          csvEscape(q.platform),
          csvEscape(q.isSolved ? 'true' : 'false'),
          csvEscape(q.isStarred ? 'true' : 'false'),
          csvEscape(q.problemUrl),
          csvEscape((q.companyTags || []).join(';')),
          csvEscape((q.patternTags || []).join(';')),
          csvEscape(q.timeComplexity || ''),
          csvEscape(q.spaceComplexity || ''),
          ...(includeNotes ? [csvEscape(q.notes || '')] : []),
        ].join(',')
      );
      payloadBuffer = Buffer.from([header, ...rows].join('\n'), 'utf-8');
    } else if (format === 'markdown') {
      fileName = 'algoforge-export.md';
      const lines: string[] = [
        `# AlgoForge DSA Export`,
        ``,
        `- **User**: ${user?.name || 'User'} (@${user?.username || 'unknown'})`,
        `- **Exported At**: ${new Date().toISOString()}`,
        `- **Total Questions**: ${flatQuestions.length}`,
        ``,
      ];

      for (const t of normalizedTopics) {
        lines.push(`## ${t.title}`);
        if (t.description) lines.push(t.description);
        lines.push('');
        for (const q of t.questions || []) {
          const check = q.isSolved ? 'x' : ' ';
          lines.push(`- [${check}] **${q.title}** (${q.difficulty}, ${q.platform}) - ${q.problemUrl || '#'}`);
          if (includeNotes && q.notes) {
            lines.push(`  > ${String(q.notes).replace(/\r?\n/g, '\n  > ')}`);
          }
        }
        for (const st of t.subTopics || []) {
          lines.push(`### ${st.title}`);
          for (const q of st.questions || []) {
            const check = q.isSolved ? 'x' : ' ';
            lines.push(`- [${check}] **${q.title}** (${q.difficulty}, ${q.platform}) - ${q.problemUrl || '#'}`);
            if (includeNotes && q.notes) {
              lines.push(`  > ${String(q.notes).replace(/\r?\n/g, '\n  > ')}`);
            }
          }
          lines.push('');
        }
        lines.push('');
      }
      payloadBuffer = Buffer.from(lines.join('\n'), 'utf-8');
    } else if (format === 'anki') {
      fileName = 'algoforge-anki.txt';
      const lines = flatQuestions.map(({ topic, subTopic, q }) => {
        const front = ankiEscape(
          `[${q.difficulty}] ${q.title}${subTopic ? ` (${topic} / ${subTopic})` : ` (${topic})`}`
        );
        const backParts = [
          q.problemUrl && q.problemUrl !== '#' ? `Link: ${q.problemUrl}` : '',
          q.timeComplexity ? `Time: ${q.timeComplexity}` : '',
          q.spaceComplexity ? `Space: ${q.spaceComplexity}` : '',
          includeNotes && q.notes ? `Notes: ${q.notes}` : '',
        ].filter(Boolean);
        const back = ankiEscape(backParts.join('\n') || 'Review problem approach and complexity.');
        const tags = [topic, subTopic, q.difficulty, ...(q.patternTags || [])]
          .filter(Boolean)
          .map((s) => String(s).replace(/\s+/g, '_'))
          .join(' ');
        return `${front}\t${back}\t${tags}`;
      });
      payloadBuffer = Buffer.from(lines.join('\n'), 'utf-8');
    } else {
      fileName = 'algoforge-export.json';
      const exportData = {
        version: '2.0',
        exportedAt: new Date().toISOString(),
        user,
        topics: normalizedTopics,
        attempts,
        groups: groups.map((g) => g.group),
        integrations,
      };
      payloadBuffer = Buffer.from(JSON.stringify(exportData, null, 2), 'utf-8');

      // Keep legacy cache key warm for backward compatibility
      await cache.set(`export:${userId}`, exportData, 24 * 60 * 60);
    }

    let resolvedExportId = exportId;
    if (exportId) {
      await prisma.dataExport.update({
        where: { id: exportId },
        data: {
          status: 'COMPLETED',
          payload: new Uint8Array(payloadBuffer),
          fileName,
          error: null,
        },
      });
    } else {
      const created = await prisma.dataExport.create({
        data: {
          userId,
          format,
          status: 'COMPLETED',
          payload: new Uint8Array(payloadBuffer),
          fileName,
          expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
        },
        select: { id: true },
      });
      resolvedExportId = created.id;
    }

    const downloadUrl = resolvedExportId
      ? `/api/v1/export/${resolvedExportId}/download`
      : '/api/v1/export/download';
    const appLink = resolvedExportId ? `/app/settings?exportId=${resolvedExportId}` : '/app/settings';

    await eventService
      .publishToUser(userId, {
        type: 'export:ready',
        jobId: String(job.data?.backgroundJobId || job.id || resolvedExportId || userId),
        exportId: resolvedExportId || '',
        format,
        fileName,
        downloadUrl,
      })
      .catch(() => {});

    if (notificationService) {
      await notificationService.createNotification(
        userId,
        'Data Export Ready',
        `Your ${format.toUpperCase()} export is ready to download.`,
        'success',
        appLink
      );
    }

    logger.info({ userId, exportId: resolvedExportId, format }, 'Data export complete');
    return { success: true, exportId: resolvedExportId, fileName, downloadUrl };
  } catch (error) {
    logger.error(
      { err: error instanceof Error ? error : new Error(String(error)), userId, exportId },
      'Data export failed'
    );

    if (exportId) {
      await prisma.dataExport
        .update({
          where: { id: exportId },
          data: {
            status: 'FAILED',
            error: (error instanceof Error ? error.message : String(error)).slice(0, 500),
          },
        })
        .catch(() => {});
    }

    const maxAttempts = job.opts?.attempts ?? 1;
    const isFinalAttempt = (job.attemptsMade ?? 0) + 1 >= maxAttempts;
    if (isFinalAttempt && notificationService) {
      await notificationService.createNotification(
        userId,
        'Data Export Failed',
        'There was an error generating your data export.',
        'error'
      );
    }
    throw error;
  }
};

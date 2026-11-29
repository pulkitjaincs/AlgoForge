import type { Job } from 'bullmq';
import type { ExportFormat } from '@algoforge/shared';
import { prisma } from '../config/database.js';
import { AppError } from '../utils/AppError.js';
import { cache } from '../utils/cache.js';
import { enqueueJob, exportQueue } from '../workers/queues.js';
import { processDataExport } from '../workers/processors/dataExport.js';

export interface RequestExportOptions {
  format?: ExportFormat;
  includeAttempts?: boolean;
  includeNotes?: boolean;
}

const FORMAT_META: Record<ExportFormat, { ext: string; contentType: string }> = {
  json: { ext: 'json', contentType: 'application/json; charset=utf-8' },
  csv: { ext: 'csv', contentType: 'text/csv; charset=utf-8' },
  markdown: { ext: 'md', contentType: 'text/markdown; charset=utf-8' },
  anki: { ext: 'txt', contentType: 'text/plain; charset=utf-8' },
};

export const getExportContentType = (format: string): string => {
  return FORMAT_META[(format as ExportFormat) || 'json']?.contentType || 'application/octet-stream';
};

export const requestExport = async (userId: string, options: RequestExportOptions = {}) => {
  const format: ExportFormat = options.format || 'json';
  const includeAttempts = options.includeAttempts ?? true;
  const includeNotes = options.includeNotes ?? true;
  const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000);

  const exportRecord = await prisma.dataExport.create({
    data: {
      userId,
      format,
      status: 'PENDING',
      expiresAt,
      fileName: `algoforge-export.${FORMAT_META[format].ext}`,
    },
    select: { id: true, format: true, status: true, fileName: true, expiresAt: true },
  });

  if (exportQueue) {
    const enqueued = await enqueueJob(
      'export',
      'data-export',
      {
        userId,
        exportId: exportRecord.id,
        format,
        includeAttempts,
        includeNotes,
      },
      {
        jobId: `export:${userId}:${exportRecord.id}`,
      }
    );

    if (enqueued.queued) {
      return {
        jobId: enqueued.jobId,
        exportId: exportRecord.id,
        format,
        status: 'PENDING',
        message: 'Export generation started in background',
      };
    }
  }

  // Synchronous fallback when Redis/BullMQ queue is unavailable
  await processDataExport({
    id: `inline-${exportRecord.id}`,
    data: {
      userId,
      exportId: exportRecord.id,
      format,
      includeAttempts,
      includeNotes,
    },
    opts: { attempts: 1 },
    attemptsMade: 0,
  } as unknown as Job);

  return {
    jobId: exportRecord.id,
    exportId: exportRecord.id,
    format,
    status: 'COMPLETED',
    downloadUrl: `/api/v1/export/${exportRecord.id}/download`,
    message: 'Export ready for download',
  };
};

export const downloadExportById = async (userId: string, exportId: string) => {
  const record = await prisma.dataExport.findFirst({
    where: { id: exportId, userId },
  });

  if (!record) {
    throw new AppError('Export not found', 404);
  }
  if (record.expiresAt < new Date()) {
    throw new AppError('Export has expired', 410);
  }
  if (record.status !== 'COMPLETED' || !record.payload) {
    throw new AppError('Export is not ready yet', 409);
  }

  return {
    buffer: Buffer.from(record.payload),
    fileName: record.fileName || `algoforge-export.${FORMAT_META[(record.format as ExportFormat) || 'json']?.ext || 'json'}`,
    contentType: getExportContentType(record.format),
  };
};

export const downloadLatestExport = async (userId: string) => {
  const record = await prisma.dataExport.findFirst({
    where: {
      userId,
      status: 'COMPLETED',
      expiresAt: { gt: new Date() },
      payload: { not: null },
    },
    orderBy: { createdAt: 'desc' },
  });

  if (record && record.payload) {
    return {
      buffer: Buffer.from(record.payload),
      fileName: record.fileName || `algoforge-export.${FORMAT_META[(record.format as ExportFormat) || 'json']?.ext || 'json'}`,
      contentType: getExportContentType(record.format),
    };
  }

  // Legacy Redis cache fallback
  const cached = await cache.get(`export:${userId}`);
  if (cached) {
    return {
      buffer: Buffer.from(JSON.stringify(cached, null, 2), 'utf-8'),
      fileName: 'algoforge-export.json',
      contentType: 'application/json; charset=utf-8',
    };
  }

  throw new AppError('Export not found or expired', 404);
};

export const listExports = async (userId: string) => {
  return prisma.dataExport.findMany({
    where: { userId },
    orderBy: { createdAt: 'desc' },
    take: 20,
    select: {
      id: true,
      format: true,
      status: true,
      fileName: true,
      error: true,
      expiresAt: true,
      createdAt: true,
    },
  });
};

import { Job } from 'bullmq';
import { logger } from '../../utils/logger.js';
import { executeCloneTransaction } from '../../services/sheet.service.js';
import { notificationService } from '../../services/notification.service.js';
import { eventService } from '../../services/event.service.js';

export const processSheetClone = async (job: Job) => {
  const { userId, sheetId, selectedTopicIndexes } = job.data as {
    userId: string;
    sheetId: string;
    selectedTopicIndexes?: number[];
  };
  logger.info({ userId, sheetId }, 'Starting sheet clone');

  try {
    const result = await executeCloneTransaction(userId, sheetId, selectedTopicIndexes);

    await eventService
      .publishToUser(userId, {
        type: 'clone:complete',
        jobId: String(job.data?.backgroundJobId || job.id || sheetId),
        sheetId,
        title: result.title,
        topicsCreated: result.topicsCreated,
        questionsCreated: result.questionsCreated,
      })
      .catch(() => {});

    logger.info({ userId, sheetId, topicsCreated: result.topicsCreated }, 'Sheet clone complete');
    return result;
  } catch (error) {
    logger.error(
      { err: error instanceof Error ? error : new Error(String(error)), userId, sheetId },
      'Sheet clone failed'
    );

    const maxAttempts = job.opts?.attempts ?? 1;
    const isFinalAttempt = (job.attemptsMade ?? 0) + 1 >= maxAttempts;
    if (isFinalAttempt && notificationService) {
      await notificationService.createNotification(
        userId,
        'Sheet Clone Failed',
        'There was an error cloning the sheet. Please try again.',
        'error'
      );
    }
    throw error;
  }
};

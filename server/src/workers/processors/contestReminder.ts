import { Job } from 'bullmq';
import { prisma } from '../../config/database.js';
import { logger } from '../../utils/logger.js';
import { notificationService } from '../../services/notification.service.js';

export const processContestReminder = async (_job: Job) => {
  logger.info('Checking upcoming contest reminders...');
  const now = new Date();
  const maxHorizon = new Date(now.getTime() + 25 * 60 * 60 * 1000);

  const reminders = await prisma.contestReminder.findMany({
    where: {
      startTime: {
        gt: now,
        lte: maxHorizon,
      },
    },
  });

  let sentCount = 0;
  for (const reminder of reminders) {
    const minutesUntil = Math.ceil((reminder.startTime.getTime() - now.getTime()) / 60_000);
    const dueOffsets = (reminder.leadMinutes || []).filter(
      (offset) => minutesUntil <= offset && !(reminder.sentOffsets || []).includes(offset)
    );

    if (dueOffsets.length === 0) continue;

    const largestDueOffset = Math.max(...dueOffsets);
    const timeLabel =
      largestDueOffset >= 60
        ? `${Math.round(largestDueOffset / 60)} hour${Math.round(largestDueOffset / 60) === 1 ? '' : 's'}`
        : `${largestDueOffset} minutes`;

    await notificationService.createNotification(
      reminder.userId,
      `Contest Reminder: ${reminder.title}`,
      `${reminder.platform.toUpperCase()} contest starts in ~${timeLabel}.`,
      'info',
      '/app/contests'
    );

    const updatedSentOffsets = Array.from(new Set([...(reminder.sentOffsets || []), ...dueOffsets]));
    await prisma.contestReminder.update({
      where: { id: reminder.id },
      data: { sentOffsets: updatedSentOffsets },
    });

    sentCount++;
  }

  logger.info({ sentCount }, 'Contest reminder check complete');
  return { sentCount };
};

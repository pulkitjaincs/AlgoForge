import { Job } from 'bullmq';
import { logger } from '../../utils/logger.js';
import { refreshContestsCache } from '../../services/contest.service.js';

export const processContestRefresh = async (_job: Job) => {
  logger.info('Starting scheduled contest refresh...');
  const contests = await refreshContestsCache();
  logger.info({ count: contests.length }, 'Contest refresh complete');
  return { count: contests.length };
};

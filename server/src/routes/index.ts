import crypto from 'crypto';
import { Router, Request, Response } from 'express';
import { env } from '../config/env.js';
import { triggerMaintenanceJob } from '../workers/index.js';
import authRoutes from './auth.routes.js';
import topicRoutes from './topic.routes.js';
import subTopicRoutes from './subtopic.routes.js';
import questionRoutes from './question.routes.js';
import trashRoutes from './trash.routes.js';
import analyticsRoutes from './analytics.routes.js';
import practiceRoutes from './practice.routes.js';
import reviewRoutes from './review.routes.js';
import userRoutes from './user.routes.js';
import sheetRoutes from './sheet.routes.js';
import groupRoutes from './group.routes.js';
import integrationRoutes from './integration.routes.js';
import contestRoutes from './contest.routes.js';
import notificationRoutes from './notification.routes.js';
import exportRoutes from './export.routes.js';
import aiRoutes from './ai.routes.js';
import sheetAgentRoutes from './sheetAgent.routes.js';
import healthRoutes from './health.routes.js';
import eventRoutes from './event.routes.js';
import jobRoutes from './job.routes.js';
import roomRoutes from './room.routes.js';

const router = Router();

const timingSafeEquals = (a: string, b: string): boolean => {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
};

// Health & metrics endpoints
router.use('/health', healthRoutes);

// Real-time SSE events & background job ledger
router.use('/events', eventRoutes);
router.use('/jobs', jobRoutes);
router.use('/rooms', roomRoutes);

// Internal cron trigger (for external schedulers when worker runs separately or on Render cron)
router.post('/internal/cron', async (req: Request, res: Response) => {
  const secret = env.INTERNAL_CRON_SECRET;
  if (!secret) {
    res.status(403).json({ success: false, error: 'Internal cron endpoint disabled' });
    return;
  }

  const authHeader = req.headers.authorization || '';
  const bearer = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  const headerSecret = (req.headers['x-cron-secret'] as string | undefined)?.trim() || '';
  const provided = bearer || headerSecret;

  if (!provided || !timingSafeEquals(provided, secret)) {
    res.status(401).json({ success: false, error: 'Unauthorized' });
    return;
  }

  const jobName = typeof req.body?.job === 'string' ? req.body.job : 'all';
  const triggered = await triggerMaintenanceJob(jobName);
  res.status(202).json({ success: true, data: { triggered } });
});

// Route groupings
router.use('/auth', authRoutes);
router.use('/topics', topicRoutes);
router.use('/trash', trashRoutes);
router.use('/', subTopicRoutes); // Mounted at / to support nested /topics/:topicId/subtopics paths cleanly
router.use('/', questionRoutes); // Mounted at / to support nested paths
router.use('/analytics', analyticsRoutes);
router.use('/practice', practiceRoutes);
router.use('/review', reviewRoutes);
router.use('/users', userRoutes);
router.use('/sheets/agent', sheetAgentRoutes);
router.use('/sheets', sheetRoutes);
router.use('/groups', groupRoutes);
router.use('/integrations', integrationRoutes);
router.use('/contests', contestRoutes);
router.use('/notifications', notificationRoutes);
router.use('/export', exportRoutes);
router.use('/ai', aiRoutes);

export default router;

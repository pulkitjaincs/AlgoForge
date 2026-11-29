import { Router } from 'express';
import { z } from 'zod';
import { contestReminderSchema } from '@algoforge/shared';
import * as contestController from '../controllers/contest.controller.js';
import { protect } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';

const contestIdParamSchema = z.object({
  params: z.object({
    id: z.string().min(1).max(200),
  }),
});

const router = Router();

// Publicly browse upcoming contests
router.get('/', contestController.getContests);

// Authenticated contest features
router.get('/ratings', protect, contestController.getUserContestRatings);
router.get('/reminders', protect, contestController.getReminders);
router.post('/:id/remind', protect, validate(contestReminderSchema), contestController.createReminder);
router.delete('/:id/remind', protect, validate(contestIdParamSchema), contestController.deleteReminder);

export default router;

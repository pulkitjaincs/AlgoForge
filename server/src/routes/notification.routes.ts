import { Router } from 'express';
import { z } from 'zod';
import { entityId } from '@algoforge/shared';
import { getNotifications, markAsRead, markAllAsRead } from '../controllers/notification.controller.js';
import { protect } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';

const markAsReadSchema = z.object({
  body: z.object({
    notificationIds: z.array(entityId).min(1, 'notificationIds array is required'),
  }),
});

const router = Router();

router.use(protect);

router.get('/', getNotifications);
router.post('/read', validate(markAsReadSchema), markAsRead);
router.post('/read-all', markAllAsRead);

export default router;

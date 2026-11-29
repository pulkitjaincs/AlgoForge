import { Router } from 'express';
import * as topicController from '../controllers/topic.controller.js';
import * as statsController from '../controllers/stats.controller.js';
import { validate } from '../middleware/validate.js';
import { protect } from '../middleware/auth.js';
import {
  createTopicSchema,
  updateTopicSchema,
  reorderTopicsSchema,
  topicIdParamSchema,
} from '@algoforge/shared';

const router = Router();

router.use(protect); // All topic routes require authentication

router.get('/stats', statsController.getStats);
router.post('/reset-progress', topicController.resetProgress);
router.get('/', topicController.getAll);
router.post('/', validate(createTopicSchema), topicController.create);
router.put('/reorder', validate(reorderTopicsSchema), topicController.reorder);
router.put('/:topicId', validate(updateTopicSchema), topicController.update);
router.delete('/:topicId', validate(topicIdParamSchema), topicController.remove);

export default router;

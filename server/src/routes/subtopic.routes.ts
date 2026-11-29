import { Router } from 'express';
import * as subtopicController from '../controllers/subtopic.controller.js';
import { validate } from '../middleware/validate.js';
import { protect } from '../middleware/auth.js';
import {
  createSubTopicSchema,
  updateSubTopicSchema,
  reorderSubTopicsSchema,
  subTopicIdParamSchema,
} from '@algoforge/shared';

const router = Router({ mergeParams: true });

router.post('/topics/:topicId/subtopics', protect, validate(createSubTopicSchema), subtopicController.create);
router.route('/topics/:topicId/subtopics/reorder')
  .put(protect, validate(reorderSubTopicsSchema), subtopicController.reorder)
  .post(protect, validate(reorderSubTopicsSchema), subtopicController.reorder);

router.put('/topics/:topicId/subtopics/:subTopicId', protect, validate(updateSubTopicSchema), subtopicController.update);
router.put('/subtopics/:subTopicId', protect, validate(updateSubTopicSchema), subtopicController.update);
router.delete('/topics/:topicId/subtopics/:subTopicId', protect, validate(subTopicIdParamSchema), subtopicController.remove);
router.delete('/subtopics/:subTopicId', protect, validate(subTopicIdParamSchema), subtopicController.remove);

export default router;

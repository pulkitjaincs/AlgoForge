import { Router } from 'express';
import * as groupController from '../controllers/group.controller.js';
import { validate } from '../middleware/validate.js';
import { protect } from '../middleware/auth.js';
import {
  createGroupSchema,
  joinGroupSchema,
  createChallengeSchema,
  idParamSchema,
} from '@algoforge/shared';

const router = Router();

router.use(protect);

router.get('/', groupController.getMyGroups);
router.post('/', validate(createGroupSchema), groupController.createGroup);
router.post('/join', validate(joinGroupSchema), groupController.joinGroup);
router.get('/:id', validate(idParamSchema), groupController.getGroup);
router.delete('/:id/leave', validate(idParamSchema), groupController.leaveGroup);
router.get('/:id/leaderboard', validate(idParamSchema), groupController.getLeaderboard);
router.get('/:id/feed', validate(idParamSchema), groupController.getFeed);
router.post('/:id/challenges', validate(createChallengeSchema), groupController.createChallenge);

export default router;

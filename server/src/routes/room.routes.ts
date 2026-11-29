import { Router } from 'express';
import { z } from 'zod';
import { createRoomSchema, joinRoomSchema, idParamSchema, entityId } from '@algoforge/shared';
import * as roomController from '../controllers/room.controller.js';
import { protect } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';

const solveInRoomSchema = z.object({
  params: z.object({ id: entityId }),
  body: z.object({ questionId: entityId }),
});

const router = Router();

router.use(protect);

router.post('/', validate(createRoomSchema), roomController.createRoom);
router.post('/join', validate(joinRoomSchema), roomController.joinRoom);
router.post('/:code/join', validate(joinRoomSchema), roomController.joinRoom);
router.get('/:id', validate(idParamSchema), roomController.getRoom);
router.post('/:id/start', validate(idParamSchema), roomController.startRoom);
router.post('/:id/solve', validate(solveInRoomSchema), roomController.solveInRoom);

export default router;

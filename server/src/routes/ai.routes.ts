import { Router } from 'express';
import * as aiController from '../controllers/ai.controller.js';
import { protect } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { socraticHintSchema, generateStudyPathSchema, idParamSchema } from '@algoforge/shared';

const router = Router();

router.use(protect);

router.get('/coach', aiController.getCoachPlan);
router.post('/hint', validate(socraticHintSchema), aiController.getHint);
router.post('/paths/generate', validate(generateStudyPathSchema), aiController.generateStudyPath);
router.get('/paths/active', aiController.getActiveStudyPath);
router.post('/paths/:id/rebalance', validate(idParamSchema), aiController.rebalanceStudyPath);

export default router;

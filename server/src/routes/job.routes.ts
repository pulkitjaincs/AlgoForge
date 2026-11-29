import { Router } from 'express';
import { idParamSchema } from '@algoforge/shared';
import { protect } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import * as jobController from '../controllers/job.controller.js';

const router = Router();

router.use(protect);

router.get('/', jobController.listJobs);
router.post('/:id/retry', validate(idParamSchema), jobController.retryJob);

export default router;

import { Router } from 'express';
import { z } from 'zod';
import { linkIntegrationSchema, integrationPlatformSchema } from '@algoforge/shared';
import { protect } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import * as integrationController from '../controllers/integration.controller.js';
import { syncLimiter } from '../middleware/rateLimiter.js';
import { idempotency } from '../middleware/idempotency.js';

const platformParamSchema = z.object({
  params: z.object({
    platform: integrationPlatformSchema,
  }),
});

const router = Router();

router.use(protect);

router.get('/', integrationController.getIntegrations);
router.post('/', validate(linkIntegrationSchema), integrationController.linkIntegration);
router.delete('/:platform', validate(platformParamSchema), integrationController.unlinkIntegration);
router.get('/sync/stream', syncLimiter, integrationController.streamSyncIntegrations);
router.post('/sync', syncLimiter, idempotency(), integrationController.syncIntegrations);
router.get('/heatmap', integrationController.getHeatmap);

export default router;

import { Router } from 'express';
import * as sheetController from '../controllers/sheet.controller.js';
import { validate } from '../middleware/validate.js';
import { protect, optionalAuth } from '../middleware/auth.js';
import {
  publishSheetSchema,
  selectiveCloneSchema,
  importPreviewSchema,
  idParamSchema,
} from '@algoforge/shared';
import { publishLimiter } from '../middleware/rateLimiter.js';
import { idempotency } from '../middleware/idempotency.js';

const router = Router();

router.post('/publish', protect, publishLimiter, validate(publishSheetSchema), sheetController.publishSheet);
router.post('/import/preview', protect, validate(importPreviewSchema), sheetController.previewImport);
router.get('/my-sheets', protect, sheetController.getMySheets);
router.get('/', sheetController.getPublicSheets);
router.get('/:id', optionalAuth, validate(idParamSchema), sheetController.getSheetById);
router.post('/:id/clone', protect, validate(selectiveCloneSchema), idempotency(), sheetController.cloneSheet);
router.delete('/:id', protect, validate(idParamSchema), sheetController.deleteSheet);

export default router;

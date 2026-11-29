import { Router } from 'express';
import { exportRequestSchema, idParamSchema } from '@algoforge/shared';
import * as exportController from '../controllers/export.controller.js';
import { protect } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';

const router = Router();

router.use(protect);

router.get('/', exportController.listExports);
router.post('/', validate(exportRequestSchema), exportController.requestExport);
router.get('/download', exportController.downloadExport);
router.get('/:id/download', validate(idParamSchema), exportController.downloadExportById);

export default router;

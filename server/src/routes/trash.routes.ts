import { Router } from 'express';
import {
  getTrash,
  restore,
  permanentDelete,
  emptyTrash,
  restoreAll,
} from '../controllers/trash.controller.js';
import { protect } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { trashActionSchema } from '@algoforge/shared';

const router = Router();

router.use(protect); // All trash routes require authentication

router.get('/', getTrash);
router.post('/empty', emptyTrash);
router.post('/restore-all', restoreAll);
router.patch('/:id/restore', validate(trashActionSchema), restore);
router.delete('/:id', validate(trashActionSchema), permanentDelete);

export default router;

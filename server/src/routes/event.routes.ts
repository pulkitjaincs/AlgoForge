import { Router } from 'express';
import { protect } from '../middleware/auth.js';
import * as eventController from '../controllers/event.controller.js';

const router = Router();

router.use(protect);

router.get('/', eventController.streamEvents);
router.get('/stream', eventController.streamEvents);

export default router;

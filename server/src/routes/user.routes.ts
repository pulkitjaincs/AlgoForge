import { Router } from 'express';
import { z } from 'zod';
import * as userController from '../controllers/user.controller.js';
import { validate } from '../middleware/validate.js';
import { protect } from '../middleware/auth.js';
import {
  updateProfileSchema,
  updatePreferencesSchema,
  updateEmailSchema,
  updatePasswordSchema,
} from '@algoforge/shared';
import { publicProfileLimiter } from '../middleware/rateLimiter.js';

const usernameParamSchema = z.object({
  params: z.object({
    username: z.string().trim().min(1).max(50),
  }),
});

const router = Router();

router.patch('/me/profile', protect, validate(updateProfileSchema), userController.updateProfile);
router.patch('/me/preferences', protect, validate(updatePreferencesSchema), userController.updatePreferences);
router.patch('/me/email', protect, validate(updateEmailSchema), userController.updateEmail);
router.patch('/me/password', protect, validate(updatePasswordSchema), userController.updatePassword);
router.get('/check-username', protect, userController.checkUsername);
router.get('/:username/card.svg', publicProfileLimiter, validate(usernameParamSchema), userController.getPublicProfileCard);
router.get('/:username/profile', publicProfileLimiter, validate(usernameParamSchema), userController.getPublicProfile);

export default router;

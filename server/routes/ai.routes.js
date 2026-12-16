import express from 'express';
import * as aiController from '../controllers/ai.controller.js';
import { requireAuth } from '../middleware/auth.middleware.js';
import { requireRole } from '../middleware/role.middleware.js';
import { aiRateLimiter } from '../middleware/rateLimit.middleware.js';
import { validateBody } from '../middleware/validation.middleware.js';
import { aiExtractSchema } from '../validators/schemas.js';

const router = express.Router();

router.get('/health', aiController.health);
router.post('/extract', aiRateLimiter, requireAuth, requireRole('donor'), validateBody(aiExtractSchema), aiController.extract);

export default router;

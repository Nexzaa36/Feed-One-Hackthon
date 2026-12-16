import express from 'express';
import * as listingController from '../controllers/listing.controller.js';
import * as aiController from '../controllers/ai.controller.js';
import { requireAuth } from '../middleware/auth.middleware.js';
import { requireRole } from '../middleware/role.middleware.js';
import { aiRateLimiter } from '../middleware/rateLimit.middleware.js';
import { validateBody, validateObjectIdParam } from '../middleware/validation.middleware.js';
import { aiExtractSchema, createListingSchema, updateListingSchema } from '../validators/schemas.js';

const router = express.Router();

router.post('/parse', aiRateLimiter, requireAuth, requireRole('donor'), validateBody(aiExtractSchema), aiController.extract);
router.get('/', listingController.listActive);
router.get('/mine', requireAuth, requireRole('donor'), listingController.listMine);
router.get('/:id', validateObjectIdParam('id'), listingController.getOne);
router.post('/', requireAuth, requireRole('donor'), validateBody(createListingSchema), listingController.create);
router.patch('/:id', requireAuth, requireRole('donor'), validateObjectIdParam('id'), validateBody(updateListingSchema), listingController.update);
router.delete('/:id', requireAuth, requireRole('donor'), validateObjectIdParam('id'), listingController.remove);

export default router;

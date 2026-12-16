import express from 'express';
import * as claimController from '../controllers/claim.controller.js';
import { requireAuth } from '../middleware/auth.middleware.js';
import { requireRole } from '../middleware/role.middleware.js';
import { validateBody, validateObjectIdParam } from '../middleware/validation.middleware.js';
import { bulkClaimSchema, createClaimSchema, verifyClaimSchema } from '../validators/schemas.js';

const router = express.Router();

router.post('/', requireAuth, requireRole('claimer'), validateBody(createClaimSchema), claimController.createClaim);
router.post('/bulk', requireAuth, requireRole('claimer'), validateBody(bulkClaimSchema), claimController.createBulkClaim);
router.get('/mine', requireAuth, requireRole('claimer'), claimController.getMyClaims);
router.get('/:id', requireAuth, validateObjectIdParam('id'), claimController.getClaim);
router.post('/verify', requireAuth, requireRole('donor'), validateBody(verifyClaimSchema), claimController.verifyClaim);
router.post('/:id/cancel', requireAuth, requireRole('claimer'), validateObjectIdParam('id'), claimController.cancelClaim);

export default router;

import express from 'express';
import * as extensionController from '../controllers/extension.controller.js';
import { requireAuth } from '../middleware/auth.middleware.js';
import { requireRole } from '../middleware/role.middleware.js';
import { validateBody, validateObjectIdParam } from '../middleware/validation.middleware.js';
import { reviewExtensionSchema } from '../validators/schemas.js';

const router = express.Router();

router.get('/mine', requireAuth, extensionController.getMyExtensions);
router.patch(
  '/:id/approve',
  requireAuth,
  requireRole('donor', 'admin'),
  validateObjectIdParam('id'),
  validateBody(reviewExtensionSchema),
  extensionController.approveExtensionHandler
);
router.patch(
  '/:id/reject',
  requireAuth,
  requireRole('donor', 'admin'),
  validateObjectIdParam('id'),
  validateBody(reviewExtensionSchema),
  extensionController.rejectExtensionHandler
);

export default router;

import express from 'express';
import * as userController from '../controllers/user.controller.js';
import { requireAuth } from '../middleware/auth.middleware.js';
import { requireRole } from '../middleware/role.middleware.js';
import { validateBody, validateObjectIdParam } from '../middleware/validation.middleware.js';
import {
  deliveryApprovalSchema,
  provisionDeliveryPartnerSchema,
  updateProfileSchema,
} from '../validators/schemas.js';

const router = express.Router();

router.get('/me', requireAuth, userController.getMe);
router.patch('/me', requireAuth, validateBody(updateProfileSchema), userController.patchMe);
router.post(
  '/delivery-partners',
  requireAuth,
  requireRole('admin'),
  validateBody(provisionDeliveryPartnerSchema),
  userController.provisionPartner
);
router.patch(
  '/:id/delivery-approval',
  requireAuth,
  requireRole('admin'),
  validateObjectIdParam('id'),
  validateBody(deliveryApprovalSchema),
  userController.updatePartnerApproval
);

export default router;

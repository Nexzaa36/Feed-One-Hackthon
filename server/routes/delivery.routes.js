import express from 'express';
import * as deliveryController from '../controllers/delivery.controller.js';
import { requireAuth } from '../middleware/auth.middleware.js';
import { requireRole } from '../middleware/role.middleware.js';
import { validateBody, validateObjectIdParam } from '../middleware/validation.middleware.js';
import {
  completeDeliverySchema,
  courierPickupVerifySchema,
  createDeliverySchema,
  updateDeliveryLocationSchema,
  updateDeliveryStatusSchema,
} from '../validators/schemas.js';

const router = express.Router();

router.get('/providers', deliveryController.getProviders);
router.post('/', requireAuth, requireRole('claimer'), validateBody(createDeliverySchema), deliveryController.createDelivery);
router.get(
  '/available',
  requireAuth,
  requireRole('delivery_partner', 'admin'),
  deliveryController.getAvailableDeliveries
);
router.get('/:id', requireAuth, validateObjectIdParam('id'), deliveryController.getDeliveryById);
router.post(
  '/:id/accept',
  requireAuth,
  requireRole('delivery_partner', 'admin'),
  validateObjectIdParam('id'),
  deliveryController.acceptDelivery
);
router.patch(
  '/:id/status',
  requireAuth,
  requireRole('delivery_partner', 'admin'),
  validateObjectIdParam('id'),
  validateBody(updateDeliveryStatusSchema),
  deliveryController.patchDeliveryStatus
);
router.post(
  '/:id/pickup',
  requireAuth,
  requireRole('delivery_partner', 'admin'),
  validateObjectIdParam('id'),
  validateBody(courierPickupVerifySchema),
  deliveryController.verifyPickup
);
router.post(
  '/:id/complete',
  requireAuth,
  requireRole('delivery_partner', 'admin'),
  validateObjectIdParam('id'),
  validateBody(completeDeliverySchema),
  deliveryController.completeDelivery
);
router.patch(
  '/:id/location',
  requireAuth,
  requireRole('delivery_partner', 'admin'),
  validateObjectIdParam('id'),
  validateBody(updateDeliveryLocationSchema),
  deliveryController.patchDeliveryLocation
);

export default router;

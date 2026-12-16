import express from 'express';
import * as orderController from '../controllers/order.controller.js';
import { requireAuth } from '../middleware/auth.middleware.js';
import { validateObjectIdParam } from '../middleware/validation.middleware.js';

const router = express.Router();

router.get('/', requireAuth, orderController.getMyOrders);
router.get('/:id', requireAuth, validateObjectIdParam('id'), orderController.getOrder);
router.get('/:id/tracking', requireAuth, validateObjectIdParam('id'), orderController.getOrderTracking);

export default router;

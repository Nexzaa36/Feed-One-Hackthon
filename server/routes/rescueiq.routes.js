import express from 'express';
import * as rescueiqController from '../controllers/rescueiq.controller.js';
import { validateBody } from '../middleware/validation.middleware.js';
import { pickupCheckSchema } from '../validators/schemas.js';

const router = express.Router();

router.get('/', rescueiqController.getRecommendations);
router.post('/pickup-check', validateBody(pickupCheckSchema), rescueiqController.checkPickupWindow);

export default router;

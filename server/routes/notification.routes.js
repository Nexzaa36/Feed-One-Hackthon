import express from 'express';
import * as notificationController from '../controllers/notification.controller.js';
import { requireAuth } from '../middleware/auth.middleware.js';
import { validateObjectIdParam } from '../middleware/validation.middleware.js';

const router = express.Router();

router.get('/', requireAuth, notificationController.listMine);
router.patch('/:id/read', requireAuth, validateObjectIdParam('id'), notificationController.markRead);

export default router;

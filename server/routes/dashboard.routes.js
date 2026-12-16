import express from 'express';
import * as dashboardController from '../controllers/dashboard.controller.js';
import { requireAuth } from '../middleware/auth.middleware.js';
import { requireRole } from '../middleware/role.middleware.js';

const router = express.Router();

router.get('/', dashboardController.getImpact);
router.get('/export', dashboardController.exportCsv);
router.get('/donor', requireAuth, requireRole('donor'), dashboardController.getDonorDashboard);

export default router;

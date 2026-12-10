import { Router } from 'express';
import {
  exportAppointmentsCsv,
  exportBranchesCsv,
  exportQueuesCsv,
  getBusinessAnalytics,
} from '../controllers/analyticsController.js';
import { authorizeRoles, protect } from '../middleware/authMiddleware.js';
import { USER_ROLES } from '../models/User.js';

const router = Router();

router.use(protect, authorizeRoles(USER_ROLES.BUSINESS_OWNER));

router.get('/business/:businessId', getBusinessAnalytics);
router.get('/business/:businessId/export/appointments.csv', exportAppointmentsCsv);
router.get('/business/:businessId/export/queues.csv', exportQueuesCsv);
router.get('/business/:businessId/export/branches.csv', exportBranchesCsv);

export default router;

import { Router } from 'express';
import {
  approveBusiness,
  getBusinessesForAdmin,
  rejectBusiness,
} from '../controllers/adminController.js';
import { authorizeRoles, protect } from '../middleware/authMiddleware.js';
import { USER_ROLES } from '../models/User.js';

const router = Router();

router.use(protect, authorizeRoles(USER_ROLES.PLATFORM_ADMIN));

router.get('/businesses', getBusinessesForAdmin);
router.patch('/businesses/:businessId/approve', approveBusiness);
router.patch('/businesses/:businessId/reject', rejectBusiness);

export default router;

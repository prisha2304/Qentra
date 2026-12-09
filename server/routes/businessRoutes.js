import { Router } from 'express';
import {
  createBusiness,
  getMyBusinessById,
  getMyBusinesses,
  updateMyBusiness,
} from '../controllers/businessController.js';
import { authorizeRoles, protect } from '../middleware/authMiddleware.js';
import { USER_ROLES } from '../models/User.js';
import branchRoutes from './branchRoutes.js';
import serviceRoutes from './serviceRoutes.js';
import staffRoutes from './staffRoutes.js';

const router = Router();

router.use(protect, authorizeRoles(USER_ROLES.BUSINESS_OWNER));

router.post('/', createBusiness);
router.get('/my-businesses', getMyBusinesses);
router.get('/:businessId', getMyBusinessById);
router.patch('/:businessId', updateMyBusiness);

router.use('/:businessId/branches', branchRoutes);
router.use('/:businessId/services', serviceRoutes);
router.use('/:businessId/staff', staffRoutes);

export default router;

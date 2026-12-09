import { Router } from 'express';
import {
  createService,
  deactivateService,
  getServiceById,
  getServices,
  updateService,
} from '../controllers/serviceController.js';
import { authorizeRoles, protect } from '../middleware/authMiddleware.js';
import { USER_ROLES } from '../models/User.js';

const router = Router({ mergeParams: true });

router.use(protect, authorizeRoles(USER_ROLES.BUSINESS_OWNER));

router.post('/', createService);
router.get('/', getServices);
router.get('/:serviceId', getServiceById);
router.patch('/:serviceId', updateService);
router.patch('/:serviceId/deactivate', deactivateService);

export default router;

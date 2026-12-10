import { Router } from 'express';
import {
  getCustomerInsights,
  toggleFavoriteService,
} from '../controllers/customerController.js';
import { authorizeRoles, protect } from '../middleware/authMiddleware.js';
import { USER_ROLES } from '../models/User.js';

const router = Router();

router.use(protect, authorizeRoles(USER_ROLES.CUSTOMER));

router.get('/insights', getCustomerInsights);
router.post('/favorite-services/:serviceId', toggleFavoriteService);

export default router;

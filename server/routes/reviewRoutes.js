import { Router } from 'express';
import { createReview, getBusinessReviews } from '../controllers/reviewController.js';
import { authorizeRoles, protect } from '../middleware/authMiddleware.js';
import { USER_ROLES } from '../models/User.js';

const router = Router();

router.get('/business/:businessId', getBusinessReviews);
router.post('/', protect, authorizeRoles(USER_ROLES.CUSTOMER), createReview);

export default router;

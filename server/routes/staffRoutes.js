import { Router } from 'express';
import {
  getBusinessStaff,
  inviteStaff,
  removeBusinessStaff,
  updateBusinessStaff,
} from '../controllers/staffController.js';
import { authorizeRoles, protect } from '../middleware/authMiddleware.js';
import { USER_ROLES } from '../models/User.js';

const router = Router({ mergeParams: true });

router.use(protect, authorizeRoles(USER_ROLES.BUSINESS_OWNER));

router.post('/invite', inviteStaff);
router.get('/', getBusinessStaff);
router.patch('/:staffId', updateBusinessStaff);
router.delete('/:staffId', removeBusinessStaff);

export default router;

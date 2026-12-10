import { Router } from 'express';
import {
  acceptInvitation,
  getMyStaffAssignments,
  getMyStaffSchedule,
  previewInvitation,
} from '../controllers/staffController.js';
import { authorizeRoles, protect } from '../middleware/authMiddleware.js';
import { USER_ROLES } from '../models/User.js';

const router = Router();

router.get('/invitations/preview', previewInvitation);
router.post('/invitations/accept', acceptInvitation);
router.get(
  '/my-assignments',
  protect,
  authorizeRoles(USER_ROLES.BUSINESS_STAFF),
  getMyStaffAssignments
);
router.get(
  '/my-schedule',
  protect,
  authorizeRoles(USER_ROLES.BUSINESS_STAFF),
  getMyStaffSchedule
);

export default router;

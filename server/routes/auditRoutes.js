import { Router } from 'express';
import { getAuditLogs } from '../controllers/auditController.js';
import { authorizeRoles, protect } from '../middleware/authMiddleware.js';
import { USER_ROLES } from '../models/User.js';

const router = Router();

router.get(
  '/',
  protect,
  authorizeRoles(USER_ROLES.BUSINESS_OWNER, USER_ROLES.PLATFORM_ADMIN),
  getAuditLogs
);

export default router;

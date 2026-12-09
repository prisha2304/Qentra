import { Router } from 'express';
import {
  createBranch,
  deactivateBranch,
  getBranchById,
  getBranches,
  updateBranch,
} from '../controllers/branchController.js';
import { authorizeRoles, protect } from '../middleware/authMiddleware.js';
import { USER_ROLES } from '../models/User.js';

const router = Router({ mergeParams: true });

router.use(protect, authorizeRoles(USER_ROLES.BUSINESS_OWNER));

router.post('/', createBranch);
router.get('/', getBranches);
router.get('/:branchId', getBranchById);
router.patch('/:branchId', updateBranch);
router.patch('/:branchId/deactivate', deactivateBranch);

export default router;

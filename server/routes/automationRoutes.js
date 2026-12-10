import { Router } from 'express';
import Appointment, { APPOINTMENT_STATUSES } from '../models/Appointment.js';
import Queue from '../models/Queue.js';
import { authorizeRoles, protect } from '../middleware/authMiddleware.js';
import { USER_ROLES } from '../models/User.js';
import { runAutomationCycle, runWithRetry } from '../services/automationService.js';
import asyncHandler from '../utils/asyncHandler.js';
import { findOwnedBusiness } from '../utils/businessAuth.js';

const router = Router();

router.use(protect, authorizeRoles(USER_ROLES.BUSINESS_OWNER));

router.get(
  '/business/:businessId/status',
  asyncHandler(async (req, res) => {
    const { businessId } = req.params;
    await findOwnedBusiness(businessId, req.user.id, res);

    const [activeQueues, overdueCount, pendingReminders] = await Promise.all([
      Queue.countDocuments({ business: businessId, isActive: true }),
      Appointment.countDocuments({
        business: businessId,
        status: APPOINTMENT_STATUSES.CONFIRMED,
        isOverdue: true,
      }),
      Appointment.countDocuments({
        business: businessId,
        status: APPOINTMENT_STATUSES.CONFIRMED,
        reminderSentAt: null,
        startTime: {
          $gte: new Date(),
          $lte: new Date(Date.now() + 24 * 60 * 60 * 1000),
        },
      }),
    ]);

    return res.status(200).json({
      status: 'success',
      automation: {
        activeQueues,
        overdueCount,
        pendingReminders,
      },
    });
  })
);

router.post(
  '/business/:businessId/run',
  asyncHandler(async (req, res) => {
    const { businessId } = req.params;
    await findOwnedBusiness(businessId, req.user.id, res);

    const summary = await runWithRetry(() => runAutomationCycle({ businessId }), 3, 150);

    return res.status(200).json({
      status: 'success',
      message: 'Automation cycle completed',
      summary,
    });
  })
);

export default router;

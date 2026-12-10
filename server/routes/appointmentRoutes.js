import { Router } from 'express';
import {
  bookAppointment,
  browseBookableBusinesses,
  cancelMyAppointment,
  downloadAppointmentConfirmation,
  getAvailableSlots,
  getManagedAppointments,
  getMyAppointments,
  rescheduleMyAppointment,
  updateAppointmentStatus,
} from '../controllers/appointmentController.js';
import { authorizeRoles, protect } from '../middleware/authMiddleware.js';
import { USER_ROLES } from '../models/User.js';

const router = Router();

router.use(protect);

// Customer browsing & booking
router.get('/browse', browseBookableBusinesses);
router.get('/slots', getAvailableSlots);
router.post('/', authorizeRoles(USER_ROLES.CUSTOMER), bookAppointment);
router.get('/my-appointments', authorizeRoles(USER_ROLES.CUSTOMER), getMyAppointments);
router.get('/:appointmentId/confirmation', downloadAppointmentConfirmation);
router.patch('/:appointmentId/cancel', authorizeRoles(USER_ROLES.CUSTOMER), cancelMyAppointment);
router.patch(
  '/:appointmentId/reschedule',
  authorizeRoles(USER_ROLES.CUSTOMER),
  rescheduleMyAppointment
);

// Owner & Staff management
router.get(
  '/manage',
  authorizeRoles(USER_ROLES.BUSINESS_OWNER, USER_ROLES.BUSINESS_STAFF),
  getManagedAppointments
);
router.patch(
  '/:appointmentId/status',
  authorizeRoles(USER_ROLES.BUSINESS_OWNER, USER_ROLES.BUSINESS_STAFF),
  updateAppointmentStatus
);

export default router;

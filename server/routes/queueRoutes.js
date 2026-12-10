import { Router } from 'express';
import {
  callNextTicket,
  cancelMyTicket,
  createQueue,
  createWalkInTicket,
  getAvailableQueues,
  getManagedQueues,
  getMyTickets,
  getQueuePerformance,
  getQueueTickets,
  getTicketDetails,
  joinQueue,
  transferTicket,
  updateQueueSettings,
  updateTicketStatus,
} from '../controllers/queueController.js';
import { authorizeRoles, protect } from '../middleware/authMiddleware.js';
import { USER_ROLES } from '../models/User.js';

const router = Router();

router.use(protect);

// Customer routes
router.get('/available', getAvailableQueues);
router.get('/my-tickets', authorizeRoles(USER_ROLES.CUSTOMER), getMyTickets);
router.get('/tickets/:ticketId', getTicketDetails);
router.post('/:queueId/join', authorizeRoles(USER_ROLES.CUSTOMER), joinQueue);
router.patch('/tickets/:ticketId/cancel', authorizeRoles(USER_ROLES.CUSTOMER), cancelMyTicket);

// Owner & Staff routes
router.post(
  '/',
  authorizeRoles(USER_ROLES.BUSINESS_OWNER, USER_ROLES.BUSINESS_STAFF),
  createQueue
);
router.get(
  '/manage',
  authorizeRoles(USER_ROLES.BUSINESS_OWNER, USER_ROLES.BUSINESS_STAFF),
  getManagedQueues
);
router.get(
  '/:queueId/tickets',
  authorizeRoles(USER_ROLES.BUSINESS_OWNER, USER_ROLES.BUSINESS_STAFF),
  getQueueTickets
);
router.get(
  '/:queueId/performance',
  authorizeRoles(USER_ROLES.BUSINESS_OWNER, USER_ROLES.BUSINESS_STAFF),
  getQueuePerformance
);
router.patch(
  '/:queueId/settings',
  authorizeRoles(USER_ROLES.BUSINESS_OWNER, USER_ROLES.BUSINESS_STAFF),
  updateQueueSettings
);
router.post(
  '/:queueId/tickets/:ticketId/transfer',
  authorizeRoles(USER_ROLES.BUSINESS_OWNER, USER_ROLES.BUSINESS_STAFF),
  transferTicket
);
router.post(
  '/:queueId/walk-in',
  authorizeRoles(USER_ROLES.BUSINESS_OWNER, USER_ROLES.BUSINESS_STAFF),
  createWalkInTicket
);
router.post(
  '/:queueId/call-next',
  authorizeRoles(USER_ROLES.BUSINESS_OWNER, USER_ROLES.BUSINESS_STAFF),
  callNextTicket
);
router.patch(
  '/:queueId/tickets/:ticketId/status',
  authorizeRoles(USER_ROLES.BUSINESS_OWNER, USER_ROLES.BUSINESS_STAFF),
  updateTicketStatus
);

export default router;

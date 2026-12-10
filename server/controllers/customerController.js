import mongoose from 'mongoose';
import Appointment, { APPOINTMENT_STATUSES } from '../models/Appointment.js';
import Business, { APPROVAL_STATUSES } from '../models/Business.js';
import QueueTicket, { TICKET_STATUSES } from '../models/QueueTicket.js';
import Service from '../models/Service.js';
import User from '../models/User.js';
import asyncHandler from '../utils/asyncHandler.js';

/**
 * GET /api/customer/insights
 * Return customer lifetime visit count, repeat indicator, visit history,
 * favorite services, and personalized service recommendations based on booking history.
 */
export const getCustomerInsights = asyncHandler(async (req, res) => {
  const customerId = req.user.id;

  const [completedAppts, completedTickets, user] = await Promise.all([
    Appointment.find({
      customer: customerId,
      status: APPOINTMENT_STATUSES.COMPLETED,
    })
      .populate('business', 'businessName category slug')
      .populate('branch', 'branchName city')
      .populate('service', 'serviceName durationMinutes price')
      .sort({ startTime: -1 })
      .limit(30),
    QueueTicket.find({
      customer: customerId,
      status: TICKET_STATUSES.COMPLETED,
    })
      .populate('business', 'businessName category slug')
      .populate('branch', 'branchName city')
      .populate('service', 'serviceName')
      .sort({ completedAt: -1 })
      .limit(30),
    User.findById(customerId).populate({
      path: 'favoriteServices',
      match: { isActive: true },
      populate: { path: 'business', select: 'businessName slug category' },
    }),
  ]);

  const lifetimeVisits = completedAppts.length + completedTickets.length;
  const isRepeatCustomer = lifetimeVisits >= 2;

  const visitHistory = [
    ...completedAppts.map((a) => ({
      id: a._id,
      kind: 'APPOINTMENT',
      businessName: a.business?.businessName || 'Business',
      branchName: a.branch?.branchName || '',
      serviceName: a.service?.serviceName || 'Service',
      date: a.startTime,
    })),
    ...completedTickets.map((t) => ({
      id: t._id,
      kind: 'QUEUE',
      businessName: t.business?.businessName || 'Business',
      branchName: t.branch?.branchName || '',
      serviceName: t.service?.serviceName || t.ticketNumber,
      date: t.completedAt || t.joinedAt,
    })),
  ]
    .sort((a, b) => new Date(b.date) - new Date(a.date))
    .slice(0, 20);

  // Personalized recommendations from categories the customer has visited
  const visitedCategories = [
    ...new Set(
      [...completedAppts, ...completedTickets]
        .map((v) => v.business?.category)
        .filter(Boolean)
    ),
  ];

  const visitedServiceIds = new Set(
    [...completedAppts, ...completedTickets]
      .map((v) => v.service?._id?.toString())
      .filter(Boolean)
  );

  const approvedBizFilter = {
    approvalStatus: APPROVAL_STATUSES.APPROVED,
    isActive: true,
    isSuspended: { $ne: true },
    ...(visitedCategories.length > 0 ? { category: { $in: visitedCategories } } : {}),
  };

  let matchingBusinesses = await Business.find(approvedBizFilter).select('_id');
  if (matchingBusinesses.length === 0) {
    matchingBusinesses = await Business.find({
      approvalStatus: APPROVAL_STATUSES.APPROVED,
      isActive: true,
      isSuspended: { $ne: true },
    }).select('_id');
  }

  const recServices = await Service.find({
    business: { $in: matchingBusinesses.map((b) => b._id) },
    isActive: true,
    _id: { $nin: Array.from(visitedServiceIds) },
  })
    .populate('business', 'businessName slug category city')
    .limit(6);

  return res.status(200).json({
    status: 'success',
    lifetimeVisits,
    isRepeatCustomer,
    visitHistory,
    favoriteServices: user?.favoriteServices || [],
    recommendations: recServices,
  });
});

/**
 * POST /api/customer/favorite-services/:serviceId
 */
export const toggleFavoriteService = asyncHandler(async (req, res) => {
  const { serviceId } = req.params;
  if (!mongoose.isValidObjectId(serviceId)) {
    res.status(400);
    throw new Error('Invalid service ID');
  }

  const service = await Service.findOne({ _id: serviceId, isActive: true });
  if (!service) {
    res.status(404);
    throw new Error('Active service not found');
  }

  const user = await User.findById(req.user.id);
  const idx = (user.favoriteServices || []).findIndex(
    (id) => id.toString() === serviceId
  );

  let isFavorite;
  if (idx >= 0) {
    user.favoriteServices.splice(idx, 1);
    isFavorite = false;
  } else {
    user.favoriteServices.push(service._id);
    isFavorite = true;
  }

  await user.save();

  return res.status(200).json({
    status: 'success',
    isFavorite,
    favoriteServices: user.favoriteServices.map((id) => id.toString()),
  });
});

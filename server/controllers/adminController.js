import mongoose from 'mongoose';
import Appointment, { APPOINTMENT_STATUSES } from '../models/Appointment.js';
import AuditLog from '../models/AuditLog.js';
import Branch from '../models/Branch.js';
import Business, { APPROVAL_STATUSES } from '../models/Business.js';
import Queue from '../models/Queue.js';
import QueueTicket, { TICKET_STATUSES } from '../models/QueueTicket.js';
import StaffMembership, { STAFF_STATUSES } from '../models/StaffMembership.js';
import User, { USER_ROLES } from '../models/User.js';
import { recordAuditLog } from '../services/auditService.js';
import asyncHandler from '../utils/asyncHandler.js';

const VALID_STATUSES = Object.values(APPROVAL_STATUSES);

const formatAdminBusiness = (business) => ({
  id: business._id,
  businessName: business.businessName,
  slug: business.slug,
  category: business.category,
  description: business.description,
  email: business.email,
  phone: business.phone,
  website: business.website,
  address: business.address,
  city: business.city,
  state: business.state,
  country: business.country,
  postalCode: business.postalCode,
  owner: business.owner,
  approvalStatus: business.approvalStatus,
  rejectionReason: business.rejectionReason,
  reviewedBy: business.reviewedBy,
  reviewedAt: business.reviewedAt,
  isActive: business.isActive,
  isSuspended: business.isSuspended,
  suspensionReason: business.suspensionReason,
  suspendedAt: business.suspendedAt,
  suspendedBy: business.suspendedBy,
  createdAt: business.createdAt,
  updatedAt: business.updatedAt,
});

/**
 * GET /api/admin/overview?days=14
 * Platform-wide aggregate operational metrics, daily activity series, recent businesses, and health.
 */
export const getPlatformOverview = asyncHandler(async (req, res) => {
  const requestedDays = Number(req.query.days);
  const days = [7, 14, 30].includes(requestedDays) ? requestedDays : 14;

  const now = new Date();
  const rangeStart = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - (days - 1), 0, 0, 0, 0)
  );
  const last24h = new Date(now.getTime() - 24 * 60 * 60 * 1000);

  const dailyPipeline = (dateField = 'createdAt') => [
    { $match: { [dateField]: { $gte: rangeStart } } },
    {
      $group: {
        _id: { $dateToString: { format: '%Y-%m-%d', date: `$${dateField}`, timezone: 'UTC' } },
        count: { $sum: 1 },
      },
    },
  ];

  const [
    totalUsers,
    totalCustomers,
    totalBusinesses,
    pendingBusinesses,
    approvedBusinesses,
    rejectedBusinesses,
    suspendedBusinesses,
    activeBusinesses,
    totalBranches,
    activeStaffCount,
    totalQueues,
    activeQueues,
    totalTickets,
    waitingTickets,
    totalAppointments,
    pendingAppointments,
    recentAuditCount24h,
    recentBusinessesRaw,
    userSeries,
    bizSeries,
    apptSeries,
    ticketSeries,
  ] = await Promise.all([
    User.countDocuments(),
    User.countDocuments({ role: USER_ROLES.CUSTOMER }),
    Business.countDocuments(),
    Business.countDocuments({ approvalStatus: APPROVAL_STATUSES.PENDING }),
    Business.countDocuments({ approvalStatus: APPROVAL_STATUSES.APPROVED }),
    Business.countDocuments({ approvalStatus: APPROVAL_STATUSES.REJECTED }),
    Business.countDocuments({ isSuspended: true }),
    Business.countDocuments({
      approvalStatus: APPROVAL_STATUSES.APPROVED,
      isActive: true,
      isSuspended: { $ne: true },
    }),
    Branch.countDocuments(),
    StaffMembership.countDocuments({ status: STAFF_STATUSES.ACTIVE }),
    Queue.countDocuments({ name: { $not: /^E2E Queue \d+$/i } }),
    Queue.countDocuments({ isActive: true, name: { $not: /^E2E Queue \d+$/i } }),
    QueueTicket.countDocuments(),
    QueueTicket.countDocuments({ status: TICKET_STATUSES.WAITING }),
    Appointment.countDocuments(),
    Appointment.countDocuments({ status: APPOINTMENT_STATUSES.PENDING }),
    AuditLog.countDocuments({ createdAt: { $gte: last24h } }),
    Business.find()
      .populate('owner', 'name email')
      .sort({ createdAt: -1 })
      .limit(12)
      .select('businessName slug category approvalStatus isActive isSuspended owner createdAt'),
    User.aggregate(dailyPipeline('createdAt')),
    Business.aggregate(dailyPipeline('createdAt')),
    Appointment.aggregate(dailyPipeline('createdAt')),
    QueueTicket.aggregate(dailyPipeline('joinedAt')),
  ]);

  const recentBizIds = recentBusinessesRaw.map((b) => b._id);
  const branchCounts =
    recentBizIds.length > 0
      ? await Branch.aggregate([
          { $match: { business: { $in: recentBizIds } } },
          { $group: { _id: '$business', count: { $sum: 1 } } },
        ])
      : [];
  const branchCountMap = new Map(branchCounts.map((c) => [c._id.toString(), c.count]));

  const recentBusinesses = recentBusinessesRaw.map((b) => ({
    id: b._id,
    businessName: b.businessName,
    slug: b.slug,
    category: b.category,
    approvalStatus: b.approvalStatus,
    isActive: b.isActive,
    isSuspended: Boolean(b.isSuspended),
    owner: b.owner,
    branchCount: branchCountMap.get(b._id.toString()) || 0,
    createdAt: b.createdAt,
  }));

  const toMap = (arr) => new Map(arr.map((x) => [x._id, x.count]));
  const userMap = toMap(userSeries);
  const bizMap = toMap(bizSeries);
  const apptMap = toMap(apptSeries);
  const ticketMap = toMap(ticketSeries);

  const activitySeries = [];
  for (let i = 0; i < days; i += 1) {
    const d = new Date(rangeStart.getTime() + i * 24 * 60 * 60 * 1000);
    const key = d.toISOString().slice(0, 10);
    activitySeries.push({
      date: key,
      users: userMap.get(key) || 0,
      businesses: bizMap.get(key) || 0,
      appointments: apptMap.get(key) || 0,
      tickets: ticketMap.get(key) || 0,
    });
  }

  return res.status(200).json({
    status: 'success',
    days,
    stats: {
      totalUsers,
      totalCustomers,
      totalBusinesses,
      pendingBusinesses,
      approvedBusinesses,
      rejectedBusinesses,
      suspendedBusinesses,
      activeBusinesses,
      totalBranches,
      activeStaffCount,
      totalQueues,
      activeQueues,
      totalTickets,
      waitingTickets,
      totalAppointments,
      pendingAppointments,
      recentAuditCount24h,
    },
    activitySeries,
    recentBusinesses,
    health: {
      apiStatus: 'ok',
      database: mongoose.connection.readyState === 1 ? 'connected' : 'disconnected',
      activeBusinesses,
      activeQueues,
      recentAuditCount24h,
    },
  });
});

/**
 * GET /api/admin/businesses?status=PENDING&search=...&suspended=true|false
 */
export const getBusinessesForAdmin = asyncHandler(async (req, res) => {
  const { status, search, suspended } = req.query;
  const filter = {};

  if (status) {
    const normalizedStatus = String(status).trim().toUpperCase();
    if (!VALID_STATUSES.includes(normalizedStatus)) {
      res.status(400);
      throw new Error(`Invalid status filter. Allowed values: ${VALID_STATUSES.join(', ')}`);
    }
    filter.approvalStatus = normalizedStatus;
  }

  if (suspended === 'true') filter.isSuspended = true;
  if (suspended === 'false') filter.isSuspended = { $ne: true };

  if (search && String(search).trim()) {
    const escaped = String(search)
      .trim()
      .replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    filter.$or = [
      { businessName: { $regex: escaped, $options: 'i' } },
      { email: { $regex: escaped, $options: 'i' } },
      { city: { $regex: escaped, $options: 'i' } },
      { category: { $regex: escaped, $options: 'i' } },
    ];
  }

  const businesses = await Business.find(filter)
    .populate('owner', 'name email role')
    .populate('reviewedBy', 'name email')
    .populate('suspendedBy', 'name email')
    .sort({ createdAt: -1 });

  return res.status(200).json({
    status: 'success',
    count: businesses.length,
    businesses: businesses.map(formatAdminBusiness),
  });
});

/**
 * PATCH /api/admin/businesses/:businessId/approve
 */
export const approveBusiness = asyncHandler(async (req, res) => {
  const { businessId } = req.params;

  if (!mongoose.isValidObjectId(businessId)) {
    res.status(400);
    throw new Error('Invalid business ID');
  }

  const business = await Business.findById(businessId);
  if (!business) {
    res.status(404);
    throw new Error('Business not found');
  }

  if (business.approvalStatus !== APPROVAL_STATUSES.PENDING) {
    res.status(400);
    throw new Error(
      `Cannot approve a business with status ${business.approvalStatus}`
    );
  }

  business.approvalStatus = APPROVAL_STATUSES.APPROVED;
  business.rejectionReason = '';
  business.reviewedBy = req.user.id;
  business.reviewedAt = new Date();
  await business.save();

  await business.populate([
    { path: 'owner', select: 'name email role' },
    { path: 'reviewedBy', select: 'name email' },
  ]);

  await recordAuditLog({
    actor: req.user.id,
    actorRole: req.user.role,
    action: 'BUSINESS_APPROVED',
    entityType: 'Business',
    entityId: business._id,
    business: business._id,
    metadata: { businessName: business.businessName },
  });

  return res.status(200).json({
    status: 'success',
    message: 'Business approved',
    business: formatAdminBusiness(business),
  });
});

/**
 * PATCH /api/admin/businesses/:businessId/reject
 */
export const rejectBusiness = asyncHandler(async (req, res) => {
  const { businessId } = req.params;

  if (!mongoose.isValidObjectId(businessId)) {
    res.status(400);
    throw new Error('Invalid business ID');
  }

  const reason = (req.body.rejectionReason ?? req.body.reason ?? '').toString().trim();
  if (!reason) {
    res.status(400);
    throw new Error('Rejection reason is required');
  }

  const business = await Business.findById(businessId);
  if (!business) {
    res.status(404);
    throw new Error('Business not found');
  }

  if (business.approvalStatus !== APPROVAL_STATUSES.PENDING) {
    res.status(400);
    throw new Error(
      `Cannot reject a business with status ${business.approvalStatus}`
    );
  }

  business.approvalStatus = APPROVAL_STATUSES.REJECTED;
  business.rejectionReason = reason;
  business.reviewedBy = req.user.id;
  business.reviewedAt = new Date();
  await business.save();

  await business.populate([
    { path: 'owner', select: 'name email role' },
    { path: 'reviewedBy', select: 'name email' },
  ]);

  await recordAuditLog({
    actor: req.user.id,
    actorRole: req.user.role,
    action: 'BUSINESS_REJECTED',
    entityType: 'Business',
    entityId: business._id,
    business: business._id,
    metadata: { businessName: business.businessName, rejectionReason: reason },
  });

  return res.status(200).json({
    status: 'success',
    message: 'Business rejected',
    business: formatAdminBusiness(business),
  });
});

/**
 * PATCH /api/admin/businesses/:businessId/suspend
 */
export const suspendBusiness = asyncHandler(async (req, res) => {
  const { businessId } = req.params;
  if (!mongoose.isValidObjectId(businessId)) {
    res.status(400);
    throw new Error('Invalid business ID');
  }

  const reason = (req.body.reason ?? req.body.suspensionReason ?? '').toString().trim();
  if (!reason) {
    res.status(400);
    throw new Error('Suspension reason is required');
  }

  const business = await Business.findById(businessId);
  if (!business) {
    res.status(404);
    throw new Error('Business not found');
  }

  if (business.isSuspended) {
    res.status(400);
    throw new Error('Business is already suspended');
  }

  business.isSuspended = true;
  business.suspensionReason = reason;
  business.suspendedAt = new Date();
  business.suspendedBy = req.user.id;
  await business.save();

  await business.populate([
    { path: 'owner', select: 'name email role' },
    { path: 'suspendedBy', select: 'name email' },
  ]);

  await recordAuditLog({
    actor: req.user.id,
    actorRole: req.user.role,
    action: 'BUSINESS_SUSPENDED',
    entityType: 'Business',
    entityId: business._id,
    business: business._id,
    metadata: { businessName: business.businessName, reason },
  });

  return res.status(200).json({
    status: 'success',
    message: 'Business suspended',
    business: formatAdminBusiness(business),
  });
});

/**
 * PATCH /api/admin/businesses/:businessId/reactivate
 */
export const reactivateBusiness = asyncHandler(async (req, res) => {
  const { businessId } = req.params;
  if (!mongoose.isValidObjectId(businessId)) {
    res.status(400);
    throw new Error('Invalid business ID');
  }

  const business = await Business.findById(businessId);
  if (!business) {
    res.status(404);
    throw new Error('Business not found');
  }

  if (!business.isSuspended) {
    res.status(400);
    throw new Error('Business is not currently suspended');
  }

  business.isSuspended = false;
  business.suspensionReason = '';
  business.suspendedAt = null;
  business.suspendedBy = null;
  await business.save();

  await business.populate('owner', 'name email role');

  await recordAuditLog({
    actor: req.user.id,
    actorRole: req.user.role,
    action: 'BUSINESS_REACTIVATED',
    entityType: 'Business',
    entityId: business._id,
    business: business._id,
    metadata: { businessName: business.businessName },
  });

  return res.status(200).json({
    status: 'success',
    message: 'Business reactivated',
    business: formatAdminBusiness(business),
  });
});

import mongoose from 'mongoose';
import Appointment from '../models/Appointment.js';
import Branch from '../models/Branch.js';
import Business, { APPROVAL_STATUSES } from '../models/Business.js';
import QueueTicket from '../models/QueueTicket.js';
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
 * GET /api/admin/overview
 * Platform-wide aggregate operational metrics.
 */
export const getPlatformOverview = asyncHandler(async (req, res) => {
  const [
    totalCustomers,
    totalBusinesses,
    pendingBusinesses,
    approvedBusinesses,
    rejectedBusinesses,
    suspendedBusinesses,
    totalBranches,
    activeStaffCount,
    totalTickets,
    totalAppointments,
  ] = await Promise.all([
    User.countDocuments({ role: USER_ROLES.CUSTOMER }),
    Business.countDocuments(),
    Business.countDocuments({ approvalStatus: APPROVAL_STATUSES.PENDING }),
    Business.countDocuments({ approvalStatus: APPROVAL_STATUSES.APPROVED }),
    Business.countDocuments({ approvalStatus: APPROVAL_STATUSES.REJECTED }),
    Business.countDocuments({ isSuspended: true }),
    Branch.countDocuments(),
    StaffMembership.countDocuments({ status: STAFF_STATUSES.ACTIVE }),
    QueueTicket.countDocuments(),
    Appointment.countDocuments(),
  ]);

  return res.status(200).json({
    status: 'success',
    stats: {
      totalCustomers,
      totalBusinesses,
      pendingBusinesses,
      approvedBusinesses,
      rejectedBusinesses,
      suspendedBusinesses,
      totalBranches,
      activeStaffCount,
      totalTickets,
      totalAppointments,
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

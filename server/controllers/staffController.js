import crypto from 'node:crypto';
import mongoose from 'mongoose';
import Branch from '../models/Branch.js';
import { NOTIFICATION_TYPES } from '../models/Notification.js';
import StaffMembership, { STAFF_ROLES, STAFF_STATUSES } from '../models/StaffMembership.js';
import User, { USER_ROLES } from '../models/User.js';
import { recordAuditLog } from '../services/auditService.js';
import { createNotification } from '../services/notificationService.js';
import asyncHandler from '../utils/asyncHandler.js';
import { findOwnedBusiness } from '../utils/businessAuth.js';
import { generateToken, setAuthCookie } from '../utils/jwt.js';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const STRONG_PASSWORD_REGEX = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d).{8,}$/;
const INVITE_TTL_MS = 72 * 60 * 60 * 1000;

const hashToken = (token) =>
  crypto.createHash('sha256').update(String(token)).digest('hex');

const formatStaffMembership = (m) => ({
  id: m._id,
  business: m.business,
  user: m.user,
  email: m.email,
  name: m.name,
  staffRole: m.staffRole,
  permissions: m.permissions,
  assignedBranches: m.assignedBranches,
  status: m.status,
  invitationExpiresAt: m.invitationExpiresAt,
  acceptedAt: m.acceptedAt,
  createdAt: m.createdAt,
  updatedAt: m.updatedAt,
});

const validateBranchesForBusiness = async (businessId, branchIds, res) => {
  if (!Array.isArray(branchIds) || branchIds.length === 0) {
    res.status(400);
    throw new Error('At least one assigned branch is required');
  }

  const uniqueIds = [...new Set(branchIds.map(String))];
  if (uniqueIds.some((id) => !mongoose.isValidObjectId(id))) {
    res.status(400);
    throw new Error('One or more assigned branch IDs are invalid');
  }

  const count = await Branch.countDocuments({
    _id: { $in: uniqueIds },
    business: businessId,
  });

  if (count !== uniqueIds.length) {
    res.status(400);
    throw new Error('All assigned branches must belong to this business');
  }

  return uniqueIds;
};

/**
 * POST /api/businesses/:businessId/staff/invite
 */
export const inviteStaff = asyncHandler(async (req, res) => {
  const { businessId } = req.params;
  const business = await findOwnedBusiness(businessId, req.user.id, res, {
    requireApproved: true,
  });

  const { email, name = '', staffRole, permissions = {}, assignedBranches } = req.body;

  if (!email || !EMAIL_REGEX.test(String(email).trim().toLowerCase())) {
    res.status(400);
    throw new Error('Please provide a valid staff email address');
  }

  const normalizedEmail = String(email).trim().toLowerCase();
  const resolvedRole = staffRole
    ? String(staffRole).trim().toUpperCase()
    : STAFF_ROLES.SERVICE_PROVIDER;

  if (!Object.values(STAFF_ROLES).includes(resolvedRole)) {
    res.status(400);
    throw new Error(`staffRole must be one of: ${Object.values(STAFF_ROLES).join(', ')}`);
  }

  const validBranchIds = await validateBranchesForBusiness(
    businessId,
    assignedBranches,
    res
  );

  const existing = await StaffMembership.findOne({
    business: businessId,
    email: normalizedEmail,
  });
  if (existing && existing.status === STAFF_STATUSES.ACTIVE) {
    res.status(409);
    throw new Error('This staff member is already active in your business');
  }

  const rawToken = crypto.randomBytes(32).toString('hex');
  const tokenHash = hashToken(rawToken);
  const expiresAt = new Date(Date.now() + INVITE_TTL_MS);

  const resolvedPermissions = {
    canManageQueues: permissions.canManageQueues !== undefined ? Boolean(permissions.canManageQueues) : true,
    canManageAppointments:
      permissions.canManageAppointments !== undefined ? Boolean(permissions.canManageAppointments) : true,
    canViewAnalytics: Boolean(permissions.canViewAnalytics),
  };

  let membership;
  if (existing) {
    existing.name = String(name).trim() || existing.name;
    existing.staffRole = resolvedRole;
    existing.permissions = resolvedPermissions;
    existing.assignedBranches = validBranchIds;
    existing.status = STAFF_STATUSES.PENDING;
    existing.invitationTokenHash = tokenHash;
    existing.invitationExpiresAt = expiresAt;
    existing.invitedBy = req.user.id;
    membership = await existing.save();
  } else {
    membership = await StaffMembership.create({
      business: businessId,
      email: normalizedEmail,
      name: String(name).trim(),
      staffRole: resolvedRole,
      permissions: resolvedPermissions,
      assignedBranches: validBranchIds,
      status: STAFF_STATUSES.PENDING,
      invitationTokenHash: tokenHash,
      invitationExpiresAt: expiresAt,
      invitedBy: req.user.id,
    });
  }

  await membership.populate('assignedBranches', 'branchName city isActive');

  await recordAuditLog({
    actor: req.user.id,
    actorRole: req.user.role,
    action: 'STAFF_INVITED',
    entityType: 'StaffMembership',
    entityId: membership._id,
    business: businessId,
    metadata: { email: normalizedEmail, staffRole: resolvedRole },
  });

  const existingUser = await User.findOne({ email: normalizedEmail });
  if (existingUser) {
    await createNotification({
      recipient: existingUser._id,
      type: NOTIFICATION_TYPES.STAFF_INVITATION_RECEIVED,
      title: `Staff invitation from ${business.businessName}`,
      message: `You were invited as ${resolvedRole} at ${business.businessName}.`,
      metadata: {
        businessId: business._id.toString(),
        invitationId: membership._id.toString(),
      },
    });
  }

  return res.status(201).json({
    status: 'success',
    message: 'Staff invitation created',
    staff: formatStaffMembership(membership),
    invitationToken: rawToken,
    invitationPath: `/staff/accept-invitation?token=${rawToken}`,
  });
});

/**
 * GET /api/businesses/:businessId/staff
 */
export const getBusinessStaff = asyncHandler(async (req, res) => {
  const { businessId } = req.params;
  await findOwnedBusiness(businessId, req.user.id, res);

  const staff = await StaffMembership.find({ business: businessId })
    .populate('user', 'name email role isActive')
    .populate('assignedBranches', 'branchName city isActive')
    .sort({ createdAt: -1 });

  return res.status(200).json({
    status: 'success',
    count: staff.length,
    staff: staff.map(formatStaffMembership),
  });
});

/**
 * PATCH /api/businesses/:businessId/staff/:staffId
 */
export const updateBusinessStaff = asyncHandler(async (req, res) => {
  const { businessId, staffId } = req.params;
  await findOwnedBusiness(businessId, req.user.id, res, { requireApproved: true });

  if (!mongoose.isValidObjectId(staffId)) {
    res.status(400);
    throw new Error('Invalid staff membership ID');
  }

  const membership = await StaffMembership.findOne({
    _id: staffId,
    business: businessId,
  });
  if (!membership) {
    res.status(404);
    throw new Error('Staff membership not found');
  }

  if (req.body.staffRole) {
    const role = String(req.body.staffRole).trim().toUpperCase();
    if (!Object.values(STAFF_ROLES).includes(role)) {
      res.status(400);
      throw new Error(`staffRole must be one of: ${Object.values(STAFF_ROLES).join(', ')}`);
    }
    membership.staffRole = role;
  }

  if (req.body.permissions && typeof req.body.permissions === 'object') {
    const p = req.body.permissions;
    if (p.canManageQueues !== undefined) {
      membership.permissions.canManageQueues = Boolean(p.canManageQueues);
    }
    if (p.canManageAppointments !== undefined) {
      membership.permissions.canManageAppointments = Boolean(p.canManageAppointments);
    }
    if (p.canViewAnalytics !== undefined) {
      membership.permissions.canViewAnalytics = Boolean(p.canViewAnalytics);
    }
  }

  if (req.body.assignedBranches !== undefined) {
    membership.assignedBranches = await validateBranchesForBusiness(
      businessId,
      req.body.assignedBranches,
      res
    );
  }

  if (req.body.status) {
    const nextStatus = String(req.body.status).trim().toUpperCase();
    if (![STAFF_STATUSES.ACTIVE, STAFF_STATUSES.DEACTIVATED].includes(nextStatus)) {
      res.status(400);
      throw new Error('Status can only be updated to ACTIVE or DEACTIVATED');
    }
    if (nextStatus === STAFF_STATUSES.ACTIVE && !membership.user) {
      res.status(400);
      throw new Error('Cannot activate a staff member before they accept their invitation');
    }
    membership.status = nextStatus;
  }

  await membership.save();
  await membership.populate([
    { path: 'user', select: 'name email role isActive' },
    { path: 'assignedBranches', select: 'branchName city isActive' },
  ]);

  await recordAuditLog({
    actor: req.user.id,
    actorRole: req.user.role,
    action: 'STAFF_UPDATED',
    entityType: 'StaffMembership',
    entityId: membership._id,
    business: businessId,
    metadata: { status: membership.status, staffRole: membership.staffRole },
  });

  return res.status(200).json({
    status: 'success',
    message: 'Staff membership updated',
    staff: formatStaffMembership(membership),
  });
});

/**
 * DELETE /api/businesses/:businessId/staff/:staffId
 */
export const removeBusinessStaff = asyncHandler(async (req, res) => {
  const { businessId, staffId } = req.params;
  await findOwnedBusiness(businessId, req.user.id, res);

  if (!mongoose.isValidObjectId(staffId)) {
    res.status(400);
    throw new Error('Invalid staff membership ID');
  }

  const deleted = await StaffMembership.findOneAndDelete({
    _id: staffId,
    business: businessId,
  });

  if (!deleted) {
    res.status(404);
    throw new Error('Staff membership not found');
  }

  return res.status(200).json({
    status: 'success',
    message: 'Staff member removed',
  });
});

/**
 * GET /api/staff/invitations/preview?token=...
 */
export const previewInvitation = asyncHandler(async (req, res) => {
  const { token } = req.query;
  if (!token) {
    res.status(400);
    throw new Error('Invitation token is required');
  }

  const membership = await StaffMembership.findOne({
    invitationTokenHash: hashToken(token),
    status: STAFF_STATUSES.PENDING,
    invitationExpiresAt: { $gt: new Date() },
  })
    .populate('business', 'businessName category')
    .populate('assignedBranches', 'branchName city');

  if (!membership) {
    res.status(404);
    throw new Error('Invitation is invalid or has expired');
  }

  const existingUser = await User.findOne({ email: membership.email }).select('email role');

  return res.status(200).json({
    status: 'success',
    invitation: {
      email: membership.email,
      name: membership.name,
      staffRole: membership.staffRole,
      business: membership.business,
      assignedBranches: membership.assignedBranches,
      expiresAt: membership.invitationExpiresAt,
      accountExists: Boolean(existingUser),
    },
  });
});

/**
 * POST /api/staff/invitations/accept
 */
export const acceptInvitation = asyncHandler(async (req, res) => {
  const { token, name, password } = req.body;

  if (!token) {
    res.status(400);
    throw new Error('Invitation token is required');
  }

  const membership = await StaffMembership.findOne({
    invitationTokenHash: hashToken(token),
    status: STAFF_STATUSES.PENDING,
    invitationExpiresAt: { $gt: new Date() },
  });

  if (!membership) {
    res.status(404);
    throw new Error('Invitation is invalid or has expired');
  }

  let user = await User.findOne({ email: membership.email }).select('+password');

  if (user) {
    if (!user.isActive) {
      res.status(403);
      throw new Error('Account is inactive. Please contact support.');
    }
    if (user.role === USER_ROLES.PLATFORM_ADMIN || user.role === USER_ROLES.BUSINESS_OWNER) {
      res.status(403);
      throw new Error('Platform admins and business owners cannot accept staff invitations');
    }
    if (!password || !(await user.comparePassword(String(password)))) {
      res.status(401);
      throw new Error('Please enter your existing account password to accept this invitation');
    }
    if (user.role === USER_ROLES.CUSTOMER) {
      user.role = USER_ROLES.BUSINESS_STAFF;
      await user.save();
    }
  } else {
    if (!name || !String(name).trim()) {
      res.status(400);
      throw new Error('Full name is required to create your staff account');
    }
    if (!password || !STRONG_PASSWORD_REGEX.test(String(password))) {
      res.status(400);
      throw new Error(
        'Password must be at least 8 characters and include uppercase, lowercase, and a number'
      );
    }
    user = await User.create({
      name: String(name).trim(),
      email: membership.email,
      password: String(password),
      role: USER_ROLES.BUSINESS_STAFF,
      isActive: true,
    });
  }

  membership.user = user._id;
  membership.name = user.name;
  membership.status = STAFF_STATUSES.ACTIVE;
  membership.invitationTokenHash = null;
  membership.invitationExpiresAt = null;
  membership.acceptedAt = new Date();
  await membership.save();

  const authToken = generateToken({
    sub: user._id.toString(),
    role: user.role,
  });
  setAuthCookie(res, authToken);

  return res.status(200).json({
    status: 'success',
    message: 'Invitation accepted',
    user: {
      id: user._id,
      name: user.name,
      email: user.email,
      role: user.role,
      isActive: user.isActive,
    },
    staff: formatStaffMembership(membership),
  });
});

/**
 * GET /api/staff/my-assignments
 */
export const getMyStaffAssignments = asyncHandler(async (req, res) => {
  const assignments = await StaffMembership.find({
    user: req.user.id,
    status: STAFF_STATUSES.ACTIVE,
  })
    .populate('business', 'businessName slug category approvalStatus')
    .populate('assignedBranches', 'branchName address city state country contactNumber isActive');

  return res.status(200).json({
    status: 'success',
    assignments: assignments.map(formatStaffMembership),
  });
});

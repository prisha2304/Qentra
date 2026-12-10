import mongoose from 'mongoose';
import Business, { APPROVAL_STATUSES } from '../models/Business.js';
import StaffMembership, { STAFF_STATUSES } from '../models/StaffMembership.js';
import { USER_ROLES } from '../models/User.js';

/**
 * Load a business by ID and enforce owner (and optionally APPROVED status) checks.
 */
export const findOwnedBusiness = async (
  businessId,
  userId,
  res,
  { requireApproved = false } = {}
) => {
  if (!mongoose.isValidObjectId(businessId)) {
    res.status(400);
    throw new Error('Invalid business ID');
  }

  const business = await Business.findById(businessId);
  if (!business) {
    res.status(404);
    throw new Error('Business not found');
  }

  if (business.owner.toString() !== userId) {
    res.status(403);
    throw new Error('Access denied. You do not own this business.');
  }

  if (requireApproved && business.approvalStatus !== APPROVAL_STATUSES.APPROVED) {
    res.status(403);
    throw new Error(
      `Only approved businesses can perform this action (current status: ${business.approvalStatus}).`
    );
  }

  if (requireApproved && business.isSuspended) {
    res.status(403);
    throw new Error('Business is currently suspended.');
  }

  return business;
};

/**
 * Verify that an authenticated BUSINESS_OWNER or BUSINESS_STAFF user can access
 * a business (and optionally a specific branch and permission).
 * Returns { business, membership, allowedBranchIds }.
 */
export const verifyBusinessAndBranchAccess = async (
  businessId,
  branchId,
  user,
  res,
  { requireApproved = false, requiredPermission = null } = {}
) => {
  if (!mongoose.isValidObjectId(businessId)) {
    res.status(400);
    throw new Error('Invalid business ID');
  }

  const business = await Business.findById(businessId);
  if (!business) {
    res.status(404);
    throw new Error('Business not found');
  }

  if (requireApproved && business.approvalStatus !== APPROVAL_STATUSES.APPROVED) {
    res.status(403);
    throw new Error(
      `Only approved businesses can perform this action (current status: ${business.approvalStatus}).`
    );
  }

  if (requireApproved && business.isSuspended) {
    res.status(403);
    throw new Error('Business is currently suspended.');
  }

  if (user.role === USER_ROLES.BUSINESS_OWNER) {
    if (business.owner.toString() !== user.id) {
      res.status(403);
      throw new Error('Access denied. You do not own this business.');
    }
    return { business, membership: null, allowedBranchIds: null };
  }

  if (user.role === USER_ROLES.BUSINESS_STAFF) {
    const membership = await StaffMembership.findOne({
      business: businessId,
      user: user.id,
      status: STAFF_STATUSES.ACTIVE,
    });

    if (!membership) {
      res.status(403);
      throw new Error('Access denied. You are not an active staff member of this business.');
    }

    if (requiredPermission && !membership.permissions?.[requiredPermission]) {
      res.status(403);
      throw new Error(`Access denied. Missing required permission: ${requiredPermission}.`);
    }

    const allowedBranchIds = membership.assignedBranches.map((id) => id.toString());

    if (branchId && !allowedBranchIds.includes(branchId.toString())) {
      res.status(403);
      throw new Error('Access denied. You are not assigned to this branch.');
    }

    return { business, membership, allowedBranchIds };
  }

  res.status(403);
  throw new Error('Access denied. Insufficient permissions.');
};

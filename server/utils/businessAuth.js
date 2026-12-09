import mongoose from 'mongoose';
import Business, { APPROVAL_STATUSES } from '../models/Business.js';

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

  return business;
};

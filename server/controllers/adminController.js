import mongoose from 'mongoose';
import Business, { APPROVAL_STATUSES } from '../models/Business.js';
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
  createdAt: business.createdAt,
  updatedAt: business.updatedAt,
});

/**
 * GET /api/admin/businesses?status=PENDING
 * List businesses for Platform Admin review, optionally filtered by approvalStatus.
 */
export const getBusinessesForAdmin = asyncHandler(async (req, res) => {
  const { status } = req.query;
  const filter = {};

  if (status) {
    const normalizedStatus = String(status).trim().toUpperCase();
    if (!VALID_STATUSES.includes(normalizedStatus)) {
      res.status(400);
      throw new Error(`Invalid status filter. Allowed values: ${VALID_STATUSES.join(', ')}`);
    }
    filter.approvalStatus = normalizedStatus;
  }

  const businesses = await Business.find(filter)
    .populate('owner', 'name email role')
    .populate('reviewedBy', 'name email')
    .sort({ createdAt: -1 });

  return res.status(200).json({
    status: 'success',
    count: businesses.length,
    businesses: businesses.map(formatAdminBusiness),
  });
});

/**
 * PATCH /api/admin/businesses/:businessId/approve
 * Approve a PENDING business application.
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

  return res.status(200).json({
    status: 'success',
    message: 'Business approved',
    business: formatAdminBusiness(business),
  });
});

/**
 * PATCH /api/admin/businesses/:businessId/reject
 * Reject a PENDING business application with a mandatory rejection reason.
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

  return res.status(200).json({
    status: 'success',
    message: 'Business rejected',
    business: formatAdminBusiness(business),
  });
});

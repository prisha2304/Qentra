import mongoose from 'mongoose';
import Business, { APPROVAL_STATUSES, BUSINESS_CATEGORIES } from '../models/Business.js';
import { recordAuditLog } from '../services/auditService.js';
import asyncHandler from '../utils/asyncHandler.js';
import { isValidTimeZone } from '../utils/scheduling.js';
import { generateUniqueSlug } from '../utils/slug.js';

const REQUIRED_FIELDS = [
  'businessName',
  'category',
  'description',
  'email',
  'phone',
  'address',
  'city',
  'state',
  'country',
  'postalCode',
];

const EDITABLE_FIELDS = [
  'businessName',
  'category',
  'description',
  'email',
  'phone',
  'website',
  'address',
  'city',
  'state',
  'country',
  'postalCode',
  'timezone',
  'operatingHours',
  'bookingPolicies',
  'defaultQueueSettings',
];

const RESTRICTED_UPDATE_FIELDS = [
  'owner',
  'approvalStatus',
  'rejectionReason',
  'reviewedBy',
  'reviewedAt',
  'slug',
  'isActive',
  'isSuspended',
  'suspensionReason',
  'suspendedAt',
  'suspendedBy',
];

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const formatSafeBusiness = (business) => ({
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
  timezone: business.timezone,
  operatingHours: business.operatingHours,
  bookingPolicies: business.bookingPolicies,
  defaultQueueSettings: business.defaultQueueSettings,
  owner: business.owner,
  approvalStatus: business.approvalStatus,
  rejectionReason: business.rejectionReason,
  reviewedBy: business.reviewedBy,
  reviewedAt: business.reviewedAt,
  isActive: business.isActive,
  isSuspended: business.isSuspended,
  suspensionReason: business.suspensionReason,
  createdAt: business.createdAt,
  updatedAt: business.updatedAt,
});

/**
 * POST /api/businesses
 * Register a new business owned by the authenticated BUSINESS_OWNER.
 */
export const createBusiness = asyncHandler(async (req, res) => {
  const missing = REQUIRED_FIELDS.filter(
    (field) => !req.body[field] || !String(req.body[field]).trim()
  );
  if (missing.length > 0) {
    res.status(400);
    throw new Error(`Missing required field(s): ${missing.join(', ')}`);
  }

  const businessName = String(req.body.businessName).trim();
  const category = String(req.body.category).trim().toUpperCase();
  const description = String(req.body.description).trim();
  const email = String(req.body.email).trim().toLowerCase();
  const phone = String(req.body.phone).trim();
  const website = req.body.website ? String(req.body.website).trim() : '';

  if (!BUSINESS_CATEGORIES.includes(category)) {
    res.status(400);
    throw new Error(`Category must be one of: ${BUSINESS_CATEGORIES.join(', ')}`);
  }

  if (!EMAIL_REGEX.test(email)) {
    res.status(400);
    throw new Error('Please provide a valid business email');
  }

  // Prevent duplicate business email or duplicate business name under the same owner
  const escapedName = businessName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const duplicate = await Business.findOne({
    $or: [
      { email },
      {
        owner: req.user.id,
        businessName: { $regex: `^${escapedName}$`, $options: 'i' },
      },
    ],
  });

  if (duplicate) {
    res.status(409);
    throw new Error('A business with this name or email already exists');
  }

  const slug = await generateUniqueSlug(businessName);

  const business = await Business.create({
    businessName,
    slug,
    category,
    description,
    email,
    phone,
    website,
    address: String(req.body.address).trim(),
    city: String(req.body.city).trim(),
    state: String(req.body.state).trim(),
    country: String(req.body.country).trim(),
    postalCode: String(req.body.postalCode).trim(),
    owner: req.user.id,
    approvalStatus: APPROVAL_STATUSES.PENDING,
    rejectionReason: '',
    reviewedBy: null,
    reviewedAt: null,
  });

  return res.status(201).json({
    status: 'success',
    message: 'Business submitted for approval',
    business: formatSafeBusiness(business),
  });
});

/**
 * GET /api/businesses/my-businesses
 * List businesses owned by the authenticated BUSINESS_OWNER.
 */
export const getMyBusinesses = asyncHandler(async (req, res) => {
  const businesses = await Business.find({ owner: req.user.id }).sort({ createdAt: -1 });

  return res.status(200).json({
    status: 'success',
    count: businesses.length,
    businesses: businesses.map(formatSafeBusiness),
  });
});

/**
 * GET /api/businesses/:businessId
 * Get details of a single business owned by the authenticated BUSINESS_OWNER.
 */
export const getMyBusinessById = asyncHandler(async (req, res) => {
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

  if (business.owner.toString() !== req.user.id) {
    res.status(403);
    throw new Error('Access denied. You do not own this business.');
  }

  return res.status(200).json({
    status: 'success',
    business: formatSafeBusiness(business),
  });
});

/**
 * PATCH /api/businesses/:businessId
 * Update permitted profile fields for a business owned by the authenticated BUSINESS_OWNER.
 */
export const updateMyBusiness = asyncHandler(async (req, res) => {
  const { businessId } = req.params;

  if (!mongoose.isValidObjectId(businessId)) {
    res.status(400);
    throw new Error('Invalid business ID');
  }

  const attemptedRestricted = RESTRICTED_UPDATE_FIELDS.filter(
    (field) => Object.prototype.hasOwnProperty.call(req.body, field)
  );
  if (attemptedRestricted.length > 0) {
    res.status(403);
    throw new Error(
      `Owners cannot modify restricted field(s): ${attemptedRestricted.join(', ')}`
    );
  }

  const business = await Business.findById(businessId);
  if (!business) {
    res.status(404);
    throw new Error('Business not found');
  }

  if (business.owner.toString() !== req.user.id) {
    res.status(403);
    throw new Error('Access denied. You do not own this business.');
  }

  for (const field of EDITABLE_FIELDS) {
    if (Object.prototype.hasOwnProperty.call(req.body, field)) {
      const raw = req.body[field];
      if (field === 'category') {
        business.category = String(raw).trim().toUpperCase();
      } else if (field === 'email') {
        business.email = String(raw).trim().toLowerCase();
      } else if (field === 'website') {
        business.website = raw ? String(raw).trim() : '';
      } else if (field === 'timezone') {
        const tz = String(raw || 'UTC').trim();
        if (!isValidTimeZone(tz)) {
          res.status(400);
          throw new Error(`Invalid IANA timezone: ${tz}`);
        }
        business.timezone = tz;
      } else if (
        field === 'operatingHours' ||
        field === 'bookingPolicies' ||
        field === 'defaultQueueSettings'
      ) {
        if (raw && typeof raw === 'object') {
          business[field] = { ...(business[field]?.toObject?.() || business[field] || {}), ...raw };
        }
      } else {
        business[field] = String(raw).trim();
      }
    }
  }

  await business.save();

  await recordAuditLog({
    actor: req.user.id,
    actorRole: req.user.role,
    action: 'BUSINESS_UPDATED',
    entityType: 'Business',
    entityId: business._id,
    business: business._id,
    metadata: { updatedFields: Object.keys(req.body) },
  });

  return res.status(200).json({
    status: 'success',
    message: 'Business profile updated',
    business: formatSafeBusiness(business),
  });
});

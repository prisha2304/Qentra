import mongoose from 'mongoose';
import Branch from '../models/Branch.js';
import { recordAuditLog } from '../services/auditService.js';
import asyncHandler from '../utils/asyncHandler.js';
import { findOwnedBusiness } from '../utils/businessAuth.js';
import { isValidTimeZone } from '../utils/scheduling.js';

const REQUIRED_FIELDS = [
  'branchName',
  'address',
  'city',
  'state',
  'country',
  'contactNumber',
];

const EDITABLE_FIELDS = [
  'branchName',
  'address',
  'city',
  'state',
  'country',
  'contactNumber',
  'isActive',
  'useBusinessHours',
  'timezone',
  'operatingHours',
  'holidays',
  'temporaryClosure',
  'location',
];

const parseLocationInput = (loc, res) => {
  if (!loc || typeof loc !== 'object') return { latitude: null, longitude: null };
  let lat = null;
  let lng = null;
  if (loc.latitude !== undefined && loc.latitude !== null && loc.latitude !== '') {
    lat = Number(loc.latitude);
    if (!Number.isFinite(lat) || lat < -90 || lat > 90) {
      res.status(400);
      throw new Error('Branch latitude must be between -90 and 90');
    }
  }
  if (loc.longitude !== undefined && loc.longitude !== null && loc.longitude !== '') {
    lng = Number(loc.longitude);
    if (!Number.isFinite(lng) || lng < -180 || lng > 180) {
      res.status(400);
      throw new Error('Branch longitude must be between -180 and 180');
    }
  }
  return { latitude: lat, longitude: lng };
};

const formatSafeBranch = (branch) => ({
  id: branch._id,
  business: branch.business,
  branchName: branch.branchName,
  address: branch.address,
  city: branch.city,
  state: branch.state,
  country: branch.country,
  location: branch.location || { latitude: null, longitude: null },
  contactNumber: branch.contactNumber,
  useBusinessHours: branch.useBusinessHours,
  timezone: branch.timezone,
  operatingHours: branch.operatingHours,
  holidays: branch.holidays,
  temporaryClosure: branch.temporaryClosure,
  isActive: branch.isActive,
  createdAt: branch.createdAt,
  updatedAt: branch.updatedAt,
});

const findOwnedBranch = async (businessId, branchId, userId, res, options) => {
  await findOwnedBusiness(businessId, userId, res, options);

  if (!mongoose.isValidObjectId(branchId)) {
    res.status(400);
    throw new Error('Invalid branch ID');
  }

  const branch = await Branch.findOne({ _id: branchId, business: businessId });
  if (!branch) {
    res.status(404);
    throw new Error('Branch not found for this business');
  }

  return branch;
};

/**
 * POST /api/businesses/:businessId/branches
 */
export const createBranch = asyncHandler(async (req, res) => {
  const { businessId } = req.params;
  await findOwnedBusiness(businessId, req.user.id, res, { requireApproved: true });

  const missing = REQUIRED_FIELDS.filter(
    (field) => !req.body[field] || !String(req.body[field]).trim()
  );
  if (missing.length > 0) {
    res.status(400);
    throw new Error(`Missing required field(s): ${missing.join(', ')}`);
  }

  const branchName = String(req.body.branchName).trim();
  const escaped = branchName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const existing = await Branch.findOne({
    business: businessId,
    branchName: { $regex: `^${escaped}$`, $options: 'i' },
  });
  if (existing) {
    res.status(409);
    throw new Error('A branch with this name already exists for this business');
  }

  const location = parseLocationInput(req.body.location, res);

  const branch = await Branch.create({
    business: businessId,
    branchName,
    address: String(req.body.address).trim(),
    city: String(req.body.city).trim(),
    state: String(req.body.state).trim(),
    country: String(req.body.country).trim(),
    contactNumber: String(req.body.contactNumber).trim(),
    location,
  });

  await recordAuditLog({
    actor: req.user.id,
    actorRole: req.user.role,
    action: 'BRANCH_CREATED',
    entityType: 'Branch',
    entityId: branch._id,
    business: businessId,
    branch: branch._id,
    metadata: { branchName: branch.branchName, city: branch.city },
  });

  return res.status(201).json({
    status: 'success',
    message: 'Branch created',
    branch: formatSafeBranch(branch),
  });
});

/**
 * GET /api/businesses/:businessId/branches
 */
export const getBranches = asyncHandler(async (req, res) => {
  const { businessId } = req.params;
  await findOwnedBusiness(businessId, req.user.id, res);

  const branches = await Branch.find({ business: businessId }).sort({ createdAt: -1 });

  return res.status(200).json({
    status: 'success',
    count: branches.length,
    branches: branches.map(formatSafeBranch),
  });
});

/**
 * GET /api/businesses/:businessId/branches/:branchId
 */
export const getBranchById = asyncHandler(async (req, res) => {
  const { businessId, branchId } = req.params;
  const branch = await findOwnedBranch(businessId, branchId, req.user.id, res);

  return res.status(200).json({
    status: 'success',
    branch: formatSafeBranch(branch),
  });
});

/**
 * PATCH /api/businesses/:businessId/branches/:branchId
 */
export const updateBranch = asyncHandler(async (req, res) => {
  const { businessId, branchId } = req.params;
  const branch = await findOwnedBranch(businessId, branchId, req.user.id, res, {
    requireApproved: true,
  });

  for (const field of EDITABLE_FIELDS) {
    if (Object.prototype.hasOwnProperty.call(req.body, field)) {
      const raw = req.body[field];
      if (field === 'isActive' || field === 'useBusinessHours') {
        branch[field] = Boolean(raw);
      } else if (field === 'timezone') {
        const tz = String(raw || '').trim();
        if (tz && !isValidTimeZone(tz)) {
          res.status(400);
          throw new Error(`Invalid IANA timezone: ${tz}`);
        }
        branch.timezone = tz;
      } else if (field === 'operatingHours' || field === 'temporaryClosure') {
        if (raw && typeof raw === 'object') {
          branch[field] = { ...(branch[field]?.toObject?.() || branch[field] || {}), ...raw };
        }
      } else if (field === 'holidays') {
        if (Array.isArray(raw)) {
          branch.holidays = raw;
        }
      } else if (field === 'location') {
        branch.location = parseLocationInput(raw, res);
      } else {
        branch[field] = String(raw).trim();
      }
    }
  }

  await branch.save();

  await recordAuditLog({
    actor: req.user.id,
    actorRole: req.user.role,
    action: 'BRANCH_UPDATED',
    entityType: 'Branch',
    entityId: branch._id,
    business: businessId,
    branch: branch._id,
    metadata: { updatedFields: Object.keys(req.body) },
  });

  return res.status(200).json({
    status: 'success',
    message: 'Branch updated',
    branch: formatSafeBranch(branch),
  });
});

/**
 * PATCH /api/businesses/:businessId/branches/:branchId/deactivate
 */
export const deactivateBranch = asyncHandler(async (req, res) => {
  const { businessId, branchId } = req.params;
  const branch = await findOwnedBranch(businessId, branchId, req.user.id, res, {
    requireApproved: true,
  });

  branch.isActive = false;
  await branch.save();

  await recordAuditLog({
    actor: req.user.id,
    actorRole: req.user.role,
    action: 'BRANCH_DEACTIVATED',
    entityType: 'Branch',
    entityId: branch._id,
    business: businessId,
    branch: branch._id,
    metadata: { branchName: branch.branchName },
  });

  return res.status(200).json({
    status: 'success',
    message: 'Branch deactivated',
    branch: formatSafeBranch(branch),
  });
});

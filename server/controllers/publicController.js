import mongoose from 'mongoose';
import Branch from '../models/Branch.js';
import Business, { APPROVAL_STATUSES } from '../models/Business.js';
import Queue from '../models/Queue.js';
import Service from '../models/Service.js';
import asyncHandler from '../utils/asyncHandler.js';

/**
 * GET /api/public/businesses?search=...&category=...&city=...
 * Public discovery of approved, active, non-suspended businesses.
 */
export const discoverBusinesses = asyncHandler(async (req, res) => {
  const { search, category, city, page = '1', limit = '12' } = req.query;
  const pageNum = Math.max(Number(page) || 1, 1);
  const limitNum = Math.min(Math.max(Number(limit) || 12, 1), 60);

  const filter = {
    approvalStatus: APPROVAL_STATUSES.APPROVED,
    isActive: true,
    isSuspended: { $ne: true },
  };

  if (category && String(category).trim() && String(category).toUpperCase() !== 'ALL') {
    filter.category = String(category).trim().toUpperCase();
  }

  if (city && String(city).trim()) {
    const escapedCity = String(city).trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    filter.city = { $regex: escapedCity, $options: 'i' };
  }

  if (search && String(search).trim()) {
    const escaped = String(search).trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    filter.$or = [
      { businessName: { $regex: escaped, $options: 'i' } },
      { description: { $regex: escaped, $options: 'i' } },
      { city: { $regex: escaped, $options: 'i' } },
      { category: { $regex: escaped, $options: 'i' } },
    ];
  }

  const [businesses, total] = await Promise.all([
    Business.find(filter)
      .select('businessName slug category description city state country website timezone')
      .sort({ businessName: 1 })
      .skip((pageNum - 1) * limitNum)
      .limit(limitNum),
    Business.countDocuments(filter),
  ]);

  const bizIds = businesses.map((b) => b._id);

  const [branchCounts, serviceCounts] = await Promise.all([
    Branch.aggregate([
      { $match: { business: { $in: bizIds }, isActive: true } },
      { $group: { _id: '$business', count: { $sum: 1 } } },
    ]),
    Service.aggregate([
      { $match: { business: { $in: bizIds }, isActive: true } },
      { $group: { _id: '$business', count: { $sum: 1 } } },
    ]),
  ]);

  const branchCountMap = new Map(branchCounts.map((c) => [c._id.toString(), c.count]));
  const serviceCountMap = new Map(serviceCounts.map((c) => [c._id.toString(), c.count]));

  return res.status(200).json({
    status: 'success',
    page: pageNum,
    limit: limitNum,
    total,
    totalPages: Math.ceil(total / limitNum) || 1,
    businesses: businesses.map((b) => {
      const id = b._id.toString();
      return {
        ...b.toJSON(),
        activeBranchesCount: branchCountMap.get(id) || 0,
        activeServicesCount: serviceCountMap.get(id) || 0,
      };
    }),
  });
});

/**
 * GET /api/public/businesses/:slugOrId
 */
export const getPublicBusinessProfile = asyncHandler(async (req, res) => {
  const { slugOrId } = req.params;

  const baseFilter = {
    approvalStatus: APPROVAL_STATUSES.APPROVED,
    isActive: true,
    isSuspended: { $ne: true },
  };

  const query = mongoose.isValidObjectId(slugOrId)
    ? { ...baseFilter, _id: slugOrId }
    : { ...baseFilter, slug: String(slugOrId).toLowerCase() };

  const business = await Business.findOne(query).select(
    'businessName slug category description email phone website address city state country postalCode timezone operatingHours bookingPolicies'
  );

  if (!business) {
    res.status(404);
    throw new Error('Business not found');
  }

  const [branches, rawServices] = await Promise.all([
    Branch.find({ business: business._id, isActive: true }).select(
      'branchName address city state country contactNumber location timezone useBusinessHours operatingHours holidays temporaryClosure'
    ),
    Service.find({ business: business._id, isActive: true })
      .populate('branch', 'branchName city isActive')
      .select('branch serviceName description durationMinutes price'),
  ]);

  const activeBranchIds = branches.map((b) => b._id);
  const activeBranchIdSet = new Set(activeBranchIds.map((id) => id.toString()));
  const services = rawServices.filter(
    (s) => !s.branch || activeBranchIdSet.has(s.branch._id.toString())
  );

  const rawQueues = await Queue.find({
    business: business._id,
    branch: { $in: activeBranchIds },
    isActive: true,
    name: { $not: /^E2E Queue \d+$/i },
  })
    .populate('branch', 'branchName city')
    .populate('service', 'serviceName isActive branch')
    .select('branch service name averageServiceMinutes isPaused maxActiveTickets');

  const queues = rawQueues.filter((q) => {
    if (!q.service) return true;
    if (!q.service.isActive) return false;
    if (q.service.branch && q.service.branch.toString() !== q.branch._id.toString()) {
      return false;
    }
    return true;
  });

  return res.status(200).json({
    status: 'success',
    business,
    branches,
    services,
    queues,
  });
});

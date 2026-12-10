import mongoose from 'mongoose';
import AuditLog from '../models/AuditLog.js';
import Business from '../models/Business.js';
import { USER_ROLES } from '../models/User.js';
import asyncHandler from '../utils/asyncHandler.js';

/**
 * GET /api/audit-logs
 * Paginated, filtered audit logs. BUSINESS_OWNER sees only their own businesses;
 * PLATFORM_ADMIN can view across all businesses.
 */
export const getAuditLogs = asyncHandler(async (req, res) => {
  const {
    businessId,
    action,
    entityType,
    startDate,
    endDate,
    page = '1',
    limit = '25',
  } = req.query;

  const pageNum = Math.max(Number(page) || 1, 1);
  const limitNum = Math.min(Math.max(Number(limit) || 25, 1), 100);
  const filter = {};

  if (req.user.role === USER_ROLES.BUSINESS_OWNER) {
    const owned = await Business.find({ owner: req.user.id }).select('_id');
    const ownedIds = owned.map((b) => b._id.toString());

    if (businessId) {
      if (!ownedIds.includes(String(businessId))) {
        res.status(403);
        throw new Error('Access denied. You do not own this business.');
      }
      filter.business = businessId;
    } else {
      filter.business = { $in: ownedIds };
    }
  } else if (req.user.role === USER_ROLES.PLATFORM_ADMIN) {
    if (businessId) {
      if (!mongoose.isValidObjectId(businessId)) {
        res.status(400);
        throw new Error('Invalid businessId');
      }
      filter.business = businessId;
    }
  }

  if (action) filter.action = String(action).trim().toUpperCase();
  if (entityType) filter.entityType = String(entityType).trim();

  if (startDate || endDate) {
    filter.createdAt = {};
    if (startDate) filter.createdAt.$gte = new Date(startDate);
    if (endDate) filter.createdAt.$lte = new Date(endDate);
  }

  const [logs, total] = await Promise.all([
    AuditLog.find(filter)
      .populate('actor', 'name email role')
      .populate('business', 'businessName')
      .populate('branch', 'branchName')
      .sort({ createdAt: -1 })
      .skip((pageNum - 1) * limitNum)
      .limit(limitNum),
    AuditLog.countDocuments(filter),
  ]);

  return res.status(200).json({
    status: 'success',
    page: pageNum,
    limit: limitNum,
    total,
    totalPages: Math.ceil(total / limitNum) || 1,
    logs,
  });
});

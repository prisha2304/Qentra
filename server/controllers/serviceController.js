import mongoose from 'mongoose';
import Branch from '../models/Branch.js';
import Service from '../models/Service.js';
import { recordAuditLog } from '../services/auditService.js';
import asyncHandler from '../utils/asyncHandler.js';
import { findOwnedBusiness } from '../utils/businessAuth.js';

const formatSafeService = (service) => ({
  id: service._id,
  business: service.business,
  branch: service.branch,
  serviceName: service.serviceName,
  description: service.description,
  durationMinutes: service.durationMinutes,
  price: service.price,
  isActive: service.isActive,
  createdAt: service.createdAt,
  updatedAt: service.updatedAt,
});

const validateBranchOwnership = async (businessId, branchId, res) => {
  if (!branchId) return null;

  if (!mongoose.isValidObjectId(branchId)) {
    res.status(400);
    throw new Error('Invalid branch ID');
  }

  const branch = await Branch.findOne({ _id: branchId, business: businessId });
  if (!branch) {
    res.status(404);
    throw new Error('Selected branch does not belong to this business');
  }

  return branch._id;
};

const validateDurationAndPrice = (durationMinutes, price, res) => {
  const parsedDuration = Number(durationMinutes);
  if (!Number.isInteger(parsedDuration) || parsedDuration < 1 || parsedDuration > 1440) {
    res.status(400);
    throw new Error('Duration must be a whole number between 1 and 1440 minutes');
  }

  const parsedPrice = Number(price);
  if (!Number.isFinite(parsedPrice) || parsedPrice < 0) {
    res.status(400);
    throw new Error('Price must be a valid non-negative number');
  }

  return { parsedDuration, parsedPrice };
};

const findOwnedService = async (businessId, serviceId, userId, res, options) => {
  await findOwnedBusiness(businessId, userId, res, options);

  if (!mongoose.isValidObjectId(serviceId)) {
    res.status(400);
    throw new Error('Invalid service ID');
  }

  const service = await Service.findOne({ _id: serviceId, business: businessId });
  if (!service) {
    res.status(404);
    throw new Error('Service not found for this business');
  }

  return service;
};

/**
 * POST /api/businesses/:businessId/services
 */
export const createService = asyncHandler(async (req, res) => {
  const { businessId } = req.params;
  await findOwnedBusiness(businessId, req.user.id, res, { requireApproved: true });

  const { serviceName, description, durationMinutes, price, branch } = req.body;

  if (
    !serviceName ||
    !String(serviceName).trim() ||
    !description ||
    !String(description).trim() ||
    durationMinutes === undefined ||
    price === undefined
  ) {
    res.status(400);
    throw new Error('serviceName, description, durationMinutes, and price are required');
  }

  const { parsedDuration, parsedPrice } = validateDurationAndPrice(
    durationMinutes,
    price,
    res
  );
  const validBranchId = await validateBranchOwnership(businessId, branch || null, res);

  const service = await Service.create({
    business: businessId,
    branch: validBranchId,
    serviceName: String(serviceName).trim(),
    description: String(description).trim(),
    durationMinutes: parsedDuration,
    price: parsedPrice,
  });

  await service.populate('branch', 'branchName city isActive');

  await recordAuditLog({
    actor: req.user.id,
    actorRole: req.user.role,
    action: 'SERVICE_CREATED',
    entityType: 'Service',
    entityId: service._id,
    business: businessId,
    branch: validBranchId,
    metadata: { serviceName: service.serviceName },
  });

  return res.status(201).json({
    status: 'success',
    message: 'Service created',
    service: formatSafeService(service),
  });
});

/**
 * GET /api/businesses/:businessId/services
 */
export const getServices = asyncHandler(async (req, res) => {
  const { businessId } = req.params;
  await findOwnedBusiness(businessId, req.user.id, res);

  const services = await Service.find({ business: businessId })
    .populate('branch', 'branchName city isActive')
    .sort({ createdAt: -1 });

  return res.status(200).json({
    status: 'success',
    count: services.length,
    services: services.map(formatSafeService),
  });
});

/**
 * GET /api/businesses/:businessId/services/:serviceId
 */
export const getServiceById = asyncHandler(async (req, res) => {
  const { businessId, serviceId } = req.params;
  const service = await findOwnedService(businessId, serviceId, req.user.id, res);
  await service.populate('branch', 'branchName city isActive');

  await recordAuditLog({
    actor: req.user.id,
    actorRole: req.user.role,
    action: 'SERVICE_CREATED',
    entityType: 'Service',
    entityId: service._id,
    business: businessId,
    branch: validBranchId,
    metadata: { serviceName: service.serviceName },
  });

  return res.status(200).json({
    status: 'success',
    service: formatSafeService(service),
  });
});

/**
 * PATCH /api/businesses/:businessId/services/:serviceId
 */
export const updateService = asyncHandler(async (req, res) => {
  const { businessId, serviceId } = req.params;
  const service = await findOwnedService(businessId, serviceId, req.user.id, res, {
    requireApproved: true,
  });

  if (Object.prototype.hasOwnProperty.call(req.body, 'serviceName')) {
    service.serviceName = String(req.body.serviceName).trim();
  }
  if (Object.prototype.hasOwnProperty.call(req.body, 'description')) {
    service.description = String(req.body.description).trim();
  }
  if (
    Object.prototype.hasOwnProperty.call(req.body, 'durationMinutes') ||
    Object.prototype.hasOwnProperty.call(req.body, 'price')
  ) {
    const nextDuration = Object.prototype.hasOwnProperty.call(req.body, 'durationMinutes')
      ? req.body.durationMinutes
      : service.durationMinutes;
    const nextPrice = Object.prototype.hasOwnProperty.call(req.body, 'price')
      ? req.body.price
      : service.price;
    const { parsedDuration, parsedPrice } = validateDurationAndPrice(
      nextDuration,
      nextPrice,
      res
    );
    service.durationMinutes = parsedDuration;
    service.price = parsedPrice;
  }
  if (Object.prototype.hasOwnProperty.call(req.body, 'branch')) {
    service.branch = await validateBranchOwnership(
      businessId,
      req.body.branch || null,
      res
    );
  }
  if (Object.prototype.hasOwnProperty.call(req.body, 'isActive')) {
    service.isActive = Boolean(req.body.isActive);
  }

  await service.save();
  await service.populate('branch', 'branchName city isActive');

  await recordAuditLog({
    actor: req.user.id,
    actorRole: req.user.role,
    action: 'SERVICE_UPDATED',
    entityType: 'Service',
    entityId: service._id,
    business: businessId,
    branch: service.branch?._id || null,
    metadata: { serviceName: service.serviceName },
  });

  await recordAuditLog({
    actor: req.user.id,
    actorRole: req.user.role,
    action: 'SERVICE_CREATED',
    entityType: 'Service',
    entityId: service._id,
    business: businessId,
    branch: validBranchId,
    metadata: { serviceName: service.serviceName },
  });

  return res.status(200).json({
    status: 'success',
    message: 'Service updated',
    service: formatSafeService(service),
  });
});

/**
 * PATCH /api/businesses/:businessId/services/:serviceId/deactivate
 */
export const deactivateService = asyncHandler(async (req, res) => {
  const { businessId, serviceId } = req.params;
  const service = await findOwnedService(businessId, serviceId, req.user.id, res, {
    requireApproved: true,
  });

  service.isActive = false;
  await service.save();
  await service.populate('branch', 'branchName city isActive');

  await recordAuditLog({
    actor: req.user.id,
    actorRole: req.user.role,
    action: 'SERVICE_UPDATED',
    entityType: 'Service',
    entityId: service._id,
    business: businessId,
    branch: service.branch?._id || null,
    metadata: { serviceName: service.serviceName },
  });

  await recordAuditLog({
    actor: req.user.id,
    actorRole: req.user.role,
    action: 'SERVICE_CREATED',
    entityType: 'Service',
    entityId: service._id,
    business: businessId,
    branch: validBranchId,
    metadata: { serviceName: service.serviceName },
  });

  return res.status(200).json({
    status: 'success',
    message: 'Service deactivated',
    service: formatSafeService(service),
  });
});

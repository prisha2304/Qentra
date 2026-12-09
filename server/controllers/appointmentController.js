import mongoose from 'mongoose';
import Appointment, {
  ACTIVE_APPOINTMENT_STATUSES,
  APPOINTMENT_STATUSES,
} from '../models/Appointment.js';
import Branch from '../models/Branch.js';
import Business, { APPROVAL_STATUSES } from '../models/Business.js';
import { NOTIFICATION_TYPES } from '../models/Notification.js';
import Service from '../models/Service.js';
import StaffMembership, { STAFF_STATUSES } from '../models/StaffMembership.js';
import { USER_ROLES } from '../models/User.js';
import { createNotification } from '../services/notificationService.js';
import asyncHandler from '../utils/asyncHandler.js';
import { verifyBusinessAndBranchAccess } from '../utils/businessAuth.js';

const BUSINESS_OPEN_HOUR_UTC = 9;
const BUSINESS_CLOSE_HOUR_UTC = 18;

const validateAppointmentWindow = (startDate, durationMinutes, res) => {
  if (Number.isNaN(startDate.getTime())) {
    res.status(400);
    throw new Error('Invalid startTime date');
  }

  if (startDate.getTime() <= Date.now()) {
    res.status(400);
    throw new Error('Appointment startTime must be in the future');
  }

  const endDate = new Date(startDate.getTime() + durationMinutes * 60 * 1000);
  const startDay = startDate.toISOString().slice(0, 10);
  const endDay = endDate.toISOString().slice(0, 10);

  if (startDay !== endDay) {
    res.status(400);
    throw new Error('Appointment must start and end on the same UTC day');
  }

  const startMinutes = startDate.getUTCHours() * 60 + startDate.getUTCMinutes();
  const endMinutes = endDate.getUTCHours() * 60 + endDate.getUTCMinutes();
  const openMinutes = BUSINESS_OPEN_HOUR_UTC * 60;
  const closeMinutes = BUSINESS_CLOSE_HOUR_UTC * 60;

  if (startMinutes < openMinutes || endMinutes > closeMinutes) {
    res.status(400);
    throw new Error(
      `Appointments must fall within business hours (${String(BUSINESS_OPEN_HOUR_UTC).padStart(
        2,
        '0'
      )}:00–${String(BUSINESS_CLOSE_HOUR_UTC).padStart(2, '0')}:00 UTC)`
    );
  }

  return endDate;
};

const ensureNoOverlap = async ({
  branchId,
  serviceId,
  startDate,
  endDate,
  excludeAppointmentId = null,
  res,
}) => {
  const overlapFilter = {
    branch: branchId,
    service: serviceId,
    status: { $in: ACTIVE_APPOINTMENT_STATUSES },
    startTime: { $lt: endDate },
    endTime: { $gt: startDate },
  };

  if (excludeAppointmentId) {
    overlapFilter._id = { $ne: excludeAppointmentId };
  }

  const conflict = await Appointment.findOne(overlapFilter);
  if (conflict) {
    res.status(409);
    throw new Error('This time slot is already booked. Please choose another time.');
  }
};

/**
 * GET /api/appointments/browse
 * Public/authenticated browsing of approved businesses with their active branches & services.
 */
export const browseBookableBusinesses = asyncHandler(async (req, res) => {
  const businesses = await Business.find({
    approvalStatus: APPROVAL_STATUSES.APPROVED,
    isActive: true,
  })
    .select('businessName slug category description city state country')
    .sort({ businessName: 1 });

  const bizIds = businesses.map((b) => b._id);

  const [branches, services] = await Promise.all([
    Branch.find({ business: { $in: bizIds }, isActive: true }).select(
      'business branchName address city state country contactNumber'
    ),
    Service.find({ business: { $in: bizIds }, isActive: true }).select(
      'business branch serviceName description durationMinutes price'
    ),
  ]);

  const branchMap = new Map();
  for (const br of branches) {
    const key = br.business.toString();
    if (!branchMap.has(key)) branchMap.set(key, []);
    branchMap.get(key).push(br);
  }

  const serviceMap = new Map();
  for (const svc of services) {
    const key = svc.business.toString();
    if (!serviceMap.has(key)) serviceMap.set(key, []);
    serviceMap.get(key).push(svc);
  }

  return res.status(200).json({
    status: 'success',
    businesses: businesses.map((b) => {
      const id = b._id.toString();
      return {
        ...b.toJSON(),
        branches: branchMap.get(id) || [],
        services: serviceMap.get(id) || [],
      };
    }),
  });
});

/**
 * GET /api/appointments/slots?branchId=...&serviceId=...&date=YYYY-MM-DD
 */
export const getAvailableSlots = asyncHandler(async (req, res) => {
  const { branchId, serviceId, date } = req.query;

  if (!branchId || !serviceId || !date || !/^\d{4}-\d{2}-\d{2}$/.test(String(date))) {
    res.status(400);
    throw new Error('branchId, serviceId, and date (YYYY-MM-DD) are required');
  }

  if (!mongoose.isValidObjectId(branchId) || !mongoose.isValidObjectId(serviceId)) {
    res.status(400);
    throw new Error('Invalid branchId or serviceId');
  }

  const [branch, service] = await Promise.all([
    Branch.findById(branchId),
    Service.findById(serviceId),
  ]);

  if (!branch || !branch.isActive || !service || !service.isActive) {
    res.status(404);
    throw new Error('Active branch or service not found');
  }

  const dayStart = new Date(`${date}T00:00:00.000Z`);
  const dayEnd = new Date(`${date}T23:59:59.999Z`);

  const existingBookings = await Appointment.find({
    branch: branchId,
    service: serviceId,
    status: { $in: ACTIVE_APPOINTMENT_STATUSES },
    startTime: { $gte: dayStart, $lte: dayEnd },
  }).select('startTime endTime');

  const durationMs = service.durationMinutes * 60 * 1000;
  const stepMs = 30 * 60 * 1000;
  const openMs = Date.UTC(
    dayStart.getUTCFullYear(),
    dayStart.getUTCMonth(),
    dayStart.getUTCDate(),
    BUSINESS_OPEN_HOUR_UTC,
    0,
    0
  );
  const closeMs = Date.UTC(
    dayStart.getUTCFullYear(),
    dayStart.getUTCMonth(),
    dayStart.getUTCDate(),
    BUSINESS_CLOSE_HOUR_UTC,
    0,
    0
  );

  const nowMs = Date.now();
  const slots = [];

  for (let cursor = openMs; cursor + durationMs <= closeMs; cursor += stepMs) {
    const slotStart = new Date(cursor);
    const slotEnd = new Date(cursor + durationMs);
    const isPast = cursor <= nowMs;
    const isBooked = existingBookings.some(
      (b) => b.startTime.getTime() < slotEnd.getTime() && b.endTime.getTime() > slotStart.getTime()
    );

    slots.push({
      startTime: slotStart.toISOString(),
      endTime: slotEnd.toISOString(),
      available: !isPast && !isBooked,
    });
  }

  return res.status(200).json({
    status: 'success',
    date,
    durationMinutes: service.durationMinutes,
    slots,
  });
});

/**
 * POST /api/appointments
 */
export const bookAppointment = asyncHandler(async (req, res) => {
  const { businessId, branchId, serviceId, startTime, notes = '' } = req.body;

  if (!businessId || !branchId || !serviceId || !startTime) {
    res.status(400);
    throw new Error('businessId, branchId, serviceId, and startTime are required');
  }

  if (
    !mongoose.isValidObjectId(businessId) ||
    !mongoose.isValidObjectId(branchId) ||
    !mongoose.isValidObjectId(serviceId)
  ) {
    res.status(400);
    throw new Error('Invalid businessId, branchId, or serviceId');
  }

  const [business, branch, service] = await Promise.all([
    Business.findOne({
      _id: businessId,
      approvalStatus: APPROVAL_STATUSES.APPROVED,
      isActive: true,
    }),
    Branch.findOne({ _id: branchId, business: businessId, isActive: true }),
    Service.findOne({ _id: serviceId, business: businessId, isActive: true }),
  ]);

  if (!business) {
    res.status(404);
    throw new Error('Approved active business not found');
  }
  if (!branch) {
    res.status(404);
    throw new Error('Active branch not found for this business');
  }
  if (!service) {
    res.status(404);
    throw new Error('Active service not found for this business');
  }
  if (service.branch && service.branch.toString() !== branch._id.toString()) {
    res.status(400);
    throw new Error('Selected service is not offered at this branch');
  }

  const startDate = new Date(startTime);
  const endDate = validateAppointmentWindow(startDate, service.durationMinutes, res);

  await ensureNoOverlap({
    branchId: branch._id,
    serviceId: service._id,
    startDate,
    endDate,
    res,
  });

  let appointment;
  try {
    appointment = await Appointment.create({
      business: business._id,
      branch: branch._id,
      service: service._id,
      customer: req.user.id,
      startTime: startDate,
      endTime: endDate,
      status: APPOINTMENT_STATUSES.CONFIRMED,
      notes: String(notes).trim(),
    });
  } catch (err) {
    if (err.code === 11000) {
      res.status(409);
      throw new Error('This time slot is already booked. Please choose another time.');
    }
    throw err;
  }

  await appointment.populate([
    { path: 'business', select: 'businessName' },
    { path: 'branch', select: 'branchName city' },
    { path: 'service', select: 'serviceName durationMinutes price' },
  ]);

  await Promise.all([
    createNotification({
      recipient: req.user.id,
      type: NOTIFICATION_TYPES.APPOINTMENT_BOOKED,
      title: `Appointment confirmed: ${service.serviceName}`,
      message: `Booked at ${business.businessName} (${branch.branchName}) on ${startDate.toUTCString()}.`,
      metadata: { appointmentId: appointment._id.toString() },
    }),
    createNotification({
      recipient: business.owner,
      type: NOTIFICATION_TYPES.APPOINTMENT_BOOKED,
      title: `New appointment: ${service.serviceName}`,
      message: `A customer booked ${service.serviceName} at ${branch.branchName}.`,
      metadata: {
        businessId: business._id.toString(),
        appointmentId: appointment._id.toString(),
      },
    }),
  ]);

  return res.status(201).json({
    status: 'success',
    message: 'Appointment booked successfully',
    appointment,
  });
});

/**
 * GET /api/appointments/my-appointments
 */
export const getMyAppointments = asyncHandler(async (req, res) => {
  const appointments = await Appointment.find({ customer: req.user.id })
    .populate('business', 'businessName category')
    .populate('branch', 'branchName address city contactNumber')
    .populate('service', 'serviceName durationMinutes price')
    .sort({ startTime: 1 });

  const now = Date.now();
  const upcoming = [];
  const past = [];

  for (const appt of appointments) {
    if (
      appt.startTime.getTime() >= now &&
      ACTIVE_APPOINTMENT_STATUSES.includes(appt.status)
    ) {
      upcoming.push(appt);
    } else {
      past.push(appt);
    }
  }

  return res.status(200).json({
    status: 'success',
    upcoming,
    past: past.reverse(),
  });
});

/**
 * PATCH /api/appointments/:appointmentId/cancel
 */
export const cancelMyAppointment = asyncHandler(async (req, res) => {
  const { appointmentId } = req.params;
  if (!mongoose.isValidObjectId(appointmentId)) {
    res.status(400);
    throw new Error('Invalid appointment ID');
  }

  const appointment = await Appointment.findById(appointmentId).populate(
    'service',
    'serviceName'
  );
  if (!appointment) {
    res.status(404);
    throw new Error('Appointment not found');
  }

  if (appointment.customer.toString() !== req.user.id) {
    res.status(403);
    throw new Error('Access denied. You can only cancel your own appointments.');
  }

  if (!ACTIVE_APPOINTMENT_STATUSES.includes(appointment.status)) {
    res.status(400);
    throw new Error(`Cannot cancel an appointment with status ${appointment.status}`);
  }

  appointment.status = APPOINTMENT_STATUSES.CANCELLED;
  await appointment.save();

  await createNotification({
    recipient: req.user.id,
    type: NOTIFICATION_TYPES.APPOINTMENT_CANCELLED,
    title: 'Appointment cancelled',
    message: `Your appointment for ${appointment.service?.serviceName || 'service'} was cancelled.`,
    metadata: { appointmentId: appointment._id.toString() },
  });

  return res.status(200).json({
    status: 'success',
    message: 'Appointment cancelled',
    appointment,
  });
});

/**
 * PATCH /api/appointments/:appointmentId/reschedule
 */
export const rescheduleMyAppointment = asyncHandler(async (req, res) => {
  const { appointmentId } = req.params;
  const { startTime } = req.body;

  if (!mongoose.isValidObjectId(appointmentId)) {
    res.status(400);
    throw new Error('Invalid appointment ID');
  }
  if (!startTime) {
    res.status(400);
    throw new Error('New startTime is required');
  }

  const appointment = await Appointment.findById(appointmentId).populate('service');
  if (!appointment) {
    res.status(404);
    throw new Error('Appointment not found');
  }

  if (appointment.customer.toString() !== req.user.id) {
    res.status(403);
    throw new Error('Access denied. You can only reschedule your own appointments.');
  }

  if (!ACTIVE_APPOINTMENT_STATUSES.includes(appointment.status)) {
    res.status(400);
    throw new Error(`Cannot reschedule an appointment with status ${appointment.status}`);
  }

  const newStart = new Date(startTime);
  const newEnd = validateAppointmentWindow(
    newStart,
    appointment.service.durationMinutes,
    res
  );

  await ensureNoOverlap({
    branchId: appointment.branch,
    serviceId: appointment.service._id,
    startDate: newStart,
    endDate: newEnd,
    excludeAppointmentId: appointment._id,
    res,
  });

  appointment.startTime = newStart;
  appointment.endTime = newEnd;
  await appointment.save();

  await appointment.populate([
    { path: 'business', select: 'businessName' },
    { path: 'branch', select: 'branchName city' },
  ]);

  await createNotification({
    recipient: req.user.id,
    type: NOTIFICATION_TYPES.APPOINTMENT_RESCHEDULED,
    title: 'Appointment rescheduled',
    message: `Your appointment for ${appointment.service.serviceName} moved to ${newStart.toUTCString()}.`,
    metadata: { appointmentId: appointment._id.toString() },
  });

  return res.status(200).json({
    status: 'success',
    message: 'Appointment rescheduled',
    appointment,
  });
});

/**
 * GET /api/appointments/manage
 */
export const getManagedAppointments = asyncHandler(async (req, res) => {
  const { businessId, branchId, status } = req.query;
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

    if (branchId) filter.branch = branchId;
  } else if (req.user.role === USER_ROLES.BUSINESS_STAFF) {
    const memberships = await StaffMembership.find({
      user: req.user.id,
      status: STAFF_STATUSES.ACTIVE,
    });
    const assignedBranchIds = memberships.flatMap((m) =>
      m.assignedBranches.map((id) => id.toString())
    );

    if (assignedBranchIds.length === 0) {
      return res.status(200).json({ status: 'success', appointments: [] });
    }

    if (branchId) {
      if (!assignedBranchIds.includes(String(branchId))) {
        res.status(403);
        throw new Error('Access denied. You are not assigned to this branch.');
      }
      filter.branch = branchId;
    } else {
      filter.branch = { $in: assignedBranchIds };
    }

    if (businessId) {
      if (!memberships.some((m) => m.business.toString() === String(businessId))) {
        res.status(403);
        throw new Error('Access denied. You are not assigned to this business.');
      }
      filter.business = businessId;
    }
  }

  if (status) {
    filter.status = String(status).trim().toUpperCase();
  }

  const appointments = await Appointment.find(filter)
    .populate('business', 'businessName')
    .populate('branch', 'branchName city')
    .populate('service', 'serviceName durationMinutes price')
    .populate('customer', 'name email')
    .sort({ startTime: 1 })
    .limit(100);

  return res.status(200).json({
    status: 'success',
    appointments,
  });
});

/**
 * PATCH /api/appointments/:appointmentId/status
 */
export const updateAppointmentStatus = asyncHandler(async (req, res) => {
  const { appointmentId } = req.params;
  const { status } = req.body;

  const allowedTargets = [
    APPOINTMENT_STATUSES.CONFIRMED,
    APPOINTMENT_STATUSES.COMPLETED,
    APPOINTMENT_STATUSES.CANCELLED,
    APPOINTMENT_STATUSES.NO_SHOW,
  ];

  const nextStatus = status ? String(status).trim().toUpperCase() : '';
  if (!allowedTargets.includes(nextStatus)) {
    res.status(400);
    throw new Error(`Status must be one of: ${allowedTargets.join(', ')}`);
  }

  if (!mongoose.isValidObjectId(appointmentId)) {
    res.status(400);
    throw new Error('Invalid appointment ID');
  }

  const appointment = await Appointment.findById(appointmentId).populate(
    'service',
    'serviceName'
  );
  if (!appointment) {
    res.status(404);
    throw new Error('Appointment not found');
  }

  await verifyBusinessAndBranchAccess(appointment.business, appointment.branch, req.user, res, {
    requireApproved: true,
    requiredPermission: 'canManageAppointments',
  });

  appointment.status = nextStatus;
  await appointment.save();

  await createNotification({
    recipient: appointment.customer,
    type: NOTIFICATION_TYPES.APPOINTMENT_STATUS_CHANGED,
    title: `Appointment ${nextStatus.toLowerCase()}`,
    message: `Your appointment for ${appointment.service?.serviceName || 'service'} is now ${nextStatus}.`,
    metadata: { appointmentId: appointment._id.toString(), status: nextStatus },
  });

  return res.status(200).json({
    status: 'success',
    message: `Appointment marked as ${nextStatus}`,
    appointment,
  });
});

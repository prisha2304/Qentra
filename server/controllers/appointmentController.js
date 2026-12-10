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
import { recordAuditLog } from '../services/auditService.js';
import { createNotification } from '../services/notificationService.js';
import asyncHandler from '../utils/asyncHandler.js';
import { verifyBusinessAndBranchAccess } from '../utils/businessAuth.js';
import {
  parseTimeToMinutes,
  resolveEffectiveSchedule,
  validateAppointmentWindow,
  validateStaffAvailability,
  zonedLocalToUtc,
} from '../utils/scheduling.js';

const VALID_APPOINTMENT_TRANSITIONS = {
  [APPOINTMENT_STATUSES.PENDING]: [
    APPOINTMENT_STATUSES.CONFIRMED,
    APPOINTMENT_STATUSES.REJECTED,
    APPOINTMENT_STATUSES.CANCELLED,
  ],
  [APPOINTMENT_STATUSES.CONFIRMED]: [
    APPOINTMENT_STATUSES.COMPLETED,
    APPOINTMENT_STATUSES.CANCELLED,
    APPOINTMENT_STATUSES.NO_SHOW,
  ],
  [APPOINTMENT_STATUSES.REJECTED]: [],
  [APPOINTMENT_STATUSES.COMPLETED]: [],
  [APPOINTMENT_STATUSES.CANCELLED]: [],
  [APPOINTMENT_STATUSES.NO_SHOW]: [],
};

const ensureNoOverlap = async ({
  branchId,
  serviceId,
  staffMemberId = null,
  startDate,
  endDate,
  bufferMinutes = 0,
  excludeAppointmentId = null,
  res,
}) => {
  const bufferMs = (bufferMinutes || 0) * 60 * 1000;
  const bufferedStart = new Date(startDate.getTime() - bufferMs);
  const bufferedEnd = new Date(endDate.getTime() + bufferMs);

  const overlapFilter = {
    branch: branchId,
    status: { $in: ACTIVE_APPOINTMENT_STATUSES },
    startTime: { $lt: bufferedEnd },
    endTime: { $gt: bufferedStart },
  };

  if (staffMemberId) {
    overlapFilter.$or = [{ service: serviceId }, { staffMember: staffMemberId }];
  } else {
    overlapFilter.service = serviceId;
  }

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
 */
export const browseBookableBusinesses = asyncHandler(async (req, res) => {
  const businesses = await Business.find({
    approvalStatus: APPROVAL_STATUSES.APPROVED,
    isActive: true,
    isSuspended: { $ne: true },
  })
    .select('businessName slug category description city state country timezone bookingPolicies')
    .sort({ businessName: 1 });

  const bizIds = businesses.map((b) => b._id);

  const [branches, services, staffList] = await Promise.all([
    Branch.find({ business: { $in: bizIds }, isActive: true }).select(
      'business branchName address city state country contactNumber timezone useBusinessHours'
    ),
    Service.find({ business: { $in: bizIds }, isActive: true }).select(
      'business branch serviceName description durationMinutes price'
    ),
    StaffMembership.find({
      business: { $in: bizIds },
      status: STAFF_STATUSES.ACTIVE,
      user: { $ne: null },
    })
      .populate('user', 'name')
      .select('business user staffRole assignedBranches'),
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

  const staffMap = new Map();
  for (const st of staffList) {
    const key = st.business.toString();
    if (!staffMap.has(key)) staffMap.set(key, []);
    staffMap.get(key).push({
      id: st.user?._id,
      name: st.user?.name || 'Staff',
      staffRole: st.staffRole,
      assignedBranches: st.assignedBranches,
    });
  }

  return res.status(200).json({
    status: 'success',
    businesses: businesses.map((b) => {
      const id = b._id.toString();
      return {
        ...b.toJSON(),
        branches: branchMap.get(id) || [],
        services: serviceMap.get(id) || [],
        staff: staffMap.get(id) || [],
      };
    }),
  });
});

/**
 * GET /api/appointments/slots?branchId=...&serviceId=...&date=YYYY-MM-DD&staffId=...
 */
export const getAvailableSlots = asyncHandler(async (req, res) => {
  const { branchId, serviceId, date, staffId } = req.query;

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

  if (service.branch && service.branch.toString() !== branch._id.toString()) {
    res.status(400);
    throw new Error('Selected service is not offered at this branch');
  }

  const business = await Business.findOne({
    _id: branch.business,
    approvalStatus: APPROVAL_STATUSES.APPROVED,
    isActive: true,
    isSuspended: { $ne: true },
  });

  if (!business) {
    res.status(404);
    throw new Error('Approved active business not found');
  }

  const schedule = resolveEffectiveSchedule(business, branch, String(date));
  if (!schedule.isOpen) {
    return res.status(200).json({
      status: 'success',
      date,
      timeZone: schedule.timeZone,
      isOpen: false,
      closedReason: schedule.reason,
      durationMinutes: service.durationMinutes,
      slots: [],
    });
  }

  const policies = business.bookingPolicies || {};
  const intervalMin = policies.slotIntervalMinutes || 60;
  const maxDaily = policies.maxDailyAppointmentsPerBranch || 8;
  const bufferMs = (policies.bufferMinutes || 0) * 60 * 1000;
  const minAdvanceMs = (policies.minAdvanceMinutes || 0) * 60 * 1000;
  const maxAdvanceMs = (policies.maxAdvanceDays || 60) * 24 * 60 * 60 * 1000;

  const openMin = parseTimeToMinutes(schedule.openTime);
  const closeMin = parseTimeToMinutes(schedule.closeTime);
  const dayWindowStart = zonedLocalToUtc(String(date), openMin, schedule.timeZone);
  const dayWindowEnd = zonedLocalToUtc(String(date), closeMin, schedule.timeZone);

  const dayActiveCount = await Appointment.countDocuments({
    branch: branchId,
    status: { $in: ACTIVE_APPOINTMENT_STATUSES },
    startTime: { $gte: dayWindowStart, $lt: dayWindowEnd },
  });

  if (dayActiveCount >= maxDaily) {
    return res.status(200).json({
      status: 'success',
      date,
      timeZone: schedule.timeZone,
      isOpen: true,
      dailyLimitReached: true,
      durationMinutes: service.durationMinutes,
      slots: [],
    });
  }

  const bookingQuery = {
    branch: branchId,
    status: { $in: ACTIVE_APPOINTMENT_STATUSES },
    startTime: { $lt: new Date(dayWindowEnd.getTime() + bufferMs) },
    endTime: { $gt: new Date(dayWindowStart.getTime() - bufferMs) },
  };

  if (staffId && mongoose.isValidObjectId(staffId)) {
    bookingQuery.$or = [{ service: serviceId }, { staffMember: staffId }];
  } else {
    bookingQuery.service = serviceId;
  }

  const existingBookings = await Appointment.find(bookingQuery).select('startTime endTime');

  const durationMin = service.durationMinutes;
  const nowMs = Date.now();
  const slots = [];

  for (
    let cursorMin = openMin;
    cursorMin + durationMin <= closeMin;
    cursorMin += intervalMin
  ) {
    const slotStart = zonedLocalToUtc(String(date), cursorMin, schedule.timeZone);
    const slotEnd = new Date(slotStart.getTime() + durationMin * 60 * 1000);
    const slotStartMs = slotStart.getTime();
    const slotEndMs = slotEnd.getTime();

    const tooSoon = slotStartMs <= nowMs + minAdvanceMs;
    const tooFar = slotStartMs > nowMs + maxAdvanceMs;

    const hitsBreak = (schedule.breaks || []).some((brk) => {
      const bStart = parseTimeToMinutes(brk.startTime);
      const bEnd = parseTimeToMinutes(brk.endTime);
      return (
        bStart !== null &&
        bEnd !== null &&
        cursorMin < bEnd &&
        cursorMin + durationMin > bStart
      );
    });

    const isBooked = existingBookings.some(
      (b) =>
        b.startTime.getTime() < slotEndMs + bufferMs &&
        b.endTime.getTime() + bufferMs > slotStartMs
    );

    const localTime = `${String(Math.floor(cursorMin / 60)).padStart(2, '0')}:${String(
      cursorMin % 60
    ).padStart(2, '0')}`;

    slots.push({
      startTime: slotStart.toISOString(),
      endTime: slotEnd.toISOString(),
      localTime,
      timeZone: schedule.timeZone,
      available: !tooSoon && !tooFar && !hitsBreak && !isBooked,
    });
  }

  return res.status(200).json({
    status: 'success',
    date,
    timeZone: schedule.timeZone,
    isOpen: true,
    durationMinutes: durationMin,
    slots,
  });
});

/**
 * POST /api/appointments
 */
export const bookAppointment = asyncHandler(async (req, res) => {
  const {
    businessId,
    branchId,
    serviceId,
    staffId = null,
    startTime,
    notes = '',
    idempotencyKey = null,
  } = req.body;

  if (idempotencyKey) {
    const existingIdempotent = await Appointment.findOne({
      customer: req.user.id,
      idempotencyKey: String(idempotencyKey),
    });
    if (existingIdempotent) {
      return res.status(200).json({
        status: 'success',
        message: 'Appointment already booked',
        appointment: existingIdempotent,
      });
    }
  }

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
      isSuspended: { $ne: true },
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

  let validStaffId = null;
  let staffMembershipDoc = null;
  if (staffId) {
    if (!mongoose.isValidObjectId(staffId)) {
      res.status(400);
      throw new Error('Invalid staffId');
    }
    staffMembershipDoc = await StaffMembership.findOne({
      business: business._id,
      user: staffId,
      status: STAFF_STATUSES.ACTIVE,
      assignedBranches: branch._id,
    });
    if (!staffMembershipDoc) {
      res.status(400);
      throw new Error('Selected staff member is not assigned to this branch');
    }
    validStaffId = staffId;
  }

  const startDate = new Date(startTime);
  const { endDate, effectiveTz } = validateAppointmentWindow({
    business,
    branch,
    startDate,
    durationMinutes: service.durationMinutes,
    res,
  });

  if (staffMembershipDoc) {
    validateStaffAvailability(staffMembershipDoc, startDate, endDate, effectiveTz, res);
  }

  await ensureNoOverlap({
    branchId: branch._id,
    serviceId: service._id,
    staffMemberId: validStaffId,
    startDate,
    endDate,
    bufferMinutes: business.bookingPolicies?.bufferMinutes || 0,
    res,
  });

  const maxDaily = business.bookingPolicies?.maxDailyAppointmentsPerBranch || 8;
  const dayStart = new Date(
    Date.UTC(startDate.getUTCFullYear(), startDate.getUTCMonth(), startDate.getUTCDate(), 0, 0, 0, 0)
  );
  const dayEnd = new Date(dayStart.getTime() + 24 * 60 * 60 * 1000);
  const dayActiveCount = await Appointment.countDocuments({
    branch: branch._id,
    status: { $in: ACTIVE_APPOINTMENT_STATUSES },
    startTime: { $gte: dayStart, $lt: dayEnd },
  });
  if (dayActiveCount >= maxDaily) {
    res.status(409);
    throw new Error('Daily appointment limit reached for this branch. Please choose another date.');
  }

  let appointment;
  try {
    appointment = await Appointment.create({
      business: business._id,
      branch: branch._id,
      service: service._id,
      customer: req.user.id,
      staffMember: validStaffId,
      startTime: startDate,
      endTime: endDate,
      status: APPOINTMENT_STATUSES.PENDING,
      notes: String(notes).trim(),
      idempotencyKey: idempotencyKey ? String(idempotencyKey) : null,
    });
  } catch (err) {
    if (err.code === 11000) {
      res.status(409);
      throw new Error('This time slot is already booked. Please choose another time.');
    }
    throw err;
  }

  await appointment.populate([
    { path: 'business', select: 'businessName timezone' },
    { path: 'branch', select: 'branchName city timezone' },
    { path: 'service', select: 'serviceName durationMinutes price' },
  ]);

  await Promise.all([
    createNotification({
      recipient: req.user.id,
      type: NOTIFICATION_TYPES.APPOINTMENT_BOOKED,
      title: `Appointment request submitted: ${service.serviceName}`,
      message: `Requested at ${business.businessName} (${branch.branchName}) on ${startDate.toUTCString()}. Waiting for business confirmation.`,
      metadata: { appointmentId: appointment._id.toString(), status: APPOINTMENT_STATUSES.PENDING },
      dedupeKey: `appt-req-cust:${appointment._id}`,
    }),
    createNotification({
      recipient: business.owner,
      type: NOTIFICATION_TYPES.APPOINTMENT_BOOKED,
      title: `New appointment request: ${service.serviceName}`,
      message: `A customer requested ${service.serviceName} at ${branch.branchName}. Review and accept or decline.`,
      metadata: {
        businessId: business._id.toString(),
        appointmentId: appointment._id.toString(),
        status: APPOINTMENT_STATUSES.PENDING,
      },
      dedupeKey: `appt-req-owner:${appointment._id}`,
    }),
  ]);

  return res.status(201).json({
    status: 'success',
    message: 'Appointment request submitted. Waiting for business confirmation.',
    appointment,
  });
});

/**
 * GET /api/appointments/my-appointments
 */
export const getMyAppointments = asyncHandler(async (req, res) => {
  const appointments = await Appointment.find({ customer: req.user.id })
    .populate('business', 'businessName category timezone')
    .populate('branch', 'branchName address city contactNumber timezone')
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

  const appointment = await Appointment.findById(appointmentId)
    .populate('service', 'serviceName')
    .populate('business', 'bookingPolicies');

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

  const deadlineMin = appointment.business?.bookingPolicies?.cancellationDeadlineMinutes || 0;
  if (deadlineMin > 0) {
    const cutoffMs = appointment.startTime.getTime() - deadlineMin * 60 * 1000;
    if (Date.now() > cutoffMs) {
      res.status(400);
      throw new Error(
        `Appointments must be cancelled at least ${deadlineMin} minutes before the start time`
      );
    }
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

  const appointment = await Appointment.findById(appointmentId)
    .populate('service')
    .populate('business')
    .populate('branch');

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

  if (
    !appointment.business?.isActive ||
    appointment.business?.isSuspended ||
    !appointment.branch?.isActive ||
    !appointment.service?.isActive
  ) {
    res.status(403);
    throw new Error(
      'Cannot reschedule because the business, branch, or service is currently inactive or suspended.'
    );
  }

  const reschedDeadlineMin =
    appointment.business?.bookingPolicies?.reschedulingDeadlineMinutes || 0;
  if (reschedDeadlineMin > 0) {
    const cutoffMs = appointment.startTime.getTime() - reschedDeadlineMin * 60 * 1000;
    if (Date.now() > cutoffMs) {
      res.status(400);
      throw new Error(
        `Appointments must be rescheduled at least ${reschedDeadlineMin} minutes before the start time`
      );
    }
  }

  const newStart = new Date(startTime);
  const { endDate: newEnd } = validateAppointmentWindow({
    business: appointment.business,
    branch: appointment.branch,
    startDate: newStart,
    durationMinutes: appointment.service.durationMinutes,
    res,
  });

  await ensureNoOverlap({
    branchId: appointment.branch._id,
    serviceId: appointment.service._id,
    staffMemberId: appointment.staffMember,
    startDate: newStart,
    endDate: newEnd,
    bufferMinutes: appointment.business?.bookingPolicies?.bufferMinutes || 0,
    excludeAppointmentId: appointment._id,
    res,
  });

  appointment.startTime = newStart;
  appointment.endTime = newEnd;
  await appointment.save();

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
  const { status, rejectionReason = '' } = req.body;

  const allowedTargets = [
    APPOINTMENT_STATUSES.CONFIRMED,
    APPOINTMENT_STATUSES.REJECTED,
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
    'serviceName durationMinutes'
  );
  if (!appointment) {
    res.status(404);
    throw new Error('Appointment not found');
  }

  await verifyBusinessAndBranchAccess(appointment.business, appointment.branch, req.user, res, {
    requireApproved: true,
    requiredPermission: 'canManageAppointments',
  });

  const previousStatus = appointment.status;
  if (previousStatus !== nextStatus) {
    const allowedNext = VALID_APPOINTMENT_TRANSITIONS[previousStatus] || [];
    if (!allowedNext.includes(nextStatus)) {
      res.status(400);
      throw new Error(
        `Invalid appointment status transition from ${previousStatus} to ${nextStatus}`
      );
    }
  }

  // Revalidate availability and prevent concurrent confirmation conflicts
  if (
    previousStatus === APPOINTMENT_STATUSES.PENDING &&
    nextStatus === APPOINTMENT_STATUSES.CONFIRMED
  ) {
    const [business, branch] = await Promise.all([
      Business.findById(appointment.business),
      Branch.findById(appointment.branch),
    ]);
    if (!business || !branch || !branch.isActive || business.isSuspended) {
      res.status(400);
      throw new Error('Business or branch is not active for confirmation.');
    }

    const { effectiveTz } = validateAppointmentWindow({
      business,
      branch,
      startDate: appointment.startTime,
      durationMinutes: appointment.service?.durationMinutes || 30,
      res,
    });

    if (appointment.staffMember) {
      const staffMembership = await StaffMembership.findOne({
        business: appointment.business,
        user: appointment.staffMember,
        status: STAFF_STATUSES.ACTIVE,
        assignedBranches: appointment.branch,
      });
      if (staffMembership) {
        validateStaffAvailability(
          staffMembership,
          appointment.startTime,
          appointment.endTime,
          effectiveTz,
          res
        );
      }
    }

    await ensureNoOverlap({
      branchId: appointment.branch,
      serviceId: appointment.service?._id || appointment.service,
      staffMemberId: appointment.staffMember,
      startDate: appointment.startTime,
      endDate: appointment.endTime,
      bufferMinutes: business.bookingPolicies?.bufferMinutes || 0,
      excludeAppointmentId: appointment._id,
      res,
    });
  }

  const updateFields = { status: nextStatus };
  if (
    nextStatus === APPOINTMENT_STATUSES.CONFIRMED ||
    nextStatus === APPOINTMENT_STATUSES.REJECTED
  ) {
    updateFields.reviewedBy = req.user.id;
    updateFields.reviewedAt = new Date();
  }
  if (nextStatus === APPOINTMENT_STATUSES.REJECTED) {
    updateFields.rejectionReason = String(rejectionReason).trim().slice(0, 500);
  }

  const updatedAppointment = await Appointment.findOneAndUpdate(
    { _id: appointment._id, status: previousStatus },
    { $set: updateFields },
    { new: true }
  ).populate('service', 'serviceName durationMinutes');

  if (!updatedAppointment) {
    res.status(409);
    throw new Error('Appointment status was already updated by another request.');
  }

  const notifTitle =
    nextStatus === APPOINTMENT_STATUSES.CONFIRMED
      ? 'Appointment confirmed'
      : nextStatus === APPOINTMENT_STATUSES.REJECTED
        ? 'Appointment request declined'
        : `Appointment ${nextStatus.toLowerCase()}`;

  const notifMessage =
    nextStatus === APPOINTMENT_STATUSES.REJECTED && updateFields.rejectionReason
      ? `Your appointment request for ${appointment.service?.serviceName || 'service'} was declined: ${updateFields.rejectionReason}`
      : `Your appointment for ${appointment.service?.serviceName || 'service'} is now ${nextStatus}.`;

  await Promise.all([
    createNotification({
      recipient: appointment.customer,
      type: NOTIFICATION_TYPES.APPOINTMENT_STATUS_CHANGED,
      title: notifTitle,
      message: notifMessage,
      metadata: {
        appointmentId: appointment._id.toString(),
        status: nextStatus,
        ...(updateFields.rejectionReason ? { rejectionReason: updateFields.rejectionReason } : {}),
      },
      dedupeKey: `appt-status:${appointment._id}:${nextStatus}`,
    }),
    recordAuditLog({
      actor: req.user.id,
      actorRole: req.user.role,
      action: 'APPOINTMENT_STATUS_UPDATED',
      entityType: 'Appointment',
      entityId: appointment._id,
      business: appointment.business,
      branch: appointment.branch,
      metadata: { previousStatus, nextStatus },
    }),
  ]);

  return res.status(200).json({
    status: 'success',
    message: `Appointment marked as ${nextStatus}`,
    appointment: updatedAppointment,
  });
});

/**
 * GET /api/appointments/:appointmentId/confirmation
 * Download an .ics calendar & booking confirmation file for an owned appointment.
 */
export const downloadAppointmentConfirmation = asyncHandler(async (req, res) => {
  const { appointmentId } = req.params;
  if (!mongoose.isValidObjectId(appointmentId)) {
    res.status(400);
    throw new Error('Invalid appointment ID');
  }

  const appointment = await Appointment.findById(appointmentId)
    .populate('business', 'businessName')
    .populate('branch', 'branchName address city state country')
    .populate('service', 'serviceName durationMinutes price');

  if (!appointment) {
    res.status(404);
    throw new Error('Appointment not found');
  }

  if (req.user.role === USER_ROLES.CUSTOMER) {
    if (appointment.customer.toString() !== req.user.id) {
      res.status(403);
      throw new Error('Access denied.');
    }
  } else {
    await verifyBusinessAndBranchAccess(
      appointment.business._id,
      appointment.branch._id,
      req.user,
      res
    );
  }

  const formatIcsDate = (d) =>
    d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z');

  const locationStr = [
    appointment.branch?.branchName,
    appointment.branch?.address,
    appointment.branch?.city,
  ]
    .filter(Boolean)
    .join(', ');

  const icsContent = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Qentra//Appointment Confirmation//EN',
    'BEGIN:VEVENT',
    `UID:${appointment._id}@qentra.local`,
    `DTSTAMP:${formatIcsDate(new Date())}`,
    `DTSTART:${formatIcsDate(appointment.startTime)}`,
    `DTEND:${formatIcsDate(appointment.endTime)}`,
    `SUMMARY:${appointment.service?.serviceName || 'Appointment'} - ${appointment.business?.businessName || 'Qentra'}`,
    `DESCRIPTION:Status: ${appointment.status} | Duration: ${appointment.service?.durationMinutes || ''} min`,
    `LOCATION:${locationStr}`,
    'END:VEVENT',
    'END:VCALENDAR',
  ].join('\r\n');

  res.setHeader('Content-Type', 'text/calendar; charset=utf-8');
  res.setHeader(
    'Content-Disposition',
    `attachment; filename="qentra-appointment-${appointment._id}.ics"`
  );
  return res.status(200).send(icsContent);
});

import mongoose from 'mongoose';
import Appointment, { APPOINTMENT_STATUSES } from '../models/Appointment.js';
import Branch from '../models/Branch.js';
import QueueTicket, { TICKET_STATUSES } from '../models/QueueTicket.js';
import Service from '../models/Service.js';
import asyncHandler from '../utils/asyncHandler.js';
import { findOwnedBusiness } from '../utils/businessAuth.js';

const buildDateRangeFilter = (startDate, endDate) => {
  const range = {};
  if (startDate) range.$gte = new Date(`${String(startDate).slice(0, 10)}T00:00:00.000Z`);
  if (endDate) range.$lte = new Date(`${String(endDate).slice(0, 10)}T23:59:59.999Z`);
  return Object.keys(range).length > 0 ? range : null;
};

const csvEscape = (value) => {
  let str = value === null || value === undefined ? '' : String(value);
  if (/^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
};

const toCsv = (headers, rows) => {
  const headerLine = headers.map(csvEscape).join(',');
  const dataLines = rows.map((row) => row.map(csvEscape).join(','));
  return [headerLine, ...dataLines].join('\n');
};

const getWeekKey = (date) => {
  const d = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
  const dayNum = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil(((d - yearStart) / 86400000 + 1) / 7);
  return `${d.getUTCFullYear()}-W${String(weekNo).padStart(2, '0')}`;
};

const formatTrendKey = (date, granularity) => {
  if (granularity === 'monthly') return date.toISOString().slice(0, 7);
  if (granularity === 'weekly') return getWeekKey(date);
  return date.toISOString().slice(0, 10);
};

/**
 * GET /api/analytics/business/:businessId
 * Real database-backed analytics for a BUSINESS_OWNER's business.
 */
export const getBusinessAnalytics = asyncHandler(async (req, res) => {
  const { businessId } = req.params;
  const { startDate, endDate, branchId, serviceId, granularity = 'daily' } = req.query;

  await findOwnedBusiness(businessId, req.user.id, res);

  const dateRange = buildDateRangeFilter(startDate, endDate);
  const ticketMatch = { business: new mongoose.Types.ObjectId(businessId) };
  const apptMatch = { business: new mongoose.Types.ObjectId(businessId) };

  if (branchId) {
    if (!mongoose.isValidObjectId(branchId)) {
      res.status(400);
      throw new Error('Invalid branchId');
    }
    ticketMatch.branch = new mongoose.Types.ObjectId(branchId);
    apptMatch.branch = new mongoose.Types.ObjectId(branchId);
  }

  if (serviceId) {
    if (!mongoose.isValidObjectId(serviceId)) {
      res.status(400);
      throw new Error('Invalid serviceId');
    }
    ticketMatch.service = new mongoose.Types.ObjectId(serviceId);
    apptMatch.service = new mongoose.Types.ObjectId(serviceId);
  }

  if (dateRange) {
    ticketMatch.joinedAt = dateRange;
    apptMatch.startTime = dateRange;
  }

  const now = new Date();
  const todayStart = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), 0, 0, 0, 0)
  );
  const todayEnd = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), 23, 59, 59, 999)
  );

  const [tickets, ticketsTodayCount, appointments, branches, services] = await Promise.all([
    QueueTicket.find(ticketMatch).select(
      'branch service customer status joinedAt calledAt completedAt'
    ),
    QueueTicket.countDocuments({
      ...ticketMatch,
      joinedAt: { $gte: todayStart, $lte: todayEnd },
    }),
    Appointment.find(apptMatch)
      .populate('staffMember', 'name email')
      .select('branch service customer staffMember status startTime endTime'),
    Branch.find({ business: businessId }).select('branchName city isActive'),
    Service.find({ business: businessId }).select('serviceName durationMinutes price isActive'),
  ]);

  // Queue analytics
  let servedCount = 0;
  let waitingCount = 0;
  let cancelledTickets = 0;
  let noShowTickets = 0;
  let totalWaitMs = 0;
  let waitSamples = 0;
  let totalServiceMs = 0;
  let serviceSamples = 0;
  const hourlyTraffic = Array.from({ length: 24 }, (_, h) => ({
    hourUtc: `${String(h).padStart(2, '0')}:00`,
    count: 0,
  }));
  const waitTrendMap = new Map();
  const serviceActualMap = new Map();
  const customerVisitCounts = new Map();

  for (const t of tickets) {
    if (t.status === TICKET_STATUSES.COMPLETED) servedCount += 1;
    else if (t.status === TICKET_STATUSES.WAITING) waitingCount += 1;
    else if (t.status === TICKET_STATUSES.CANCELLED) cancelledTickets += 1;
    else if (t.status === TICKET_STATUSES.NO_SHOW) noShowTickets += 1;

    if (t.joinedAt) {
      hourlyTraffic[t.joinedAt.getUTCHours()].count += 1;
    }

    if (t.customer) {
      const cid = t.customer.toString();
      customerVisitCounts.set(cid, (customerVisitCounts.get(cid) || 0) + 1);
    }

    if (t.calledAt && t.joinedAt && t.calledAt >= t.joinedAt) {
      const waitMin = (t.calledAt.getTime() - t.joinedAt.getTime()) / 60000;
      totalWaitMs += t.calledAt.getTime() - t.joinedAt.getTime();
      waitSamples += 1;
      const wKey = formatTrendKey(t.joinedAt, granularity);
      const prevW = waitTrendMap.get(wKey) || { sum: 0, count: 0 };
      prevW.sum += waitMin;
      prevW.count += 1;
      waitTrendMap.set(wKey, prevW);
    }
    if (t.completedAt && t.calledAt && t.completedAt >= t.calledAt) {
      const svcMin = (t.completedAt.getTime() - t.calledAt.getTime()) / 60000;
      totalServiceMs += t.completedAt.getTime() - t.calledAt.getTime();
      serviceSamples += 1;
      if (t.service) {
        const sid = t.service.toString();
        const prevS = serviceActualMap.get(sid) || { sum: 0, count: 0 };
        prevS.sum += svcMin;
        prevS.count += 1;
        serviceActualMap.set(sid, prevS);
      }
    }
  }

  const avgWaitMinutes = waitSamples > 0 ? Math.round(totalWaitMs / waitSamples / 60000) : 0;
  const avgServiceMinutes =
    serviceSamples > 0 ? Math.round(totalServiceMs / serviceSamples / 60000) : 0;
  const throughputRate =
    tickets.length > 0 ? Math.round((servedCount / tickets.length) * 100) : 0;

  // Appointment analytics
  let completedAppts = 0;
  let confirmedAppts = 0;
  let cancelledAppts = 0;
  let noShowAppts = 0;
  const trendMap = new Map();
  const hourMap = new Map();
  const serviceApptMap = new Map();
  const branchApptMap = new Map();
  const staffMap = new Map();

  for (const a of appointments) {
    if (a.status === APPOINTMENT_STATUSES.COMPLETED) completedAppts += 1;
    else if (a.status === APPOINTMENT_STATUSES.CONFIRMED) confirmedAppts += 1;
    else if (a.status === APPOINTMENT_STATUSES.CANCELLED) cancelledAppts += 1;
    else if (a.status === APPOINTMENT_STATUSES.NO_SHOW) noShowAppts += 1;

    const trendKey = formatTrendKey(a.startTime, granularity);
    trendMap.set(trendKey, (trendMap.get(trendKey) || 0) + 1);

    const hourKey = `${String(a.startTime.getUTCHours()).padStart(2, '0')}:00`;
    hourMap.set(hourKey, (hourMap.get(hourKey) || 0) + 1);

    if (a.customer) {
      const cid = a.customer.toString();
      customerVisitCounts.set(cid, (customerVisitCounts.get(cid) || 0) + 1);
    }
    if (a.service) {
      const sid = a.service.toString();
      serviceApptMap.set(sid, (serviceApptMap.get(sid) || 0) + 1);
    }
    if (a.branch) {
      const bid = a.branch.toString();
      branchApptMap.set(bid, (branchApptMap.get(bid) || 0) + 1);
    }
    if (a.staffMember) {
      const stId = a.staffMember._id.toString();
      const prev = staffMap.get(stId) || {
        staffId: stId,
        name: a.staffMember.name,
        appointments: 0,
        completed: 0,
      };
      prev.appointments += 1;
      if (a.status === APPOINTMENT_STATUSES.COMPLETED) prev.completed += 1;
      staffMap.set(stId, prev);
    }
  }

  const branchTicketMap = new Map();
  for (const t of tickets) {
    const bid = t.branch?.toString();
    if (bid) branchTicketMap.set(bid, (branchTicketMap.get(bid) || 0) + 1);
  }

  const serviceTicketMap = new Map();
  for (const t of tickets) {
    const sid = t.service?.toString();
    if (sid) serviceTicketMap.set(sid, (serviceTicketMap.get(sid) || 0) + 1);
  }

  const bookingTrends = Array.from(trendMap.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([period, count]) => ({ period, count }));

  const peakHours = Array.from(hourMap.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 6)
    .map(([hourUtc, count]) => ({ hourUtc, count }));

  const branchComparison = branches.map((b) => {
    const id = b._id.toString();
    return {
      branchId: id,
      branchName: b.branchName,
      city: b.city,
      appointments: branchApptMap.get(id) || 0,
      tickets: branchTicketMap.get(id) || 0,
    };
  });

  const serviceComparison = services.map((s) => {
    const id = s._id.toString();
    return {
      serviceId: id,
      serviceName: s.serviceName,
      appointments: serviceApptMap.get(id) || 0,
      tickets: serviceTicketMap.get(id) || 0,
    };
  });

  const avgWaitTrends = Array.from(waitTrendMap.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([period, v]) => ({
      period,
      avgWaitMinutes: Math.round(v.sum / v.count),
    }));

  const serviceDurationComparisons = services.map((s) => {
    const actual = serviceActualMap.get(s._id.toString());
    return {
      serviceId: s._id.toString(),
      serviceName: s.serviceName,
      configuredMinutes: s.durationMinutes,
      actualAvgMinutes: actual ? Math.round(actual.sum / actual.count) : s.durationMinutes,
    };
  });

  const totalUniqueCustomers = customerVisitCounts.size;
  const repeatCustomerCount = Array.from(customerVisitCounts.values()).filter(
    (c) => c >= 2
  ).length;
  const repeatCustomerPercent =
    totalUniqueCustomers > 0
      ? Math.round((repeatCustomerCount / totalUniqueCustomers) * 100)
      : 0;

  const conversionRatePercent =
    appointments.length > 0
      ? Math.round(((completedAppts + confirmedAppts) / appointments.length) * 100)
      : 0;

  return res.status(200).json({
    status: 'success',
    queueAnalytics: {
      totalTickets: tickets.length,
      totalTicketsToday: ticketsTodayCount,
      servedCount,
      waitingCount,
      cancelledCount: cancelledTickets,
      noShowCount: noShowTickets,
      avgWaitMinutes,
      avgServiceMinutes,
      throughputPercent: throughputRate,
      hourlyQueueTraffic: hourlyTraffic,
      avgWaitTrends,
    },
    appointmentAnalytics: {
      totalAppointments: appointments.length,
      completedCount: completedAppts,
      confirmedCount: confirmedAppts,
      cancelledCount: cancelledAppts,
      noShowCount: noShowAppts,
      conversionRatePercent,
      bookingTrends,
      peakHours,
    },
    customerRetention: {
      totalUniqueCustomers,
      repeatCustomerCount,
      repeatCustomerPercent,
    },
    serviceDurationComparisons,
    branchComparison,
    serviceComparison,
    staffPerformance: Array.from(staffMap.values()),
  });
});

/**
 * GET /api/analytics/business/:businessId/export/appointments.csv
 */
export const exportAppointmentsCsv = asyncHandler(async (req, res) => {
  const { businessId } = req.params;
  const { startDate, endDate, branchId, serviceId } = req.query;

  await findOwnedBusiness(businessId, req.user.id, res);

  const filter = { business: businessId };
  if (branchId && mongoose.isValidObjectId(branchId)) filter.branch = branchId;
  if (serviceId && mongoose.isValidObjectId(serviceId)) filter.service = serviceId;
  const dateRange = buildDateRangeFilter(startDate, endDate);
  if (dateRange) filter.startTime = dateRange;

  const appointments = await Appointment.find(filter)
    .populate('branch', 'branchName')
    .populate('service', 'serviceName durationMinutes price')
    .populate('customer', 'name email')
    .sort({ startTime: -1 })
    .limit(5000);

  const headers = [
    'Appointment ID',
    'Branch',
    'Service',
    'Customer Name',
    'Customer Email',
    'Start Time (UTC)',
    'End Time (UTC)',
    'Status',
    'Price',
  ];

  const rows = appointments.map((a) => [
    a._id,
    a.branch?.branchName || '',
    a.service?.serviceName || '',
    a.customer?.name || '',
    a.customer?.email || '',
    a.startTime?.toISOString() || '',
    a.endTime?.toISOString() || '',
    a.status,
    a.service?.price ?? '',
  ]);

  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="qentra-appointments.csv"');
  return res.status(200).send(toCsv(headers, rows));
});

/**
 * GET /api/analytics/business/:businessId/export/queues.csv
 */
export const exportQueuesCsv = asyncHandler(async (req, res) => {
  const { businessId } = req.params;
  const { startDate, endDate, branchId, serviceId } = req.query;

  await findOwnedBusiness(businessId, req.user.id, res);

  const filter = { business: businessId };
  if (branchId && mongoose.isValidObjectId(branchId)) filter.branch = branchId;
  if (serviceId && mongoose.isValidObjectId(serviceId)) filter.service = serviceId;
  const dateRange = buildDateRangeFilter(startDate, endDate);
  if (dateRange) filter.joinedAt = dateRange;

  const tickets = await QueueTicket.find(filter)
    .populate('branch', 'branchName')
    .populate('queue', 'name')
    .populate('service', 'serviceName')
    .sort({ joinedAt: -1 })
    .limit(5000);

  const headers = [
    'Ticket Number',
    'Queue',
    'Branch',
    'Service',
    'Status',
    'Joined At (UTC)',
    'Called At (UTC)',
    'Completed At (UTC)',
    'Est. Wait (min)',
  ];

  const rows = tickets.map((t) => [
    t.ticketNumber,
    t.queue?.name || '',
    t.branch?.branchName || '',
    t.service?.serviceName || '',
    t.status,
    t.joinedAt?.toISOString() || '',
    t.calledAt?.toISOString() || '',
    t.completedAt?.toISOString() || '',
    t.estimatedWaitMinutes ?? 0,
  ]);

  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="qentra-queue-report.csv"');
  return res.status(200).send(toCsv(headers, rows));
});

/**
 * GET /api/analytics/business/:businessId/export/branches.csv
 */
export const exportBranchesCsv = asyncHandler(async (req, res) => {
  const { businessId } = req.params;
  await findOwnedBusiness(businessId, req.user.id, res);

  const branches = await Branch.find({ business: businessId }).sort({ branchName: 1 });
  const [apptCounts, ticketCounts] = await Promise.all([
    Appointment.aggregate([
      { $match: { business: new mongoose.Types.ObjectId(businessId) } },
      { $group: { _id: '$branch', count: { $sum: 1 } } },
    ]),
    QueueTicket.aggregate([
      { $match: { business: new mongoose.Types.ObjectId(businessId) } },
      { $group: { _id: '$branch', count: { $sum: 1 } } },
    ]),
  ]);

  const apptMap = new Map(apptCounts.map((c) => [c._id?.toString(), c.count]));
  const ticketMap = new Map(ticketCounts.map((c) => [c._id?.toString(), c.count]));

  const headers = ['Branch Name', 'City', 'State', 'Country', 'Active', 'Appointments', 'Queue Tickets'];
  const rows = branches.map((b) => {
    const id = b._id.toString();
    return [
      b.branchName,
      b.city,
      b.state,
      b.country,
      b.isActive ? 'Yes' : 'No',
      apptMap.get(id) || 0,
      ticketMap.get(id) || 0,
    ];
  });

  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="qentra-branch-analytics.csv"');
  return res.status(200).send(toCsv(headers, rows));
});

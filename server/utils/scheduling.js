const WEEKDAY_NAMES = [
  'sunday',
  'monday',
  'tuesday',
  'wednesday',
  'thursday',
  'friday',
  'saturday',
];

export const isValidTimeZone = (tz) => {
  if (!tz || typeof tz !== 'string') return false;
  try {
    Intl.DateTimeFormat('en-US', { timeZone: tz });
    return true;
  } catch {
    return false;
  }
};

export const parseTimeToMinutes = (hhmm) => {
  const match = String(hhmm || '').match(/^([01]\d|2[0-3]):([0-5]\d)$/);
  if (!match) return null;
  return Number(match[1]) * 60 + Number(match[2]);
};

/**
 * Extract local calendar date, weekday, and minutes-of-day for a UTC Date in an IANA timezone.
 */
export const getZonedDateParts = (dateUtc, timeZone = 'UTC') => {
  const tz = isValidTimeZone(timeZone) ? timeZone : 'UTC';
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: tz,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
    weekday: 'long',
  });

  const parts = {};
  for (const p of formatter.formatToParts(dateUtc)) {
    parts[p.type] = p.value;
  }

  const hour = Number(parts.hour === '24' ? 0 : parts.hour);
  const minute = Number(parts.minute);
  const dateStr = `${parts.year}-${parts.month}-${parts.day}`;
  const weekday = String(parts.weekday || '').toLowerCase();

  return {
    year: Number(parts.year),
    month: Number(parts.month),
    day: Number(parts.day),
    dateStr,
    weekday: WEEKDAY_NAMES.includes(weekday) ? weekday : 'monday',
    hour,
    minute,
    minutesOfDay: hour * 60 + minute,
  };
};

/**
 * Convert a local YYYY-MM-DD + minutesOfDay in an IANA timezone into a UTC Date (DST-safe).
 */
export const zonedLocalToUtc = (dateStr, minutesOfDay, timeZone = 'UTC') => {
  const tz = isValidTimeZone(timeZone) ? timeZone : 'UTC';
  const [y, m, d] = dateStr.split('-').map(Number);
  const h = Math.floor(minutesOfDay / 60);
  const min = minutesOfDay % 60;

  // Initial UTC guess
  const utcGuess = Date.UTC(y, m - 1, d, h, min, 0, 0);
  const actual = getZonedDateParts(new Date(utcGuess), tz);

  // Compute offset difference in minutes
  const guessDayUtc = Date.UTC(y, m - 1, d);
  const actualDayUtc = Date.UTC(actual.year, actual.month - 1, actual.day);
  const dayDiffMin = Math.round((actualDayUtc - guessDayUtc) / 60000);
  const diffMin = dayDiffMin + (actual.minutesOfDay - minutesOfDay);

  return new Date(utcGuess - diffMin * 60000);
};

/**
 * Resolve the effective timezone and day schedule for a branch on a local YYYY-MM-DD date.
 */
export const resolveEffectiveSchedule = (business, branch, dateStr) => {
  const timeZone =
    (!branch.useBusinessHours && branch.timezone) ||
    branch.timezone ||
    business.timezone ||
    'UTC';

  const closure = branch.temporaryClosure;
  if (
    closure?.isClosed &&
    closure.startDate &&
    closure.endDate &&
    dateStr >= closure.startDate &&
    dateStr <= closure.endDate
  ) {
    return {
      timeZone,
      isOpen: false,
      reason: closure.reason || 'Branch is temporarily closed',
      breaks: [],
    };
  }

  const holiday = (branch.holidays || []).find((h) => h.date === dateStr);
  if (holiday) {
    if (holiday.isClosed !== false) {
      return {
        timeZone,
        isOpen: false,
        reason: holiday.name || 'Holiday closure',
        breaks: [],
      };
    }
    if (holiday.openTime && holiday.closeTime) {
      return {
        timeZone,
        isOpen: true,
        openTime: holiday.openTime,
        closeTime: holiday.closeTime,
        breaks: [],
      };
    }
  }

  const middayUtc = zonedLocalToUtc(dateStr, 12 * 60, timeZone);
  const { weekday } = getZonedDateParts(middayUtc, timeZone);

  const sourceHours = branch.useBusinessHours
    ? business.operatingHours?.[weekday]
    : branch.operatingHours?.[weekday];

  if (!sourceHours || sourceHours.isOpen === false) {
    return {
      timeZone,
      isOpen: false,
      reason: `Branch is closed on ${weekday}`,
      breaks: [],
    };
  }

  return {
    timeZone,
    isOpen: true,
    openTime: sourceHours.openTime || '09:00',
    closeTime: sourceHours.closeTime || '18:00',
    breaks: sourceHours.breaks || [],
  };
};

/**
 * Validate an appointment startTime against business policies, branch hours, timezone, and breaks.
 */
export const validateAppointmentWindow = ({
  business,
  branch,
  startDate,
  durationMinutes,
  res,
}) => {
  if (Number.isNaN(startDate.getTime())) {
    res.status(400);
    throw new Error('Invalid startTime date');
  }

  const policies = business.bookingPolicies || {};
  const minAdvanceMs = (policies.minAdvanceMinutes || 0) * 60 * 1000;
  const maxAdvanceMs = (policies.maxAdvanceDays || 60) * 24 * 60 * 60 * 1000;
  const nowMs = Date.now();

  if (startDate.getTime() <= nowMs + minAdvanceMs) {
    res.status(400);
    throw new Error(
      policies.minAdvanceMinutes > 0
        ? `Appointments must be booked at least ${policies.minAdvanceMinutes} minutes in advance`
        : 'Appointment startTime must be in the future'
    );
  }

  if (startDate.getTime() > nowMs + maxAdvanceMs) {
    res.status(400);
    throw new Error(
      `Appointments cannot be booked more than ${policies.maxAdvanceDays || 60} days in advance`
    );
  }

  const effectiveTz =
    (!branch.useBusinessHours && branch.timezone) ||
    branch.timezone ||
    business.timezone ||
    'UTC';

  const endDate = new Date(startDate.getTime() + durationMinutes * 60 * 1000);
  const startParts = getZonedDateParts(startDate, effectiveTz);
  const endParts = getZonedDateParts(endDate, effectiveTz);

  if (startParts.dateStr !== endParts.dateStr) {
    res.status(400);
    throw new Error(`Appointment must start and end on the same day (${effectiveTz})`);
  }

  const schedule = resolveEffectiveSchedule(business, branch, startParts.dateStr);
  if (!schedule.isOpen) {
    res.status(400);
    throw new Error(schedule.reason || 'Branch is closed on the selected date');
  }

  const openMin = parseTimeToMinutes(schedule.openTime);
  const closeMin = parseTimeToMinutes(schedule.closeTime);
  if (startParts.minutesOfDay < openMin || endParts.minutesOfDay > closeMin) {
    res.status(400);
    throw new Error(
      `Appointments must fall within branch operating hours (${schedule.openTime}–${schedule.closeTime} ${schedule.timeZone})`
    );
  }

  for (const brk of schedule.breaks || []) {
    const brkStart = parseTimeToMinutes(brk.startTime);
    const brkEnd = parseTimeToMinutes(brk.endTime);
    if (
      brkStart !== null &&
      brkEnd !== null &&
      startParts.minutesOfDay < brkEnd &&
      endParts.minutesOfDay > brkStart
    ) {
      res.status(400);
      throw new Error(
        `Selected time overlaps with a scheduled break (${brk.startTime}–${brk.endTime})`
      );
    }
  }

  return { endDate, effectiveTz, schedule };
};

/**
 * Validate that a staff member is working (not on leave and within workingHours)
 * during the requested appointment window in the branch's timezone.
 */
export const validateStaffAvailability = (
  staffMembership,
  startDate,
  endDate,
  timeZone,
  res
) => {
  if (!staffMembership) return;

  const startParts = getZonedDateParts(startDate, timeZone);
  const endParts = getZonedDateParts(endDate, timeZone);

  const onLeave = (staffMembership.leaveDates || []).find(
    (l) => l.date === startParts.dateStr
  );
  if (onLeave) {
    res.status(400);
    throw new Error(
      `Selected staff member is on leave on ${startParts.dateStr}${
        onLeave.reason ? ` (${onLeave.reason})` : ''
      }`
    );
  }

  const dayRule = staffMembership.workingHours?.[startParts.weekday];
  if (dayRule) {
    if (dayRule.isWorking === false) {
      res.status(400);
      throw new Error(`Selected staff member does not work on ${startParts.weekday}`);
    }
    const staffStart = parseTimeToMinutes(dayRule.startTime || '09:00');
    const staffEnd = parseTimeToMinutes(dayRule.endTime || '18:00');
    if (
      staffStart !== null &&
      staffEnd !== null &&
      (startParts.minutesOfDay < staffStart || endParts.minutesOfDay > staffEnd)
    ) {
      res.status(400);
      throw new Error(
        `Staff member is only available ${dayRule.startTime}–${dayRule.endTime} (${timeZone})`
      );
    }
  }
};

import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { AlertCircle, ArrowLeft, CheckCircle2, Clock, Loader2, Save } from 'lucide-react';
import api from '../api/axios';
import AppHeader from '../components/AppHeader';

const WEEKDAYS = [
  'monday',
  'tuesday',
  'wednesday',
  'thursday',
  'friday',
  'saturday',
  'sunday',
];

const COMMON_TIMEZONES = [
  'UTC',
  'America/New_York',
  'America/Chicago',
  'America/Los_Angeles',
  'Europe/London',
  'Europe/Berlin',
  'Asia/Kolkata',
  'Asia/Dubai',
  'Asia/Singapore',
  'Australia/Sydney',
];

export default function BusinessSettingsPage() {
  const { businessId } = useParams();
  const [business, setBusiness] = useState(null);
  const [timezone, setTimezone] = useState('UTC');
  const [operatingHours, setOperatingHours] = useState({});
  const [policies, setPolicies] = useState({
    slotIntervalMinutes: 60,
    maxDailyAppointmentsPerBranch: 8,
    bufferMinutes: 0,
    minAdvanceMinutes: 0,
    maxAdvanceDays: 60,
    cancellationDeadlineMinutes: 0,
    reschedulingDeadlineMinutes: 0,
  });
  const [queueDefaults, setQueueDefaults] = useState({
    ticketPrefix: 'Q',
    averageServiceMinutes: 15,
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [saveMsg, setSaveMsg] = useState('');
  const [saveErr, setSaveErr] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [automationStatus, setAutomationStatus] = useState(null);
  const [runningAutomation, setRunningAutomation] = useState(false);

  useEffect(() => {
    let ignore = false;
    api
      .get(`/businesses/${businessId}`, { withCredentials: true })
      .then(({ data }) => {
        if (!ignore) {
          const b = data.business;
          setBusiness(b);
          setTimezone(b.timezone || 'UTC');
          setOperatingHours(b.operatingHours || {});
          if (b.bookingPolicies) setPolicies(b.bookingPolicies);
          if (b.defaultQueueSettings) setQueueDefaults(b.defaultQueueSettings);
        }
      })
      .catch((err) => {
        if (!ignore) setError(err.response?.data?.message || 'Failed to load settings.');
      })
      .finally(() => {
        if (!ignore) setLoading(false);
      });
    api
      .get(`/automation/business/${businessId}/status`, { withCredentials: true })
      .then(({ data }) => {
        if (!ignore) setAutomationStatus(data.automation);
      })
      .catch(() => {});
    return () => {
      ignore = true;
    };
  }, [businessId]);

  const updateDay = (day, field, value) => {
    setOperatingHours((prev) => ({
      ...prev,
      [day]: {
        ...(prev[day] || { isOpen: true, openTime: '09:00', closeTime: '18:00', breaks: [] }),
        [field]: value,
      },
    }));
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setSaveMsg('');
    setSaveErr('');
    setIsSaving(true);
    try {
      await api.patch(
        `/businesses/${businessId}`,
        {
          timezone,
          operatingHours,
          bookingPolicies: {
            slotIntervalMinutes: Number(policies.slotIntervalMinutes),
            maxDailyAppointmentsPerBranch: Number(policies.maxDailyAppointmentsPerBranch || 8),
            bufferMinutes: Number(policies.bufferMinutes),
            minAdvanceMinutes: Number(policies.minAdvanceMinutes),
            maxAdvanceDays: Number(policies.maxAdvanceDays),
            cancellationDeadlineMinutes: Number(policies.cancellationDeadlineMinutes),
            reschedulingDeadlineMinutes: Number(policies.reschedulingDeadlineMinutes),
          },
          defaultQueueSettings: {
            ticketPrefix: queueDefaults.ticketPrefix,
            averageServiceMinutes: Number(queueDefaults.averageServiceMinutes),
          },
        },
        { withCredentials: true }
      );
      setSaveMsg('Business operations & scheduling settings saved.');
    } catch (err) {
      setSaveErr(err.response?.data?.message || 'Failed to save settings.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleRunAutomation = async () => {
    setSaveMsg('');
    setSaveErr('');
    setRunningAutomation(true);
    try {
      const { data } = await api.post(
        `/automation/business/${businessId}/run`,
        {},
        { withCredentials: true }
      );
      setSaveMsg(
        `Automation ran: ${data.summary.appointmentReminders} reminders, ${data.summary.expiredTickets} expired tickets, ${data.summary.overdueAppointments} overdue flagged.`
      );
      const statusRes = await api.get(`/automation/business/${businessId}/status`, {
        withCredentials: true,
      });
      setAutomationStatus(statusRes.data.automation);
    } catch (err) {
      setSaveErr(err.response?.data?.message || 'Automation run failed.');
    } finally {
      setRunningAutomation(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <AppHeader />

      <main className="mx-auto max-w-4xl px-6 py-10">
        <Link
          to={`/businesses/${businessId}`}
          className="mb-6 inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-900"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Business Details
        </Link>

        {loading && (
          <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white p-8 text-sm text-slate-600">
            <Loader2 className="h-5 w-5 animate-spin text-indigo-600" />
            Loading business settings...
          </div>
        )}

        {!loading && error && (
          <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">
            {error}
          </div>
        )}

        {!loading && !error && business && (
          <form onSubmit={handleSave} className="space-y-6">
            <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
              <div className="flex items-center gap-3">
                <Clock className="h-5 w-5 text-indigo-600" />
                <div>
                  <h1 className="text-xl font-bold text-slate-900">
                    {business.businessName} &middot; Operations Settings
                  </h1>
                  <p className="text-sm text-slate-600">
                    Configure timezone, operating hours, booking policies, and queue defaults.
                  </p>
                </div>
              </div>
            </div>

            {saveMsg && (
              <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
                <CheckCircle2 className="h-4 w-4 shrink-0" />
                <span>{saveMsg}</span>
              </div>
            )}

            {saveErr && (
              <div className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
                <AlertCircle className="h-4 w-4 shrink-0" />
                <span>{saveErr}</span>
              </div>
            )}

            <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
              <h2 className="text-base font-semibold text-slate-900">Timezone &amp; Queue Defaults</h2>
              <div className="mt-4 grid gap-4 sm:grid-cols-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700">Business Timezone</label>
                  <select
                    value={COMMON_TIMEZONES.includes(timezone) ? timezone : 'UTC'}
                    onChange={(e) => setTimezone(e.target.value)}
                    className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                  >
                    {COMMON_TIMEZONES.map((tz) => (
                      <option key={tz} value={tz}>
                        {tz}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700">Default Ticket Prefix</label>
                  <input
                    type="text"
                    maxLength={5}
                    value={queueDefaults.ticketPrefix}
                    onChange={(e) =>
                      setQueueDefaults((prev) => ({ ...prev, ticketPrefix: e.target.value }))
                    }
                    className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    Default Avg Service (min)
                  </label>
                  <input
                    type="number"
                    min="1"
                    max="240"
                    value={queueDefaults.averageServiceMinutes}
                    onChange={(e) =>
                      setQueueDefaults((prev) => ({
                        ...prev,
                        averageServiceMinutes: e.target.value,
                      }))
                    }
                    className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
              <h2 className="text-base font-semibold text-slate-900">Appointment Booking Policies</h2>
              <div className="mt-4 grid gap-4 sm:grid-cols-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700">Slot Interval (min)</label>
                  <input
                    type="number"
                    min="5"
                    max="120"
                    value={policies.slotIntervalMinutes}
                    onChange={(e) =>
                      setPolicies((p) => ({ ...p, slotIntervalMinutes: e.target.value }))
                    }
                    className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    Daily Limit / Branch
                  </label>
                  <input
                    type="number"
                    min="1"
                    max="100"
                    value={policies.maxDailyAppointmentsPerBranch ?? 8}
                    onChange={(e) =>
                      setPolicies((p) => ({
                        ...p,
                        maxDailyAppointmentsPerBranch: e.target.value,
                      }))
                    }
                    className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700">Buffer Time (min)</label>
                  <input
                    type="number"
                    min="0"
                    max="120"
                    value={policies.bufferMinutes}
                    onChange={(e) =>
                      setPolicies((p) => ({ ...p, bufferMinutes: e.target.value }))
                    }
                    className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700">Min Advance (min)</label>
                  <input
                    type="number"
                    min="0"
                    value={policies.minAdvanceMinutes}
                    onChange={(e) =>
                      setPolicies((p) => ({ ...p, minAdvanceMinutes: e.target.value }))
                    }
                    className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700">Max Advance (days)</label>
                  <input
                    type="number"
                    min="1"
                    max="365"
                    value={policies.maxAdvanceDays}
                    onChange={(e) =>
                      setPolicies((p) => ({ ...p, maxAdvanceDays: e.target.value }))
                    }
                    className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    Cancellation Deadline (min)
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={policies.cancellationDeadlineMinutes}
                    onChange={(e) =>
                      setPolicies((p) => ({ ...p, cancellationDeadlineMinutes: e.target.value }))
                    }
                    className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    Reschedule Deadline (min)
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={policies.reschedulingDeadlineMinutes}
                    onChange={(e) =>
                      setPolicies((p) => ({ ...p, reschedulingDeadlineMinutes: e.target.value }))
                    }
                    className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
              <h2 className="text-base font-semibold text-slate-900">Default Operating Hours</h2>
              <div className="mt-4 divide-y divide-slate-100">
                {WEEKDAYS.map((day) => {
                  const cfg = operatingHours[day] || {
                    isOpen: true,
                    openTime: '09:00',
                    closeTime: '18:00',
                  };
                  return (
                    <div
                      key={day}
                      className="flex flex-wrap items-center justify-between gap-4 py-3"
                    >
                      <label className="inline-flex w-36 items-center gap-2 text-sm font-medium capitalize">
                        <input
                          type="checkbox"
                          checked={cfg.isOpen !== false}
                          onChange={(e) => updateDay(day, 'isOpen', e.target.checked)}
                        />
                        {day}
                      </label>

                      {cfg.isOpen !== false ? (
                        <div className="flex items-center gap-2 text-sm">
                          <input
                            type="time"
                            value={cfg.openTime || '09:00'}
                            onChange={(e) => updateDay(day, 'openTime', e.target.value)}
                            className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
                          />
                          <span>to</span>
                          <input
                            type="time"
                            value={cfg.closeTime || '18:00'}
                            onChange={(e) => updateDay(day, 'closeTime', e.target.value)}
                            className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
                          />
                        </div>
                      ) : (
                        <span className="text-xs font-medium text-slate-400">Closed</span>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={isSaving}
                className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-60"
              >
                {isSaving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
                Save Settings
              </button>
            </div>
          </form>
        )}

        {!loading && !error && business && (
          <section className="mt-8 rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  Operations Automation
                </h2>
                <p className="text-xs text-slate-600">
                  Auto-expire stale tickets, send 24h appointment reminders, and flag overdue bookings.
                </p>
                {automationStatus && (
                  <p className="mt-2 text-xs text-slate-500">
                    Active Queues: <strong>{automationStatus.activeQueues}</strong> &middot; Pending
                    Reminders: <strong>{automationStatus.pendingReminders}</strong> &middot; Overdue:{' '}
                    <strong>{automationStatus.overdueCount}</strong>
                  </p>
                )}
              </div>
              <button
                type="button"
                disabled={runningAutomation}
                onClick={handleRunAutomation}
                className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60"
              >
                {runningAutomation && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                Run Automation Cycle
              </button>
            </div>
          </section>
        )}
      </main>
    </div>
  );
}

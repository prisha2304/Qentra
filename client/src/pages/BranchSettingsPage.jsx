import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { AlertCircle, ArrowLeft, CheckCircle2, Loader2, PlusCircle, Save, Trash2 } from 'lucide-react';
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
  'Asia/Kolkata',
  'Asia/Dubai',
  'Asia/Singapore',
];

export default function BranchSettingsPage() {
  const { businessId, branchId } = useParams();
  const [branch, setBranch] = useState(null);
  const [useBusinessHours, setUseBusinessHours] = useState(true);
  const [timezone, setTimezone] = useState('');
  const [operatingHours, setOperatingHours] = useState({});
  const [holidays, setHolidays] = useState([]);
  const [newHoliday, setNewHoliday] = useState({ date: '', name: '', isClosed: true });
  const [temporaryClosure, setTemporaryClosure] = useState({
    isClosed: false,
    startDate: '',
    endDate: '',
    reason: '',
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [saveMsg, setSaveMsg] = useState('');
  const [saveErr, setSaveErr] = useState('');
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    let ignore = false;
    api
      .get(`/businesses/${businessId}/branches/${branchId}`, { withCredentials: true })
      .then(({ data }) => {
        if (!ignore) {
          const br = data.branch;
          setBranch(br);
          setUseBusinessHours(br.useBusinessHours !== false);
          setTimezone(br.timezone || '');
          setOperatingHours(br.operatingHours || {});
          setHolidays(br.holidays || []);
          if (br.temporaryClosure) setTemporaryClosure(br.temporaryClosure);
        }
      })
      .catch((err) => {
        if (!ignore) setError(err.response?.data?.message || 'Failed to load branch settings.');
      })
      .finally(() => {
        if (!ignore) setLoading(false);
      });
    return () => {
      ignore = true;
    };
  }, [businessId, branchId]);

  const updateDay = (day, field, value) => {
    setOperatingHours((prev) => ({
      ...prev,
      [day]: {
        ...(prev[day] || { isOpen: true, openTime: '09:00', closeTime: '18:00', breaks: [] }),
        [field]: value,
      },
    }));
  };

  const addHoliday = () => {
    if (!newHoliday.date || !newHoliday.name.trim()) return;
    setHolidays((prev) => [...prev, { ...newHoliday, name: newHoliday.name.trim() }]);
    setNewHoliday({ date: '', name: '', isClosed: true });
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setSaveMsg('');
    setSaveErr('');
    setIsSaving(true);
    try {
      await api.patch(
        `/businesses/${businessId}/branches/${branchId}`,
        {
          useBusinessHours,
          timezone,
          operatingHours,
          holidays,
          temporaryClosure,
        },
        { withCredentials: true }
      );
      setSaveMsg('Branch schedule, holidays, and closure settings saved.');
    } catch (err) {
      setSaveErr(err.response?.data?.message || 'Failed to save branch settings.');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <AppHeader />

      <main className="mx-auto max-w-4xl px-6 py-10">
        <Link
          to={`/businesses/${businessId}/branches`}
          className="mb-6 inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-900"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Branches
        </Link>

        {loading ? (
          <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white p-8 text-sm text-slate-600">
            <Loader2 className="h-5 w-5 animate-spin text-indigo-600" />
            Loading branch settings...
          </div>
        ) : error ? (
          <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">
            {error}
          </div>
        ) : (
          <form onSubmit={handleSave} className="space-y-6">
            <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
              <h1 className="text-xl font-bold text-slate-900">
                {branch?.branchName} &middot; Schedule &amp; Holidays
              </h1>
              <p className="mt-1 text-sm text-slate-600">
                Override operating hours, timezone, holidays, or temporary closures for this branch.
              </p>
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
              <div className="flex flex-wrap items-center justify-between gap-4">
                <label className="inline-flex items-center gap-2 text-sm font-medium text-slate-800">
                  <input
                    type="checkbox"
                    checked={useBusinessHours}
                    onChange={(e) => setUseBusinessHours(e.target.checked)}
                  />
                  Inherit business default operating hours
                </label>

                <div>
                  <label className="mr-2 text-xs font-medium text-slate-600">Branch Timezone:</label>
                  <select
                    value={timezone}
                    onChange={(e) => setTimezone(e.target.value)}
                    className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
                  >
                    <option value="">Inherit from business</option>
                    {COMMON_TIMEZONES.map((tz) => (
                      <option key={tz} value={tz}>
                        {tz}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {!useBusinessHours && (
                <div className="mt-5 divide-y divide-slate-100 border-t border-slate-100 pt-4">
                  {WEEKDAYS.map((day) => {
                    const cfg = operatingHours[day] || {
                      isOpen: true,
                      openTime: '09:00',
                      closeTime: '18:00',
                    };
                    return (
                      <div
                        key={day}
                        className="flex flex-wrap items-center justify-between gap-4 py-2.5"
                      >
                        <label className="inline-flex w-32 items-center gap-2 text-sm font-medium capitalize">
                          <input
                            type="checkbox"
                            checked={cfg.isOpen !== false}
                            onChange={(e) => updateDay(day, 'isOpen', e.target.checked)}
                          />
                          {day}
                        </label>
                        {cfg.isOpen !== false ? (
                          <div className="flex items-center gap-2 text-xs">
                            <input
                              type="time"
                              value={cfg.openTime || '09:00'}
                              onChange={(e) => updateDay(day, 'openTime', e.target.value)}
                              className="rounded-lg border border-slate-300 px-2.5 py-1.5"
                            />
                            <span>to</span>
                            <input
                              type="time"
                              value={cfg.closeTime || '18:00'}
                              onChange={(e) => updateDay(day, 'closeTime', e.target.value)}
                              className="rounded-lg border border-slate-300 px-2.5 py-1.5"
                            />
                          </div>
                        ) : (
                          <span className="text-xs text-slate-400">Closed</span>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
              <h2 className="text-base font-semibold text-slate-900">Holidays</h2>
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <input
                  type="date"
                  value={newHoliday.date}
                  onChange={(e) => setNewHoliday((h) => ({ ...h, date: e.target.value }))}
                  className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
                />
                <input
                  type="text"
                  placeholder="Holiday name"
                  value={newHoliday.name}
                  onChange={(e) => setNewHoliday((h) => ({ ...h, name: e.target.value }))}
                  className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
                />
                <button
                  type="button"
                  onClick={addHoliday}
                  className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white"
                >
                  <PlusCircle className="h-3.5 w-3.5" />
                  Add
                </button>
              </div>

              {holidays.length > 0 && (
                <div className="mt-4 space-y-2">
                  {holidays.map((h, idx) => (
                    <div
                      key={`${h.date}-${idx}`}
                      className="flex items-center justify-between rounded-lg bg-slate-50 px-3 py-2 text-xs"
                    >
                      <span>
                        <strong>{h.date}</strong> &middot; {h.name}
                      </span>
                      <button
                        type="button"
                        onClick={() => setHolidays((prev) => prev.filter((_, i) => i !== idx))}
                        className="text-rose-600 hover:text-rose-800"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
              <label className="inline-flex items-center gap-2 text-base font-semibold text-slate-900">
                <input
                  type="checkbox"
                  checked={Boolean(temporaryClosure.isClosed)}
                  onChange={(e) =>
                    setTemporaryClosure((c) => ({ ...c, isClosed: e.target.checked }))
                  }
                />
                Temporary Closure
              </label>

              {temporaryClosure.isClosed && (
                <div className="mt-4 grid gap-4 sm:grid-cols-3">
                  <input
                    type="date"
                    value={temporaryClosure.startDate || ''}
                    onChange={(e) =>
                      setTemporaryClosure((c) => ({ ...c, startDate: e.target.value }))
                    }
                    className="rounded-lg border border-slate-300 px-3 py-2 text-xs"
                  />
                  <input
                    type="date"
                    value={temporaryClosure.endDate || ''}
                    onChange={(e) =>
                      setTemporaryClosure((c) => ({ ...c, endDate: e.target.value }))
                    }
                    className="rounded-lg border border-slate-300 px-3 py-2 text-xs"
                  />
                  <input
                    type="text"
                    placeholder="Reason (e.g. Renovation)"
                    value={temporaryClosure.reason || ''}
                    onChange={(e) =>
                      setTemporaryClosure((c) => ({ ...c, reason: e.target.value }))
                    }
                    className="rounded-lg border border-slate-300 px-3 py-2 text-xs"
                  />
                </div>
              )}
            </div>

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={isSaving}
                className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-60"
              >
                {isSaving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
                Save Branch Settings
              </button>
            </div>
          </form>
        )}
      </main>
    </div>
  );
}

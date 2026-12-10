import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  Calendar,
  CheckCircle2,
  Loader2,
  PlusCircle,
  Save,
  Trash2,
  Users,
} from 'lucide-react';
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

export default function BusinessStaffWorkloadPage() {
  const { businessId } = useParams();
  const [workload, setWorkload] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [editingStaff, setEditingStaff] = useState(null);
  const [newLeave, setNewLeave] = useState({ date: '', reason: '' });
  const [msg, setMsg] = useState('');
  const [isSaving, setIsSaving] = useState(false);

  const loadWorkload = useCallback(async () => {
    const { data } = await api.get(`/businesses/${businessId}/staff/workload`, {
      withCredentials: true,
    });
    setWorkload(data.workload || []);
  }, [businessId]);

  useEffect(() => {
    let ignore = false;
    api
      .get(`/businesses/${businessId}/staff/workload`, { withCredentials: true })
      .then(({ data }) => {
        if (!ignore) setWorkload(data.workload || []);
      })
      .catch((err) => {
        if (!ignore) setError(err.response?.data?.message || 'Failed to load staff workload.');
      })
      .finally(() => {
        if (!ignore) setLoading(false);
      });
    return () => {
      ignore = true;
    };
  }, [businessId]);

  const updateDay = (day, field, value) => {
    setEditingStaff((prev) => ({
      ...prev,
      workingHours: {
        ...prev.workingHours,
        [day]: {
          ...(prev.workingHours?.[day] || {
            isWorking: true,
            startTime: '09:00',
            endTime: '18:00',
          }),
          [field]: value,
        },
      },
    }));
  };

  const handleSaveSchedule = async (e) => {
    e.preventDefault();
    if (!editingStaff) return;
    setError('');
    setMsg('');
    setIsSaving(true);
    try {
      await api.patch(
        `/businesses/${businessId}/staff/${editingStaff.staffId}/schedule`,
        {
          workingHours: editingStaff.workingHours,
          leaveDates: editingStaff.leaveDates,
        },
        { withCredentials: true }
      );
      setMsg(`Updated schedule for ${editingStaff.name}.`);
      setEditingStaff(null);
      await loadWorkload();
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to save schedule.');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <AppHeader />

      <main className="mx-auto max-w-5xl px-6 py-10">
        <Link
          to={`/businesses/${businessId}/staff`}
          className="mb-6 inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-900"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Staff Management
        </Link>

        <div className="mb-6 flex items-center gap-3">
          <Users className="h-6 w-6 text-indigo-600" />
          <div>
            <h1 className="text-2xl font-bold text-slate-900">Staff Schedules &amp; Workload</h1>
            <p className="text-sm text-slate-600">
              Monitor appointment workload and configure working hours and leave dates.
            </p>
          </div>
        </div>

        {msg && (
          <div className="mb-5 flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>{msg}</span>
          </div>
        )}

        {error && (
          <div className="mb-5 flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">
            <AlertCircle className="h-5 w-5 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {editingStaff && (
          <form
            onSubmit={handleSaveSchedule}
            className="mb-8 space-y-5 rounded-2xl border border-indigo-200 bg-white p-6 shadow-xs"
          >
            <h2 className="text-base font-semibold text-slate-900">
              Edit Schedule: {editingStaff.name}
            </h2>

            <div className="divide-y divide-slate-100">
              {WEEKDAYS.map((day) => {
                const cfg = editingStaff.workingHours?.[day] || {
                  isWorking: true,
                  startTime: '09:00',
                  endTime: '18:00',
                };
                return (
                  <div
                    key={day}
                    className="flex flex-wrap items-center justify-between gap-4 py-2"
                  >
                    <label className="inline-flex w-32 items-center gap-2 text-xs font-medium capitalize">
                      <input
                        type="checkbox"
                        checked={cfg.isWorking !== false}
                        onChange={(e) => updateDay(day, 'isWorking', e.target.checked)}
                      />
                      {day}
                    </label>
                    {cfg.isWorking !== false ? (
                      <div className="flex items-center gap-2 text-xs">
                        <input
                          type="time"
                          value={cfg.startTime || '09:00'}
                          onChange={(e) => updateDay(day, 'startTime', e.target.value)}
                          className="rounded-lg border border-slate-300 px-2 py-1"
                        />
                        <span>to</span>
                        <input
                          type="time"
                          value={cfg.endTime || '18:00'}
                          onChange={(e) => updateDay(day, 'endTime', e.target.value)}
                          className="rounded-lg border border-slate-300 px-2 py-1"
                        />
                      </div>
                    ) : (
                      <span className="text-xs text-slate-400">Off</span>
                    )}
                  </div>
                );
              })}
            </div>

            <div className="border-t border-slate-100 pt-4">
              <p className="mb-2 text-xs font-semibold text-slate-700">Leave Dates</p>
              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="date"
                  value={newLeave.date}
                  onChange={(e) => setNewLeave((l) => ({ ...l, date: e.target.value }))}
                  className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
                />
                <input
                  type="text"
                  placeholder="Reason"
                  value={newLeave.reason}
                  onChange={(e) => setNewLeave((l) => ({ ...l, reason: e.target.value }))}
                  className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
                />
                <button
                  type="button"
                  onClick={() => {
                    if (!newLeave.date) return;
                    setEditingStaff((prev) => ({
                      ...prev,
                      leaveDates: [...(prev.leaveDates || []), newLeave],
                    }));
                    setNewLeave({ date: '', reason: '' });
                  }}
                  className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white"
                >
                  <PlusCircle className="h-3.5 w-3.5" />
                  Add Leave
                </button>
              </div>

              {(editingStaff.leaveDates || []).length > 0 && (
                <div className="mt-3 space-y-1.5">
                  {editingStaff.leaveDates.map((l, idx) => (
                    <div
                      key={`${l.date}-${idx}`}
                      className="flex items-center justify-between rounded-lg bg-slate-50 px-3 py-1.5 text-xs"
                    >
                      <span>
                        {l.date} {l.reason ? `— ${l.reason}` : ''}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          setEditingStaff((prev) => ({
                            ...prev,
                            leaveDates: prev.leaveDates.filter((_, i) => i !== idx),
                          }))
                        }
                        className="text-rose-600"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditingStaff(null)}
                className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-medium"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isSaving}
                className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white"
              >
                <Save className="h-3.5 w-3.5" />
                Save Schedule
              </button>
            </div>
          </form>
        )}

        {loading ? (
          <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white p-8 text-sm text-slate-600">
            <Loader2 className="h-5 w-5 animate-spin text-indigo-600" />
            Loading workload...
          </div>
        ) : workload.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-12 text-center text-sm text-slate-500">
            No active staff members found.
          </div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2">
            {workload.map((w) => (
              <div
                key={w.staffId}
                className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs"
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h2 className="text-base font-semibold text-slate-900">{w.name}</h2>
                    <p className="text-xs text-slate-500">
                      {w.email} &middot; {w.staffRole}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      setEditingStaff({
                        ...w,
                        workingHours: w.workingHours || {},
                        leaveDates: w.leaveDates || [],
                      })
                    }
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    <Calendar className="h-3.5 w-3.5" />
                    Edit Schedule
                  </button>
                </div>

                <div className="mt-4 grid grid-cols-3 gap-2 rounded-xl bg-slate-50 p-3 text-center text-xs">
                  <div>
                    <p className="text-slate-500">Upcoming</p>
                    <p className="text-base font-bold text-indigo-600">{w.appointments.upcoming}</p>
                  </div>
                  <div>
                    <p className="text-slate-500">Completed</p>
                    <p className="text-base font-bold text-emerald-700">{w.appointments.completed}</p>
                  </div>
                  <div>
                    <p className="text-slate-500">Total</p>
                    <p className="text-base font-bold text-slate-900">{w.appointments.total}</p>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </main>
    </div>
  );
}

import { useCallback, useEffect, useState } from 'react';
import { AlertCircle, Calendar, CheckCircle2, Loader2 } from 'lucide-react';
import api from '../api/axios';
import AppHeader from '../components/AppHeader';
import { useAuth } from '../context/authContextValue';

const STATUS_OPTIONS = [
  'ALL',
  'PENDING',
  'CONFIRMED',
  'COMPLETED',
  'REJECTED',
  'CANCELLED',
  'NO_SHOW',
];

const statusBadgeClass = (status) => {
  switch (status) {
    case 'PENDING':
      return 'bg-amber-50 text-amber-800';
    case 'CONFIRMED':
      return 'bg-emerald-50 text-emerald-700';
    case 'REJECTED':
      return 'bg-rose-50 text-rose-700';
    case 'COMPLETED':
      return 'bg-indigo-50 text-indigo-700';
    default:
      return 'bg-slate-100 text-slate-700';
  }
};

export default function ManageAppointmentsPage() {
  const { user } = useAuth();
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [branchFilter, setBranchFilter] = useState('');
  const [branches, setBranches] = useState([]);
  const [appointments, setAppointments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [msg, setMsg] = useState('');
  const [busyId, setBusyId] = useState(null);
  const [rejectingId, setRejectingId] = useState(null);
  const [rejectionReason, setRejectionReason] = useState('');

  useEffect(() => {
    if (user?.role === 'BUSINESS_STAFF') {
      api
        .get('/staff/my-assignments', { withCredentials: true })
        .then(({ data }) => {
          const allAssigned = (data.assignments || []).flatMap(
            (a) => a.assignedBranches || []
          );
          setBranches(allAssigned);
        })
        .catch(() => {});
    } else if (user?.role === 'BUSINESS_OWNER') {
      api
        .get('/businesses/my-businesses', { withCredentials: true })
        .then(async ({ data }) => {
          const bizList = data.businesses || [];
          const branchArrays = await Promise.all(
            bizList.map((b) =>
              api
                .get(`/businesses/${b.id}/branches`, { withCredentials: true })
                .then((r) => r.data.branches || [])
                .catch(() => [])
            )
          );
          setBranches(branchArrays.flat());
        })
        .catch(() => {});
    }
  }, [user?.role]);

  const loadAppointments = useCallback(async (filter, branchId) => {
    const params = new URLSearchParams();
    if (filter !== 'ALL') params.set('status', filter);
    if (branchId) params.set('branchId', branchId);
    const qs = params.toString();
    const { data } = await api.get(`/appointments/manage${qs ? `?${qs}` : ''}`, {
      withCredentials: true,
    });
    return data.appointments || [];
  }, []);

  useEffect(() => {
    let ignore = false;
    loadAppointments(statusFilter, branchFilter)
      .then((list) => {
        if (!ignore) setAppointments(list);
      })
      .catch((err) => {
        if (!ignore) {
          setError(err.response?.data?.message || 'Failed to load appointments.');
        }
      })
      .finally(() => {
        if (!ignore) setLoading(false);
      });
    return () => {
      ignore = true;
    };
  }, [statusFilter, branchFilter, loadAppointments]);

  const handleStatusUpdate = async (apptId, status, reason = '') => {
    setError('');
    setMsg('');
    setBusyId(apptId);
    try {
      await api.patch(
        `/appointments/${apptId}/status`,
        { status, ...(reason ? { rejectionReason: reason } : {}) },
        { withCredentials: true }
      );
      setMsg(
        status === 'CONFIRMED'
          ? 'Appointment request accepted and confirmed.'
          : status === 'REJECTED'
            ? 'Appointment request declined.'
            : `Appointment marked as ${status}.`
      );
      setRejectingId(null);
      setRejectionReason('');
      const list = await loadAppointments(statusFilter, branchFilter);
      setAppointments(list);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to update status.');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <AppHeader />

      <main className="mx-auto max-w-6xl px-6 py-10">
        <div className="mb-8 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">
              Appointment Management
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              View scheduled bookings and update appointment statuses.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {branches.length > 0 && (
              <select
                value={branchFilter}
                onChange={(e) => {
                  setLoading(true);
                  setBranchFilter(e.target.value);
                }}
                aria-label="Filter by branch"
                className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium"
              >
                <option value="">All Branches</option>
                {branches.map((br) => (
                  <option key={br._id || br.id} value={br._id || br.id}>
                    {br.branchName}
                  </option>
                ))}
              </select>
            )}

            <div className="flex flex-wrap gap-1.5 rounded-xl border border-slate-200 bg-white p-1">
            {STATUS_OPTIONS.map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => {
                  setLoading(true);
                  setStatusFilter(s);
                }}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                  statusFilter === s
                    ? 'bg-indigo-600 text-white'
                    : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                {s}
              </button>
            ))}
            </div>
          </div>
        </div>

        {msg && (
          <div className="mb-5 flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>{msg}</span>
          </div>
        )}

        {error && (
          <div className="mb-5 flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {loading ? (
          <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white p-8 text-sm text-slate-600">
            <Loader2 className="h-5 w-5 animate-spin text-indigo-600" />
            Loading appointments...
          </div>
        ) : appointments.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-12 text-center">
            <Calendar className="mx-auto h-10 w-10 text-indigo-500" />
            <p className="mt-3 text-sm text-slate-600">
              No appointments found for <strong>{statusFilter}</strong>.
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            {appointments.map((appt) => {
              const aid = appt._id || appt.id;
              return (
                <div
                  key={aid}
                  className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-xs"
                >
                  <div>
                    <div className="flex flex-wrap items-center gap-2.5">
                      <h2 className="text-base font-semibold text-slate-900">
                        {appt.service?.serviceName}
                      </h2>
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${statusBadgeClass(
                          appt.status
                        )}`}
                      >
                        {appt.status}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-slate-500">
                      {appt.branch?.branchName} &middot; {new Date(appt.startTime).toUTCString()}
                    </p>
                    <p className="mt-1 text-xs text-slate-600">
                      Customer: <strong>{appt.customer?.name}</strong> ({appt.customer?.email})
                    </p>
                    {appt.rejectionReason && (
                      <p className="mt-1 text-xs text-rose-700">
                        Declined reason: {appt.rejectionReason}
                      </p>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {appt.status === 'PENDING' && (
                      <>
                        <button
                          type="button"
                          disabled={busyId === aid}
                          onClick={() => handleStatusUpdate(aid, 'CONFIRMED')}
                          className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-emerald-700 disabled:opacity-40"
                        >
                          Accept
                        </button>
                        <button
                          type="button"
                          disabled={busyId === aid}
                          onClick={() => {
                            setRejectingId(rejectingId === aid ? null : aid);
                            setRejectionReason('');
                          }}
                          className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-700 transition hover:bg-rose-100 disabled:opacity-40"
                        >
                          Reject
                        </button>
                      </>
                    )}

                    {appt.status === 'CONFIRMED' &&
                      ['COMPLETED', 'NO_SHOW', 'CANCELLED'].map((st) => (
                        <button
                          key={st}
                          type="button"
                          disabled={busyId === aid}
                          onClick={() => handleStatusUpdate(aid, st)}
                          className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-40"
                        >
                          {st}
                        </button>
                      ))}
                  </div>

                  {rejectingId === aid && (
                    <div className="mt-3 flex w-full flex-wrap items-center gap-2 border-t border-slate-100 pt-3">
                      <input
                        type="text"
                        value={rejectionReason}
                        onChange={(e) => setRejectionReason(e.target.value)}
                        placeholder="Optional reason for declining..."
                        className="flex-1 rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
                      />
                      <button
                        type="button"
                        disabled={busyId === aid}
                        onClick={() => handleStatusUpdate(aid, 'REJECTED', rejectionReason.trim())}
                        className="rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-rose-700 disabled:opacity-50"
                      >
                        Confirm Decline
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </main>
    </div>
  );
}

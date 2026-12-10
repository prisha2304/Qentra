import { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  Ban,
  CheckCircle2,
  Loader2,
  Mail,
  MapPin,
  RotateCcw,
  Search,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import api from '../api/axios';
import AppHeader from '../components/AppHeader';
import ApprovalStatusBadge from '../components/ApprovalStatusBadge';
import ConfirmDialog from '../components/ConfirmDialog';

const STATUS_FILTERS = ['PENDING', 'APPROVED', 'REJECTED', 'ALL'];

export default function AdminBusinessesPage() {
  const [overview, setOverview] = useState(null);
  const [statusFilter, setStatusFilter] = useState('PENDING');
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [businesses, setBusinesses] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [actionError, setActionError] = useState('');
  const [actionSuccess, setActionSuccess] = useState('');
  const [busyId, setBusyId] = useState(null);
  const [rejectingId, setRejectingId] = useState(null);
  const [rejectionReason, setRejectionReason] = useState('');
  const [suspendingId, setSuspendingId] = useState(null);
  const [suspensionReason, setSuspensionReason] = useState('');
  const [recentActivity, setRecentActivity] = useState([]);
  const [confirmReactivateBiz, setConfirmReactivateBiz] = useState(null);

  const fetchOverview = useCallback(async () => {
    try {
      const [ovRes, actRes] = await Promise.all([
        api.get('/admin/overview', { withCredentials: true }),
        api.get('/audit-logs?limit=6', { withCredentials: true }),
      ]);
      setOverview(ovRes.data.stats);
      setRecentActivity(actRes.data.logs || []);
    } catch {
      // non-blocking
    }
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(search);
    }, 300);
    return () => clearTimeout(timer);
  }, [search]);

  const fetchBusinesses = useCallback(async (filter, q) => {
    const params = new URLSearchParams();
    if (filter !== 'ALL') params.set('status', filter);
    if (q.trim()) params.set('search', q.trim());
    const qs = params.toString();
    const { data } = await api.get(`/admin/businesses${qs ? `?${qs}` : ''}`, {
      withCredentials: true,
    });
    return data.businesses || [];
  }, []);

  const loadBusinesses = useCallback(
    async (filter, q) => {
      setLoading(true);
      setError('');
      try {
        const list = await fetchBusinesses(filter, q);
        setBusinesses(list);
      } catch (err) {
        setError(err.response?.data?.message || 'Failed to load business applications.');
      } finally {
        setLoading(false);
      }
    },
    [fetchBusinesses]
  );

  useEffect(() => {
    let ignore = false;
    api
      .get('/admin/overview', { withCredentials: true })
      .then(({ data }) => {
        if (!ignore) setOverview(data.stats);
      })
      .catch(() => {});
    api
      .get('/audit-logs?limit=6', { withCredentials: true })
      .then(({ data }) => {
        if (!ignore) setRecentActivity(data.logs || []);
      })
      .catch(() => {});
    fetchBusinesses(statusFilter, debouncedSearch)
      .then((list) => {
        if (!ignore) {
          setBusinesses(list);
          setError('');
        }
      })
      .catch((err) => {
        if (!ignore) {
          setError(err.response?.data?.message || 'Failed to load business applications.');
        }
      })
      .finally(() => {
        if (!ignore) setLoading(false);
      });

    return () => {
      ignore = true;
    };
  }, [statusFilter, debouncedSearch, fetchBusinesses]);

  const handleApprove = async (businessId) => {
    setActionError('');
    setActionSuccess('');
    setBusyId(businessId);
    try {
      const { data } = await api.patch(
        `/admin/businesses/${businessId}/approve`,
        {},
        { withCredentials: true }
      );
      setActionSuccess(`Approved "${data.business.businessName}".`);
      await Promise.all([loadBusinesses(statusFilter, debouncedSearch), fetchOverview()]);
    } catch (err) {
      setActionError(err.response?.data?.message || 'Failed to approve business.');
    } finally {
      setBusyId(null);
    }
  };

  const handleRejectSubmit = async (e, businessId) => {
    e.preventDefault();
    if (!rejectionReason.trim()) {
      setActionError('Please enter a rejection reason.');
      return;
    }
    setActionError('');
    setActionSuccess('');
    setBusyId(businessId);
    try {
      const { data } = await api.patch(
        `/admin/businesses/${businessId}/reject`,
        { rejectionReason: rejectionReason.trim() },
        { withCredentials: true }
      );
      setActionSuccess(`Rejected "${data.business.businessName}".`);
      setRejectingId(null);
      setRejectionReason('');
      await Promise.all([loadBusinesses(statusFilter, debouncedSearch), fetchOverview()]);
    } catch (err) {
      setActionError(err.response?.data?.message || 'Failed to reject business.');
    } finally {
      setBusyId(null);
    }
  };

  const handleSuspendSubmit = async (e, businessId) => {
    e.preventDefault();
    if (!suspensionReason.trim()) {
      setActionError('Please enter a suspension reason.');
      return;
    }
    setActionError('');
    setActionSuccess('');
    setBusyId(businessId);
    try {
      const { data } = await api.patch(
        `/admin/businesses/${businessId}/suspend`,
        { reason: suspensionReason.trim() },
        { withCredentials: true }
      );
      setActionSuccess(`Suspended "${data.business.businessName}".`);
      setSuspendingId(null);
      setSuspensionReason('');
      await Promise.all([loadBusinesses(statusFilter, debouncedSearch), fetchOverview()]);
    } catch (err) {
      setActionError(err.response?.data?.message || 'Failed to suspend business.');
    } finally {
      setBusyId(null);
    }
  };

  const handleReactivate = async (businessId) => {
    setActionError('');
    setActionSuccess('');
    setBusyId(businessId);
    try {
      const { data } = await api.patch(
        `/admin/businesses/${businessId}/reactivate`,
        {},
        { withCredentials: true }
      );
      setActionSuccess(`Reactivated "${data.business.businessName}".`);
      await Promise.all([loadBusinesses(statusFilter, debouncedSearch), fetchOverview()]);
    } catch (err) {
      setActionError(err.response?.data?.message || 'Failed to reactivate business.');
    } finally {
      setBusyId(null);
      setConfirmReactivateBiz(null);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <AppHeader />

      <main className="mx-auto max-w-6xl px-6 py-10">
        {overview && (
          <div className="mb-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
            <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
              <p className="text-xs font-medium text-slate-500">Customers</p>
              <p className="mt-1 text-xl font-bold">{overview.totalCustomers}</p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
              <p className="text-xs font-medium text-slate-500">Businesses (Pending)</p>
              <p className="mt-1 text-xl font-bold">
                {overview.totalBusinesses} ({overview.pendingBusinesses})
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
              <p className="text-xs font-medium text-slate-500">Branches / Staff</p>
              <p className="mt-1 text-xl font-bold">
                {overview.totalBranches} / {overview.activeStaffCount}
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
              <p className="text-xs font-medium text-slate-500">Queue Tickets</p>
              <p className="mt-1 text-xl font-bold">{overview.totalTickets}</p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
              <p className="text-xs font-medium text-slate-500">Appointments</p>
              <p className="mt-1 text-xl font-bold">{overview.totalAppointments}</p>
            </div>
          </div>
        )}

        <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-2xl font-bold tracking-tight text-slate-900">
                Platform Business Governance
              </h1>
              <p className="text-sm text-slate-600">
                Approve applications, search tenants, and manage suspensions.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="relative">
              <Search className="absolute top-2.5 left-3 h-4 w-4 text-slate-400" />
              <input
                type="text"
                placeholder="Search name, email, city..."
                value={search}
                onChange={(e) => {
                  setLoading(true);
                  setSearch(e.target.value);
                }}
                className="rounded-lg border border-slate-300 bg-white py-2 pr-3 pl-9 text-xs"
              />
            </div>

            <div className="flex flex-wrap gap-1.5 rounded-xl border border-slate-200 bg-white p-1">
              {STATUS_FILTERS.map((status) => (
                <button
                  key={status}
                  type="button"
                  onClick={() => {
                    setLoading(true);
                    setStatusFilter(status);
                    setRejectingId(null);
                    setSuspendingId(null);
                    setActionError('');
                    setActionSuccess('');
                  }}
                  className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                    statusFilter === status
                      ? 'bg-indigo-600 text-white'
                      : 'text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  {status}
                </button>
              ))}
            </div>
          </div>
        </div>

        {actionSuccess && (
          <div className="mb-5 flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>{actionSuccess}</span>
          </div>
        )}

        {actionError && (
          <div className="mb-5 flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{actionError}</span>
          </div>
        )}

        {loading && (
          <div className="flex items-center gap-2.5 rounded-xl border border-slate-200 bg-white p-8 text-sm text-slate-600">
            <Loader2 className="h-5 w-5 animate-spin text-indigo-600" />
            Loading applications...
          </div>
        )}

        {!loading && error && (
          <div
            role="alert"
            className="flex items-center gap-2.5 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700"
          >
            <AlertCircle className="h-5 w-5 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {!loading && !error && businesses.length === 0 && (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-12 text-center text-sm text-slate-600">
            No businesses found for filter <strong>{statusFilter}</strong>.
          </div>
        )}

        {!loading && !error && businesses.length > 0 && (
          <div className="space-y-4">
            {businesses.map((biz) => (
              <div
                key={biz.id}
                className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs"
              >
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div>
                    <div className="flex flex-wrap items-center gap-2.5">
                      <h2 className="text-lg font-semibold text-slate-900">
                        {biz.businessName}
                      </h2>
                      <ApprovalStatusBadge status={biz.approvalStatus} />
                      {biz.isSuspended && (
                        <span className="rounded-full bg-rose-100 px-2.5 py-0.5 text-xs font-semibold text-rose-800">
                          SUSPENDED
                        </span>
                      )}
                    </div>
                    <p className="mt-1 text-xs font-medium uppercase tracking-wider text-indigo-600">
                      {biz.category.replace('_', ' ')}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {biz.approvalStatus === 'PENDING' && (
                      <>
                        <button
                          type="button"
                          disabled={busyId === biz.id}
                          onClick={() => handleApprove(biz.id)}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-emerald-700 disabled:opacity-60"
                        >
                          <CheckCircle2 className="h-4 w-4" />
                          Approve
                        </button>
                        <button
                          type="button"
                          disabled={busyId === biz.id}
                          onClick={() => {
                            setRejectingId(rejectingId === biz.id ? null : biz.id);
                            setSuspendingId(null);
                            setRejectionReason('');
                          }}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs font-semibold text-rose-700 transition hover:bg-rose-100 disabled:opacity-60"
                        >
                          <XCircle className="h-4 w-4" />
                          Reject
                        </button>
                      </>
                    )}

                    {biz.approvalStatus === 'APPROVED' && !biz.isSuspended && (
                      <button
                        type="button"
                        disabled={busyId === biz.id}
                        onClick={() => {
                          setSuspendingId(suspendingId === biz.id ? null : biz.id);
                          setSuspensionReason('');
                        }}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-amber-200 bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-800 hover:bg-amber-100"
                      >
                        <Ban className="h-3.5 w-3.5" />
                        Suspend
                      </button>
                    )}

                    {biz.isSuspended && (
                      <button
                        type="button"
                        disabled={busyId === biz.id}
                        onClick={() => setConfirmReactivateBiz(biz)}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-700 hover:bg-emerald-100"
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                        Reactivate
                      </button>
                    )}
                  </div>
                </div>

                <p className="mt-3 text-sm text-slate-600">{biz.description}</p>

                <div className="mt-4 flex flex-wrap gap-x-6 gap-y-2 text-xs text-slate-500">
                  <span className="inline-flex items-center gap-1.5">
                    <Mail className="h-3.5 w-3.5" />
                    {biz.email} &middot; {biz.phone}
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <MapPin className="h-3.5 w-3.5" />
                    {biz.address}, {biz.city}, {biz.state}, {biz.country} {biz.postalCode}
                  </span>
                  {biz.owner && (
                    <span>
                      Owner: <strong className="text-slate-700">{biz.owner.name}</strong> ({biz.owner.email})
                    </span>
                  )}
                </div>

                {biz.approvalStatus === 'REJECTED' && biz.rejectionReason && (
                  <div className="mt-4 rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-700">
                    <strong>Rejection reason:</strong> {biz.rejectionReason}
                  </div>
                )}

                {biz.isSuspended && biz.suspensionReason && (
                  <div className="mt-4 rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-800">
                    <strong>Suspension reason:</strong> {biz.suspensionReason}
                  </div>
                )}

                {rejectingId === biz.id && (
                  <form
                    onSubmit={(e) => handleRejectSubmit(e, biz.id)}
                    className="mt-4 rounded-xl border border-rose-200 bg-rose-50/50 p-4"
                  >
                    <label className="block text-xs font-semibold text-slate-700">
                      Rejection reason (required)
                    </label>
                    <textarea
                      rows={2}
                      value={rejectionReason}
                      onChange={(e) => setRejectionReason(e.target.value)}
                      className="mt-1.5 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                    />
                    <div className="mt-3 flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setRejectingId(null)}
                        className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium"
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        disabled={busyId === biz.id}
                        className="rounded-lg bg-rose-600 px-3.5 py-1.5 text-xs font-semibold text-white"
                      >
                        Confirm Rejection
                      </button>
                    </div>
                  </form>
                )}

                {suspendingId === biz.id && (
                  <form
                    onSubmit={(e) => handleSuspendSubmit(e, biz.id)}
                    className="mt-4 rounded-xl border border-amber-200 bg-amber-50/50 p-4"
                  >
                    <label className="block text-xs font-semibold text-slate-700">
                      Suspension reason (required)
                    </label>
                    <textarea
                      rows={2}
                      value={suspensionReason}
                      onChange={(e) => setSuspensionReason(e.target.value)}
                      className="mt-1.5 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                    />
                    <div className="mt-3 flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setSuspendingId(null)}
                        className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium"
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        disabled={busyId === biz.id}
                        className="rounded-lg bg-amber-600 px-3.5 py-1.5 text-xs font-semibold text-white"
                      >
                        Confirm Suspension
                      </button>
                    </div>
                  </form>
                )}
              </div>
            ))}
          </div>
        )}

        {recentActivity.length > 0 && (
          <section className="mt-10 rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
            <h2 className="mb-4 text-base font-semibold text-slate-900">
              Recent Platform Activity
            </h2>
            <div className="divide-y divide-slate-100">
              {recentActivity.map((log) => (
                <div
                  key={log._id}
                  className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-xs"
                >
                  <div>
                    <span className="rounded bg-indigo-50 px-2 py-0.5 font-mono font-semibold text-indigo-700">
                      {log.action}
                    </span>
                    <span className="ml-2 text-slate-600">
                      {log.business?.businessName || log.entityType} &middot;{' '}
                      {log.actor?.name || 'System'}
                    </span>
                  </div>
                  <span className="text-slate-400">
                    {new Date(log.createdAt).toUTCString()}
                  </span>
                </div>
              ))}
            </div>
          </section>
        )}
      </main>

      <ConfirmDialog
        open={Boolean(confirmReactivateBiz)}
        title="Reactivate Business"
        message={`Are you sure you want to reactivate "${confirmReactivateBiz?.businessName || ''}"?`}
        confirmLabel="Reactivate"
        tone="primary"
        busy={Boolean(busyId)}
        onCancel={() => setConfirmReactivateBiz(null)}
        onConfirm={() => handleReactivate(confirmReactivateBiz.id)}
      />
    </div>
  );
}

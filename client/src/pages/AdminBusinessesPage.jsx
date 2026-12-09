import { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Loader2,
  Mail,
  MapPin,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import api from '../api/axios';
import AppHeader from '../components/AppHeader';
import ApprovalStatusBadge from '../components/ApprovalStatusBadge';

const STATUS_FILTERS = ['PENDING', 'APPROVED', 'REJECTED', 'ALL'];

export default function AdminBusinessesPage() {
  const [statusFilter, setStatusFilter] = useState('PENDING');
  const [businesses, setBusinesses] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [actionError, setActionError] = useState('');
  const [actionSuccess, setActionSuccess] = useState('');
  const [busyId, setBusyId] = useState(null);
  const [rejectingId, setRejectingId] = useState(null);
  const [rejectionReason, setRejectionReason] = useState('');

  const fetchBusinesses = useCallback(async (filter) => {
    const query = filter === 'ALL' ? '' : `?status=${filter}`;
    const { data } = await api.get(`/admin/businesses${query}`, {
      withCredentials: true,
    });
    return data.businesses || [];
  }, []);

  const loadBusinesses = useCallback(
    async (filter) => {
      setLoading(true);
      setError('');
      try {
        const list = await fetchBusinesses(filter);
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

    fetchBusinesses(statusFilter)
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
        if (!ignore) {
          setLoading(false);
        }
      });

    return () => {
      ignore = true;
    };
  }, [statusFilter, fetchBusinesses]);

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
      await loadBusinesses(statusFilter);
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
      await loadBusinesses(statusFilter);
    } catch (err) {
      setActionError(err.response?.data?.message || 'Failed to reject business.');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <AppHeader />

      <main className="mx-auto max-w-6xl px-6 py-10">
        <div className="mb-8 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-2xl font-bold tracking-tight text-slate-900">
                Business Approvals
              </h1>
              <p className="text-sm text-slate-600">
                Review and moderate multi-tenant business onboarding applications.
              </p>
            </div>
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
                    </div>
                    <p className="mt-1 text-xs font-medium uppercase tracking-wider text-indigo-600">
                      {biz.category.replace('_', ' ')}
                    </p>
                  </div>

                  {biz.approvalStatus === 'PENDING' && (
                    <div className="flex items-center gap-2">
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
                          setRejectionReason('');
                          setActionError('');
                        }}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs font-semibold text-rose-700 transition hover:bg-rose-100 disabled:opacity-60"
                      >
                        <XCircle className="h-4 w-4" />
                        Reject
                      </button>
                    </div>
                  )}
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

                {rejectingId === biz.id && (
                  <form
                    onSubmit={(e) => handleRejectSubmit(e, biz.id)}
                    className="mt-4 rounded-xl border border-rose-200 bg-rose-50/50 p-4"
                  >
                    <label
                      htmlFor={`reason-${biz.id}`}
                      className="block text-xs font-semibold text-slate-700"
                    >
                      Rejection reason (required)
                    </label>
                    <textarea
                      id={`reason-${biz.id}`}
                      rows={2}
                      value={rejectionReason}
                      onChange={(e) => setRejectionReason(e.target.value)}
                      placeholder="Explain why this application cannot be approved..."
                      className="mt-1.5 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-rose-500 focus:outline-none focus:ring-2 focus:ring-rose-200"
                    />
                    <div className="mt-3 flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setRejectingId(null)}
                        className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        disabled={busyId === biz.id}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-rose-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-rose-700 disabled:opacity-60"
                      >
                        {busyId === biz.id && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                        Confirm Rejection
                      </button>
                    </div>
                  </form>
                )}
              </div>
            ))}
          </div>
        )}
      </main>
    </div>
  );
}

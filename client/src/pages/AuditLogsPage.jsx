import { useEffect, useState } from 'react';
import { AlertCircle, ChevronLeft, ChevronRight, FileText, Loader2 } from 'lucide-react';
import api from '../api/axios';
import AppHeader from '../components/AppHeader';

export default function AuditLogsPage() {
  const [logs, setLogs] = useState([]);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [actionFilter, setActionFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let ignore = false;
    const params = new URLSearchParams({ page: String(page), limit: '20' });
    if (actionFilter.trim()) params.set('action', actionFilter.trim());

    api
      .get(`/audit-logs?${params.toString()}`, { withCredentials: true })
      .then(({ data }) => {
        if (!ignore) {
          setLogs(data.logs || []);
          setTotalPages(data.totalPages || 1);
          setError('');
        }
      })
      .catch((err) => {
        if (!ignore) setError(err.response?.data?.message || 'Failed to load audit logs.');
      })
      .finally(() => {
        if (!ignore) setLoading(false);
      });

    return () => {
      ignore = true;
    };
  }, [page, actionFilter]);

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <AppHeader />

      <main className="mx-auto max-w-6xl px-6 py-10">
        <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <FileText className="h-6 w-6 text-indigo-600" />
            <div>
              <h1 className="text-2xl font-bold text-slate-900">Audit Logs</h1>
              <p className="text-sm text-slate-600">
                Operational trail of configuration, staff, queue, appointment, and admin actions.
              </p>
            </div>
          </div>

          <input
            type="text"
            placeholder="Filter by action (e.g. BUSINESS_APPROVED)"
            value={actionFilter}
            onChange={(e) => {
              setLoading(true);
              setPage(1);
              setActionFilter(e.target.value);
            }}
            className="w-72 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs"
          />
        </div>

        {loading ? (
          <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white p-8 text-sm text-slate-600">
            <Loader2 className="h-5 w-5 animate-spin text-indigo-600" />
            Loading audit logs...
          </div>
        ) : error ? (
          <div className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">
            <AlertCircle className="h-5 w-5 shrink-0" />
            <span>{error}</span>
          </div>
        ) : logs.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center text-sm text-slate-500">
            No audit log entries match the current filter.
          </div>
        ) : (
          <div className="space-y-4">
            <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
              <div className="divide-y divide-slate-100">
                {logs.map((log) => (
                  <div
                    key={log._id}
                    className="flex flex-wrap items-center justify-between gap-4 px-6 py-4 text-xs"
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="rounded bg-indigo-50 px-2 py-0.5 font-mono font-semibold text-indigo-700">
                          {log.action}
                        </span>
                        <span className="font-medium text-slate-700">{log.entityType}</span>
                        {log.business?.businessName && (
                          <span className="text-slate-500">&middot; {log.business.businessName}</span>
                        )}
                      </div>
                      <p className="mt-1 text-slate-500">
                        Actor: <strong>{log.actor?.name || 'System'}</strong> ({log.actorRole})
                      </p>
                    </div>
                    <span className="text-slate-400">
                      {new Date(log.createdAt).toUTCString()}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div className="flex items-center justify-between text-xs text-slate-600">
              <span>
                Page {page} of {totalPages}
              </span>
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={page <= 1}
                  onClick={() => {
                    setLoading(true);
                    setPage((p) => p - 1);
                  }}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 py-1.5 font-medium disabled:opacity-40"
                >
                  <ChevronLeft className="h-3.5 w-3.5" />
                  Prev
                </button>
                <button
                  type="button"
                  disabled={page >= totalPages}
                  onClick={() => {
                    setLoading(true);
                    setPage((p) => p + 1);
                  }}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 py-1.5 font-medium disabled:opacity-40"
                >
                  Next
                  <ChevronRight className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}

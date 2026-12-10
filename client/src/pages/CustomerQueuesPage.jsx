import { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  ListOrdered,
  Loader2,
  QrCode,
  Ticket,
  XCircle,
} from 'lucide-react';
import api from '../api/axios';
import AppHeader from '../components/AppHeader';
import ConfirmDialog from '../components/ConfirmDialog';
import TravelEstimateBadge from '../components/TravelEstimateBadge';
import { useAuth } from '../context/authContextValue';
import { getSocket } from '../utils/socket';

export default function CustomerQueuesPage() {
  const { user } = useAuth();
  const userId = user?._id || user?.id || null;
  const [searchParams, setSearchParams] = useSearchParams();
  const businessFilter = searchParams.get('businessId') || '';
  const [travelMode, setTravelMode] = useState('DRIVE');
  const [queues, setQueues] = useState([]);
  const [tickets, setTickets] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [actionMsg, setActionMsg] = useState('');
  const [actionErr, setActionErr] = useState('');
  const [busyQueueId, setBusyQueueId] = useState(null);
  const [busyTicketId, setBusyTicketId] = useState(null);
  const [confirmCancelId, setConfirmCancelId] = useState(null);

  const loadAll = useCallback(async () => {
    const params = new URLSearchParams({ travelMode });
    if (businessFilter) params.set('businessId', businessFilter);
    const [qRes, tRes] = await Promise.all([
      api.get(`/queues/available?${params.toString()}`, { withCredentials: true }),
      api.get(`/queues/my-tickets?travelMode=${travelMode}`, { withCredentials: true }),
    ]);
    return {
      queues: qRes.data.queues || [],
      tickets: tRes.data.tickets || [],
    };
  }, [businessFilter, travelMode]);

  useEffect(() => {
    if (!userId) return;
    let ignore = false;

    loadAll()
      .then((data) => {
        if (!ignore) {
          setQueues(data.queues);
          setTickets(data.tickets);
        }
      })
      .catch((err) => {
        if (!ignore) {
          setError(err.response?.data?.message || 'Failed to load queues.');
        }
      })
      .finally(() => {
        if (!ignore) setLoading(false);
      });

    const socket = getSocket();
    if (!socket.connected) socket.connect();

    const handlePosition = (payload) => {
      setTickets((prev) =>
        prev.map((t) =>
          (t._id || t.id) === payload.ticketId
            ? {
                ...t,
                position: payload.position,
                estimatedWaitMinutes: payload.estimatedWaitMinutes,
              }
            : t
        )
      );
    };

    const handleQueueUpdated = (payload) => {
      setQueues((prev) =>
        prev.map((q) =>
          (q._id || q.id) === payload.queueId
            ? { ...q, waitingCount: payload.waitingCount }
            : q
        )
      );
      loadAll()
        .then((data) => {
          if (!ignore) {
            setTickets(data.tickets);
          }
        })
        .catch(() => {});
    };

    socket.on('ticket:position', handlePosition);
    socket.on('queue:updated', handleQueueUpdated);

    return () => {
      ignore = true;
      socket.off('ticket:position', handlePosition);
      socket.off('queue:updated', handleQueueUpdated);
    };
  }, [loadAll, userId]);

  const handleJoin = async (queueId) => {
    setActionErr('');
    setActionMsg('');
    setBusyQueueId(queueId);
    try {
      const { data } = await api.post(
        `/queues/${queueId}/join`,
        {},
        { withCredentials: true }
      );
      setActionMsg(`Joined queue! Ticket: ${data.ticket.ticketNumber}`);
      const socket = getSocket();
      socket.emit('queue:joinRoom', { queueId });
      const refreshed = await loadAll();
      setQueues(refreshed.queues);
      setTickets(refreshed.tickets);
    } catch (err) {
      setActionErr(err.response?.data?.message || 'Unable to join queue.');
    } finally {
      setBusyQueueId(null);
    }
  };

  const handleCancelTicket = async (ticketId) => {
    setActionErr('');
    setActionMsg('');
    setBusyTicketId(ticketId);
    try {
      await api.patch(`/queues/tickets/${ticketId}/cancel`, {}, { withCredentials: true });
      setActionMsg('Ticket cancelled.');
      const refreshed = await loadAll();
      setQueues(refreshed.queues);
      setTickets(refreshed.tickets);
    } catch (err) {
      setActionErr(err.response?.data?.message || 'Unable to cancel ticket.');
    } finally {
      setBusyTicketId(null);
      setConfirmCancelId(null);
    }
  };

  const activeTickets = tickets.filter((t) =>
    ['WAITING', 'CALLED', 'SERVING'].includes(t.status)
  );
  const pastTickets = tickets.filter(
    (t) => !['WAITING', 'CALLED', 'SERVING'].includes(t.status)
  );

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <AppHeader />

      <main className="mx-auto max-w-6xl px-6 py-10">
        <div className="mb-8">
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Virtual Queues
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Join an active queue and track your live position in real time.
          </p>
        </div>

        {actionMsg && (
          <div className="mb-5 flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>{actionMsg}</span>
          </div>
        )}

        {actionErr && (
          <div className="mb-5 flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{actionErr}</span>
          </div>
        )}

        {loading && (
          <div className="flex items-center gap-2.5 rounded-xl border border-slate-200 bg-white p-8 text-sm text-slate-600">
            <Loader2 className="h-5 w-5 animate-spin text-indigo-600" />
            Loading queues...
          </div>
        )}

        {!loading && error && (
          <div className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">
            <AlertCircle className="h-5 w-5 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {!loading && !error && (
          <div className="space-y-10">
            <section>
              <h2 className="mb-4 flex items-center gap-2 text-lg font-semibold text-slate-900">
                <Ticket className="h-5 w-5 text-indigo-600" />
                My Active Tickets
              </h2>

              {activeTickets.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-500">
                  You have no active queue tickets right now.
                </div>
              ) : (
                <div className="grid gap-4 sm:grid-cols-2">
                  {activeTickets.map((t) => {
                    const tid = t._id || t.id;
                    return (
                      <div
                        key={tid}
                        className="rounded-2xl border border-indigo-200 bg-white p-5 shadow-xs"
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div>
                            <span className="text-xs font-semibold uppercase tracking-wider text-indigo-600">
                              {t.business?.businessName} &middot; {t.branch?.branchName}
                            </span>
                            <h3 className="mt-1 text-xl font-bold text-slate-900">
                              {t.ticketNumber}
                            </h3>
                            <p className="text-xs text-slate-500">{t.queue?.name}</p>
                          </div>
                          <span className="rounded-full bg-indigo-50 px-2.5 py-1 text-xs font-semibold text-indigo-700">
                            {t.status}
                          </span>
                        </div>

                        {t.status === 'WAITING' && (
                          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-3 text-sm">
                            <div className="flex items-center gap-4 text-slate-700">
                              <span>
                                Position: <strong>#{t.position ?? '-'}</strong>
                              </span>
                              <span className="inline-flex items-center gap-1">
                                <Clock className="h-4 w-4 text-slate-400" />
                                ~{t.estimatedWaitMinutes ?? 0} min
                              </span>
                            </div>
                            <div className="flex items-center gap-2">
                              <Link
                                to={`/queues/tickets/${tid}`}
                                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                              >
                                <QrCode className="h-3.5 w-3.5" />
                                QR Pass
                              </Link>
                              <button
                                type="button"
                                disabled={busyTicketId === tid}
                                onClick={() => setConfirmCancelId(tid)}
                                className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-100 disabled:opacity-50"
                              >
                                <XCircle className="h-3.5 w-3.5" />
                                Cancel
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </section>

            <section>
              <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                <h2 className="flex items-center gap-2 text-lg font-semibold text-slate-900">
                  <ListOrdered className="h-5 w-5 text-indigo-600" />
                  Available Queues
                </h2>
                <div className="flex flex-wrap items-center gap-2">
                  <div className="flex items-center gap-1 rounded-lg border border-slate-200 bg-white p-0.5 text-xs">
                    {['DRIVE', 'WALK'].map((mode) => (
                      <button
                        key={mode}
                        type="button"
                        onClick={() => setTravelMode(mode)}
                        className={`rounded-md px-2.5 py-1 font-semibold transition ${
                          travelMode === mode
                            ? 'bg-indigo-600 text-white'
                            : 'text-slate-600 hover:bg-slate-100'
                        }`}
                      >
                        {mode === 'DRIVE' ? 'Driving' : 'Walking'}
                      </button>
                    ))}
                  </div>
                  {businessFilter && (
                    <button
                      type="button"
                      onClick={() => setSearchParams({})}
                      className="text-xs font-semibold text-indigo-600 hover:underline"
                    >
                      Show all businesses
                    </button>
                  )}
                </div>
              </div>

              {queues.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center text-sm text-slate-500">
                  No active queues available right now.
                </div>
              ) : (
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  {queues.map((q) => {
                    const qid = q._id || q.id;
                    const alreadyJoined = activeTickets.some(
                      (t) => (t.queue?._id || t.queue?.id || t.queue) === qid
                    );
                    const isUnavailable = Boolean(q.isPaused || q.isFull);
                    const loadTone =
                      q.loadIndicator === 'HIGH'
                        ? 'bg-rose-50 text-rose-700'
                        : q.loadIndicator === 'MODERATE'
                          ? 'bg-amber-50 text-amber-700'
                          : 'bg-emerald-50 text-emerald-700';

                    return (
                      <div
                        key={qid}
                        className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-xs transition hover:border-indigo-200"
                      >
                        <div>
                          <div className="flex items-start justify-between gap-2">
                            <p className="text-xs font-semibold uppercase tracking-wider text-indigo-600">
                              {q.business?.businessName}
                            </p>
                            {q.isPaused ? (
                              <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-800">
                                Paused
                              </span>
                            ) : q.isFull ? (
                              <span className="rounded-full bg-rose-100 px-2 py-0.5 text-[11px] font-semibold text-rose-800">
                                Full
                              </span>
                            ) : (
                              <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${loadTone}`}>
                                {q.loadIndicator || 'LOW'} Load
                              </span>
                            )}
                          </div>
                          <h3 className="mt-1 text-base font-semibold text-slate-900">
                            {q.name}
                          </h3>
                          <p className="mt-1 text-xs text-slate-500">
                            {q.branch?.branchName} ({q.branch?.city})
                            {q.service?.serviceName ? ` · ${q.service.serviceName}` : ''}
                          </p>
                          <div className="mt-3 flex items-center gap-4 text-xs text-slate-600">
                            <span>
                              Waiting: <strong>{q.waitingCount}</strong>
                            </span>
                            <span>
                              Est. wait: <strong>{q.estimatedWaitMinutes} min</strong>
                            </span>
                          </div>
                          <TravelEstimateBadge
                            travelEstimate={q.travelEstimate}
                            queueWaitMinutes={q.estimatedWaitMinutes}
                            compact
                          />
                        </div>

                        <button
                          type="button"
                          disabled={busyQueueId === qid || isUnavailable || alreadyJoined}
                          onClick={() => handleJoin(qid)}
                          className={`mt-5 flex w-full items-center justify-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold transition disabled:cursor-not-allowed ${
                            isUnavailable || alreadyJoined
                              ? 'border border-slate-200 bg-slate-100 text-slate-500'
                              : 'bg-indigo-600 text-white hover:bg-indigo-700 disabled:opacity-60'
                          }`}
                        >
                          {busyQueueId === qid && <Loader2 className="h-4 w-4 animate-spin" />}
                          {q.isPaused
                            ? 'Queue Paused'
                            : q.isFull
                              ? 'Queue Full'
                              : alreadyJoined
                                ? 'Already in Queue'
                                : 'Join Queue'}
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>

            <section>
              <h2 className="mb-4 text-lg font-semibold text-slate-900">Queue History</h2>
              {pastTickets.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-500">
                  No past queue tickets yet.
                </div>
              ) : (
                <div className="space-y-3">
                  {pastTickets.slice(0, 15).map((t) => (
                    <div
                      key={t._id || t.id}
                      className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-200 bg-white px-5 py-3.5 text-xs"
                    >
                      <div>
                        <p className="font-semibold text-slate-900">
                          {t.ticketNumber} &middot; {t.business?.businessName} ({t.branch?.branchName})
                        </p>
                        <p className="text-slate-500">
                          {t.queue?.name} &middot; {new Date(t.joinedAt).toUTCString()}
                        </p>
                      </div>
                      <span className="rounded-full bg-slate-100 px-2.5 py-0.5 font-semibold text-slate-700">
                        {t.status}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>
        )}
      </main>

      <ConfirmDialog
        open={Boolean(confirmCancelId)}
        title="Cancel Queue Ticket"
        message="Are you sure you want to leave this queue and cancel your ticket?"
        confirmLabel="Cancel Ticket"
        busy={Boolean(busyTicketId)}
        onCancel={() => setConfirmCancelId(null)}
        onConfirm={() => handleCancelTicket(confirmCancelId)}
      />
    </div>
  );
}

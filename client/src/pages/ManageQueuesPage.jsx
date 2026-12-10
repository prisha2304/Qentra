import { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowRightLeft,
  CheckCircle2,
  ListOrdered,
  Loader2,
  Megaphone,
  PauseCircle,
  PlayCircle,
  PlusCircle,
  UserPlus,
} from 'lucide-react';
import api from '../api/axios';
import AppHeader from '../components/AppHeader';
import { useAuth } from '../context/authContextValue';
import { getSocket } from '../utils/socket';

export default function ManageQueuesPage() {
  const { user } = useAuth();
  const [queues, setQueues] = useState([]);
  const [selectedQueueId, setSelectedQueueId] = useState('');
  const [tickets, setTickets] = useState([]);
  const [businesses, setBusinesses] = useState([]);
  const [branches, setBranches] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [actionMsg, setActionMsg] = useState('');
  const [actionErr, setActionErr] = useState('');

  const [showCreate, setShowCreate] = useState(false);
  const [createForm, setCreateForm] = useState({
    businessId: '',
    branchId: '',
    name: '',
    ticketPrefix: 'Q',
    averageServiceMinutes: '15',
  });
  const [walkInName, setWalkInName] = useState('');
  const [walkInPriority, setWalkInPriority] = useState(0);
  const [transferringId, setTransferringId] = useState(null);
  const [transferTargetId, setTransferTargetId] = useState('');
  const [busy, setBusy] = useState(false);

  const fetchTickets = useCallback(async (queueId) => {
    if (!queueId) return [];
    const { data } = await api.get(`/queues/${queueId}/tickets`, {
      withCredentials: true,
    });
    return data.tickets || [];
  }, []);

  const loadTickets = useCallback(
    async (queueId) => {
      const list = await fetchTickets(queueId);
      setTickets(list);
    },
    [fetchTickets]
  );

  const loadInitial = useCallback(async () => {
    const qRes = await api.get('/queues/manage', { withCredentials: true });
    const list = qRes.data.queues || [];

    let bizList = [];
    let branchList = [];
    let defaultBizId = '';
    let defaultBranchId = '';

    if (user?.role === 'BUSINESS_OWNER') {
      const bRes = await api.get('/businesses/my-businesses', {
        withCredentials: true,
      });
      bizList = (bRes.data.businesses || []).filter(
        (b) => b.approvalStatus === 'APPROVED'
      );
      defaultBizId = bizList[0]?.id || '';
    } else if (user?.role === 'BUSINESS_STAFF') {
      const sRes = await api.get('/staff/my-assignments', {
        withCredentials: true,
      });
      const assignments = sRes.data.assignments || [];
      if (assignments.length > 0) {
        const first = assignments[0];
        bizList = [
          {
            id: first.business._id || first.business.id,
            businessName: first.business.businessName,
          },
        ];
        branchList = first.assignedBranches || [];
        defaultBizId = first.business._id || first.business.id;
        defaultBranchId = branchList[0]?._id || '';
      }
    }

    return {
      queues: list,
      businesses: bizList,
      branches: branchList,
      defaultBizId,
      defaultBranchId,
      defaultQueueId: list[0]?._id || list[0]?.id || '',
    };
  }, [user?.role]);

  useEffect(() => {
    let ignore = false;
    loadInitial()
      .then((res) => {
        if (!ignore) {
          setQueues(res.queues);
          setBusinesses(res.businesses);
          if (res.branches.length > 0) setBranches(res.branches);
          setCreateForm((prev) => ({
            ...prev,
            businessId: prev.businessId || res.defaultBizId,
            branchId: prev.branchId || res.defaultBranchId,
          }));
          if (res.defaultQueueId) {
            setSelectedQueueId((prev) => prev || res.defaultQueueId);
          }
        }
      })
      .catch((err) => {
        if (!ignore) setError(err.response?.data?.message || 'Failed to load queues.');
      })
      .finally(() => {
        if (!ignore) setLoading(false);
      });
    return () => {
      ignore = true;
    };
  }, [loadInitial]);

  useEffect(() => {
    if (user?.role !== 'BUSINESS_OWNER' || !createForm.businessId) return;
    api
      .get(`/businesses/${createForm.businessId}/branches`, {
        withCredentials: true,
      })
      .then(({ data }) => {
        const active = (data.branches || []).filter((b) => b.isActive);
        setBranches(active);
        setCreateForm((prev) => ({
          ...prev,
          branchId: active[0]?.id || '',
        }));
      })
      .catch(() => {});
  }, [createForm.businessId, user?.role]);

  useEffect(() => {
    if (!selectedQueueId) return;
    let ignore = false;
    fetchTickets(selectedQueueId)
      .then((list) => {
        if (!ignore) setTickets(list);
      })
      .catch(() => {});

    const socket = getSocket();
    if (!socket.connected) socket.connect();
    socket.emit('queue:joinRoom', { queueId: selectedQueueId });

    const handleUpdated = (payload) => {
      if (payload.queueId === selectedQueueId) {
        fetchTickets(selectedQueueId)
          .then((list) => {
            if (!ignore) setTickets(list);
          })
          .catch(() => {});
      }
    };
    socket.on('queue:updated', handleUpdated);

    return () => {
      ignore = true;
      socket.emit('queue:leaveRoom', { queueId: selectedQueueId });
      socket.off('queue:updated', handleUpdated);
    };
  }, [selectedQueueId, fetchTickets]);

  const handleCreateQueue = async (e) => {
    e.preventDefault();
    setActionErr('');
    setActionMsg('');
    setBusy(true);
    try {
      const { data } = await api.post(
        '/queues',
        {
          ...createForm,
          averageServiceMinutes: Number(createForm.averageServiceMinutes),
        },
        { withCredentials: true }
      );
      setActionMsg(`Created queue "${data.queue.name}".`);
      setShowCreate(false);
      setCreateForm((prev) => ({ ...prev, name: '' }));
      await loadInitial();
      setSelectedQueueId(data.queue._id || data.queue.id);
    } catch (err) {
      setActionErr(err.response?.data?.message || 'Failed to create queue.');
    } finally {
      setBusy(false);
    }
  };

  const handleCallNext = async () => {
    if (!selectedQueueId) return;
    setActionErr('');
    setActionMsg('');
    setBusy(true);
    try {
      const { data } = await api.post(
        `/queues/${selectedQueueId}/call-next`,
        {},
        { withCredentials: true }
      );
      setActionMsg(data.message);
      await loadTickets(selectedQueueId);
    } catch (err) {
      setActionErr(err.response?.data?.message || 'No waiting tickets.');
    } finally {
      setBusy(false);
    }
  };

  const handleWalkIn = async (e) => {
    e.preventDefault();
    if (!selectedQueueId) return;
    setActionErr('');
    setActionMsg('');
    setBusy(true);
    try {
      const { data } = await api.post(
        `/queues/${selectedQueueId}/walk-in`,
        {
          walkInName: walkInName.trim() || 'Walk-in Guest',
          priority: Number(walkInPriority),
        },
        { withCredentials: true }
      );
      setActionMsg(`Issued walk-in ticket ${data.ticket.ticketNumber}.`);
      setWalkInName('');
      setWalkInPriority(0);
      await loadTickets(selectedQueueId);
    } catch (err) {
      setActionErr(err.response?.data?.message || 'Failed to add walk-in.');
    } finally {
      setBusy(false);
    }
  };

  const selectedQueue = queues.find((q) => (q._id || q.id) === selectedQueueId);
  const selectedBusinessId =
    selectedQueue?.business?._id || selectedQueue?.business?.id || selectedQueue?.business || '';
  const eligibleTransferTargets = queues.filter((q) => {
    const qid = q._id || q.id;
    const qBizId = q.business?._id || q.business?.id || q.business || '';
    const isFull = q.maxActiveTickets > 0 && (q.waitingCount || 0) >= q.maxActiveTickets;
    return (
      qid !== selectedQueueId &&
      qBizId === selectedBusinessId &&
      q.isActive !== false &&
      !q.isPaused &&
      !isFull
    );
  });

  const handleTogglePause = async () => {
    if (!selectedQueue) return;
    setActionErr('');
    setActionMsg('');
    setBusy(true);
    try {
      const { data } = await api.patch(
        `/queues/${selectedQueueId}/settings`,
        { isPaused: !selectedQueue.isPaused },
        { withCredentials: true }
      );
      setActionMsg(data.queue.isPaused ? 'Queue paused.' : 'Queue resumed.');
      await loadInitial();
    } catch (err) {
      setActionErr(err.response?.data?.message || 'Failed to update queue.');
    } finally {
      setBusy(false);
    }
  };

  const handleUpdateQueueIntelligence = async (patch) => {
    if (!selectedQueue) return;
    setActionErr('');
    setActionMsg('');
    setBusy(true);
    try {
      await api.patch(`/queues/${selectedQueueId}/settings`, patch, {
        withCredentials: true,
      });
      setActionMsg('Queue settings updated.');
      await loadInitial();
    } catch (err) {
      setActionErr(err.response?.data?.message || 'Failed to update queue settings.');
    } finally {
      setBusy(false);
    }
  };

  const handleTransferTicket = async (ticketId) => {
    if (!transferTargetId) return;
    setActionErr('');
    setActionMsg('');
    setBusy(true);
    try {
      const { data } = await api.post(
        `/queues/${selectedQueueId}/tickets/${ticketId}/transfer`,
        { targetQueueId: transferTargetId },
        { withCredentials: true }
      );
      setActionMsg(data.message);
      setTransferringId(null);
      setTransferTargetId('');
      await Promise.all([loadQueues(), loadTickets(selectedQueueId)]);
    } catch (err) {
      setActionErr(err.response?.data?.message || 'Failed to transfer ticket.');
    } finally {
      setBusy(false);
    }
  };

  const handleTicketStatus = async (ticketId, status) => {
    setActionErr('');
    setActionMsg('');
    setBusy(true);
    try {
      await api.patch(
        `/queues/${selectedQueueId}/tickets/${ticketId}/status`,
        { status },
        { withCredentials: true }
      );
      setActionMsg(`Ticket marked as ${status}.`);
      await loadTickets(selectedQueueId);
    } catch (err) {
      setActionErr(err.response?.data?.message || 'Failed to update ticket.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <AppHeader />

      <main className="mx-auto max-w-6xl px-6 py-10">
        <div className="mb-8 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">
              Queue Operations
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              Create queues, issue walk-in tickets, and call customers in real time.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowCreate((prev) => !prev)}
            className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700"
          >
            <PlusCircle className="h-4 w-4" />
            New Queue
          </button>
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

        {showCreate && (
          <form
            onSubmit={handleCreateQueue}
            className="mb-8 rounded-2xl border border-slate-200 bg-white p-6 shadow-xs"
          >
            <h2 className="text-lg font-semibold text-slate-900">Create Queue</h2>
            <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
              <div>
                <label className="block text-xs font-medium text-slate-700">Business</label>
                <select
                  value={createForm.businessId}
                  onChange={(e) =>
                    setCreateForm((prev) => ({ ...prev, businessId: e.target.value }))
                  }
                  className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                >
                  {businesses.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.businessName}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700">Branch</label>
                <select
                  value={createForm.branchId}
                  onChange={(e) =>
                    setCreateForm((prev) => ({ ...prev, branchId: e.target.value }))
                  }
                  className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                >
                  {branches.map((b) => (
                    <option key={b.id || b._id} value={b.id || b._id}>
                      {b.branchName}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700">Queue name</label>
                <input
                  type="text"
                  required
                  value={createForm.name}
                  onChange={(e) =>
                    setCreateForm((prev) => ({ ...prev, name: e.target.value }))
                  }
                  placeholder="Reception Desk"
                  className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700">Prefix</label>
                <input
                  type="text"
                  maxLength={5}
                  value={createForm.ticketPrefix}
                  onChange={(e) =>
                    setCreateForm((prev) => ({ ...prev, ticketPrefix: e.target.value }))
                  }
                  className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700">Avg min/ticket</label>
                <input
                  type="number"
                  min="1"
                  max="240"
                  value={createForm.averageServiceMinutes}
                  onChange={(e) =>
                    setCreateForm((prev) => ({
                      ...prev,
                      averageServiceMinutes: e.target.value,
                    }))
                  }
                  className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
            </div>
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowCreate(false)}
                className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busy}
                className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700"
              >
                Create Queue
              </button>
            </div>
          </form>
        )}

        {loading ? (
          <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white p-8 text-sm text-slate-600">
            <Loader2 className="h-5 w-5 animate-spin text-indigo-600" />
            Loading queues...
          </div>
        ) : error ? (
          <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">
            {error}
          </div>
        ) : queues.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-12 text-center">
            <ListOrdered className="mx-auto h-10 w-10 text-indigo-500" />
            <h2 className="mt-3 text-base font-semibold text-slate-900">No queues yet</h2>
            <p className="mt-1 text-sm text-slate-600">
              Create your first queue for an approved business branch.
            </p>
          </div>
        ) : (
          <div className="space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
              <div className="flex flex-wrap items-center gap-3">
                <label className="text-sm font-medium text-slate-700">Active Queue:</label>
                <select
                  value={selectedQueueId}
                  onChange={(e) => setSelectedQueueId(e.target.value)}
                  className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium"
                >
                  {queues.map((q) => {
                    const qid = q._id || q.id;
                    return (
                      <option key={qid} value={qid}>
                        {q.name} — {q.branch?.branchName} ({q.waitingCount} waiting · {q.loadIndicator || 'LOW'})
                      </option>
                    );
                  })}
                </select>
                {selectedQueue && (
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span
                      className={`rounded-full px-2.5 py-0.5 font-semibold ${
                        selectedQueue.loadIndicator === 'HIGH'
                          ? 'bg-rose-50 text-rose-700'
                          : selectedQueue.loadIndicator === 'MODERATE'
                            ? 'bg-amber-50 text-amber-800'
                            : 'bg-emerald-50 text-emerald-700'
                      }`}
                    >
                      Load: {selectedQueue.loadIndicator || 'LOW'}
                    </span>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={handleTogglePause}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      {selectedQueue.isPaused ? (
                        <>
                          <PlayCircle className="h-3.5 w-3.5 text-emerald-600" />
                          Resume
                        </>
                      ) : (
                        <>
                          <PauseCircle className="h-3.5 w-3.5 text-amber-600" />
                          Pause
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() =>
                        handleUpdateQueueIntelligence({
                          priorityEnabled: !selectedQueue.priorityEnabled,
                        })
                      }
                      className={`rounded-lg border px-2.5 py-1 font-semibold ${
                        selectedQueue.priorityEnabled
                          ? 'border-indigo-200 bg-indigo-50 text-indigo-700'
                          : 'border-slate-200 text-slate-600'
                      }`}
                    >
                      Priority: {selectedQueue.priorityEnabled ? 'ON' : 'OFF'}
                    </button>
                  </div>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <form onSubmit={handleWalkIn} className="flex flex-wrap items-center gap-2">
                  <input
                    type="text"
                    value={walkInName}
                    onChange={(e) => setWalkInName(e.target.value)}
                    placeholder="Walk-in guest name"
                    className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                  {selectedQueue?.priorityEnabled && (
                    <select
                      value={walkInPriority}
                      onChange={(e) => setWalkInPriority(e.target.value)}
                      className="rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs font-medium"
                    >
                      <option value={0}>Normal</option>
                      <option value={1}>Priority</option>
                    </select>
                  )}
                  <button
                    type="submit"
                    disabled={busy}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    <UserPlus className="h-4 w-4" />
                    Walk-in
                  </button>
                </form>

                <button
                  type="button"
                  disabled={busy}
                  onClick={handleCallNext}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-60"
                >
                  <Megaphone className="h-4 w-4" />
                  Call Next
                </button>
              </div>
            </div>

            <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
              {tickets.length === 0 ? (
                <p className="p-8 text-center text-sm text-slate-500">
                  No tickets in this queue yet.
                </p>
              ) : (
                <div className="divide-y divide-slate-100">
                  {tickets.map((t) => {
                    const tid = t._id || t.id;
                    const isTerminal = ['COMPLETED', 'CANCELLED', 'NO_SHOW'].includes(t.status);
                    return (
                      <div
                        key={tid}
                        className="flex flex-wrap items-center justify-between gap-4 px-6 py-4"
                      >
                        <div>
                          <div className="flex items-center gap-3">
                            <span className="text-base font-bold text-slate-900">
                              {t.ticketNumber}
                            </span>
                            <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-700">
                              {t.status}
                            </span>
                            {t.position && (
                              <span className="text-xs text-indigo-600">
                                Position #{t.position} (~{t.estimatedWaitMinutes}m)
                              </span>
                            )}
                          </div>
                          <p className="mt-1 text-xs text-slate-500">
                            {t.customer?.name || t.walkInName || 'Guest'}
                            {t.customer?.email ? ` (${t.customer.email})` : ''}
                          </p>
                        </div>

                        {!isTerminal && (
                          <div className="flex flex-wrap gap-2">
                            {t.status === 'CALLED' && (
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => handleTicketStatus(tid, 'SERVING')}
                                className="rounded-lg bg-indigo-50 px-3 py-1.5 text-xs font-semibold text-indigo-700 hover:bg-indigo-100"
                              >
                                Start Serving
                              </button>
                            )}
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => handleTicketStatus(tid, 'COMPLETED')}
                              className="rounded-lg bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-700 hover:bg-emerald-100"
                            >
                              Complete
                            </button>
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => handleTicketStatus(tid, 'NO_SHOW')}
                              className="rounded-lg bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-800 hover:bg-amber-100"
                            >
                              No-Show
                            </button>
                            {['WAITING', 'CALLED'].includes(t.status) &&
                              eligibleTransferTargets.length > 0 && (
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() => {
                                    if (transferringId === tid) {
                                      setTransferringId(null);
                                      setTransferTargetId('');
                                    } else {
                                      setTransferringId(tid);
                                      const firstTarget = eligibleTransferTargets[0];
                                      setTransferTargetId(
                                        firstTarget?._id || firstTarget?.id || ''
                                      );
                                    }
                                  }}
                                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                                >
                                  <ArrowRightLeft className="h-3.5 w-3.5" />
                                  Transfer
                                </button>
                              )}
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => handleTicketStatus(tid, 'CANCELLED')}
                              className="rounded-lg bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-100"
                            >
                              Cancel
                            </button>
                          </div>
                        )}
                        {!isTerminal &&
                          ['WAITING', 'CALLED'].includes(t.status) &&
                          transferringId === tid &&
                          eligibleTransferTargets.length > 0 && (
                            <div className="mt-2 flex w-full flex-wrap items-center gap-2 border-t border-slate-100 pt-2">
                              <select
                                value={transferTargetId}
                                onChange={(e) => setTransferTargetId(e.target.value)}
                                aria-label="Destination queue"
                                className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs"
                              >
                                {eligibleTransferTargets.map((q) => (
                                  <option key={q._id || q.id} value={q._id || q.id}>
                                    {q.name} ({q.branch?.branchName})
                                  </option>
                                ))}
                              </select>
                              <button
                                type="button"
                                disabled={busy || !transferTargetId}
                                onClick={() => handleTransferTicket(tid)}
                                className="rounded-lg bg-indigo-600 px-3 py-1 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
                              >
                                {busy ? 'Transferring...' : 'Confirm Transfer'}
                              </button>
                            </div>
                          )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}
      </main>
    </div>
  );
}

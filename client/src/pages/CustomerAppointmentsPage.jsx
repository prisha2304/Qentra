import { useCallback, useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import {
  AlertCircle,
  Calendar,
  CheckCircle2,
  Clock,
  Download,
  Loader2,
  PlusCircle,
  RefreshCw,
  Star,
  XCircle,
} from 'lucide-react';
import api from '../api/axios';
import AppHeader from '../components/AppHeader';

const API_BASE = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';

export default function CustomerAppointmentsPage() {
  const location = useLocation();
  const [upcoming, setUpcoming] = useState([]);
  const [past, setPast] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [msg, setMsg] = useState(
    location.state?.booked
      ? 'Appointment request submitted. Waiting for business confirmation.'
      : ''
  );
  const [isPendingNotice] = useState(Boolean(location.state?.booked));
  const [busyId, setBusyId] = useState(null);

  const [rescheduleId, setRescheduleId] = useState(null);
  const [rescheduleDate, setRescheduleDate] = useState('');
  const [rescheduleSlots, setRescheduleSlots] = useState([]);
  const [rescheduleSlot, setRescheduleSlot] = useState('');
  const [reviewApptId, setReviewApptId] = useState(null);
  const [reviewRating, setReviewRating] = useState(5);
  const [reviewComment, setReviewComment] = useState('');

  const fetchAppointments = useCallback(async () => {
    const { data } = await api.get('/appointments/my-appointments', {
      withCredentials: true,
    });
    return {
      upcoming: data.upcoming || [],
      past: data.past || [],
    };
  }, []);

  const loadAppointments = useCallback(async () => {
    const res = await fetchAppointments();
    setUpcoming(res.upcoming);
    setPast(res.past);
  }, [fetchAppointments]);

  useEffect(() => {
    let ignore = false;
    fetchAppointments()
      .then((res) => {
        if (!ignore) {
          setUpcoming(res.upcoming);
          setPast(res.past);
        }
      })
      .catch((err) => {
        if (!ignore) setError(err.response?.data?.message || 'Failed to load appointments.');
      })
      .finally(() => {
        if (!ignore) setLoading(false);
      });
    return () => {
      ignore = true;
    };
  }, [fetchAppointments]);

  const handleCancel = async (id) => {
    setError('');
    setMsg('');
    setBusyId(id);
    try {
      await api.patch(`/appointments/${id}/cancel`, {}, { withCredentials: true });
      setMsg('Appointment cancelled.');
      await loadAppointments();
    } catch (err) {
      setError(err.response?.data?.message || 'Unable to cancel appointment.');
    } finally {
      setBusyId(null);
    }
  };

  const openReschedule = (appt) => {
    const aid = appt._id || appt.id;
    const defaultDate = new Date(Date.now() + 24 * 60 * 60 * 1000)
      .toISOString()
      .slice(0, 10);
    setRescheduleId(aid);
    setRescheduleDate(defaultDate);
    setRescheduleSlot('');
    loadSlotsForReschedule(appt.branch._id, appt.service._id, defaultDate);
  };

  const loadSlotsForReschedule = async (branchId, serviceId, dateStr) => {
    try {
      const { data } = await api.get(
        `/appointments/slots?branchId=${branchId}&serviceId=${serviceId}&date=${dateStr}`,
        { withCredentials: true }
      );
      setRescheduleSlots(data.slots || []);
    } catch {
      setRescheduleSlots([]);
    }
  };

  const submitReschedule = async (apptId) => {
    if (!rescheduleSlot) return;
    setError('');
    setMsg('');
    setBusyId(apptId);
    try {
      await api.patch(
        `/appointments/${apptId}/reschedule`,
        { startTime: rescheduleSlot },
        { withCredentials: true }
      );
      setMsg('Appointment rescheduled.');
      setRescheduleId(null);
      await loadAppointments();
    } catch (err) {
      setError(err.response?.data?.message || 'Unable to reschedule appointment.');
    } finally {
      setBusyId(null);
    }
  };

  const handleSubmitReview = async (e, appointmentId) => {
    e.preventDefault();
    setError('');
    setMsg('');
    setBusyId(appointmentId);
    try {
      await api.post(
        '/reviews',
        {
          appointmentId,
          rating: Number(reviewRating),
          comment: reviewComment.trim(),
        },
        { withCredentials: true }
      );
      setMsg('Thank you! Your review has been submitted.');
      setReviewApptId(null);
      setReviewComment('');
    } catch (err) {
      setError(err.response?.data?.message || 'Unable to submit review.');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <AppHeader />

      <main className="mx-auto max-w-5xl px-6 py-10">
        <div className="mb-8 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">
              My Appointments
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              Manage upcoming bookings and review appointment history.
            </p>
          </div>
          <Link
            to="/appointments/book"
            className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700"
          >
            <PlusCircle className="h-4 w-4" />
            Book Appointment
          </Link>
        </div>

        {msg && (
          <div
            className={`mb-5 flex items-center gap-2 rounded-xl border px-4 py-3 text-sm ${
              isPendingNotice
                ? 'border-amber-200 bg-amber-50 text-amber-800'
                : 'border-emerald-200 bg-emerald-50 text-emerald-800'
            }`}
          >
            {isPendingNotice ? (
              <Clock className="h-4 w-4 shrink-0" />
            ) : (
              <CheckCircle2 className="h-4 w-4 shrink-0" />
            )}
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
        ) : (
          <div className="space-y-10">
            <section>
              <h2 className="mb-4 flex items-center gap-2 text-lg font-semibold text-slate-900">
                <Calendar className="h-5 w-5 text-indigo-600" />
                Upcoming Appointments
              </h2>

              {upcoming.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-500">
                  No upcoming appointments.
                </div>
              ) : (
                <div className="space-y-4">
                  {upcoming.map((appt) => {
                    const aid = appt._id || appt.id;
                    return (
                      <div
                        key={aid}
                        className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs"
                      >
                        <div className="flex flex-wrap items-start justify-between gap-4">
                          <div>
                            <p className="text-xs font-semibold uppercase tracking-wider text-indigo-600">
                              {appt.business?.businessName} &middot; {appt.branch?.branchName}
                            </p>
                            <h3 className="mt-1 text-lg font-semibold text-slate-900">
                              {appt.service?.serviceName}
                            </h3>
                            <p className="mt-1 flex items-center gap-1.5 text-sm text-slate-600">
                              <Clock className="h-4 w-4 text-slate-400" />
                              {new Date(appt.startTime).toUTCString()} ({appt.service?.durationMinutes} min)
                            </p>
                          </div>

                          <div className="flex flex-wrap items-center gap-2">
                            <span
                              className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                                appt.status === 'CONFIRMED'
                                  ? 'bg-emerald-50 text-emerald-700'
                                  : appt.status === 'PENDING'
                                    ? 'bg-amber-50 text-amber-700'
                                    : 'bg-slate-100 text-slate-700'
                              }`}
                            >
                              {appt.status === 'PENDING' ? 'Pending Confirmation' : appt.status}
                            </span>
                            <a
                              href={`${API_BASE}/appointments/${aid}/confirmation`}
                              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                            >
                              <Download className="h-3.5 w-3.5" />
                              .ics
                            </a>
                            <button
                              type="button"
                              onClick={() => openReschedule(appt)}
                              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                            >
                              <RefreshCw className="h-3.5 w-3.5" />
                              Reschedule
                            </button>
                            <button
                              type="button"
                              disabled={busyId === aid}
                              onClick={() => handleCancel(aid)}
                              className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-100"
                            >
                              <XCircle className="h-3.5 w-3.5" />
                              Cancel
                            </button>
                          </div>
                        </div>

                        {rescheduleId === aid && (
                          <div className="mt-4 rounded-xl border border-indigo-200 bg-indigo-50/40 p-4">
                            <div className="flex flex-wrap items-center gap-3">
                              <input
                                type="date"
                                value={rescheduleDate}
                                min={new Date().toISOString().slice(0, 10)}
                                onChange={(e) => {
                                  setRescheduleDate(e.target.value);
                                  loadSlotsForReschedule(
                                    appt.branch._id,
                                    appt.service._id,
                                    e.target.value
                                  );
                                }}
                                className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
                              />
                              <select
                                value={rescheduleSlot}
                                onChange={(e) => setRescheduleSlot(e.target.value)}
                                className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
                              >
                                <option value="">Select new time slot (UTC)</option>
                                {rescheduleSlots
                                  .filter((s) => s.available)
                                  .map((s) => (
                                    <option key={s.startTime} value={s.startTime}>
                                      {new Date(s.startTime).toISOString().slice(11, 16)} UTC
                                    </option>
                                  ))}
                              </select>
                              <button
                                type="button"
                                disabled={!rescheduleSlot || busyId === aid}
                                onClick={() => submitReschedule(aid)}
                                className="rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-50"
                              >
                                Save New Time
                              </button>
                              <button
                                type="button"
                                onClick={() => setRescheduleId(null)}
                                className="text-xs font-medium text-slate-600"
                              >
                                Close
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
              <h2 className="mb-4 text-lg font-semibold text-slate-900">
                Appointment History
              </h2>

              {past.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-500">
                  No past appointments yet.
                </div>
              ) : (
                <div className="space-y-3">
                  {past.map((appt) => {
                    const aid = appt._id || appt.id;
                    return (
                      <div
                        key={aid}
                        className="rounded-xl border border-slate-200 bg-white px-5 py-4"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-4">
                          <div>
                            <p className="text-sm font-semibold text-slate-900">
                              {appt.service?.serviceName} &middot; {appt.business?.businessName}
                            </p>
                            <p className="text-xs text-slate-500">
                              {new Date(appt.startTime).toUTCString()}
                            </p>
                            {appt.status === 'REJECTED' && appt.rejectionReason && (
                              <p className="mt-1 text-xs text-rose-700">
                                Declined reason: {appt.rejectionReason}
                              </p>
                            )}
                          </div>
                          <div className="flex items-center gap-2">
                            <span
                              className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                                appt.status === 'REJECTED'
                                  ? 'bg-rose-50 text-rose-700'
                                  : appt.status === 'COMPLETED'
                                    ? 'bg-indigo-50 text-indigo-700'
                                    : 'bg-slate-100 text-slate-700'
                              }`}
                            >
                              {appt.status}
                            </span>
                            {appt.status === 'COMPLETED' && (
                              <button
                                type="button"
                                onClick={() =>
                                  setReviewApptId(reviewApptId === aid ? null : aid)
                                }
                                className="inline-flex items-center gap-1 rounded-lg border border-indigo-200 bg-indigo-50 px-2.5 py-1 text-xs font-semibold text-indigo-700 hover:bg-indigo-100"
                              >
                                <Star className="h-3.5 w-3.5" />
                                Rate Service
                              </button>
                            )}
                          </div>
                        </div>

                        {reviewApptId === aid && (
                          <form
                            onSubmit={(e) => handleSubmitReview(e, aid)}
                            className="mt-4 flex flex-wrap items-center gap-3 border-t border-slate-100 pt-3"
                          >
                            <select
                              value={reviewRating}
                              onChange={(e) => setReviewRating(e.target.value)}
                              className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                            >
                              {[5, 4, 3, 2, 1].map((r) => (
                                <option key={r} value={r}>
                                  {r} Stars
                                </option>
                              ))}
                            </select>
                            <input
                              type="text"
                              value={reviewComment}
                              onChange={(e) => setReviewComment(e.target.value)}
                              placeholder="Share your experience (optional)"
                              className="min-w-60 flex-1 rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
                            />
                            <button
                              type="submit"
                              disabled={busyId === aid}
                              className="rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700"
                            >
                              Submit
                            </button>
                          </form>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          </div>
        )}
      </main>
    </div>
  );
}

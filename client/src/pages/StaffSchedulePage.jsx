import { useEffect, useState } from 'react';
import { AlertCircle, Calendar, Clock, Loader2, MapPin } from 'lucide-react';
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

export default function StaffSchedulePage() {
  const [assignments, setAssignments] = useState([]);
  const [appointments, setAppointments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let ignore = false;
    api
      .get('/staff/my-schedule', { withCredentials: true })
      .then(({ data }) => {
        if (!ignore) {
          setAssignments(data.assignments || []);
          setAppointments(data.upcomingAppointments || []);
        }
      })
      .catch((err) => {
        if (!ignore) setError(err.response?.data?.message || 'Failed to load schedule.');
      })
      .finally(() => {
        if (!ignore) setLoading(false);
      });
    return () => {
      ignore = true;
    };
  }, []);

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <AppHeader />

      <main className="mx-auto max-w-5xl px-6 py-10">
        <div className="mb-8">
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">My Schedule</h1>
          <p className="mt-1 text-sm text-slate-600">
            View your working hours, leave dates, assigned branches, and upcoming appointments.
          </p>
        </div>

        {loading ? (
          <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white p-8 text-sm text-slate-600">
            <Loader2 className="h-5 w-5 animate-spin text-indigo-600" />
            Loading schedule...
          </div>
        ) : error ? (
          <div className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">
            <AlertCircle className="h-5 w-5 shrink-0" />
            <span>{error}</span>
          </div>
        ) : (
          <div className="space-y-8">
            {assignments.map((a) => (
              <div
                key={a.id}
                className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-lg font-semibold text-slate-900">
                    {a.business?.businessName} &middot; {a.staffRole}
                  </h2>
                  <div className="flex flex-wrap gap-2 text-xs text-slate-600">
                    {(a.assignedBranches || []).map((br) => (
                      <span
                        key={br._id}
                        className="inline-flex items-center gap-1 rounded-full bg-indigo-50 px-2.5 py-0.5 font-medium text-indigo-700"
                      >
                        <MapPin className="h-3 w-3" />
                        {br.branchName}
                      </span>
                    ))}
                  </div>
                </div>

                <div className="mt-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
                  {WEEKDAYS.map((day) => {
                    const rule = a.workingHours?.[day];
                    return (
                      <div
                        key={day}
                        className="flex items-center justify-between rounded-lg bg-slate-50 px-3 py-2 text-xs"
                      >
                        <span className="font-medium capitalize text-slate-700">{day}</span>
                        <span className="text-slate-600">
                          {rule?.isWorking === false
                            ? 'Off'
                            : `${rule?.startTime || '09:00'}–${rule?.endTime || '18:00'}`}
                        </span>
                      </div>
                    );
                  })}
                </div>

                {(a.leaveDates || []).length > 0 && (
                  <div className="mt-4 border-t border-slate-100 pt-3 text-xs text-slate-600">
                    <strong>Scheduled Leave:</strong>{' '}
                    {a.leaveDates.map((l) => `${l.date}${l.reason ? ` (${l.reason})` : ''}`).join(', ')}
                  </div>
                )}
              </div>
            ))}

            <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
              <h2 className="mb-4 flex items-center gap-2 text-base font-semibold text-slate-900">
                <Calendar className="h-4 w-4 text-indigo-600" />
                Upcoming Assigned Appointments
              </h2>
              {appointments.length === 0 ? (
                <p className="text-xs text-slate-500">No upcoming appointments assigned to you.</p>
              ) : (
                <div className="space-y-3">
                  {appointments.map((appt) => (
                    <div
                      key={appt._id}
                      className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-slate-50 px-4 py-3 text-xs"
                    >
                      <div>
                        <p className="font-semibold text-slate-900">
                          {appt.service?.serviceName} &middot; {appt.customer?.name}
                        </p>
                        <p className="mt-0.5 flex items-center gap-1 text-slate-500">
                          <Clock className="h-3.5 w-3.5" />
                          {new Date(appt.startTime).toUTCString()} &middot; {appt.branch?.branchName}
                        </p>
                      </div>
                      <span className="rounded-full bg-white px-2.5 py-0.5 font-semibold text-slate-700">
                        {appt.status}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>
        )}
      </main>
    </div>
  );
}

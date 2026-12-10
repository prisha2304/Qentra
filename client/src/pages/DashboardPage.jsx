import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Building2,
  Calendar,
  Clock,
  Compass,
  Heart,
  ListOrdered,
  Loader2,
  MapPin,
  PlusCircle,
  QrCode,
  ShieldCheck,
  Ticket,
  Users,
} from 'lucide-react';
import api from '../api/axios';
import AppHeader from '../components/AppHeader';
import { useAuth } from '../context/authContextValue';

function StatCard({ label, value, Icon }) {
  return (
    <div className="flex items-start gap-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
        <Icon className="h-5 w-5" />
      </div>
      <div>
        <p className="text-xs font-medium uppercase tracking-wider text-slate-500">
          {label}
        </p>
        <p className="mt-1 text-2xl font-bold text-slate-900">{value}</p>
      </div>
    </div>
  );
}

export default function DashboardPage() {
  const { user } = useAuth();
  const [summary, setSummary] = useState(null);
  const [insights, setInsights] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let ignore = false;
    api
      .get('/dashboard/summary', { withCredentials: true })
      .then(({ data }) => {
        if (!ignore) setSummary(data);
      })
      .catch(() => {})
      .finally(() => {
        if (!ignore) setLoading(false);
      });
    if (user?.role === 'CUSTOMER') {
      api
        .get('/customer/insights', { withCredentials: true })
        .then(({ data }) => {
          if (!ignore) setInsights(data);
        })
        .catch(() => {});
    }
    return () => {
      ignore = true;
    };
  }, [user?.role]);

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <AppHeader />

      <main className="mx-auto max-w-6xl px-6 py-10">
        <div className="mb-8 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">
              Welcome, {user?.name}
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              Signed in as <span className="font-semibold">{user?.role}</span> ({user?.email})
            </p>
          </div>
        </div>

        {loading && (
          <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white p-8 text-sm text-slate-600">
            <Loader2 className="h-5 w-5 animate-spin text-indigo-600" />
            Loading dashboard overview...
          </div>
        )}

        {!loading && summary && user?.role === 'CUSTOMER' && (
          <div className="space-y-8">
            <div className="grid gap-4 sm:grid-cols-3">
              <StatCard
                label="Active Queue Tickets"
                value={summary.stats?.activeTicketsCount ?? 0}
                Icon={Ticket}
              />
              <StatCard
                label="Upcoming Appointments"
                value={summary.stats?.upcomingAppointmentsCount ?? 0}
                Icon={Calendar}
              />
              <StatCard
                label="Past Appointments"
                value={summary.stats?.pastAppointmentsCount ?? 0}
                Icon={ListOrdered}
              />
            </div>

            <div className="flex flex-wrap gap-3">
              <Link
                to="/explore"
                className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
              >
                <Compass className="h-4 w-4 text-indigo-600" />
                Explore Businesses
              </Link>
              <Link
                to="/queues"
                className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700"
              >
                <ListOrdered className="h-4 w-4" />
                Join a Queue
              </Link>
              <Link
                to="/appointments/book"
                className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
              >
                <PlusCircle className="h-4 w-4 text-indigo-600" />
                Book Appointment
              </Link>
              <Link
                to="/profile"
                className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
              >
                <Heart className="h-4 w-4 text-rose-500" />
                Favorites &amp; Profile
              </Link>
            </div>

            <div className="grid gap-6 lg:grid-cols-2">
              <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
                <div className="mb-4 flex items-center justify-between">
                  <h2 className="text-base font-semibold text-slate-900">Active Queue Tickets</h2>
                  <Link to="/queues" className="text-xs font-semibold text-indigo-600">
                    View all
                  </Link>
                </div>
                {(summary.activeTickets || []).length === 0 ? (
                  <p className="text-xs text-slate-500">No active queue tickets.</p>
                ) : (
                  <div className="space-y-3">
                    {summary.activeTickets.map((t) => {
                      const tid = t._id || t.id;
                      return (
                        <div
                          key={tid}
                          className="flex items-center justify-between rounded-xl bg-slate-50 px-4 py-3 text-xs"
                        >
                          <div>
                            <p className="font-bold text-slate-900">
                              {t.ticketNumber} &middot; {t.business?.businessName}
                            </p>
                            <p className="text-slate-500">
                              {t.branch?.branchName} &middot; {t.status}
                              {t.position ? ` · #${t.position} (~${t.estimatedWaitMinutes}m)` : ''}
                            </p>
                          </div>
                          <Link
                            to={`/queues/tickets/${tid}`}
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 font-semibold text-slate-700 hover:bg-slate-100"
                          >
                            <QrCode className="h-3.5 w-3.5" />
                            QR
                          </Link>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
                <div className="mb-4 flex items-center justify-between">
                  <h2 className="text-base font-semibold text-slate-900">Upcoming Appointments</h2>
                  <Link to="/appointments" className="text-xs font-semibold text-indigo-600">
                    View all
                  </Link>
                </div>
                {(summary.upcomingAppointments || []).length === 0 ? (
                  <p className="text-xs text-slate-500">No upcoming appointments.</p>
                ) : (
                  <div className="space-y-3">
                    {summary.upcomingAppointments.map((a) => (
                      <div
                        key={a._id}
                        className="rounded-xl bg-slate-50 px-4 py-3 text-xs"
                      >
                        <p className="font-semibold text-slate-900">
                          {a.service?.serviceName} &middot; {a.business?.businessName}
                        </p>
                        <p className="mt-0.5 flex items-center gap-1 text-slate-500">
                          <Clock className="h-3.5 w-3.5" />
                          {new Date(a.startTime).toUTCString()} &middot; {a.branch?.branchName}
                        </p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {insights && (
              <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
                <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-base font-semibold text-slate-900">
                      Recommended Services For You
                    </h2>
                    <p className="text-xs text-slate-500">
                      Lifetime completed visits: <strong>{insights.lifetimeVisits}</strong>
                      {insights.isRepeatCustomer ? ' · Repeat Customer' : ''}
                    </p>
                  </div>
                </div>
                {(insights.recommendations || []).length === 0 ? (
                  <p className="text-xs text-slate-500">
                    Explore businesses to discover services tailored to your visits.
                  </p>
                ) : (
                  <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                    {insights.recommendations.map((rec) => (
                      <Link
                        key={rec._id}
                        to={`/appointments/book?businessId=${rec.business?._id}&serviceId=${rec._id}`}
                        className="rounded-xl border border-slate-200 p-4 text-xs transition hover:border-indigo-300 hover:bg-indigo-50/30"
                      >
                        <p className="font-semibold text-slate-900">{rec.serviceName}</p>
                        <p className="mt-0.5 text-indigo-600">{rec.business?.businessName}</p>
                        <p className="mt-1 text-slate-500">
                          {rec.durationMinutes}m &middot; ${Number(rec.price).toFixed(2)}
                        </p>
                      </Link>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {!loading && summary && user?.role === 'BUSINESS_OWNER' && (
          <div className="space-y-8">
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <StatCard
                label="Businesses (Approved)"
                value={`${summary.stats?.businessesCount ?? 0} (${summary.stats?.approvedBusinessesCount ?? 0})`}
                Icon={Building2}
              />
              <StatCard
                label="Active Branches"
                value={summary.stats?.branchesCount ?? 0}
                Icon={Building2}
              />
              <StatCard
                label="Active Staff"
                value={summary.stats?.activeStaffCount ?? 0}
                Icon={Users}
              />
              <StatCard
                label="Active Queues"
                value={summary.stats?.activeQueuesCount ?? 0}
                Icon={ListOrdered}
              />
              <StatCard
                label="Waiting Customers"
                value={summary.stats?.waitingCustomersCount ?? 0}
                Icon={Ticket}
              />
              <StatCard
                label="Today's Appointments"
                value={summary.stats?.todaysAppointmentsCount ?? 0}
                Icon={Calendar}
              />
            </div>

            <div className="flex flex-wrap gap-3">
              <Link
                to="/businesses"
                className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
              >
                <Building2 className="h-4 w-4 text-indigo-600" />
                Manage Businesses
              </Link>
              <Link
                to="/businesses/new"
                className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700"
              >
                <PlusCircle className="h-4 w-4" />
                Register Business
              </Link>
              <Link
                to="/manage/queues"
                className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
              >
                <ListOrdered className="h-4 w-4 text-indigo-600" />
                Queue Console
              </Link>
              <Link
                to="/manage/appointments"
                className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
              >
                <Calendar className="h-4 w-4 text-indigo-600" />
                Appointments
              </Link>
            </div>

            {insights && (
              <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
                <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-base font-semibold text-slate-900">
                      Recommended Services For You
                    </h2>
                    <p className="text-xs text-slate-500">
                      Lifetime completed visits: <strong>{insights.lifetimeVisits}</strong>
                      {insights.isRepeatCustomer ? ' · Repeat Customer' : ''}
                    </p>
                  </div>
                </div>
                {(insights.recommendations || []).length === 0 ? (
                  <p className="text-xs text-slate-500">
                    Explore businesses to discover services tailored to your visits.
                  </p>
                ) : (
                  <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                    {insights.recommendations.map((rec) => (
                      <Link
                        key={rec._id}
                        to={`/appointments/book?businessId=${rec.business?._id}&serviceId=${rec._id}`}
                        className="rounded-xl border border-slate-200 p-4 text-xs transition hover:border-indigo-300 hover:bg-indigo-50/30"
                      >
                        <p className="font-semibold text-slate-900">{rec.serviceName}</p>
                        <p className="mt-0.5 text-indigo-600">{rec.business?.businessName}</p>
                        <p className="mt-1 text-slate-500">
                          {rec.durationMinutes}m &middot; ${Number(rec.price).toFixed(2)}
                        </p>
                      </Link>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {!loading && summary && user?.role === 'BUSINESS_STAFF' && (
          <div className="space-y-8">
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <StatCard
                label="Assigned Branches"
                value={summary.stats?.assignedBranchesCount ?? 0}
                Icon={Building2}
              />
              <StatCard
                label="Active Queues"
                value={summary.stats?.activeQueuesCount ?? 0}
                Icon={ListOrdered}
              />
              <StatCard
                label="Waiting Customers"
                value={summary.stats?.waitingCustomersCount ?? 0}
                Icon={Ticket}
              />
              <StatCard
                label="Today's Appointments"
                value={summary.stats?.todaysAppointmentsCount ?? 0}
                Icon={Calendar}
              />
            </div>

            <div className="flex flex-wrap gap-3">
              <Link
                to="/manage/queues"
                className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700"
              >
                <ListOrdered className="h-4 w-4" />
                Open Queue Console
              </Link>
              <Link
                to="/manage/appointments"
                className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
              >
                <Calendar className="h-4 w-4 text-indigo-600" />
                Manage Appointments
              </Link>
            </div>

            <div className="grid gap-6 lg:grid-cols-2">
              <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
                <h2 className="mb-4 text-base font-semibold text-slate-900">
                  My Assigned Branches
                </h2>
                {(summary.assignments || []).length === 0 ? (
                  <p className="text-xs text-slate-500">No active branch assignments.</p>
                ) : (
                  <div className="space-y-3">
                    {summary.assignments.map((a) => (
                      <div key={a._id} className="rounded-xl bg-slate-50 p-4 text-xs">
                        <p className="font-semibold text-slate-900">
                          {a.business?.businessName} &middot; {a.staffRole}
                        </p>
                        <div className="mt-2 space-y-1 text-slate-600">
                          {(a.assignedBranches || []).map((br) => (
                            <p key={br._id} className="flex items-center gap-1.5">
                              <MapPin className="h-3.5 w-3.5 text-indigo-600" />
                              {br.branchName} ({br.city})
                            </p>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
                <h2 className="mb-4 text-base font-semibold text-slate-900">
                  Today&apos;s Appointments
                </h2>
                {(summary.todaysAppointments || []).length === 0 ? (
                  <p className="text-xs text-slate-500">No appointments scheduled for today.</p>
                ) : (
                  <div className="space-y-2.5">
                    {summary.todaysAppointments.map((appt) => (
                      <div
                        key={appt._id}
                        className="flex items-center justify-between rounded-xl bg-slate-50 px-4 py-2.5 text-xs"
                      >
                        <div>
                          <p className="font-semibold text-slate-900">
                            {appt.service?.serviceName} &middot; {appt.customer?.name}
                          </p>
                          <p className="text-slate-500">
                            {appt.branch?.branchName} &middot;{' '}
                            {new Date(appt.startTime).toISOString().slice(11, 16)} UTC
                          </p>
                        </div>
                        <span className="rounded-full bg-white px-2 py-0.5 font-semibold text-slate-700">
                          {appt.status}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {insights && (
              <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
                <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-base font-semibold text-slate-900">
                      Recommended Services For You
                    </h2>
                    <p className="text-xs text-slate-500">
                      Lifetime completed visits: <strong>{insights.lifetimeVisits}</strong>
                      {insights.isRepeatCustomer ? ' · Repeat Customer' : ''}
                    </p>
                  </div>
                </div>
                {(insights.recommendations || []).length === 0 ? (
                  <p className="text-xs text-slate-500">
                    Explore businesses to discover services tailored to your visits.
                  </p>
                ) : (
                  <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                    {insights.recommendations.map((rec) => (
                      <Link
                        key={rec._id}
                        to={`/appointments/book?businessId=${rec.business?._id}&serviceId=${rec._id}`}
                        className="rounded-xl border border-slate-200 p-4 text-xs transition hover:border-indigo-300 hover:bg-indigo-50/30"
                      >
                        <p className="font-semibold text-slate-900">{rec.serviceName}</p>
                        <p className="mt-0.5 text-indigo-600">{rec.business?.businessName}</p>
                        <p className="mt-1 text-slate-500">
                          {rec.durationMinutes}m &middot; ${Number(rec.price).toFixed(2)}
                        </p>
                      </Link>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {!loading && summary && user?.role === 'PLATFORM_ADMIN' && (
          <div className="space-y-8">
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <StatCard
                label="Total Users"
                value={summary.stats?.totalUsers ?? 0}
                Icon={Users}
              />
              <StatCard
                label="Total Businesses"
                value={summary.stats?.totalBusinesses ?? 0}
                Icon={Building2}
              />
              <StatCard
                label="Pending Approvals"
                value={summary.stats?.pendingBusinesses ?? 0}
                Icon={ShieldCheck}
              />
              <StatCard
                label="Active Queues"
                value={summary.stats?.activeQueues ?? 0}
                Icon={ListOrdered}
              />
            </div>

            <Link
              to="/admin/businesses"
              className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700"
            >
              <ShieldCheck className="h-4 w-4" />
              Review Business Applications
            </Link>
          </div>
        )}
      </main>
    </div>
  );
}

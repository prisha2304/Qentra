import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Building2,
  Calendar,
  ListOrdered,
  Loader2,
  PlusCircle,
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
    return () => {
      ignore = true;
    };
  }, []);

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
                to="/appointments"
                className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
              >
                <Calendar className="h-4 w-4 text-indigo-600" />
                My Appointments
              </Link>
            </div>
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

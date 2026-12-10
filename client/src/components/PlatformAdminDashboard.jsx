import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  AlertCircle,
  ArrowRight,
  Ban,
  Building2,
  Calendar,
  CalendarClock,
  CheckCircle2,
  Clock,
  Database,
  FileText,
  ListOrdered,
  MapPin,
  RefreshCw,
  Server,
  ShieldAlert,
  ShieldCheck,
  Ticket,
  Users,
} from 'lucide-react';
import api from '../api/axios';
import ApprovalStatusBadge from './ApprovalStatusBadge';

function AdminStatCard({ label, value, subtitle, Icon, to, accent = 'indigo' }) {
  const accentMap = {
    indigo: 'bg-indigo-50 text-indigo-600',
    emerald: 'bg-emerald-50 text-emerald-600',
    amber: 'bg-amber-50 text-amber-600',
    rose: 'bg-rose-50 text-rose-600',
    slate: 'bg-slate-100 text-slate-700',
  };

  const inner = (
    <div className="flex h-full items-start gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs transition hover:border-indigo-200">
      <div
        className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
          accentMap[accent] || accentMap.indigo
        }`}
      >
        <Icon className="h-5 w-5" />
      </div>
      <div className="min-w-0 flex-1">
        <p className="truncate text-[11px] font-semibold uppercase tracking-wider text-slate-500">
          {label}
        </p>
        <p className="mt-1 text-2xl font-bold text-slate-900">{value}</p>
        {subtitle && <p className="mt-0.5 truncate text-xs text-slate-500">{subtitle}</p>}
      </div>
    </div>
  );

  return to ? (
    <Link to={to} className="block focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 rounded-2xl">
      {inner}
    </Link>
  ) : (
    inner
  );
}

export default function PlatformAdminDashboard() {
  const [days, setDays] = useState(14);
  const [overview, setOverview] = useState(null);
  const [auditLogs, setAuditLogs] = useState([]);
  const [bizFilter, setBizFilter] = useState('ALL');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadAdminData = useCallback(async (selectedDays) => {
    setLoading(true);
    setError('');
    try {
      const [ovRes, auditRes] = await Promise.all([
        api.get(`/admin/overview?days=${selectedDays}`, { withCredentials: true }),
        api.get('/audit-logs?limit=8', { withCredentials: true }),
      ]);
      setOverview(ovRes.data);
      setAuditLogs(auditRes.data.logs || []);
    } catch (err) {
      setError(err.response?.data?.message || 'Unable to load platform administration data.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let ignore = false;
    Promise.all([
      api.get(`/admin/overview?days=${days}`, { withCredentials: true }),
      api.get('/audit-logs?limit=8', { withCredentials: true }),
    ])
      .then(([ovRes, auditRes]) => {
        if (!ignore) {
          setOverview(ovRes.data);
          setAuditLogs(auditRes.data.logs || []);
          setError('');
        }
      })
      .catch((err) => {
        if (!ignore) {
          setError(err.response?.data?.message || 'Unable to load platform administration data.');
        }
      })
      .finally(() => {
        if (!ignore) setLoading(false);
      });

    return () => {
      ignore = true;
    };
  }, [days]);

  if (loading) {
    return (
      <div className="space-y-6" aria-busy="true" aria-label="Loading admin dashboard">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
          {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((i) => (
            <div
              key={i}
              className="h-24 animate-pulse rounded-2xl border border-slate-200 bg-white"
            />
          ))}
        </div>
        <div className="grid gap-6 lg:grid-cols-3">
          <div className="h-72 animate-pulse rounded-2xl border border-slate-200 bg-white lg:col-span-2" />
          <div className="h-72 animate-pulse rounded-2xl border border-slate-200 bg-white" />
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-rose-200 bg-rose-50 p-5 text-sm text-rose-700">
        <div className="flex items-center gap-2">
          <AlertCircle className="h-5 w-5 shrink-0" />
          <span>{error}</span>
        </div>
        <button
          type="button"
          onClick={() => loadAdminData(days)}
          className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 bg-white px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-100"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          Retry
        </button>
      </div>
    );
  }

  const stats = overview?.stats || {};
  const series = overview?.activitySeries || [];
  const recentBusinesses = overview?.recentBusinesses || [];
  const health = overview?.health || {};

  const maxDayTotal = Math.max(
    1,
    ...series.map((d) => d.users + d.businesses + d.appointments + d.tickets)
  );
  const totalsInRange = series.reduce(
    (acc, d) => ({
      users: acc.users + d.users,
      businesses: acc.businesses + d.businesses,
      appointments: acc.appointments + d.appointments,
      tickets: acc.tickets + d.tickets,
    }),
    { users: 0, businesses: 0, appointments: 0, tickets: 0 }
  );

  const totalBiz = Math.max(1, stats.totalBusinesses || 0);
  const statusBreakdown = [
    {
      label: 'Approved',
      count: stats.approvedBusinesses ?? 0,
      barClass: 'bg-emerald-500',
      textClass: 'text-emerald-700',
    },
    {
      label: 'Pending',
      count: stats.pendingBusinesses ?? 0,
      barClass: 'bg-amber-500',
      textClass: 'text-amber-700',
    },
    {
      label: 'Rejected',
      count: stats.rejectedBusinesses ?? 0,
      barClass: 'bg-rose-500',
      textClass: 'text-rose-700',
    },
    {
      label: 'Suspended',
      count: stats.suspendedBusinesses ?? 0,
      barClass: 'bg-slate-600',
      textClass: 'text-slate-700',
    },
  ];

  const filteredBusinesses = recentBusinesses.filter((b) => {
    if (bizFilter === 'ALL') return true;
    if (bizFilter === 'SUSPENDED') return b.isSuspended;
    return b.approvalStatus === bizFilter;
  });

  return (
    <div className="space-y-8">
      {/* 1. Top Statistics Grid */}
      <section aria-label="Platform statistics">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
          <AdminStatCard
            label="Total Users"
            value={stats.totalUsers ?? 0}
            subtitle={`${stats.totalCustomers ?? 0} customers`}
            Icon={Users}
            accent="indigo"
          />
          <AdminStatCard
            label="Total Businesses"
            value={stats.totalBusinesses ?? 0}
            subtitle={`${stats.activeBusinesses ?? 0} active`}
            Icon={Building2}
            to="/admin/businesses"
            accent="indigo"
          />
          <AdminStatCard
            label="Pending Approvals"
            value={stats.pendingBusinesses ?? 0}
            subtitle="Awaiting review"
            Icon={ShieldAlert}
            to="/admin/businesses"
            accent="amber"
          />
          <AdminStatCard
            label="Approved Businesses"
            value={stats.approvedBusinesses ?? 0}
            subtitle="Verified tenants"
            Icon={CheckCircle2}
            to="/admin/businesses"
            accent="emerald"
          />
          <AdminStatCard
            label="Suspended"
            value={stats.suspendedBusinesses ?? 0}
            subtitle="Restricted access"
            Icon={Ban}
            to="/admin/businesses"
            accent="rose"
          />
          <AdminStatCard
            label="Total Branches"
            value={stats.totalBranches ?? 0}
            subtitle={`${stats.activeStaffCount ?? 0} active staff`}
            Icon={MapPin}
            accent="slate"
          />
          <AdminStatCard
            label="Active Queues"
            value={stats.activeQueues ?? 0}
            subtitle={`${stats.waitingTickets ?? 0} waiting now`}
            Icon={ListOrdered}
            accent="indigo"
          />
          <AdminStatCard
            label="Queue Tickets"
            value={stats.totalTickets ?? 0}
            subtitle="All-time tickets"
            Icon={Ticket}
            accent="slate"
          />
          <AdminStatCard
            label="Appointments"
            value={stats.totalAppointments ?? 0}
            subtitle="All-time bookings"
            Icon={Calendar}
            accent="indigo"
          />
          <AdminStatCard
            label="Pending Requests"
            value={stats.pendingAppointments ?? 0}
            subtitle="Awaiting confirmation"
            Icon={CalendarClock}
            accent="amber"
          />
        </div>
      </section>

      {/* 2. Platform Activity Overview + 5. Admin Action Centre */}
      <div className="grid gap-6 lg:grid-cols-3">
        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs lg:col-span-2">
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Platform Activity Overview
              </h2>
              <p className="text-xs text-slate-500">
                Daily registrations, appointments, and queue tickets from MongoDB records (UTC).
              </p>
            </div>
            <div className="flex items-center gap-1 rounded-xl border border-slate-200 bg-slate-50 p-1">
              {[7, 14, 30].map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={() => {
                    setLoading(true);
                    setDays(d);
                  }}
                  className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
                    days === d
                      ? 'bg-indigo-600 text-white'
                      : 'text-slate-600 hover:bg-white'
                  }`}
                >
                  {d}d
                </button>
              ))}
            </div>
          </div>

          <div className="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-xl bg-slate-50 px-3 py-2 text-xs">
              <span className="text-slate-500">New Users</span>
              <p className="mt-0.5 text-base font-bold text-indigo-600">{totalsInRange.users}</p>
            </div>
            <div className="rounded-xl bg-slate-50 px-3 py-2 text-xs">
              <span className="text-slate-500">New Businesses</span>
              <p className="mt-0.5 text-base font-bold text-amber-600">
                {totalsInRange.businesses}
              </p>
            </div>
            <div className="rounded-xl bg-slate-50 px-3 py-2 text-xs">
              <span className="text-slate-500">Appointments</span>
              <p className="mt-0.5 text-base font-bold text-emerald-600">
                {totalsInRange.appointments}
              </p>
            </div>
            <div className="rounded-xl bg-slate-50 px-3 py-2 text-xs">
              <span className="text-slate-500">Queue Tickets</span>
              <p className="mt-0.5 text-base font-bold text-slate-800">{totalsInRange.tickets}</p>
            </div>
          </div>

          {series.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-200 p-8 text-center text-xs text-slate-500">
              No activity recorded in this window.
            </div>
          ) : (
            <div className="mt-4">
              <div className="flex h-44 items-end gap-1.5 overflow-x-auto pb-2">
                {series.map((day) => {
                  const total = day.users + day.businesses + day.appointments + day.tickets;
                  const heightPct = total === 0 ? 3 : Math.max(8, Math.round((total / maxDayTotal) * 100));
                  return (
                    <div
                      key={day.date}
                      className="flex min-w-6 flex-1 flex-col items-center gap-1.5"
                      title={`${day.date}: ${day.users} users, ${day.businesses} businesses, ${day.appointments} appts, ${day.tickets} tickets`}
                    >
                      <span className="text-[10px] font-medium text-slate-500">
                        {total > 0 ? total : ''}
                      </span>
                      <div className="flex h-32 w-full items-end justify-center">
                        <div
                          style={{ height: `${heightPct}%` }}
                          className={`w-full max-w-7 rounded-t-md transition-all ${
                            total > 0 ? 'bg-indigo-600 hover:bg-indigo-500' : 'bg-slate-100'
                          }`}
                        />
                      </div>
                      <span className="text-[10px] text-slate-400">
                        {day.date.slice(5)}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </section>

        {/* Admin Action Centre & Platform Health Summary */}
        <div className="space-y-6">
          <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
            <h2 className="text-base font-semibold text-slate-900">Admin Action Centre</h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Direct queues and governance shortcuts.
            </p>
            <div className="mt-4 space-y-2.5">
              <Link
                to="/admin/businesses"
                className="flex items-center justify-between rounded-xl border border-slate-200 px-3.5 py-2.5 text-xs font-semibold text-slate-700 transition hover:border-indigo-200 hover:bg-indigo-50/40"
              >
                <span className="flex items-center gap-2">
                  <ShieldCheck className="h-4 w-4 text-amber-600" />
                  Review Pending Businesses
                </span>
                <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[11px] text-amber-800">
                  {stats.pendingBusinesses ?? 0}
                </span>
              </Link>
              <Link
                to="/admin/businesses"
                className="flex items-center justify-between rounded-xl border border-slate-200 px-3.5 py-2.5 text-xs font-semibold text-slate-700 transition hover:border-indigo-200 hover:bg-indigo-50/40"
              >
                <span className="flex items-center gap-2">
                  <Ban className="h-4 w-4 text-rose-600" />
                  Investigate Suspended
                </span>
                <span className="rounded-full bg-rose-100 px-2 py-0.5 text-[11px] text-rose-800">
                  {stats.suspendedBusinesses ?? 0}
                </span>
              </Link>
              <Link
                to="/audit-logs"
                className="flex items-center justify-between rounded-xl border border-slate-200 px-3.5 py-2.5 text-xs font-semibold text-slate-700 transition hover:border-indigo-200 hover:bg-indigo-50/40"
              >
                <span className="flex items-center gap-2">
                  <FileText className="h-4 w-4 text-indigo-600" />
                  Recent Audit Activity (24h)
                </span>
                <span className="rounded-full bg-indigo-50 px-2 py-0.5 text-[11px] text-indigo-700">
                  {stats.recentAuditCount24h ?? 0}
                </span>
              </Link>
              <Link
                to="/admin/businesses"
                className="flex items-center justify-between rounded-xl border border-slate-200 px-3.5 py-2.5 text-xs font-semibold text-slate-700 transition hover:border-indigo-200 hover:bg-indigo-50/40"
              >
                <span className="flex items-center gap-2">
                  <Building2 className="h-4 w-4 text-slate-600" />
                  View All Businesses
                </span>
                <ArrowRight className="h-3.5 w-3.5 text-slate-400" />
              </Link>
            </div>
          </section>

          <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
            <h2 className="text-base font-semibold text-slate-900">Platform Health</h2>
            <div className="mt-4 space-y-2.5 text-xs">
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-2 text-slate-600">
                  <Server className="h-4 w-4 text-indigo-600" />
                  Backend API
                </span>
                <span className="rounded-full bg-emerald-50 px-2 py-0.5 font-semibold text-emerald-700">
                  {health.apiStatus === 'ok' ? 'Connected' : 'Unknown'}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-2 text-slate-600">
                  <Database className="h-4 w-4 text-indigo-600" />
                  MongoDB (qentra)
                </span>
                <span
                  className={`rounded-full px-2 py-0.5 font-semibold ${
                    health.database === 'connected'
                      ? 'bg-emerald-50 text-emerald-700'
                      : 'bg-rose-50 text-rose-700'
                  }`}
                >
                  {health.database || 'unknown'}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-2 text-slate-600">
                  <Activity className="h-4 w-4 text-indigo-600" />
                  Active Tenants / Queues
                </span>
                <span className="font-semibold text-slate-900">
                  {health.activeBusinesses ?? 0} / {health.activeQueues ?? 0}
                </span>
              </div>
            </div>
          </section>
        </div>
      </div>

      {/* 3. Business Overview (Distribution + Recent Businesses Table) */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-slate-900">Business Overview</h2>
            <p className="text-xs text-slate-500">
              Status distribution and recently registered organizations.
            </p>
          </div>
          <Link
            to="/admin/businesses"
            className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 hover:underline"
          >
            View All Businesses
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>

        <div className="mb-6 grid gap-3 sm:grid-cols-4">
          {statusBreakdown.map((item) => (
            <div key={item.label} className="rounded-xl bg-slate-50 p-3">
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium text-slate-600">{item.label}</span>
                <span className={`font-bold ${item.textClass}`}>{item.count}</span>
              </div>
              <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-200">
                <div
                  style={{ width: `${Math.round((item.count / totalBiz) * 100)}%` }}
                  className={`h-full ${item.barClass}`}
                />
              </div>
            </div>
          ))}
        </div>

        <div className="mb-4 flex flex-wrap gap-1.5">
          {['ALL', 'PENDING', 'APPROVED', 'REJECTED', 'SUSPENDED'].map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setBizFilter(st)}
              className={`rounded-lg px-3 py-1 text-xs font-semibold transition ${
                bizFilter === st
                  ? 'bg-indigo-600 text-white'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              {st}
            </button>
          ))}
        </div>

        {filteredBusinesses.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-200 p-8 text-center text-xs text-slate-500">
            No businesses match the selected filter.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500">
                  <th className="py-2.5 pr-4 font-semibold">Business</th>
                  <th className="py-2.5 pr-4 font-semibold">Owner</th>
                  <th className="py-2.5 pr-4 font-semibold">Registered</th>
                  <th className="py-2.5 pr-4 font-semibold">Status</th>
                  <th className="py-2.5 pr-4 font-semibold">Branches</th>
                  <th className="py-2.5 text-right font-semibold">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredBusinesses.map((biz) => (
                  <tr key={biz.id} className="hover:bg-slate-50/70">
                    <td className="py-3 pr-4 font-semibold text-slate-900">
                      {biz.businessName}
                    </td>
                    <td className="py-3 pr-4 text-slate-600">
                      {biz.owner?.name || 'Unknown'}
                    </td>
                    <td className="py-3 pr-4 text-slate-500">
                      {biz.createdAt ? new Date(biz.createdAt).toLocaleDateString() : '—'}
                    </td>
                    <td className="py-3 pr-4">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <ApprovalStatusBadge status={biz.approvalStatus} />
                        {biz.isSuspended && (
                          <span className="rounded-full bg-rose-100 px-2 py-0.5 text-[11px] font-semibold text-rose-700">
                            SUSPENDED
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="py-3 pr-4 text-slate-700">{biz.branchCount}</td>
                    <td className="py-3 text-right">
                      <Link
                        to="/admin/businesses"
                        className="font-semibold text-indigo-600 hover:underline"
                      >
                        Manage
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* 4. Recent Platform Activity (AuditLog) */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-slate-900">Recent Platform Activity</h2>
            <p className="text-xs text-slate-500">
              Latest operational events recorded in the audit log.
            </p>
          </div>
          <Link
            to="/audit-logs"
            className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 hover:underline"
          >
            View All Audit Logs
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>

        {auditLogs.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-200 p-8 text-center text-xs text-slate-500">
            No recent audit log entries found.
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {auditLogs.map((log) => (
              <div
                key={log._id || log.id}
                className="flex flex-wrap items-center justify-between gap-3 py-3 text-xs"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-md bg-indigo-50 px-2 py-0.5 font-semibold text-indigo-700">
                      {log.action}
                    </span>
                    <span className="font-medium text-slate-800">
                      {log.entityType}
                    </span>
                    {log.business?.businessName && (
                      <span className="text-slate-500">
                        &middot; {log.business.businessName}
                      </span>
                    )}
                  </div>
                  <p className="mt-1 text-slate-500">
                    Actor: <strong>{log.actor?.name || 'System'}</strong> ({log.actorRole})
                  </p>
                </div>
                <span className="inline-flex items-center gap-1 text-slate-400">
                  <Clock className="h-3.5 w-3.5" />
                  {log.createdAt ? new Date(log.createdAt).toLocaleString() : '—'}
                </span>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

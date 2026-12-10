import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  BarChart3,
  Download,
  Loader2,
} from 'lucide-react';
import api from '../api/axios';
import AppHeader from '../components/AppHeader';

const API_BASE = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';

function MetricCard({ label, value, sub }) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
      <p className="text-xs font-medium uppercase tracking-wider text-slate-500">{label}</p>
      <p className="mt-1.5 text-2xl font-bold text-slate-900">{value}</p>
      {sub && <p className="mt-1 text-xs text-slate-500">{sub}</p>}
    </div>
  );
}

export default function BusinessAnalyticsPage() {
  const { businessId } = useParams();
  const [branches, setBranches] = useState([]);
  const [services, setServices] = useState([]);
  const [filters, setFilters] = useState({
    startDate: '',
    endDate: '',
    branchId: '',
    serviceId: '',
    granularity: 'daily',
  });
  const [analytics, setAnalytics] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const buildQueryString = useCallback(() => {
    const params = new URLSearchParams();
    if (filters.startDate) params.set('startDate', filters.startDate);
    if (filters.endDate) params.set('endDate', filters.endDate);
    if (filters.branchId) params.set('branchId', filters.branchId);
    if (filters.serviceId) params.set('serviceId', filters.serviceId);
    if (filters.granularity) params.set('granularity', filters.granularity);
    return params.toString();
  }, [filters]);

  useEffect(() => {
    Promise.all([
      api.get(`/businesses/${businessId}/branches`, { withCredentials: true }),
      api.get(`/businesses/${businessId}/services`, { withCredentials: true }),
    ])
      .then(([brRes, svRes]) => {
        setBranches(brRes.data.branches || []);
        setServices(svRes.data.services || []);
      })
      .catch(() => {});
  }, [businessId]);

  useEffect(() => {
    let ignore = false;
    const qs = buildQueryString();
    api
      .get(`/analytics/business/${businessId}${qs ? `?${qs}` : ''}`, {
        withCredentials: true,
      })
      .then(({ data }) => {
        if (!ignore) {
          setAnalytics(data);
          setError('');
        }
      })
      .catch((err) => {
        if (!ignore) setError(err.response?.data?.message || 'Failed to load analytics.');
      })
      .finally(() => {
        if (!ignore) setLoading(false);
      });
    return () => {
      ignore = true;
    };
  }, [businessId, buildQueryString]);

  const exportUrl = (type) => {
    const qs = buildQueryString();
    return `${API_BASE}/analytics/business/${businessId}/export/${type}.csv${qs ? `?${qs}` : ''}`;
  };

  const maxTrend = Math.max(
    1,
    ...(analytics?.appointmentAnalytics?.bookingTrends || []).map((t) => t.count)
  );

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <AppHeader />

      <main className="mx-auto max-w-6xl px-6 py-10">
        <Link
          to={`/businesses/${businessId}`}
          className="mb-6 inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-900"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Business Details
        </Link>

        <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <BarChart3 className="h-6 w-6 text-indigo-600" />
            <div>
              <h1 className="text-2xl font-bold text-slate-900">Business Analytics &amp; Reports</h1>
              <p className="text-sm text-slate-600">
                Real-time metrics computed from queue tickets and appointment records.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <a
              href={exportUrl('appointments')}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <Download className="h-3.5 w-3.5" />
              Appointments CSV
            </a>
            <a
              href={exportUrl('queues')}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <Download className="h-3.5 w-3.5" />
              Queue CSV
            </a>
            <a
              href={exportUrl('branches')}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <Download className="h-3.5 w-3.5" />
              Branches CSV
            </a>
          </div>
        </div>

        <div className="mb-8 grid gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:grid-cols-5">
          <input
            type="date"
            value={filters.startDate}
            onChange={(e) => {
              setLoading(true);
              setFilters((f) => ({ ...f, startDate: e.target.value }));
            }}
            className="rounded-lg border border-slate-300 px-3 py-2 text-xs"
          />
          <input
            type="date"
            value={filters.endDate}
            onChange={(e) => {
              setLoading(true);
              setFilters((f) => ({ ...f, endDate: e.target.value }));
            }}
            className="rounded-lg border border-slate-300 px-3 py-2 text-xs"
          />
          <select
            value={filters.branchId}
            onChange={(e) => {
              setLoading(true);
              setFilters((f) => ({ ...f, branchId: e.target.value }));
            }}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs"
          >
            <option value="">All Branches</option>
            {branches.map((b) => (
              <option key={b.id} value={b.id}>
                {b.branchName}
              </option>
            ))}
          </select>
          <select
            value={filters.serviceId}
            onChange={(e) => {
              setLoading(true);
              setFilters((f) => ({ ...f, serviceId: e.target.value }));
            }}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs"
          >
            <option value="">All Services</option>
            {services.map((s) => (
              <option key={s.id} value={s.id}>
                {s.serviceName}
              </option>
            ))}
          </select>
          <select
            value={filters.granularity}
            onChange={(e) => {
              setLoading(true);
              setFilters((f) => ({ ...f, granularity: e.target.value }));
            }}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs"
          >
            <option value="daily">Daily Trends</option>
            <option value="weekly">Weekly Trends</option>
            <option value="monthly">Monthly Trends</option>
          </select>
        </div>

        {loading ? (
          <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white p-8 text-sm text-slate-600">
            <Loader2 className="h-5 w-5 animate-spin text-indigo-600" />
            Computing analytics...
          </div>
        ) : error ? (
          <div className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">
            <AlertCircle className="h-5 w-5 shrink-0" />
            <span>{error}</span>
          </div>
        ) : analytics && (
          <div className="space-y-8">
            <section>
              <h2 className="mb-3 text-sm font-semibold uppercase tracking-wider text-slate-500">
                Queue Analytics
              </h2>
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <MetricCard
                  label="Tickets Today"
                  value={analytics.queueAnalytics.totalTicketsToday}
                  sub={`Total: ${analytics.queueAnalytics.totalTickets}`}
                />
                <MetricCard
                  label="Served / Waiting"
                  value={`${analytics.queueAnalytics.servedCount} / ${analytics.queueAnalytics.waitingCount}`}
                  sub={`Throughput: ${analytics.queueAnalytics.throughputPercent}%`}
                />
                <MetricCard
                  label="Avg Wait / Service"
                  value={`${analytics.queueAnalytics.avgWaitMinutes}m / ${analytics.queueAnalytics.avgServiceMinutes}m`}
                />
                <MetricCard
                  label="Cancelled / No-Show"
                  value={`${analytics.queueAnalytics.cancelledCount} / ${analytics.queueAnalytics.noShowCount}`}
                />
              </div>
            </section>

            <section>
              <h2 className="mb-3 text-sm font-semibold uppercase tracking-wider text-slate-500">
                Appointment Analytics
              </h2>
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <MetricCard
                  label="Total Appointments"
                  value={analytics.appointmentAnalytics.totalAppointments}
                  sub={`Conversion: ${analytics.appointmentAnalytics.conversionRatePercent ?? 0}%`}
                />
                <MetricCard
                  label="Repeat Customers"
                  value={`${analytics.customerRetention?.repeatCustomerPercent ?? 0}%`}
                  sub={`${analytics.customerRetention?.repeatCustomerCount ?? 0} of ${analytics.customerRetention?.totalUniqueCustomers ?? 0} customers`}
                />
                <MetricCard
                  label="Completed / Confirmed"
                  value={`${analytics.appointmentAnalytics.completedCount} / ${analytics.appointmentAnalytics.confirmedCount}`}
                />
                <MetricCard
                  label="Cancelled / No-Show"
                  value={`${analytics.appointmentAnalytics.cancelledCount} / ${analytics.appointmentAnalytics.noShowCount}`}
                />
              </div>
            </section>

            <div className="grid gap-6 lg:grid-cols-2">
              <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
                <h3 className="text-base font-semibold text-slate-900">Booking Trends</h3>
                {analytics.appointmentAnalytics.bookingTrends.length === 0 ? (
                  <p className="mt-4 text-xs text-slate-500">No appointment data for this period.</p>
                ) : (
                  <div className="mt-4 space-y-2.5">
                    {analytics.appointmentAnalytics.bookingTrends.map((t) => (
                      <div key={t.period} className="flex items-center gap-3 text-xs">
                        <span className="w-24 shrink-0 font-mono text-slate-600">{t.period}</span>
                        <div className="h-3 flex-1 overflow-hidden rounded-full bg-slate-100">
                          <div
                            className="h-full rounded-full bg-indigo-600"
                            style={{ width: `${Math.round((t.count / maxTrend) * 100)}%` }}
                          />
                        </div>
                        <span className="w-8 text-right font-semibold text-slate-800">{t.count}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
                <h3 className="text-base font-semibold text-slate-900">Branch &amp; Service Comparison</h3>
                <div className="mt-4 space-y-3 text-xs">
                  {analytics.branchComparison.map((b) => (
                    <div
                      key={b.branchId}
                      className="flex items-center justify-between rounded-lg bg-slate-50 px-3 py-2"
                    >
                      <span className="font-semibold text-slate-800">{b.branchName}</span>
                      <span className="text-slate-600">
                        {b.appointments} appts &middot; {b.tickets} tickets
                      </span>
                    </div>
                  ))}
                  {analytics.serviceComparison.map((s) => (
                    <div
                      key={s.serviceId}
                      className="flex items-center justify-between rounded-lg border border-slate-100 px-3 py-2"
                    >
                      <span className="font-medium text-slate-700">{s.serviceName}</span>
                      <span className="text-slate-600">
                        {s.appointments} appts &middot; {s.tickets} tickets
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}

import { useEffect, useState } from 'react';
import {
  AlertCircle,
  Building2,
  CheckCircle2,
  Clock,
  Layers,
  RefreshCw,
} from 'lucide-react';
import api from '../api/axios';

const INDUSTRIES = [
  { name: 'Clinics', description: 'Patient check-in and consultation flow' },
  { name: 'Salons', description: 'Stylist scheduling and walk-in queues' },
  { name: 'Banks', description: 'Branch counter routing and token management' },
  { name: 'Diagnostic Centres', description: 'Lab sample and test slot coordination' },
];

export default function HomePage() {
  const [health, setHealth] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const fetchHealth = async () => {
    const { data } = await api.get('/health');
    return data;
  };

  const checkHealth = async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await fetchHealth();
      setHealth(data);
    } catch (err) {
      setError(err.response?.data?.message || err.message || 'Unable to reach API');
      setHealth(null);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let ignore = false;

    fetchHealth()
      .then((data) => {
        if (!ignore) {
          setHealth(data);
          setError(null);
        }
      })
      .catch((err) => {
        if (!ignore) {
          setError(err.response?.data?.message || err.message || 'Unable to reach API');
          setHealth(null);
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
  }, []);

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-6 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-indigo-600 text-white">
              <Layers className="h-5 w-5" />
            </div>
            <div>
              <span className="text-lg font-semibold tracking-tight text-slate-900">
                Qentra
              </span>
              <span className="ml-2 rounded-full bg-indigo-50 px-2 py-0.5 text-xs font-medium text-indigo-700">
                Phase 1
              </span>
            </div>
          </div>
          <span className="text-sm text-slate-500">
            Multi-tenant Queue &amp; Appointment Platform
          </span>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-6 py-12">
        <section className="mb-10">
          <h1 className="text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">
            Qentra Foundation
          </h1>
          <p className="mt-3 max-w-2xl text-base text-slate-600">
            Core frontend and backend workspace initialized with React, Vite, Tailwind CSS,
            Express, and MongoDB readiness.
          </p>
        </section>

        <section className="mb-10 rounded-xl border border-slate-200 bg-white p-6 shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <Clock className="h-5 w-5 text-indigo-600" />
              <h2 className="text-base font-semibold text-slate-900">
                Backend API Health
              </h2>
            </div>
            <button
              type="button"
              onClick={checkHealth}
              disabled={loading}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 transition hover:bg-slate-50 disabled:opacity-50"
            >
              <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
              Refresh
            </button>
          </div>

          <div className="mt-4">
            {loading && (
              <p className="text-sm text-slate-500">Checking /api/health...</p>
            )}
            {!loading && health && (
              <div className="flex flex-wrap items-center gap-4 rounded-lg bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
                <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600" />
                <span>
                  <strong>{health.message}</strong> ({health.environment}) &middot; Database:{' '}
                  <span className="font-medium">{health.database}</span>
                </span>
              </div>
            )}
            {!loading && error && (
              <div className="flex items-center gap-3 rounded-lg bg-amber-50 px-4 py-3 text-sm text-amber-800">
                <AlertCircle className="h-5 w-5 shrink-0 text-amber-600" />
                <span>API unreachable: {error}</span>
              </div>
            )}
          </div>
        </section>

        <section>
          <h2 className="mb-4 flex items-center gap-2 text-sm font-semibold uppercase tracking-wider text-slate-500">
            <Building2 className="h-4 w-4" />
            Target Verticals
          </h2>
          <div className="grid gap-4 sm:grid-cols-2">
            {INDUSTRIES.map((item) => (
              <div
                key={item.name}
                className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs"
              >
                <h3 className="font-semibold text-slate-900">{item.name}</h3>
                <p className="mt-1 text-sm text-slate-600">{item.description}</p>
              </div>
            ))}
          </div>
        </section>
      </main>
    </div>
  );
}

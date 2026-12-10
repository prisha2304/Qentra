import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Building2, Layers, Loader2, MapPin, Search } from 'lucide-react';
import api from '../api/axios';

const CATEGORIES = ['ALL', 'CLINIC', 'SALON', 'BANK', 'DIAGNOSTIC_CENTRE', 'OTHER'];

export default function ExploreBusinessesPage() {
  const [businesses, setBusinesses] = useState([]);
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('ALL');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let ignore = false;
    const params = new URLSearchParams();
    if (search.trim()) params.set('search', search.trim());
    if (category !== 'ALL') params.set('category', category);

    api
      .get(`/public/businesses?${params.toString()}`)
      .then(({ data }) => {
        if (!ignore) setBusinesses(data.businesses || []);
      })
      .catch(() => {
        if (!ignore) setBusinesses([]);
      })
      .finally(() => {
        if (!ignore) setLoading(false);
      });

    return () => {
      ignore = true;
    };
  }, [search, category]);

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-6 py-4">
          <Link to="/" className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-indigo-600 text-white">
              <Layers className="h-5 w-5" />
            </div>
            <span className="text-lg font-bold tracking-tight">Qentra</span>
          </Link>
          <div className="flex items-center gap-3 text-sm font-semibold">
            <Link to="/login" className="text-slate-600 hover:text-slate-900">
              Login
            </Link>
            <Link
              to="/register"
              className="rounded-lg bg-indigo-600 px-3.5 py-2 text-white hover:bg-indigo-700"
            >
              Get Started
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-6 py-10">
        <div className="mb-8">
          <h1 className="text-3xl font-bold tracking-tight text-slate-900">
            Explore Service Businesses
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Find approved clinics, salons, banks, and diagnostic centres on Qentra.
          </p>
        </div>

        <div className="mb-8 flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="relative flex-1 min-w-60">
            <Search className="absolute top-2.5 left-3 h-4 w-4 text-slate-400" />
            <input
              type="text"
              placeholder="Search by business name or city..."
              value={search}
              onChange={(e) => {
                setLoading(true);
                setSearch(e.target.value);
              }}
              className="w-full rounded-lg border border-slate-300 py-2 pr-3 pl-9 text-sm"
            />
          </div>

          <div className="flex flex-wrap gap-1.5">
            {CATEGORIES.map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => {
                  setLoading(true);
                  setCategory(c);
                }}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                  category === c
                    ? 'bg-indigo-600 text-white'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                {c.replace('_', ' ')}
              </button>
            ))}
          </div>
        </div>

        {loading ? (
          <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white p-8 text-sm text-slate-600">
            <Loader2 className="h-5 w-5 animate-spin text-indigo-600" />
            Searching businesses...
          </div>
        ) : businesses.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-12 text-center">
            <Building2 className="mx-auto h-10 w-10 text-slate-400" />
            <p className="mt-3 text-sm text-slate-600">No approved businesses match your search.</p>
          </div>
        ) : (
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {businesses.map((b) => (
              <div
                key={b._id || b.id}
                className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-6 shadow-xs"
              >
                <div>
                  <span className="text-xs font-semibold uppercase tracking-wider text-indigo-600">
                    {b.category.replace('_', ' ')}
                  </span>
                  <h2 className="mt-1 text-lg font-semibold text-slate-900">
                    {b.businessName}
                  </h2>
                  <p className="mt-2 line-clamp-2 text-sm text-slate-600">{b.description}</p>
                  <p className="mt-3 flex items-center gap-1.5 text-xs text-slate-500">
                    <MapPin className="h-3.5 w-3.5" />
                    {b.city}, {b.state}, {b.country}
                  </p>
                </div>

                <div className="mt-5 flex items-center justify-between border-t border-slate-100 pt-4 text-xs">
                  <span className="text-slate-500">
                    {b.activeBranchesCount} branches &middot; {b.activeServicesCount} services
                  </span>
                  <Link
                    to={`/explore/${b.slug || b._id}`}
                    className="inline-flex items-center gap-1 font-semibold text-indigo-600 hover:text-indigo-500"
                  >
                    View
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                </div>
              </div>
            ))}
          </div>
        )}
      </main>
    </div>
  );
}

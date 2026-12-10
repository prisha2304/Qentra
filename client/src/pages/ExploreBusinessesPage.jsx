import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  ArrowRight,
  Building2,
  ChevronLeft,
  ChevronRight,
  Heart,
  Layers,
  MapPin,
  RefreshCw,
  Search,
} from 'lucide-react';
import api from '../api/axios';
import { useAuth } from '../context/authContextValue';

const CATEGORIES = ['ALL', 'CLINIC', 'SALON', 'BANK', 'DIAGNOSTIC_CENTRE', 'OTHER'];

export default function ExploreBusinessesPage() {
  const { user, fetchCurrentUser } = useAuth();
  const [businesses, setBusinesses] = useState([]);
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [category, setCategory] = useState('ALL');
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [togglingFavId, setTogglingFavId] = useState(null);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(search);
    }, 300);
    return () => clearTimeout(timer);
  }, [search]);

  const buildQueryString = useCallback(() => {
    const params = new URLSearchParams({ page: String(page), limit: '9' });
    if (debouncedSearch.trim()) params.set('search', debouncedSearch.trim());
    if (category !== 'ALL') params.set('category', category);
    return params.toString();
  }, [debouncedSearch, category, page]);

  const loadBusinesses = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const { data } = await api.get(`/public/businesses?${buildQueryString()}`);
      setBusinesses(data.businesses || []);
      setTotalPages(data.totalPages || 1);
    } catch (err) {
      setBusinesses([]);
      setError(err.response?.data?.message || 'Unable to load businesses right now.');
    } finally {
      setLoading(false);
    }
  }, [buildQueryString]);

  useEffect(() => {
    let ignore = false;
    api
      .get(`/public/businesses?${buildQueryString()}`)
      .then(({ data }) => {
        if (!ignore) {
          setBusinesses(data.businesses || []);
          setTotalPages(data.totalPages || 1);
          setError('');
        }
      })
      .catch((err) => {
        if (!ignore) {
          setBusinesses([]);
          setError(err.response?.data?.message || 'Unable to load businesses right now.');
        }
      })
      .finally(() => {
        if (!ignore) setLoading(false);
      });
    return () => {
      ignore = true;
    };
  }, [buildQueryString]);

  const handleToggleFavorite = async (businessId) => {
    if (!user || togglingFavId === businessId) return;
    setTogglingFavId(businessId);
    try {
      await api.post(`/auth/favorites/${businessId}`, {}, { withCredentials: true });
      await fetchCurrentUser();
    } catch (err) {
      setError(err.response?.data?.message || 'Unable to update favorite.');
    } finally {
      setTogglingFavId(null);
    }
  };

  const favSet = new Set(user?.favoriteBusinesses || []);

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
            {user ? (
              <Link
                to="/dashboard"
                className="rounded-lg bg-indigo-600 px-3.5 py-2 text-white hover:bg-indigo-700"
              >
                Dashboard
              </Link>
            ) : (
              <>
                <Link to="/login" className="text-slate-600 hover:text-slate-900">
                  Login
                </Link>
                <Link
                  to="/register"
                  className="rounded-lg bg-indigo-600 px-3.5 py-2 text-white hover:bg-indigo-700"
                >
                  Get Started
                </Link>
              </>
            )}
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
                setPage(1);
                setSearch(e.target.value);
              }}
              aria-label="Search businesses by name or city"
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
                  setPage(1);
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
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3" aria-busy="true">
            {[1, 2, 3, 4, 5, 6].map((i) => (
              <div
                key={i}
                className="h-52 animate-pulse rounded-2xl border border-slate-200 bg-white p-6"
              />
            ))}
          </div>
        ) : error ? (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-rose-200 bg-rose-50 p-5 text-sm text-rose-700">
            <div className="flex items-center gap-2">
              <AlertCircle className="h-5 w-5 shrink-0" />
              <span>{error}</span>
            </div>
            <button
              type="button"
              onClick={loadBusinesses}
              className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 bg-white px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-100"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Retry
            </button>
          </div>
        ) : businesses.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-12 text-center">
            <Building2 className="mx-auto h-10 w-10 text-slate-400" />
            <p className="mt-3 text-sm text-slate-600">No approved businesses match your search.</p>
          </div>
        ) : (
          <>
            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {businesses.map((b) => {
                const bid = b._id || b.id;
                const isFav = favSet.has(bid);
                return (
                  <div
                    key={bid}
                    className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-6 shadow-xs"
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <span className="text-xs font-semibold uppercase tracking-wider text-indigo-600">
                          {b.category.replace('_', ' ')}
                        </span>
                        {user && (
                          <button
                            type="button"
                            disabled={togglingFavId === bid}
                            onClick={() => handleToggleFavorite(bid)}
                            aria-label={isFav ? 'Remove from favorites' : 'Add to favorites'}
                            className={`rounded-lg p-1.5 transition disabled:opacity-50 ${
                              isFav
                                ? 'text-rose-600 hover:bg-rose-50'
                                : 'text-slate-400 hover:bg-slate-100 hover:text-slate-600'
                            }`}
                          >
                            <Heart className={`h-4 w-4 ${isFav ? 'fill-current' : ''}`} />
                          </button>
                        )}
                      </div>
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
                        to={`/explore/${b.slug || bid}`}
                        className="inline-flex items-center gap-1 font-semibold text-indigo-600 hover:text-indigo-500"
                      >
                        View
                        <ArrowRight className="h-3.5 w-3.5" />
                      </Link>
                    </div>
                  </div>
                );
              })}
            </div>

            {totalPages > 1 && (
              <div className="mt-8 flex items-center justify-between text-xs text-slate-600">
                <span>
                  Page {page} of {totalPages}
                </span>
                <div className="flex gap-2">
                  <button
                    type="button"
                    disabled={page <= 1}
                    onClick={() => {
                      setLoading(true);
                      setPage((p) => p - 1);
                    }}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 py-1.5 font-medium disabled:opacity-40"
                  >
                    <ChevronLeft className="h-3.5 w-3.5" />
                    Prev
                  </button>
                  <button
                    type="button"
                    disabled={page >= totalPages}
                    onClick={() => {
                      setLoading(true);
                      setPage((p) => p + 1);
                    }}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 py-1.5 font-medium disabled:opacity-40"
                  >
                    Next
                    <ChevronRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            )}
          </>
        )}
      </main>
    </div>
  );
}

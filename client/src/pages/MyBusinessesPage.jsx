import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertCircle, ArrowRight, Building2, Loader2, MapPin, PlusCircle } from 'lucide-react';
import api from '../api/axios';
import AppHeader from '../components/AppHeader';
import ApprovalStatusBadge from '../components/ApprovalStatusBadge';

export default function MyBusinessesPage() {
  const [businesses, setBusinesses] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let ignore = false;

    api
      .get('/businesses/my-businesses', { withCredentials: true })
      .then(({ data }) => {
        if (!ignore) {
          setBusinesses(data.businesses || []);
        }
      })
      .catch((err) => {
        if (!ignore) {
          setError(err.response?.data?.message || 'Failed to load your businesses.');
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
      <AppHeader />

      <main className="mx-auto max-w-5xl px-6 py-10">
        <div className="mb-8 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">
              My Businesses
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              Manage your onboarded businesses and track approval status.
            </p>
          </div>
          <Link
            to="/businesses/new"
            className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-indigo-700"
          >
            <PlusCircle className="h-4 w-4" />
            Register Business
          </Link>
        </div>

        {loading && (
          <div className="flex items-center gap-2.5 rounded-xl border border-slate-200 bg-white p-8 text-sm text-slate-600">
            <Loader2 className="h-5 w-5 animate-spin text-indigo-600" />
            Loading your businesses...
          </div>
        )}

        {!loading && error && (
          <div
            role="alert"
            className="flex items-center gap-2.5 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700"
          >
            <AlertCircle className="h-5 w-5 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {!loading && !error && businesses.length === 0 && (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-12 text-center">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-indigo-50 text-indigo-600">
              <Building2 className="h-6 w-6" />
            </div>
            <h2 className="mt-4 text-base font-semibold text-slate-900">
              No businesses registered yet
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              Register your clinic, salon, bank branch, or diagnostic centre to begin onboarding.
            </p>
            <Link
              to="/businesses/new"
              className="mt-6 inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700"
            >
              <PlusCircle className="h-4 w-4" />
              Register your first business
            </Link>
          </div>
        )}

        {!loading && !error && businesses.length > 0 && (
          <div className="grid gap-4 sm:grid-cols-2">
            {businesses.map((biz) => (
              <div
                key={biz.id}
                className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-6 shadow-xs"
              >
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <h2 className="text-lg font-semibold text-slate-900">
                        {biz.businessName}
                      </h2>
                      <p className="text-xs font-medium uppercase tracking-wider text-indigo-600">
                        {biz.category.replace('_', ' ')}
                      </p>
                    </div>
                    <ApprovalStatusBadge status={biz.approvalStatus} />
                  </div>

                  <p className="mt-3 line-clamp-2 text-sm text-slate-600">
                    {biz.description}
                  </p>

                  <p className="mt-3 flex items-center gap-1.5 text-xs text-slate-500">
                    <MapPin className="h-3.5 w-3.5" />
                    {biz.city}, {biz.state}, {biz.country}
                  </p>

                  {biz.approvalStatus === 'REJECTED' && biz.rejectionReason && (
                    <div className="mt-4 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
                      <strong>Rejection reason:</strong> {biz.rejectionReason}
                    </div>
                  )}
                </div>

                <div className="mt-5 flex flex-wrap items-center gap-4 border-t border-slate-100 pt-4">
                  <Link
                    to={`/businesses/${biz.id}`}
                    className="inline-flex items-center gap-1.5 text-sm font-semibold text-indigo-600 hover:text-indigo-500"
                  >
                    Manage business
                    <ArrowRight className="h-4 w-4" />
                  </Link>
                  <Link
                    to={`/businesses/${biz.id}/branches`}
                    className="text-xs font-semibold text-slate-600 hover:text-slate-900"
                  >
                    Branches
                  </Link>
                  <Link
                    to={`/businesses/${biz.id}/services`}
                    className="text-xs font-semibold text-slate-600 hover:text-slate-900"
                  >
                    Services
                  </Link>
                  <Link
                    to={`/businesses/${biz.id}/staff`}
                    className="text-xs font-semibold text-slate-600 hover:text-slate-900"
                  >
                    Staff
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
